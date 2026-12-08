const express = require("express");
const Role = require("../models/Role");
const User = require("../models/User");
const Permission = require("../models/Permission");
const { authenticate, requirePermission } = require("../middleware/auth");
const { missingPermissions } = require("../utils/rbac");
const {
  fail,
  detail,
  isPlainObject,
  notAllowedFields,
  isObjectId,
  parsePaging,
  parseSort,
  escapeRegex,
  pageMeta,
  roleView,
  permissionView,
} = require("../utils/http");

const router = express.Router();
router.use(authenticate);

const countUsers = (roleId) =>
  User.countDocuments({ roles: roleId, status: { $ne: "deleted" } });

async function loadRole(req, res, next) {
  const { roleId } = req.params;
  const role = isObjectId(roleId) ? await Role.findById(roleId) : null;
  if (!role) {
    return fail(res, 404, "ROLE_NOT_FOUND", "Không tìm thấy vai trò.");
  }
  req.role = role;
  next();
}

async function checkPermissionList(perms) {
  if (!Array.isArray(perms) || !perms.every((p) => typeof p === "string")) {
    return {
      status: 400,
      code: "VALIDATION_ERROR",
      message: "Dữ liệu đầu vào không hợp lệ.",
      details: [detail("permissions", "INVALID_TYPE", "permissions phải là mảng mã quyền.")],
    };
  }

  const uniquePerms = [...new Set(perms)];
  const known = new Set(
    (await Permission.find({ code: { $in: uniquePerms } })).map((p) => p.code)
  );
  const unknown = uniquePerms.filter((p) => !known.has(p));
  if (unknown.length) {
    return {
      status: 400,
      code: "PERMISSION_NOT_FOUND",
      message: "Danh sách quyền chứa mã không tồn tại.",
      details: unknown.map((p) =>
        detail("permissions", "NOT_FOUND", `Quyền '${p}' không tồn tại.`)
      ),
    };
  }
  return null;
}

// R1: GET /roles – Danh sách vai trò
router.get("/", requirePermission("roles:read"), async (req, res) => {
  const q = req.query;
  const details = [];
  const { page, limit } = parsePaging(q, details);
  const sort = parseSort(q.sort || "name", ["name", "code", "createdAt"], details);

  if (details.length) {
    return fail(res, 400, "INVALID_QUERY_PARAMETER", "Tham số truy vấn không hợp lệ.", details);
  }

  const filter = {};
  if (q.q && String(q.q).trim()) {
    const re = { $regex: escapeRegex(String(q.q).trim()), $options: "i" };
    filter.$or = [{ name: re }, { code: re }];
  }

  const [items, totalItems] = await Promise.all([
    Role.find(filter)
      .sort({ ...sort, _id: 1 })
      .skip((page - 1) * limit)
      .limit(limit),
    Role.countDocuments(filter),
  ]);

  const counts = await Promise.all(items.map((r) => countUsers(r._id)));
  res.json({
    data: items.map((r, i) => roleView(r, counts[i])),
    meta: pageMeta(page, limit, totalItems),
  });
});

// R2: POST /roles – Tạo vai trò
router.post("/", requirePermission("roles:create"), async (req, res) => {
  if (!isPlainObject(req.body)) {
    return fail(res, 400, "VALIDATION_ERROR", "Body phải là JSON object.");
  }

  const body = req.body;
  const details = notAllowedFields(body, ["code", "name", "description", "permissions"]);

  if (body.code !== undefined && typeof body.code !== "string") {
    details.push(detail("code", "INVALID_TYPE", "Mã role phải là chuỗi."));
  }
  if (body.name !== undefined && typeof body.name !== "string") {
    details.push(detail("name", "INVALID_TYPE", "Tên role phải là chuỗi."));
  }
  if (body.description !== undefined && body.description !== null && typeof body.description !== "string") {
    details.push(detail("description", "INVALID_TYPE", "Mô tả phải là chuỗi hoặc null."));
  }
  if (details.length) {
    return fail(res, 400, "VALIDATION_ERROR", "Dữ liệu đầu vào không hợp lệ.", details);
  }

  const permsInput = body.permissions === undefined ? [] : body.permissions;
  const permErr = await checkPermissionList(permsInput);
  if (permErr) {
    return fail(res, permErr.status, permErr.code, permErr.message, permErr.details);
  }

  const uniquePerms = [...new Set(permsInput)];
  const missing = missingPermissions(uniquePerms, req.permissions);
  if (missing.length) {
    return fail(
      res,
      403,
      "PRIVILEGE_ESCALATION",
      `Không thể cấp các quyền bạn không có: ${missing.join(", ")}.`
    );
  }

  if (
    typeof body.code === "string" &&
    body.code.trim() &&
    (await Role.exists({ code: body.code.trim() }))
  ) {
    return fail(res, 409, "ROLE_CODE_EXISTS", "Mã vai trò đã tồn tại.");
  }

  const role = await Role.create({
    code: body.code,
    name: body.name,
    description: body.description ?? null,
    isSystem: false,
    permissions: uniquePerms,
  });

  res.status(201).location(`${req.baseUrl}/${role._id}`).json(roleView(role, 0));
});

// R3: GET /roles/:roleId – Chi tiết vai trò
router.get("/:roleId", requirePermission("roles:read"), loadRole, async (req, res) => {
  const userCount = await countUsers(req.role._id);
  res.json(roleView(req.role, userCount));
});

// R4: PATCH /roles/:roleId – Sửa tên, mô tả
router.patch("/:roleId", requirePermission("roles:update"), loadRole, async (req, res) => {
  if (!isPlainObject(req.body)) {
    return fail(res, 400, "VALIDATION_ERROR", "Body phải là JSON object.");
  }

  const body = req.body;
  const details = notAllowedFields(body, ["name", "description"]);

  if ("name" in body && typeof body.name !== "string") {
    details.push(detail("name", "INVALID_TYPE", "Tên role phải là chuỗi."));
  }
  if ("description" in body && body.description !== null && typeof body.description !== "string") {
    details.push(detail("description", "INVALID_TYPE", "Mô tả phải là chuỗi hoặc null."));
  }
  if (details.length) {
    return fail(res, 400, "VALIDATION_ERROR", "Dữ liệu đầu vào không hợp lệ.", details);
  }

  for (const k of ["name", "description"]) {
    if (k in body) req.role[k] = body[k];
  }

  await req.role.save();
  const userCount = await countUsers(req.role._id);
  res.json(roleView(req.role, userCount));
});

// R5: DELETE /roles/:roleId – Xóa vai trò
router.delete("/:roleId", requirePermission("roles:delete"), loadRole, async (req, res) => {
  if (req.role.isSystem) {
    return fail(res, 409, "SYSTEM_ROLE_PROTECTED", "Không thể xóa vai trò hệ thống.");
  }
  const used = await countUsers(req.role._id);
  if (used > 0) {
    return fail(
      res,
      409,
      "ROLE_IN_USE",
      `Không thể xóa vai trò đang được gán cho ${used} người dùng.`
    );
  }

  await req.role.deleteOne();
  res.status(204).end();
});

// RP1: GET /roles/:roleId/permissions – Quyền của vai trò
router.get(
  "/:roleId/permissions",
  requirePermission("roles:read"),
  loadRole,
  async (req, res) => {
    const perms = await Permission.find({ code: { $in: req.role.permissions } }).sort({
      resource: 1,
      code: 1,
    });
    res.json({ data: perms.map(permissionView), meta: { totalItems: perms.length } });
  }
);

// RP2: PUT /roles/:roleId/permissions – Thay toàn bộ bộ quyền
router.put(
  "/:roleId/permissions",
  requirePermission("roles:update"),
  loadRole,
  async (req, res) => {
    if (!isPlainObject(req.body)) {
      return fail(res, 400, "VALIDATION_ERROR", "Body phải là JSON object.");
    }

    const body = req.body;
    const details = notAllowedFields(body, ["permissions"]);
    if (details.length) {
      return fail(res, 400, "VALIDATION_ERROR", "Dữ liệu đầu vào không hợp lệ.", details);
    }

    const permErr = await checkPermissionList(body.permissions);
    if (permErr) {
      return fail(res, permErr.status, permErr.code, permErr.message, permErr.details);
    }

    if (req.role.isSystem) {
      return fail(
        res,
        409,
        "SYSTEM_ROLE_PROTECTED",
        "Không thể thay đổi quyền của vai trò hệ thống."
      );
    }

    const nextPerms = [...new Set(body.permissions)];
    const oldSet = new Set(req.role.permissions);
    const newSet = new Set(nextPerms);
    const added = nextPerms.filter((p) => !oldSet.has(p));
    const removed = req.role.permissions.filter((p) => !newSet.has(p));
    const missing = missingPermissions([...added, ...removed], req.permissions);

    if (missing.length) {
      return fail(
        res,
        403,
        "PRIVILEGE_ESCALATION",
        `Không thể thêm hoặc bớt quyền bạn không có: ${missing.join(", ")}.`
      );
    }

    req.role.permissions = nextPerms;
    await req.role.save();
    const userCount = await countUsers(req.role._id);
    res.json(roleView(req.role, userCount));
  }
);

module.exports = router;
