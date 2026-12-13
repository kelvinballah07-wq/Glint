from flask import g, jsonify
from config.db import query

def suggestions():
    me = g.user["id"]
    rows = query(
        "SELECT id, username, full_name, profile_picture, is_verified FROM users "
        "WHERE id <> %s AND is_active=1 "
        "AND id NOT IN (SELECT following_id FROM follows WHERE follower_id=%s) "
        "AND id NOT IN (SELECT blocked_id FROM blocks WHERE blocker_id=%s) "
        "AND id NOT IN (SELECT blocker_id FROM blocks WHERE blocked_id=%s) "
        "ORDER BY created_at DESC LIMIT 5", (me, me, me, me))
    return jsonify(users=rows)

def trending_hashtags():
    rows = query(
        "SELECT h.name, COUNT(*) AS post_count FROM hashtags h "
        "JOIN post_hashtags ph ON ph.hashtag_id=h.id "
        "JOIN posts p ON p.id=ph.post_id AND p.visibility='public' "
        "AND p.created_at > UTC_TIMESTAMP() - INTERVAL 7 DAY "
        "GROUP BY h.id ORDER BY post_count DESC, h.name LIMIT 5")
    return jsonify(hashtags=rows)

def unread_notifications():
    row = query("SELECT COUNT(*) AS n FROM notifications WHERE recipient_id=%s AND is_read=0", (g.user["id"],), one=True)
    return jsonify(count=row["n"])
