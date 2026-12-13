import bcrypt
from datetime import datetime
from flask import g, jsonify, request
from config.db import execute, query
from controllers.auth_controller import EMAIL_RE, hash_pw, password_error
from services.helpers import USER_COLS, me
from services.uploads import remove_file

def _check_password(pw):
    row = query("SELECT password_hash FROM users WHERE id=%s", (me(),), one=True)
    return bool(pw) and bcrypt.checkpw(pw.encode(), row["password_hash"].encode())

def _revoke_current():
    execute("INSERT IGNORE INTO revoked_tokens (jti, expires_at) VALUES (%s,%s)", (g.claims["jti"], datetime.utcfromtimestamp(g.claims["exp"])))

def change_email():
    d = request.get_json(silent=True) or {}
    email = (d.get("email") or "").strip().lower()
    if not EMAIL_RE.match(email): return jsonify(error="Enter a valid email address.", fields={"email": "Enter a valid email address."}), 422
    if not _check_password(d.get("password")): return jsonify(error="Your password is incorrect.", fields={"password": "Your password is incorrect."}), 403
    if query("SELECT 1 FROM users WHERE email=%s AND id<>%s", (email, me()), one=True):
        return jsonify(error="An account with this email already exists.", fields={"email": "An account with this email already exists."}), 422
    execute("UPDATE users SET email=%s WHERE id=%s", (email, me()))
    return jsonify(email=email)

def change_password():
    d = request.get_json(silent=True) or {}
    if not _check_password(d.get("current_password")): return jsonify(error="Your current password is incorrect.", fields={"current_password": "Your current password is incorrect."}), 403
    new = d.get("new_password") or ""
    if (e := password_error(new)): return jsonify(error=e, fields={"new_password": e}), 422
    if new != d.get("confirm_password"): return jsonify(error="Passwords do not match.", fields={"confirm_password": "Passwords do not match."}), 422
    execute("UPDATE users SET password_hash=%s WHERE id=%s", (hash_pw(new), me()))
    return jsonify(message="Password updated.")

def deactivate():
    if not _check_password((request.get_json(silent=True) or {}).get("password")): return jsonify(error="Your password is incorrect."), 403
    execute("UPDATE users SET is_active=0 WHERE id=%s", (me(),)); _revoke_current()
    return jsonify(message="Account deactivated. Log in again any time to reactivate it.")

def delete_account():
    if not _check_password((request.get_json(silent=True) or {}).get("password")): return jsonify(error="Your password is incorrect."), 403
    uid = me()
    files = [g.user["profile_picture"]]
    files += [r["media_url"] for r in query("SELECT m.media_url FROM post_media m JOIN posts p ON p.id=m.post_id WHERE p.user_id=%s", (uid,))]
    files += [r["media_url"] for r in query("SELECT media_url FROM stories WHERE user_id=%s", (uid,))]
    convs = [r["conversation_id"] for r in query("SELECT conversation_id FROM conversation_participants WHERE user_id=%s", (uid,))]
    if convs:    # both sides of a chat go away with the account
        files += [r["media_url"] for r in query("SELECT media_url FROM messages WHERE conversation_id IN %s AND media_url IS NOT NULL", (tuple(convs),))]
        execute("DELETE FROM conversations WHERE id IN %s", (tuple(convs),))
    _revoke_current()
    execute("DELETE FROM users WHERE id=%s", (uid,))
    for f in files: remove_file(f)
    return jsonify(message="Your account and everything on it was deleted.")

NOTIF_KEYS = ("likes", "comments", "follows", "messages")
def get_notification_settings():
    execute("INSERT IGNORE INTO notification_settings (user_id) VALUES (%s)", (me(),))
    row = query("SELECT likes, comments, follows, messages FROM notification_settings WHERE user_id=%s", (me(),), one=True)
    return jsonify(settings={k: bool(row[k]) for k in NOTIF_KEYS})

def update_notification_settings():
    d = request.get_json(silent=True) or {}
    execute("INSERT IGNORE INTO notification_settings (user_id) VALUES (%s)", (me(),))
    for k in NOTIF_KEYS:
        if k in d and isinstance(d[k], bool): execute(f"UPDATE notification_settings SET {k}=%s WHERE user_id=%s", (int(d[k]), me()))
    return get_notification_settings()

def story_hidden_list():
    return jsonify(users=query(f"SELECT {USER_COLS} FROM story_hides h JOIN users u ON u.id=h.hidden_id WHERE h.user_id=%s ORDER BY h.created_at DESC", (me(),)))

def story_hide_add():
    uid = (request.get_json(silent=True) or {}).get("user_id")
    if not isinstance(uid, int) or uid == me() or not query("SELECT 1 FROM users WHERE id=%s", (uid,), one=True): return jsonify(error="Choose someone else."), 422
    execute("INSERT IGNORE INTO story_hides (user_id, hidden_id) VALUES (%s,%s)", (me(), uid))
    return story_hidden_list()

def story_hide_remove(id):
    execute("DELETE FROM story_hides WHERE user_id=%s AND hidden_id=%s", (me(), id))
    return story_hidden_list()
