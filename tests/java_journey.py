import json, time, urllib.request
from playwright.sync_api import sync_playwright

API = "http://127.0.0.1:8080/api/v1"
WEB = "http://127.0.0.1:3000/app.html"
password = "correct-horse-battery"
suffix = str(int(time.time()))

def call(path, token=None, method="GET", body=None):
    data = json.dumps(body).encode() if body is not None else None
    headers = {"Accept": "application/json"}
    if body is not None: headers["Content-Type"] = "application/json"
    if token: headers["Authorization"] = "Bearer " + token
    with urllib.request.urlopen(urllib.request.Request(API + path, data=data, headers=headers, method=method), timeout=20) as result:
        text = result.read()
        return json.loads(text) if text else None

def register(name):
    return call("/auth/register", method="POST", body={"loginName":name,"password":password})["token"]

author = "author_" + suffix
token = register(author)
call("/profiles/writer",token,"PUT",{"handle":author,"displayName":"Cloud author","bio":""})
book = call("/writer/books",token,"POST",{"title":"Java cloud story","description":"A connected story","language":"en"})["id"]
for title, body in [("First chapter","The first page is live."),("Second chapter","The second chapter is live.")]:
    chapter=call("/writer/books/"+book+"/chapters",token,"POST",{"title":title,"body":body})["id"]
    call("/writer/books/"+book+"/chapters/"+chapter+"/publish",token,"POST",{"expectedRevision":1})
call("/writer/books/"+book+"/publish",token,"POST")

reader = "reader_" + suffix
errors=[]
with sync_playwright() as p:
    browser=p.chromium.launch()
    page=browser.new_page(viewport={"width":1000,"height":900})
    page.set_default_timeout(20000)
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.goto(WEB+"?mode=signup")
    page.get_by_label("Username",exact=True).fill(reader)
    page.get_by_label("Password",exact=True).fill(password)
    page.get_by_role("button",name="Create account",exact=True).click()
    page.get_by_text("Preview story",exact=True).first.wait_for()
    page.get_by_text("Preview story",exact=True).first.click()
    page.get_by_text("Save to library",exact=True).last.click()
    page.get_by_text("In your library",exact=True).wait_for()
    page.get_by_text("Read now",exact=True).last.click()
    page.get_by_text("The first page is live.",exact=True).wait_for()
    page.get_by_text("Next chapter",exact=True).last.click()
    page.get_by_text("The second chapter is live.",exact=True).wait_for()
    page.get_by_text("Finish",exact=True).last.click()
    page.get_by_text("Read now",exact=True).last.wait_for()
    assert not errors, errors
    browser.close()

reader_token=call("/auth/login",method="POST",body={"loginName":reader,"password":password})["token"]
assert any(b["bookId"]==book for b in call("/reader/library",reader_token))
progress=call("/reader/progress/"+book,reader_token)
assert progress["chapterId"]==chapter and progress["position"]>0, progress
print("Live Java signup, library, chapter reading and progress verified.")
