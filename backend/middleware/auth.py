import uuid
from datetime import datetime, timedelta, timezone
from functools import wraps

import jwt
from flask import current_app, g, jsonify, request

from config.db import query

def create_token(user_id, remember=False):
    exp = datetime.now(timezone.utc) + (timedelta(days=30) if remember else timedelta(days=1))
    payload = {"sub": str(user_id), "jti": uuid.uuid4().hex, "exp": exp}
    return jwt.encode(payload, current_app.config["SECRET_KEY"], algorithm="HS256"), payload

def decode_token(token):
    return jwt.decode(token, current_app.config["SECRET_KEY"], algorithms=["HS256"])

def login_required(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        header = request.headers.get("Authorization", "")
        if not header.startswith("Bearer "):
            return jsonify(error="Authentication required."), 401
        try:
            claims = decode_token(header[7:])
        except jwt.ExpiredSignatureError:
            return jsonify(error="Your session expired. Log in again."), 401
        except jwt.InvalidTokenError:
            return jsonify(error="Invalid session. Log in again."), 401
        if query("SELECT 1 FROM revoked_tokens WHERE jti=%s", (claims["jti"],), one=True):
            return jsonify(error="You have been logged out. Log in again."), 401
        user = query("SELECT id, username, full_name, email, profile_picture, bio, website, location, "
                     "is_private, is_verified, created_at FROM users WHERE id=%s AND is_active=1",
                     (int(claims["sub"]),), one=True)
        if not user:
            return jsonify(error="Account not found."), 401
        g.user, g.claims = user, claims
        return fn(*args, **kwargs)
    return wrapper
