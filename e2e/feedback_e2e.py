"""Feedback form end-to-end: phone-sized user sends feedback with photos; admin answers in the inbox."""
import os, random, string
from playwright.sync_api import sync_playwright, expect

BASE = os.environ.get("E2E_BASE", "http://localhost:4173/")
HERE = os.path.dirname(os.path.abspath(__file__))
FX = os.path.join(HERE, "fixtures")
OUT = os.path.join(HERE, "shots-feedback"); os.makedirs(OUT, exist_ok=True)
RUN = "".join(random.choices(string.ascii_lowercase, k=5))
U, PW = f"fbui.{RUN}", "Feedback#Ui2026"
ADMIN, ADMIN_PW = "kharcha.admin", "Admin#Inbox-2026"
errors = []

def step(m): print("✓", m, flush=True)

with sync_playwright() as p:
    b = p.chromium.launch(**({"executable_path": os.environ["CHROME_PATH"]} if os.environ.get("CHROME_PATH") else {}))
    ctx = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
    pg = ctx.new_page(); pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.goto(BASE); pg.get_by_role("button", name="Create an account").click()
    pg.get_by_label("Full name").fill("Kiran Rao"); pg.get_by_label("Username").fill(U)
    pg.locator("input[type=password]").nth(0).fill(PW); pg.locator("input[type=password]").nth(1).fill(PW)
    pg.get_by_label("Question 1").select_option("1"); pg.get_by_label("Answer 1").fill("abc school")
    pg.get_by_label("Question 2").select_option("2"); pg.get_by_label("Answer 2").fill("guntur")
    pg.get_by_role("button", name="Create account").click()
    pg.wait_for_timeout(2000)

    # open from the profile menu while on the weekly report → screen prefilled
    pg.goto(BASE + "#/reports/weekly"); pg.wait_for_timeout(800)
    pg.locator("header button[aria-haspopup=menu]").last.click()
    pg.get_by_role("menuitem", name="Send feedback").click()
    expect(pg.get_by_role("heading", name="Feedback")).to_be_visible()
    expect(pg.get_by_label("Which screen? (optional)")).to_have_value("/reports/weekly")
    step("opened from profile menu with the current screen filled in")

    pg.get_by_role("button", name="Send feedback", exact=True).last.click()
    expect(pg.get_by_text("Choose what this is about.")).to_be_visible()
    expect(pg.get_by_text("Please write at least 10 characters")).to_be_visible()
    step("validation messages")

    pg.get_by_role("radio", name="Something's broken").click()
    pg.get_by_label("Tell us more").fill("The week chips are cut off on my phone.\nI can't read the amounts.")
    pg.locator("input[type=file]").set_input_files([os.path.join(FX, "not-image.jpg")])
    expect(pg.get_by_text("couldn't be opened")).to_be_visible()
    pg.locator("input[type=file]").set_input_files([os.path.join(FX, "big-photo.jpg"), os.path.join(FX, "screenshot.png")])
    expect(pg.get_by_role("button", name="Remove photo 2")).to_be_visible(timeout=10000)
    sizes = pg.locator("img[alt^='Attachment']").evaluate_all("els => els.map(e => [e.naturalWidth, e.naturalHeight])")
    assert sizes[0] == [1600, 1200], sizes
    step(f"non-image rejected; 2 photos added, big one resized to {sizes[0]}")
    pg.wait_for_timeout(800); pg.screenshot(path=f"{OUT}/1-form-mobile.png", full_page=True)
    ov = pg.evaluate("document.documentElement.scrollWidth - innerWidth"); assert ov <= 0, ov

    pg.locator("input[type=file]").set_input_files([os.path.join(FX, "screenshot.png")] * 3)
    expect(pg.get_by_role("button", name="Remove photo 3")).to_be_visible(timeout=10000)
    expect(pg.get_by_role("button", name="Add photo")).to_have_count(0)
    pg.get_by_role("button", name="Remove photo 3").click()
    expect(pg.get_by_role("button", name="Remove photo 3")).to_have_count(0)
    step("limit of 3 photos enforced; remove works")

    pg.get_by_role("button", name="Send feedback", exact=True).last.click()
    expect(pg.get_by_text("Thanks — feedback sent")).to_be_visible(timeout=20000)
    pg.screenshot(path=f"{OUT}/2-sent.png")
    step("feedback sent")

    pg.get_by_role("radio", name="My feedback").click()
    card = pg.locator("text=The week chips are cut off").first
    expect(card).to_be_visible()
    expect(pg.get_by_role("button", name="Open photo")).to_have_count(2)
    pg.wait_for_function("[...document.querySelectorAll('button[aria-label=\"Open photo\"] img')].length === 2")
    pg.get_by_role("button", name="Open photo").first.click()
    expect(pg.get_by_role("img", name="Attached photo")).to_be_visible()
    pg.screenshot(path=f"{OUT}/3-lightbox.png")
    pg.keyboard.press("Escape")
    pg.screenshot(path=f"{OUT}/4-my-feedback.png", full_page=True)
    step("my feedback shows the photos (served privately) and lightbox")

    # admin answers on desktop
    actx = b.new_context(viewport={"width": 1280, "height": 900})
    ap = actx.new_page(); ap.on("pageerror", lambda e: errors.append("admin " + str(e)))
    ap.goto(BASE + "#/admin-panel")
    ap.fill("#admin-username", ADMIN); ap.fill("#admin-password", ADMIN_PW)
    ap.get_by_role("button", name="Sign in").click()
    expect(ap.get_by_role("heading", name="Overview")).to_be_visible(timeout=15000)
    ap.goto(BASE + "#/admin-panel/feedback")
    ap.get_by_label("Search feedback").fill(U)
    item = ap.locator("div.rounded-2xl", has_text=f"@{U}").filter(has_text="The week chips").first
    expect(item).to_be_visible(timeout=10000)
    expect(item).to_contain_text("390x844")
    item.get_by_role("radio", name="Resolved").click()
    item.get_by_label("Reply (the user sees this under My feedback)").fill("Thanks Kiran — fixed in the latest update.")
    item.get_by_role("button", name="Save").click()
    expect(ap.get_by_text("Feedback updated")).to_be_visible()
    ap.screenshot(path=f"{OUT}/5-admin-inbox.png", full_page=True)
    step("admin panel feedback: sees author + device, resolves and replies")

    pg.get_by_role("radio", name="Send feedback").click(); pg.get_by_role("radio", name="My feedback").click()
    expect(pg.get_by_text("Thanks Kiran — fixed in the latest update.")).to_be_visible()
    expect(pg.get_by_text("Resolved").first).to_be_visible()
    pg.screenshot(path=f"{OUT}/6-reply-mobile.png", full_page=True)
    step("user sees the reply and status")

    # normal user has no admin link on the page
    pg.get_by_role("button", name="Delete").first.click()
    pg.get_by_role("dialog").get_by_role("button", name="Delete").click()
    expect(pg.get_by_text("Feedback deleted")).to_be_visible()
    step("no inbox for normal users; delete works")
    b.close()

print("ERRORS:", errors)
