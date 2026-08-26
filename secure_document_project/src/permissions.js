function isAdmin(user) {
  return user.role === "ADMIN";
}

function isManager(user) {
  return user.role === "MANAGER";
}

function documentShare(db, documentId, userId) {
  return db.shares.find((share) => share.documentId === documentId && share.userId === userId);
}

function canCreate(user) {
  return isAdmin(user) || isManager(user);
}

function canViewDocument(db, user, document) {
  if (!document) return false;
  if (isAdmin(user)) return true;
  if (document.ownerId === user.id) return true;
  return Boolean(documentShare(db, document.id, user.id));
}

function canEditDocument(db, user, document) {
  if (!document) return false;
  if (isAdmin(user)) return true;
  if (document.ownerId === user.id) return true;
  const share = documentShare(db, document.id, user.id);
  return share?.permission === "EDIT";
}

function canManageDocument(db, user, document) {
  if (!document) return false;
  return isAdmin(user) || document.ownerId === user.id;
}

function canViewFolder(db, user, folder) {
  if (!folder) return false;
  if (isAdmin(user)) return true;
  if (folder.ownerId === user.id) return true;
  return db.documents.some((document) => document.folderId === folder.id && canViewDocument(db, user, document));
}

function canManageFolder(user, folder) {
  if (!folder) return false;
  return isAdmin(user) || folder.ownerId === user.id;
}

module.exports = {
  canCreate,
  canEditDocument,
  canManageDocument,
  canManageFolder,
  canViewDocument,
  canViewFolder
};
