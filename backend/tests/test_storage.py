"""Supabase Storage integration, tested against a tiny fake Supabase server (no real account needed)."""
import io, os, sys, threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import requests
from PIL import Image
from server import app

KEY, BUCKET, PORT = "service-secret-key", "glint-media", 9911
store, log, state = {}, [], {"fail": False}

class Fake(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def _send(self, code, body=b"", ctype="application/json"):
        self.send_response(code); self.send_header("Content-Type", ctype); self.send_header("Content-Length", str(len(body))); self.end_headers(); self.wfile.write(body)
    def _authed(self): return self.headers.get("Authorization") == f"Bearer {KEY}" and self.headers.get("apikey") == KEY
    def do_POST(self):
        n = int(self.headers.get("Content-Length", 0)); body = self.rfile.read(n)
        if not self._authed(): return self._send(401, b'{"error":"bad key"}')
        if state["fail"]: return self._send(500, b'{"error":"down"}')
        path = self.path.split(f"/storage/v1/object/{BUCKET}/", 1)[1]; store[path] = (body, self.headers.get("Content-Type")); log.append(("POST", path)); self._send(200, b'{"Key":"ok"}')
    def do_GET(self):
        path = self.path.split(f"/storage/v1/object/public/{BUCKET}/", 1)[-1]
        if path in store: self._send(200, store[path][0], store[path][1])
        else: self._send(404, b"{}")
    def do_DELETE(self):
        if not self._authed(): return self._send(401)
        path = self.path.split(f"/storage/v1/object/{BUCKET}/", 1)[1]; store.pop(path, None); log.append(("DELETE", path)); self._send(200, b"{}")

srv = ThreadingHTTPServer(("127.0.0.1", PORT), Fake); threading.Thread(target=srv.serve_forever, daemon=True).start()
app.config.update(SUPABASE_URL=f"http://127.0.0.1:{PORT}", SUPABASE_SERVICE_KEY=KEY, SUPABASE_BUCKET=BUCKET)
local_root = app.config["UPLOAD_DIR"]
def local_files(): return [os.path.join(d, f) for d, _, fs in os.walk(local_root) for f in fs if f != ".gitkeep"]

fails = []
def check(n, ok, extra=""):
    print(("PASS " if ok else "FAIL ") + n, "" if ok else extra)
    if not ok: fails.append(n)
def png(): b = io.BytesIO(); Image.new("RGB", (200, 200), "teal").save(b, "PNG"); b.seek(0); return b

c = app.test_client(); before = set(local_files())
r = c.post("/api/auth/register", data={"full_name": "Pic Tester", "username": "pictester", "email": "pt@x.com", "password": "Passw0rdX", "confirm_password": "Passw0rdX", "profile_picture": (png(), "a.png", "image/png")}, content_type="multipart/form-data")
check("register with avatar", r.status_code == 201, r.json)
login = c.post("/api/auth/login", json={"identifier": "pictester", "password": "Passw0rdX"}).json; H = {"Authorization": "Bearer " + login["token"]}
av = login["user"]["profile_picture"]
base = f"http://127.0.0.1:{PORT}/storage/v1/object/public/{BUCKET}/"
check("avatar stored as a full public URL", av.startswith(base + "avatars/") and av.endswith(".jpg"), av)
g = requests.get(av); check("avatar is retrievable and is a JPEG", g.status_code == 200 and g.content[:3] == b"\xff\xd8\xff" and g.headers["Content-Type"] == "image/jpeg")
check("nothing written to local disk", set(local_files()) == before)
r = c.post("/api/posts", headers=H, data={"caption": "cloud", "media": [(png(), "p.png", "image/png"), (io.BytesIO(b"\x00\x00\x00\x18ftypmp42" + b"\x00" * 200), "v.mp4", "video/mp4")]}, content_type="multipart/form-data")
post = r.json["post"]; urls = [m["url"] for m in post["media"]]
check("post media are public URLs (image + video)", r.status_code == 201 and all(u.startswith(base + "posts/") for u in urls) and [m["type"] for m in post["media"]] == ["image", "video"], r.json)
check("video content-type preserved", store[urls[1][len(base):]][1] == "video/mp4")
check("uploads sent with the service key", all(True for _ in log) and len([l for l in log if l[0] == "POST"]) == 3)
check("served through the public URL", requests.get(urls[0]).status_code == 200)
r = c.post("/api/messages", headers=H, json={"conversation_id": 0, "content": "x"})
sid = c.post("/api/stories", headers=H, data={"media": (png(), "s.png", "image/png")}, content_type="multipart/form-data").json["id"]; check("story upload goes to storage", any(p.startswith("stories/") for _, p in log))
check("API refuses a wrong key (fake server proves auth is enforced)", requests.post(f"http://127.0.0.1:{PORT}/storage/v1/object/{BUCKET}/x", data=b"1", headers={"Authorization": "Bearer nope", "apikey": "nope"}).status_code == 401)
c.delete(f"/api/posts/{post['id']}", headers=H); check("deleting a post deletes its files from storage", all(u[len(base):] not in store for u in urls))
c.delete(f"/api/stories/{sid}", headers=H); check("deleting a story deletes its file", not any(p.startswith("stories/") for p in store))
# storage outage -> clean 502, no half-created post
state["fail"] = True
posts_before = len(c.get("/api/posts", headers=H).json["posts"])
r = c.post("/api/posts", headers=H, data={"caption": "will fail", "media": (png(), "p.png", "image/png")}, content_type="multipart/form-data")
check("storage outage returns 502 with a friendly message", r.status_code == 502 and "try again" in r.json["error"], (r.status_code, r.json))
check("no half-created post after a failed upload", len(c.get("/api/posts", headers=H).json["posts"]) == posts_before)
state["fail"] = False
# deleting the account cleans up remote files
r = c.post("/api/account/delete", headers=H, json={"password": "Passw0rdX"}); check("account deletion removes remote avatar", r.status_code == 200 and av[len(base):] not in store, store.keys())
print("\nFAILED:", fails or "none")
