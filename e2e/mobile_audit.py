"""Run: npm run build && npm run preview (API on :8080), then  python3 e2e/mobile_audit.py
Mobile layout audit: every route + open menus/dialogs at several phone widths.
Reports horizontal page overflow, elements poking outside the viewport (ignoring
intentional horizontal scrollers), clipped text, and small tap targets."""
import json, os, random, string, sys
from playwright.sync_api import sync_playwright

BASE = os.environ.get("E2E_BASE", "http://localhost:4173/")
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "mobile")
os.makedirs(OUT, exist_ok=True)
WIDTHS = [int(w) for w in os.environ.get("WIDTHS", "320,360,390,430").split(",")]
ROUTES = ["", "transactions", "add", "analytics", "summary", "reports/weekly", "reports/monthly", "reports/yearly",
          "categories", "people", "debts", "recurring", "settings", "feedback"]
ONLY = os.environ.get("ONLY")
if ONLY: ROUTES = ONLY.split(",")
RUN = "".join(random.choices(string.ascii_lowercase, k=5))
USER, PW = f"mob.{RUN}", "Mobile#Pass123"

CHECK = r"""
() => {
  const vw = window.innerWidth, out = [];
  const isScroller = (p) => { const s = getComputedStyle(p); return /(auto|scroll)/.test(s.overflowX) && p.scrollWidth > p.clientWidth + 1 };
  const clippers = (el) => { const list = []; for (let p = el; p && p !== document.body; p = p.parentElement) { const s = getComputedStyle(p); if (isScroller(p)) return null; if (/(hidden|clip)/.test(s.overflowX) || /(hidden|clip)/.test(s.overflowY)) list.push(p); if (s.position === 'fixed') break } return list };
  const visible = (el) => { for (let p = el; p; p = p.parentElement) { const s = getComputedStyle(p); if (s.display === 'none' || s.visibility === 'hidden' || s.opacity === '0' || p.getAttribute?.('aria-hidden') === 'true') return false } return true };
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const text = n.textContent.trim(); if (!text) continue;
    const el = n.parentElement; if (!el || el.closest('svg,script,style,[data-sonner-toaster],option')) continue;
    range.selectNodeContents(n); const r = range.getBoundingClientRect();
    if (r.width < 2 || r.height < 2 || !visible(el)) continue;
    const cs = clippers(el); if (cs === null) continue;
    if (getComputedStyle(el).textOverflow === 'ellipsis' || el.closest('.truncate,.line-clamp-1,.line-clamp-2')) continue;
    const srOnly = cs.some((c) => c.getBoundingClientRect().width <= 2);
    if (srOnly) continue;
    for (const c of cs) { const cr = c.getBoundingClientRect(); if (r.right > cr.right + 1.5 || r.left < cr.left - 1.5) { out.push({ kind: 'clipped-text', text: text.slice(0, 40), by: c.tagName.toLowerCase() + '.' + String(c.className).split(' ').slice(0, 2).join('.') }); break } }
    if (r.right > vw + 1 || r.left < -1) out.push({ kind: 'offscreen-text', text: text.slice(0, 40), left: Math.round(r.left), right: Math.round(r.right) });
  }
  for (const el of document.querySelectorAll('button,a,[role=button],input,select,textarea')) {
    const r = el.getBoundingClientRect(); if (!r.width || !visible(el)) continue;
    if (clippers(el) === null) continue;
    if (r.right > vw + 1 || r.left < -1) out.push({ kind: 'offscreen-control', text: (el.getAttribute('aria-label') || el.innerText || el.tagName).trim().slice(0, 40), left: Math.round(r.left), right: Math.round(r.right) });
    if ((r.height < 32 || r.width < 32) && !el.closest('[role=menu]') && !['INPUT','SELECT','TEXTAREA'].includes(el.tagName)) out.push({ kind: 'small-tap', text: (el.getAttribute('aria-label') || el.innerText || el.tagName).trim().slice(0, 40), w: Math.round(r.width), h: Math.round(r.height) });
  }
  return { overflow: document.documentElement.scrollWidth - vw, issues: out };
}
"""

def audit(page, name, w, results, shot=True):
    page.wait_for_timeout(700)
    res = page.evaluate(CHECK)
    key = f"{w}:{name}"
    seen = set(); issues = []
    for i in res["issues"]:
        k = json.dumps(i, sort_keys=True)
        if k not in seen: seen.add(k); issues.append(i)
    results[key] = {"overflow": res["overflow"], "issues": issues}
    if shot: page.screenshot(path=f"{OUT}/{w}-{name.replace('/', '_') or 'dashboard'}.png", full_page=True)

with sync_playwright() as p:
    b = p.chromium.launch(**({"executable_path": os.environ["CHROME_PATH"]} if os.environ.get("CHROME_PATH") else {}))
    # set up one account with sample data
    ctx = b.new_context(viewport={"width": 1280, "height": 900})
    pg = ctx.new_page()
    pg.goto(BASE); pg.get_by_role("button", name="Create an account").click()
    pg.get_by_label("Full name").fill("Divya Menon"); pg.get_by_label("Username").fill(USER)
    pg.locator("input[type=password]").nth(0).fill(PW); pg.locator("input[type=password]").nth(1).fill(PW)
    pg.get_by_label("Question 1").select_option("1"); pg.get_by_label("Answer 1").fill("abc school")
    pg.get_by_label("Question 2").select_option("2"); pg.get_by_label("Answer 2").fill("hyderabad")
    pg.get_by_role("button", name="Create account").click()
    pg.wait_for_timeout(2500)
    pg.goto(BASE + "#/settings"); pg.get_by_role("button", name="Load sample data").click()
    pg.wait_for_timeout(5000)
    state = ctx.storage_state(); json.dump(state, open(f'{OUT}/state.json','w')); ctx.close()

    results = {}
    for w in WIDTHS:
        c = b.new_context(viewport={"width": w, "height": 800}, device_scale_factor=2, is_mobile=True, has_touch=True, storage_state=state)
        pg = c.new_page()
        errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)))
        for r in ROUTES:
            pg.goto(BASE + "#/" + r); pg.wait_for_timeout(900)
            audit(pg, r or "dashboard", w, results, shot=(w in (320, 360, 390)))
            # open any download/export menus on the page and audit them
            btns = pg.locator("main button[aria-haspopup=menu]")
            for i in range(btns.count()):
                bt = btns.nth(i)
                if not bt.is_visible() or bt.is_disabled(): continue
                bt.scroll_into_view_if_needed(); bt.click()
                audit(pg, f"{r or 'dashboard'}#menu{i}", w, results, shot=(w == 360))
                pg.keyboard.press("Escape"); pg.mouse.click(5, 5)
        # dialogs: quick add + profile menu + sidebar
        pg.goto(BASE + "#/"); pg.wait_for_timeout(800)
        fab = pg.get_by_role("button", name="Quick add expense")
        if fab.count(): fab.first.click(); audit(pg, "quick-add", w, results); pg.keyboard.press("Escape")
        pg.locator("header button[aria-haspopup=menu]").last.click(); audit(pg, "profile-menu", w, results, shot=(w == 360)); pg.keyboard.press("Escape"); pg.mouse.click(5, 400)
        menu = pg.get_by_role("button", name="Open menu")
        if menu.count(): menu.first.click(); audit(pg, "sidebar", w, results, shot=(w == 360)); pg.keyboard.press("Escape")
        pg.goto(BASE + "#/transactions"); pg.wait_for_timeout(800)
        pg.locator("main").get_by_text("#0001").first.click() if pg.locator("main").get_by_text("#0001").count() else None
        audit(pg, "txn-detail", w, results, shot=(w == 360)); pg.keyboard.press("Escape")
        if errs: results[f"{w}:pageerrors"] = errs
        c.close()
    b.close()

json.dump(results, open(f"{OUT}/report.json", "w"), indent=1)
bad = 0
for k, v in results.items():
    if isinstance(v, list): print(k, v); bad += 1; continue
    iss = [i for i in v["issues"] if i["kind"] != "small-tap"]
    taps = [i for i in v["issues"] if i["kind"] == "small-tap"]
    if v["overflow"] > 0 or iss:
        bad += 1
        print(f"{k}: overflow={v['overflow']}")
        for i in iss[:8]: print("   ", i)
    if taps and k.startswith("390"):
        print(f"{k}: small taps:", sorted({(t['text'], t['w'], t['h']) for t in taps})[:8])
print("pages with layout issues:", bad)
