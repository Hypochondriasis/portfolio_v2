# Photography Portfolio

A minimal, gallery-first photography portfolio powered by a single Google Drive folder and hosted on GitHub Pages. No build step or dependencies required.

## Structure

- `index.html` — Page layout and lightbox viewer
- `style.css` — Light, minimal gallery styling
- `config.js` — Site title, Google Drive folder ID, and API key
- `js/source.js` — Photo loader (Google Drive API now; ready to switch to static `photos.json` later)
- `js/app.js` — Gallery rendering and lightbox interaction

## Setup

1. Share one Google Drive folder as **Anyone with the link → Viewer**.
2. Create a Google Cloud API key with the **Google Drive API** enabled (restrict it to your site's URL).
3. Put the folder ID and API key into `config.js`.
4. Deploy with GitHub Pages (root of `main` branch).
