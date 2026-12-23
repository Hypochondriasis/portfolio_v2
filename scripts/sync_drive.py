#!/usr/bin/env python3
"""Sync photos from a shared Google Drive folder using gdown and build the static site."""

import hashlib
import json
import os
import re
import shutil
import sys
import tempfile
from pathlib import Path

import gdown
from PIL import Image, ImageOps

ROOT_DIR = Path(__file__).resolve().parent.parent
SITE_DIR = ROOT_DIR / "_site"
CACHE_DIR = ROOT_DIR / ".photo-cache"

THUMB_MAX_SIZE = 1000
FULL_MAX_SIZE = 2400
THUMB_QUALITY = 82
FULL_QUALITY = 88

IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp", ".tif", ".tiff", ".bmp", ".gif"}
STATIC_FILES = ["index.html", "style.css", "config.js"]
STATIC_DIRS = ["js"]


def natural_sort_key(path: Path):
    return [
        int(part) if part.isdigit() else part.lower()
        for part in re.split(r"(\d+)", path.name)
    ]


def file_sha256(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()[:16]


def save_resized_webp(img: Image.Image, dest: Path, max_size: int, quality: int, icc_profile):
    copy = img.copy()
    copy.thumbnail((max_size, max_size), Image.Resampling.LANCZOS)
    save_kwargs = {"format": "WEBP", "quality": quality, "method": 4}
    if icc_profile:
        save_kwargs["icc_profile"] = icc_profile
    copy.save(dest, **save_kwargs)


def process_photo(src_path: Path) -> dict | None:
    photo_id = file_sha256(src_path)
    cache_entry = CACHE_DIR / photo_id
    cached_thumb = cache_entry / "thumb.webp"
    cached_full = cache_entry / "full.webp"
    cached_meta = cache_entry / "meta.json"

    if cached_thumb.exists() and cached_full.exists() and cached_meta.exists():
        meta = json.loads(cached_meta.read_text(encoding="utf-8"))
        print(f"  [cached] {src_path.name}")
    else:
        print(f"  [build]  {src_path.name}")
        try:
            with Image.open(src_path) as img:
                icc_profile = img.info.get("icc_profile")
                img = ImageOps.exif_transpose(img)
                if img.mode != "RGB":
                    img = img.convert("RGB")

                width, height = img.size
                cache_entry.mkdir(parents=True, exist_ok=True)
                save_resized_webp(img, cached_thumb, THUMB_MAX_SIZE, THUMB_QUALITY, icc_profile)
                save_resized_webp(img, cached_full, FULL_MAX_SIZE, FULL_QUALITY, icc_profile)

                meta = {"width": width, "height": height}
                cached_meta.write_text(json.dumps(meta), encoding="utf-8")
        except Exception as exc:
            print(f"  [skip]   {src_path.name}: {exc}", file=sys.stderr)
            return None

    thumb_rel = f"photos/thumbs/{photo_id}.webp"
    full_rel = f"photos/full/{photo_id}.webp"

    shutil.copy2(cached_thumb, SITE_DIR / thumb_rel)
    shutil.copy2(cached_full, SITE_DIR / full_rel)

    return {
        "id": photo_id,
        "title": src_path.stem,
        "thumbUrl": thumb_rel,
        "fullUrl": full_rel,
        "width": meta["width"],
        "height": meta["height"],
    }


def prepare_site_dir():
    if SITE_DIR.exists():
        shutil.rmtree(SITE_DIR)

    (SITE_DIR / "photos" / "thumbs").mkdir(parents=True, exist_ok=True)
    (SITE_DIR / "photos" / "full").mkdir(parents=True, exist_ok=True)

    for filename in STATIC_FILES:
        shutil.copy2(ROOT_DIR / filename, SITE_DIR / filename)

    for dirname in STATIC_DIRS:
        shutil.copytree(ROOT_DIR / dirname, SITE_DIR / dirname)


def main():
    folder_input = os.environ.get("GOOGLE_DRIVE_FOLDER_URL", "").strip()
    if not folder_input:
        sys.exit("Error: GOOGLE_DRIVE_FOLDER_URL environment variable is not set.")

    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    prepare_site_dir()

    with tempfile.TemporaryDirectory() as tmpdir:
        download_dir = Path(tmpdir) / "drive"
        download_dir.mkdir()

        print("Downloading photos from Google Drive folder...")
        kwargs = {
            "output": str(download_dir),
            "quiet": False,
            "use_cookies": False,
            "remaining_ok": True,
        }
        if folder_input.startswith("http://") or folder_input.startswith("https://"):
            kwargs["url"] = folder_input
        else:
            kwargs["id"] = folder_input

        gdown.download_folder(**kwargs)

        # Flat gallery: only direct image files in the folder
        image_files = sorted(
            [
                p
                for p in download_dir.iterdir()
                if p.is_file() and p.suffix.lower() in IMAGE_EXTENSIONS
            ],
            key=natural_sort_key,
        )

        print(f"Found {len(image_files)} image(s).")
        manifest = []
        for path in image_files:
            entry = process_photo(path)
            if entry:
                manifest.append(entry)

    manifest_path = SITE_DIR / "photos.json"
    manifest_path.write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    print(f"Built site in {SITE_DIR} with {len(manifest)} photo(s).")


if __name__ == "__main__":
    main()
