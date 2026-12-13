from datetime import datetime, timedelta
from flask import jsonify, request
from config.db import execute, query
from services.helpers import USER_COLS, me, notify
from services.uploads import remove_file, save_media

# Active stories from me + people I follow (no blocks either way). "Expired" = expires_at passed; rows are filtered, not cron-deleted.
VISIBLE = ("s.expires_at > UTC_TIMESTAMP() AND (s.user_id=%(me)s OR s.user_id IN (SELECT following_id FROM follows WHERE follower_id=%(me)s)) "
           "AND NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.blocker_id=%(me)s AND b.blocked_id=s.user_id) OR (b.blocker_id=s.user_id AND b.blocked_id=%(me)s)) "
           "AND NOT EXISTS (SELECT 1 FROM story_hides sh WHERE sh.user_id=s.user_id AND sh.hidden_id=%(me)s)")

def create_story():
    f = request.form
    file = request.files.get("media")
    caption = (f.get("caption") or "").strip()[:300] or None
    overlay = (f.get("text_overlay") or "").strip()[:200] or None
    if not file or not file.filename: return jsonify(error="Choose a photo or video for your story."), 422
    try: url, kind = save_media(file, "stories", max_video_mb=30)
    except ValueError as ex: return jsonify(error=str(ex)), 422
    sid = execute("INSERT INTO stories (user_id, media_url, media_type, caption, text_overlay, expires_at) VALUES (%s,%s,%s,%s,%s,%s)",
                  (me(), url, kind, caption, overlay, datetime.utcnow() + timedelta(hours=24)))
    return jsonify(id=sid), 201

def tray():
    rows = query(f"SELECT s.id, s.user_id, s.media_url, s.media_type, s.caption, s.text_overlay, s.created_at, s.expires_at, "
                 f"{USER_COLS}, EXISTS(SELECT 1 FROM story_views v WHERE v.story_id=s.id AND v.viewer_id=%(me)s) AS viewed, "
                 "(SELECT COUNT(*) FROM story_views v WHERE v.story_id=s.id) AS view_count "
                 f"FROM stories s JOIN users u ON u.id=s.user_id WHERE u.is_active=1 AND {VISIBLE} ORDER BY s.created_at, s.id", {"me": me()})
    groups = {}
    for r in rows:
        is_me = r["user_id"] == me()
        g = groups.setdefault(r["user_id"], {"user": {"id": r["user_id"], "username": r["username"], "full_name": r["full_name"],
                                                     "profile_picture": r["profile_picture"], "is_verified": bool(r["is_verified"]), "is_me": is_me}, "stories": []})
        g["stories"].append({"id": r["id"], "media_url": r["media_url"], "media_type": r["media_type"], "caption": r["caption"],
                             "text_overlay": r["text_overlay"], "created_at": r["created_at"], "expires_at": r["expires_at"],
                             "viewed": bool(r["viewed"]) or is_me, "view_count": r["view_count"] if is_me else None})
    out = list(groups.values())
    for g in out:
        g["has_unviewed"] = any(not s["viewed"] for s in g["stories"])
        g["latest"] = g["stories"][-1]["created_at"]
    out.sort(key=lambda g: (not g["user"]["is_me"], not g["has_unviewed"], -g["latest"].timestamp()))
    for g in out: g.pop("latest")
    return jsonify(groups=out)

def view_story(id):
    s = query(f"SELECT s.id, s.user_id FROM stories s WHERE s.id=%(id)s AND {VISIBLE}", {"id": id, "me": me()}, one=True)
    if not s: return jsonify(error="Story not found or expired."), 404
    if s["user_id"] != me() and execute("INSERT IGNORE INTO story_views (story_id, viewer_id) VALUES (%s,%s)", (id, me())):
        notify(s["user_id"], "story", id)
    return jsonify(ok=True)

def viewers(id):
    if not query("SELECT 1 FROM stories WHERE id=%s AND user_id=%s", (id, me()), one=True): return jsonify(error="Story not found."), 404
    rows = query(f"SELECT {USER_COLS}, v.viewed_at FROM story_views v JOIN users u ON u.id=v.viewer_id WHERE v.story_id=%s ORDER BY v.viewed_at DESC", (id,))
    return jsonify(viewers=rows)

def delete_story(id):
    s = query("SELECT id, media_url FROM stories WHERE id=%s AND user_id=%s", (id, me()), one=True)
    if not s: return jsonify(error="Story not found."), 404
    execute("DELETE FROM stories WHERE id=%s", (id,)); remove_file(s["media_url"])
    return jsonify(message="Story deleted.")
