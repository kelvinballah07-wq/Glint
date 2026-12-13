from flask import jsonify, request
from config.db import affected, execute, query
from services.helpers import me, notify, relationship
from services.posts import get_post
from services.uploads import remove_file, save_chat_image
from sockets.core import emit_user, is_online, iso, push_counts

CONV_SQL = ("SELECT c.id, u.id AS uid, u.username, u.full_name, u.profile_picture, u.is_verified, u.last_seen_at, "
            "(SELECT MAX(m.id) FROM messages m WHERE m.conversation_id=c.id) AS last_id, "
            "(SELECT COUNT(*) FROM messages m WHERE m.conversation_id=c.id AND m.sender_id<>%(me)s AND m.is_read=0) AS unread "
            "FROM conversations c "
            "JOIN conversation_participants a ON a.conversation_id=c.id AND a.user_id=%(me)s "
            "JOIN conversation_participants b ON b.conversation_id=c.id AND b.user_id<>%(me)s "
            "JOIN users u ON u.id=b.user_id "
            "WHERE u.is_active=1 AND NOT EXISTS (SELECT 1 FROM blocks k WHERE (k.blocker_id=%(me)s AND k.blocked_id=u.id) OR (k.blocker_id=u.id AND k.blocked_id=%(me)s)) ")

def msg(row):
    return {"id": row["id"], "conversation_id": row["conversation_id"], "sender_id": row["sender_id"], "content": row["content"],
            "media_url": row["media_url"], "shared_post_id": row["shared_post_id"], "created_at": iso(row["created_at"]),
            "status": "read" if row["is_read"] else ("delivered" if row["delivered_at"] else "sent")}

def _conversations(extra="", params=None, only_with_messages=True):
    rows = query(CONV_SQL + extra + " ORDER BY COALESCE(last_id, 0) DESC, c.id DESC", {"me": me(), **(params or {})})
    if only_with_messages: rows = [r for r in rows if r["last_id"]]
    last = {}
    ids = tuple(r["last_id"] for r in rows if r["last_id"])
    if ids: last = {m["id"]: msg(m) for m in query("SELECT * FROM messages WHERE id IN %s", (ids,))}
    return [{"id": r["id"], "unread": r["unread"], "last_message": last.get(r["last_id"]),
             "user": {"id": r["uid"], "username": r["username"], "full_name": r["full_name"], "profile_picture": r["profile_picture"],
                      "is_verified": bool(r["is_verified"]), "online": is_online(r["uid"]), "last_seen_at": iso(r["last_seen_at"])}} for r in rows]

def list_conversations(): return jsonify(conversations=_conversations())

def read_conversation(id):
    rows = _conversations("AND c.id=%(cid)s", {"cid": id}, only_with_messages=False)
    return (jsonify(conversation=rows[0]) if rows else (jsonify(error="Conversation not found."), 404))

def start_conversation():
    uid = (request.get_json(silent=True) or {}).get("user_id")
    if not isinstance(uid, int) or uid == me(): return jsonify(error="Choose someone else to message."), 422
    if not query("SELECT 1 FROM users WHERE id=%s AND is_active=1", (uid,), one=True): return jsonify(error="User not found."), 404
    rel = relationship(uid)
    if rel["blocked"] or rel["blocked_by"]: return jsonify(error="You can't message this account."), 403
    row = query("SELECT a.conversation_id AS id FROM conversation_participants a JOIN conversation_participants b "
                "ON a.conversation_id=b.conversation_id WHERE a.user_id=%s AND b.user_id=%s LIMIT 1", (me(), uid), one=True)
    if row: cid = row["id"]
    else:
        cid = execute("INSERT INTO conversations () VALUES ()")
        execute("INSERT INTO conversation_participants (conversation_id, user_id) VALUES (%s,%s),(%s,%s)", (cid, me(), cid, uid))
    return jsonify(conversation=_conversations("AND c.id=%(cid)s", {"cid": cid}, only_with_messages=False)[0])

def _other(cid):
    r = query("SELECT b.user_id AS other FROM conversation_participants a JOIN conversation_participants b "
              "ON b.conversation_id=a.conversation_id AND b.user_id<>a.user_id WHERE a.conversation_id=%s AND a.user_id=%s", (cid, me()), one=True)
    return r["other"] if r else None

def get_messages(id):
    if _other(id) is None: return jsonify(error="Conversation not found."), 404
    before, limit = request.args.get("before", type=int), min(request.args.get("limit", 30, type=int), 50)
    rows = query("SELECT * FROM messages WHERE conversation_id=%s" + (" AND id<%s" if before else "") + " ORDER BY id DESC LIMIT " + str(limit + 1),
                 (id, before) if before else (id,))
    return jsonify(messages=[msg(r) for r in reversed(rows[:limit])], has_more=len(rows) > limit)

def send_message():
    f = request.form if request.form else (request.get_json(silent=True) or {})
    try: cid = int(f.get("conversation_id"))
    except (TypeError, ValueError): return jsonify(error="Missing conversation."), 422
    other = _other(cid)
    if other is None: return jsonify(error="Conversation not found."), 404
    rel = relationship(other)
    if rel["blocked"] or rel["blocked_by"] or not query("SELECT 1 FROM users WHERE id=%s AND is_active=1", (other,), one=True):
        return jsonify(error="You can't message this account."), 403
    content = (f.get("content") or "").strip()
    if len(content) > 2000: return jsonify(error="Messages can be up to 2,000 characters."), 422
    shared = f.get("shared_post_id") or None
    if shared:
        try: shared = int(shared)
        except ValueError: return jsonify(error="Invalid post."), 422
        if not get_post(shared): return jsonify(error="You can't share that post."), 404
    file = request.files.get("media")
    media = None
    if file and file.filename:
        try: media = save_chat_image(file)
        except ValueError as ex: return jsonify(error=str(ex)), 422
    if not (content or media or shared): return jsonify(error="Write a message first."), 422
    online = is_online(other)
    mid = execute("INSERT INTO messages (conversation_id, sender_id, content, media_url, shared_post_id, delivered_at) VALUES (%s,%s,%s,%s,%s,%s)",
                  (cid, me(), content or None, media, shared, __import__("datetime").datetime.utcnow() if online else None))
    m = msg(query("SELECT * FROM messages WHERE id=%s", (mid,), one=True))
    emit_user(other, "message:new", m); emit_user(me(), "message:new", m)   # sender's other tabs stay in sync
    notify(other, "message", cid)
    push_counts(other)
    return jsonify(message=m), 201

def mark_read(id):
    other = _other(id)
    if other is None: return jsonify(error="Conversation not found."), 404
    n = affected("UPDATE messages SET is_read=1, delivered_at=COALESCE(delivered_at, UTC_TIMESTAMP()) WHERE conversation_id=%s AND sender_id<>%s AND is_read=0", (id, me()))
    execute("UPDATE notifications SET is_read=1 WHERE recipient_id=%s AND type='message' AND reference_id=%s", (me(), id))
    if n: emit_user(other, "message:read", {"conversation_id": id})
    push_counts(me())
    return jsonify(updated=n)

def delete_message(id):
    m = query("SELECT id, conversation_id, media_url FROM messages WHERE id=%s AND sender_id=%s", (id, me()), one=True)
    if not m: return jsonify(error="Message not found."), 404
    other = _other(m["conversation_id"])
    execute("DELETE FROM messages WHERE id=%s", (id,)); remove_file(m["media_url"])
    payload = {"conversation_id": m["conversation_id"], "id": id}
    emit_user(me(), "message:deleted", payload)
    if other: emit_user(other, "message:deleted", payload); push_counts(other)
    return jsonify(message="Message deleted.")
