import re
from flask import g, jsonify, request
from config.db import execute, query
from services.helpers import USER_COLS, can_view_user, me, notify, relationship
from services.uploads import remove_file, save_avatar
from controllers.auth_controller import USERNAME_RE

PROFILE_COLS = "id, username, full_name, profile_picture, bio, website, location, is_private, is_verified, created_at"

def _find(ident):
    u = query(f"SELECT {PROFILE_COLS} FROM users WHERE username=%s AND is_active=1", (ident.lower(),), one=True)
    if not u and ident.isdigit():
        u = query(f"SELECT {PROFILE_COLS} FROM users WHERE id=%s AND is_active=1", (int(ident),), one=True)
    return u

def _counts(uid):
    return query("SELECT (SELECT COUNT(*) FROM posts WHERE user_id=%(u)s AND visibility<>'draft') AS posts,"
                 " (SELECT COUNT(*) FROM follows WHERE following_id=%(u)s) AS followers,"
                 " (SELECT COUNT(*) FROM follows WHERE follower_id=%(u)s) AS following", {"u": uid}, one=True)

def get_user(ident):
    u = _find(ident)
    if not u: return jsonify(error="User not found."), 404
    can, rel = can_view_user(u)
    if rel["blocked_by"]: return jsonify(error="User not found."), 404
    return jsonify(user={**u, **_counts(u["id"])}, relationship=rel, can_view=can)

def update_user(id):
    if id != me(): return jsonify(error="You can only edit your own profile."), 403
    f = request.form
    sets, args, errors = [], [], {}
    if "full_name" in f:
        v = f["full_name"].strip()
        if len(v) < 2 or len(v) > 80: errors["full_name"] = "Enter your name (2-80 characters)."
        else: sets.append("full_name=%s"); args.append(v)
    if "username" in f:
        v = f["username"].strip().lower()
        if not USERNAME_RE.match(v): errors["username"] = "Use 3-30 letters, numbers, dots or underscores."
        elif v != g.user["username"] and query("SELECT 1 FROM users WHERE username=%s", (v,), one=True): errors["username"] = "That username is taken."
        else: sets.append("username=%s"); args.append(v)
    if "bio" in f:
        v = f["bio"].strip()
        if len(v) > 150: errors["bio"] = "Bio can be up to 150 characters."
        else: sets.append("bio=%s"); args.append(v or None)
    if "location" in f:
        v = f["location"].strip()
        if len(v) > 100: errors["location"] = "Location is too long."
        else: sets.append("location=%s"); args.append(v or None)
    if "website" in f:
        v = f["website"].strip()
        if v and not re.match(r"^https?://", v, re.I): v = "https://" + v
        if len(v) > 255 or (v and not re.match(r"^https?://[^\s/$.?#][^\s]*\.[^\s]{2,}$", v, re.I)): errors["website"] = "Enter a valid website address."
        else: sets.append("website=%s"); args.append(v or None)
    if "is_private" in f:
        sets.append("is_private=%s"); args.append(1 if f["is_private"].lower() in ("1", "true", "on") else 0)
    old_pic = g.user["profile_picture"]
    new_pic = None
    file = request.files.get("profile_picture")
    if file and file.filename and not errors:
        try: new_pic = save_avatar(file)
        except ValueError as ex: errors["profile_picture"] = str(ex)
    if errors: return jsonify(error="Please fix the highlighted fields.", fields=errors), 422
    if new_pic: sets.append("profile_picture=%s"); args.append(new_pic)
    elif f.get("remove_picture") in ("1", "true"): sets.append("profile_picture=NULL")
    if sets: execute(f"UPDATE users SET {', '.join(sets)} WHERE id=%s", (*args, id))
    if "is_private" in f and g.user["is_private"] and f["is_private"].lower() not in ("1", "true", "on"):
        execute("INSERT IGNORE INTO follows (follower_id, following_id) SELECT requester_id, %s FROM follow_requests WHERE requested_user_id=%s AND status='pending'", (id, id))
        execute("UPDATE follow_requests SET status='approved' WHERE requested_user_id=%s AND status='pending'", (id,))
    if (new_pic or f.get("remove_picture") in ("1", "true")): remove_file(old_pic)
    u = query(f"SELECT {PROFILE_COLS} FROM users WHERE id=%s", (id,), one=True)
    return jsonify(user={**u, **_counts(id)})

def _list(ident_id, sql):
    u = query("SELECT id, is_private FROM users WHERE id=%s AND is_active=1", (ident_id,), one=True)
    if not u: return jsonify(error="User not found."), 404
    can, rel = can_view_user(u)
    if rel["blocked_by"]: return jsonify(error="User not found."), 404
    if not can: return jsonify(error="This account is private."), 403
    rows = query(sql, {"me": me(), "t": ident_id})
    return jsonify(users=[{**r, "following": bool(r["following"]), "requested": bool(r["requested"]), "is_me": r["id"] == me()} for r in rows])

_LIST = (f"SELECT {USER_COLS}, EXISTS(SELECT 1 FROM follows x WHERE x.follower_id=%(me)s AND x.following_id=u.id) AS following,"
         " EXISTS(SELECT 1 FROM follow_requests r WHERE r.requester_id=%(me)s AND r.requested_user_id=u.id AND r.status='pending') AS requested "
         "FROM follows f JOIN users u ON u.id=f.{a} WHERE f.{b}=%(t)s AND u.is_active=1 "
         "AND NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.blocker_id=%(me)s AND b.blocked_id=u.id) OR (b.blocker_id=u.id AND b.blocked_id=%(me)s)) "
         "ORDER BY f.id DESC LIMIT 300")

def followers(id): return _list(id, _LIST.format(a="follower_id", b="following_id"))
def following(id): return _list(id, _LIST.format(a="following_id", b="follower_id"))

def _state(target_id):
    rel = relationship(target_id)
    n = query("SELECT COUNT(*) AS n FROM follows WHERE following_id=%s", (target_id,), one=True)["n"]
    return jsonify(following=rel["following"], requested=rel["requested"], followers_count=n)

def follow(id):
    if id == me(): return jsonify(error="You can't follow yourself."), 400
    t = query("SELECT id, is_private FROM users WHERE id=%s AND is_active=1", (id,), one=True)
    if not t: return jsonify(error="User not found."), 404
    rel = relationship(id)
    if rel["blocked"] or rel["blocked_by"]: return jsonify(error="You can't follow this account."), 403
    if not rel["following"]:
        if t["is_private"]:
            execute("INSERT INTO follow_requests (requester_id, requested_user_id, status) VALUES (%s,%s,'pending') "
                    "ON DUPLICATE KEY UPDATE status='pending', created_at=UTC_TIMESTAMP()", (me(), id))
            notify(id, "follow_request")
        else:
            execute("INSERT IGNORE INTO follows (follower_id, following_id) VALUES (%s,%s)", (me(), id))
            execute("DELETE FROM follow_requests WHERE requester_id=%s AND requested_user_id=%s", (me(), id))
            notify(id, "follow", me())
    return _state(id)

def unfollow(id):
    execute("DELETE FROM follows WHERE follower_id=%s AND following_id=%s", (me(), id))
    execute("DELETE FROM follow_requests WHERE requester_id=%s AND requested_user_id=%s", (me(), id))
    return _state(id)

def follow_requests():
    rows = query(f"SELECT r.id AS request_id, r.created_at, {USER_COLS} FROM follow_requests r JOIN users u ON u.id=r.requester_id "
                 "WHERE r.requested_user_id=%s AND r.status='pending' ORDER BY r.created_at DESC", (me(),))
    return jsonify(requests=rows)

def _own_request(rid):
    return query("SELECT * FROM follow_requests WHERE id=%s AND requested_user_id=%s AND status='pending'", (rid, me()), one=True)

def approve_request(id):
    r = _own_request(id)
    if not r: return jsonify(error="Request not found."), 404
    execute("UPDATE follow_requests SET status='approved' WHERE id=%s", (id,))
    execute("INSERT IGNORE INTO follows (follower_id, following_id) VALUES (%s,%s)", (r["requester_id"], me()))
    return jsonify(message="Request approved.")

def reject_request(id):
    if not _own_request(id): return jsonify(error="Request not found."), 404
    execute("UPDATE follow_requests SET status='rejected' WHERE id=%s", (id,))
    return jsonify(message="Request declined.")

def block(id):
    if id == me(): return jsonify(error="You can't block yourself."), 400
    if not query("SELECT 1 FROM users WHERE id=%s", (id,), one=True): return jsonify(error="User not found."), 404
    execute("INSERT IGNORE INTO blocks (blocker_id, blocked_id) VALUES (%s,%s)", (me(), id))
    execute("DELETE FROM follows WHERE (follower_id=%(a)s AND following_id=%(b)s) OR (follower_id=%(b)s AND following_id=%(a)s)", {"a": me(), "b": id})
    execute("DELETE FROM follow_requests WHERE (requester_id=%(a)s AND requested_user_id=%(b)s) OR (requester_id=%(b)s AND requested_user_id=%(a)s)", {"a": me(), "b": id})
    return jsonify(message="User blocked.")

def unblock(id):
    execute("DELETE FROM blocks WHERE blocker_id=%s AND blocked_id=%s", (me(), id))
    return jsonify(message="User unblocked.")

def blocked_list():
    return jsonify(users=query(f"SELECT {USER_COLS} FROM blocks b JOIN users u ON u.id=b.blocked_id WHERE b.blocker_id=%s ORDER BY b.created_at DESC", (me(),)))
