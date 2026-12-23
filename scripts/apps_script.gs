/**
 * Google Apps Script — Single-Folder Photo Sync Bridge
 *
 * Paste this into https://script.google.com (New Project), fill in FOLDER_ID
 * and SECRET_TOKEN, then click Deploy -> New deployment -> Web app:
 *   - Execute as: Me
 *   - Who has access: Anyone
 */

const FOLDER_ID = "PASTE_YOUR_FOLDER_ID_HERE";
const SECRET_TOKEN = "PASTE_ANY_RANDOM_SECRET_HERE";

function doGet(e) {
  if (!e || e.parameter.token !== SECRET_TOKEN) {
    return ContentService.createTextOutput(JSON.stringify({ error: "Unauthorized" }))
      .setMimeType(ContentService.MimeType.JSON);
  }

  // Download a single photo (verified to be directly inside FOLDER_ID)
  if (e.parameter.id) {
    const file = DriveApp.getFileById(e.parameter.id);
    if (!isInFolder(file, FOLDER_ID)) {
      return ContentService.createTextOutput(JSON.stringify({ error: "Forbidden" }))
        .setMimeType(ContentService.MimeType.JSON);
    }
    const base64 = Utilities.base64Encode(file.getBlob().getBytes());
    return ContentService.createTextOutput(base64)
      .setMimeType(ContentService.MimeType.TEXT);
  }

  // List all image files in FOLDER_ID (flat, no subfolders)
  const folder = DriveApp.getFolderById(FOLDER_ID);
  const files = folder.getFiles();
  const list = [];

  while (files.hasNext()) {
    const file = files.next();
    if (file.getMimeType().startsWith("image/") && !file.isTrashed()) {
      list.push({
        id: file.getId(),
        name: file.getName(),
        created: file.getDateCreated().getTime(),
        updated: file.getLastUpdated().getTime(),
      });
    }
  }

  list.sort((a, b) => b.created - a.created);

  return ContentService.createTextOutput(JSON.stringify(list))
    .setMimeType(ContentService.MimeType.JSON);
}

function isInFolder(file, folderId) {
  const parents = file.getParents();
  while (parents.hasNext()) {
    if (parents.next().getId() === folderId) return true;
  }
  return false;
}
