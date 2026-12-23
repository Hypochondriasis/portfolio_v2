import { CONFIG } from "../config.js";

/**
 * Resize a Google Drive thumbnailLink to the requested max dimension.
 * Falls back to Google Drive's thumbnail endpoint if thumbnailLink is absent.
 */
function buildDriveImageUrl(file, size) {
  if (file.thumbnailLink) {
    if (/=[^/=]+$/.test(file.thumbnailLink)) {
      return file.thumbnailLink.replace(/=[^/=]+$/, `=s${size}`);
    }
    return `${file.thumbnailLink}=s${size}`;
  }
  return `https://drive.google.com/thumbnail?id=${encodeURIComponent(file.id)}&sz=w${size}`;
}

/**
 * Fetch all image files from a single public Google Drive folder (flat, no subfolders).
 */
async function fetchFromGoogleDrive() {
  const { folderId, apiKey, orderBy } = CONFIG.googleDrive;

  if (!folderId || !apiKey) {
    const err = new Error("NOT_CONFIGURED");
    err.code = "NOT_CONFIGURED";
    throw err;
  }

  const photos = [];
  let pageToken = "";

  do {
    const params = new URLSearchParams({
      q: `'${folderId}' in parents and mimeType contains 'image/' and trashed = false`,
      fields: "nextPageToken,files(id,name,thumbnailLink,imageMediaMetadata(width,height,rotation))",
      orderBy: orderBy || "createdTime desc",
      pageSize: "100",
      key: apiKey,
    });

    if (pageToken) {
      params.set("pageToken", pageToken);
    }

    const res = await fetch(`https://www.googleapis.com/drive/v3/files?${params}`);

    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      const message = body?.error?.message || `Google Drive API error (${res.status})`;
      throw new Error(message);
    }

    const data = await res.json();

    for (const file of data.files || []) {
      const meta = file.imageMediaMetadata || {};
      const rotated = meta.rotation === 90 || meta.rotation === 270;
      photos.push({
        id: file.id,
        title: file.name.replace(/\.[^.]+$/, ""),
        thumbUrl: buildDriveImageUrl(file, 1000),
        fullUrl: buildDriveImageUrl(file, 2400),
        width: (rotated ? meta.height : meta.width) || null,
        height: (rotated ? meta.width : meta.height) || null,
      });
    }

    pageToken = data.nextPageToken || "";
  } while (pageToken);

  return photos;
}

/**
 * Fetch photos from a static JSON manifest (for Option 2 / GitHub Actions sync).
 * Expected JSON format: [{ id, title, thumbUrl, fullUrl, width, height }, ...]
 */
async function fetchFromStaticManifest() {
  const res = await fetch(CONFIG.staticManifestUrl);
  if (!res.ok) {
    throw new Error(`Could not load ${CONFIG.staticManifestUrl} (${res.status})`);
  }
  return res.json();
}

/**
 * Load the list of photos from whichever source is configured in config.js.
 */
export async function loadPhotos() {
  if (CONFIG.source === "static") {
    return fetchFromStaticManifest();
  }
  return fetchFromGoogleDrive();
}
