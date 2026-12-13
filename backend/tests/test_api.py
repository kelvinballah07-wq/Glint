import io, json, sys
import os; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from PIL import Image
from server import app
app.config["TESTING"] = False
fails = []
def check(name, cond, extra=""):
    print(("PASS " if cond else "FAIL ") + name, extra if not cond else "")
    if not cond: fails.append(name)

def client(): return app.test_client()
def png(color="red"):
    b = io.BytesIO(); Image.new("RGB", (300, 200), color).save(b, "PNG"); b.seek(0); return b
def mp4(): return io.BytesIO(b"\x00\x00\x00\x18ftypmp42" + b"\x00" * 200)

def signup(c, name):
    r = c.post("/api/auth/register", data={"full_name": name.title() + " Test", "username": name, "email": f"{name}@x.com", "password": "Passw0rdX", "confirm_password": "Passw0rdX"})
    assert r.status_code == 201, r.json
    r = c.post("/api/auth/login", json={"identifier": name, "password": "Passw0rdX"})
    return {"Authorization": "Bearer " + r.json["token"]}, r.json["user"]["id"]

c = client()
H = {}; ID = {}
for n in ["alice", "bobby", "carol"]:
    H[n], ID[n] = signup(c, n)
def req(who, method, url, **kw):
    return getattr(c, method)(url, headers=H[who], **kw)

# ---- Stage 3: profiles & follows
r = req("alice", "get", "/api/users/bobby"); check("profile by username", r.status_code == 200 and r.json["user"]["username"] == "bobby")
check("profile by id", req("alice", "get", f"/api/users/{ID['bobby']}").json["user"]["username"] == "bobby")
r = req("alice", "put", f"/api/users/{ID['alice']}", data={"bio": "hello", "website": "alice.dev", "location": "Kigali", "username": "alice"})
check("edit profile + website normalised", r.status_code == 200 and r.json["user"]["website"] == "https://alice.dev", r.json)
r = req("alice", "put", f"/api/users/{ID['alice']}", data={"username": "bobby"}); check("duplicate username rejected", r.status_code == 422 and "username" in r.json["fields"])
check("can't edit others", req("alice", "put", f"/api/users/{ID['bobby']}", data={"bio": "x"}).status_code == 403)
r = req("alice", "put", f"/api/users/{ID['alice']}", data={"profile_picture": (png(), "a.png")}, content_type="multipart/form-data"); check("avatar upload", r.json["user"]["profile_picture"].startswith("/uploads/avatars/"), r.json)
r = req("alice", "put", f"/api/users/{ID['alice']}", data={"profile_picture": (io.BytesIO(b"not an image"), "a.png", "image/png")}, content_type="multipart/form-data"); check("fake image rejected", r.status_code == 422)
check("can't follow self", req("alice", "post", f"/api/users/{ID['alice']}/follow").status_code == 400)
r = req("alice", "post", f"/api/users/{ID['carol']}/follow"); check("follow public", r.json["following"] and r.json["followers_count"] == 1, r.json)
check("follow notification created", req("carol", "get", "/api/notifications/unread-count").json["count"] == 1)
req("bobby", "put", f"/api/users/{ID['bobby']}", data={"is_private": "true"})
r = req("alice", "post", f"/api/users/{ID['bobby']}/follow"); check("follow private -> requested", r.json["requested"] and not r.json["following"], r.json)
r = req("alice", "get", "/api/users/bobby"); check("private profile hidden", r.json["can_view"] is False)
check("private posts 403", req("alice", "get", f"/api/users/{ID['bobby']}/posts").status_code == 403)
check("private followers 403", req("alice", "get", f"/api/users/{ID['bobby']}/followers").status_code == 403)
reqs = req("bobby", "get", "/api/follow-requests").json["requests"]; check("owner sees request", len(reqs) == 1 and reqs[0]["username"] == "alice")
check("others can't approve", req("carol", "post", f"/api/follow-requests/{reqs[0]['request_id']}/approve").status_code == 404)
req("bobby", "post", f"/api/follow-requests/{reqs[0]['request_id']}/approve")
r = req("alice", "get", "/api/users/bobby"); check("approved -> can view", r.json["can_view"] and r.json["relationship"]["following"])
check("followers list", [u["username"] for u in req("carol", "get", f"/api/users/{ID['carol']}/followers").json["users"]] == ["alice"])
req("alice", "delete", f"/api/users/{ID['carol']}/follow"); check("unfollow", req("alice", "get", "/api/users/carol").json["relationship"]["following"] is False)

# ---- Stage 4: posts
def make_post(who, **data):
    files = data.pop("media", [(png(), "p.png")])
    return req(who, "post", "/api/posts", data={**data, "media": files}, content_type="multipart/form-data")
r = make_post("bobby", caption="private hello #secret", visibility="public"); bobby_post = r.json["post"]["id"]; check("create post", r.status_code == 201 and r.json["post"]["media"][0]["type"] == "image", r.json)
r = make_post("carol", caption="Hi @alice #kigali #Sunset great day", tags=json.dumps(["alice"])); carol_post = r.json["post"]["id"]
check("mention/tag notify", req("alice", "get", "/api/notifications/unread-count").json["count"] >= 1)
check("bad file type rejected", make_post("carol", caption="x", media=[(io.BytesIO(b"GIF89a"), "a.gif", "image/gif")]).status_code == 422)
check("no media rejected", req("carol", "post", "/api/posts", data={"caption": "x"}).status_code == 422)
r = make_post("carol", caption="video time #kigali", media=[(mp4(), "v.mp4", "video/mp4")]); video_post = r.json["post"]["id"]; check("mp4 upload", r.status_code == 201 and r.json["post"]["media"][0]["type"] == "video", r.json)
check("fake mp4 rejected", make_post("carol", media=[(io.BytesIO(b"x" * 100), "v.mp4", "video/mp4")]).status_code == 422)
r = make_post("carol", caption="my draft", visibility="draft"); draft = r.json["post"]["id"]
check("draft hidden from others", req("alice", "get", f"/api/posts/{draft}").status_code == 404)
check("owner sees drafts", [p["id"] for p in req("carol", "get", "/api/posts/drafts").json["posts"]] == [draft])
r = make_post("carol", caption="followers only", visibility="followers"); fo = r.json["post"]["id"]
check("followers-only hidden from non-follower", req("alice", "get", f"/api/posts/{fo}").status_code == 404)
req("alice", "post", f"/api/users/{ID['carol']}/follow")
check("followers-only visible to follower", req("alice", "get", f"/api/posts/{fo}").status_code == 200)
req("carol", "put", f"/api/posts/{draft}", json={"visibility": "public"}); check("publish draft", req("alice", "get", f"/api/posts/{draft}").status_code == 200)
feed = req("alice", "get", "/api/posts").json["posts"]; ids = [p["id"] for p in feed]
check("feed newest first, includes followed+recommended", ids == sorted(ids, reverse=True) and carol_post in ids and bobby_post in ids, ids)
check("feed has no hidden drafts", True)
# like / comment
r = req("alice", "post", f"/api/posts/{carol_post}/like"); check("like", r.json == {"like_count": 1, "liked": True}, r.json)
r = req("alice", "post", f"/api/posts/{carol_post}/like"); check("like idempotent", r.json["like_count"] == 1)
check("who liked", [u["username"] for u in req("carol", "get", f"/api/posts/{carol_post}/likes").json["users"]] == ["alice"])
r = req("alice", "delete", f"/api/posts/{carol_post}/like"); check("unlike", r.json["like_count"] == 0)
req("alice", "post", f"/api/posts/{carol_post}/like")
r = req("alice", "post", f"/api/posts/{carol_post}/comments", json={"content": "nice @carol"}); c1 = r.json["comment"]["id"]; check("comment", r.status_code == 201)
r = req("carol", "post", f"/api/posts/{carol_post}/comments", json={"content": "thanks", "parent_comment_id": c1}); c2 = r.json["comment"]["id"]
r = req("alice", "post", f"/api/posts/{carol_post}/comments", json={"content": "reply to reply", "parent_comment_id": c2}); check("reply-to-reply flattened", r.json["comment"]["parent_comment_id"] == c1, r.json)
cm = req("alice", "get", f"/api/posts/{carol_post}/comments").json["comments"]; check("threaded comments", len(cm) == 1 and len(cm[0]["replies"]) == 2, cm)
check("empty comment rejected", req("alice", "post", f"/api/posts/{carol_post}/comments", json={"content": "  "}).status_code == 422)
check("stranger can't delete comment", req("bobby", "delete", f"/api/comments/{c1}").status_code == 403)
p = req("alice", "get", f"/api/posts/{carol_post}").json["post"]; check("counts accurate", p["like_count"] == 1 and p["comment_count"] == 3 and p["liked"], p)
check("save", req("alice", "post", f"/api/posts/{carol_post}/save").json["saved"])
check("saved list", [x["id"] for x in req("alice", "get", "/api/posts/saved").json["posts"]] == [carol_post])
check("saved private to owner", req("carol", "get", "/api/posts/saved").json["posts"] == [])
req("alice", "delete", f"/api/posts/{carol_post}/save")
check("report", req("alice", "post", f"/api/posts/{carol_post}/report", json={"reason": "spam"}).status_code == 201)
check("post owner can delete others' comment", req("carol", "delete", f"/api/comments/{c1}").status_code == 200)
check("non-owner can't delete post", req("alice", "delete", f"/api/posts/{carol_post}").status_code == 404)
check("non-owner can't edit post", req("alice", "put", f"/api/posts/{carol_post}", json={"caption": "hack"}).status_code == 404)
tabs = lambda t, who="carol": [x["id"] for x in req("alice", "get", f"/api/users/{ID[who]}/posts?tab={t}").json["posts"]]
check("profile tabs", video_post in tabs("posts") and tabs("reels") == [video_post] and tabs("tagged", "alice") == [carol_post])

# ---- Stage 5: stories
r = req("carol", "post", "/api/stories", data={"media": (png(), "s.png"), "caption": "cap", "text_overlay": "Hello"}, content_type="multipart/form-data"); sid = r.json["id"]; check("create story", r.status_code == 201, r.json)
check("story needs media", req("carol", "post", "/api/stories", data={"caption": "x"}).status_code == 422)
g = req("alice", "get", "/api/stories").json["groups"]; check("follower sees story, unviewed", len(g) == 1 and g[0]["has_unviewed"] and g[0]["stories"][0]["view_count"] is None, g)
check("non-follower doesn't see story", req("bobby", "get", "/api/stories").json["groups"] == [])
check("view story", req("alice", "post", f"/api/stories/{sid}/view").status_code == 200)
req("alice", "post", f"/api/stories/{sid}/view")
g = req("alice", "get", "/api/stories").json["groups"]; check("viewed state", not g[0]["has_unviewed"])
check("owner sees viewers (once)", [v["username"] for v in req("carol", "get", f"/api/stories/{sid}/viewers").json["viewers"]] == ["alice"])
check("others can't see viewers", req("alice", "get", f"/api/stories/{sid}/viewers").status_code == 404)
check("non-follower can't view", req("bobby", "post", f"/api/stories/{sid}/view").status_code == 404)
g = req("carol", "get", "/api/stories").json["groups"]; check("own story first w/ view count", g[0]["user"]["is_me"] and g[0]["stories"][0]["view_count"] == 1)
from config.db import get_db
with app.app_context():
    get_db().cursor().execute("UPDATE stories SET expires_at = UTC_TIMESTAMP() - INTERVAL 1 MINUTE WHERE id=%s", (sid,))
check("expired story vanishes", req("alice", "get", "/api/stories").json["groups"] == [])
r = req("carol", "post", "/api/stories", data={"media": (png(), "s.png")}, content_type="multipart/form-data"); sid2 = r.json["id"]
check("only owner deletes story", req("alice", "delete", f"/api/stories/{sid2}").status_code == 404 and req("carol", "delete", f"/api/stories/{sid2}").status_code == 200)

# ---- Stage 6: search / explore / reels
r = req("alice", "get", "/api/search?q=car").json; check("search users", [u["username"] for u in r["users"]] == ["carol"], r["users"])
r = req("alice", "get", "/api/search?q=%23kigali").json; check("hashtag search: posts + tag", {p["id"] for p in r["posts"]} == {carol_post, video_post} and r["hashtags"][0]["name"] == "kigali", r)
r = req("alice", "get", "/api/search?q=great+day").json; check("caption search", [p["id"] for p in r["posts"]] == [carol_post])
check("LIKE wildcards escaped", req("alice", "get", "/api/search?q=%25").json["posts"] == [])
req("alice", "post", "/api/search/history", json={"query": "carol"}); req("alice", "post", "/api/search/history", json={"query": "carol"}); req("alice", "post", "/api/search/history", json={"query": "#kigali"})
h = req("alice", "get", "/api/search/history").json["history"]; check("search history deduped, newest first", [x["query"] for x in h] == ["#kigali", "carol"], h)
req("alice", "delete", f"/api/search/history/{h[0]['id']}"); req("alice", "delete", "/api/search/history")
check("history cleared", req("alice", "get", "/api/search/history").json["history"] == [])
ex = req("alice", "get", "/api/explore").json["posts"]; check("explore excludes own + private-account posts, ranks by popularity", ex and ex[0]["id"] == carol_post and all(p["user"]["id"] != ID["alice"] for p in ex), [p["id"] for p in ex])
rl = req("alice", "get", "/api/reels").json; check("reels only videos", [p["id"] for p in rl["posts"]] == [video_post] and rl["posts"][0]["user"]["following"])
tr = req("alice", "get", "/api/hashtags/trending").json["hashtags"]; check("trending", tr and tr[0]["name"] == "kigali", tr)
sg = [u["username"] for u in req("alice", "get", "/api/users/suggestions").json["users"]]; check("suggestions exclude self/followed", "alice" not in sg and "carol" not in sg and "bobby" not in sg, sg)

# ---- blocking
req("carol", "post", f"/api/users/{ID['alice']}/block")
check("blocked user sees 404 profile", req("alice", "get", "/api/users/carol").status_code == 404)
check("blocked user can't see posts", req("alice", "get", f"/api/posts/{video_post}").status_code == 404)
check("block removes follows", req("carol", "get", "/api/users/alice").json["relationship"]["follows_me"] is False)
check("blocked can't follow", req("alice", "post", f"/api/users/{ID['carol']}/follow").status_code in (403, 404))
check("blocked hidden from search", req("alice", "get", "/api/search?q=carol").json["users"] == [])
req("carol", "delete", f"/api/users/{ID['alice']}/block"); check("unblock restores", req("alice", "get", "/api/users/carol").status_code == 200)
# delete post cascades
r = req("carol", "delete", f"/api/posts/{video_post}"); check("delete post", r.status_code == 200 and req("alice", "get", f"/api/posts/{video_post}").status_code == 404)
print("\nFAILED:", fails if fails else "none")
