#!/usr/bin/env python3
"""Sync photos from a single private Google Drive folder and build the static site."""

import io
import json
import os
import shutil
import sys
from pathlib import Path

from google.oauth2 import service_account
from googleapiclient.discovery import build
from googleapiclient.http import MediaIoBaseDownload
from PIL import Image, ImageOps

SCOPES = ["https://www.googleapis.com/auth/drive.readonly"]

ROOT_DIR = Path(__file__).resolve().parent.parent
SITE_DIR = ROOT_DIR / "_site"
CACHE_DIR = ROOT_DIR / ".photo-cache"

THUMB_MAX_SIZE = 1000
FULL_MAX_SIZE = 2400
THUMB_QUALITY = 82
FULL_QUALITY = 88

STATIC_FILES = ["index.html", "style.css", "config.js"]
STATIC_DIRS = ["js"]


def load_credentials():
    raw = os.environ.get("GOOGLE_SERVICE_ACCOUNT_JSON", "").strip()
    if not raw:
        sys.exit("Error: GOOGLE_SERVICE_ACCOUNT_JSON environment variable is not set.")

    # Allow passing either raw JSON (GitHub Secret) or a file path (local testing)
    if raw.startswith("{"):
        info = json.loads(raw)
        return service_account.Credentials.from_service_account_info(info, scopes=SCOPES)

    return service_account.Credentials.from_service_account_file(raw, scopes=SCOPES)


def list_drive_images(service, folder_id: str) -> list[dict]:
    files = []
    page_token = None
    query = f"'{folder_id}' in parents and mimeType contains 'image/' and trashed = false"

    while True:
        response = (
            service.files()
            .list(
                q=query,
                fields="nextPageToken, files(id, name, md5Checksum, createdTime)",
                orderBy="createdTime desc",
                pageSize=100,
                pageToken=page_token,
                supportsAllDrives=True,
                includeItemsFromAllDrives=True,
            )
            .execute()
        )
        files.extend(response.get("files", []))
        page_token = response.get("nextPageToken")
        if not page_token:
            break

    return files


def download_file_bytes(service, file_id: str) -> bytes:
    request = service.files().get_media(fileId=file_id, supportsAllDrives=True)
    buffer = io.BytesIO()
    downloader = MediaIoBaseDownload(buffer, request)
    done = False
    while not done:
        _, done = downloader.next_chunk()
    return buffer.getvalue()


def save_resized_webp(img: Image.Image, dest: Path, max_size: int, quality: int, icc_profile):
    copy = img.copy()
    copy.thumbnail((max_size, max_size), Image.Resampling.LANCZOS)
    save_kwargs = {"format": "WEBP", "quality": quality, "method": 4}
    if icc_profile:
        save_kwargs["icc_profile"] = icc_profile
    copy.save(dest, **save_kwargs)


def process_photo(service, file_info: dict) -> dict | None:
    file_id = file_info["id"]
    name = file_info["name"]
    checksum = file_info.get("md5Checksum") or file_info.get("createdTime", "v1")
    cache_key = f"{file_id}_{checksum}"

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
            raw_bytes = download_file_bytes(service, file_id)
            with Image.open(io.BytesIO(raw_bytes)) as img:
                icc_profile = img.info.get("icc_profile")
                img = ImageOps.exif_transpose(img)
                if img.mode not in ("RGB", "L"):
                    img = img.convert("RGB")
                elif img.mode == "L":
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
    folder_id = os.environ.get("GOOGLE_DRIVE_FOLDER_ID", "").strip()
    if not folder_id:
        sys.exit("Error: GOOGLE_DRIVE_FOLDER_ID environment variable is not set.")

    creds = load_credentials()
    service = build("drive", "v3", credentials=creds, cache_discovery=False)

    print("Listing photos in Google Drive folder...")
    files = list_drive_images(service, folder_id)
    print(f"Found {len(files)} image(s).")

    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    prepare_site_dir()

    manifest = []
    for file_info in files:
        entry = process_photo(service, file_info)
        if entry:
            manifest.append(entry)

    manifest_path = SITE_DIR / "photos.json"
    manifest_path.write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    print(f"Built site in {SITE_DIR} with {len(manifest)} photo(s).")


if __name__ == "__main__":
    main()
