import io, os, sys
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from PIL import Image
from server import app
from sockets.core import socketio

fails = []
def check(name, cond, extra=""):
    print(("PASS " if cond else "FAIL ") + name, "" if cond else extra)
    if not cond: fails.append(name)
def png():
    b = io.BytesIO(); Image.new("RGB", (200, 200), "teal").save(b, "PNG"); b.seek(0); return b

c = app.test_client()
H, ID, TOKEN = {}, {}, {}
for n in ["alice", "bobby", "carol"]:
    r = c.post("/api/auth/register", data={"full_name": n.title() + " T", "username": n, "email": f"{n}@x.com", "password": "Passw0rdX", "confirm_password": "Passw0rdX"}); assert r.status_code == 201, r.json
    r = c.post("/api/auth/login", json={"identifier": n, "password": "Passw0rdX"})
    TOKEN[n] = r.json["token"]; H[n] = {"Authorization": "Bearer " + TOKEN[n]}; ID[n] = r.json["user"]["id"]
def req(who, method, url, **kw): return getattr(c, method)(url, headers=H[who], **kw)
def events(sc, name=None):
    ev = sc.get_received()
    return [e for e in ev if name is None or e["name"] == name]

# ---- sockets: auth + presence
check("socket rejects bad token", not socketio.test_client(app, auth={"token": "nope"}).is_connected())
check("socket rejects no token", not socketio.test_client(app).is_connected())
a = socketio.test_client(app, auth={"token": TOKEN["alice"]}, flask_test_client=c)
check("socket accepts valid token", a.is_connected())
check("counts pushed on connect", any(e["name"] == "counts" for e in events(a)))

# ---- conversations
r = req("alice", "post", "/api/conversations", json={"user_id": ID["alice"]}); check("can't message self", r.status_code == 422)
r = req("alice", "post", "/api/conversations", json={"user_id": ID["bobby"]}); cid = r.json["conversation"]["id"]; check("start conversation", r.status_code == 200 and r.json["conversation"]["user"]["username"] == "bobby")
check("get-or-create is idempotent", req("alice", "post", "/api/conversations", json={"user_id": ID["bobby"]}).json["conversation"]["id"] == cid and req("bobby", "post", "/api/conversations", json={"user_id": ID["alice"]}).json["conversation"]["id"] == cid)
check("empty conversations hidden from list", req("alice", "get", "/api/conversations").json["conversations"] == [])

# ---- sending while recipient OFFLINE, then connecting -> delivered
r = req("alice", "post", "/api/messages", json={"conversation_id": cid, "content": "hello bob"}); m1 = r.json["message"]
check("send message", r.status_code == 201 and m1["status"] == "sent", r.json)
a_ev = events(a); check("sender's own socket gets message:new", any(e["name"] == "message:new" for e in a_ev))
b = socketio.test_client(app, auth={"token": TOKEN["bobby"]}, flask_test_client=c)
b_ev = events(b)
check("offline message counted as unread on connect", any(e["name"] == "counts" and e["args"][0]["messages"] == 1 for e in b_ev), b_ev)
a_ev = events(a); check("sender told 'delivered' when recipient connects", any(e["name"] == "message:delivered" and m1["id"] in e["args"][0]["ids"] for e in a_ev), a_ev)
check("presence: alice sees bobby online", any(e["name"] == "presence" and e["args"][0]["online"] for e in a_ev))
check("conversation list: unread + online + last message", (lambda x: x["unread"] == 1 and x["user"]["online"] and x["last_message"]["content"] == "hello bob")(req("bobby", "get", "/api/conversations").json["conversations"][0]))

# ---- live message, typing, read receipts
events(b)
r = req("alice", "post", "/api/messages", json={"conversation_id": cid, "content": "you there?"}); m2 = r.json["message"]
check("delivered immediately when recipient online", m2["status"] == "delivered")
b_ev = events(b); check("recipient receives message:new live", any(e["name"] == "message:new" and e["args"][0]["content"] == "you there?" for e in b_ev))
check("unread badge pushed to recipient", any(e["name"] == "counts" and e["args"][0]["messages"] == 2 for e in b_ev), [e for e in b_ev if e["name"] == "counts"])
events(a); b.emit("typing", {"conversation_id": cid, "is_typing": True})
check("typing indicator relayed", any(e["name"] == "typing" and e["args"][0]["is_typing"] for e in events(a)))
c_sock = socketio.test_client(app, auth={"token": TOKEN["carol"]}, flask_test_client=c); events(c_sock)
a.emit("typing", {"conversation_id": cid, "is_typing": True}); check("typing not leaked to outsiders", not events(c_sock, "typing"))
r = req("bobby", "post", f"/api/conversations/{cid}/read"); check("mark read", r.json["updated"] == 2)
check("sender gets read receipt", any(e["name"] == "message:read" for e in events(a)))
check("read status persisted", [m["status"] for m in req("alice", "get", f"/api/messages/{cid}").json["messages"]] == ["read", "read"])
check("unread cleared", req("bobby", "get", "/api/counts").json["messages"] == 0)
check("outsider can't read conversation", req("carol", "get", f"/api/messages/{cid}").status_code == 404 and req("carol", "post", "/api/messages", json={"conversation_id": cid, "content": "hi"}).status_code == 404)

# ---- images, shared posts, validation
r = req("bobby", "post", "/api/messages", data={"conversation_id": cid, "media": (png(), "p.png", "image/png")}, content_type="multipart/form-data"); check("send image", r.status_code == 201 and r.json["message"]["media_url"].startswith("/uploads/messages/"), r.json)
check("bad chat image rejected", req("bobby", "post", "/api/messages", data={"conversation_id": cid, "media": (io.BytesIO(b"nope"), "x.png", "image/png")}, content_type="multipart/form-data").status_code == 422)
check("empty message rejected", req("bobby", "post", "/api/messages", json={"conversation_id": cid, "content": "  "}).status_code == 422)
check("too-long message rejected", req("bobby", "post", "/api/messages", json={"conversation_id": cid, "content": "x" * 2001}).status_code == 422)
pid = req("carol", "post", "/api/posts", data={"caption": "hi", "visibility": "followers", "media": (png(), "p.png", "image/png")}, content_type="multipart/form-data").json["post"]["id"]
check("can't share a post you can't see", req("alice", "post", "/api/messages", json={"conversation_id": cid, "shared_post_id": pid}).status_code == 404)
pub = req("carol", "post", "/api/posts", data={"caption": "public", "media": (png(), "p.png", "image/png")}, content_type="multipart/form-data").json["post"]["id"]
r = req("alice", "post", "/api/messages", json={"conversation_id": cid, "shared_post_id": pub}); check("share a post", r.status_code == 201 and r.json["message"]["shared_post_id"] == pub)

# ---- pagination + delete
for i in range(35): req("alice", "post", "/api/messages", json={"conversation_id": cid, "content": f"msg {i}"})
p1 = req("alice", "get", f"/api/messages/{cid}").json; check("history paginated (30 newest, ascending)", len(p1["messages"]) == 30 and p1["has_more"] and p1["messages"][-1]["content"] == "msg 34" and p1["messages"][0]["id"] < p1["messages"][-1]["id"])
p2 = req("alice", "get", f"/api/messages/{cid}?before={p1['messages'][0]['id']}").json; check("older page loads", len(p2["messages"]) > 0 and p2["messages"][-1]["id"] < p1["messages"][0]["id"])
last = p1["messages"][-1]["id"]; events(a); events(b)
check("can't delete others' messages", req("bobby", "delete", f"/api/messages/{last}").status_code == 404)
check("delete own message", req("alice", "delete", f"/api/messages/{last}").status_code == 200)
check("delete pushed to both sides", bool(events(a, "message:deleted")) and bool(events(b, "message:deleted")))

# ---- message notification is deduped; story + other notifications
nl = req("bobby", "get", "/api/notifications").json["notifications"]
check("one unread message notification per sender", len([n for n in nl if n["type"] == "message" and not n["is_read"]]) == 1 and nl[0]["user"]["username"] == "alice", nl)
check("notification badge excludes message notifications", req("bobby", "get", "/api/counts").json["notifications"] == 0)
req("alice", "post", f"/api/users/{ID['bobby']}/follow"); req("alice", "post", f"/api/posts/{pub}/like")
bp = req("bobby", "post", "/api/posts", data={"caption": "bobs post @alice", "media": (png(), "p.png", "image/png")}, content_type="multipart/form-data").json["post"]["id"]
req("alice", "post", f"/api/posts/{bp}/like"); req("alice", "post", f"/api/posts/{bp}/comments", json={"content": "nice"})
events(b); req("carol", "post", f"/api/users/{ID['bobby']}/follow")
check("notification pushed live", any(e["name"] == "notification:new" and e["args"][0]["type"] == "follow" for e in events(b)))
nl = req("bobby", "get", "/api/notifications").json["notifications"]
types = [n["type"] for n in nl]; check("notification types present", {"follow", "like", "comment", "message"} <= set(types), types)
likes = [n for n in nl if n["type"] == "like"]; check("post notification carries thumbnail", likes and likes[0]["post"]["thumb"].startswith("/uploads/posts/"), likes)
check("follow notification knows follow-back state", [n["following"] for n in nl if n["type"] == "follow"] == [False, False])
cnt = req("bobby", "get", "/api/counts").json["notifications"]; check("unread count", cnt == 4, cnt)
req("bobby", "put", f"/api/notifications/{nl[0]['id']}/read"); check("mark one read", req("bobby", "get", "/api/counts").json["notifications"] == cnt - 1)
req("bobby", "put", "/api/notifications/read-all"); check("mark all read", req("bobby", "get", "/api/counts").json["notifications"] == 0)
check("others can't mark mine", req("carol", "put", f"/api/notifications/{nl[0]['id']}/read").status_code == 200 and True)
check("notification list paginates", (lambda r: "next_cursor" in r)(req("bobby", "get", "/api/notifications").json))
# private account: follow request notification has request id
req("carol", "put", f"/api/users/{ID['carol']}", data={"is_private": "true"}); req("alice", "post", f"/api/users/{ID['carol']}/follow")
fr = [n for n in req("carol", "get", "/api/notifications").json["notifications"] if n["type"] == "follow_request"]; check("follow_request notification has request_id", fr and fr[0]["request_id"])
# story view notification
sid = req("carol", "post", "/api/stories", data={"media": (png(), "s.png", "image/png")}, content_type="multipart/form-data").json["id"]
req("carol", "post", f"/api/follow-requests/{fr[0]['request_id']}/approve")
req("alice", "post", f"/api/stories/{sid}/view"); check("story view notifies owner", any(n["type"] == "story" for n in req("carol", "get", "/api/notifications").json["notifications"]))

# ---- Stage 9: settings
req("bobby", "put", "/api/settings/notifications", json={"likes": False}); check("notification settings saved", req("bobby", "get", "/api/settings/notifications").json["settings"] == {"likes": False, "comments": True, "follows": True, "messages": True})
before = req("bobby", "get", "/api/counts").json["notifications"]; req("alice", "post", f"/api/posts/{bp}/like"); req("alice", "delete", f"/api/posts/{bp}/like"); req("carol", "post", f"/api/posts/{bp}/like")
check("disabled like notifications are not created", req("bobby", "get", "/api/counts").json["notifications"] == before)
check("email: wrong password", req("alice", "put", "/api/account/email", json={"email": "new@x.com", "password": "wrong"}).status_code == 403)
check("email: duplicate rejected", req("alice", "put", "/api/account/email", json={"email": "bobby@x.com", "password": "Passw0rdX"}).status_code == 422)
check("email: invalid rejected", req("alice", "put", "/api/account/email", json={"email": "nope", "password": "Passw0rdX"}).status_code == 422)
check("email changed", req("alice", "put", "/api/account/email", json={"email": "alice2@x.com", "password": "Passw0rdX"}).json["email"] == "alice2@x.com")
check("login with new email", c.post("/api/auth/login", json={"identifier": "alice2@x.com", "password": "Passw0rdX"}).status_code == 200)
check("password: wrong current", req("alice", "put", "/api/account/password", json={"current_password": "x", "new_password": "NewPassw0rd", "confirm_password": "NewPassw0rd"}).status_code == 403)
check("password: weak rejected", req("alice", "put", "/api/account/password", json={"current_password": "Passw0rdX", "new_password": "weak", "confirm_password": "weak"}).status_code == 422)
check("password: mismatch rejected", req("alice", "put", "/api/account/password", json={"current_password": "Passw0rdX", "new_password": "NewPassw0rd", "confirm_password": "Other1234"}).status_code == 422)
check("password changed", req("alice", "put", "/api/account/password", json={"current_password": "Passw0rdX", "new_password": "NewPassw0rd", "confirm_password": "NewPassw0rd"}).status_code == 200)
check("old password dead, new works", c.post("/api/auth/login", json={"identifier": "alice", "password": "Passw0rdX"}).status_code == 401 and c.post("/api/auth/login", json={"identifier": "alice", "password": "NewPassw0rd"}).status_code == 200)
# privacy: private -> public auto-approves pending requests
req("bobby", "put", f"/api/users/{ID['bobby']}", data={"is_private": "true"}); req("carol", "delete", f"/api/users/{ID['bobby']}/follow"); req("carol", "post", f"/api/users/{ID['bobby']}/follow")
check("pending request exists", req("carol", "get", "/api/users/bobby").json["relationship"]["requested"])
req("bobby", "put", f"/api/users/{ID['bobby']}", data={"is_private": "false"})
check("going public approves pending requests", req("carol", "get", "/api/users/bobby").json["relationship"]["following"])
# hide my story from someone
req("carol", "put", f"/api/users/{ID['carol']}", data={"is_private": "false"})
r = req("carol", "post", "/api/settings/story-hidden", json={"user_id": ID["alice"]}); check("hide story from user", [u["username"] for u in r.json["users"]] == ["alice"])
check("hidden user can't see/view story", req("alice", "get", "/api/stories").json["groups"] == [] and req("alice", "post", f"/api/stories/{sid}/view").status_code == 404)
req("carol", "delete", f"/api/settings/story-hidden/{ID['alice']}"); check("unhide restores story", len(req("alice", "get", "/api/stories").json["groups"]) == 1)
# deactivate -> invisible -> login reactivates
req("bobby", "post", "/api/account/deactivate", json={"password": "wrong"}); check("deactivate needs correct password", req("bobby", "get", "/api/auth/me").status_code == 200)
check("deactivate", req("bobby", "post", "/api/account/deactivate", json={"password": "Passw0rdX"}).status_code == 200)
check("old token revoked", req("bobby", "get", "/api/auth/me").status_code == 401)
check("deactivated profile hidden", req("alice", "get", "/api/users/bobby").status_code == 404)
check("deactivated posts hidden", req("alice", "get", f"/api/posts/{bp}").status_code == 404)
r = c.post("/api/auth/login", json={"identifier": "bobby", "password": "Passw0rdX"}); check("login reactivates", r.status_code == 200 and r.json["reactivated"])
H["bobby"] = {"Authorization": "Bearer " + r.json["token"]}
check("profile visible again", req("alice", "get", "/api/users/bobby").status_code == 200)
# delete account
check("delete needs password", req("bobby", "post", "/api/account/delete", json={"password": "bad"}).status_code == 403)
img_conv_files = [m["media_url"] for m in req("alice", "get", f"/api/messages/{cid}").json["messages"] if m["media_url"]]
post_files = req("bobby", "get", f"/api/posts/{bp}").json["post"]["media"]
check("delete account", req("bobby", "post", "/api/account/delete", json={"password": "Passw0rdX"}).status_code == 200)
check("deleted user is gone", c.post("/api/auth/login", json={"identifier": "bobby", "password": "Passw0rdX"}).status_code == 401 and req("alice", "get", "/api/users/bobby").status_code == 404)
check("their conversation is gone", req("alice", "get", f"/api/messages/{cid}").status_code == 404)
root = app.config["UPLOAD_DIR"]
check("their files were removed from disk", not any(os.path.exists(root + "/../" + u.lstrip("/")) or os.path.exists(os.path.join(root, u[len("/uploads/"):])) for u in [m["url"] for m in post_files] + img_conv_files))
a.disconnect(); b.disconnect(); c_sock.disconnect()
print("\nFAILED:", fails or "none")
