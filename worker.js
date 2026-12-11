// WhereInTheWord — Cloudflare Worker
// Serves the static site from /public plus two API routes:
//   GET /api/day?d=<puzzle>&t=<version>     -> that day's five verses
//   GET /api/verse?b=&c=&v=&t=<version>      -> one game verse (Trial by Fire)
// Versions: NKJV, NIV, CSB (API.Bible), ESV (Crossway ESV API), NLT (Tyndale NLT API).
// KJV is public domain and served from the page itself.
// Keys live in Worker secrets and never reach browsers:
//   API_BIBLE_KEY, ESV_API_KEY, NLT_API_KEY
import POOLS from './pools.json';

const USFM = ["GEN","EXO","LEV","NUM","DEU","JOS","JDG","RUT","1SA","2SA","1KI","2KI","1CH","2CH","EZR","NEH","EST","JOB","PSA","PRO","ECC","SNG","ISA","JER","LAM","EZK","DAN","HOS","JOL","AMO","OBA","JON","MIC","NAM","HAB","ZEP","HAG","ZEC","MAL","MAT","MRK","LUK","JHN","ACT","ROM","1CO","2CO","GAL","EPH","PHP","COL","1TH","2TH","1TI","2TI","TIT","PHM","HEB","JAS","1PE","2PE","1JN","2JN","3JN","JUD","REV"];
const API = 'https://rest.api.bible/v1';
const EPOCH = Date.UTC(2026, 10, 7);

// --- must match pickDay() in public/index.html ---
function rng(seed){ return ()=>{ seed|=0; seed=seed+0x6D2B79F5|0; let t=Math.imul(seed^seed>>>15,1|seed); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; }; }
function permFor(tier,cycle,n){ const r=rng(tier*7919+cycle*104729+20261107); const a=[...Array(n).keys()]; for(let i=n-1;i>0;i--){const j=Math.floor(r()*(i+1));[a[i],a[j]]=[a[j],a[i]];} return a; }
function pickDay(p){
  const used=new Set(), out=[];
  POOLS.forEach((pool,t)=>{
    const n=pool.length, cycle=Math.floor((p-1)/n), pos=(p-1)%n;
    for(let j=0;j<8;j++){
      const v=pool[permFor(t,cycle+j*977,n)[pos]], key=v[0]+':'+v[1];
      if(!used.has(key)||j===7){ used.add(key); out.push({b:v[0],c:v[1],v:v[2],tier:t}); break; }
    }
  });
  return out;
}

const json = (obj, status=200, extra={}) => new Response(JSON.stringify(obj), {status, headers:{'content-type':'application/json; charset=utf-8', ...extra}});

const VERSIONS = {
  NKJV: {src:'apibible'}, NIV: {src:'apibible'}, CSB: {src:'apibible'},
  ESV: {src:'esv'}, NLT: {src:'nlt'},
};
const OSIS = ["Gen","Exod","Lev","Num","Deut","Josh","Judg","Ruth","1Sam","2Sam","1Kgs","2Kgs","1Chr","2Chr","Ezra","Neh","Esth","Job","Ps","Prov","Eccl","Song","Isa","Jer","Lam","Ezek","Dan","Hos","Joel","Amos","Obad","Jonah","Mic","Nah","Hab","Zeph","Hag","Zech","Mal","Matt","Mark","Luke","John","Acts","Rom","1Cor","2Cor","Gal","Eph","Phil","Col","1Thess","2Thess","1Tim","2Tim","Titus","Phlm","Heb","Jas","1Pet","2Pet","1John","2John","3John","Jude","Rev"];
const NAMES = ["Genesis","Exodus","Leviticus","Numbers","Deuteronomy","Joshua","Judges","Ruth","1 Samuel","2 Samuel","1 Kings","2 Kings","1 Chronicles","2 Chronicles","Ezra","Nehemiah","Esther","Job","Psalms","Proverbs","Ecclesiastes","Song of Solomon","Isaiah","Jeremiah","Lamentations","Ezekiel","Daniel","Hosea","Joel","Amos","Obadiah","Jonah","Micah","Nahum","Habakkuk","Zephaniah","Haggai","Zechariah","Malachi","Matthew","Mark","Luke","John","Acts","Romans","1 Corinthians","2 Corinthians","Galatians","Ephesians","Philippians","Colossians","1 Thessalonians","2 Thessalonians","1 Timothy","2 Timothy","Titus","Philemon","Hebrews","James","1 Peter","2 Peter","1 John","2 John","3 John","Jude","Revelation"];

// Some versions slip a chapter label ("Psalm 91") or a psalm title onto the first verse.
// That gives the answer away, so strip it (also fixes verses already in storage).
const reEsc = s => s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const SUPERSCRIPTION = /^\s*(?:(?:for the (?:director|choir ?director|chief musician|music director|leader)[^.]*\.)|(?:(?:a )?(?:psalm|song|prayer|maskil|miktam|shiggaion|contemplation|michtam)(?: of| by| for)?[^.]{0,80}\.)|(?:of (?:david|asaph|solomon|moses|heman|ethan|the sons of korah)[^.]*\.))\s*/i;
function stripLabels(text, q){
  let t = String(text||'');
  const names = [NAMES[q.b], NAMES[q.b].replace(/s$/,''), OSIS[q.b], USFM[q.b]];
  const label = new RegExp('^\\s*(?:' + names.map(reEsc).join('|') + ')\\.?\\s*' + q.c + '(?::\\d+)?\\b[\\s.:]*', 'i');
  t = t.replace(label, '');
  if (q.b === 18 && q.v <= 2) { for (let i = 0; i < 3 && SUPERSCRIPTION.test(t); i++) t = t.replace(SUPERSCRIPTION, ''); }
  return t.trim();
}

function keyFor(env, t){ const src=VERSIONS[t].src; return src==='apibible'?env.API_BIBLE_KEY:src==='esv'?env.ESV_API_KEY:env.NLT_API_KEY; }

// API.Bible: find the bibleId for an abbreviation among the Bibles this key can use.
// Cache helpers: a cache problem must never break a request (or cause repeat API calls).
async function kvGet(env, k, type){ try { return env.VERSES ? await env.VERSES.get(k, type) : null; } catch(e){ return null; } }
async function kvPut(env, k, v, ttl){ try { if (env.VERSES) await env.VERSES.put(k, v, {expirationTtl: ttl}); } catch(e){} }

async function bibleId(env, t){
  const override = env['BIBLE_ID_'+t] || (t==='NKJV' && env.BIBLE_ID);
  if (override) return override;
  const kvKey = `bibleid:${t}`;
  if (env.VERSES) {
    const hit = await kvGet(env, kvKey);
    if (hit === 'MISSING') throw new Error(`${t} is not enabled for this API.Bible key`);
    if (hit) return hit;
  }
  const r = await fetch(`${API}/bibles?language=eng`, {headers:{'api-key':env.API_BIBLE_KEY}});
  if (!r.ok) throw new Error('bibles lookup '+r.status);
  const list = (await r.json()).data || [];
  const up = s => String(s||'').toUpperCase().replace(/[^A-Z]/g,'');
  const b = list.find(x => up(x.abbreviation)===t || up(x.abbreviationLocal)===t)
         || list.find(x => up(x.abbreviation).startsWith(t) || up(x.abbreviationLocal).startsWith(t));
  if (!b) {
    // Remember the miss so we don't spend an API call asking again on every request.
    await kvPut(env, kvKey, 'MISSING', 60*60*6);
    throw new Error(`${t} is not enabled for this API.Bible key`);
  }
  await kvPut(env, kvKey, b.id, 60*60*24*7);
  return b.id;
}

const decode = s => s.replace(/&nbsp;/g,' ').replace(/&#(\d+);/g,(m,n)=>String.fromCharCode(+n)).replace(/&quot;/g,'"').replace(/&#39;|&apos;/g,"'").replace(/&ldquo;|&rdquo;/g,'"').replace(/&lsquo;|&rsquo;/g,"'").replace(/&mdash;/g,'—').replace(/&ndash;/g,'–').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&');
function clean(s){ return String(s||'').replace(/[\u00b6]/g,'').replace(/^\s*\[?\d+\]?\s*/,'').replace(/\s+/g,' ').trim(); }

async function fetchApiBible(env, t, q){
  const id = await bibleId(env, t);
  const vid = `${USFM[q.b]}.${q.c}.${q.v}`;
  const r = await fetch(`${API}/bibles/${id}/verses/${vid}?content-type=text&include-notes=false&include-titles=false&include-chapter-numbers=false&include-verse-numbers=false&fums-version=3`, {headers:{'api-key':env.API_BIBLE_KEY}});
  if (!r.ok) throw new Error(`${t} ${vid} ${r.status}`);
  const j = await r.json();
  return {text: clean(j.data?.content), copyright: j.data?.copyright || '', fumsToken: j.meta?.fumsToken || null};
}

async function fetchEsv(env, q){
  const ref = encodeURIComponent(`${NAMES[q.b]} ${q.c}:${q.v}`);
  const r = await fetch(`https://api.esv.org/v3/passage/text/?q=${ref}&include-passage-references=false&include-verse-numbers=false&include-first-verse-numbers=false&include-footnotes=false&include-footnote-body=false&include-headings=false&include-short-copyright=false&include-selahs=true&indent-paragraphs=0&indent-poetry=false`, {headers:{'Authorization':'Token '+env.ESV_API_KEY}});
  if (!r.ok) throw new Error(`ESV ${r.status}`);
  const j = await r.json();
  return {text: clean((j.passages||[])[0]), copyright: 'ESV', fumsToken: null};
}

function nltText(html){
  let h = String(html||'');
  h = h.replace(/<h[1-6][\s\S]*?<\/h[1-6]>/gi,' ')                       // headings
       .replace(/<span class="tn"[\s\S]*?<\/span>/gi,' ')                // translator notes
       .replace(/<a class="a-tn"[\s\S]*?<\/a>/gi,' ')                    // note markers
       .replace(/<span class="vn"[\s\S]*?<\/span>/gi,' ')                // verse numbers
       .replace(/<[^>]+>/g,' ');
  return clean(decode(h)).replace(/\s+([,.;:!?])/g,'$1');
}
async function fetchNlt(env, q){
  const ref = `${OSIS[q.b]}.${q.c}.${q.v}`;
  const r = await fetch(`https://api.nlt.to/api/passages?ref=${encodeURIComponent(ref)}&version=NLT&key=${encodeURIComponent(env.NLT_API_KEY)}`);
  if (!r.ok) throw new Error(`NLT ${r.status}`);
  const text = nltText(await r.text());
  return {text, copyright: 'NLT', fumsToken: null};
}

const DAY = 60*60*24;
const TTL = {apibible: DAY*28, nlt: DAY*28, esv: DAY}; // ESV: Crossway allows at most 500 cached verses

async function getVerse(env, t, q){
  const src = VERSIONS[t].src;
  const kvKey = `v2:${t}:${q.b}:${q.c}:${q.v}`;
  const hit = await kvGet(env, kvKey, 'json'); if (hit) return {...hit, text: stripLabels(hit.text, q)};
  const out = src==='apibible' ? await fetchApiBible(env, t, q) : src==='esv' ? await fetchEsv(env, q) : await fetchNlt(env, q);
  out.text = stripLabels(out.text, q);
  if (!out.text) throw new Error(`${t} returned no text`);
  if (env.VERSES) {
    let ok = true;
    if (src==='esv') { // keep well under Crossway's 500-verse cache limit
      const ck = `esvcount:${new Date().toISOString().slice(0,10)}`;
      const n = parseInt(await kvGet(env, ck) || '0', 10);
      if (n >= 400) ok = false; else await kvPut(env, ck, String(n+1), DAY*2);
    }
    if (ok) await kvPut(env, kvKey, JSON.stringify(out), TTL[src]);
  }
  return out;
}

// Only verses from the game's pools can be requested (protects the API quotas).
const ALLOWED = new Set(POOLS.flat().map(v => v.join(':')));

function pickVersion(url){
  const t = (url.searchParams.get('t') || 'NKJV').toUpperCase();
  return VERSIONS[t] ? t : null;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api/day' || url.pathname === '/api/verse') {
      const t = pickVersion(url);
      if (!t) return json({error:'bad_version'}, 400);
      if (!keyFor(env, t)) return json({error:'no_key', translation:t}, 503);
      try {
        if (url.pathname === '/api/day') {
          const d = parseInt(url.searchParams.get('d'), 10);
          const utcNum = Math.floor((Date.now() - EPOCH) / 864e5) + 1;
          if (!(d >= 1 && d >= utcNum - 1 && d <= utcNum + 1)) return json({error:'bad_day'}, 400);
          const picks = pickDay(d);
          const verses = await Promise.all(picks.map(q => getVerse(env, t, q).then(x => ({...q, ...x}))));
          return json({puzzle:d, translation:t, verses}, 200, {'cache-control':'public, max-age=600'});
        }
        const q = {b:+url.searchParams.get('b'), c:+url.searchParams.get('c'), v:+url.searchParams.get('v')};
        if (!ALLOWED.has(`${q.b}:${q.c}:${q.v}`)) return json({error:'not_in_game'}, 400);
        const x = await getVerse(env, t, q);
        return json({...q, translation:t, ...x}, 200, {'cache-control':'public, max-age=3600'});
      } catch (e) {
        return json({error:'upstream', translation:t, detail:String(e.message||e)}, 502);
      }
    }
    return env.ASSETS.fetch(request);
  }
};
