# Photography Portfolio

A minimal, gallery-first photography portfolio powered by a single private Google Drive folder, automatically synced and optimized by GitHub Actions, and hosted on GitHub Pages.

## Structure

- `index.html` — Page layout and lightbox viewer
- `style.css` — Light, minimal gallery styling
- `config.js` — Photographer's name and optional subtitle
- `js/source.js` — Loads the synced `photos.json` manifest
- `js/app.js` — Gallery rendering and lightbox interaction
- `scripts/sync_drive.py` — Downloads & optimizes photos from Google Drive into WebP thumbnails and full-size images
- `.github/workflows/deploy.yml` — Runs hourly (or on push / manual click) to sync photos and deploy to GitHub Pages

## Setup

1. Create a Google Cloud **Service Account** with the **Google Drive API** enabled and download its JSON key.
2. Share **one** private Google Drive folder with the service account's email address as **Viewer**.
3. In GitHub repo **Settings → Secrets and variables → Actions**, add:
   - `GOOGLE_DRIVE_FOLDER_ID` — the folder ID from the Google Drive URL
   - `GOOGLE_SERVICE_ACCOUNT_JSON` — the full contents of the downloaded JSON key
4. In GitHub repo **Settings → Pages**, set **Source** to **GitHub Actions**.
5. Run the **Sync Photos & Deploy** workflow from the **Actions** tab.
