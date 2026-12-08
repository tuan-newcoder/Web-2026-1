const jwt = require("jsonwebtoken");
const User = require("../models/User");
const { fail } = require("../utils/http");

/**
 * Xác thực Bearer JWT token, nạp user hiện tại và tính tập quyền hiệu lực từ CSDL ở mỗi request.
 */
async function authenticate(req, res, next) {
  const match = (req.get("Authorization") || "").match(/^Bearer\s+(.+)$/i);
  if (!match) {
    return fail(
      res,
      401,
      "UNAUTHENTICATED",
      "Thiếu access token. Gửi header Authorization: Bearer <token>."
    );
  }

  let payload;
  try {
    payload = jwt.verify(match[1], process.env.JWT_SECRET);
  } catch (err) {
    return err.name === "TokenExpiredError"
      ? fail(
          res,
          401,
          "TOKEN_EXPIRED",
          "Access token đã hết hạn. Vui lòng đăng nhập lại."
        )
      : fail(res, 401, "INVALID_TOKEN", "Access token không hợp lệ.");
  }

  const user = await User.findById(payload.sub).populate("roles");
  if (!user || user.status !== "active") {
    return fail(
      res,
      401,
      "INVALID_TOKEN",
      "Phiên đăng nhập không còn hiệu lực."
    );
  }

  req.user = user;
  req.permissions = new Set(
    (user.roles || []).flatMap((r) => (r && r.permissions ? r.permissions : []))
  );
  next();
}

/**
 * Kiểm tra quyền hiệu lực của user theo danh sách mã permission yêu cầu.
 */
function requirePermission(...codes) {
  return (req, res, next) => {
    const missing = codes.filter((c) => !req.permissions.has(c));
    if (missing.length) {
      return fail(
        res,
        403,
        "FORBIDDEN",
        `Bạn không có quyền thực hiện thao tác này (cần: ${missing.join(", ")}).`
      );
    }
    next();
  };
}

module.exports = { authenticate, requirePermission };
