# Photography Portfolio

A minimal, gallery-first photography portfolio powered by a single private Google Drive folder, automatically synced and optimized by GitHub Actions via Google Apps Script, and hosted on GitHub Pages.

## Structure

- `index.html` — Page layout and lightbox viewer
- `style.css` — Light, minimal gallery styling
- `config.js` — Photographer's name and optional subtitle
- `js/source.js` — Loads the synced `photos.json` manifest
- `js/app.js` — Gallery rendering and lightbox interaction
- `scripts/apps_script.gs` — Google Apps Script bridge (reads only the one configured folder)
- `scripts/sync_drive.py` — Downloads & optimizes photos into WebP thumbnails and full-size images
- `.github/workflows/deploy.yml` — Runs hourly (or on push / manual click) to sync photos and deploy to GitHub Pages

## Setup

1. Create a private folder in Google Drive and copy its **Folder ID** from the URL.
2. Go to https://script.google.com → **New project**, paste `scripts/apps_script.gs`, fill in `FOLDER_ID` and a random `SECRET_TOKEN`, then **Deploy → New deployment → Web app** (*Execute as: Me*, *Who has access: Anyone*).
3. In GitHub repo **Settings → Secrets and variables → Actions**, add:
   - `APPS_SCRIPT_URL` — the deployed Web App URL
   - `SYNC_SECRET` — the same `SECRET_TOKEN` you picked
4. In GitHub repo **Settings → Pages**, set **Source** to **GitHub Actions**.
5. Run **Sync Photos & Deploy** from the **Actions** tab.
