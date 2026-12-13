import json
from flask import jsonify, request
from config.db import execute, query
from services.helpers import USER_COLS, can_view_user, me, notify, notify_mentions, sync_hashtags
from services.posts import fetch_posts, get_post
from services.uploads import remove_file, save_media

VISIBILITIES = ("public", "followers", "draft")

def _cursor_page(where, params, limit=10, **kw):
    cur = request.args.get("cursor", type=int)
    if cur: where, params = f"({where}) AND p.id < %(cur)s", {**params, "cur": cur}
    rows, more = fetch_posts(where, params, limit=limit, **kw)
    return jsonify(posts=rows, next_cursor=rows[-1]["id"] if more and rows else None)

def feed():
    where = ("(p.user_id=%(me)s OR p.user_id IN (SELECT following_id FROM follows WHERE follower_id=%(me)s)"
             " OR (p.visibility='public' AND p.created_at > UTC_TIMESTAMP() - INTERVAL 7 DAY))")
    return _cursor_page(where, {})

def saved():
    return _cursor_page("p.id IN (SELECT post_id FROM saved_posts WHERE user_id=%(me)s)", {})

def drafts():
    return _cursor_page("1=1", {}, drafts=True)

def user_posts(id):
    u = query("SELECT id, is_private FROM users WHERE id=%s AND is_active=1", (id,), one=True)
    if not u: return jsonify(error="User not found."), 404
    can, rel = can_view_user(u)
    if rel["blocked_by"]: return jsonify(error="User not found."), 404
    if not can: return jsonify(error="This account is private."), 403
    tab = request.args.get("tab", "posts")
    if tab == "tagged": where = "p.id IN (SELECT post_id FROM post_tags WHERE user_id=%(uid)s)"
    elif tab == "reels": where = "p.user_id=%(uid)s AND EXISTS (SELECT 1 FROM post_media m WHERE m.post_id=p.id AND m.media_type='video')"
    else: where = "p.user_id=%(uid)s"
    return _cursor_page(where, {"uid": id}, limit=12)

def create_post():
    f = request.form
    caption = (f.get("caption") or "").strip()
    location = (f.get("location") or "").strip() or None
    visibility = f.get("visibility", "public")
    files = [x for x in request.files.getlist("media") if x and x.filename]
    if visibility not in VISIBILITIES: return jsonify(error="Invalid visibility."), 422
    if not files: return jsonify(error="Add at least one photo or video."), 422
    if len(files) > 10: return jsonify(error="You can add up to 10 files per post."), 422
    if len(caption) > 2200: return jsonify(error="Caption can be up to 2,200 characters."), 422
    if location and len(location) > 100: return jsonify(error="Location is too long."), 422
    try: tag_names = [str(t).lower() for t in json.loads(f.get("tags") or "[]")][:20]
    except (ValueError, TypeError): return jsonify(error="Invalid tags."), 422

    saved_files = []
    try:
        for x in files: saved_files.append(save_media(x, "posts"))
    except ValueError as ex:
        for url, _ in saved_files: remove_file(url)
        return jsonify(error=str(ex)), 422
    try:
        pid = execute("INSERT INTO posts (user_id, caption, location, visibility) VALUES (%s,%s,%s,%s)", (me(), caption or None, location, visibility))
        for i, (url, kind) in enumerate(saved_files):
            execute("INSERT INTO post_media (post_id, media_url, media_type, display_order) VALUES (%s,%s,%s,%s)", (pid, url, kind, i))
        sync_hashtags(pid, caption)
        tagged = set()
        if tag_names:
            for u in query("SELECT id FROM users WHERE username IN %s AND is_active=1 AND id<>%s", (tuple(tag_names), me())):
                execute("INSERT IGNORE INTO post_tags (post_id, user_id) VALUES (%s,%s)", (pid, u["id"])); tagged.add(u["id"])
        if visibility != "draft":
            for uid in tagged: notify(uid, "mention", pid)
            notify_mentions(caption, pid, skip=tagged)
    except Exception:
        execute("DELETE FROM posts WHERE id=%s", (pid,)) if "pid" in locals() else None
        for url, _ in saved_files: remove_file(url)
        raise
    return jsonify(post=get_post(pid, drafts_ok=True)), 201

def read_post(id):
    p = get_post(id, drafts_ok=True)
    return (jsonify(post=p) if p else (jsonify(error="Post not found."), 404))

def _own(id):
    return query("SELECT id, visibility, user_id FROM posts WHERE id=%s AND user_id=%s", (id, me()), one=True)

def update_post(id):
    row = _own(id)
    if not row: return jsonify(error="Post not found."), 404
    data = request.get_json(silent=True) or {}
    sets, args = [], []
    if "caption" in data:
        c = (data["caption"] or "").strip()
        if len(c) > 2200: return jsonify(error="Caption can be up to 2,200 characters."), 422
        sets.append("caption=%s"); args.append(c or None)
    if "location" in data:
        sets.append("location=%s"); args.append((data["location"] or "").strip()[:100] or None)
    if "visibility" in data:
        if data["visibility"] not in VISIBILITIES: return jsonify(error="Invalid visibility."), 422
        sets.append("visibility=%s"); args.append(data["visibility"])
        if row["visibility"] == "draft" and data["visibility"] != "draft": sets.append("created_at=UTC_TIMESTAMP()")
    if sets: execute(f"UPDATE posts SET {', '.join(sets)} WHERE id=%s", (*args, id))
    p = get_post(id, drafts_ok=True)
    if "caption" in data: sync_hashtags(id, p["caption"])
    if row["visibility"] == "draft" and p["visibility"] != "draft": notify_mentions(p["caption"], id)
    return jsonify(post=p)

def delete_post(id):
    if not _own(id): return jsonify(error="Post not found."), 404
    urls = [m["media_url"] for m in query("SELECT media_url FROM post_media WHERE post_id=%s", (id,))]
    execute("DELETE FROM posts WHERE id=%s", (id,))
    for u in urls: remove_file(u)
    return jsonify(message="Post deleted.")

def _visible(id):
    p = get_post(id)
    return p

def like(id):
    p = _visible(id)
    if not p: return jsonify(error="Post not found."), 404
    if execute("INSERT IGNORE INTO likes (user_id, post_id) VALUES (%s,%s)", (me(), id)): notify(p["user"]["id"], "like", id)
    return _like_state(id)

def unlike(id):
    if not _visible(id): return jsonify(error="Post not found."), 404
    execute("DELETE FROM likes WHERE user_id=%s AND post_id=%s", (me(), id))
    return _like_state(id)

def _like_state(id):
    n = query("SELECT COUNT(*) AS n FROM likes WHERE post_id=%s", (id,), one=True)["n"]
    return jsonify(like_count=n, liked=bool(query("SELECT 1 FROM likes WHERE post_id=%s AND user_id=%s", (id, me()), one=True)))

def likes(id):
    if not _visible(id): return jsonify(error="Post not found."), 404
    rows = query(f"SELECT {USER_COLS}, EXISTS(SELECT 1 FROM follows x WHERE x.follower_id=%(me)s AND x.following_id=u.id) AS following,"
                 " EXISTS(SELECT 1 FROM follow_requests r WHERE r.requester_id=%(me)s AND r.requested_user_id=u.id AND r.status='pending') AS requested "
                 "FROM likes l JOIN users u ON u.id=l.user_id WHERE l.post_id=%(p)s ORDER BY l.id DESC LIMIT 300", {"me": me(), "p": id})
    return jsonify(users=[{**r, "following": bool(r["following"]), "requested": bool(r["requested"]), "is_me": r["id"] == me()} for r in rows])

def save(id):
    if not _visible(id): return jsonify(error="Post not found."), 404
    execute("INSERT IGNORE INTO saved_posts (user_id, post_id) VALUES (%s,%s)", (me(), id))
    return jsonify(saved=True)

def unsave(id):
    execute("DELETE FROM saved_posts WHERE user_id=%s AND post_id=%s", (me(), id))
    return jsonify(saved=False)

def report(id):
    if not _visible(id): return jsonify(error="Post not found."), 404
    reason = ((request.get_json(silent=True) or {}).get("reason") or "").strip()
    if len(reason) < 3: return jsonify(error="Tell us briefly what's wrong."), 422
    execute("INSERT INTO reports (reporter_id, post_id, reason) VALUES (%s,%s,%s)", (me(), id, reason[:300]))
    return jsonify(message="Thanks. We'll review this post."), 201

# ---- comments ----
def _comment(row):
    return {"id": row["id"], "content": row["content"], "created_at": row["created_at"], "parent_comment_id": row["parent_comment_id"],
            "user": {"id": row["uid"], "username": row["username"], "full_name": row["full_name"], "profile_picture": row["profile_picture"], "is_verified": bool(row["is_verified"])}}

def list_comments(id):
    p = _visible(id)
    if not p: return jsonify(error="Post not found."), 404
    rows = query(f"SELECT c.id, c.content, c.created_at, c.parent_comment_id, {USER_COLS.replace('u.id,', 'u.id AS uid,')} "
                 "FROM comments c JOIN users u ON u.id=c.user_id WHERE c.post_id=%s "
                 "AND NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.blocker_id=%s AND b.blocked_id=c.user_id) OR (b.blocker_id=c.user_id AND b.blocked_id=%s)) "
                 "ORDER BY c.created_at, c.id LIMIT 500", (id, me(), me()))
    top, by_id = [], {}
    for r in rows:
        c = {**_comment(r), "replies": []}
        by_id[c["id"]] = c
        if r["parent_comment_id"] and r["parent_comment_id"] in by_id: by_id[r["parent_comment_id"]]["replies"].append(c)
        elif not r["parent_comment_id"]: top.append(c)
    return jsonify(comments=top, post_owner_id=p["user"]["id"])

def add_comment(id):
    p = _visible(id)
    if not p: return jsonify(error="Post not found."), 404
    data = request.get_json(silent=True) or {}
    content = (data.get("content") or "").strip()
    if not content: return jsonify(error="Write something first."), 422
    if len(content) > 2200: return jsonify(error="Comments can be up to 2,200 characters."), 422
    parent_id, parent = data.get("parent_comment_id"), None
    if parent_id:
        parent = query("SELECT id, user_id, parent_comment_id FROM comments WHERE id=%s AND post_id=%s", (parent_id, id), one=True)
        if not parent: return jsonify(error="The comment you're replying to no longer exists."), 404
    top_id = (parent["parent_comment_id"] or parent["id"]) if parent else None   # replies are one level deep
    cid = execute("INSERT INTO comments (user_id, post_id, parent_comment_id, content) VALUES (%s,%s,%s,%s)", (me(), id, top_id, content))
    done = set()
    if parent: notify(parent["user_id"], "reply", id); done.add(parent["user_id"])
    if p["user"]["id"] not in done: notify(p["user"]["id"], "comment", id); done.add(p["user"]["id"])
    notify_mentions(content, id, skip=done)
    row = query(f"SELECT c.id, c.content, c.created_at, c.parent_comment_id, {USER_COLS.replace('u.id,', 'u.id AS uid,')} FROM comments c JOIN users u ON u.id=c.user_id WHERE c.id=%s", (cid,), one=True)
    return jsonify(comment={**_comment(row), "replies": []}), 201

def delete_comment(id):
    c = query("SELECT c.id, c.user_id, p.user_id AS owner FROM comments c JOIN posts p ON p.id=c.post_id WHERE c.id=%s", (id,), one=True)
    if not c: return jsonify(error="Comment not found."), 404
    if me() not in (c["user_id"], c["owner"]): return jsonify(error="You can't delete this comment."), 403
    execute("DELETE FROM comments WHERE id=%s", (id,))
    return jsonify(message="Comment deleted.")
