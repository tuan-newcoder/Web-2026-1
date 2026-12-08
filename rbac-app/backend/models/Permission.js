const mongoose = require("mongoose");

const permissionSchema = new mongoose.Schema({
  code: { type: String, required: true, unique: true }, // vd: "users:read"
  resource: { type: String, required: true }, // vd: "users"
  action: { type: String, required: true }, // vd: "read"
  description: { type: String, default: "" },
});

module.exports = mongoose.model("Permission", permissionSchema);
