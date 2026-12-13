import requests
from PIL import Image
from playwright.sync_api import sync_playwright, expect

API, B = "http://localhost:5000/api", "http://localhost:4173"
Image.new("RGB", (400, 300), "#3d5afe").save("/tmp/e2e/a.png"); Image.new("RGB", (300, 300), "#ffb020").save("/tmp/e2e/b.png")
def signup(u):
    requests.post(f"{API}/auth/register", data=dict(full_name=u.title() + " Demo", username=u, email=f"{u}@x.com", password="Passw0rdX", confirm_password="Passw0rdX"))
    return {"Authorization": "Bearer " + requests.post(f"{API}/auth/login", json=dict(identifier=u, password="Passw0rdX")).json()["token"]}
ha, hb = signup("alice"), signup("bobby")
post = requests.post(f"{API}/posts", headers=hb, data={"caption": "Bob's first post"}, files={"media": ("b.png", open("/tmp/e2e/b.png", "rb"), "image/png")}).json()["post"]["id"]
requests.post(f"{API}/users/{requests.get(f'{API}/auth/me', headers=hb).json()['user']['id']}/follow", headers=ha)   # alice follows bobby

ok = []
def step(n): print("OK  ", n); ok.append(n)
def login(pg, u, pw="Passw0rdX"):
    pg.goto(B + "/login"); pg.fill("input[autocomplete=username]", u); pg.fill("input[autocomplete=current-password]", pw)
    pg.click("button:has-text('Log in')"); pg.wait_for_url(B + "/")

with sync_playwright() as p:
    br = p.chromium.launch()
    errs = []
    def ctx(w=1400, h=900, scheme="light"):
        c = br.new_context(viewport={"width": w, "height": h}, color_scheme=scheme); pg = c.new_page()
        pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.on("console", lambda m: m.type == "error" and "Failed to load resource" not in m.text and errs.append(m.text))
        return c, pg
    ca, A = ctx(); cb, Bp = ctx()
    login(A, "alice"); login(Bp, "bobby"); step("two users logged in")

    # --- bob sits on /messages; alice starts a chat from bob's profile
    Bp.goto(B + "/messages"); Bp.wait_for_selector("text=No messages yet")
    A.goto(B + "/u/bobby"); A.click("button:has-text('Message')"); A.wait_for_url("**/messages/*"); A.wait_for_selector("text=Say hello to @bobby"); step("Message button opens a conversation")
    expect(A.locator("header >> text=Active now")).to_be_visible(timeout=8000); step("presence: alice sees bobby 'Active now'")
    A.fill("textarea[aria-label=Message]", "Hello Bob!"); A.keyboard.press("Enter"); A.wait_for_selector("p:has-text('Hello Bob!')"); step("alice sends a message (Enter)")
    expect(Bp.locator("a[title=Messages]")).to_contain_text("1", timeout=8000); step("bob's sidebar badge shows 1 unread, live")
    Bp.wait_for_selector("a[href^='/messages/']:has-text('Hello Bob!')"); step("bob's conversation list updates live with preview")
    A.screenshot(path="/tmp/e2e/m1_alice.png")
    Bp.click("a[href^='/messages/']:has-text('alice')"); Bp.wait_for_selector("p:has-text('Hello Bob!')")
    expect(Bp.locator("a[title=Messages]")).not_to_contain_text("1", timeout=8000); step("opening the chat clears the badge")
    expect(A.locator("text=Seen")).to_be_visible(timeout=8000); step("read receipt: alice sees 'Seen'")

    # --- typing indicator + live reply
    A.locator("textarea[aria-label=Message]").type("typing something", delay=30)
    expect(Bp.locator("header >> text=typing…")).to_be_visible(timeout=6000); step("bob sees alice 'typing…'")
    A.keyboard.press("Enter"); Bp.wait_for_selector("p:has-text('typing something')"); step("message arrives live, no refresh")
    Bp.fill("textarea[aria-label=Message]", "Hi Alice, got it"); Bp.keyboard.press("Enter"); A.wait_for_selector("p:has-text('Hi Alice, got it')"); step("reply arrives live")

    # --- image + shared post + delete
    A.set_input_files("input[type=file][accept^='image/jpeg']", "/tmp/e2e/a.png"); A.wait_for_selector("img[alt='Photo to send']"); A.click("button[aria-label='Send message']")
    Bp.wait_for_selector("img[alt='Photo in chat']"); step("image message delivered")
    A.goto(B + f"/p/{post}"); A.click("button[aria-label=Share]"); A.wait_for_selector("[role=dialog] >> text=bobby"); A.click("[role=dialog] button:has-text('Send')"); A.wait_for_selector("[role=dialog] >> text=Sent"); step("share post to a chat from the post")
    Bp.wait_for_selector("a:has-text(\"Bob's first post\")"); step("bob sees the shared post card live"); Bp.screenshot(path="/tmp/e2e/m2_bob.png")
    A.goto(B + "/messages"); A.click("a[href^='/messages/']:has-text('bobby')"); A.wait_for_selector("p:has-text('Hello Bob!')")
    A.locator("div.group:has-text('typing something')").hover(); A.click("div.group:has-text('typing something') button[aria-label='Delete message']")
    expect(Bp.locator("p:has-text('typing something')")).to_have_count(0, timeout=6000); step("delete own message, vanishes for both")

    # --- notifications (live)
    Bp.goto(B + "/notifications"); Bp.wait_for_selector("text=sent you a message")
    A.goto(B + f"/p/{post}"); A.click("button[aria-label=Like]"); Bp.wait_for_selector("text=liked your post."); step("notification appears live on bob's open page")
    expect(Bp.locator("a[title=Notifications]")).to_contain_text("2", timeout=6000); step("bob's bell badge counts it")
    A.fill("input[aria-label='Add a comment']", "Nice one @bobby"); A.keyboard.press("Enter") if False else A.click("button:has-text('Post')") if A.locator("button:has-text('Post')").count() else None
    Bp.screenshot(path="/tmp/e2e/n1_notifications.png")
    Bp.click("text=Mark all as read"); expect(Bp.locator("a[title=Notifications]")).not_to_contain_text("2", timeout=6000); step("mark all as read clears badge")
    Bp.click("li:has-text('liked your post') >> button"); Bp.wait_for_url(f"**/p/{post}"); step("clicking a notification opens the post")

    # --- settings
    Bp.goto(B + "/settings"); Bp.click("[role=tab]:has-text('Privacy')"); Bp.click("button[aria-label='Private account']"); Bp.wait_for_selector("text=Your account is now private"); step("privacy: switch to private")
    Bp.reload(); Bp.click("[role=tab]:has-text('Privacy')"); expect(Bp.locator("button[aria-label='Private account']")).to_have_attribute("aria-checked", "true"); step("private setting persists")
    Bp.click("[role=tab]:has-text('Notifications')"); Bp.click("button[aria-label=Likes]"); Bp.wait_for_timeout(500); Bp.reload(); Bp.click("[role=tab]:has-text('Notifications')"); expect(Bp.locator("button[aria-label=Likes]")).to_have_attribute("aria-checked", "false"); step("notification toggle persists")
    Bp.click("[role=tab]:has-text('Account')"); Bp.fill("input[autocomplete=email]", "bob2@x.com"); Bp.locator("form:has-text('New email') input[autocomplete=current-password]").fill("Passw0rdX"); Bp.click("button:has-text('Update email')"); Bp.wait_for_selector("text=Email updated"); step("change email")
    f = Bp.locator("form:has-text('Confirm new password')")
    f.locator("input[autocomplete=current-password]").fill("Passw0rdX"); f.locator("input[autocomplete=new-password]").first.fill("NewPassw0rd"); f.locator("input[autocomplete=new-password]").last.fill("NewPassw0rd"); f.locator("button:has-text('Change password')").click(); Bp.wait_for_selector("text=Password changed"); step("change password")
    Bp.screenshot(path="/tmp/e2e/s1_settings.png")
    Bp.click("button:has-text('Deactivate')"); Bp.locator("[role=dialog] input[autocomplete=current-password]").fill("NewPassw0rd"); Bp.click("[role=dialog] button:has-text('Deactivate')"); Bp.wait_for_url("**/login"); step("deactivate logs out")
    login(Bp, "bobby", "NewPassw0rd"); step("login reactivates the account")
    Bp.goto(B + "/settings?tab=account"); Bp.click("button:has-text('Delete')"); d = Bp.locator("[role=dialog]"); d.locator("input[autocomplete=current-password]").fill("NewPassw0rd"); d.get_by_label("Type DELETE to confirm").fill("DELETE"); d.locator("button:has-text('Delete forever')").click(); Bp.wait_for_url("**/login"); step("delete account")
    Bp.fill("input[autocomplete=username]", "bobby"); Bp.fill("input[autocomplete=current-password]", "NewPassw0rd"); Bp.click("button:has-text('Log in')"); Bp.wait_for_selector("text=Incorrect"); step("deleted account can't log in")

    br.close()
print("\nconsole/page errors:", errs or "none"); print(len(ok), "steps passed")
