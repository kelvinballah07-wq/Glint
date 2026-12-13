from flask import g
from config.db import query
from .helpers import me

# A post is visible when: it's not a draft AND (it's mine OR (no block either way AND
# (public post on a public account OR I follow the author))). Needs aliases p=posts, u=users.
VISIBLE = """(p.visibility <> 'draft' AND (p.user_id = %(me)s OR (
    u.is_active=1 AND NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.blocker_id=%(me)s AND b.blocked_id=p.user_id) OR (b.blocker_id=p.user_id AND b.blocked_id=%(me)s))
    AND ((p.visibility='public' AND u.is_private=0)
         OR EXISTS (SELECT 1 FROM follows fv WHERE fv.follower_id=%(me)s AND fv.following_id=p.user_id)))))"""
OWN_DRAFT = "(p.user_id = %(me)s AND p.visibility = 'draft')"

COLS = """p.id, p.caption, p.location, p.visibility, p.created_at,
  u.id AS u_id, u.username AS u_username, u.full_name AS u_full_name, u.profile_picture AS u_pic, u.is_verified AS u_verified,
  (SELECT COUNT(*) FROM likes l WHERE l.post_id=p.id) AS like_count,
  (SELECT COUNT(*) FROM comments c WHERE c.post_id=p.id) AS comment_count,
  EXISTS(SELECT 1 FROM likes l WHERE l.post_id=p.id AND l.user_id=%(me)s) AS liked,
  EXISTS(SELECT 1 FROM saved_posts s WHERE s.post_id=p.id AND s.user_id=%(me)s) AS saved,
  EXISTS(SELECT 1 FROM follows fa WHERE fa.follower_id=%(me)s AND fa.following_id=u.id) AS author_followed"""

def fetch_posts(where="1=1", params=None, order="p.id DESC", limit=10, offset=0, drafts=False):
    params = {**(params or {}), "me": me()}
    gate = OWN_DRAFT if drafts else VISIBLE
    rows = query(f"SELECT {COLS} FROM posts p JOIN users u ON u.id=p.user_id "
                 f"WHERE {gate} AND ({where}) ORDER BY {order} LIMIT {int(limit) + 1} OFFSET {int(offset)}", params)
    more = len(rows) > limit
    return _shape(rows[:limit]), more

def get_post(post_id, drafts_ok=False):
    rows, _ = fetch_posts("p.id=%(pid)s", {"pid": post_id}, limit=1)
    if not rows and drafts_ok:
        rows, _ = fetch_posts("p.id=%(pid)s", {"pid": post_id}, limit=1, drafts=True)
    return rows[0] if rows else None

def _shape(rows):
    if not rows: return []
    ids = tuple(r["id"] for r in rows)
    media, tags = {}, {}
    for m in query("SELECT id, post_id, media_url, media_type FROM post_media WHERE post_id IN %s ORDER BY post_id, display_order", (ids,)):
        media.setdefault(m["post_id"], []).append({"id": m["id"], "url": m["media_url"], "type": m["media_type"]})
    for t in query("SELECT pt.post_id, u.id, u.username FROM post_tags pt JOIN users u ON u.id=pt.user_id WHERE pt.post_id IN %s", (ids,)):
        tags.setdefault(t["post_id"], []).append({"id": t["id"], "username": t["username"]})
    out = []
    for r in rows:
        out.append({
            "id": r["id"], "caption": r["caption"], "location": r["location"], "visibility": r["visibility"],
            "created_at": r["created_at"], "like_count": r["like_count"], "comment_count": r["comment_count"],
            "liked": bool(r["liked"]), "saved": bool(r["saved"]),
            "user": {"id": r["u_id"], "username": r["u_username"], "full_name": r["u_full_name"],
                     "profile_picture": r["u_pic"], "is_verified": bool(r["u_verified"]), "following": bool(r["author_followed"])},
            "media": media.get(r["id"], []), "tagged": tags.get(r["id"], []),
        })
    return out
