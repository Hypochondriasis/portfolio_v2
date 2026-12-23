import { CONFIG } from "../config.js";
import { loadPhotos } from "./source.js";

const siteTitleEl = document.getElementById("site-title");
const siteSubtitleEl = document.getElementById("site-subtitle");
const statusEl = document.getElementById("status");
const galleryEl = document.getElementById("gallery");

const lightboxEl = document.getElementById("lightbox");
const lbImgEl = document.getElementById("lb-img");
const lbCloseEl = document.getElementById("lb-close");
const lbPrevEl = document.getElementById("lb-prev");
const lbNextEl = document.getElementById("lb-next");
const lbCounterEl = document.getElementById("lb-counter");

let photos = [];
let currentIndex = -1;
let lastFocusedEl = null;
let touchStartX = 0;

function applySiteMeta() {
  const title = CONFIG.siteTitle || "Photography";
  document.title = title;
  siteTitleEl.textContent = title;

  if (CONFIG.siteSubtitle) {
    siteSubtitleEl.textContent = CONFIG.siteSubtitle;
    siteSubtitleEl.hidden = false;
  }
}

function setStatus(html) {
  statusEl.innerHTML = html;
}

function renderGallery(items) {
  galleryEl.innerHTML = "";

  if (!items.length) {
    setStatus("No photos yet.");
    return;
  }

  setStatus("");
  const fragment = document.createDocumentFragment();

  items.forEach((photo, index) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "photo-item";
    button.setAttribute("aria-label", `View photo ${index + 1}`);

    if (photo.width && photo.height) {
      button.style.aspectRatio = `${photo.width} / ${photo.height}`;
    }

    const img = document.createElement("img");
    img.src = photo.thumbUrl;
    img.alt = photo.title || "";
    img.loading = "lazy";
    img.decoding = "async";

    const markLoaded = () => img.classList.add("is-loaded");
    if (img.complete && img.naturalWidth > 0) {
      markLoaded();
    } else {
      img.addEventListener("load", markLoaded, { once: true });
    }

    button.appendChild(img);
    button.addEventListener("click", () => openLightbox(index));
    fragment.appendChild(button);
  });

  galleryEl.appendChild(fragment);
}

function showPhoto(index) {
  if (!photos.length) return;

  currentIndex = (index + photos.length) % photos.length;
  const photo = photos[currentIndex];

  // Show the cached thumbnail immediately, then swap in the full-res image once ready
  lbImgEl.src = photo.thumbUrl;
  lbImgEl.alt = photo.title || "";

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

function bindLightboxEvents() {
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
}

async function init() {
  applySiteMeta();
  bindLightboxEvents();
  setStatus("Loading…");

  try {
    photos = await loadPhotos();
    renderGallery(photos);
  } catch (err) {
    if (err.code === "NOT_CONFIGURED") {
      setStatus(
        "Ready to connect. Add your Google Drive <code>folderId</code> and <code>apiKey</code> in <code>config.js</code>."
      );
    } else {
      console.error(err);
      setStatus("Could not load photos right now. Please try again later.");
    }
  }
}

init();
