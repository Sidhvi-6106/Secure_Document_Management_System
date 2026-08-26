# ZenScope Secure Docs

A secure document management system built for the ZenScope internal evaluation brief. It supports authentication, role-based permissions, folders, uploads/downloads, file validation, metadata, search, document sharing, versions, and activity history.

## Quick Start

```bash
cd secure_document_project
npm start
```

Open `http://localhost:4000`.

No install step is required because the project uses Node.js built-in modules only. Use Node 18 or newer.

## Demo Accounts

| Role | Email | Password |
| --- | --- | --- |
| Admin | `admin@zenscope.test` | `Admin@123` |
| Manager | `manager@zenscope.test` | `Manager@123` |
| Viewer | `viewer@zenscope.test` | `Viewer@123` |

The first run creates these users and a sample folder in `data/database.json`.

## Features

- Authentication with signed HMAC tokens and PBKDF2 password hashing.
- Roles: `ADMIN`, `MANAGER`, and `VIEWER`.
- Backend-enforced document visibility and edit permissions.
- Folder creation and document organization.
- Upload/download flow with server-side file type, extension, and size validation.
- Document metadata: owner, type, size, upload date, update date, folder, version, and shares.
- Search by document name, original filename, and file type.
- Share documents with specific users as view-only or edit.
- Version history through replacement uploads.
- Activity history for uploads, downloads, shares, edits, folder changes, role changes, and login/register events.
- Static frontend served by the same Node server.

## Role Rules

- `ADMIN`: can view/manage every folder and document, update user roles, and share any document.
- `MANAGER`: can create folders, upload documents, manage owned documents, and edit documents shared with edit access.
- `VIEWER`: can only view/download documents explicitly shared with them.

## API Overview

- `POST /api/auth/login`
- `POST /api/auth/register`
- `GET /api/me`
- `GET /api/users`
- `PATCH /api/users/:id`
- `GET /api/folders`
- `POST /api/folders`
- `PATCH /api/folders/:id`
- `GET /api/documents?q=&folderId=`
- `POST /api/documents`
- `GET /api/documents/:id`
- `PATCH /api/documents/:id`
- `POST /api/documents/:id/versions`
- `GET /api/documents/:id/download`
- `POST /api/documents/:id/shares`
- `GET /api/documents/:id/activity`
- `GET /api/activity`

## Validation Choices

Allowed file types:

- PDF
- TXT
- CSV
- PNG
- JPG/JPEG
- DOCX
- XLSX

Default maximum file size is 5MB. Change it with `MAX_FILE_SIZE_MB` in `.env`.

## Testing

```bash
npm test
```

The tests run an isolated temporary server and verify:

- Login works.
- Folder creation works.
- Upload validation accepts allowed files.
- Disallowed file types are rejected.
- A viewer cannot access a private document by guessing its ID.
- Sharing grants view access.
- View-only sharing still blocks edits.
- Search and activity history work.

## Project Structure

```text
secure_document_project/
  public/          Browser UI
  src/             Node API, auth, storage, permissions
  tests/           Node test runner tests
  data/            Local JSON database, created at runtime
  uploads/         Stored files, created at runtime
```

## Assumptions Made

- This is an evaluation/demo build, so local JSON storage is used instead of a hosted database. The data model is still separated clearly enough to migrate to SQLite/PostgreSQL later.
- Uploads use JSON with base64 content instead of multipart form parsing to avoid extra dependencies and keep the project easy to run.
- New self-registered users become `VIEWER`; admins can promote them.
- Backend checks are the source of truth. The UI hides unavailable actions, but API routes still enforce permissions.

## Walkthrough Notes

One decision to explain: access checks live in `src/permissions.js` and are called inside every document/folder API route. This prevents URL or ID guessing from bypassing permissions.

One debugging point to mention: upload validation checks both MIME type and filename extension on the backend. A frontend-only check would be easy to bypass, so the server rejects mismatched or disallowed uploads before writing files.

One manual fix to mention: user-supplied document/folder/share data is escaped before rendering in the UI, and malformed tokens are rejected before signature comparison. These are small security details that matter in a document system.

## GitHub Later

After testing locally, initialize and push with:

```bash
git init
git add .
git commit -m "Build secure document management system"
git branch -M main
git remote add origin <your-new-github-repo-url>
git push -u origin main
```
