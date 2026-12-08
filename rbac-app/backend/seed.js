require("dotenv").config();
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const Permission = require("./models/Permission");
const Role = require("./models/Role");
const User = require("./models/User");

const PERMISSIONS = [
  ["users:read", "Xem danh sách và chi tiết người dùng"],
  ["users:create", "Tạo người dùng"],
  ["users:update", "Sửa thông tin, khóa/mở khóa người dùng"],
  ["users:delete", "Xóa người dùng"],
  ["roles:read", "Xem role và quyền của role"],
  ["roles:create", "Tạo role"],
  ["roles:update", "Sửa role, thay bộ quyền của role"],
  ["roles:delete", "Xóa role"],
  ["roles:assign", "Gán / gỡ role cho người dùng"],
  ["permissions:read", "Xem danh mục quyền"],
].map(([code, description]) => ({
  code,
  resource: code.split(":")[0],
  action: code.split(":")[1],
  description,
}));

const ROLES = [
  {
    code: "super-admin",
    name: "Quản trị viên tối cao",
    description: "Toàn quyền quản trị hệ thống",
    isSystem: true,
    permissions: PERMISSIONS.map((p) => p.code),
  },
  {
    code: "user-manager",
    name: "Quản lý người dùng",
    description: "Quản lý tài khoản và gán vai trò phù hợp quyền hạn",
    isSystem: true,
    permissions: [
      "users:read",
      "users:create",
      "users:update",
      "roles:read",
      "roles:assign",
      "permissions:read",
    ],
  },
  {
    code: "auditor",
    name: "Kiểm toán viên",
    description: "Chỉ xem danh sách người dùng, vai trò và quyền",
    isSystem: true,
    permissions: ["users:read", "roles:read", "permissions:read"],
  },
  {
    code: "member",
    name: "Thành viên",
    description: "Vai trò mặc định, chỉ xem hồ sơ cá nhân",
    isSystem: true,
    permissions: [],
  },
  {
    code: "tro-giang",
    name: "Trợ giảng",
    description: "Vai trò tùy chỉnh hỗ trợ xem người dùng và vai trò",
    isSystem: false,
    permissions: ["users:read", "roles:read"],
  },
];

// Ghi chú: Hãy thay họ tên, MSSV, email của bạn và các thành viên nhóm trước khi chạy seed lên MongoDB Atlas.
// Lưu ý: GET /users mặc định sắp xếp theo -createdAt nên user tạo sau cùng sẽ hiện ở đầu danh sách.
const USERS = [
  {
    email: "gv.member@hust.edu.vn",
    fullName: "Tài khoản Giảng viên (Member)",
    phone: "+84900000004",
    password: "User@2026",
    roles: ["member"],
  },
  {
    email: "gv.auditor@hust.edu.vn",
    fullName: "Tài khoản Giảng viên (Auditor)",
    phone: "+84900000003",
    password: "User@2026",
    roles: ["auditor"],
  },
  {
    email: "gv.manager@hust.edu.vn",
    fullName: "Tài khoản Giảng viên (User Manager)",
    phone: "+84900000002",
    password: "User@2026",
    roles: ["user-manager"],
  },
  {
    email: "gv.admin@hust.edu.vn",
    fullName: "Tài khoản Giảng viên (Super Admin)",
    phone: "+84900000001",
    password: "Admin@2026",
    roles: ["super-admin"],
  },
  {
    email: "hoang.pham@sis.hust.edu.vn",
    fullName: "Phạm Minh Hoàng",
    phone: "+84912345605",
    password: "User@2026",
    roles: ["member"],
  },
  {
    email: "linh.nguyen@sis.hust.edu.vn",
    fullName: "Nguyễn Khánh Linh",
    phone: "+84912345604",
    password: "User@2026",
    roles: ["member"],
  },
  {
    email: "duc.tran@sis.hust.edu.vn",
    fullName: "Trần Anh Đức",
    phone: "+84912345603",
    password: "User@2026",
    roles: ["tro-giang"],
  },
  {
    email: "auditor.nhom@sis.hust.edu.vn",
    fullName: "Lê Minh Quân (Auditor nhóm)",
    phone: "+84912345602",
    password: "User@2026",
    roles: ["auditor"],
  },
  {
    email: "manager.nhom@sis.hust.edu.vn",
    fullName: "Trần Thị Thành Viên (User Manager nhóm)",
    phone: "+84912345601",
    password: "User@2026",
    roles: ["user-manager"],
  },
  {
    email: "20235453@sis.hust.edu.vn",
    fullName: "Trịnh Minh Tuấn",
    phone: "+84912345678",
    password: "Admin@2026",
    roles: ["super-admin"],
  },
];

async function seed() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    await Promise.all([
      Permission.deleteMany({}),
      Role.deleteMany({}),
      User.deleteMany({}),
    ]);
    await Promise.all([Permission.init(), Role.init(), User.init()]);

    await Permission.insertMany(PERMISSIONS);
    const roles = await Role.insertMany(ROLES);
    const roleId = Object.fromEntries(roles.map((r) => [r.code, r._id]));

    for (const u of USERS) {
      await User.create({
        email: u.email,
        fullName: u.fullName,
        phone: u.phone ?? null,
        passwordHash: await bcrypt.hash(u.password, 10),
        roles: u.roles.map((code) => roleId[code]),
      });
    }

    console.log(
      `Đã tạo ${PERMISSIONS.length} quyền, ${roles.length} vai trò, ${USERS.length} người dùng.`
    );
  } catch (err) {
    console.error("Seed error:", err.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

if (require.main === module) {
  seed();
}

module.exports = { PERMISSIONS, ROLES, USERS, seed };
