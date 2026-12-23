#!/usr/bin/env python3
"""Sync photos from a private Google Drive folder via Apps Script and build the static site."""

import base64
import io
import json
import os
import shutil
import sys
import urllib.parse
import urllib.request
from pathlib import Path

from PIL import Image, ImageOps

ROOT_DIR = Path(__file__).resolve().parent.parent
SITE_DIR = ROOT_DIR / "_site"
CACHE_DIR = ROOT_DIR / ".photo-cache"

THUMB_MAX_SIZE = 1000
FULL_MAX_SIZE = 2400
THUMB_QUALITY = 82
FULL_QUALITY = 88

STATIC_FILES = ["index.html", "style.css", "config.js"]
STATIC_DIRS = ["js"]


def fetch_text(url: str, timeout: int = 120) -> str:
    req = urllib.request.Request(url, headers={"User-Agent": "portfolio-sync/1.0"})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.read().decode("utf-8")


def build_url(base_url: str, params: dict) -> str:
    sep = "&" if "?" in base_url else "?"
    return f"{base_url}{sep}{urllib.parse.urlencode(params)}"


def list_drive_images(script_url: str, token: str) -> list[dict]:
    url = build_url(script_url, {"token": token})
    body = fetch_text(url)
    try:
        data = json.loads(body)
    except json.JSONDecodeError:
        sys.exit(
            "Error: Apps Script did not return JSON. "
            "Make sure the Web App is deployed with 'Who has access: Anyone'."
        )

    if isinstance(data, dict) and "error" in data:
        sys.exit(f"Error from Apps Script: {data['error']}")

    return data


def download_photo_bytes(script_url: str, token: str, file_id: str) -> bytes:
    url = build_url(script_url, {"token": token, "id": file_id})
    body = fetch_text(url)
    if body.startswith("{"):
        err = json.loads(body).get("error", "Unknown error")
        raise RuntimeError(err)
    return base64.b64decode(body)


def save_resized_webp(img: Image.Image, dest: Path, max_size: int, quality: int, icc_profile):
    copy = img.copy()
    copy.thumbnail((max_size, max_size), Image.Resampling.LANCZOS)
    save_kwargs = {"format": "WEBP", "quality": quality, "method": 4}
    if icc_profile:
        save_kwargs["icc_profile"] = icc_profile
    copy.save(dest, **save_kwargs)


def process_photo(script_url: str, token: str, file_info: dict) -> dict | None:
    file_id = file_info["id"]
    name = file_info["name"]
    version = str(file_info.get("updated") or file_info.get("created") or "v1")
    cache_key = f"{file_id}_{version}"

    cache_entry = CACHE_DIR / cache_key
    cached_thumb = cache_entry / "thumb.webp"
    cached_full = cache_entry / "full.webp"
    cached_meta = cache_entry / "meta.json"

    if cached_thumb.exists() and cached_full.exists() and cached_meta.exists():
        meta = json.loads(cached_meta.read_text(encoding="utf-8"))
        print(f"  [cached] {name}")
    else:
        print(f"  [sync]   {name}")
        try:
            raw_bytes = download_photo_bytes(script_url, token, file_id)
            with Image.open(io.BytesIO(raw_bytes)) as img:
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
            print(f"  [skip]   {name}: {exc}", file=sys.stderr)
            return None

    thumb_rel = f"photos/thumbs/{file_id}.webp"
    full_rel = f"photos/full/{file_id}.webp"

    shutil.copy2(cached_thumb, SITE_DIR / thumb_rel)
    shutil.copy2(cached_full, SITE_DIR / full_rel)

    return {
        "id": file_id,
        "title": Path(name).stem,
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
    script_url = os.environ.get("APPS_SCRIPT_URL", "").strip()
    token = os.environ.get("SYNC_SECRET", "").strip()

    if not script_url or not token:
        sys.exit("Error: APPS_SCRIPT_URL and SYNC_SECRET environment variables must be set.")

    print("Listing photos from Google Drive via Apps Script...")
    files = list_drive_images(script_url, token)
    print(f"Found {len(files)} image(s).")

    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    prepare_site_dir()

    manifest = []
    for file_info in files:
        entry = process_photo(script_url, token, file_info)
        if entry:
            manifest.append(entry)

    manifest_path = SITE_DIR / "photos.json"
    manifest_path.write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    print(f"Built site in {SITE_DIR} with {len(manifest)} photo(s).")


if __name__ == "__main__":
    main()
