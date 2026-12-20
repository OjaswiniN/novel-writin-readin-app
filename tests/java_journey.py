import json, time, urllib.request, urllib.error, io, zipfile
from playwright.sync_api import sync_playwright, expect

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

def expect_http(status,path,token=None,method="GET",body=None):
    try:
        call(path,token,method,body)
    except urllib.error.HTTPError as error:
        assert error.code==status, (path,error.code,status)
        return
    raise AssertionError("Expected HTTP "+str(status)+" for "+path)

def register(name):
    return call("/auth/register", method="POST", body={"loginName":name,"password":password})["token"]

author = "author_" + suffix
token = register(author)
call("/profiles/writer",token,"PUT",{"handle":author,"displayName":"Cloud author","bio":""})
book = call("/writer/books",token,"POST",{"title":"Java cloud story","description":"A connected story","language":"en"})["id"]
call("/writer/books/"+book+"/tags",token,"PUT",{"tags":["mystery","found-family"]})
for title, body in [("First chapter","The first page is live."),("Second chapter","The second chapter is live.")]:
    chapter=call("/writer/books/"+book+"/chapters",token,"POST",{"title":title,"body":body})["id"]
    call("/writer/books/"+book+"/chapters/"+chapter+"/publish",token,"POST",{"expectedRevision":1})
    if title=="First chapter": first_chapter=chapter
call("/writer/books/"+book+"/chapters/"+first_chapter+"/translations/hi",token,"PUT",{"sourceRevision":1,"title":"पहला अध्याय","body":"पहला पन्ना पढ़ने के लिए उपलब्ध है।"})
call("/writer/books/"+book+"/publish",token,"POST")
call("/writer/books/"+book+"/chapters/"+first_chapter+"/reader-guide",token,"PUT",{"expectedRevision":1,"recap":"The opening page introduced Mira.","characters":[{"name":"Mira","details":"Introduced on the first page."}]})
call("/writer/books/"+book+"/chapters/"+chapter+"/reader-guide",token,"PUT",{"expectedRevision":1,"recap":"Later chapter recap.","characters":[{"name":"Later character","details":"Only after chapter two."}]})
root="/social/reader/books/"+book+"/chapters/"+first_chapter
seed=call("/social/writer/books/"+book+"/chapters/"+first_chapter+"/comments",token,"POST",{"chapterRevision":1,"body":"Welcome to the story!","anonymous":False})["id"]

def submit_report(page, button, details):
    page.get_by_role("button",name=button,exact=True).click()
    page.get_by_role("radio",name="Spam or scam",exact=True).click()
    page.get_by_label("Additional details",exact=True).fill(details)
    page.get_by_role("button",name="Submit report",exact=True).click()
    page.get_by_text("Report submitted",exact=True).wait_for()
    page.get_by_role("button",name="Done",exact=True).click()

reader = "reader_" + suffix
errors=[]
with sync_playwright() as p:
    browser=p.chromium.launch()
    context=browser.new_context(viewport={"width":1000,"height":900})
    # Deterministic local speech engine: verify controls without relying on installed CI audio voices.
    context.add_init_script("""
      (() => {
        const events = new EventTarget(), state = {speaks:0, pauses:0, resumes:0, cancels:0, voice:''};
        const voices = [{name:'Test English',voiceURI:'test-en',lang:'en-US',localService:true},
                        {name:'Test Hindi',voiceURI:'test-hi',lang:'hi-IN',localService:true},
                        {name:'Remote voice',voiceURI:'remote',lang:'en-US',localService:false}];
        const engine = {paused:false,getVoices:()=>voices,
          addEventListener:events.addEventListener.bind(events),removeEventListener:events.removeEventListener.bind(events),
          speak(u){state.speaks++;state.voice=u.voice.voiceURI;state.text=u.text;},
          pause(){this.paused=true;state.pauses++;},resume(){this.paused=false;state.resumes++;},
          cancel(){state.cancels++;this.paused=false;}
        };
        Object.defineProperty(window,'speechSynthesis',{value:engine,configurable:true});
        Object.defineProperty(window,'SpeechSynthesisUtterance',{value:class {constructor(text){this.text=text}},configurable:true});
        window.__taleoSpeechTest=state;
      })()
    """)
    page=context.new_page()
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
    page.get_by_role("button",name="More reading options",exact=True).click()
    page.get_by_role("button",name="Listen",exact=True).click()
    page.get_by_role("button",name="Play narration",exact=True).click()
    page.get_by_text("Narrating · Part 1 / 1",exact=True).wait_for()
    assert page.evaluate("window.__taleoSpeechTest.voice")=="test-en"
    expect(page.get_by_role("button",name="Remote voice · en-US",exact=True)).to_have_count(0)
    page.get_by_role("button",name="Pause narration",exact=True).click()
    page.get_by_role("button",name="Resume narration",exact=True).click()
    page.get_by_role("button",name="5 min",exact=True).click()
    page.get_by_role("button",name="Cancel timer",exact=True).click()
    page.get_by_role("button",name="Stop narration",exact=True).click()
    page.get_by_role("button",name="Menu",exact=True).click()
    page.get_by_role("button",name="Book search",exact=True).click()
    page.get_by_label("Search book text",exact=True).fill("second chapter")
    page.get_by_role("button",name="Search across book",exact=True).click()
    page.get_by_text("No matches in the selected scope.",exact=True).wait_for()
    page.get_by_role("button",name="Include unread chapters: Off",exact=True).click()
    page.get_by_role("button",name="Search across book",exact=True).click()
    page.get_by_role("button",name="Open match · Second chapter",exact=True).wait_for()
    page.get_by_role("button",name="Menu",exact=True).click()
    page.get_by_role("button",name="Translate",exact=True).click()
    page.get_by_role("button",name="Hindi · Author",exact=True).click()
    page.get_by_text("पहला पन्ना पढ़ने के लिए उपलब्ध है।",exact=True).wait_for()
    page.get_by_role("button",name="Listen to translation",exact=True).click()
    page.get_by_role("button",name="Play narration",exact=True).click()
    assert page.evaluate("window.__taleoSpeechTest.voice")=="test-hi"
    page.get_by_role("button",name="Stop narration",exact=True).click()
    page.get_by_role("button",name="Back to original",exact=True).click()
    page.get_by_text("The first page is live.",exact=True).wait_for()
    bookmark=page.get_by_role("checkbox",name="Bookmark page",exact=True)
    bookmark.click()
    expect(bookmark).to_be_checked()
    page.get_by_role("button",name="Chapter comments",exact=True).last.click()
    page.get_by_label("Reader display name",exact=True).fill("Live reader")
    page.get_by_label("Reader username",exact=True).fill(reader)
    page.get_by_role("button",name="Save reader profile",exact=True).click()
    page.get_by_text("Welcome to the story!",exact=True).wait_for()
    page.get_by_role("button",name="Like · 0",exact=True).click()
    page.get_by_role("button",name="Unlike · 1",exact=True).wait_for()
    page.get_by_role("button",name="Awards · 0",exact=True).click()
    page.get_by_role("button",name="❤️ heart · 0",exact=True).click()
    page.get_by_role("button",name="❤️ heart · 1",exact=True).wait_for()
    page.get_by_role("button",name="Anonymous vote: off",exact=True).click()
    page.get_by_role("button",name="Vote for chapter · 0",exact=True).click()
    page.get_by_role("button",name="Remove vote · 1",exact=True).wait_for()
    page.get_by_label("Write a comment",exact=True).fill("An anonymous reading comment.")
    page.get_by_role("button",name="Anonymous comment: off",exact=True).click()
    page.get_by_role("button",name="Post comment",exact=True).click()
    page.get_by_text("An anonymous reading comment.",exact=True).wait_for()
    submit_report(page,"Report comment","Test comment report")
    page.get_by_role("button",name="Close comments",exact=True).click()
    page.get_by_text("Next chapter",exact=True).last.click()
    page.get_by_text("The second chapter is live.",exact=True).wait_for()
    page.get_by_role("button",name="More reading options",exact=True).click()
    page.get_by_role("button",name="Recap",exact=True).click()
    page.get_by_text("The opening page introduced Mira.",exact=True).wait_for()
    expect(page.get_by_text("Later chapter recap.",exact=True)).to_have_count(0)
    page.get_by_role("button",name="Menu",exact=True).click()
    page.get_by_role("button",name="Characters",exact=True).click()
    page.get_by_text("Introduced on the first page.",exact=True).wait_for()
    expect(page.get_by_text("Later character",exact=True)).to_have_count(0)
    page.get_by_role("button",name="More reading options",exact=True).click()
    page.get_by_text("Finish",exact=True).last.click()
    page.get_by_text("Read now",exact=True).last.wait_for()
    submit_report(page,"Report story","Test story report")
    page.get_by_role("button",name="Close story details",exact=True).click()
    page.get_by_text("Library",exact=True).click()
    page.get_by_role("button",name="Bookmarks",exact=True).click()
    page.get_by_text("Private bookmarks",exact=True).wait_for()
    page.get_by_role("button",name="Open saved passage",exact=True).wait_for()
    page.get_by_role("button",name="History",exact=True).click()
    page.get_by_text("Private reading history",exact=True).wait_for()
    page.get_by_role("button",name="Continue reading",exact=True).wait_for()
    page.get_by_role("button",name="Lists",exact=True).click()
    page.get_by_label("List name",exact=True).fill("Weekend stories")
    page.get_by_role("button",name="Create reading list",exact=True).click()
    page.get_by_role("button",name="Add to list · Java cloud story",exact=True).click()
    page.get_by_role("button",name="Open story · Java cloud story",exact=True).wait_for()
    page.get_by_role("button",name="Rename list",exact=True).click()
    page.get_by_label("New list name",exact=True).fill("Weekend reads")
    page.get_by_role("button",name="Save list name",exact=True).click()
    page.get_by_text("List renamed.",exact=True).wait_for()
    page.get_by_role("button",name="Personal books",exact=True).click()
    upload=page.get_by_label("Import personal book file",exact=True)
    upload.set_input_files({"name":"My notes.txt","mimeType":"text/plain","buffer":("A private local note. "*250).encode()})
    page.get_by_role("button",name="Read personal book · My notes",exact=True).click()
    page.get_by_role("button",name="Next page",exact=True).click()
    page.get_by_text("Page 2 / 4",exact=True).wait_for()
    page.get_by_role("button",name="Close personal book",exact=True).click()
    epub=io.BytesIO()
    with zipfile.ZipFile(epub,"w",compression=zipfile.ZIP_DEFLATED) as archive:
        archive.writestr("mimetype","application/epub+zip")
        archive.writestr("META-INF/container.xml",'<container xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OPS/content.opf"/></rootfiles></container>')
        archive.writestr("OPS/content.opf",'<package xmlns="http://www.idpf.org/2007/opf"><metadata><title>Private EPUB</title></metadata><manifest><item id="one" href="chapter.xhtml"/></manifest><spine><itemref idref="one"/></spine></package>')
        archive.writestr("OPS/chapter.xhtml",'<html xmlns="http://www.w3.org/1999/xhtml"><head><title>Chapter</title></head><body><p>Private EPUB chapter text.</p></body></html>')
    upload.set_input_files({"name":"private.epub","mimeType":"application/epub+zip","buffer":epub.getvalue()})
    page.get_by_role("button",name="Read personal book · Private EPUB",exact=True).click()
    page.get_by_text("Private EPUB chapter text.",exact=True).wait_for()
    page.get_by_role("button",name="Close personal book",exact=True).click()
    page.get_by_role("button",name="Downloads",exact=True).click()
    page.get_by_role("button",name="Choose chapters · Java cloud story",exact=True).click()
    page.get_by_role("button",name="Download chapter",exact=True).last.click()
    page.get_by_text("1 / 10 chapters",exact=True).wait_for()
    page.wait_for_function("navigator.serviceWorker.controller !== null", timeout=60000)
    page.get_by_label("Choose device passphrase",exact=True).fill("offline-test-passphrase")
    page.get_by_label("Confirm device passphrase",exact=True).fill("offline-test-passphrase")
    page.get_by_role("button",name="Enable offline launch",exact=True).click()
    page.get_by_text("Offline launch enabled",exact=True).wait_for()
    page.get_by_role("switch",name="Offline mode",exact=True).click()
    expect(page.get_by_role("switch",name="Offline mode",exact=True)).to_be_checked()
    context=page.context
    context.set_offline(True)
    page.close()
    page=context.new_page()
    page.set_default_timeout(20000)
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.goto(WEB+"?mode=offline")
    page.get_by_text("Offline library",exact=True).wait_for()
    page.get_by_label("Device passphrase",exact=True).fill("wrong-passphrase")
    page.get_by_role("button",name="Unlock downloads",exact=True).click()
    page.get_by_text("Incorrect device passphrase or expired offline access.",exact=True).wait_for()
    page.get_by_label("Device passphrase",exact=True).fill("offline-test-passphrase")
    page.get_by_role("button",name="Unlock downloads",exact=True).click()
    page.get_by_role("button",name="Read offline",exact=True).click()
    page.get_by_text("The second chapter is live.",exact=True).wait_for()
    page.get_by_text("Offline reading · Progress saved on this device",exact=True).wait_for()
    offline_bookmark=page.get_by_role("checkbox",name="Bookmark page",exact=True)
    offline_bookmark.click()
    expect(offline_bookmark).to_be_checked()
    page.get_by_text("Finish",exact=True).last.click()
    page.get_by_text("Offline library",exact=True).wait_for()
    context.set_offline(False)
    page.get_by_role("button",name="Sign in online",exact=True).click()
    page.get_by_label("Username",exact=True).fill(reader)
    page.get_by_label("Password",exact=True).fill(password)
    page.get_by_role("button",name="Sign in",exact=True).click()
    page.get_by_text("Library",exact=True).click()
    page.get_by_role("button",name="Lists",exact=True).click()
    page.get_by_role("button",name="Open list · Weekend reads",exact=True).click()
    page.get_by_role("button",name="Remove from list · Java cloud story",exact=True).click()
    page.get_by_text("Removed from this list only.",exact=True).wait_for()
    page.get_by_role("button",name="Delete list",exact=True).click()
    page.get_by_role("button",name="Confirm delete list",exact=True).click()
    page.get_by_text("List deleted. Your library is unchanged.",exact=True).wait_for()
    page.get_by_role("button",name="Personal books",exact=True).click()
    page.get_by_role("button",name="Read personal book · My notes",exact=True).click()
    page.get_by_text("Page 2 / 4",exact=True).wait_for()
    page.get_by_role("button",name="Close personal book",exact=True).click()
    page.get_by_role("button",name="Read personal book · Private EPUB",exact=True).wait_for()
    page.get_by_role("button",name="Downloads",exact=True).click()
    page.get_by_text("1 book(s) with unsynced progress",exact=True).wait_for()
    page.get_by_text("1 annotation change(s) pending",exact=True).wait_for()
    page.get_by_role("switch",name="Offline mode",exact=True).click()
    page.get_by_text("No pending progress",exact=True).wait_for()
    page.get_by_text("No pending annotations",exact=True).wait_for()
    page.get_by_role("button",name="Remove download",exact=True).click()
    page.get_by_text("0 / 10 chapters",exact=True).wait_for()
    page.get_by_text("Explore",exact=True).click()
    page.get_by_role("button",name="Browse stories tagged mystery",exact=True).click()
    page.get_by_role("button",name="Trending",exact=True).click()
    page.get_by_text("1 voter",exact=True).wait_for()
    page.get_by_role("button",name="Java cloud story, by Cloud author, found-family",exact=True).first.wait_for()
    page.get_by_role("button",name="Authors",exact=True).click()
    page.get_by_label("Search authors by name or username",exact=True).fill("@"+author)
    page.get_by_role("button",name="Browse stories by @"+author,exact=True).click()
    page.get_by_role("button",name="Java cloud story, by Cloud author, found-family",exact=True).first.wait_for()
    page.get_by_role("button",name="For you",exact=True).click()
    page.get_by_role("button",name="Refine recommendations",exact=True).click()
    page.get_by_role("checkbox",name="English",exact=True).click()
    page.get_by_role("checkbox",name="#mystery",exact=True).click()
    page.get_by_role("button",name="Save discovery preferences",exact=True).click()
    page.get_by_text("Discovery preferences saved.",exact=True).wait_for()
    page.get_by_role("button",name="Close dialog",exact=True).click()
    page.get_by_text("Preferred language · #mystery",exact=True).wait_for()
    page.get_by_role("button",name="Recommendation options for Java cloud story",exact=True).click()
    page.get_by_role("button",name="Not interested",exact=True).click()
    page.get_by_text("Story hidden from For you. Manage feedback in Refine recommendations.",exact=True).wait_for()
    page.get_by_role("button",name="Refine recommendations",exact=True).click()
    page.get_by_role("button",name="Manage recommendation feedback",exact=True).click()
    page.get_by_role("button",name="Remove feedback",exact=True).click()
    page.get_by_text("No saved feedback.",exact=True).wait_for()
    page.get_by_role("button",name="Close dialog",exact=True).click()
    page.get_by_text("Preferred language · #mystery",exact=True).wait_for()
    page.get_by_text("Home",exact=True).click()
    page.get_by_role("button",name="Open reading activity",exact=True).click()
    page.get_by_text("Only you can see this",exact=True).wait_for()
    page.get_by_role("button",name="3 days",exact=True).click()
    page.get_by_role("button",name="Save reading goal",exact=True).click()
    page.get_by_text("Reading goal and timezone saved.",exact=True).wait_for()
    page.get_by_role("button",name="Close dialog",exact=True).click()
    page.get_by_role("button",name="Direct messages",exact=True).click()
    page.get_by_role("button",name="New group",exact=True).click()
    page.get_by_label("Group name",exact=True).fill("Java readers club")
    page.get_by_role("button",name="Create group",exact=True).click()
    page.get_by_role("button",name="Group information",exact=True).click()
    page.get_by_label("Participant username",exact=True).fill(author)
    page.get_by_role("button",name="Writer",exact=True).click()
    page.get_by_role("button",name="Send invitation",exact=True).click()
    page.get_by_text("Invitation sent. The participant must accept.",exact=True).wait_for()
    invitation=call("/community/writer/groups/invitations",token)[0]
    group_id=invitation["groupId"]
    assert call("/community/writer/groups/"+group_id+"/invitations/accept",token,"POST")["status"]=="joined"
    page.get_by_role("button",name="Back to chat",exact=True).click()
    page.get_by_role("button",name="Refresh messages",exact=True).click()
    page.get_by_label("Write a message",exact=True).fill("Welcome to the community!")
    page.get_by_role("button",name="Send message",exact=True).click()
    expect(page.get_by_label("Write a message",exact=True)).to_have_value("")
    page.get_by_text("Welcome to the community!",exact=True).wait_for()
    assert call("/chat/writer/groups/"+group_id+"/messages",token)[0]["body"]=="Welcome to the community!"
    assert any(n["category"]=="group_invite" and n["contextId"]==group_id for n in call("/chat/writer/notifications",token))
    page.get_by_role("button",name="Group information",exact=True).click()
    page.get_by_role("button",name="Make admin",exact=True).click()
    page.get_by_role("button",name="Remove admin",exact=True).wait_for()
    page.get_by_role("button",name="Remove participant",exact=True).click()
    page.get_by_role("button",name="Confirm remove participant",exact=True).click()
    page.get_by_text("@"+author+" · writer · admin",exact=True).wait_for(state="hidden")
    page.get_by_role("button",name="Back to chat",exact=True).click()
    page.get_by_role("button",name="Back to inbox",exact=True).click()
    page.get_by_role("button",name="New message",exact=True).click()
    page.get_by_role("button",name="Writer",exact=True).click()
    page.get_by_label("Recipient username",exact=True).fill(author)
    page.get_by_role("button",name="Send request",exact=True).click()
    page.get_by_text("Waiting for the recipient to accept.",exact=True).wait_for()
    direct=call("/chat/writer/direct",token)[0]["id"]
    call("/chat/writer/direct/"+direct+"/decision",token,"POST",{"accept":True})
    page.get_by_role("button",name="Refresh request",exact=True).click()
    page.get_by_label("Write a message",exact=True).fill("Hello from reader mode.")
    page.get_by_role("button",name="Send message",exact=True).click()
    expect(page.get_by_label("Write a message",exact=True)).to_have_value("")
    page.get_by_text("Hello from reader mode.",exact=True).wait_for()
    assert call("/chat/writer/direct/"+direct+"/messages",token)[0]["body"]=="Hello from reader mode."
    reply_id=call("/chat/writer/direct/"+direct+"/messages",token,"POST",{"body":"Automatic reply from writer."})["id"]
    # No manual refresh: the foreground chat should pick up the incoming message.
    page.get_by_text("Automatic reply from writer.",exact=True).wait_for()
    submit_report(page,"Report message","Test DM report")
    page.get_by_role("button",name="Close dialog",exact=True).click()
    page.get_by_text("Alerts",exact=True).click()
    page.get_by_text("New direct message",exact=True).wait_for()
    page.get_by_role("button",name="Mark all read",exact=True).click()
    page.get_by_text("Reader profile · 0 unread",exact=True).wait_for()
    page.get_by_role("button",name="Notification preferences",exact=True).click()
    page.get_by_label("Direct messages in-app",exact=True).wait_for()
    second_reader=call("/auth/login",method="POST",body={"loginName":reader,"password":password})["token"]
    page.get_by_text("Profile",exact=True).click()
    page.get_by_role("button",name="Settings",exact=True).click()
    page.get_by_role("button",name="Reports & safety",exact=True).click()
    page.get_by_text("Test comment report",exact=True).wait_for()
    page.get_by_text("Test story report",exact=True).wait_for()
    page.get_by_text("Test DM report",exact=True).wait_for()
    page.get_by_role("button",name="Resolved",exact=True).click()
    page.get_by_text("No reports in this section.",exact=True).wait_for()
    page.get_by_role("button",name="Back to Settings",exact=True).click()
    page.get_by_role("button",name="Password & security",exact=True).click()
    page.get_by_text("This session",exact=True).wait_for()
    other_sessions=page.get_by_text("Other session",exact=True)
    other_sessions.first.wait_for()
    # Cold launch requires another online login, so revoke every non-current session.
    while other_sessions.count():
        remaining=other_sessions.count()
        page.get_by_role("button",name="Revoke session",exact=True).first.click()
        page.get_by_role("button",name="Confirm revoke session",exact=True).click()
        expect(other_sessions).to_have_count(remaining-1)
    page.get_by_text("Session revoked.",exact=True).wait_for()
    expect_http(401,"/account",second_reader)
    page.get_by_role("button",name="Back to Settings",exact=True).click()
    page.get_by_role("button",name="Send feedback",exact=True).click()
    page.get_by_label("Your feedback",exact=True).fill("The test account can send feedback.")
    page.get_by_role("button",name="Send feedback",exact=True).click()
    page.get_by_text("Feedback submitted. Thank you!",exact=True).wait_for()
    writer_page=browser.new_page(viewport={"width":1000,"height":900})
    writer_page.set_default_timeout(20000)
    writer_page.on("pageerror",lambda e:errors.append(str(e)))
    writer_page.goto(WEB+"?mode=login")
    writer_page.get_by_label("Username",exact=True).fill(author)
    writer_page.get_by_label("Password",exact=True).fill(password)
    writer_page.get_by_role("button",name="Sign in",exact=True).click()
    writer_page.get_by_role("button",name="Switch to Writer mode",exact=True).click()
    writer_page.get_by_role("button",name="Writer analytics",exact=True).click()
    writer_page.get_by_role("button",name="View analytics for Java cloud story",exact=True).click()
    writer_page.get_by_text("Story performance",exact=True).wait_for()
    writer_page.get_by_text("Audience metrics appear after at least five different readers record progress.",exact=True).wait_for()
    writer_page.get_by_text("1. First chapter",exact=True).wait_for()
    writer_page.get_by_role("button",name="Last 7 days",exact=True).click()
    writer_page.get_by_text("2. Second chapter",exact=True).wait_for()
    writer_page.get_by_role("button",name="Close dialog",exact=True).click()
    writer_page.get_by_text("Cloud drafts",exact=True).click()
    writer_page.get_by_role("button",name="Open manuscript",exact=True).click()
    writer_page.get_by_role("button",name="Story translations",exact=True).click()
    writer_page.get_by_role("button",name="First chapter",exact=True).click()
    writer_page.get_by_role("button",name="Hindi · author ready",exact=True).click()
    expect(writer_page.get_by_label("Translated chapter title",exact=True)).to_have_value("पहला अध्याय")
    writer_page.get_by_label("Translated chapter text",exact=True).fill("पहला पन्ना अब उपलब्ध है।")
    writer_page.get_by_role("button",name="Save author translation",exact=True).click()
    writer_page.get_by_text("Author translation saved for revision 1.",exact=True).wait_for()
    assert not errors, errors
    browser.close()

reader_token=call("/auth/login",method="POST",body={"loginName":reader,"password":password})["token"]
activity=call("/reader/activity",reader_token)
assert activity["settings"]["weeklyGoalDays"]==3 and activity["streak"]["totalDays"]>=1 and activity["booksWithProgress"]>=1, activity
assert call("/reader/discovery/preferences",reader_token)["tags"]==["mystery"]
assert any(x["bookId"]==book and x["chapterId"]==first_chapter for x in call("/reader/annotations?kind=bookmark",reader_token))
assert any(b["bookId"]==book for b in call("/reader/library",reader_token))
bookmarks=call("/reader/annotations?kind=bookmark",reader_token)
assert {m["chapterId"] for m in bookmarks}=={first_chapter,chapter}, bookmarks
assert call("/reader/activity/completions",reader_token)=={"completedChapters":2,"completedBooks":1}
assert len(call("/reader/books/"+book+"/guides?throughChapterId="+first_chapter,reader_token))==1
assert len(call("/reader/books/"+book+"/guides?throughChapterId="+chapter,reader_token))==2
expect_http(404,"/writer/books/"+book+"/chapters/"+first_chapter+"/reader-guide",reader_token)
progress=call("/reader/progress/"+book,reader_token)
assert progress["chapterId"]==chapter and progress["position"]>0, progress
comments=call(root+"/comments?expectedRevision=1",reader_token)
assert any(c["body"]=="An anonymous reading comment." and c["anonymous"] and c["authorHandle"] is None for c in comments), comments
author_comment=next(c for c in comments if c["id"]==seed)
assert author_comment["likedByMe"] and author_comment["awards"]==1, author_comment
assert call(root+"/vote",reader_token)=={"votes":1,"votedByMe":True,"anonymous":True}
assert any(a["award"]=="heart" and a["givenByMe"] for a in call("/social/reader/comments/"+seed+"/awards",reader_token))
assert call("/chat/reader/notifications/unread-count",reader_token)["count"]==0
assert any(n["category"]=="direct_message" and n["readAt"] is not None for n in call("/chat/reader/notifications",reader_token))
assert call("/safety/reader/permissions",reader_token)=={"dmPolicy":"everyone","invitePolicy":"everyone"}
call("/safety/reader/permissions",reader_token,"PUT",{"dmPolicy":"following","invitePolicy":"nobody"})
assert call("/safety/reader/permissions",reader_token)=={"dmPolicy":"following","invitePolicy":"nobody"}
assert call("/safety/writer/permissions",token)=={"dmPolicy":"everyone","invitePolicy":"everyone"}
reports=call("/safety/reader/reports?status=submitted",reader_token)
assert {r["targetType"] for r in reports}=={"book","comment","direct_message"}, reports
duplicate=call("/safety/reader/reports/comment/"+seed,reader_token,"POST",{"reason":"spam","details":"Repeated report"})
assert duplicate["id"]==next(r["id"] for r in reports if r["targetType"]=="comment")
assert len(call("/safety/reader/reports",reader_token))==3
assert call("/safety/writer/reports",token)==[]
expect_http(403,"/admin/reports",reader_token)
expect_http(403,"/admin/reports/"+duplicate["id"]+"/evidence",reader_token)
# Separate disposable account: verify shared account lifecycle and session authorization.
disposable="security_"+suffix
a=register(disposable)
call("/profiles/reader",a,"PUT",{"handle":disposable,"displayName":"Other reader","bio":""})
expect_http(404,"/safety/reader/reports/direct_message/"+reply_id,a,"POST",{"reason":"spam","details":""})
b=call("/auth/login",method="POST",body={"loginName":disposable,"password":password})["token"]
sessions=call("/account/sessions",a)
assert len(sessions)==2 and sum(s["current"] for s in sessions)==1
assert all(set(s)=={"id","createdAt","expiresAt","current"} for s in sessions)
b_id=next(s["id"] for s in sessions if not s["current"])
call("/account/sessions/"+b_id,token,"DELETE")
assert call("/account",b)["loginName"]==disposable  # cannot revoke another account
call("/account/sessions/"+b_id,a,"DELETE")
expect_http(401,"/account",b)
new_password="next-correct-horse-battery"
call("/account/password",a,"POST",{"currentPassword":password,"newPassword":new_password})
expect_http(401,"/account",a)
expect_http(401,"/auth/login",method="POST",body={"loginName":disposable,"password":password})
a=call("/auth/login",method="POST",body={"loginName":disposable,"password":new_password})["token"]
call("/account/deactivate",a,"POST",{"password":new_password})
expect_http(401,"/account",a)
expect_http(401,"/auth/login",method="POST",body={"loginName":disposable,"password":new_password})
a=call("/auth/reactivate",method="POST",body={"loginName":disposable,"password":new_password})["token"]
call("/account/logout-all",a,"POST")
expect_http(401,"/account",a)
a=call("/auth/login",method="POST",body={"loginName":disposable,"password":new_password})["token"]
call("/account/delete",a,"POST",{"password":new_password,"confirmation":"DELETE"})
expect_http(401,"/account",a)
expect_http(401,"/auth/login",method="POST",body={"loginName":disposable,"password":new_password})
# Personalized recommendations: explicit tags and opt-in account-local reading affinity.
prefs=call("/reader/discovery/preferences",reader_token)
assert prefs["useReadingHistory"] is False
rec_author="rec_"+suffix
rec_token=register(rec_author)
call("/profiles/writer",rec_token,"PUT",{"handle":rec_author,"displayName":"Recommendation author","bio":""})
def recommendation_book(title,tags,language="en"):
    candidate=call("/writer/books",rec_token,"POST",{"title":title,"description":"A recommendation candidate","language":language})["id"]
    call("/writer/books/"+candidate+"/tags",rec_token,"PUT",{"tags":tags})
    ch=call("/writer/books/"+candidate+"/chapters",rec_token,"POST",{"title":"Opening","body":"A public page."})["id"]
    call("/writer/books/"+candidate+"/chapters/"+ch+"/publish",rec_token,"POST",{"expectedRevision":1})
    call("/writer/books/"+candidate+"/publish",rec_token,"POST")
    return candidate
related=recommendation_book("Related storytelling",["found-family","lyrical"])
unrelated=recommendation_book("Different storytelling",["romance"],"hi")
def recs(auth=reader_token):
    return {x["id"]:x for x in call("/reader/recommendations?limit=100",auth)}
assert recs()[related]["similarTags"]==[]
assert recs()[unrelated]["similarTags"]==[]
enabled={**prefs,"useReadingHistory":True,"hideStarted":True,"useFollowing":False}
call("/reader/discovery/preferences",reader_token,"PUT",enabled)
ranked=recs()
assert book not in ranked
assert ranked[related]["similarTags"]==["found-family"],ranked[related]
assert ranked[related]["score"]>ranked[unrelated]["score"]
assert ranked[unrelated]["similarTags"]==[]
# No inference from another account's reading history.
isolated=register("rec_reader_"+suffix)
call("/profiles/reader",isolated,"PUT",{"handle":"rec_reader_"+suffix,"displayName":"Isolated reader","bio":""})
call("/reader/discovery/preferences",isolated,"PUT",{**enabled,"languages":[],"tags":[]})
assert recs(isolated)[related]["similarTags"]==[]
# Explicit mood/style tags and language-only filters remain independently controllable.
call("/reader/discovery/preferences",reader_token,"PUT",{**enabled,"tags":["lyrical"],"languageOnly":True})
ranked=recs()
assert ranked[related]["matchedTags"]==["lyrical"]
assert unrelated not in ranked
# Turning history off removes its effect immediately without deleting reading progress.
call("/reader/discovery/preferences",reader_token,"PUT",{**prefs,"useReadingHistory":False})
assert recs()[related]["similarTags"]==[]
assert call("/reader/progress/"+book,reader_token)["position"]>0
ordered=call("/reader/recommendations?limit=100",reader_token)
first=call("/reader/recommendations?limit=1",reader_token)[0]
assert first==ordered[0]
assert call("/reader/recommendations?limit=1&afterScore="+str(first["rankScore"])+"&afterId="+first["id"],reader_token)==ordered[1:2]

# Feedback is personal and separate from public discovery, voting and history.
feedback="/reader/recommendation-feedback"
assert call(feedback,reader_token)==[]
expect_http(401,feedback)
liked=call(feedback+"/books/"+book,reader_token,"PUT",{"choice":"more_like_this"})
assert recs()[related]["feedbackTags"]==["found-family"]
assert recs()[book]["moreLikeThis"] is True
assert recs(isolated)[related]["feedbackTags"]==[]
assert call(feedback+"/books/"+book,reader_token,"PUT",{"choice":"more_like_this"})["id"]==liked["id"]
dismissed=call(feedback+"/books/"+related,reader_token,"PUT",{"choice":"not_interested"})
assert related not in recs()
assert related in recs(isolated)
assert any(x["id"]==related for x in call("/reader/discovery/books?tag=lyrical",reader_token))
call(feedback+"/"+dismissed["id"],isolated,"DELETE")
assert related not in recs()
call(feedback+"/"+dismissed["id"],reader_token,"DELETE")
assert related in recs()
hidden=call(feedback+"/books/"+related,reader_token,"PUT",{"choice":"hide_author"})
assert related not in recs() and unrelated not in recs()
assert related in recs(isolated) and unrelated in recs(isolated)
assert any(x["id"]==related for x in call("/reader/discovery/books?tag=lyrical",reader_token))
entries=call(feedback,reader_token)
assert {f["choice"] for f in entries}=={"more_like_this","hide_author"}
assert all("accountId" not in f and "authorId" not in f for f in entries)
assert call(feedback+"?limit=1",reader_token)==entries[:1]
from urllib.parse import urlencode
feedback_cursor=urlencode({"before":entries[0]["updatedAt"],"beforeId":entries[0]["id"],"limit":1})
assert call(feedback+"?"+feedback_cursor,reader_token)==entries[1:2]
call(feedback+"/"+hidden["id"],reader_token,"DELETE")
assert related in recs() and unrelated in recs()
expect_http(400,feedback+"/books/"+related,reader_token,"PUT",{"choice":"invalid"})
expect_http(404,feedback+"/books/"+related,rec_token,"PUT",{"choice":"hide_author"})
call(feedback,reader_token,"DELETE")
assert call(feedback,reader_token)==[] and recs()[related]["feedbackTags"]==[]
assert call("/reader/progress/"+book,reader_token)["position"]>0

# Release feed: a follow is role-specific, notifications respect preferences,
# and no draft, blocked author or unpublished story appears.
feed="/social/reader/following/publications"
notices="/chat/reader/notifications?category=book_update"
follow="/social/reader/follows/writer/"+author
assert call(feed,reader_token)==[]
call(follow,reader_token,"PUT")
assert any(x["bookId"]==book and x["chapterId"] is None for x in call(feed,reader_token))
assert call(notices,reader_token)==[]  # following does not backfill notifications
release=call("/writer/books/"+book+"/chapters",token,"POST",{"title":"Feed release","body":"A new chapter."})["id"]
assert not any(x["chapterId"]==release for x in call(feed,reader_token))
for _ in range(2):
    call("/writer/books/"+book+"/chapters/"+release+"/publish",token,"POST",{"expectedRevision":1})
events=call(feed,reader_token)
assert events[0]["chapterId"]==release and events[0]["chapterTitle"]=="Feed release", events
assert sum(x["chapterId"]==release for x in events)==1
n=call(notices,reader_token)
assert len(n)==1 and n[0]["chapterTitle"]=="Feed release" and n[0]["bookTitle"]=="Java cloud story",n
assert call("/chat/reader/notifications/unread-count",reader_token)["count"]==1
assert call(feed+"?limit=1",reader_token)==events[:1]
from urllib.parse import urlencode
cursor=urlencode({"before":events[0]["createdAt"],"beforeId":events[0]["id"],"limit":1})
assert call(feed+"?"+cursor,reader_token)==events[1:2]
call("/chat/reader/notification-preferences/book_update",reader_token,"PUT",{"inApp":False,"email":False})
assert any(p["category"]=="book_update" and not p["inApp"] for p in call("/chat/reader/notification-preferences",reader_token))
muted=call("/writer/books/"+book+"/chapters",token,"POST",{"title":"Muted release","body":"Still visible in the feed."})["id"]
call("/writer/books/"+book+"/chapters/"+muted+"/publish",token,"POST",{"expectedRevision":1})
assert call(feed,reader_token)[0]["chapterId"]==muted
assert call(notices,reader_token)==n
call("/writer/books/"+book+"/unpublish",token,"POST")
assert call(feed,reader_token)==[] and call(notices,reader_token)==[]
assert call("/chat/reader/notifications/unread-count",reader_token)["count"]==0
call("/writer/books/"+book+"/publish",token,"POST")
assert len(call(notices,reader_token))==1
call("/safety/reader/blocks/writer/"+author,reader_token,"PUT")
assert call(feed,reader_token)==[] and call(notices,reader_token)==[]
assert call("/chat/reader/notifications/unread-count",reader_token)["count"]==0
print("Live Java reading, discussion, group/DM, notifications, following feed, privacy, account security and lifecycle verified.")
