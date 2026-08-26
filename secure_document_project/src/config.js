const path = require("path");

const ROOT_DIR = path.resolve(__dirname, "..");

module.exports = {
  appName: "ZenScope Secure Docs",
  port: Number(process.env.PORT || 4000),
  jwtSecret: process.env.JWT_SECRET || "dev-secret-change-me",
  maxFileSizeBytes: Number(process.env.MAX_FILE_SIZE_MB || 5) * 1024 * 1024,
  dataFile: process.env.DATA_FILE || path.join(ROOT_DIR, "data", "database.json"),
  uploadDir: process.env.UPLOAD_DIR || path.join(ROOT_DIR, "uploads"),
  allowedTypes: new Map([
    ["application/pdf", ".pdf"],
    ["text/plain", ".txt"],
    ["text/csv", ".csv"],
    ["image/png", ".png"],
    ["image/jpeg", ".jpg"],
    ["application/vnd.openxmlformats-officedocument.wordprocessingml.document", ".docx"],
    ["application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", ".xlsx"]
  ])
};
