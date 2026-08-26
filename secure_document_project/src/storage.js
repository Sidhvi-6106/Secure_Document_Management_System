const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { dataFile, uploadDir } = require("./config");
const { hashPassword } = require("./auth");

function emptyDatabase() {
  return {
    users: [],
    folders: [],
    documents: [],
    shares: [],
    activities: []
  };
}

function ensureStore(file = dataFile, uploads = uploadDir) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.mkdirSync(uploads, { recursive: true });
  if (!fs.existsSync(file)) {
    fs.writeFileSync(file, JSON.stringify(emptyDatabase(), null, 2));
  }
}

function readDb(file = dataFile) {
  ensureStore(file, uploadDir);
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

function writeDb(db, file = dataFile) {
  fs.writeFileSync(file, JSON.stringify(db, null, 2));
}

function now() {
  return new Date().toISOString();
}

function createId(prefix) {
  return `${prefix}_${crypto.randomUUID()}`;
}

function logActivity(db, actorId, action, entityType, entityId, details = {}) {
  db.activities.unshift({
    id: createId("act"),
    actorId,
    action,
    entityType,
    entityId,
    details,
    createdAt: now()
  });
}

function ensureDemoData(file = dataFile) {
  const db = readDb(file);
  if (db.users.length > 0) return;

  const createdAt = now();
  const adminId = createId("usr");
  const managerId = createId("usr");
  const viewerId = createId("usr");

  db.users.push(
    {
      id: adminId,
      name: "Sidhvi Admin",
      email: "admin@zenscope.test",
      passwordHash: hashPassword("Admin@123"),
      role: "ADMIN",
      createdAt
    },
    {
      id: managerId,
      name: "Divya Manager",
      email: "manager@zenscope.test",
      passwordHash: hashPassword("Manager@123"),
      role: "MANAGER",
      createdAt
    },
    {
      id: viewerId,
      name: "View Only User",
      email: "viewer@zenscope.test",
      passwordHash: hashPassword("Viewer@123"),
      role: "VIEWER",
      createdAt
    }
  );

  db.folders.push({
    id: createId("fld"),
    name: "Company Records",
    ownerId: adminId,
    parentId: null,
    createdAt,
    updatedAt: createdAt
  });

  logActivity(db, adminId, "SYSTEM_SEEDED", "system", "seed", {
    message: "Demo users and sample folder created."
  });

  writeDb(db, file);
}

module.exports = {
  createId,
  ensureDemoData,
  ensureStore,
  logActivity,
  now,
  readDb,
  writeDb
};
