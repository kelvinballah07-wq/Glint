
import os
from dotenv import load_dotenv

load_dotenv()

# Backend directory
BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


class Config:
    SECRET_KEY = os.getenv("SECRET_KEY", "dev-only-secret-change-me")

    # Database configuration
    DB_HOST = os.getenv("DB_HOST", "127.0.0.1")
    DB_PORT = int(os.getenv("DB_PORT", "3306"))
    DB_USER = os.getenv("DB_USER", "root")
    DB_PASSWORD = os.getenv("DB_PASSWORD", "")
    DB_NAME = os.getenv("DB_NAME", "glint")

    # TiDB SSL certificate
    DB_SSL_CA = os.getenv(
        "DB_SSL_CA",
        os.path.join(BASE_DIR, "certs", "isrgrootx1.pem")
    )

    FRONTEND_URL = os.getenv(
        "FRONTEND_URL",
        "http://localhost:5173"
    )

    CORS_ORIGINS = [
        o.strip()
        for o in os.getenv(
            "CORS_ORIGINS",
            "http://localhost:5173"
        ).split(",")
    ]

    MAIL_HOST = os.getenv("MAIL_HOST", "")
    MAIL_PORT = int(os.getenv("MAIL_PORT", "587"))
    MAIL_USER = os.getenv("MAIL_USER", "")
    MAIL_PASSWORD = os.getenv("MAIL_PASSWORD", "")
    MAIL_FROM = os.getenv(
        "MAIL_FROM",
        "Glint <no-reply@glint.local>"
    )

    UPLOAD_DIR = os.path.abspath(
        os.getenv(
            "UPLOAD_DIR",
            os.path.join(BASE_DIR, "uploads")
        )
    )

    MAX_CONTENT_LENGTH = 50 * 1024 * 1024
