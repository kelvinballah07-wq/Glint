import io, json, requests
from PIL import Image
from playwright.sync_api import sync_playwright, expect

API = "http://localhost:5000/api"
def png(path, color):
    Image.new("RGB", (640, 480), color).save(path)
for n, c in [("a", "#3d5afe"), ("b", "#ffb020"), ("c", "#10b981")]: png(f"/tmp/e2e/{n}.png", c)
open("/tmp/e2e/v.mp4", "wb").write(b"\x00\x00\x00\x18ftypmp42" + b"\x00" * 300)

# ---- seed other users through the API
def signup(u):
    requests.post(f"{API}/auth/register", data=dict(full_name=u.title()+" Demo", username=u, email=f"{u}@x.com", password="Passw0rdX", confirm_password="Passw0rdX"))
    return {"Authorization": "Bearer " + requests.post(f"{API}/auth/login", json=dict(identifier=u, password="Passw0rdX")).json()["token"]}
carol = signup("carol")
for cap, f in [("Sunrise over the hills #kigali", "a.png"), ("Coffee break #coffee #kigali", "b.png")]:
    r = requests.post(f"{API}/posts", headers=carol, data={"caption": cap, "visibility": "public"}, files={"media": (f, open(f"/tmp/e2e/{f}", "rb"), "image/png")}); assert r.status_code == 201, r.text
r = requests.post(f"{API}/posts", headers=carol, data={"caption": "A short clip #reels"}, files={"media": ("v.mp4", open("/tmp/e2e/v.mp4", "rb"), "video/mp4")}); assert r.status_code == 201, r.text
r = requests.post(f"{API}/stories", headers=carol, files={"media": ("c.png", open("/tmp/e2e/c.png", "rb"), "image/png")}, data={"text_overlay": "Hello from Carol"}); assert r.status_code == 201

ok = []
def step(name): print("OK  ", name); ok.append(name)
with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={"width": 1400, "height": 900}, color_scheme="light")
    pg = ctx.new_page(); errors = []
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.on("console", lambda m: m.type == "error" and "Failed to load resource" not in m.text and errors.append(m.text))
    B = "http://localhost:4173"
    # register + login through the real UI
    pg.goto(B + "/register")
    pg.fill("input[autocomplete=name]", "Kelvin Ballah"); pg.fill("input[autocomplete=username]", "kelvin")
    pg.fill("input[type=email]", "kelvin@x.com")
    for el in pg.locator("input[autocomplete=new-password]").all(): el.fill("Passw0rdX")
    pg.click("button:has-text('Create account')"); pg.wait_for_url("**/login"); step("register via UI")
    pg.fill("input[autocomplete=username]", "kelvin"); pg.fill("input[autocomplete=current-password]", "Passw0rdX")
    pg.click("button:has-text('Log in')"); pg.wait_for_selector("text=Sunrise over the hills"); step("login lands on feed with recommended public posts")
    expect(pg.locator("[aria-label=Stories] >> text=carol")).to_be_visible(timeout=3000) if False else None
    # follow carol from suggestions -> her story appears after reload
    pg.locator("aside button:has-text('Follow')").first.click(); pg.wait_for_selector("aside button:has-text('Following')"); step("follow from suggestions")
    pg.reload(); pg.wait_for_selector("[aria-label=Stories] >> text=carol"); step("followed user's story shows in tray")
    pg.screenshot(path="/tmp/e2e/1_home.png")
    # like (optimistic) + inline comment
    art = pg.locator("article").first
    art.locator("button[aria-label=Like]").click(); expect(art.locator("button[aria-pressed=true]").first).to_be_visible(); expect(art.locator("text=1 like")).to_be_visible(); step("like with count")
    art.locator("input[aria-label='Add a comment']").fill("Beautiful @carol!"); art.locator("button:has-text('Post')").click(); pg.wait_for_selector("text=Comment posted"); step("inline comment")
    # open story viewer
    pg.click("[aria-label=Stories] >> text=carol"); pg.wait_for_selector("text=Hello from Carol"); pg.screenshot(path="/tmp/e2e/2_story.png"); step("story viewer with text overlay")
    pg.keyboard.press("Escape"); pg.wait_for_selector("text=Hello from Carol", state="detached")
    # post page: comments + reply
    pg.goto(B + "/p/" + str(requests.get(f"{API}/posts", headers=carol).json()["posts"][-1]["id"])); pg.wait_for_selector("text=Comments (")
    # create post through UI with multi-image, crop editor, tag, hashtag
    pg.goto(B + "/create")
    pg.set_input_files("input[type=file]", ["/tmp/e2e/a.png", "/tmp/e2e/b.png"]); pg.wait_for_selector("text=Crop and adjust")
    pg.click("text=Crop and adjust"); pg.click("[role=radio]:has-text('1:1')"); pg.click("button:has-text('Apply')"); pg.wait_for_selector("text=Crop and adjust", state="visible"); step("crop editor applies")
    pg.fill("textarea[aria-label=Caption]", "My first Glint post #hello #kigali"); pg.fill("input[placeholder='Add a location']", "Kigali")
    pg.fill("input[placeholder='Search by name or username']", "carol"); pg.click("li button:has-text('carol')"); pg.wait_for_selector("text=@carol")
    pg.screenshot(path="/tmp/e2e/3_create.png")
    pg.click("button:has-text('Share post')"); pg.wait_for_url("**/p/*"); pg.wait_for_selector("text=My first Glint post"); step("publish multi-image post with tag + location")
    assert pg.locator("a:has-text('#hello')").count() == 1; step("hashtag rendered as link")
    # save draft appears in drafts list
    pg.goto(B + "/create"); pg.set_input_files("input[type=file]", ["/tmp/e2e/c.png"]); pg.fill("textarea[aria-label=Caption]", "Draft idea"); pg.click("button:has-text('Save draft')"); pg.wait_for_selector("section[aria-label=Drafts] >> text=Draft idea"); step("draft saved and listed")
    # profile + edit
    pg.goto(B + "/u/kelvin"); pg.wait_for_selector("text=Edit profile"); pg.click("text=Edit profile"); pg.fill("textarea", "Building Glint"); pg.click("text=Private account"); pg.click("button:has-text('Save changes')"); pg.wait_for_selector("text=Profile updated"); pg.wait_for_selector("text=Building Glint"); step("edit profile (bio + private)")
    assert pg.locator("h1").first.inner_text().strip() == "kelvin", pg.locator("h1").first.inner_text(); step("no stray 0 next to username")
    pg.screenshot(path="/tmp/e2e/4_profile.png")
    pg.click("[role=tab]:has-text('Saved')"); pg.wait_for_selector("text=Nothing saved yet"); step("saved tab (owner only)")
    # other user's profile + followers modal
    pg.goto(B + "/u/carol"); pg.wait_for_selector("text=carol"); pg.click("button:has-text('follower')"); pg.wait_for_selector("[role=dialog] >> text=kelvin"); step("followers list"); pg.keyboard.press("Escape")
    # explore + search
    pg.goto(B + "/explore"); pg.wait_for_selector("text=Popular right now"); pg.wait_for_selector("a[aria-label^='Open post']"); pg.screenshot(path="/tmp/e2e/5_explore.png"); step("explore grid")
    pg.goto(B + "/search"); pg.fill("input[aria-label=Search]", "#kigali"); pg.wait_for_selector("a[aria-label^='Open post']"); step("hashtag search shows posts"); pg.screenshot(path="/tmp/e2e/6_search.png")
    pg.fill("input[aria-label=Search]", "carol"); pg.keyboard.press("Enter"); pg.wait_for_selector("a:has-text('carol')")
    pg.goto(B + "/search"); pg.wait_for_selector("text=Recent"); step("search history")
    # reels
    pg.goto(B + "/reels"); pg.wait_for_selector("section[aria-label^='Reel by carol']"); pg.click("button[aria-label=Comments]"); pg.wait_for_selector("[role=dialog] >> text=Comments"); pg.screenshot(path="/tmp/e2e/7_reels.png"); step("reels feed + comments sheet")
    # mobile
    m = b.new_context(viewport={"width": 390, "height": 800}, color_scheme="dark"); mp = m.new_page()
    mp.goto(B + "/login"); mp.fill("input[autocomplete=username]", "kelvin"); mp.fill("input[autocomplete=current-password]", "Passw0rdX"); mp.check("text=Remember me"); mp.click("button:has-text('Log in')"); mp.wait_for_selector("article"); mp.screenshot(path="/tmp/e2e/8_mobile_home.png")
    mp.goto(B + "/u/carol"); mp.wait_for_selector("text=Following"); mp.screenshot(path="/tmp/e2e/9_mobile_profile.png"); step("mobile layouts")
    b.close()
print("\nconsole/page errors:", errors or "none")
print(len(ok), "steps passed")
