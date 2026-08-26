const fs = require("fs");
const path = require("path");
const http = require("http");
const { URL } = require("url");
const {
  allowedTypes,
  appName,
  dataFile,
  maxFileSizeBytes,
  port,
  uploadDir
} = require("./config");
const { hashPassword, signToken, verifyPassword, verifyToken } = require("./auth");
const {
  canCreate,
  canEditDocument,
  canManageDocument,
  canManageFolder,
  canViewDocument,
  canViewFolder
} = require("./permissions");
const {
  createId,
  ensureDemoData,
  ensureStore,
  logActivity,
  now,
  readDb,
  writeDb
} = require("./storage");

class ApiError extends Error {
  constructor(status, message, details = undefined) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

function publicUser(user) {
  if (!user) return null;
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    createdAt: user.createdAt
  };
}

function sendJson(res, status, body) {
  const data = JSON.stringify(body);
  res.writeHead(status, {
    "Content-Type": "application/json",
    "Content-Length": Buffer.byteLength(data)
  });
  res.end(data);
}

function parseBody(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > maxFileSizeBytes * 1.4 + 20000) {
        reject(new ApiError(413, "Request body is too large."));
        req.destroy();
      }
    });
    req.on("end", () => {
      if (!body) return resolve({});
      try {
        resolve(JSON.parse(body));
      } catch {
        reject(new ApiError(400, "Request body must be valid JSON."));
      }
    });
    req.on("error", reject);
  });
}

function serveStatic(req, res, pathname) {
  const publicDir = path.resolve(__dirname, "..", "public");
  const requested = pathname === "/" ? "/index.html" : pathname;
  const filePath = path.resolve(publicDir, `.${requested}`);
  if (!filePath.startsWith(publicDir)) throw new ApiError(403, "Invalid file path.");
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) return false;

  const ext = path.extname(filePath);
  const types = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".svg": "image/svg+xml"
  };
  res.writeHead(200, { "Content-Type": types[ext] || "application/octet-stream" });
  fs.createReadStream(filePath).pipe(res);
  return true;
}

function authenticate(req, db) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  const decoded = verifyToken(token);
  if (!decoded) throw new ApiError(401, "Authentication required.");
  const user = db.users.find((item) => item.id === decoded.sub);
  if (!user) throw new ApiError(401, "User no longer exists.");
  return user;
}

function validatePassword(password) {
  return typeof password === "string" && password.length >= 8;
}

function validateRole(role) {
  return ["ADMIN", "MANAGER", "VIEWER"].includes(role);
}

function getExtensionFromName(fileName) {
  return path.extname(String(fileName || "")).toLowerCase();
}

function validateUpload({ fileName, contentType, size, dataBase64 }) {
  if (!fileName || typeof fileName !== "string") throw new ApiError(400, "A file name is required.");
  if (!allowedTypes.has(contentType)) throw new ApiError(415, "This file type is not allowed.");
  if (!Number.isFinite(size) || size <= 0) throw new ApiError(400, "A valid file size is required.");
  if (size > maxFileSizeBytes) throw new ApiError(413, `Files must be ${maxFileSizeBytes / 1024 / 1024}MB or smaller.`);
  if (!dataBase64 || typeof dataBase64 !== "string") throw new ApiError(400, "File content is required.");

  const expectedExt = allowedTypes.get(contentType);
  const actualExt = getExtensionFromName(fileName);
  const compatible = expectedExt === ".jpg" ? [".jpg", ".jpeg"].includes(actualExt) : actualExt === expectedExt;
  if (!compatible) throw new ApiError(415, "The file extension does not match the declared file type.");

  const buffer = Buffer.from(dataBase64, "base64");
  if (buffer.length !== size) throw new ApiError(400, "Uploaded file size does not match its content.");
  return buffer;
}

function serializeDocument(db, user, document) {
  const owner = db.users.find((item) => item.id === document.ownerId);
  const folder = db.folders.find((item) => item.id === document.folderId);
  const shares = db.shares
    .filter((share) => share.documentId === document.id)
    .map((share) => ({
      ...share,
      user: publicUser(db.users.find((item) => item.id === share.userId))
    }));

  return {
    ...document,
    owner: owner ? publicUser(owner) : null,
    folder: folder ? { id: folder.id, name: folder.name } : null,
    shares: canManageDocument(db, user, document) ? shares : [],
    access: {
      canView: canViewDocument(db, user, document),
      canEdit: canEditDocument(db, user, document),
      canManage: canManageDocument(db, user, document)
    }
  };
}

function createRouter(options = {}) {
  const dbPath = options.dataFile || dataFile;
  const filesDir = options.uploadDir || uploadDir;
  ensureStore(dbPath, filesDir);
  ensureDemoData(dbPath);

  return async function router(req, res) {
    const parsedUrl = new URL(req.url, "http://localhost");
    const pathname = parsedUrl.pathname;

    try {
      if (!pathname.startsWith("/api/")) {
        if (serveStatic(req, res, pathname)) return;
        return sendJson(res, 404, { error: "Not found" });
      }

      const db = readDb(dbPath);
      const segments = pathname.split("/").filter(Boolean);
      const body = ["POST", "PUT", "PATCH", "DELETE"].includes(req.method) ? await parseBody(req) : {};

      if (pathname === "/api/health" && req.method === "GET") {
        return sendJson(res, 200, { ok: true, app: appName });
      }

      if (pathname === "/api/auth/register" && req.method === "POST") {
        const name = String(body.name || "").trim();
        const email = String(body.email || "").trim().toLowerCase();
        const password = String(body.password || "");
        if (!name || !email.includes("@")) throw new ApiError(400, "Name and a valid email are required.");
        if (!validatePassword(password)) throw new ApiError(400, "Password must be at least 8 characters.");
        if (db.users.some((user) => user.email === email)) throw new ApiError(409, "Email is already registered.");
        const role = db.users.length === 0 ? "ADMIN" : "VIEWER";
        const user = {
          id: createId("usr"),
          name,
          email,
          passwordHash: hashPassword(password),
          role,
          createdAt: now()
        };
        db.users.push(user);
        logActivity(db, user.id, "REGISTERED", "user", user.id);
        writeDb(db, dbPath);
        return sendJson(res, 201, { user: publicUser(user), token: signToken(user) });
      }

      if (pathname === "/api/auth/login" && req.method === "POST") {
        const email = String(body.email || "").trim().toLowerCase();
        const user = db.users.find((item) => item.email === email);
        if (!user || !verifyPassword(String(body.password || ""), user.passwordHash)) {
          throw new ApiError(401, "Invalid email or password.");
        }
        logActivity(db, user.id, "LOGGED_IN", "user", user.id);
        writeDb(db, dbPath);
        return sendJson(res, 200, { user: publicUser(user), token: signToken(user) });
      }

      const user = authenticate(req, db);

      if (pathname === "/api/me" && req.method === "GET") {
        return sendJson(res, 200, { user: publicUser(user) });
      }

      if (pathname === "/api/users" && req.method === "GET") {
        return sendJson(res, 200, { users: db.users.map(publicUser) });
      }

      if (segments[1] === "users" && segments[2] && req.method === "PATCH") {
        if (user.role !== "ADMIN") throw new ApiError(403, "Only admins can change user roles.");
        const target = db.users.find((item) => item.id === segments[2]);
        if (!target) throw new ApiError(404, "User not found.");
        if (!validateRole(body.role)) throw new ApiError(400, "Invalid role.");
        target.role = body.role;
        logActivity(db, user.id, "ROLE_UPDATED", "user", target.id, { role: body.role });
        writeDb(db, dbPath);
        return sendJson(res, 200, { user: publicUser(target) });
      }

      if (pathname === "/api/folders" && req.method === "GET") {
        const folders = db.folders.filter((folder) => canViewFolder(db, user, folder));
        return sendJson(res, 200, { folders });
      }

      if (pathname === "/api/folders" && req.method === "POST") {
        if (!canCreate(user)) throw new ApiError(403, "Your role cannot create folders.");
        const name = String(body.name || "").trim();
        if (!name) throw new ApiError(400, "Folder name is required.");
        if (body.parentId && !canManageFolder(user, db.folders.find((folder) => folder.id === body.parentId))) {
          throw new ApiError(403, "You cannot create a folder there.");
        }
        const timestamp = now();
        const folder = {
          id: createId("fld"),
          name,
          ownerId: user.id,
          parentId: body.parentId || null,
          createdAt: timestamp,
          updatedAt: timestamp
        };
        db.folders.push(folder);
        logActivity(db, user.id, "FOLDER_CREATED", "folder", folder.id, { name });
        writeDb(db, dbPath);
        return sendJson(res, 201, { folder });
      }

      if (segments[1] === "folders" && segments[2] && req.method === "PATCH") {
        const folder = db.folders.find((item) => item.id === segments[2]);
        if (!canManageFolder(user, folder)) throw new ApiError(403, "You cannot manage this folder.");
        if (body.name !== undefined) folder.name = String(body.name).trim() || folder.name;
        if (body.parentId !== undefined) folder.parentId = body.parentId || null;
        folder.updatedAt = now();
        logActivity(db, user.id, "FOLDER_UPDATED", "folder", folder.id, { name: folder.name });
        writeDb(db, dbPath);
        return sendJson(res, 200, { folder });
      }

      if (pathname === "/api/documents" && req.method === "GET") {
        const query = String(parsedUrl.searchParams.get("q") || "").toLowerCase();
        const folderId = parsedUrl.searchParams.get("folderId");
        const documents = db.documents
          .filter((document) => canViewDocument(db, user, document))
          .filter((document) => !folderId || document.folderId === folderId)
          .filter((document) => {
            if (!query) return true;
            return [document.name, document.fileType, document.originalName]
              .filter(Boolean)
              .some((value) => value.toLowerCase().includes(query));
          })
          .map((document) => serializeDocument(db, user, document));
        return sendJson(res, 200, { documents });
      }

      if (pathname === "/api/documents" && req.method === "POST") {
        if (!canCreate(user)) throw new ApiError(403, "Your role cannot upload documents.");
        const folder = db.folders.find((item) => item.id === body.folderId);
        if (body.folderId && !canViewFolder(db, user, folder)) throw new ApiError(403, "You cannot upload to this folder.");
        const buffer = validateUpload(body);
        const storedName = `${createId("docfile")}${allowedTypes.get(body.contentType)}`;
        fs.writeFileSync(path.join(filesDir, storedName), buffer);
        const timestamp = now();
        const version = {
          number: 1,
          storedName,
          size: buffer.length,
          uploadedBy: user.id,
          uploadedAt: timestamp
        };
        const document = {
          id: createId("doc"),
          name: String(body.name || body.fileName).trim(),
          originalName: body.fileName,
          ownerId: user.id,
          folderId: body.folderId || null,
          fileType: body.contentType,
          size: buffer.length,
          currentVersion: 1,
          versions: [version],
          createdAt: timestamp,
          updatedAt: timestamp
        };
        db.documents.push(document);
        logActivity(db, user.id, "DOCUMENT_UPLOADED", "document", document.id, {
          name: document.name,
          size: document.size,
          fileType: document.fileType
        });
        writeDb(db, dbPath);
        return sendJson(res, 201, { document: serializeDocument(db, user, document) });
      }

      if (segments[1] === "documents" && segments[2] && segments.length === 3 && req.method === "GET") {
        const document = db.documents.find((item) => item.id === segments[2]);
        if (!canViewDocument(db, user, document)) throw new ApiError(403, "You cannot view this document.");
        return sendJson(res, 200, { document: serializeDocument(db, user, document) });
      }

      if (segments[1] === "documents" && segments[2] && segments.length === 3 && req.method === "PATCH") {
        const document = db.documents.find((item) => item.id === segments[2]);
        if (!canEditDocument(db, user, document)) throw new ApiError(403, "You cannot edit this document.");
        if (body.name !== undefined) document.name = String(body.name).trim() || document.name;
        if (body.folderId !== undefined) {
          const folder = db.folders.find((item) => item.id === body.folderId);
          if (body.folderId && !canViewFolder(db, user, folder)) throw new ApiError(403, "You cannot move to this folder.");
          document.folderId = body.folderId || null;
        }
        document.updatedAt = now();
        logActivity(db, user.id, "DOCUMENT_UPDATED", "document", document.id, {
          name: document.name,
          folderId: document.folderId
        });
        writeDb(db, dbPath);
        return sendJson(res, 200, { document: serializeDocument(db, user, document) });
      }

      if (segments[1] === "documents" && segments[2] && segments[3] === "versions" && req.method === "POST") {
        const document = db.documents.find((item) => item.id === segments[2]);
        if (!canEditDocument(db, user, document)) throw new ApiError(403, "You cannot version this document.");
        const buffer = validateUpload(body);
        const storedName = `${createId("docfile")}${allowedTypes.get(body.contentType)}`;
        fs.writeFileSync(path.join(filesDir, storedName), buffer);
        const version = {
          number: document.currentVersion + 1,
          storedName,
          size: buffer.length,
          uploadedBy: user.id,
          uploadedAt: now()
        };
        document.versions.push(version);
        document.currentVersion = version.number;
        document.originalName = body.fileName;
        document.fileType = body.contentType;
        document.size = buffer.length;
        document.updatedAt = version.uploadedAt;
        logActivity(db, user.id, "DOCUMENT_VERSION_ADDED", "document", document.id, { version: version.number });
        writeDb(db, dbPath);
        return sendJson(res, 201, { document: serializeDocument(db, user, document) });
      }

      if (segments[1] === "documents" && segments[2] && segments[3] === "download" && req.method === "GET") {
        const document = db.documents.find((item) => item.id === segments[2]);
        if (!canViewDocument(db, user, document)) throw new ApiError(403, "You cannot download this document.");
        const version = document.versions.find((item) => item.number === document.currentVersion);
        const filePath = path.join(filesDir, version.storedName);
        if (!fs.existsSync(filePath)) throw new ApiError(404, "Stored file is missing.");
        logActivity(db, user.id, "DOCUMENT_DOWNLOADED", "document", document.id, { version: version.number });
        writeDb(db, dbPath);
        res.writeHead(200, {
          "Content-Type": document.fileType,
          "Content-Disposition": `attachment; filename="${document.originalName.replace(/"/g, "")}"`,
          "Content-Length": fs.statSync(filePath).size
        });
        return fs.createReadStream(filePath).pipe(res);
      }

      if (segments[1] === "documents" && segments[2] && segments[3] === "shares" && req.method === "POST") {
        const document = db.documents.find((item) => item.id === segments[2]);
        if (!canManageDocument(db, user, document)) throw new ApiError(403, "You cannot share this document.");
        const target = db.users.find((item) => item.email === String(body.email || "").toLowerCase());
        if (!target) throw new ApiError(404, "User to share with was not found.");
        if (target.id === document.ownerId) throw new ApiError(400, "Owners already have full access.");
        const permission = body.permission === "EDIT" ? "EDIT" : "VIEW";
        const existing = db.shares.find((share) => share.documentId === document.id && share.userId === target.id);
        if (existing) {
          existing.permission = permission;
        } else {
          db.shares.push({
            id: createId("shr"),
            documentId: document.id,
            userId: target.id,
            permission,
            createdBy: user.id,
            createdAt: now()
          });
        }
        logActivity(db, user.id, "DOCUMENT_SHARED", "document", document.id, {
          email: target.email,
          permission
        });
        writeDb(db, dbPath);
        return sendJson(res, 200, { document: serializeDocument(db, user, document) });
      }

      if (segments[1] === "documents" && segments[2] && segments[3] === "activity" && req.method === "GET") {
        const document = db.documents.find((item) => item.id === segments[2]);
        if (!canViewDocument(db, user, document)) throw new ApiError(403, "You cannot view activity for this document.");
        const activities = db.activities
          .filter((activity) => activity.entityId === document.id)
          .map((activity) => ({
            ...activity,
            actor: publicUser(db.users.find((item) => item.id === activity.actorId))
          }));
        return sendJson(res, 200, { activities });
      }

      if (pathname === "/api/activity" && req.method === "GET") {
        const visibleDocumentIds = new Set(
          db.documents.filter((document) => canViewDocument(db, user, document)).map((document) => document.id)
        );
        const activities = db.activities
          .filter((activity) => activity.entityType !== "document" || visibleDocumentIds.has(activity.entityId))
          .slice(0, 50)
          .map((activity) => ({
            ...activity,
            actor: publicUser(db.users.find((item) => item.id === activity.actorId))
          }));
        return sendJson(res, 200, { activities });
      }

      return sendJson(res, 404, { error: "Endpoint not found." });
    } catch (error) {
      if (error instanceof ApiError) {
        return sendJson(res, error.status, { error: error.message, details: error.details });
      }
      console.error(error);
      return sendJson(res, 500, { error: "Unexpected server error." });
    }
  };
}

function startServer(options = {}) {
  const server = http.createServer(createRouter(options));
  const listenPort = options.port ?? port;
  return new Promise((resolve) => {
    server.listen(listenPort, () => resolve(server));
  });
}

if (require.main === module) {
  startServer().then((server) => {
    const address = server.address();
    console.log(`${appName} running at http://localhost:${address.port}`);
  });
}

module.exports = {
  ApiError,
  createRouter,
  startServer
};
