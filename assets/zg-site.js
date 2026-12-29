'use strict';
const $ = (sel, root=document) => root.querySelector(sel);
const $$ = (sel, root=document) => [...root.querySelectorAll(sel)];
const mobileMenu = $('#menuToggle'), nav = $('#siteNav');
function closeSubmenus(except=null){
  $$('.nav-group').forEach(group=>{
    if(group===except)return;
    $('.sub-toggle',group).setAttribute('aria-expanded','false');
    $('.subnav',group).hidden=true;
  });
}
function setMenu(open){
  if(!nav||!mobileMenu)return;
  nav.classList.toggle('open',open);
  mobileMenu.setAttribute('aria-expanded',String(open));
  if(!open)closeSubmenus();
}
mobileMenu?.addEventListener('click',()=>setMenu(!nav.classList.contains('open')));
$$('.nav-group').forEach(group=>{
  const toggle=$('.sub-toggle',group), panel=$('.subnav',group);
  const setOpen=open=>{if(open)closeSubmenus(group);panel.hidden=!open;toggle.setAttribute('aria-expanded',String(open));};
  toggle.addEventListener('click',()=>setOpen(panel.hidden));
  group.addEventListener('mouseenter',()=>{if(matchMedia('(min-width:1200px) and (hover:hover)').matches)setOpen(true);});
  group.addEventListener('mouseleave',()=>{if(matchMedia('(min-width:1200px) and (hover:hover)').matches&&!group.contains(document.activeElement))setOpen(false);});
  group.addEventListener('focusout',e=>{if(!group.contains(e.relatedTarget)&&matchMedia('(min-width:1200px)').matches)setOpen(false);});
});
document.addEventListener('click',e=>{if(!e.target.closest('.site-header')){closeSubmenus();setMenu(false);}});
document.addEventListener('keydown',e=>{if(e.key==='Escape'){
  const current=document.activeElement?.closest('.nav-group');
  if(current&&!$('.subnav',current).hidden){closeSubmenus();$('.sub-toggle',current).focus();}
  else if(nav?.classList.contains('open')){setMenu(false);mobileMenu.focus();}
  else closeSubmenus();}});
window.addEventListener('resize',()=>{if(matchMedia('(min-width:1200px)').matches)setMenu(false);});
$$('#siteNav a').forEach(a=>a.addEventListener('click',()=>setMenu(false)));
$$('[data-year]').forEach(el=>el.textContent=new Date().getFullYear());
// Main hero: accessible five-second crossfade with manual navigation and pause.
const hero=$('.hero'), slides=$$('[data-hero]'), dots=$$('[data-hero-to]'), pause=$('#heroPause');
if(hero && slides.length){
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  let index=0, timer=null, paused=motion.matches;
  function show(i){index=(i+slides.length)%slides.length;slides.forEach((s,j)=>s.classList.toggle('active',j===index));dots.forEach((d,j)=>d.setAttribute('aria-pressed',String(j===index)));}
  function restart(){clearInterval(timer);timer=null;if(!paused&&!document.hidden&&!hero.matches(':focus-within'))timer=setInterval(()=>show(index+1),5000);}
  function updatePause(){pause.textContent=paused?'▶':'Ⅱ';pause.setAttribute('aria-label',paused?'배경 자동 전환 시작':'배경 자동 전환 정지');restart();}
  dots.forEach(d=>d.addEventListener('click',()=>{show(Number(d.dataset.heroTo));restart();}));
  $$('[data-hero-step]').forEach(b=>b.addEventListener('click',()=>{show(index+Number(b.dataset.heroStep));restart();}));
  pause.addEventListener('click',()=>{paused=!paused;updatePause();});
  document.addEventListener('visibilitychange',restart);
  hero.addEventListener('focusin',restart);hero.addEventListener('focusout',()=>setTimeout(restart,0));
  motion.addEventListener('change',e=>{paused=e.matches;updatePause();});
  updatePause();
}
// The existing GitHub Actions JSON schemas and relative image paths are retained.
function make(tag,cls,text){const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;}
function dateLabel(value){const d=new Date(value);return Number.isNaN(d.getTime())?'':d.toLocaleDateString('ko-KR',{year:'numeric',month:'2-digit',day:'2-digit',timeZone:'Asia/Seoul'});}
function safeLink(value, hosts){try{const u=new URL(value);return u.protocol==='https:'&&hosts.includes(u.hostname)?u.href:null;}catch{return null;}}
function safeImage(value){if(typeof value!=='string'||!value.trim())return null;try{const u=new URL(value,location.href);return (u.origin===location.origin&&u.pathname.includes('/blog-images/'))|| (u.protocol==='https:'&&/^(?:[a-z0-9-]+\.)*(?:pstatic\.net|naver\.net)$/.test(u.hostname))?u.href:null;}catch{return null;}}
function feedBody(title,date){const body=make('div','feed-body');body.append(make('h3','feed-title',title||'작업 사례'),make('div','feed-date',dateLabel(date)));return body;}
function workCard(post){
  const link=safeLink(post.link,['blog.naver.com','m.blog.naver.com']);if(!link)return null;
  const card=make('a','work-card');card.href=link;card.target='_blank';card.rel='noopener noreferrer';
  const placeholder=()=>make('div','work-placeholder','작업 사례');
  const src=safeImage(post.image);
  if(src){const img=make('img');img.src=src;img.alt=post.title||'작업 사진';img.loading='lazy';img.decoding='async';img.addEventListener('error',()=>img.replaceWith(placeholder()),{once:true});card.append(img);}else card.append(placeholder());
  card.append(feedBody(post.title,post.date));return card;
}
function videoCard(video){
  const embed=safeLink(video.embed,['www.youtube.com','youtube.com','www.youtube-nocookie.com']);
  if(!embed||!/^\/embed\/[\w-]{11}$/.test(new URL(embed).pathname))return null;
  const card=make('article','video-card'), frame=make('div','video-frame'), iframe=make('iframe');
  iframe.src=embed;iframe.title=video.title||'제로그라비티 작업 영상';iframe.loading='lazy';iframe.allow='accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';iframe.referrerPolicy='strict-origin-when-cross-origin';iframe.allowFullscreen=true;
  frame.append(iframe);card.append(frame,feedBody(video.title,video.published));return card;
}
function wireFeed(kind,file,renderer,external){
  const slider=$('#'+kind+'Slider'),prev=$('#'+kind+'Prev'),next=$('#'+kind+'Next');
  if(!slider||!prev||!next)return;
  const update=()=>{const max=slider.scrollWidth-slider.clientWidth;prev.disabled=slider.scrollLeft<2;next.disabled=max-slider.scrollLeft<2;};
  function move(direction){const card=$('.'+kind+'-card',slider);if(!card)return;const gap=parseFloat(getComputedStyle(slider).gap)||0;slider.scrollBy({left:direction*(card.getBoundingClientRect().width+gap),behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});}
  prev.addEventListener('click',()=>move(-1));next.addEventListener('click',()=>move(1));slider.addEventListener('scroll',update,{passive:true});new ResizeObserver(update).observe(slider);update();
  fetch('./'+file+'?v='+Date.now(),{cache:'no-store'}).then(r=>{if(!r.ok)throw Error('HTTP '+r.status);return r.json();}).then(data=>{
    if(!Array.isArray(data))throw Error('Invalid data');
    const cards=data.map(renderer).filter(Boolean);if(!cards.length)throw Error('Empty feed');
    slider.replaceChildren(...cards);update();
  }).catch(err=>{console.warn(kind+' feed:',err);const p=make('p','feed-message','잠시 후 다시 확인해 주세요. ');const a=make('a','text-link','전체 사례 보기 →');a.href=external;a.target='_blank';a.rel='noopener noreferrer';p.append(a);slider.replaceChildren(p);update();});
}
wireFeed('work','blog-posts.json',workCard,'https://blog.naver.com/nettclean');
wireFeed('video','youtube-videos.json',videoCard,'https://www.youtube.com/@Zero_Gravity24');
