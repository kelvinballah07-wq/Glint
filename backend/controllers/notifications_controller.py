from flask import jsonify, request
from config.db import affected, execute, query
from services.helpers import USER_COLS, me
from services.posts import VISIBLE
from sockets.core import counts_for, iso, push_counts

POST_TYPES = ("like", "comment", "reply", "mention")

def counts(): return jsonify(**counts_for(me()))
def unread_count(): return jsonify(count=counts_for(me())["notifications"])

def list_notifications():
    cur, limit = request.args.get("cursor", type=int), 20
    rows = query(
        f"SELECT n.id AS nid, n.type, n.reference_id, n.is_read, n.created_at, {USER_COLS}, "
        "EXISTS(SELECT 1 FROM follows f WHERE f.follower_id=%(me)s AND f.following_id=u.id) AS following, "
        "(SELECT r.id FROM follow_requests r WHERE n.type='follow_request' AND r.requester_id=n.sender_id AND r.requested_user_id=n.recipient_id AND r.status='pending' LIMIT 1) AS request_id "
        "FROM notifications n JOIN users u ON u.id=n.sender_id WHERE n.recipient_id=%(me)s AND u.is_active=1 "
        "AND NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.blocker_id=%(me)s AND b.blocked_id=u.id) OR (b.blocker_id=u.id AND b.blocked_id=%(me)s)) "
        + ("AND n.id < %(cur)s " if cur else "") + f"ORDER BY n.id DESC LIMIT {limit + 1}", {"me": me(), "cur": cur})
    more = len(rows) > limit; rows = rows[:limit]
    post_ids = tuple({r["reference_id"] for r in rows if r["type"] in POST_TYPES and r["reference_id"]})
    posts = {}
    if post_ids:    # thumbnails only for posts the recipient can still see
        for p in query("SELECT p.id, (SELECT media_url FROM post_media WHERE post_id=p.id ORDER BY display_order LIMIT 1) AS thumb, "
                       "(SELECT media_type FROM post_media WHERE post_id=p.id ORDER BY display_order LIMIT 1) AS thumb_type "
                       f"FROM posts p JOIN users u ON u.id=p.user_id WHERE p.id IN %(ids)s AND {VISIBLE}", {"ids": post_ids, "me": me()}):
            posts[p["id"]] = p
    out = []
    for r in rows:
        item = {"id": r["nid"], "type": r["type"], "reference_id": r["reference_id"], "is_read": bool(r["is_read"]), "created_at": iso(r["created_at"]),
                "following": bool(r["following"]), "request_id": r["request_id"]}
        item["user"] = {"id": r["id"], "username": r["username"], "full_name": r["full_name"], "profile_picture": r["profile_picture"], "is_verified": bool(r["is_verified"])}
        if r["type"] in POST_TYPES:
            p = posts.get(r["reference_id"])
            item["post"] = {"id": p["id"], "thumb": p["thumb"], "thumb_type": p["thumb_type"]} if p else None
        out.append(item)
    return jsonify(notifications=out, next_cursor=out[-1]["id"] if more and out else None)

def mark_read(id):
    execute("UPDATE notifications SET is_read=1 WHERE id=%s AND recipient_id=%s", (id, me()))
    push_counts(me()); return jsonify(ok=True)

def mark_all_read():
    n = affected("UPDATE notifications SET is_read=1 WHERE recipient_id=%s AND is_read=0", (me(),))
    push_counts(me()); return jsonify(updated=n)
