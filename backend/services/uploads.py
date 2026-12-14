import io, os, uuid
from flask import current_app
from PIL import Image, ImageOps
from . import storage

IMG_TYPES = {"image/jpeg", "image/png", "image/webp"}
MB = 1024 * 1024

def _size(file):
    file.stream.seek(0, os.SEEK_END); n = file.stream.tell(); file.stream.seek(0)
    return n

def _folder(name):
    path = os.path.join(current_app.config["UPLOAD_DIR"], name)
    os.makedirs(path, exist_ok=True)
    return path

def _save_image(file, folder, max_px, max_mb):
    if file.mimetype not in IMG_TYPES:
        raise ValueError("Images must be JPEG, PNG or WEBP.")
    if _size(file) > max_mb * MB:
        raise ValueError(f"Images must be under {max_mb} MB.")
    try:
        Image.open(file.stream).verify()          # really decode it; don't trust the extension
        file.stream.seek(0)
        img = ImageOps.exif_transpose(Image.open(file.stream)).convert("RGB")
    except Exception:
        raise ValueError("That file is not a valid image.")
    img.thumbnail((max_px, max_px))
    name = f"{uuid.uuid4().hex}.jpg"
    buf = io.BytesIO()
    img.save(buf, "JPEG", quality=86)
    return storage.store(buf.getvalue(), folder, name, "image/jpeg")

def save_avatar(file):
    return _save_image(file, "avatars", 512, 5)

def save_media(file, folder, max_video_mb=50):
    """Returns (url, 'image'|'video'). Images are re-encoded; MP4s are checked by magic bytes and size."""
    if file.mimetype in IMG_TYPES:
        return _save_image(file, folder, 1600, 10), "image"
    if file.mimetype == "video/mp4":
        if _size(file) > max_video_mb * MB:
            raise ValueError(f"Videos must be under {max_video_mb} MB.")
        head = file.stream.read(12); file.stream.seek(0)
        if head[4:8] != b"ftyp":
            raise ValueError("That file is not a valid MP4 video.")
        name = f"{uuid.uuid4().hex}.mp4"
        return storage.store(file.stream.read(), folder, name, "video/mp4"), "video"
    raise ValueError("Only JPEG, PNG, WEBP and MP4 files are allowed.")

def remove_file(url):
    storage.remove(url)

def save_chat_image(file):
    if file.mimetype not in IMG_TYPES: raise ValueError("Chat photos must be JPEG, PNG or WEBP.")
    return _save_image(file, "messages", 1280, 10)
