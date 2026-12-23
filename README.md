# Photography Portfolio

A minimal, gallery-first photography portfolio powered by a single Google Drive folder, automatically synced and optimized by GitHub Actions, and hosted on GitHub Pages.

## Structure

- `index.html` — Page layout and lightbox viewer
- `style.css` — Light, minimal gallery styling
- `config.js` — Photographer's name and optional subtitle
- `js/source.js` — Loads the synced `photos.json` manifest
- `js/app.js` — Gallery rendering and lightbox interaction
- `scripts/sync_drive.py` — Downloads photos from Google Drive via `gdown` and optimizes them into WebP thumbnails and full-size images
- `.github/workflows/deploy.yml` — Runs hourly (or on push / manual click) to sync photos and deploy to GitHub Pages

## Setup

1. Create a folder in Google Drive, drop your photos into it, and share **only that folder** as **Anyone with the link → Viewer**.
2. Copy the folder's URL (`https://drive.google.com/drive/folders/...`).
3. In GitHub repo **Settings → Secrets and variables → Actions**, add:
   - `GOOGLE_DRIVE_FOLDER_URL` — the folder URL (or just its folder ID)
4. In GitHub repo **Settings → Pages**, set **Source** to **GitHub Actions**.
5. Run **Sync Photos & Deploy** from the **Actions** tab.
