import os
import re
from dotenv import load_dotenv

load_dotenv()

def _origin_rule(origin):
    """'https://glint-*.vercel.app' -> regex where * matches one hostname chunk. Plain origins stay exact strings."""
    if "*" not in origin:
        return origin
    return re.compile("^" + re.escape(origin).replace(r"\*", "[A-Za-z0-9-]+") + "$")

def origin_allowed(origin, environ=None):
    return any((r.match(origin) if hasattr(r, "match") else r == origin) for r in Config.CORS_RULES)

class Config:
    SECRET_KEY = os.getenv("SECRET_KEY", "dev-only-secret-change-me")
    DB_HOST = os.getenv("DB_HOST", "127.0.0.1")
    DB_PORT = int(os.getenv("DB_PORT", "3306"))
    DB_USER = os.getenv("DB_USER", "root")
    DB_PASSWORD = os.getenv("DB_PASSWORD", "")
    DB_NAME = os.getenv("DB_NAME", "glint")
    # TiDB Cloud (and most hosted MySQL) only accepts encrypted connections: set DB_SSL=true.
    # DB_SSL_CA is optional; the system certificate store is used when it's empty (right for TiDB Cloud on Render).
    DB_SSL = os.getenv("DB_SSL", "").lower() in ("1", "true", "yes")
    DB_SSL_CA = os.getenv("DB_SSL_CA", "")
    FRONTEND_URL = os.getenv("FRONTEND_URL", "http://localhost:5173")
    # Comma-separated. Wildcards allowed for Vercel's per-deployment URLs, e.g.
    #   CORS_ORIGINS=https://glint-bishop5.vercel.app,https://glint-*-bishop5.vercel.app
    CORS_ORIGINS = [o.strip().rstrip("/") for o in os.getenv("CORS_ORIGINS", "http://localhost:5173").split(",") if o.strip()]
    CORS_RULES = [_origin_rule(o) for o in CORS_ORIGINS]
    MAIL_HOST = os.getenv("MAIL_HOST", "")
    MAIL_PORT = int(os.getenv("MAIL_PORT", "587"))
    MAIL_USER = os.getenv("MAIL_USER", "")
    MAIL_PASSWORD = os.getenv("MAIL_PASSWORD", "")
    MAIL_FROM = os.getenv("MAIL_FROM", "Glint <no-reply@glint.local>")
    # Where uploaded photos/videos live. Set UPLOAD_DIR in .env to keep them OUTSIDE the project folder,
    # so replacing/re-unzipping the project never orphans the files your database points to.
    UPLOAD_DIR = os.path.abspath(os.getenv("UPLOAD_DIR") or os.path.join(os.path.dirname(os.path.dirname(__file__)), "uploads"))
    # Supabase Storage (recommended for production). Leave empty in development to use the local uploads folder.
    SUPABASE_URL = os.getenv("SUPABASE_URL", "").rstrip("/")
    SUPABASE_SERVICE_KEY = os.getenv("SUPABASE_SERVICE_KEY", "")   # SECRET: backend only, never put it in the frontend
    SUPABASE_BUCKET = os.getenv("SUPABASE_BUCKET", "glint-media")
    MAX_CONTENT_LENGTH = 50 * 1024 * 1024
