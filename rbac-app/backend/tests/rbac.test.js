const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const jwt = require("jsonwebtoken");
const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");

process.env.JWT_SECRET = "test_secret_key_for_unit_tests";
process.env.ACCESS_TOKEN_TTL = "3600";
process.env.CORS_ORIGINS = "http://127.0.0.1:5500,http://localhost:5500";

const User = require("../models/User");
const Role = require("../models/Role");
const Permission = require("../models/Permission");
const { app } = require("../server");
const {
  escapeRegex,
  notAllowedFields,
  isObjectId,
  parsePaging,
  parseSort,
  userView,
} = require("../utils/http");
const { missingPermissions } = require("../utils/rbac");

function createHttpClient(server) {
  const { port } = server.address();
  return async function request(method, path, { headers = {}, body } = {}) {
    return await new Promise((resolve, reject) => {
      const req = http.request(
        { hostname: "127.0.0.1", port, path, method, headers },
        (res) => {
          let raw = "";
          res.on("data", (chunk) => {
            raw += chunk;
          });
          res.on("end", () => {
            let json = null;
            try {
              json = raw ? JSON.parse(raw) : null;
            } catch {
              json = raw;
            }
            resolve({ status: res.statusCode, headers: res.headers, body: json });
          });
        }
      );
      req.on("error", reject);
      if (body !== undefined) {
        req.write(typeof body === "string" ? body : JSON.stringify(body));
      }
      req.end();
    });
  };
}

test("Pure utilities: escapeRegex, isObjectId, parsePaging, parseSort, missingPermissions, userView", () => {
  assert.equal(escapeRegex("a.(b)+[c]"), "a\\.\\(b\\)\\+\\[c\\]");
  const oid = new mongoose.Types.ObjectId().toString();
  assert.equal(isObjectId(oid), true);
  assert.equal(isObjectId("abc"), false);

  const d1 = [];
  const p = parsePaging({ page: "0", limit: "500" }, d1);
  assert.equal(d1.length, 2);
  assert.equal(p.limit, 500);

  const d2 = [];
  const s = parseSort("-createdAt,password", ["fullName", "createdAt"], d2);
  assert.deepEqual(s, { createdAt: -1 });
  assert.equal(d2[0].issue, "FIELD_NOT_SORTABLE");

  assert.deepEqual(
    missingPermissions(["users:read", "users:delete"], new Set(["users:read"])),
    ["users:delete"]
  );

  assert.deepEqual(
    notAllowedFields({ email: "a", role: "admin" }, ["email"]).map((x) => x.issue),
    ["FIELD_NOT_ALLOWED"]
  );

  const view = userView({
    _id: oid,
    email: "a@b.c",
    fullName: "Test User",
    passwordHash: "secret",
    status: "active",
    roles: [{ _id: oid, code: "member", name: "Thành viên" }],
    createdAt: new Date("2026-01-01T00:00:00Z"),
    updatedAt: new Date("2026-01-01T00:00:00Z"),
  });
  assert.equal("passwordHash" in view, false);
  assert.equal("_id" in view, false);
  assert.equal(view.id, oid);
});

test("HTTP integration checks (mocked Mongoose models) for auth, RBAC, validation, CORS, errors", async (t) => {
  const originals = {
    userFindById: User.findById,
    userFindOne: User.findOne,
    userFind: User.find,
    userCount: User.countDocuments,
    userExists: User.exists,
    userUpdateOne: User.updateOne,
    roleFindById: Role.findById,
    roleFindOne: Role.findOne,
    roleFind: Role.find,
    permFind: Permission.find,
  };

  const superAdminRoleId = new mongoose.Types.ObjectId();
  const managerRoleId = new mongoose.Types.ObjectId();
  const memberRoleId = new mongoose.Types.ObjectId();

  const rolesById = {
    [String(superAdminRoleId)]: {
      _id: superAdminRoleId,
      code: "super-admin",
      name: "Quản trị viên tối cao",
      isSystem: true,
      permissions: [
        "users:read",
        "users:create",
        "users:update",
        "users:delete",
        "roles:read",
        "roles:create",
        "roles:update",
        "roles:delete",
        "roles:assign",
        "permissions:read",
      ],
      save: async () => {},
    },
    [String(managerRoleId)]: {
      _id: managerRoleId,
      code: "user-manager",
      name: "Quản lý người dùng",
      isSystem: true,
      permissions: ["users:read", "users:create", "users:update", "roles:read", "roles:assign"],
      save: async () => {},
    },
    [String(memberRoleId)]: {
      _id: memberRoleId,
      code: "member",
      name: "Thành viên",
      isSystem: true,
      permissions: [],
      save: async () => {},
    },
  };

  const adminId = new mongoose.Types.ObjectId();
  const managerId = new mongoose.Types.ObjectId();
  const memberId = new mongoose.Types.ObjectId();
  const lockedId = new mongoose.Types.ObjectId();

  const passHash = await bcrypt.hash("Admin@2026", 4);

  const usersById = {
    [String(adminId)]: {
      _id: adminId,
      email: "admin@sis.hust.edu.vn",
      fullName: "Admin",
      phone: null,
      status: "active",
      passwordHash: passHash,
      roles: [rolesById[String(superAdminRoleId)]],
      lastLoginAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      save: async () => {},
    },
    [String(managerId)]: {
      _id: managerId,
      email: "manager@sis.hust.edu.vn",
      fullName: "Manager",
      phone: null,
      status: "active",
      passwordHash: passHash,
      roles: [rolesById[String(managerRoleId)]],
      lastLoginAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      save: async () => {},
    },
    [String(memberId)]: {
      _id: memberId,
      email: "member@sis.hust.edu.vn",
      fullName: "Member",
      phone: null,
      status: "active",
      passwordHash: passHash,
      roles: [rolesById[String(memberRoleId)]],
      lastLoginAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      save: async () => {},
    },
    [String(lockedId)]: {
      _id: lockedId,
      email: "locked@sis.hust.edu.vn",
      fullName: "Locked",
      phone: null,
      status: "locked",
      passwordHash: passHash,
      roles: [rolesById[String(memberRoleId)]],
      lastLoginAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      save: async () => {},
    },
  };

  User.findById = (id) => ({
    populate: async () => usersById[String(id)] || null,
  });

  User.findOne = (filter) => {
    const found = Object.values(usersById).find((u) => {
      if (filter.email && u.email !== filter.email) return false;
      if (filter._id && String(u._id) !== String(filter._id)) return false;
      if (filter.status?.$ne && u.status === filter.status.$ne) return false;
      return true;
    });
    return {
      select: async () => found || null,
      populate: async () => found || null,
    };
  };

  Role.findById = async (id) => rolesById[String(id)] || null;
  Role.findOne = async (filter) =>
    Object.values(rolesById).find((r) => r.code === filter.code) || null;
  User.countDocuments = async () => 0;
  Permission.find = (filter = {}) => {
    const all = [
      { code: "users:read", resource: "users", action: "read", description: "Xem" },
      { code: "users:create", resource: "users", action: "create", description: "Tạo" },
      { code: "users:update", resource: "users", action: "update", description: "Sửa" },
      { code: "users:delete", resource: "users", action: "delete", description: "Xóa" },
      { code: "roles:read", resource: "roles", action: "read", description: "Xem role" },
      { code: "roles:assign", resource: "roles", action: "assign", description: "Gán role" },
    ];
    const filtered = filter.code?.$in
      ? all.filter((p) => filter.code.$in.includes(p.code))
      : all;
    const promise = Promise.resolve(filtered);
    promise.sort = async () => filtered;
    return promise;
  };

  t.after(() => {
    User.findById = originals.userFindById;
    User.findOne = originals.userFindOne;
    User.find = originals.userFind;
    User.countDocuments = originals.userCount;
    User.exists = originals.userExists;
    User.updateOne = originals.userUpdateOne;
    Role.findById = originals.roleFindById;
    Role.findOne = originals.roleFindOne;
    Role.find = originals.roleFind;
    Permission.find = originals.permFind;
  });

  const server = await new Promise((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });
  t.after(() => server.close());

  const req = createHttpClient(server);
  const adminToken = jwt.sign({ sub: String(adminId) }, process.env.JWT_SECRET);
  const managerToken = jwt.sign({ sub: String(managerId) }, process.env.JWT_SECRET);
  const memberToken = jwt.sign({ sub: String(memberId) }, process.env.JWT_SECRET);

  // T01: missing token -> 401
  const t01 = await req("GET", "/api/v1/users");
  assert.equal(t01.status, 401);
  assert.equal(t01.body.error.code, "UNAUTHENTICATED");

  // T02: member -> 403
  const t02 = await req("GET", "/api/v1/users", {
    headers: { Authorization: `Bearer ${memberToken}` },
  });
  assert.equal(t02.status, 403);
  assert.equal(t02.body.error.code, "FORBIDDEN");

  // Login locked -> 403 ACCOUNT_LOCKED
  const loginLocked = await req("POST", "/api/v1/auth/tokens", {
    headers: { "Content-Type": "application/json" },
    body: { grantType: "password", email: "locked@sis.hust.edu.vn", password: "Admin@2026" },
  });
  assert.equal(loginLocked.status, 403);
  assert.equal(loginLocked.body.error.code, "ACCOUNT_LOCKED");

  // Login valid -> 200
  const loginOk = await req("POST", "/api/v1/auth/tokens", {
    headers: { "Content-Type": "application/json" },
    body: { grantType: "password", email: "admin@sis.hust.edu.vn", password: "Admin@2026" },
  });
  assert.equal(loginOk.status, 200);
  assert.equal(loginOk.body.tokenType, "Bearer");

  // GET /me
  const meRes = await req("GET", "/api/v1/me", {
    headers: { Authorization: `Bearer ${managerToken}` },
  });
  assert.equal(meRes.status, 200);
  assert.equal("passwordHash" in meRes.body, false);
  assert.deepEqual(meRes.body.permissions, [
    "roles:assign",
    "roles:read",
    "users:create",
    "users:read",
    "users:update",
  ]);

  // T05: invalid query params -> 400 INVALID_QUERY_PARAMETER
  const t05 = await req("GET", "/api/v1/users?limit=500&q=a", {
    headers: { Authorization: `Bearer ${managerToken}` },
  });
  assert.equal(t05.status, 400);
  assert.equal(t05.body.error.code, "INVALID_QUERY_PARAMETER");
  assert.equal(t05.body.error.details.length, 2);

  // T11: PATCH /users/:id with disallowed field roles -> 400 FIELD_NOT_ALLOWED
  const t11 = await req("PATCH", `/api/v1/users/${memberId}`, {
    headers: {
      Authorization: `Bearer ${managerToken}`,
      "Content-Type": "application/json",
    },
    body: { roles: [String(managerRoleId)] },
  });
  assert.equal(t11.status, 400);
  assert.equal(t11.body.error.details[0].issue, "FIELD_NOT_ALLOWED");

  // T12: self lock -> 403 SELF_ACTION_FORBIDDEN
  const t12 = await req("PATCH", `/api/v1/users/${managerId}`, {
    headers: {
      Authorization: `Bearer ${managerToken}`,
      "Content-Type": "application/json",
    },
    body: { status: "locked" },
  });
  assert.equal(t12.status, 403);
  assert.equal(t12.body.error.code, "SELF_ACTION_FORBIDDEN");

  // T14: assign super-admin by user-manager -> 403 PRIVILEGE_ESCALATION
  const t14 = await req("PUT", `/api/v1/users/${memberId}/roles/${superAdminRoleId}`, {
    headers: { Authorization: `Bearer ${managerToken}` },
  });
  assert.equal(t14.status, 403);
  assert.equal(t14.body.error.code, "PRIVILEGE_ESCALATION");

  // T18: invalid ObjectId -> 404 USER_NOT_FOUND
  const t18 = await req("GET", "/api/v1/users/abc", {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(t18.status, 404);
  assert.equal(t18.body.error.code, "USER_NOT_FOUND");

  // T20: PUT /roles/<member>/permissions -> 409 SYSTEM_ROLE_PROTECTED
  const t20 = await req("PUT", `/api/v1/roles/${memberRoleId}/permissions`, {
    headers: {
      Authorization: `Bearer ${adminToken}`,
      "Content-Type": "application/json",
    },
    body: { permissions: ["users:read"] },
  });
  assert.equal(t20.status, 409);
  assert.equal(t20.body.error.code, "SYSTEM_ROLE_PROTECTED");

  // T22: unknown permission -> 400 PERMISSION_NOT_FOUND
  const t22 = await req("PUT", `/api/v1/roles/${memberRoleId}/permissions`, {
    headers: {
      Authorization: `Bearer ${adminToken}`,
      "Content-Type": "application/json",
    },
    body: { permissions: ["users:fly"] },
  });
  assert.equal(t22.status, 400);
  assert.equal(t22.body.error.code, "PERMISSION_NOT_FOUND");

  // T24: malformed JSON -> 400 MALFORMED_JSON
  const t24 = await req("POST", "/api/v1/users", {
    headers: {
      Authorization: `Bearer ${managerToken}`,
      "Content-Type": "application/json",
    },
    body: '{ "email": "broken',
  });
  assert.equal(t24.status, 400);
  assert.equal(t24.body.error.code, "MALFORMED_JSON");

  // 404 unknown route -> JSON ENDPOINT_NOT_FOUND
  const unknown = await req("GET", "/api/v1/unknown-endpoint", {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(unknown.status, 404);
  assert.equal(unknown.body.error.code, "ENDPOINT_NOT_FOUND");

  // CORS preflight OPTIONS for allowed origin
  const preflight = await req("OPTIONS", "/api/v1/users/123", {
    headers: {
      Origin: "http://127.0.0.1:5500",
      "Access-Control-Request-Method": "PATCH",
      "Access-Control-Request-Headers": "Authorization,Content-Type",
    },
  });
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers["access-control-allow-origin"], "http://127.0.0.1:5500");

  // DELETE self -> 403 SELF_ACTION_FORBIDDEN
  const delSelf = await req("DELETE", `/api/v1/users/${adminId}`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(delSelf.status, 403);
  assert.equal(delSelf.body.error.code, "SELF_ACTION_FORBIDDEN");

  // DELETE last super-admin by another super-admin -> 409 LAST_SUPER_ADMIN
  const otherAdminId = new mongoose.Types.ObjectId();
  usersById[String(otherAdminId)] = {
    _id: otherAdminId,
    email: "otheradmin@sis.hust.edu.vn",
    fullName: "Other Admin",
    status: "active",
    roles: [rolesById[String(superAdminRoleId)]],
    save: async () => {},
  };
  const delLastSa = await req("DELETE", `/api/v1/users/${adminId}`, {
    headers: { Authorization: `Bearer ${jwt.sign({ sub: String(otherAdminId) }, process.env.JWT_SECRET)}` },
  });
  assert.equal(delLastSa.status, 409);
  assert.equal(delLastSa.body.error.code, "LAST_SUPER_ADMIN");

  // DELETE system role -> 409 SYSTEM_ROLE_PROTECTED
  const delSysRole = await req("DELETE", `/api/v1/roles/${memberRoleId}`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(delSysRole.status, 409);
  assert.equal(delSysRole.body.error.code, "SYSTEM_ROLE_PROTECTED");

  // Delta privilege escalation on PUT /roles/:id/permissions (removing permission caller lacks)
  const partialUpdaterId = new mongoose.Types.ObjectId();
  const partialUpdaterRoleId = new mongoose.Types.ObjectId();
  const customRoleId = new mongoose.Types.ObjectId();
  rolesById[String(partialUpdaterRoleId)] = {
    _id: partialUpdaterRoleId,
    code: "partial-updater",
    name: "Partial Updater",
    isSystem: false,
    permissions: ["roles:update", "users:read"],
  };
  rolesById[String(customRoleId)] = {
    _id: customRoleId,
    code: "custom-role",
    name: "Custom Role",
    isSystem: false,
    permissions: ["users:read", "users:delete"],
    save: async () => {},
  };
  usersById[String(partialUpdaterId)] = {
    _id: partialUpdaterId,
    email: "partial@sis.hust.edu.vn",
    fullName: "Partial",
    status: "active",
    roles: [rolesById[String(partialUpdaterRoleId)]],
  };
  const partialToken = jwt.sign({ sub: String(partialUpdaterId) }, process.env.JWT_SECRET);
  const deltaEsc = await req("PUT", `/api/v1/roles/${customRoleId}/permissions`, {
    headers: {
      Authorization: `Bearer ${partialToken}`,
      "Content-Type": "application/json",
    },
    body: { permissions: ["users:read"] },
  });
  assert.equal(deltaEsc.status, 403);
  assert.equal(deltaEsc.body.error.code, "PRIVILEGE_ESCALATION");
});
