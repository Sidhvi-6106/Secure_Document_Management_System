const state = {
  token: localStorage.getItem("secureDocsToken"),
  user: null,
  folders: [],
  documents: [],
  selectedFolderId: "",
  selectedDocument: null
};

const els = {
  authView: document.querySelector("#authView"),
  appView: document.querySelector("#appView"),
  loginForm: document.querySelector("#loginForm"),
  registerForm: document.querySelector("#registerForm"),
  logoutButton: document.querySelector("#logoutButton"),
  userName: document.querySelector("#userName"),
  userRole: document.querySelector("#userRole"),
  folderForm: document.querySelector("#folderForm"),
  folderList: document.querySelector("#folderList"),
  uploadFolderSelect: document.querySelector("#uploadFolderSelect"),
  moveFolderSelect: document.querySelector("#moveFolderSelect"),
  uploadForm: document.querySelector("#uploadForm"),
  documentList: document.querySelector("#documentList"),
  documentCount: document.querySelector("#documentCount"),
  searchInput: document.querySelector("#searchInput"),
  detailsEmpty: document.querySelector("#detailsEmpty"),
  detailsContent: document.querySelector("#detailsContent"),
  metadata: document.querySelector("#metadata"),
  moveForm: document.querySelector("#moveForm"),
  shareForm: document.querySelector("#shareForm"),
  versionForm: document.querySelector("#versionForm"),
  activityList: document.querySelector("#activityList"),
  toast: document.querySelector("#toast")
};

function toast(message, type = "success") {
  els.toast.textContent = message;
  els.toast.className = `toast ${type === "error" ? "error" : ""}`;
  setTimeout(() => els.toast.classList.add("hidden"), 3200);
}

async function api(path, options = {}) {
  const headers = {
    "Content-Type": "application/json",
    ...(options.headers || {})
  };
  if (state.token) headers.Authorization = `Bearer ${state.token}`;
  const response = await fetch(path, { ...options, headers });
  if (options.raw) return response;
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Request failed");
  return data;
}

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function formatDate(value) {
  return new Date(value).toLocaleString();
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
}

function canCreate() {
  return ["ADMIN", "MANAGER"].includes(state.user?.role);
}

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1]);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

function setView() {
  els.authView.classList.toggle("hidden", Boolean(state.user));
  els.appView.classList.toggle("hidden", !state.user);
  if (!state.user) return;
  els.userName.textContent = state.user.name;
  els.userRole.textContent = state.user.role;
  els.folderForm.style.display = canCreate() ? "" : "none";
  els.uploadForm.style.display = canCreate() ? "" : "none";
}

function renderFolders() {
  els.folderList.innerHTML = "";
  document.querySelector('[data-folder=""]').classList.toggle("active", state.selectedFolderId === "");

  for (const folder of state.folders) {
    const button = document.createElement("button");
    button.className = `folder-row ${state.selectedFolderId === folder.id ? "active" : ""}`;
    button.type = "button";
    button.dataset.folder = folder.id;
    button.textContent = folder.name;
    button.addEventListener("click", () => {
      state.selectedFolderId = folder.id;
      loadDocuments();
      renderFolders();
    });
    els.folderList.appendChild(button);
  }

  const options = ['<option value="">No folder</option>']
    .concat(state.folders.map((folder) => `<option value="${escapeHtml(folder.id)}">${escapeHtml(folder.name)}</option>`))
    .join("");
  els.uploadFolderSelect.innerHTML = options;
  els.moveFolderSelect.innerHTML = options;
}

function renderDocuments() {
  els.documentList.innerHTML = "";
  els.documentCount.textContent = `${state.documents.length} visible`;

  if (state.documents.length === 0) {
    els.documentList.innerHTML = '<div class="empty-state">No documents match this view.</div>';
    return;
  }

  for (const documentItem of state.documents) {
    const card = document.createElement("article");
    card.className = `document-card ${state.selectedDocument?.id === documentItem.id ? "active" : ""}`;
    card.innerHTML = `
      <div class="document-title">
        <strong>${escapeHtml(documentItem.name)}</strong>
        <div class="document-meta">
          <span class="badge">${escapeHtml(documentItem.fileType)}</span>
          <span>${formatBytes(documentItem.size)}</span>
          <span>v${documentItem.currentVersion}</span>
          <span>${escapeHtml(documentItem.folder?.name || "No folder")}</span>
        </div>
      </div>
      <div>
        <button class="secondary" type="button" data-download="${documentItem.id}">Download</button>
      </div>
    `;
    card.addEventListener("click", (event) => {
      if (event.target.dataset.download) return;
      selectDocument(documentItem);
    });
    card.querySelector("[data-download]").addEventListener("click", () => downloadDocument(documentItem));
    els.documentList.appendChild(card);
  }
}

function renderDetails() {
  const doc = state.selectedDocument;
  els.detailsEmpty.classList.toggle("hidden", Boolean(doc));
  els.detailsContent.classList.toggle("hidden", !doc);
  if (!doc) return;

  els.metadata.innerHTML = [
    ["Name", doc.name],
    ["Owner", doc.owner?.name || "Unknown"],
    ["Uploaded", formatDate(doc.createdAt)],
    ["Updated", formatDate(doc.updatedAt)],
    ["Type", doc.fileType],
    ["Size", formatBytes(doc.size)],
    ["Access", doc.access.canManage ? "Owner/manage" : doc.access.canEdit ? "Can edit" : "View only"],
    ["Shares", doc.shares.length ? doc.shares.map((share) => `${share.user?.name || "Unknown"}: ${share.permission}`).join(", ") : "None"]
  ]
    .map(([label, value]) => `<div class="metadata-row"><span>${escapeHtml(label)}</span><span>${escapeHtml(value)}</span></div>`)
    .join("");

  els.moveForm.name.value = doc.name;
  els.moveForm.folderId.value = doc.folderId || "";
  els.moveForm.style.display = doc.access.canEdit ? "" : "none";
  els.shareForm.style.display = doc.access.canManage ? "" : "none";
  els.versionForm.style.display = doc.access.canEdit ? "" : "none";
}

function renderActivity(activities) {
  els.activityList.innerHTML = activities.length
    ? activities
        .map(
          (activity) => `
            <div class="activity-item">
              <strong>${escapeHtml(activity.action.replaceAll("_", " "))}</strong> by ${escapeHtml(activity.actor?.name || "System")}
              <time>${formatDate(activity.createdAt)}</time>
            </div>
          `
        )
        .join("")
    : '<div class="empty-state">No activity yet.</div>';
}

async function loadFolders() {
  const data = await api("/api/folders");
  state.folders = data.folders;
  renderFolders();
}

async function loadDocuments() {
  const q = encodeURIComponent(els.searchInput.value.trim());
  const folder = state.selectedFolderId ? `&folderId=${state.selectedFolderId}` : "";
  const data = await api(`/api/documents?q=${q}${folder}`);
  state.documents = data.documents;
  if (state.selectedDocument) {
    state.selectedDocument = state.documents.find((doc) => doc.id === state.selectedDocument.id) || null;
  }
  renderDocuments();
  renderDetails();
}

async function selectDocument(documentItem) {
  const data = await api(`/api/documents/${documentItem.id}`);
  state.selectedDocument = data.document;
  renderDocuments();
  renderDetails();
  const activity = await api(`/api/documents/${documentItem.id}/activity`);
  renderActivity(activity.activities);
}

async function downloadDocument(documentItem) {
  const response = await api(`/api/documents/${documentItem.id}/download`, { raw: true });
  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: "Download failed" }));
    throw new Error(error.error);
  }
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = documentItem.originalName;
  link.click();
  URL.revokeObjectURL(url);
}

async function boot() {
  if (!state.token) return setView();
  try {
    const data = await api("/api/me");
    state.user = data.user;
    setView();
    await loadFolders();
    await loadDocuments();
  } catch {
    localStorage.removeItem("secureDocsToken");
    state.token = null;
    setView();
  }
}

document.querySelector('[data-folder=""]').addEventListener("click", () => {
  state.selectedFolderId = "";
  loadDocuments();
  renderFolders();
});

els.loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  try {
    const form = new FormData(els.loginForm);
    const data = await api("/api/auth/login", {
      method: "POST",
      body: JSON.stringify(Object.fromEntries(form))
    });
    state.token = data.token;
    state.user = data.user;
    localStorage.setItem("secureDocsToken", data.token);
    setView();
    await loadFolders();
    await loadDocuments();
    toast("Signed in");
  } catch (error) {
    toast(error.message, "error");
  }
});

els.registerForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  try {
    const form = new FormData(els.registerForm);
    const data = await api("/api/auth/register", {
      method: "POST",
      body: JSON.stringify(Object.fromEntries(form))
    });
    state.token = data.token;
    state.user = data.user;
    localStorage.setItem("secureDocsToken", data.token);
    els.registerForm.reset();
    setView();
    await loadFolders();
    await loadDocuments();
    toast("Account created");
  } catch (error) {
    toast(error.message, "error");
  }
});

els.logoutButton.addEventListener("click", () => {
  state.token = null;
  state.user = null;
  state.selectedDocument = null;
  localStorage.removeItem("secureDocsToken");
  setView();
});

els.folderForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  try {
    const form = new FormData(els.folderForm);
    await api("/api/folders", { method: "POST", body: JSON.stringify(Object.fromEntries(form)) });
    els.folderForm.reset();
    await loadFolders();
    toast("Folder created");
  } catch (error) {
    toast(error.message, "error");
  }
});

els.uploadForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  try {
    const form = new FormData(els.uploadForm);
    const file = form.get("file");
    const payload = {
      name: form.get("name") || file.name,
      folderId: form.get("folderId") || null,
      fileName: file.name,
      contentType: file.type || "text/plain",
      size: file.size,
      dataBase64: await fileToBase64(file)
    };
    await api("/api/documents", { method: "POST", body: JSON.stringify(payload) });
    els.uploadForm.reset();
    await loadDocuments();
    toast("Document uploaded");
  } catch (error) {
    toast(error.message, "error");
  }
});

els.searchInput.addEventListener("input", () => {
  clearTimeout(els.searchInput.timer);
  els.searchInput.timer = setTimeout(loadDocuments, 250);
});

els.moveForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  try {
    const form = new FormData(els.moveForm);
    const data = await api(`/api/documents/${state.selectedDocument.id}`, {
      method: "PATCH",
      body: JSON.stringify(Object.fromEntries(form))
    });
    state.selectedDocument = data.document;
    await loadDocuments();
    await selectDocument(data.document);
    toast("Document updated");
  } catch (error) {
    toast(error.message, "error");
  }
});

els.shareForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  try {
    const form = new FormData(els.shareForm);
    const data = await api(`/api/documents/${state.selectedDocument.id}/shares`, {
      method: "POST",
      body: JSON.stringify(Object.fromEntries(form))
    });
    state.selectedDocument = data.document;
    els.shareForm.reset();
    await selectDocument(data.document);
    toast("Document shared");
  } catch (error) {
    toast(error.message, "error");
  }
});

els.versionForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  try {
    const form = new FormData(els.versionForm);
    const file = form.get("file");
    const data = await api(`/api/documents/${state.selectedDocument.id}/versions`, {
      method: "POST",
      body: JSON.stringify({
        fileName: file.name,
        contentType: file.type || "text/plain",
        size: file.size,
        dataBase64: await fileToBase64(file)
      })
    });
    state.selectedDocument = data.document;
    els.versionForm.reset();
    await selectDocument(data.document);
    await loadDocuments();
    toast("Version uploaded");
  } catch (error) {
    toast(error.message, "error");
  }
});

boot();
