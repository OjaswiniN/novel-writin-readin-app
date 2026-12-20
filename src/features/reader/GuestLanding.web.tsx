import { useState } from 'react';
import { Image } from 'react-native';
import type { GuestLandingProps, LandingActions } from './GuestLanding';
import { artwork } from './samples';

const css = `
.taleo-landing{--ink:#19182d;--violet:#6743ce;--navy:#211a39;--muted:#5b556d;--pale:#f0ebff;--line:#e7e1f2;color:var(--ink);font:15px/1.55 Manrope_400Regular,Arial,sans-serif;color-scheme:light;background:#fafafd;border-radius:22px;min-width:0;width:100%;box-sizing:border-box}
.taleo-landing *{box-sizing:border-box}
.taleo-landing button{font:inherit;cursor:pointer;border:0}
.taleo-landing button:focus-visible{outline:3px solid #9b7bea;outline-offset:4px}
.taleo-landing h1,.taleo-landing h2,.taleo-landing h3,.taleo-landing p{margin:0}
.taleo-landing h1,.taleo-landing h2,.taleo-landing h3{font-family:Georgia,'Times New Roman',serif}
.taleo-landing .tl-nav{display:flex;gap:18px;justify-content:space-between;align-items:center;flex-wrap:wrap;padding:17px 0 20px}
.taleo-landing .tl-logo{font:bold 34px/1 Georgia,serif;letter-spacing:-1.6px;color:var(--violet)}
.taleo-landing .tl-nav-actions,.taleo-landing .tl-actions{display:flex;align-items:center;gap:9px;flex-wrap:wrap}
.taleo-landing .tl-link{padding:11px 12px;background:transparent;color:var(--ink);font-weight:700;border-radius:12px;min-height:44px}
.taleo-landing .tl-link:hover{background:var(--pale)}
.taleo-landing .tl-btn{min-height:46px;border-radius:26px;padding:11px 22px;font-weight:700;background:var(--violet);color:#fff;text-align:center;white-space:normal}
.taleo-landing .tl-btn:hover{background:#5233ae}
.taleo-landing .tl-btn.secondary{background:#eae2ff;color:#4526a2}
.taleo-landing .tl-btn.secondary:hover{background:#ded1fe}
.taleo-landing .tl-hero{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,.9fr);align-items:center;gap:32px;padding:54px 36px 48px;border-radius:34px;background:radial-gradient(ellipse at 90% 5%,#dfd0ff,transparent 60%),linear-gradient(135deg,#f9f6ff,#efe8ff);border:1px solid var(--line);overflow:hidden}
.taleo-landing .tl-hero-copy{display:grid;gap:20px;min-width:0}
.taleo-landing .tl-kicker{color:#6941c7;font-size:11px;letter-spacing:1.75px;font-weight:800;text-transform:uppercase}
.taleo-landing h1{font-size:clamp(39px,5.3vw,67px);line-height:1.06;letter-spacing:-2px;max-width:600px}
.taleo-landing h1 em{font-weight:inherit;color:var(--violet)}
.taleo-landing .tl-lead{color:var(--muted);font-size:17px;max-width:510px;line-height:1.7}
.taleo-landing .tl-pill-row{display:flex;flex-wrap:wrap;gap:8px}
.taleo-landing .tl-pill{padding:7px 12px;border-radius:20px;background:#fff;color:#49328c;font-weight:700;font-size:12px;border:1px solid #e5dcff}
.taleo-landing .tl-book-art{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;min-width:0;min-height:300px;border-radius:26px;background:radial-gradient(circle at 50% 27%,#59447d,#271d44 65%,#1e1935);color:#fff;padding:22px 12px;overflow:hidden;box-shadow:0 24px 45px #36236c28}
.taleo-landing .tl-book-art:before{content:'';position:absolute;width:290px;height:290px;border:1px solid #b496ed45;border-radius:50%;top:-30px;left:calc(50% - 145px);box-shadow:0 0 0 26px #b496ed0b,0 0 0 52px #b496ed09}
.taleo-landing .tl-openbook{z-index:1;position:relative;width:min(100%,300px);aspect-ratio:1.6;perspective:1100px;filter:drop-shadow(0 20px 18px #10092570);margin:20px 0 24px;background:#8a63de;border-radius:10px;border:6px solid #8a63de}
.taleo-landing .tl-page,.taleo-landing .tl-turn{position:absolute;top:0;bottom:0;width:50%;background:#fffdf6;padding:15px 12px;display:flex;justify-content:center;flex-direction:column;gap:10px;color:#4c3c69;overflow:hidden;font-family:Georgia,serif}
.taleo-landing .tl-page.left{left:0;border-radius:6px 0 0 6px;box-shadow:inset -12px 0 15px -12px #51466a80}
.taleo-landing .tl-page.right,.taleo-landing .tl-turn{left:50%;border-radius:0 6px 6px 0;box-shadow:inset 12px 0 15px -12px #51466a80}
.taleo-landing .tl-turn{transform-origin:left center;animation:tl-turn 7s ease-in-out infinite;backface-visibility:visible;background:#fbf7ee;z-index:2}
.taleo-landing .tl-page span{font-size:clamp(10px,1.1vw,13px);line-height:1.5}
.taleo-landing .tl-rule{height:5px;flex:none;border-radius:4px;background:#d9cdef}
.taleo-landing .tl-rule.accent{background:#bba4f0}
.taleo-landing .tl-art-caption{position:relative;font-size:13px;text-align:center;color:#e4d9ff}
.taleo-landing .tl-art-caption strong{display:block;font:19px Georgia,serif;color:#fff;margin-bottom:3px}
.taleo-landing .tl-preview-wave{margin:22px 0 12px;display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:16px;align-items:center;padding:15px 4px 24px;min-width:0}
.taleo-landing .tl-cover{position:relative;width:100%;min-width:0;aspect-ratio:2/3;border-radius:12px;background:linear-gradient(155deg,#50366d,#241b39);overflow:hidden;box-shadow:0 10px 20px #211a3930;isolation:isolate;text-align:left;animation:tl-float 4s ease-in-out infinite;display:flex;align-items:flex-end;color:white;padding:12px}
.taleo-landing .tl-cover:after{position:absolute;content:'';inset:0;background:linear-gradient(transparent 14%,#17112fdd);z-index:-1}
.taleo-landing .tl-cover:hover{animation-play-state:paused;outline:2px solid #7953df;outline-offset:3px}
.taleo-landing .tl-cover-title{display:block;font:700 clamp(13px,1.6vw,20px)/1.18 Georgia,serif;overflow-wrap:anywhere;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
.taleo-landing .tl-cover-author{display:block;font-size:11px;margin-top:5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.taleo-landing .tl-cover-copy{min-width:0;width:100%;position:relative;z-index:2}
.taleo-landing .tl-shelf-head{display:flex;gap:12px;justify-content:space-between;align-items:center;flex-wrap:wrap;margin-top:26px}
.taleo-landing .tl-shelf-head h2{font-size:25px;line-height:1.25}
.taleo-landing .tl-shelf-head p{color:var(--muted);font-size:13px;margin-top:3px}
.taleo-landing .tl-motion{background:transparent;color:#6849b5;border:1px solid #d8cbea!important;border-radius:18px;padding:8px 13px;font-size:12px;min-height:44px}
.taleo-landing[data-paused='true'] .tl-turn,.taleo-landing[data-paused='true'] .tl-cover{animation-play-state:paused}
.taleo-landing .tl-section{padding:44px 0 12px;scroll-margin-top:20px}
.taleo-landing .tl-section h2{font-size:clamp(28px,3.3vw,40px);line-height:1.17;letter-spacing:-.6px;margin:8px 0 14px}
.taleo-landing .tl-section>p{color:var(--muted);max-width:680px}
.taleo-landing .tl-pair{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:18px;margin-top:22px}
.taleo-landing .tl-panel{border-radius:26px;padding:25px;background:#f1ebff;border:1px solid #e8defb;min-width:0;display:flex;flex-direction:column;gap:13px}
.taleo-landing .tl-panel.dark{background:var(--navy);color:#fff;border-color:var(--navy)}
.taleo-landing .tl-panel h3{font-size:28px;line-height:1.2}
.taleo-landing .tl-panel.dark .tl-kicker{color:#c9b2ff}
.taleo-landing .tl-panel ul{margin:0;padding-left:20px;display:grid;gap:9px}
.taleo-landing .tl-panel .tl-btn{align-self:flex-start;margin-top:auto}
.taleo-landing .tl-editor{background:white;border-radius:12px;color:#312448;padding:16px;box-shadow:0 12px 22px #09051d25}
.taleo-landing .tl-editor small{display:block;color:#786696;font-size:10px;font-weight:700;letter-spacing:1px}
.taleo-landing .tl-editor strong{display:block;font:23px Georgia,serif;margin:8px 0}
.taleo-landing .tl-editor p{font:15px/1.6 Georgia,serif}
.taleo-landing .tl-editor mark{background:#f1e5ff;color:#442a79}
.taleo-landing .tl-benefits{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px;margin-top:20px}
.taleo-landing .tl-benefit{background:#fff;border:1px solid var(--line);border-radius:20px;padding:21px;min-width:0}
.taleo-landing .tl-benefit h3{font:700 20px/1.3 Georgia,serif;margin-bottom:10px}
.taleo-landing .tl-benefit p{color:var(--muted);font-size:14px;line-height:1.6}
.taleo-landing .tl-soon{display:inline-block;background:#f0e9ff;color:#573b97;font-size:11px;font-weight:700;padding:4px 9px;border-radius:10px;margin:0 0 8px}
.taleo-landing .tl-community{background:#eae2ff;border-radius:24px;padding:25px;margin-top:18px;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:18px}
.taleo-landing .tl-community p{max-width:620px;color:var(--muted)}
.taleo-landing .tl-cta{text-align:center;background:var(--navy);border-radius:28px;color:#fff;padding:34px 20px;margin:36px 0 20px}
.taleo-landing .tl-cta h2{font-size:clamp(26px,4vw,42px);margin-bottom:16px}
.taleo-landing .tl-cta .tl-actions{justify-content:center}
.taleo-landing .tl-footer{padding:15px 0 24px;border-top:1px solid var(--line);display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;color:var(--muted)}
@keyframes tl-turn{0%,12%,100%{transform:rotateY(0)}40%,75%{transform:rotateY(-180deg)}}
@keyframes tl-float{0%,100%{transform:translateY(-5px)}50%{transform:translateY(5px)}}
@media(max-width:850px){.taleo-landing .tl-hero{grid-template-columns:minmax(0,1fr);padding:32px;gap:22px}.taleo-landing .tl-book-art{min-height:260px}.taleo-landing .tl-nav{gap:10px}.taleo-landing .tl-nav-actions{gap:4px}.taleo-landing .tl-nav-actions .tl-link{padding:8px}.taleo-landing .tl-benefits{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:560px){.taleo-landing .tl-nav{padding-top:12px;gap:9px}.taleo-landing .tl-logo{font-size:30px}.taleo-landing .tl-nav-actions{gap:4px}.taleo-landing .tl-nav-actions .tl-link{padding:8px 5px;font-size:12px}.taleo-landing .tl-nav-actions .tl-btn{padding:9px 11px;font-size:12px;min-height:44px}.taleo-landing .tl-nav-section{display:none}.taleo-landing .tl-hero{padding:23px 17px;border-radius:23px;gap:22px}.taleo-landing h1{font-size:clamp(34px,9.8vw,45px);letter-spacing:-1.1px}.taleo-landing .tl-lead{font-size:15px}.taleo-landing .tl-hero-copy{gap:16px}.taleo-landing .tl-book-art{min-height:225px;padding:10px 14px}.taleo-landing .tl-openbook{margin:10px 0 15px;width:min(100%,235px)}.taleo-landing .tl-page,.taleo-landing .tl-turn{padding:8px;gap:7px}.taleo-landing .tl-preview-wave{display:flex;overflow-x:auto;gap:12px;padding:8px 4px 18px;scroll-snap-type:x proximity}.taleo-landing .tl-cover{width:112px;flex:none;scroll-snap-align:start;padding:8px}.taleo-landing .tl-cover-title{font-size:15px}.taleo-landing .tl-pair,.taleo-landing .tl-benefits{grid-template-columns:minmax(0,1fr)}.taleo-landing .tl-panel{padding:20px}.taleo-landing .tl-section{padding-top:34px}}
@media(prefers-reduced-motion:reduce){.taleo-landing .tl-turn,.taleo-landing .tl-cover{animation:none!important}}
`;

function goTo(id: string) {
  document.getElementById(id)?.scrollIntoView({ block: 'start', behavior: 'auto' });
}
function PageLines() {
  return <>{[88, 96, 74, 91, 57].map((width, index) => <div key={index} className={'tl-rule' + (index === 2 ? ' accent' : '')} style={{ width: width + '%' }} />)}</>;
}

export function GuestLanding({ books, onOpen, onWrite, onExplore, onAuth }: GuestLandingProps) {
  const [paused, setPaused] = useState(false);
  const covers = books.slice(-6).reverse();
  return <div className="taleo-landing" data-paused={paused}>
    <style>{css}</style>
    <header className="tl-nav">
      <span className="tl-logo">taleo.</span>
      <nav aria-label="Taleo landing navigation" className="tl-nav-actions">
        <button className="tl-link" onClick={onExplore}>Discover</button>
        <span className="tl-nav-section"><button className="tl-link" onClick={() => goTo('taleo-modes')}>Two modes</button></span>
        <span className="tl-nav-section"><button className="tl-link" onClick={() => goTo('taleo-why')}>Why Taleo</button></span>
        <span className="tl-nav-section"><button className="tl-link" onClick={() => goTo('taleo-community')}>Community</button></span>
        <button className="tl-link" onClick={onWrite}>Write</button>
        <button className="tl-btn secondary" onClick={() => onAuth('login')}>Log in</button>
        <button className="tl-btn" onClick={() => onAuth('signup')}>Sign up</button>
      </nav>
    </header>
    <section className="tl-hero" aria-labelledby="taleo-home-heading">
      <div className="tl-hero-copy">
        <span className="tl-kicker">Stories without borders. Creativity without limits.</span>
        <h1 id="taleo-home-heading">Somewhere, a story is <em>waiting for you.</em></h1>
        <p className="tl-lead">Discover stories, read on your own terms, and create worlds that are entirely yours.</p>
        <div className="tl-pill-row"><span className="tl-pill">Read privately</span><span className="tl-pill">Discover freely</span><span className="tl-pill">Create your world</span></div>
        <div className="tl-actions">
          <button className="tl-btn" onClick={() => goTo('taleo-spotlight')}>Start reading free</button>
          <button className="tl-btn secondary" onClick={onWrite}>I want to write</button>
        </div>
      </div>
      <div className="tl-book-art" aria-hidden="true">
        <div className="tl-openbook">
          <div className="tl-page left"><span>Somewhere beyond the ordinary, a new world began.</span><PageLines /></div>
          <div className="tl-page right"><PageLines /></div>
          <div className="tl-turn"><PageLines /></div>
        </div>
        <div className="tl-art-caption"><strong>Every page opens a new world.</strong>Make time for your next chapter.</div>
      </div>
    </section>
    {covers.length > 0 && <>
      <div className="tl-shelf-head">
        <div><h2>Pick a cover, peek inside.</h2><p>{covers.every(book => book.id.startsWith('sample-')) ? 'Sample stories to get you started' : 'Explore stories from the catalog'}</p></div>
        <button className="tl-motion" onClick={() => setPaused(value => !value)} aria-pressed={paused}>{paused ? 'Resume animations' : 'Pause animations'}</button>
      </div>
      <div className="tl-preview-wave" aria-label="Story covers">
        {covers.map((book, index) => <button key={book.id} className="tl-cover" aria-label={'Preview ' + book.title + ' by ' + book.author} onClick={() => onOpen(book.id)} style={{ animationDelay: index * -.55 + 's' }}>
          {artwork[book.id] && <Image accessible={false} source={artwork[book.id]} style={{ position: 'absolute', width: '100%', height: '100%', top: 0, left: 0, zIndex: -2 }} resizeMode="cover" />}
          <span className="tl-cover-copy"><span className="tl-cover-title">{book.title}</span><span className="tl-cover-author">{book.author}</span></span>
        </button>)}
      </div>
    </>}
  </div>;
}

export function GuestLandingDetails({ onWrite, onExplore, onAuth }: LandingActions) {
  return <div className="taleo-landing">
    <section className="tl-section" id="taleo-modes" aria-labelledby="taleo-modes-heading">
      <span className="tl-kicker">One account, two modes</span>
      <h2 id="taleo-modes-heading">A space for every side of your story.</h2>
      <p>Switch between reading and writing without mixing your discovery feed with your manuscript workspace.</p>
      <div className="tl-pair">
        <article className="tl-panel">
          <span className="tl-kicker">Reader mode</span><h3>Find your next favourite.</h3>
          <ul><li>Discover stories by genre, tags and language.</li><li>Save books and resume your reading progress.</li><li>Make the reading experience your own.</li></ul>
          <button className="tl-btn" onClick={onExplore}>Explore stories</button>
        </article>
        <article className="tl-panel dark">
          <span className="tl-kicker">Writer mode</span><h3>Your words, your world.</h3>
          <div className="tl-editor" aria-hidden="true"><small>CHAPTER ONE</small><strong>The lamp was still burning.</strong><p>She wrote the first line before the rain started, and <mark>the second one after it stopped.</mark></p></div>
          <ul><li>Manage manuscripts and private drafts.</li><li>Format chapters and publish when ready.</li><li>Export your writing in supported formats.</li></ul>
          <button className="tl-btn secondary" onClick={onWrite}>Open writing studio</button>
        </article>
      </div>
    </section>
    <section className="tl-section" id="taleo-why" aria-labelledby="taleo-why-heading">
      <span className="tl-kicker">Why Taleo</span><h2 id="taleo-why-heading">Built around the reader and the writer.</h2>
      <div className="tl-benefits">
        <article className="tl-benefit"><h3>Reading, on your terms.</h3><p>Browse without an account and save your progress when you sign in. Your personal reading history is not a public feed.</p></article>
        <article className="tl-benefit"><h3>Creative independence.</h3><p>Write privately, manage your chapters, and decide when your work is ready for readers.</p></article>
        <article className="tl-benefit"><span className="tl-soon">Planned</span><h3>Stories across languages.</h3><p>Our goal is to help readers discover authors across borders with multilingual reading and translation.</p></article>
      </div>
    </section>
    <section id="taleo-community" className="tl-section" aria-labelledby="taleo-community-heading">
      <span className="tl-kicker">Community</span><h2 id="taleo-community-heading">Find people who love the same stories.</h2>
      <div className="tl-community"><div><span className="tl-soon">Planned</span><p>We're building a literary community with reader and author conversations, book clubs and groups.</p></div><button className="tl-btn" onClick={() => onAuth('signup')}>Join Taleo</button></div>
    </section>
    <section className="tl-cta"><h2>Your next favourite story is one tap away.</h2><div className="tl-actions"><button className="tl-btn" onClick={onExplore}>Browse stories</button><button className="tl-btn secondary" onClick={onWrite}>Start writing</button></div></section>
    <footer className="tl-footer"><span className="tl-logo">taleo.</span><span>Stories without borders.</span></footer>
  </div>;
}
