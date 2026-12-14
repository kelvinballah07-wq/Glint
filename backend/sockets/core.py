import threading
import jwt
from flask import request
from flask_socketio import SocketIO, join_room

from config.db import execute, query
from config.settings import Config, origin_allowed

socketio = SocketIO(cors_allowed_origins=origin_allowed, async_mode="threading")

# Presence lives in memory, so run ONE backend process (see README). user_id -> {sid}
_lock = threading.Lock()
_sids, _sid_user = {}, {}

def iso(dt): return dt.isoformat() + "Z" if dt else None
def is_online(uid): return bool(_sids.get(uid))
def emit_user(uid, event, data): socketio.emit(event, data, to=f"user:{uid}")

def counts_for(uid):
    m = query("SELECT COUNT(*) AS n FROM messages m JOIN conversation_participants cp ON cp.conversation_id=m.conversation_id AND cp.user_id=%s "
              "WHERE m.sender_id<>%s AND m.is_read=0", (uid, uid), one=True)["n"]
    n = query("SELECT COUNT(*) AS n FROM notifications WHERE recipient_id=%s AND is_read=0 AND type<>'message'", (uid,), one=True)["n"]
    return {"messages": m, "notifications": n}   # message notifications are covered by the Messages badge

def push_counts(uid): emit_user(uid, "counts", counts_for(uid))

def _contacts(uid):
    rows = query("SELECT DISTINCT b.user_id FROM conversation_participants a JOIN conversation_participants b "
                 "ON a.conversation_id=b.conversation_id AND b.user_id<>a.user_id WHERE a.user_id=%s", (uid,))
    return [r["user_id"] for r in rows]

def _presence(uid, online):
    seen = None if online else query("SELECT last_seen_at FROM users WHERE id=%s", (uid,), one=True)["last_seen_at"]
    for c in _contacts(uid): emit_user(c, "presence", {"user_id": uid, "online": online, "last_seen_at": iso(seen)})

def _auth(token):
    from flask import current_app
    try: claims = jwt.decode(token or "", current_app.config["SECRET_KEY"], algorithms=["HS256"])
    except jwt.InvalidTokenError: return None
    if query("SELECT 1 FROM revoked_tokens WHERE jti=%s", (claims["jti"],), one=True): return None
    u = query("SELECT id FROM users WHERE id=%s AND is_active=1", (int(claims["sub"]),), one=True)
    return u["id"] if u else None

@socketio.on("connect")
def on_connect(auth=None):
    uid = _auth((auth or {}).get("token"))
    if not uid: return False                          # reject unauthenticated sockets
    join_room(f"user:{uid}")
    with _lock:
        first = not _sids.get(uid)
        _sids.setdefault(uid, set()).add(request.sid); _sid_user[request.sid] = uid
    pending = query("SELECT m.id, m.conversation_id, m.sender_id FROM messages m JOIN conversation_participants cp "
                    "ON cp.conversation_id=m.conversation_id AND cp.user_id=%s WHERE m.sender_id<>%s AND m.delivered_at IS NULL", (uid, uid))
    if pending:                                       # messages sent while I was offline are now delivered
        execute("UPDATE messages m JOIN conversation_participants cp ON cp.conversation_id=m.conversation_id AND cp.user_id=%s "
                "SET m.delivered_at=UTC_TIMESTAMP() WHERE m.sender_id<>%s AND m.delivered_at IS NULL", (uid, uid))
        by = {}
        for r in pending: by.setdefault((r["sender_id"], r["conversation_id"]), []).append(r["id"])
        for (sender, cid), ids in by.items(): emit_user(sender, "message:delivered", {"conversation_id": cid, "ids": ids})
    if first: _presence(uid, True)
    push_counts(uid)

@socketio.on("disconnect")
def on_disconnect(*_):
    with _lock:
        uid = _sid_user.pop(request.sid, None)
        if uid is None: return
        _sids.get(uid, set()).discard(request.sid)
        last = not _sids.get(uid)
        if last: _sids.pop(uid, None)
    if last:
        execute("UPDATE users SET last_seen_at=UTC_TIMESTAMP() WHERE id=%s", (uid,))
        _presence(uid, False)

@socketio.on("typing")
def on_typing(data):
    uid = _sid_user.get(request.sid)
    try: cid = int((data or {}).get("conversation_id"))
    except (TypeError, ValueError): return
    if not uid: return
    other = query("SELECT ot.user_id FROM conversation_participants me JOIN conversation_participants ot "
                  "ON ot.conversation_id=me.conversation_id AND ot.user_id<>me.user_id WHERE me.conversation_id=%s AND me.user_id=%s "
                  "AND NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.blocker_id=me.user_id AND b.blocked_id=ot.user_id) OR (b.blocker_id=ot.user_id AND b.blocked_id=me.user_id))",
                  (cid, uid), one=True)
    if other: emit_user(other["user_id"], "typing", {"conversation_id": cid, "user_id": uid, "is_typing": bool(data.get("is_typing"))})
