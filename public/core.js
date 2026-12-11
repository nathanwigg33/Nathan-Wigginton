/* WhereInTheWord — shared code for every game mode (loaded before each page script) */
const D = window.CV_DATA, BOOKS = D.books, COUNTS = D.counts;
const $ = id => document.getElementById(id);
const ABBR = ["Gen","Exod","Lev","Num","Deut","Josh","Judg","Ruth","1 Sam","2 Sam","1 Kgs","2 Kgs","1 Chr","2 Chr","Ezra","Neh","Esth","Job","Ps","Prov","Eccl","Song","Isa","Jer","Lam","Ezek","Dan","Hos","Joel","Amos","Obad","Jonah","Mic","Nah","Hab","Zeph","Hag","Zech","Mal","Matt","Mark","Luke","John","Acts","Rom","1 Cor","2 Cor","Gal","Eph","Phil","Col","1 Thes","2 Thes","1 Tim","2 Tim","Titus","Phlm","Heb","Jas","1 Pet","2 Pet","1 Jn","2 Jn","3 Jn","Jude","Rev"];
const GENRES = [
  {n:"Law",       a:0, b:4,  c:"#7d2c22"},
  {n:"History",   a:5, b:16, c:"#2f5138"},
  {n:"Poetry",    a:17,b:21, c:"#2c3c66"},
  {n:"Major Prophets",a:22,b:26,c:"#5d2c55"},
  {n:"Minor Prophets",a:27,b:38,c:"#7a5228"},
  {n:"Gospels",   a:39,b:42, c:"#9a3b1f"},
  {n:"Acts",      a:43,b:43, c:"#245e60"},
  {n:"Paul's Letters",a:44,b:56,c:"#3e3478"},
  {n:"General Letters",a:57,b:64,c:"#55652c"},
  {n:"Revelation",a:65,b:65, c:"#4a1418"},
];
const genreOf = b => GENRES.find(g=>b>=g.a&&b<=g.b);


/* ---------- daily puzzle selection (shared so other modes can avoid today's verses) ---------- */
const EPOCH = Date.UTC(2026,10,7);
function todayNum(){ const n=new Date(); return Math.floor((Date.UTC(n.getFullYear(),n.getMonth(),n.getDate())-EPOCH)/864e5)+1; }
function rng(seed){ return ()=>{ seed|=0; seed=seed+0x6D2B79F5|0; let t=Math.imul(seed^seed>>>15,1|seed); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; }; }
function permFor(tier,cycle,n){ const r=rng(tier*7919+cycle*104729+20261107); const a=[...Array(n).keys()]; for(let i=n-1;i>0;i--){const j=Math.floor(r()*(i+1));[a[i],a[j]]=[a[j],a[i]];} return a; }
function pickDay(p){
  const used=new Set(), out=[];
  D.tiers.forEach((pool,t)=>{
    const n=pool.length, cycle=Math.floor((p-1)/n), pos=(p-1)%n;
    for(let j=0;j<8;j++){
      const v=pool[permFor(t,cycle+j*977,n)[pos]], key=v[0]+':'+v[1];
      if(!used.has(key)||j===7){ used.add(key); out.push({b:v[0],c:v[1],v:v[2],t:v[3],tier:t}); break; }
    }
  });
  return out;
}

/* ---------- scoring ---------- */
function score(g,a){
  const s={t:0,b:0,c:0,v:0, tq:'miss',bq:'miss',cq:'miss',vq:'miss', bd:Math.abs(g.b-a.b)};
  const testa = x=>x<39?0:1;
  if(testa(g.b)===testa(a.b)){s.t=20;s.tq='exact';}
  if(g.b===a.b){ s.b=80; s.bq='exact';
    const nC=COUNTS[a.b].length, dc=Math.abs(g.c-a.c);
    if(dc===0){ s.c=60; s.cq='exact';
      const nV=COUNTS[a.b][a.c-1], dv=Math.abs(g.v-a.v);
      if(dv===0){s.v=40;s.vq='exact';}
      else { const R=Math.max(3,Math.round(nV*.25)); s.v=Math.round(30*Math.max(0,1-dv/R)); if(s.v>0)s.vq='partial'; }
    } else { const R=Math.max(3,Math.round(nC*.2)); s.c=Math.round(45*Math.max(0,1-dc/R)); if(s.c>0)s.cq='partial'; }
  } else { s.b=Math.round(50*Math.max(0,1-s.bd/6)); if(s.b>0)s.bq='partial'; }
  s.total=s.t+s.b+s.c+s.v; return s;
}

const LS={get(k,d){try{const v=localStorage.getItem(k);return v?JSON.parse(v):d}catch(e){return d}}, set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}};
let soundOn = LS.get('cv_sound',true);

/* ---------- sound ---------- */
let AC=null;
function ac(){ if(!AC){ try{AC=new (window.AudioContext||window.webkitAudioContext)();}catch(e){} } if(AC&&AC.state==='suspended')AC.resume(); return AC; }
function tone(f,dur=.25,type='sine',vol=.15,when=0){ if(!soundOn)return; const c=ac(); if(!c)return; const t=c.currentTime+when;
  const o=c.createOscillator(), g=c.createGain(); o.type=type; o.frequency.value=f;
  g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(vol,t+.01); g.gain.exponentialRampToValueAtTime(.0001,t+dur);
  o.connect(g).connect(c.destination); o.start(t); o.stop(t+dur+.05); }
function bell(f,when=0,vol=.12){ tone(f,1.2,'sine',vol,when); tone(f*2.01,.8,'sine',vol*.35,when); tone(f*3.02,.5,'triangle',vol*.15,when); }
const SFX={
  tap:()=>tone(660,.06,'triangle',.06),
  tick:(i)=>tone(520+i*90,.09,'triangle',.08),
  good:()=>{[523.25,659.25,783.99].forEach((f,i)=>bell(f,i*.09,.1));},
  bull:()=>{[523.25,659.25,783.99,1046.5].forEach((f,i)=>bell(f,i*.08,.12)); [1318.5,1568,2093].forEach((f,i)=>bell(f,.42+i*.06,.06)); },
  meh:()=>{tone(196,.35,'sine',.12); tone(147,.45,'sine',.1,.12);},
  fanfare:()=>{[392,523.25,659.25,783.99,1046.5].forEach((f,i)=>bell(f,i*.12,.11)); [523.25,659.25,783.99].forEach(f=>bell(f,.75,.09));}
};
function buzz(p){ try{navigator.vibrate&&navigator.vibrate(p)}catch(e){} }
function drawSoundIcon(){ $('btnSound').innerHTML = soundOn
  ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/></svg>'
  : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M17 9l5 6M22 9l-5 6"/></svg>'; }

/* ---------- confetti / light ---------- */
const cv=$('fx'), cx=cv.getContext('2d'); let parts=[], raf=null;
function sizeCv(){ const r=devicePixelRatio||1; cv.width=innerWidth*r; cv.height=innerHeight*r; cx.setTransform(r,0,0,r,0,0); }
addEventListener('resize',sizeCv); sizeCv();
function burst(x,y,n=90,power=1){
  const cols=['#f6dc9a','#e3b860','#fff3cf','#c99a3c','#ffffff'];
  for(let i=0;i<n;i++){ const a=Math.random()*Math.PI*2, sp=(2+Math.random()*6)*power;
    parts.push({x,y,vx:Math.cos(a)*sp,vy:Math.sin(a)*sp-3*power,life:1,dec:.008+Math.random()*.012,s:2+Math.random()*4,c:cols[i%cols.length],rot:Math.random()*6,vr:(Math.random()-.5)*.3,shape:Math.random()<.35?'star':(Math.random()<.5?'rect':'dot')}); }
  if(!raf) loop();
}
function star(x,y,r){ cx.beginPath(); for(let i=0;i<8;i++){const rr=i%2?r*.4:r, a=i*Math.PI/4; cx.lineTo(x+Math.cos(a)*rr,y+Math.sin(a)*rr);} cx.closePath(); cx.fill(); }
function loop(){
  cx.clearRect(0,0,innerWidth,innerHeight);
  parts=parts.filter(p=>p.life>0);
  for(const p of parts){ p.vy+=.12; p.vx*=.99; p.x+=p.vx; p.y+=p.vy; p.rot+=p.vr; p.life-=p.dec;
    cx.globalAlpha=Math.max(0,p.life); cx.fillStyle=p.c;
    if(p.shape==='star'){ cx.shadowColor='#fff3cf'; cx.shadowBlur=8; star(p.x,p.y,p.s*1.6); cx.shadowBlur=0; }
    else if(p.shape==='rect'){ cx.save(); cx.translate(p.x,p.y); cx.rotate(p.rot); cx.fillRect(-p.s,-p.s/2,p.s*2,p.s); cx.restore(); }
    else { cx.beginPath(); cx.arc(p.x,p.y,p.s/1.5,0,7); cx.fill(); } }
  cx.globalAlpha=1;
  raf = parts.length? requestAnimationFrame(loop) : (cx.clearRect(0,0,innerWidth,innerHeight), null);
}
function flash(){ const f=$('flash'); f.classList.remove('on'); void f.offsetWidth; f.classList.add('on'); }
function floatPts(el,text){ const r=el.getBoundingClientRect(); const d=document.createElement('div'); d.className='float'; d.textContent=text;
  d.style.left=(r.left+r.width/2)+'px'; d.style.top=(r.top)+'px'; document.body.appendChild(d); setTimeout(()=>d.remove(),1200); }
function toast(t){ const el=$('toast'); el.textContent=t; el.classList.add('on'); clearTimeout(el._t); el._t=setTimeout(()=>el.classList.remove('on'),1800); }

/* ---------- shelf ---------- */
const spines=[];
function buildShelf(){
  for(let b=0;b<66;b++){
    const n=COUNTS[b].length, w=Math.round(15+3.4*Math.log2(n+1)), h=46+((b*37)%17);
    const slot=document.createElement('div'); slot.className='slotb';
    const s=document.createElement('button'); s.className='spine'; s.style.width=w+'px'; s.style.height=h+'px';
    s.style.backgroundColor=genreOf(b).c; s.textContent=ABBR[b]; s.setAttribute('aria-label',BOOKS[b]);
    s.onclick=()=>chooseBook(b);
    slot.appendChild(s); (b<39?$('shelfOT'):$('shelfNT')).appendChild(slot); spines[b]=s;
  }
  $('legend').innerHTML=GENRES.map(g=>`<span><b style="background:${g.c}"></b>${g.n}</span>`).join('');
}

/* ---------- picking a book / chapter / verse ---------- */
let guess={b:null,c:null,v:null}, locked=false;
function updateReadout(){
  const sb=$('slotB'), sc=$('slotC'), sv=$('slotV');
  sb.textContent = guess.b!=null?BOOKS[guess.b]:'Book'; sb.classList.toggle('set',guess.b!=null);
  sc.textContent = guess.c??'Ch'; sc.classList.toggle('set',guess.c!=null);
  sv.textContent = guess.v??'Vs'; sv.classList.toggle('set',guess.v!=null);
  sb.classList.toggle('active',guess.b==null); sc.classList.toggle('active',guess.b!=null&&guess.c==null); sv.classList.toggle('active',guess.c!=null&&guess.v==null);
  $('go').disabled = !(guess.b!=null&&guess.c!=null&&guess.v!=null);
  $('hint').textContent = guess.b==null?'Tap the book on the shelf where you think this verse lives.'
    : guess.c==null?`${BOOKS[guess.b]} it is. Now pick a chapter.` : guess.v==null?'Now pick the verse.' : 'Locked in? Tap a slot to change it.';
}
function chooseBook(b){
  if(locked) return; SFX.tap(); buzz(8);
  guess={b,c:null,v:null};
  spines.forEach((s,i)=>s.classList.toggle('sel',i===b));
  const n=COUNTS[b].length;
  $('chInfo').textContent=`${BOOKS[b]} has ${n} chapter${n>1?'s':''}`;
  $('gridC').innerHTML=''; for(let i=1;i<=n;i++){ const x=document.createElement('button'); x.className='num'; x.textContent=i; x.onclick=()=>chooseCh(i); $('gridC').appendChild(x); }
  $('sheetV').classList.remove('show'); $('sheetC').classList.add('show');
  if(n===1) chooseCh(1); else $('sheetC').scrollIntoView({behavior:'smooth',block:'nearest'});
  updateReadout();
}
function chooseCh(c){
  if(locked) return; SFX.tap(); guess.c=c; guess.v=null;
  [...$('gridC').children].forEach((x,i)=>x.classList.toggle('sel',i+1===c));
  const n=COUNTS[guess.b][c-1];
  $('vsInfo').textContent=`${ABBR[guess.b]} ${c} has ${n} verses`;
  $('gridV').innerHTML=''; for(let i=1;i<=n;i++){ const x=document.createElement('button'); x.className='num'; x.textContent=i; x.onclick=()=>chooseV(i); $('gridV').appendChild(x); }
  $('sheetV').classList.add('show'); $('sheetV').scrollIntoView({behavior:'smooth',block:'nearest'});
  updateReadout();
}
function chooseV(v){
  if(locked) return; SFX.tap(); guess.v=v;
  [...$('gridV').children].forEach((x,i)=>x.classList.toggle('sel',i+1===v));
  updateReadout(); $('go').scrollIntoView({behavior:'smooth',block:'nearest'});
}
$('slotB').onclick=()=>{ if(!locked){ $('shelfwrap').scrollIntoView({behavior:'smooth',block:'center'}); } };
$('slotC').onclick=()=>{ if(!locked&&guess.b!=null){ $('sheetC').classList.add('show'); $('sheetC').scrollIntoView({behavior:'smooth',block:'nearest'}); } };
$('slotV').onclick=()=>{ if(!locked&&guess.c!=null){ $('sheetV').classList.add('show'); $('sheetV').scrollIntoView({behavior:'smooth',block:'nearest'}); } };

/* ---------- FUMS (required by API.Bible) ---------- */
const fumsSent=new Set();
function trackFums(tok){ if(!tok||fumsSent.has(tok))return; fumsSent.add(tok); try{ window.fums&&window.fums('trackView',tok); }catch(e){} }

const ref=(b,c,v)=>`${BOOKS[b]==='Psalms'?'Psalm':BOOKS[b]} ${c}:${v}`;
function countUp(el,to,dur,fmt,from=0){ const t0=performance.now(); const f=t=>{ const k=Math.min(1,(t-t0)/dur), e=1-Math.pow(1-k,3); el.innerHTML=fmt(Math.round(from+(to-from)*e)); if(k<1)requestAnimationFrame(f); }; requestAnimationFrame(f); }
async function shareOrCopy(text){
  if(navigator.share && /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent)){ try{ await navigator.share({text}); return; }catch(e){ if(e.name==='AbortError')return; } }
  try{ await navigator.clipboard.writeText(text); toast('Copied! Paste it into a text 📋'); }
  catch(e){ const ta=document.createElement('textarea'); ta.value=text; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove(); toast('Copied! Paste it into a text 📋'); }
}
function openM(id){ $(id).classList.add('show'); }
$('btnSound').onclick=()=>{ soundOn=!soundOn; LS.set('cv_sound',soundOn); drawSoundIcon(); if(soundOn)SFX.good(); };
if('serviceWorker' in navigator && location.protocol==='https:') navigator.serviceWorker.register('sw.js').catch(()=>{});

/* ---------- Bible versions ---------- */
// KJV is public domain and built in. The others come through the Worker (see worker.js),
// which falls back to "no_key" if a version's API key hasn't been added yet.
const VERSIONS = [
  {id:'NIV',  name:'New International Version', notice:'Scripture quotations taken from The Holy Bible, New International Version® NIV®. Copyright © 1973, 1978, 1984, 2011 by Biblica, Inc.™ Used by permission. All rights reserved worldwide.'},
  {id:'ESV',  name:'English Standard Version', notice:'Scripture quotations are from the ESV® Bible (The Holy Bible, English Standard Version®), © 2001 by Crossway, a publishing ministry of Good News Publishers. Used by permission. All rights reserved.', link:['https://www.esv.org','esv.org']},
  {id:'NKJV', name:'New King James Version', notice:'Scripture taken from the New King James Version®. Copyright © 1982 by Thomas Nelson. Used by permission. All rights reserved.'},
  {id:'NLT',  name:'New Living Translation', notice:'Scripture quotations are taken from the Holy Bible, New Living Translation, copyright © 1996, 2004, 2015 by Tyndale House Foundation. Used by permission of Tyndale House Publishers, Carol Stream, Illinois 60188. All rights reserved.'},
  {id:'CSB',  name:'Christian Standard Bible', notice:'Scripture quotations marked CSB have been taken from the Christian Standard Bible®, Copyright © 2017 by Holman Bible Publishers. Used by permission. Christian Standard Bible® and CSB® are federally registered trademarks of Holman Bible Publishers.'},
  {id:'KJV',  name:'King James Version', notice:'Scripture from the King James Version (public domain).'},
];
const verInfo = id => VERSIONS.find(v=>v.id===id) || VERSIONS[VERSIONS.length-1];
let TR = LS.get('cv_tr','NIV'); if(!VERSIONS.some(v=>v.id===TR)) TR='NIV';
const esc = s => String(s).replace(/[&<>"]/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[ch]));

// Remove a chapter label ("Psalm 91") or psalm title that some versions put at the start of a verse.
function stripLabels(text, q){
  let t=String(text||'');
  const nm=BOOKS[q.b], names=[nm, nm.replace(/s$/,''), ABBR[q.b]].map(s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'));
  t=t.replace(new RegExp('^\\s*(?:'+names.join('|')+')\\.?\\s*'+q.c+'(?::\\d+)?\\b[\\s.:]*','i'),'');
  const SUP=/^\s*(?:(?:for the (?:director|choir ?director|chief musician|music director|leader)[^.]*\.)|(?:(?:a )?(?:psalm|song|prayer|maskil|miktam|shiggaion|contemplation|michtam)(?: of| by| for)?[^.]{0,80}\.)|(?:of (?:david|asaph|solomon|moses|heman|ethan|the sons of korah)[^.]*\.))\s*/i;
  if(q.b===18&&q.v<=2) for(let i=0;i<3&&SUP.test(t);i++) t=t.replace(SUP,'');
  return t.trim();
}

// Fetch one game verse in the chosen version; falls back to the built-in KJV text.
const _vcache={};
function fetchVerseText(q, kjvText, tr=TR){
  const k=`${tr}:${q.b}:${q.c}:${q.v}`;
  if(tr==='KJV') return Promise.resolve({t:kjvText,tr:'KJV',fums:null});
  if(!_vcache[k]) _vcache[k]=(async()=>{
    try{
      const ctl=new AbortController(), to=setTimeout(()=>ctl.abort(),6000);
      const r=await fetch(`/api/verse?b=${q.b}&c=${q.c}&v=${q.v}&t=${tr}`,{signal:ctl.signal}); clearTimeout(to);
      if(!r.ok) throw 0; const j=await r.json(); if(!j.text) throw 0;
      return {t:stripLabels(j.text,q)||kjvText,tr,fums:j.fumsToken||null};
    }catch(e){ delete _vcache[k]; return tr!=='NKJV' ? fetchVerseText(q,kjvText,'NKJV') : {t:kjvText,tr:'KJV',fums:null}; }
  })();
  return _vcache[k];
}

let _warned={};
// Shows which version is on screen; warns once if the chosen one wasn't available.
function showVersion(shownTr){
  const v=verInfo(shownTr);
  const el=$('tlabel'); if(el){ el.innerHTML=`${esc(v.name)} (${v.id}) <span class="trchg">Change ▾</span>`; el.classList.add('trbtn'); }
  if(shownTr!==TR && !_warned[TR]){ _warned[TR]=1; toast(`${TR} isn't available right now. Showing ${shownTr}.`); }
  const f=$('foot');
  if(f) f.innerHTML=`<div class="credit">Created by <b>Nathan Wigginton</b></div>${esc(v.notice)}${v.link?` <a href="${v.link[0]}" target="_blank" rel="noopener">${v.link[1]}</a>`:''}`;
}

function buildVersionPicker(){
  const m=document.createElement('div'); m.className='modal'; m.id='mTr';
  m.innerHTML=`<div class="mbox"><button class="close" data-close>&times;</button><h2>Bible version</h2>
    <div class="trlist">${VERSIONS.map(v=>`<button class="tropt" data-tr="${v.id}"><b>${v.id}</b><span>${esc(v.name)}</span></button>`).join('')}</div>
    <p style="color:var(--muted);font-size:12.5px">Your choice is saved on this device. It changes the wording only. The verses and scoring stay the same.</p></div>`;
  document.body.appendChild(m);
  m.addEventListener('click',e=>{
    const b=e.target.closest('.tropt');
    if(b){ TR=b.dataset.tr; LS.set('cv_tr',TR); _warned={}; m.classList.remove('show'); SFX.tap(); markVersion(); if(window.onVersionChange) window.onVersionChange(TR); return; }
    if(e.target===m||e.target.hasAttribute('data-close')) m.classList.remove('show');
  });
  const markVersion=()=>m.querySelectorAll('.tropt').forEach(b=>b.classList.toggle('on',b.dataset.tr===TR));
  markVersion();
  const open=()=>{ markVersion(); m.classList.add('show'); };
  if($('tlabel')) $('tlabel').onclick=open;
  if($('btnVer')) $('btnVer').onclick=open;
}
buildVersionPicker();
