import re
from flask import g
from config.db import query, execute

HASHTAG_RE = re.compile(r"#(\w{1,50})", re.UNICODE)
MENTION_RE = re.compile(r"@([a-zA-Z0-9._]{3,30})")
USER_COLS = "u.id, u.username, u.full_name, u.profile_picture, u.is_verified"

def me(): return g.user["id"]

def like_pattern(q):
    q = q.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
    return f"%{q}%"

def parse_tags(text): return sorted({m.lower() for m in HASHTAG_RE.findall(text or "")})
def parse_mentions(text): return sorted({m.lower().rstrip(".") for m in MENTION_RE.findall(text or "")})

def relationship(target_id):
    me_id = me()
    row = query(
        "SELECT EXISTS(SELECT 1 FROM follows WHERE follower_id=%(a)s AND following_id=%(b)s) AS following,"
        " EXISTS(SELECT 1 FROM follows WHERE follower_id=%(b)s AND following_id=%(a)s) AS follows_me,"
        " EXISTS(SELECT 1 FROM follow_requests WHERE requester_id=%(a)s AND requested_user_id=%(b)s AND status='pending') AS requested,"
        " EXISTS(SELECT 1 FROM blocks WHERE blocker_id=%(a)s AND blocked_id=%(b)s) AS blocked,"
        " EXISTS(SELECT 1 FROM blocks WHERE blocker_id=%(b)s AND blocked_id=%(a)s) AS blocked_by",
        {"a": me_id, "b": target_id}, one=True)
    return {k: bool(v) for k, v in row.items()} | {"is_me": me_id == target_id}

def can_view_user(user_row):
    """May the current user see this account's posts/lists? Private accounts need an approved follow."""
    rel = relationship(user_row["id"])
    if rel["is_me"]: return True, rel
    if rel["blocked"] or rel["blocked_by"]: return False, rel
    return (not user_row["is_private"]) or rel["following"], rel

def notify(recipient_id, type_, ref_id=None):
    """Create a notification unless it targets yourself or the recipient turned that kind off."""
    sender = me()
    if recipient_id == sender: return
    col = {"like": "likes", "comment": "comments", "reply": "comments", "follow": "follows",
           "follow_request": "follows", "message": "messages"}.get(type_)
    if col:
        row = query(f"SELECT {col} AS on_ FROM notification_settings WHERE user_id=%s", (recipient_id,), one=True)
        if row and not row["on_"]: return
    if type_ in ("like", "follow", "follow_request") and query(
            "SELECT 1 FROM notifications WHERE recipient_id=%s AND sender_id=%s AND type=%s AND reference_id <=> %s",
            (recipient_id, sender, type_, ref_id), one=True):
        return
    if type_ == "message" and query("SELECT 1 FROM notifications WHERE recipient_id=%s AND sender_id=%s AND type='message' AND is_read=0",
                                    (recipient_id, sender), one=True):
        return                                          # one unread "sent you a message" per sender is enough
    nid = execute("INSERT INTO notifications (recipient_id, sender_id, type, reference_id) VALUES (%s,%s,%s,%s)",
                  (recipient_id, sender, type_, ref_id))
    from sockets.core import emit_user, push_counts     # local import: sockets.core imports config only
    emit_user(recipient_id, "notification:new", {"id": nid, "type": type_})
    push_counts(recipient_id)

def notify_mentions(text, post_id, skip=()):
    names = parse_mentions(text)
    if not names: return set()
    rows = query("SELECT id FROM users WHERE username IN %s AND is_active=1", (tuple(names),))
    done = set()
    for r in rows:
        if r["id"] in skip or r["id"] in done: continue
        if relationship(r["id"])["blocked_by"]: continue
        notify(r["id"], "mention", post_id); done.add(r["id"])
    return done

def sync_hashtags(post_id, caption):
    execute("DELETE FROM post_hashtags WHERE post_id=%s", (post_id,))
    for tag in parse_tags(caption):
        execute("INSERT IGNORE INTO hashtags (name) VALUES (%s)", (tag,))
        h = query("SELECT id FROM hashtags WHERE name=%s", (tag,), one=True)
        execute("INSERT IGNORE INTO post_hashtags (post_id, hashtag_id) VALUES (%s,%s)", (post_id, h["id"]))
