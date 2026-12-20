import time, sys, os
from playwright.sync_api import sync_playwright

url = "http://127.0.0.1:" + sys.argv[1]
name = "mira" + str(int(time.time()))
errors = []
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))

    def page(w):
        t = b.new_page(viewport={"width": w, "height": 900}, reduced_motion="reduce")
        t.set_default_timeout(12000)
        t.on("pageerror", lambda e: (errors.append(str(e)), print("Browser error:", e, flush=True)))
        t.on("console", lambda msg: print("Browser console:", msg.text, flush=True) if msg.type == "error" else None)
        t.on("requestfailed", lambda req: print("Request failed:", req.url, req.failure, flush=True))
        t.on("response", lambda res: print("HTTP error:", res.status, res.url, flush=True) if res.status >= 400 else None)
        t.goto(url)
        return t

    def click(s):
        t.get_by_text(s, exact=True).last.click()

    def field(k, v):
        t.get_by_label(k, exact=True).last.fill(v)

    def auth(user, new=True):
        if new:
            click("Sign up")
        field("Username", user)
        field("Password", "1234567")
        if new:
            t.get_by_text("Weak · Minimum 8 characters").wait_for()
            assert t.get_by_role("button", name="Create account").is_disabled()
        field("Password", "Lemon*73")
        click("Create account" if new else "Sign in")

    try:
        # Validate the responsive landing before the legacy writer journey.
        t = page(390)
        t.get_by_role("heading", name="Somewhere, a story is waiting for you.").wait_for()
        assert t.locator(".taleo-landing").first.evaluate("(el) => el.scrollWidth <= el.clientWidth + 1")
        t.locator(".tl-cover").first.click()
        t.get_by_role("button", name="Read now", exact=True).wait_for()
        t.get_by_label("Close story details").click()
        click("Start reading free")
        click("Preview story")
        t.get_by_label("Close story details").click()
        assert not errors, errors
        print("Mobile landing and story preview passed", flush=True)
        t.close()

        t = page(1280)
        t.get_by_role("heading", name="Somewhere, a story is waiting for you.").wait_for()
        t.get_by_role("button", name="Sign up", exact=True).first.click()
        t.get_by_role("button", name="Create account", exact=True).wait_for()
        t.get_by_label("Close dialog", exact=True).click()
        t.get_by_role("button", name="Log in", exact=True).click()
        t.get_by_role("button", name="Sign in", exact=True).wait_for()
        t.get_by_label("Close dialog", exact=True).click()
        print("Desktop landing and account entry points passed", flush=True)
        click("Write")
        t.get_by_text("Your writing journey", exact=True).wait_for()
        print("Writer mode navigation passed", flush=True)
        auth(name)
        click("New story")
        field("Story title", "The Last Gate")
        field("Pen name", "Mira")
        field("Manuscript", "The gate creaked open.")
        editor = t.get_by_label("Manuscript", exact=True)
        editor.press("Control+a")
        t.get_by_label("Bold", exact=True).click()
        t.get_by_label("Chapter font", exact=True).select_option("Manrope")
        t.locator(".ql-editor strong").wait_for()
        click("+ Chapter")
        field("Manuscript", "Beyond it, the sea.")
        click("Save draft")
        t.get_by_text("Saved privately", exact=False).wait_for()
        print("private draft saved")
        click("Studio")
        click("The Last Gate")
        t.locator(".ql-editor strong").wait_for()
        assert t.get_by_label("Chapter font").input_value() == "Manrope"
        with t.expect_download() as download:
            click("Export Word")
        import zipfile
        with zipfile.ZipFile(download.value.path()) as document:
            body = document.read("word/document.xml")
            assert b"The gate creaked open." in body and b"<w:b" in body

        click("Publish")
        click("Publish publicly")
        t.get_by_text("Published · v", exact=False).wait_for()
        print("published")
        t = page(390)
        t.get_by_role("heading", name="Somewhere, a story is waiting for you.").wait_for()
        assert t.locator(".taleo-landing").first.evaluate("(el) => el.scrollWidth <= el.clientWidth + 1")
        click("Start reading free")
        click("Preview story")
        click("Read now")
        click("Next")
        t.get_by_text("Beyond it, the sea.").wait_for()
        click("Close")
        click("Preview story")
        click("Save to library")
        auth(name + "b")
        t.get_by_text("In your library").wait_for()
        t.get_by_label("Close story details").click()
        click("Library")
        t.get_by_role("button", name="The Last Gate by Mira", exact=True).last.click()
        click("Read now")
        click("Next")
        click("Close")
        t = page(900)
        click("Library")
        auth(name + "b", False)
        t.get_by_role("button", name="The Last Gate by Mira", exact=True).last.click()
        click("Resume reading")
        t.get_by_text("Beyond it, the sea.").wait_for()
        assert not errors, errors
        print("guest reading, save, cross-session resume passed")
    except Exception as e:
        print("Browser errors:", errors, flush=True)
        print("Page text:", t.locator("body").inner_text()[-900:], flush=True)
        t.screenshot(path="/tmp/failure.png")
        raise
