"""Where uploaded media lives.
  * Supabase Storage when SUPABASE_URL + SUPABASE_SERVICE_KEY are set (use this in production: Render's disk is wiped on every deploy).
  * Otherwise the local uploads/ folder (fine for development).
Stored URLs are either '/uploads/...' (local) or a full https URL (Supabase); the frontend handles both."""
import os
from urllib.parse import quote

import requests
from flask import current_app


class StorageError(Exception):
    pass


def enabled():
    c = current_app.config
    return bool(c.get("SUPABASE_URL") and c.get("SUPABASE_SERVICE_KEY"))


def _headers(extra=None):
    key = current_app.config["SUPABASE_SERVICE_KEY"]
    return {"Authorization": f"Bearer {key}", "apikey": key, **(extra or {})}


def _public_base():
    c = current_app.config
    return f"{c['SUPABASE_URL']}/storage/v1/object/public/{c['SUPABASE_BUCKET']}/"


def store(data, folder, name, content_type):
    """Save bytes and return the URL to keep in the database."""
    path = f"{folder}/{name}"
    if enabled():
        c = current_app.config
        try:
            r = requests.post(f"{c['SUPABASE_URL']}/storage/v1/object/{c['SUPABASE_BUCKET']}/{quote(path)}", data=data, timeout=60,
                              headers=_headers({"Content-Type": content_type, "x-upsert": "true"}))
        except requests.RequestException as ex:
            current_app.logger.error("Supabase upload failed: %s", ex)
            raise StorageError("Couldn't reach file storage.") from ex
        if r.status_code >= 300:
            current_app.logger.error("Supabase upload failed (%s): %s", r.status_code, r.text[:300])
            raise StorageError("File storage rejected the upload.")
        return _public_base() + path
    folder_path = os.path.join(current_app.config["UPLOAD_DIR"], folder)
    os.makedirs(folder_path, exist_ok=True)
    with open(os.path.join(folder_path, name), "wb") as f:
        f.write(data)
    return f"/uploads/{path}"


def remove(url):
    """Best-effort delete. Never raises: a leftover file is better than a failed request."""
    if not url:
        return
    if url.startswith("/uploads/"):
        root = os.path.realpath(current_app.config["UPLOAD_DIR"])
        path = os.path.realpath(os.path.join(root, url[len("/uploads/"):]))
        if path.startswith(root + os.sep) and os.path.isfile(path):
            try: os.remove(path)
            except OSError: pass
    elif enabled() and url.startswith(_public_base()):
        c = current_app.config
        try:
            requests.delete(f"{c['SUPABASE_URL']}/storage/v1/object/{c['SUPABASE_BUCKET']}/{quote(url[len(_public_base()):])}", headers=_headers(), timeout=15)
        except requests.RequestException as ex:
            current_app.logger.warning("Supabase delete failed: %s", ex)
