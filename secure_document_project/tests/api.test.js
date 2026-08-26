const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { startServer } = require("../src/server");

async function withServer() {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "secure-docs-test-"));
  const server = await startServer({
    port: 0,
    dataFile: path.join(tempDir, "database.json"),
    uploadDir: path.join(tempDir, "uploads")
  });
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  async function request(route, options = {}) {
    const response = await fetch(`${baseUrl}${route}`, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...(options.headers || {})
      }
    });
    const data = await response.json().catch(() => ({}));
    return { response, data };
  }

  return { baseUrl, request, server, tempDir };
}

async function login(request, email, password) {
  const { response, data } = await request("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password })
  });
  assert.equal(response.status, 200);
  return data;
}

test("secure document workflow enforces authentication, validation, sharing, and activity", async () => {
  const { request, server } = await withServer();
  test.after(() => server.close());

  const admin = await login(request, "admin@zenscope.test", "Admin@123");
  const viewer = await login(request, "viewer@zenscope.test", "Viewer@123");

  const createFolder = await request("/api/folders", {
    method: "POST",
    headers: { Authorization: `Bearer ${admin.token}` },
    body: JSON.stringify({ name: "Contracts" })
  });
  assert.equal(createFolder.response.status, 201);

  const fileText = "Confidential contract terms";
  const upload = await request("/api/documents", {
    method: "POST",
    headers: { Authorization: `Bearer ${admin.token}` },
    body: JSON.stringify({
      name: "ACME Contract",
      folderId: createFolder.data.folder.id,
      fileName: "contract.txt",
      contentType: "text/plain",
      size: Buffer.byteLength(fileText),
      dataBase64: Buffer.from(fileText).toString("base64")
    })
  });
  assert.equal(upload.response.status, 201);
  assert.equal(upload.data.document.currentVersion, 1);

  const blockedBeforeShare = await request(`/api/documents/${upload.data.document.id}`, {
    headers: { Authorization: `Bearer ${viewer.token}` }
  });
  assert.equal(blockedBeforeShare.response.status, 403);

  const rejectedType = await request("/api/documents", {
    method: "POST",
    headers: { Authorization: `Bearer ${admin.token}` },
    body: JSON.stringify({
      fileName: "script.js",
      contentType: "application/javascript",
      size: 7,
      dataBase64: Buffer.from("alert()").toString("base64")
    })
  });
  assert.equal(rejectedType.response.status, 415);

  const share = await request(`/api/documents/${upload.data.document.id}/shares`, {
    method: "POST",
    headers: { Authorization: `Bearer ${admin.token}` },
    body: JSON.stringify({ email: "viewer@zenscope.test", permission: "VIEW" })
  });
  assert.equal(share.response.status, 200);

  const visibleAfterShare = await request(`/api/documents/${upload.data.document.id}`, {
    headers: { Authorization: `Bearer ${viewer.token}` }
  });
  assert.equal(visibleAfterShare.response.status, 200);
  assert.equal(visibleAfterShare.data.document.access.canEdit, false);

  const editDenied = await request(`/api/documents/${upload.data.document.id}`, {
    method: "PATCH",
    headers: { Authorization: `Bearer ${viewer.token}` },
    body: JSON.stringify({ name: "Viewer rename attempt" })
  });
  assert.equal(editDenied.response.status, 403);

  const search = await request("/api/documents?q=acme", {
    headers: { Authorization: `Bearer ${viewer.token}` }
  });
  assert.equal(search.response.status, 200);
  assert.equal(search.data.documents.length, 1);

  const activity = await request(`/api/documents/${upload.data.document.id}/activity`, {
    headers: { Authorization: `Bearer ${admin.token}` }
  });
  assert.equal(activity.response.status, 200);
  assert.ok(activity.data.activities.some((item) => item.action === "DOCUMENT_SHARED"));
});
