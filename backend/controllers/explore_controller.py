from flask import jsonify, request
from config.db import execute, query
from services.helpers import USER_COLS, like_pattern, me
from services.posts import fetch_posts

NOT_BLOCKED = "NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.blocker_id=%(me)s AND b.blocked_id=u.id) OR (b.blocker_id=u.id AND b.blocked_id=%(me)s))"

def search():
    q = (request.args.get("q") or "").strip()[:100]
    kind = request.args.get("type", "all")
    limit = min(request.args.get("limit", 20, type=int), 30)
    out = {"users": [], "hashtags": [], "posts": []}
    if not q.lstrip("#"): return jsonify(**out)
    is_tag = q.startswith("#")
    term = q.lstrip("#").lower()
    if kind in ("all", "users") and not is_tag:
        out["users"] = query(
            f"SELECT {USER_COLS}, EXISTS(SELECT 1 FROM follows x WHERE x.follower_id=%(me)s AND x.following_id=u.id) AS following "
            f"FROM users u WHERE u.is_active=1 AND (u.username LIKE %(like)s OR u.full_name LIKE %(like)s) AND {NOT_BLOCKED} "
            "ORDER BY (u.username = %(t)s) DESC, (u.username LIKE %(pre)s) DESC, u.username LIMIT " + str(limit),
            {"me": me(), "like": like_pattern(term), "t": term, "pre": like_pattern(term)[1:]})
        for u in out["users"]: u["following"] = bool(u["following"])
    if kind in ("all", "tags"):
        out["hashtags"] = query(
            "SELECT h.name, COUNT(ph.post_id) AS post_count FROM hashtags h LEFT JOIN post_hashtags ph ON ph.hashtag_id=h.id "
            "WHERE h.name LIKE %s GROUP BY h.id ORDER BY (h.name=%s) DESC, post_count DESC, h.name LIMIT " + str(limit), (like_pattern(term), term))
    if kind in ("all", "posts"):
        page = request.args.get("page", 0, type=int)
        if is_tag:
            where, params = "p.id IN (SELECT ph.post_id FROM post_hashtags ph JOIN hashtags h ON h.id=ph.hashtag_id WHERE h.name=%(t)s)", {"t": term}
        else:
            where, params = "p.caption LIKE %(like)s", {"like": like_pattern(term)}
        rows, more = fetch_posts(where, params, limit=18, offset=page * 18)
        out["posts"], out["has_more"] = rows, more
    return jsonify(**out)

def history():
    return jsonify(history=query("SELECT id, query FROM search_history WHERE user_id=%s ORDER BY created_at DESC LIMIT 10", (me(),)))

def save_history():
    q = ((request.get_json(silent=True) or {}).get("query") or "").strip()[:100]
    if q:
        execute("INSERT INTO search_history (user_id, query) VALUES (%s,%s) ON DUPLICATE KEY UPDATE created_at=UTC_TIMESTAMP()", (me(), q))
    return jsonify(ok=True)

def clear_history():
    execute("DELETE FROM search_history WHERE user_id=%s", (me(),))
    return jsonify(ok=True)

def delete_history_item(id):
    execute("DELETE FROM search_history WHERE id=%s AND user_id=%s", (id, me()))
    return jsonify(ok=True)

def explore():
    page = request.args.get("page", 0, type=int)
    rows, more = fetch_posts("p.user_id <> %(me)s AND p.visibility='public'", {}, limit=18, offset=page * 18,
                             order="(like_count + comment_count * 2) DESC, p.id DESC")
    return jsonify(posts=rows, next_page=page + 1 if more else None)

def reels():
    cur = request.args.get("cursor", type=int)
    where = "EXISTS (SELECT 1 FROM post_media m WHERE m.post_id=p.id AND m.media_type='video')"
    params = {}
    if cur: where, params = f"{where} AND p.id < %(cur)s", {"cur": cur}
    rows, more = fetch_posts(where, params, limit=5)
    return jsonify(posts=rows, next_cursor=rows[-1]["id"] if more and rows else None)
