import { CONFIG } from "../config.js";
import { loadPhotos } from "./source.js";

const siteTitleEl = document.getElementById("site-title");
const siteSubtitleEl = document.getElementById("site-subtitle");
const photoCountEl = document.getElementById("photo-count");
const footerCopyEl = document.getElementById("footer-copy");
const statusEl = document.getElementById("status");
const galleryEl = document.getElementById("gallery");

const lightboxEl = document.getElementById("lightbox");
const lbImgEl = document.getElementById("lb-img");
const lbCloseEl = document.getElementById("lb-close");
const lbPrevEl = document.getElementById("lb-prev");
const lbNextEl = document.getElementById("lb-next");
const lbCounterEl = document.getElementById("lb-counter");

let photos = [];
let currentColumnCount = 0;
let currentIndex = -1;
let lastFocusedEl = null;
let touchStartX = 0;

function applySiteMeta() {
  const title = CONFIG.siteTitle || "Photography";
  document.title = title;
  siteTitleEl.textContent = title;
  footerCopyEl.textContent = `© ${new Date().getFullYear()} ${title}`;

  if (CONFIG.siteSubtitle) {
    siteSubtitleEl.textContent = CONFIG.siteSubtitle;
    siteSubtitleEl.hidden = false;
  }
}

function setStatus(html) {
  statusEl.innerHTML = html;
}

function getColumnCount() {
  const w = window.innerWidth;
  if (w <= 640) return 1;
  if (w <= 1024) return 2;
  return 3;
}

function createPhotoCard(photo, index) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "photo-item";
  button.setAttribute("aria-label", `View photo ${index + 1}`);

  // Reserve exact aspect ratio before the image loads so nothing ever shifts or jumps
  const width = photo.width || 4;
  const height = photo.height || 3;
  button.style.aspectRatio = `${width} / ${height}`;

  const img = document.createElement("img");
  img.src = photo.thumbUrl;
  img.alt = photo.title || "";
  img.loading = index < 6 ? "eager" : "lazy";
  img.decoding = "async";

  const markLoaded = () => {
    img.classList.add("is-loaded");
    button.classList.add("is-loaded");
  };

  if (img.complete && img.naturalWidth > 0) {
    markLoaded();
  } else {
    img.addEventListener("load", markLoaded, { once: true });
  }

  button.appendChild(img);
  button.addEventListener("click", () => openLightbox(index));
  return button;
}

/**
 * Deterministic shortest-column masonry layout.
 * Places each photo into the shortest flex column using its known aspect ratio,
 * eliminating the browser reflow/jumping bugs of CSS multi-column layouts.
 */
function renderGallery(items, force = false) {
  if (!items.length) {
    galleryEl.innerHTML = "";
    photoCountEl.textContent = "";
    setStatus("No photos yet.");
    return;
  }

  const colCount = getColumnCount();
  if (!force && colCount === currentColumnCount) {
    return;
  }
  currentColumnCount = colCount;

  setStatus("");
  photoCountEl.textContent = `${items.length} ${items.length === 1 ? "photograph" : "photographs"}`;

  const columns = Array.from({ length: colCount }, () => {
    const col = document.createElement("div");
    col.className = "gallery-col";
    return col;
  });
  const colHeights = new Array(colCount).fill(0);

  items.forEach((photo, index) => {
    // Pick the currently shortest column (tie-breaks left to right)
    let targetCol = 0;
    for (let i = 1; i < colCount; i++) {
      if (colHeights[i] < colHeights[targetCol]) {
        targetCol = i;
      }
    }

    const ratio = photo.width && photo.height ? photo.height / photo.width : 0.75;
    colHeights[targetCol] += ratio + 0.06; // include visual gap weight
    columns[targetCol].appendChild(createPhotoCard(photo, index));
  });

  const fragment = document.createDocumentFragment();
  columns.forEach((col) => fragment.appendChild(col));

  galleryEl.innerHTML = "";
  galleryEl.appendChild(fragment);
}

function showPhoto(index) {
  if (!photos.length) return;

  currentIndex = (index + photos.length) % photos.length;
  const photo = photos[currentIndex];

  lbImgEl.classList.remove("is-ready");
  lbImgEl.src = photo.thumbUrl;
  lbImgEl.alt = photo.title || "";
  requestAnimationFrame(() => lbImgEl.classList.add("is-ready"));

  const requestedIndex = currentIndex;
  const highRes = new Image();
  highRes.onload = () => {
    if (currentIndex === requestedIndex && !lightboxEl.hidden) {
      lbImgEl.src = photo.fullUrl;
    }
  };
  highRes.src = photo.fullUrl;

  const showNav = photos.length > 1;
  lbPrevEl.hidden = !showNav;
  lbNextEl.hidden = !showNav;
  lbCounterEl.textContent = showNav ? `${currentIndex + 1} / ${photos.length}` : "";
}

function openLightbox(index) {
  lastFocusedEl = document.activeElement;
  lightboxEl.hidden = false;
  document.body.classList.add("no-scroll");
  showPhoto(index);
  lbCloseEl.focus();
}

function closeLightbox() {
  lightboxEl.hidden = true;
  document.body.classList.remove("no-scroll");
  lbImgEl.src = "";
  currentIndex = -1;
  if (lastFocusedEl && typeof lastFocusedEl.focus === "function") {
    lastFocusedEl.focus();
  }
}

function bindEvents() {
  lbCloseEl.addEventListener("click", closeLightbox);
  lbPrevEl.addEventListener("click", () => showPhoto(currentIndex - 1));
  lbNextEl.addEventListener("click", () => showPhoto(currentIndex + 1));

  lightboxEl.addEventListener("click", (e) => {
    if (e.target === lightboxEl) {
      closeLightbox();
    }
  });

  document.addEventListener("keydown", (e) => {
    if (lightboxEl.hidden) return;
    if (e.key === "Escape") closeLightbox();
    else if (e.key === "ArrowLeft") showPhoto(currentIndex - 1);
    else if (e.key === "ArrowRight") showPhoto(currentIndex + 1);
  });

  lightboxEl.addEventListener(
    "touchstart",
    (e) => {
      touchStartX = e.changedTouches[0].screenX;
    },
    { passive: true }
  );

  lightboxEl.addEventListener(
    "touchend",
    (e) => {
      const deltaX = e.changedTouches[0].screenX - touchStartX;
      if (Math.abs(deltaX) > 45) {
        showPhoto(deltaX > 0 ? currentIndex - 1 : currentIndex + 1);
      }
    },
    { passive: true }
  );

  let resizeTimer;
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (photos.length) renderGallery(photos);
    }, 120);
  });
}

async function init() {
  applySiteMeta();
  bindEvents();
  setStatus("Loading…");

  try {
    photos = await loadPhotos();
    renderGallery(photos, true);
  } catch (err) {
    if (err.code === "NOT_SYNCED") {
      setStatus("Gallery is not synced yet. Run the GitHub Actions workflow to sync photos.");
    } else {
      console.error(err);
      setStatus("Could not load photos right now. Please try again later.");
    }
  }
}

init();
