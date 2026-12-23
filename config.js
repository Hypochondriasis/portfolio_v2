/**
 * Portfolio Configuration
 *
 * Edit this file to customize the site name and connect your Google Drive folder.
 */
export const CONFIG = {
  // Photographer's name (shown in the page header and browser tab)
  siteTitle: "Photography",

  // Optional short subtitle or contact email (leave empty "" to hide)
  siteSubtitle: "",

  // Data source: "google-drive" (live API) or "static" (for future GitHub Actions sync)
  source: "google-drive",

  // Google Drive settings (used when source === "google-drive")
  googleDrive: {
    // The ID of the single shared Google Drive folder
    // (the part after /folders/ in the folder's URL)
    folderId: "",

    // Your Google Cloud API key (restricted to Google Drive API + your site domain)
    apiKey: "",

    // Sort order: "createdTime desc" (newest first), "name" (alphabetical), or "modifiedTime desc"
    orderBy: "createdTime desc",
  },

  // Static manifest path (used if you ever switch to Option 2 / GitHub Actions)
  staticManifestUrl: "photos.json",
};
