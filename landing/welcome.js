const menu=document.querySelector('#menu');
const toggle=document.querySelector('#toggle');
function setOpen(open){
 menu.classList.toggle('open',open);
 toggle.setAttribute('aria-expanded',String(open));
}
toggle.onclick=()=>setOpen(!menu.classList.contains('open'));
document.addEventListener('click',e=>{if(!toggle.contains(e.target))setOpen(false)});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&menu.classList.contains('open')){setOpen(false);toggle.focus()}});

const views = document.querySelectorAll('.switches button');
for (const button of views) {
  button.addEventListener('click', () => {
    for (const view of views) {
      const selected = view === button;
      view.setAttribute('aria-pressed', String(selected));
      document.getElementById(view.getAttribute('aria-controls')).hidden = !selected;
    }
  });
}
