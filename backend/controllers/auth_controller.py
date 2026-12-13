import hashlib, re, secrets
from datetime import datetime, timedelta

import bcrypt
from flask import current_app, g, jsonify, request

from config.db import execute, query
from middleware.auth import create_token
from services.mailer import send_mail
from services.uploads import save_avatar

EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]{2,}$")
USERNAME_RE = re.compile(r"^[a-z0-9._]{3,30}$")

def password_error(pw):
    if len(pw) < 8: return "Password must be at least 8 characters."
    if not re.search(r"[a-z]", pw) or not re.search(r"[A-Z]", pw): return "Password needs upper and lower case letters."
    if not re.search(r"\d", pw): return "Password needs at least one number."
    return None

def hash_pw(pw): return bcrypt.hashpw(pw.encode(), bcrypt.gensalt(12)).decode()

def public_user(u):
    u = dict(u)
    u.pop("password_hash", None)
    return u

def register():
    form = request.form if request.form else (request.get_json(silent=True) or {})
    full_name = (form.get("full_name") or "").strip()
    username = (form.get("username") or "").strip().lower()
    email = (form.get("email") or "").strip().lower()
    password, confirm = form.get("password") or "", form.get("confirm_password") or ""

    errors = {}
    if len(full_name) < 2: errors["full_name"] = "Enter your full name."
    if not USERNAME_RE.match(username): errors["username"] = "Use 3-30 letters, numbers, dots or underscores."
    if not EMAIL_RE.match(email): errors["email"] = "Enter a valid email address."
    if (e := password_error(password)): errors["password"] = e
    if password != confirm: errors["confirm_password"] = "Passwords do not match."
    if not errors:
        if query("SELECT 1 FROM users WHERE username=%s", (username,), one=True): errors["username"] = "That username is taken."
        if query("SELECT 1 FROM users WHERE email=%s", (email,), one=True): errors["email"] = "An account with this email already exists."
    avatar = None
    file = request.files.get("profile_picture")
    if not errors and file and file.filename:
        try: avatar = save_avatar(file)
        except ValueError as ex: errors["profile_picture"] = str(ex)
    if errors:
        return jsonify(error="Please fix the highlighted fields.", fields=errors), 422

    uid = execute("INSERT INTO users (username, full_name, email, password_hash, profile_picture) VALUES (%s,%s,%s,%s,%s)",
                  (username, full_name, email, hash_pw(password), avatar))
    execute("INSERT INTO notification_settings (user_id) VALUES (%s)", (uid,))
    return jsonify(message="Account created. You can log in now."), 201

def login():
    data = request.get_json(silent=True) or {}
    ident = (data.get("identifier") or "").strip().lower()
    password = data.get("password") or ""
    remember = bool(data.get("remember"))
    if not ident or not password:
        return jsonify(error="Enter your email or username and password."), 422
    user = query("SELECT * FROM users WHERE (email=%s OR username=%s)", (ident, ident), one=True)
    # Compare against a dummy hash when user is missing so timing doesn't reveal which accounts exist.
    stored = user["password_hash"].encode() if user else b"$2b$12$C6UzMDM.H6dfI/f/IKcEeO5nY1m1b0r9mQ5xq6l7bJ0m3QpYwQy2a"
    ok = bcrypt.checkpw(password.encode(), stored) if len(stored) == 60 else False
    if not user or not ok:
        return jsonify(error="Incorrect email/username or password."), 401
    reactivated = not user["is_active"]
    if reactivated:
        execute("UPDATE users SET is_active=1 WHERE id=%s", (user["id"],)); user["is_active"] = 1
    token, _ = create_token(user["id"], remember)
    return jsonify(token=token, user=public_user(user), reactivated=reactivated)

def logout():
    claims = g.claims
    execute("INSERT IGNORE INTO revoked_tokens (jti, expires_at) VALUES (%s,%s)",
            (claims["jti"], datetime.utcfromtimestamp(claims["exp"])))
    execute("DELETE FROM revoked_tokens WHERE expires_at < UTC_TIMESTAMP()")
    return jsonify(message="Logged out.")

def me():
    return jsonify(user=public_user(g.user))

def forgot_password():
    email = ((request.get_json(silent=True) or {}).get("email") or "").strip().lower()
    generic = jsonify(message="If an account exists for that email, a reset link is on its way.")
    if not EMAIL_RE.match(email): return generic
    user = query("SELECT id, full_name FROM users WHERE email=%s AND is_active=1", (email,), one=True)
    if user:
        token = secrets.token_urlsafe(32)
        execute("INSERT INTO password_resets (user_id, token_hash, expires_at) VALUES (%s,%s,%s)",
                (user["id"], hashlib.sha256(token.encode()).hexdigest(), datetime.utcnow() + timedelta(hours=1)))
        link = f"{current_app.config['FRONTEND_URL']}/reset-password?token={token}"
        send_mail(email, "Reset your Glint password",
                  f"Hi {user['full_name']},\n\nUse this link within 1 hour to choose a new password:\n{link}\n\n"
                  "If you didn't ask for this, you can ignore this email.")
    return generic  # same response either way: never reveal whether an email is registered

def reset_password():
    data = request.get_json(silent=True) or {}
    token, pw, confirm = data.get("token") or "", data.get("password") or "", data.get("confirm_password") or ""
    if (e := password_error(pw)): return jsonify(error=e, fields={"password": e}), 422
    if pw != confirm: return jsonify(error="Passwords do not match.", fields={"confirm_password": "Passwords do not match."}), 422
    row = query("SELECT id, user_id FROM password_resets WHERE token_hash=%s AND used_at IS NULL AND expires_at > UTC_TIMESTAMP()",
                (hashlib.sha256(token.encode()).hexdigest(),), one=True)
    if not row: return jsonify(error="This reset link is invalid or has expired. Request a new one."), 400
    execute("UPDATE users SET password_hash=%s WHERE id=%s", (hash_pw(pw), row["user_id"]))
    execute("UPDATE password_resets SET used_at=UTC_TIMESTAMP() WHERE id=%s", (row["id"],))
    return jsonify(message="Password updated. Log in with your new password.")
