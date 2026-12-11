"""Records the narrated MarkSure demo video by driving the REAL running app (http://localhost:5000) in headless Chromium.

Prerequisite: the MarkSure server is running on a FRESH demo database (see README.md in this folder).
Run:  python -X utf8 make_demo.py
Writes MarkSure_Demo_Video.mp4, MarkSure_Demo_Video.narration.txt and screenshots/*.png next to this file.
"""
import sys, time, urllib.request
from pathlib import Path
sys.path.insert(0, r"E:\Reaserch_Paper_work\_tools")
from demo_video import Demo

HERE = Path(__file__).resolve().parent
BASE = "http://localhost:5000"
try:
    urllib.request.urlopen(BASE + "/api/health", timeout=5)
except Exception as e:
    sys.exit(f"MarkSure server not reachable at {BASE}: {e}")

d = Demo(out_mp4=str(HERE / "MarkSure_Demo_Video.mp4"), title="MarkSure",
         tagline="Every mark. Verified. A rule-driven, tamper-evident result lifecycle platform for universities",
         workdir=str(HERE / "_work" / "w"), rate=2)

def nav(label):
    d.move_click(f'aside a:has-text("{label}"), nav a:has-text("{label}")')

with d.run("about:blank") as p:      # title card is shown on a blank page, then the real app is opened
    d.title_card(4.5, "MarkSure. Every mark, verified. A result lifecycle platform for universities.")
    p.goto(BASE + "/login", wait_until="domcontentloaded"); p.wait_for_selector("input[autocomplete=username]")

    # 1. student login (demo account chip fills the seeded credentials)
    def login_student():
        d.move_click('button:has-text("Student")')
        d.pause(0.5)
        d.move_click('button[type=submit]')
        p.wait_for_selector("text=Dashboard"); d.pause(0.4)
    d.say("A student signs in with a seeded demo account.", login_student)

    # 2. published result
    def results():
        nav("My Results"); p.wait_for_selector("text=SGPA"); d.pause(1.2)
        p.mouse.wheel(0, 250); d.pause(1.0)
    d.say("Semester one was processed and published by the rule engine: grades, grace marks and S G P A follow configured ordinance rules.", results)

    # 3. post-result service: scan copy + simulated payment
    def scan_copy():
        p.evaluate("() => { const c=document.getElementById('__cap'); c.style.bottom='auto'; c.style.top='12px'; }")  # keep the Apply button visible
        nav("Post-Result Services"); p.wait_for_selector("text=Scan copy of answer book"); d.pause(0.8)
        d.move_click('label:has-text("CS101"), div:has(> input[type=checkbox]):has-text("CS101")')
        d.pause(0.5)
        d.move_click('button:has-text("Apply & pay")')
        p.wait_for_selector("text=Complete payment"); d.pause(1.4)
        d.move_click('button:has-text("Pay ₹300")')
        d.pause(2.5)
        p.evaluate("() => { const c=document.getElementById('__cap'); c.style.bottom=''; c.style.top=''; }")
    d.say("Students can then apply online for scan copies, re-totalling or revaluation. Here, a scan copy is paid for through a simulated gateway.", scan_copy)

    # 4. documents -> public verification
    def verify():
        nav("Documents"); p.wait_for_selector("text=Semester grade card"); d.pause(1.0)
        d.move_click('a:has-text("Verify page"), button:has-text("Verify page")')
        p.wait_for_selector("text=Authentic and current"); d.pause(1.5)
    d.say("Each grade card is digitally signed, with a Q R code. The public Verify page rechecks its hash and signature.", verify)

    # 5. CoE: sessions
    def coe():
        p.go_back(); p.wait_for_selector("text=Semester grade card"); d.pause(0.3)
        d.move_click('button:has-text("Sign out")')
        p.wait_for_selector("input[autocomplete=username]"); d.pause(0.3)
        d.move_click('button:has-text("CoE")'); d.pause(0.4)
        d.move_click('button[type=submit]')
        p.wait_for_selector("text=Exam Sessions & Results"); d.pause(0.4)
        nav("Exam Sessions & Results"); p.wait_for_selector("text=Nov–Dec 2025 · Semester I"); d.pause(0.5)
        d.move_click('text=Nov–Dec 2025 · Semester I')
        p.wait_for_selector("text=Approved by CoE"); d.pause(1.0)
    d.say("The Controller of Examinations manages each session from scrutiny to publication.", coe)

    # 6. audit ledger chain verification
    def audit():
        nav("Audit Ledger"); p.wait_for_selector("text=Verify entire chain"); d.pause(0.6)
        d.move_click('button:has-text("Verify entire chain")')
        p.wait_for_selector("text=Chain intact"); d.pause(1.2)
    d.say("Every change goes into a hash-chained audit ledger, and verifying the chain proves nothing was altered.", audit)

    d.title_card(4.5, "MarkSure. Every mark, verified.", sub="Rule-driven results  |  Tamper-evident hash-chained ledger  |  Verifiable marksheets")

print("video done; taking poster screenshots ...")

# ---- poster screenshots (separate, un-recorded browser session, no overlay) ----
from playwright.sync_api import sync_playwright
shots = HERE / "screenshots"; shots.mkdir(exist_ok=True)
def login(pg, u, pw):
    pg.goto(BASE + "/login"); pg.fill("input[autocomplete=username]", u); pg.fill("input[type=password]", pw)
    pg.click("button[type=submit]"); pg.wait_for_timeout(1500)
with sync_playwright() as pw:
    br = pw.chromium.launch()
    s = br.new_context(viewport={"width": 1280, "height": 720}).new_page()
    login(s, "2025CSE003", "Student@123")
    s.goto(BASE + "/student/results"); s.wait_for_selector("text=SGPA"); s.wait_for_timeout(800)
    s.screenshot(path=str(shots / "screenshot_1_student_results.png"))
    s.goto(BASE + "/student/documents"); s.wait_for_timeout(800)
    s.click('text=Verify page'); s.wait_for_selector("text=Authentic and current"); s.wait_for_timeout(800)
    s.screenshot(path=str(shots / "screenshot_2_public_verify.png"))
    c = br.new_context(viewport={"width": 1280, "height": 720}).new_page()
    login(c, "coe", "Coe@1234")
    c.goto(BASE + "/staff/audit"); c.click("text=Verify entire chain"); c.wait_for_selector("text=Chain intact"); c.wait_for_timeout(600)
    c.screenshot(path=str(shots / "screenshot_3_audit_ledger_chain.png"))
    c.goto(BASE + "/staff/risk"); c.wait_for_selector("text=Students needing attention"); c.wait_for_timeout(1000)
    c.screenshot(path=str(shots / "screenshot_4_early_warning.png"))
    br.close()
print("screenshots done")
