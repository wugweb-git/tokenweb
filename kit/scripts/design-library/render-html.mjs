// Renders the model as one self-contained, accessible HTML file in a documentation layout:
// top bar · sidebar tree (token sets by category / layer / component / brand, styles, components …) ·
// content column · "On this page" outline. Token pages follow Preview → Signature → Properties → Description → Definitions.
//
// No CSS to write. Pages are data:
//   - markdown pages: design-library.docs.json "pages", or .md files in docs/design-library/
//   - generated pages: push { id, group, title, blocks: (model) => [block, ...] } to EXTRA_PAGES
// Block types: md · note · h · stats · chips · table · html. See renderBlock().
import { esc, toCssColor } from './util.mjs';
import { mdToHtml, slug } from './docs.mjs';

// Data map: which sources this repo's library was built from.
function dataMapPage(m) {
  const S = m.meta.sources || [], found = S.filter((x) => x.files), none = S.filter((x) => !x.files);
  const n = (v) => (v ? String(v) : '<span class="dim">0</span>');
  return [
    { type: 'note', text: `Everything in this library is read from the code on each run; nothing is typed in by hand. ${m.meta.filesScanned} files were scanned (${m.meta.fileSource === 'git' ? "git's file list, so ignored folders are skipped" : 'folder walk'}). Tokens are counted where they are defined, components where they live.` },
    { type: 'stats', items: [[found.length, 'Sources found'], [found.reduce((a, x) => a + x.files, 0), 'Files read'], [found.reduce((a, x) => a + x.tokens, 0), 'Tokens'], [found.reduce((a, x) => a + x.components, 0), 'Components']] },
    { type: 'h', text: 'Sources found', count: found.length, id: 'found' },
    found.length ? { type: 'table', id: 'data-map', caption: 'Sources read in this repo', columns: ['Source', 'Files', 'Tokens', 'Components', 'Examples'],
      rows: found.map((x) => ({ id: 'src-' + x.id, cells: [`<b>${esc(x.title)}</b>`, String(x.files), n(x.tokens), n(x.components), x.sample.map((f) => `<code>${esc(f)}</code>`).join('<br>') + (x.files > x.sample.length ? `<div class="dim">and ${x.files - x.sample.length} more</div>` : '')] })) } : { type: 'note', text: 'No sources were found.' },
    { type: 'h', text: 'Not found in this repo', count: none.length, id: 'not-found' },
    { type: 'html', html: none.length ? `<p class="dim">${none.map((x) => esc(x.title)).join(' · ')}</p>` : '<p class="dim">Every kind of source the scanner reads is present.</p>' },
  ];
}

export const EXTRA_PAGES = [
  // { id: 'my-page', group: 'Docs', title: 'My page', blocks: (m) => [{ type: 'md', text: '# Hello' }] },
];
// Large repo mode (more than LARGE tokens): detail pages only for semantic and component tokens plus the most used
// primitives (up to MAX_TOKEN_PAGES), compact rows on pages that repeat tokens, and the mapping table capped.
const MAX_TOKEN_PAGES = 1500, LARGE = 2000, COMPACT_ROWS = 1500, PAGE_ROWS = 2500;
// In large repos a page shows at most `cap` tokens, most used first, and says so.
const capList = (X, list, cap) => (X.large && list.length > cap ? { list: [...list].sort((a, b) => (b.score ?? 0) - (a.score ?? 0)).slice(0, cap), note: { type: 'note', html: `Large repo: showing the ${cap} most used of ${list.length} tokens. The full set is in <code>design-library.json</code> and <code>tokens.dtcg.json</code>.` } } : { list, note: null });

/* ============================================================== stylesheet (fixed) */
// Contrast: every text colour below is at least 4.5:1 on its background in both themes.
const CSS = `
:root{color-scheme:light;--bg:#fff;--bg2:#f6f6f7;--bg3:#ececf1;--ink:#1b1b1f;--mute:#5a5a63;--line:#dcdce0;--acc:#5b3fd6;--acc-bg:#efecfd;--type:#5b3fd6;--bar1:#7b6cf6;--bar2:#5a4fcf;--ok:#1d6b35;--warn:#8a5300;--bad:#b3261e;--focus:#5b3fd6;
--font:system-ui,-apple-system,"Segoe UI",Arial,"Helvetica Neue",sans-serif;--mono:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace}
:root[data-theme=dark]{color-scheme:dark;--bg:#1b1b1f;--bg2:#202127;--bg3:#2b2b33;--ink:#ececf0;--mute:#a8a8b3;--line:#34343c;--acc:#a69bff;--acc-bg:#2c2847;--type:#b3aaff;--bar1:#7b6cf6;--bar2:#5a4fcf;--ok:#73d08f;--warn:#f0b354;--bad:#ff8a80;--focus:#a69bff}
@media (prefers-color-scheme:dark){:root:not([data-theme=light]){color-scheme:dark;--bg:#1b1b1f;--bg2:#202127;--bg3:#2b2b33;--ink:#ececf0;--mute:#a8a8b3;--line:#34343c;--acc:#a69bff;--acc-bg:#2c2847;--type:#b3aaff;--ok:#73d08f;--warn:#f0b354;--bad:#ff8a80;--focus:#a69bff}}
*{box-sizing:border-box}html{scroll-padding-top:72px}body{margin:0;font:15px/1.6 var(--font);color:var(--ink);background:var(--bg)}
a{color:var(--acc)}a:hover{text-decoration:underline}:focus-visible{outline:2px solid var(--focus);outline-offset:2px;border-radius:3px}
code,.mono{font-family:var(--mono);font-size:.86em}code{background:var(--acc-bg);color:var(--acc);padding:.1em .4em;border-radius:4px}
.skip{position:absolute;left:-999px;top:8px;background:var(--acc);color:#fff;padding:8px 12px;border-radius:6px;z-index:9}.skip:focus{left:8px}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
header.top{position:sticky;top:0;z-index:5;height:56px;display:flex;align-items:center;gap:20px;padding:0 24px;background:var(--bg);border-bottom:1px solid var(--line)}
header.top .logo{font-weight:700;font-size:16px;color:var(--ink);text-decoration:none;white-space:nowrap}header.top .logo small{font-weight:400;color:var(--mute);margin-left:6px}
.search{display:flex;align-items:center;gap:8px;background:var(--bg2);border:1px solid var(--line);border-radius:8px;padding:0 10px;height:36px;min-width:260px}.search input{border:0;background:transparent;color:var(--ink);font:inherit;width:100%;outline:none}
.search kbd{font:11px var(--mono);color:var(--mute);border:1px solid var(--line);border-radius:4px;padding:0 5px}.toplinks{margin-left:auto;display:flex;gap:18px;align-items:center}.toplinks a{color:var(--ink);text-decoration:none;font-weight:500}
.menu{display:none}.menu,.theme{border:1px solid var(--line);background:var(--bg2);color:var(--ink);border-radius:999px;padding:4px 12px;font:inherit;font-size:13px;cursor:pointer}
.layout{display:grid;grid-template-columns:300px minmax(0,1fr);min-height:calc(100vh - 56px)}
nav.side{position:sticky;top:56px;height:calc(100vh - 56px);overflow:auto;background:var(--bg2);border-right:1px solid var(--line);padding:16px 12px 60px}
.sec{margin:0 0 10px;border-bottom:1px solid var(--line);padding-bottom:10px}.sec>summary,.fold>summary{list-style:none;cursor:pointer;display:flex;align-items:center;gap:8px;border-radius:6px;padding:5px 8px}
.sec>summary::-webkit-details-marker,.fold>summary::-webkit-details-marker{display:none}.sec>summary{font-weight:600;color:var(--mute);font-size:13px;justify-content:space-between}
.sec>summary:after,.fold>summary:after{content:"";width:7px;height:7px;border-right:1.5px solid var(--mute);border-bottom:1.5px solid var(--mute);transform:rotate(-45deg);margin-left:auto;transition:transform .15s}
.sec[open]>summary:after,.fold[open]>summary:after{transform:rotate(45deg)}nav.side a,.fold>summary{display:flex;align-items:center;gap:8px;padding:4px 8px;border-radius:6px;color:var(--ink);text-decoration:none;font-size:14px}
nav.side a:hover,.fold>summary:hover{background:var(--bg3)}nav.side a[aria-current=page]{color:var(--acc);background:var(--acc-bg);font-weight:600}
.ico{width:16px;height:16px;flex:none;color:var(--mute)}.cnt{margin-left:auto;font:11px var(--mono);background:var(--bg3);border-radius:999px;padding:1px 7px;color:var(--mute)}
.tree{margin:2px 0 4px 16px;padding-left:10px;border-left:1px solid var(--line)}.tree a{font-family:var(--mono);font-size:13px}
.content{display:grid;grid-template-columns:minmax(0,1fr) 220px;gap:40px;padding:40px 48px 120px;max-width:1500px}
.page[hidden]{display:none}.page{min-width:0}.page.prose{max-width:760px}
.crumb{color:var(--mute);font-size:13px;margin:0 0 6px}h1{font-size:32px;line-height:1.2;margin:0 0 12px}h2{font-size:22px;margin:40px 0 14px;padding-bottom:8px;border-bottom:1px solid var(--line)}h3{font-size:16px;margin:24px 0 8px}
.lead{color:var(--mute);font-size:16px;margin:0 0 20px;max-width:760px}aside.toc{position:sticky;top:96px;align-self:start;font-size:13px}aside.toc b{display:block;margin:0 0 8px}
aside.toc a{display:block;color:var(--mute);text-decoration:none;padding:3px 0 3px 12px;border-left:1px solid var(--line)}aside.toc a:hover{color:var(--acc)}
.stats{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px;margin:0 0 16px}.stat{border:1px solid var(--line);border-radius:10px;padding:12px 14px}.stat b{display:block;font-size:22px}.stat span{color:var(--mute);font-size:13px}
.tools{display:flex;flex-wrap:wrap;gap:12px;align-items:end;margin:0 0 10px}.tools label{display:flex;flex-direction:column;gap:4px;font-size:13px;color:var(--mute)}
.tools input,.tools select{font:inherit;font-size:14px;color:var(--ink);background:var(--bg);border:1px solid var(--line);border-radius:8px;padding:7px 10px;min-width:240px}.tools input[aria-invalid=true]{border-color:var(--bad)}
.tools .msg{font-size:13px;color:var(--mute);min-height:1.2em}.tools .msg.err{color:var(--bad)}
.tw{border:1px solid var(--line);border-radius:10px;overflow:auto;max-height:80vh}.tw:focus-visible{outline-offset:-2px}table{border-collapse:separate;border-spacing:0;width:100%;font-size:14px}caption{text-align:left}
th{position:sticky;top:0;z-index:2;background:var(--bg2);text-align:left;font-size:12px;font-weight:600;color:var(--mute);padding:8px 12px;border-bottom:1px solid var(--line);white-space:nowrap}
td{padding:8px 12px;border-bottom:1px solid var(--line);vertical-align:top}tbody tr:last-child td{border-bottom:0}tr.grp th{position:static;background:var(--bg3);color:var(--ink);font-size:13px;text-align:left}tr.grp th small{font-weight:400;color:var(--mute);margin-left:8px}
.type{font-family:var(--mono);font-size:12.5px;color:var(--type)}.dim{color:var(--mute)}.ok{color:var(--ok)}.warn{color:var(--warn)}.bad{color:var(--bad)}
.pill{display:inline-flex;align-items:center;gap:5px;border:1px solid var(--line);border-radius:6px;padding:1px 7px;min-height:24px;font:12.5px var(--mono);color:var(--ink);text-decoration:none;margin:1px 3px 1px 0;white-space:nowrap;background:var(--bg)}a.pill:hover{border-color:var(--acc)}
.chip{display:inline-block;border:1px solid var(--line);border-radius:999px;padding:0 9px;font-size:12px;margin:1px 4px 1px 0;white-space:nowrap}.chip.on{border-color:var(--ok);color:var(--ok);font-weight:600}
.tier{font-size:11px;font-weight:700;letter-spacing:.03em;text-transform:uppercase;border:1px solid var(--line);border-radius:4px;padding:0 5px;white-space:nowrap}
.cell{display:flex;align-items:center;gap:8px;min-height:22px}.nm b{font-family:var(--mono);font-weight:600;font-size:13.5px}.nm div{font-family:var(--mono);font-size:12px;color:var(--mute)}
.card{border:1px solid var(--line);border-radius:12px;background:var(--bg2);padding:20px;margin:0 0 16px;overflow:auto}.cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:12px}
.sig{border:1px solid var(--line);border-radius:12px;padding:18px 20px;font:15px/1.7 var(--mono);overflow:auto;margin:0 0 8px;background:var(--bg)}.sig .k{color:var(--acc);font-weight:600}.sig .t{color:var(--type)}.sig .ar{color:var(--mute)}
.props{width:100%}.props td{border-bottom:1px solid var(--line);padding:10px 4px;vertical-align:top}.props td:first-child{white-space:nowrap;width:40%}.props td:first-child b{font-family:var(--mono);margin-right:8px}
details.hist{border:1px solid var(--line);border-radius:12px;margin:24px 0;background:var(--bg2)}details.hist>summary{cursor:pointer;padding:14px 18px;font-weight:600}details.hist>div{padding:0 18px 16px}
.pv{flex:none;position:relative;display:inline-block;width:22px;height:22px;border-radius:5px;border:1px solid var(--line);overflow:hidden;background:repeating-conic-gradient(var(--bg3) 0 25%,var(--bg) 0 50%) 0 0/8px 8px}.pv>i{position:absolute;inset:0}
.pv.lg{width:120px;height:120px;border-radius:12px}.pv-box{flex:none;width:22px;height:22px;border:1.5px solid var(--acc);background:var(--acc-bg)}.pv-bar{flex:none;height:10px;border-radius:3px;background:linear-gradient(var(--bar1),var(--bar2));min-width:2px;max-width:220px}
.pv-text{flex:none;line-height:1;min-width:26px}.pv-shadow{flex:none;width:30px;height:22px;border-radius:5px;background:var(--bg);margin:4px}.pv-line{flex:none;width:30px;background:var(--ink)}
.pv-blend{flex:none;position:relative;width:34px;height:22px}.pv-blend i{position:absolute;top:1px;width:20px;height:20px;border-radius:50%}.pv-blend i:first-child{left:0;background:#e11d48}.pv-blend i:last-child{left:12px;background:#2563eb}
button.pv-motion{flex:none;width:64px;height:16px;border-radius:8px;border:1px solid var(--line);background:var(--bg3);position:relative;cursor:pointer;padding:0}button.pv-motion i{position:absolute;left:2px;top:2px;width:10px;height:10px;border-radius:50%;background:var(--acc);transition:left var(--d,300ms) var(--e,ease)}button.pv-motion[aria-pressed=true] i{left:50px}
.chart{display:flex;align-items:flex-end;gap:10px;height:220px;padding:10px 4px 0;overflow-x:auto}.chart figure{margin:0;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;height:100%;min-width:48px;flex:1;max-width:110px}
.chart figure i{display:block;width:100%;border-radius:8px 8px 2px 2px;background:linear-gradient(var(--bar1),var(--bar2));min-height:3px}.chart figcaption{font:12px var(--mono);color:var(--mute);margin-top:8px;text-align:center;white-space:nowrap}
.strip{display:flex;border-radius:10px;overflow:hidden;border:1px solid var(--line)}.strip span{flex:1;min-height:56px;display:flex;align-items:flex-end;padding:6px;font:11px var(--mono)}
.kf{width:44px;height:44px;border-radius:8px;background:var(--acc);border:0;cursor:pointer}.sample{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:420px}
.do li::marker{content:"✓  ";color:var(--ok)}.dont li::marker{content:"✕  ";color:var(--bad)}.bar{height:8px;background:var(--bg3);border-radius:4px;overflow:hidden;min-width:120px;flex:1}.bar i{display:block;height:100%;background:var(--ok)}
.sev{font-size:11px;font-weight:700;text-transform:uppercase}.sev.error{color:var(--bad)}.sev.warning{color:var(--warn)}.sev.info{color:var(--mute)}.md{max-width:760px}.md pre{background:var(--bg2);border:1px solid var(--line);padding:12px;border-radius:8px;overflow:auto}.md pre code{background:none;color:inherit;padding:0}.md blockquote{border-left:3px solid var(--line);margin:0;padding:2px 14px;color:var(--mute)}.md img{max-width:100%}
@media (prefers-reduced-motion:reduce){*{transition:none!important;animation:none!important;scroll-behavior:auto!important}}
@media (max-width:1200px){.content{grid-template-columns:minmax(0,1fr)}aside.toc{display:none}}
@media (max-width:860px){header.top{height:auto;flex-wrap:wrap;gap:8px 12px;padding:10px 16px}.search{order:9;min-width:0;flex:1 1 100%}.menu{display:inline-block}.layout{grid-template-columns:1fr}nav.side{display:none;position:static;height:auto;max-height:70vh;border-right:0;border-bottom:1px solid var(--line)}body.menu-open nav.side{display:block}.content{padding:24px 16px 80px}.toplinks a{display:none}}
`;

const JS = `
const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const pages=$$('.page'),links=$$('nav.side a[href^="#/"]'),toc=$('aside.toc');
let theme=null;try{theme=localStorage.getItem('dl-theme')}catch(e){}if(theme)document.documentElement.dataset.theme=theme;
const tb=$('#theme');function syncTheme(){const d=document.documentElement.dataset.theme||(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light');tb.textContent=d==='dark'?'Light theme':'Dark theme';tb.setAttribute('aria-label','Switch to '+(d==='dark'?'light':'dark')+' theme')}
tb.onclick=()=>{const d=(document.documentElement.dataset.theme||(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'))==='dark'?'light':'dark';document.documentElement.dataset.theme=d;try{localStorage.setItem('dl-theme',d)}catch(e){}syncTheme()};syncTheme();
function go(){const h=decodeURIComponent(location.hash.slice(2)||'overview');const i=h.indexOf('/');const id=i<0?h:h.slice(0,i),anchor=i<0?'':h.slice(i+1);
let p=document.getElementById('p-'+id);if(!p){p=$('#p-overview');}
pages.forEach(x=>{x.hidden=x!==p});links.forEach(a=>{const on=a.getAttribute('href')==='#/'+id;on?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current')});
const l=links.find(a=>a.getAttribute('aria-current'));if(l){let d=l.closest('details');while(d){d.open=true;d=d.parentElement.closest('details')}}
const hs=$$('h2[id]',p);toc.innerHTML=hs.length?'<b>On this page</b>'+hs.map(x=>'<a href="#/'+id+'/'+x.id+'">'+x.textContent.replace(/\\s\\d+$/,'')+'</a>').join(''):'';
document.title=(p.dataset.title||'Design library')+' · Design library';
if(anchor){const t=p.querySelector('[id="'+CSS.escape(anchor)+'"]');if(t){t.scrollIntoView({block:'start'});t.setAttribute('tabindex','-1');t.focus({preventScroll:true})}}else{scrollTo(0,0);const h1=$('h1',p);if(h1&&document.activeElement&&document.activeElement.closest&&document.activeElement.closest('nav.side')){h1.setAttribute('tabindex','-1');h1.focus({preventScroll:true})}}}
addEventListener('hashchange',go);go();
const mb=$('#menu');function menu(o){document.body.classList.toggle('menu-open',o);mb.setAttribute('aria-expanded',o?'true':'false')}mb.onclick=()=>menu(!document.body.classList.contains('menu-open'));addEventListener('hashchange',()=>menu(false));
const q=$('#q');addEventListener('keydown',e=>{if((e.key==='k'&&(e.metaKey||e.ctrlKey))||(e.key==='/'&&!/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName))){e.preventDefault();q.focus()}});
q.oninput=()=>{const v=q.value.trim().toLowerCase().slice(0,80);if(v)menu(true);$$('nav.side a').forEach(a=>{a.hidden=!!v&&!a.textContent.toLowerCase().includes(v)});$$('nav.side details').forEach(d=>{if(v)d.open=true});$('#qmsg').textContent=v?$$('nav.side a').filter(a=>!a.hidden).length+' menu items match':''};
// grid filters: plain text, or key:value with key in tier, type, group, mode, kit, brand, status. Invalid keys are reported, not ignored.
const KEYS=['tier','type','group','mode','kit','brand','status','category'];
$$('[data-filter]').forEach(i=>{const t=document.getElementById(i.dataset.filter),msg=document.getElementById(i.id+'-msg');
i.oninput=()=>{const raw=i.value.slice(0,120);const parts=raw.trim().toLowerCase().split(/\\s+/).filter(Boolean);const bad=parts.filter(p=>p.includes(':')&&!KEYS.includes(p.split(':')[0]));
if(bad.length){i.setAttribute('aria-invalid','true');msg.className='msg err';msg.textContent='Unknown filter "'+bad[0].split(':')[0]+'". Use '+KEYS.join(', ')+', or plain text.';return}
i.removeAttribute('aria-invalid');let shown=0,total=0;
$$('tbody tr',t).forEach(r=>{if(r.classList.contains('grp'))return;total++;const ok=parts.every(p=>{if(p.includes(':')){const [k,v]=p.split(':');return (r.dataset[k]||'').toLowerCase().includes(v)}return r.textContent.toLowerCase().includes(p)});r.hidden=!ok;if(ok)shown++});
$$('tbody tr.grp',t).forEach(g=>{let n=g.nextElementSibling,any=false;while(n&&!n.classList.contains('grp')){if(!n.hidden)any=true;n=n.nextElementSibling}g.hidden=!any});
msg.className='msg';msg.textContent=parts.length?(shown?shown+' of '+total+' shown':'Nothing matches "'+raw.trim()+'". Clear the filter to see all '+total+'.'):''}});
// sort rows inside each group by a data attribute
$$('[data-sort]').forEach(s=>s.onchange=()=>{const t=document.getElementById(s.dataset.sort),key=s.value;$$('tbody',t).forEach(tb=>{const rows=[...tb.children];const segs=[];let cur=[];rows.forEach(r=>{if(r.classList.contains('grp')){if(cur.length||segs.length)segs.push(cur);segs.push([r]);cur=[]}else cur.push(r)});segs.push(cur);
const val=r=>{const v=r.dataset['s'+key];return v==null||v===''?null:isNaN(+v)?v:+v};
segs.forEach(sg=>{if(sg.length&&sg[0].classList.contains('grp'))return;sg.sort((a,b)=>{if(key==='order')return (+a.dataset.sorder)-(+b.dataset.sorder);const x=val(a),y=val(b);if(x==null)return 1;if(y==null)return -1;return typeof x==='number'&&typeof y==='number'?(key==='usage'||key==='share'||key==='chroma'?y-x:x-y):String(x).localeCompare(String(y))})});
tb.replaceChildren(...segs.flat())});$('#'+s.id+'-msg').textContent='Sorted by '+s.options[s.selectedIndex].text.toLowerCase()});
document.addEventListener('click',e=>{const mo=e.target.closest('button.pv-motion');if(mo)mo.setAttribute('aria-pressed',mo.getAttribute('aria-pressed')==='true'?'false':'true');const k=e.target.closest('button[data-anim]');if(k){k.style.animation='none';void k.offsetWidth;k.style.animation=k.dataset.anim}});
`;

/* ============================================================== helpers */
const short = (s, n = 60) => { s = String(s ?? ''); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
const tier = (t) => `<span class="tier">${esc(t)}</span>`;
const chips = (a, f = (x) => x) => (a || []).map((x) => `<span class="chip">${esc(f(x))}</span>`).join('');
const link = (href, text) => `<a href="#/${esc(href)}">${esc(text)}</a>`;
const md = (s, top = 2) => (s ? `<div class="md">${mdToHtml(s, top)}</div>` : '');
// A token set only gets a page when it has tokens; otherwise name it without a link that would land on Overview.
const setLink = (m, id, text) => (m.tokens.list.some((t) => t.collection === id) ? link('set-cat-' + id, text) : esc(text));
const cssVal = (v) => String(v ?? '').replace(/[<>"{};]/g, '');
const pxOf = (v) => { const m = String(v).trim().match(/^(-?[\d.]+)(px|rem|em|dp)?$/); return m ? +m[1] * (m[2] === 'rem' || m[2] === 'em' ? 16 : 1) : null; };
const MODE_ORDER = (a, b) => { const r = (m) => (m === 'default' ? 0 : m === 'light' ? 1 : m === 'dark' ? 2 : m === 'high-contrast' ? 3 : m.startsWith('kit:') ? 5 : 4); return r(a) - r(b) || a.localeCompare(b); };
const modeLabel = (m) => (m === 'default' ? 'Default' : m.startsWith('kit:') ? `Kit: ${m.slice(4)}` : m[0].toUpperCase() + m.slice(1));
const TYPE_LABEL = { reference: 'Alias', color: 'Color', gradient: 'Gradient', dimension: 'Dimension', viewport: 'Viewport', percentage: 'Percent', fluid: 'Fluid', duration: 'Time', easing: 'Easing', angle: 'Angle', ratio: 'Ratio', number: 'Number', integer: 'Integer', string: 'String', url: 'URL', keyword: 'Keyword', list: 'List', shadow: 'Shadow', transition: 'Transition', composite: 'Composite', boolean: 'Boolean', map: 'Map', function: 'Function', empty: 'Empty' };
const typeOf = (t) => `<span class="type">${esc(TYPE_LABEL[t] || t || '')}</span>`;
const ICON = {
  folder: '<svg class="ico" viewBox="0 0 16 16" aria-hidden="true"><path fill="currentColor" d="M1.5 3.5h4.2l1.4 1.5h7.4v7.5h-13z"/></svg>',
  token: '<svg class="ico" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="4.5" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>',
  page: '<svg class="ico" viewBox="0 0 16 16" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.4" d="M4 1.8h5.5L12.5 5v9.2H4z"/></svg>',
  check: '<svg class="ico" viewBox="0 0 16 16" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.6" d="M3 8.5l3 3 7-7"/></svg>',
  box: '<svg class="ico" viewBox="0 0 16 16" aria-hidden="true"><rect x="2.5" y="2.5" width="11" height="11" rx="2" fill="none" stroke="currentColor" stroke-width="1.4"/></svg>',
};

// Easing curve as a small SVG.
function easingSvg(v, size = 28) {
  const K = { ease: [0.25, 0.1, 0.25, 1], linear: [0, 0, 1, 1], 'ease-in': [0.42, 0, 1, 1], 'ease-out': [0, 0, 0.58, 1], 'ease-in-out': [0.42, 0, 0.58, 1] };
  const m = String(v).match(/cubic-bezier\(\s*([-\d.]+)\s*,\s*([-\d.]+)\s*,\s*([-\d.]+)\s*,\s*([-\d.]+)/); const p = m ? m.slice(1).map(Number) : K[String(v).trim()];
  if (!p) return '';
  const s = size, y = (n) => s - 3 - n * (s - 6), x = (n) => 3 + n * (s - 6);
  return `<svg width="${s}" height="${s}" viewBox="0 0 ${s} ${s}" aria-hidden="true" style="flex:none;overflow:visible"><rect x="1" y="1" width="${s - 2}" height="${s - 2}" rx="4" fill="none" stroke="var(--line)"/><path d="M${x(0)},${y(0)} C${x(p[0])},${y(p[1])} ${x(p[2])},${y(p[3])} ${x(1)},${y(1)}" fill="none" stroke="var(--acc)" stroke-width="2"/></svg>`;
}

// One preview per category / value type. Values come from data; the look is fixed. lg = token page.
export function preview(category, value, lg = false) {
  const v = String(value ?? '').trim(); if (!v || /var\(|\{/.test(v)) return '';
  const col = String(category).split('.')[0]; const c = toCssColor(v); const k = lg ? 4 : 1;
  if (col === 'color' || c) return c || /gradient\(/.test(v) ? `<span class="pv${lg ? ' lg' : ''}" aria-hidden="true"><i style="background:${cssVal(c || v)}"></i></span>` : '';
  if (category.startsWith('motion.easing')) return easingSvg(v, lg ? 120 : 28);
  if (/^motion\.(duration|delay|stagger)|^time\.|^accessibility\.reducedMotion/.test(category) && /m?s$/.test(v)) return `<button type="button" class="pv-motion" aria-pressed="false" style="--d:${cssVal(v)}" aria-label="Play a ${esc(v)} movement"><i></i></button>`;
  if (col === 'icon') {
    const ICO = (px, extra = '') => `<svg width="${px}" height="${px}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex:none;color:var(--acc)${extra}"><circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/></svg>`;
    if (category === 'icon.size' || category === 'icon.button') { const px = pxOf(v); return px ? (category === 'icon.button' ? `<span class="pv-box" aria-hidden="true" style="width:${Math.min(px, 64)}px;height:${Math.min(px, 64)}px;display:inline-flex;align-items:center;justify-content:center">${ICO(Math.min(px * 0.55, 36))}</span>` : ICO(Math.min(px, lg ? 96 : 32))) : ''; }
    if (category === 'icon.strokeWidth') { const n = parseFloat(v); return n ? ICO(lg ? 64 : 24).replace('stroke-width="2"', `stroke-width="${Math.min(4, n)}"`) : ''; }
    if (category === 'icon.gap') { const px = pxOf(v); return px != null ? `<span class="cell" aria-hidden="true" style="gap:${Math.min(px, 40)}px">${ICO(18)}<span>Label</span></span>` : ''; }
    if (category === 'icon.motion' && /deg|turn/.test(v)) return ICO(24, `;transform:rotate(${cssVal(v)})`);
    if (category === 'icon.motion' && /m?s$/.test(v)) return `<button type="button" class="pv-motion" aria-pressed="false" style="--d:${cssVal(v)}" aria-label="Play a ${esc(v)} icon movement"><i></i></button>`;
    if (category === 'icon.effect' && /^[\d.]+$/.test(v)) return ICO(24, `;opacity:${cssVal(v)}`);
    return '';
  }
  if (col === 'radius') return `<span class="pv-box" aria-hidden="true" style="border-radius:${cssVal(v)};width:${22 * k}px;height:${22 * k}px"></span>`;
  if (category === 'accessibility.targetSize') { const px = pxOf(v); return px ? `<span class="pv-box" aria-hidden="true" style="width:${Math.min(px, lg ? 120 : 44)}px;height:${Math.min(px, lg ? 120 : 44)}px"></span>` : ''; }
  if (col === 'spacing' || col === 'sizing' || col === 'scroll' && /padding|margin|distance/.test(category) || ['layout.container', 'layout.breakpoint', 'typography.paragraphSpacing', 'transform.translate', 'accessibility.textScaling'].includes(category)) { const px = pxOf(v); const sc = /breakpoint|container/.test(category) ? 1 / 10 : 1; return px != null ? `<span class="pv-bar" aria-hidden="true" style="width:${Math.max(2, Math.min(lg ? 600 : 180, Math.abs(px) * sc * (lg ? 2 : 1)))}px"></span>` : ''; }
  if (category === 'border.width' || category === 'accessibility.focusRing') { const px = pxOf(v); return px != null ? (category === 'accessibility.focusRing' ? `<span class="pv-box" aria-hidden="true" style="outline:${Math.min(8, px)}px solid var(--focus);outline-offset:2px;margin:4px"></span>` : `<span class="pv-line" aria-hidden="true" style="height:${Math.min(8, Math.max(1, px))}px"></span>`) : ''; }
  if (category === 'border.style') return `<span class="pv-line" aria-hidden="true" style="height:0;border-top:2px ${cssVal(v)} var(--ink);background:none"></span>`;
  if (col === 'elevation') return category === 'elevation.textShadow' ? `<span class="pv-text" aria-hidden="true" style="text-shadow:${cssVal(v)}">Aa</span>` : `<span class="pv-shadow" aria-hidden="true" style="${category === 'elevation.dropShadow' ? 'filter:drop-shadow(' + cssVal(v.replace(/^drop-shadow\(|\)$/g, '')) + ')' : 'box-shadow:' + cssVal(v)}${lg ? ';width:140px;height:90px' : ''}"></span>`;
  if (category === 'typography.fontFamily') return `<span class="pv-text" aria-hidden="true" style="font-family:${cssVal(v)};font-size:${16 * k}px">Aa</span>`;
  if (category === 'typography.fontWeight') return `<span class="pv-text" aria-hidden="true" style="font-weight:${cssVal(v)};font-size:${16 * k}px">Aa</span>`;
  if (category === 'typography.fontSize') { const px = pxOf(v); return `<span class="pv-text" aria-hidden="true" style="font-size:${px != null ? Math.min(lg ? 96 : 30, px) + 'px' : cssVal(v)}">Aa</span>`; }
  if (category === 'typography.lineHeight') return `<span class="pv-text" aria-hidden="true" style="line-height:${cssVal(v)};font-size:${lg ? 16 : 8}px;width:${lg ? 220 : 26}px;white-space:normal">${lg ? 'Line height shapes how a paragraph breathes from one line to the next.' : '≡'}</span>`;
  if (category === 'typography.letterSpacing') return `<span class="pv-text" aria-hidden="true" style="letter-spacing:${cssVal(v)};font-size:${13 * k}px">Tracking</span>`;
  if (category === 'typography.textCase') return `<span class="pv-text" aria-hidden="true" style="text-transform:${cssVal(v)};font-size:${13 * k}px">Label</span>`;
  if (col === 'opacity') return `<span class="pv${lg ? ' lg' : ''}" aria-hidden="true"><i style="background:var(--acc);opacity:${cssVal(v)}"></i></span>`;
  if (col === 'blend') return /^(normal|multiply|screen|overlay|darken|lighten|color-dodge|color-burn|hard-light|soft-light|difference|exclusion|hue|saturation|color|luminosity)$/.test(v) ? `<span class="pv-blend" aria-hidden="true" style="isolation:isolate"><i></i><i style="mix-blend-mode:${cssVal(v)}"></i></span>` : '';
  if (category === 'transform.scale') { const n = parseFloat(v); return n ? `<span class="pv-box" aria-hidden="true" style="transform:scale(${Math.min(3, n)});margin:0 6px"></span>` : ''; }
  if (category === 'transform.rotate') return `<span class="pv-box" aria-hidden="true" style="transform:rotate(${cssVal(v)});border-top-width:4px"></span>`;
  if (category === 'transform.skew') return `<span class="pv-box" aria-hidden="true" style="transform:skew(${cssVal(v)})"></span>`;
  if (col === 'effects' && /blur/i.test(category)) return `<span class="pv${lg ? ' lg' : ''}" aria-hidden="true"><i style="background:var(--acc);filter:${cssVal(/^blur\(/.test(v) ? v : `blur(${v})`)}"></i></span>`;
  if (category === 'layout.aspect') { const [a, b] = v.split('/').map(Number); return a && b ? `<span class="pv-box" aria-hidden="true" style="width:${Math.round(22 * k * Math.min(2, a / b))}px;height:${Math.round(22 * k * Math.min(1, b / a))}px"></span>` : ''; }
  if (category === 'layout.zIndex') return `<span class="pv-text mono" aria-hidden="true" style="font-size:${11 * k}px">z ${esc(v)}</span>`;
  if (col === 'content' && /^["']/.test(v)) return `<span class="pv-text" aria-hidden="true" style="font-size:${15 * k}px">${esc(v.slice(1, -1))}</span>`;
  return '';
}

/* ============================================================== blocks */
let tid = 0;
function table(columns, rows, { id, filter, sort, caption } = {}) {
  const t = id || 't' + tid++;
  const head = `<tr>${columns.map((c) => `<th scope="col">${esc(c)}</th>`).join('')}</tr>`;
  const body = rows.map((r) => (r.group != null ? `<tr class="grp"${r.id ? ` id="${esc(r.id)}"` : ''}><th scope="rowgroup" colspan="${columns.length}">${r.group}${r.note ? `<small>${r.note}</small>` : ''}</th></tr>` : `<tr${r.id ? ` id="${esc(r.id)}"` : ''}${r.data ? Object.entries(r.data).map(([k, v]) => ` data-${k}="${esc(v ?? '')}"`).join('') : ''}>${(r.cells || r).map((c) => `<td>${c ?? ''}</td>`).join('')}</tr>`)).join('');
  const tools = filter || sort ? `<div class="tools">${filter ? `<label for="${t}-f">Filter<input id="${t}-f" type="search" maxlength="120" autocomplete="off" data-filter="${t}" placeholder="${esc(filter)}" aria-describedby="${t}-f-msg"></label>` : ''}${sort ? `<label for="${t}-s">Sort<select id="${t}-s" data-sort="${t}">${sort.map(([v, l]) => `<option value="${v}">${esc(l)}</option>`).join('')}</select></label>` : ''}<span class="msg" id="${filter ? t + '-f-msg' : t + '-s-msg'}" aria-live="polite"></span>${filter && sort ? `<span class="sr" id="${t}-s-msg" aria-live="polite"></span>` : ''}</div>` : '';
  return `${tools}<div class="tw" id="${t}" tabindex="0" role="region" aria-label="${esc(caption || columns.slice(0, 3).join(', '))} (scrollable table)"><table>${caption ? `<caption class="sr">${esc(caption)}</caption>` : ''}<thead>${head}</thead><tbody>${body || `<tr><td colspan="${columns.length}" class="dim">Nothing here yet.</td></tr>`}</tbody></table></div>`;
}
export function renderBlock(b) {
  if (!b) return '';
  switch (b.type) {
    case 'md': return md(b.text);
    case 'note': return `<p class="lead">${b.html ?? esc(b.text)}</p>`;
    case 'h': return `<h2 id="${esc(b.id || 'h-' + slug(b.text))}">${esc(b.text)}${b.count != null && b.count !== '' ? ` <span class="dim">${esc(b.count)}</span>` : ''}</h2>`;
    case 'stats': return `<div class="stats">${b.items.map(([n, l, cls]) => `<div class="stat"><b class="${cls || ''}">${esc(n)}</b><span>${esc(l)}</span></div>`).join('')}</div>`;
    case 'chips': return `<p>${chips(b.items)}</p>`;
    case 'table': return table(b.columns, b.rows, b);
    case 'html': return b.html;
    default: return '';
  }
}

/* ============================================================== indexes */
function indexes(m) {
  const byName = new Map(m.tokens.list.map((t) => [t.name, t]));
  const compByName = new Map(m.components.list.map((c) => [c.name, c]));
  const large = m.tokens.list.length > LARGE;
  const ranked = large ? [...m.tokens.list].sort((a, b) => (b.tier !== 'primitive') - (a.tier !== 'primitive') || (b.score ?? 0) - (a.score ?? 0)) : m.tokens.list;
  const tokPage = new Set(ranked.slice(0, large ? MAX_TOKEN_PAGES : Infinity).map((t) => t.name));
  const tokHref = (n) => (tokPage.has(n) ? 'tok-' + slug(n) : null);
  const tokPill = (n) => { const t = byName.get(n); const h = tokHref(n); const pv = t && (t.collection === 'color' || t.collection === 'radius') ? preview(t.category, t.resolved.default) : ''; return h ? `<a class="pill" href="#/${esc(h)}">${pv}${esc(n)}</a>` : `<span class="pill">${esc(n)}</span>`; };
  const dupes = new Set(m.components.list.filter((c) => c.name.includes('~')).map((c) => c.name.split('~')[0]));
  // Same-named components get their kit after the name; when that still repeats (one Route per route file), the file
  // name instead, then the file path, so no two menu items or headings read the same.
  const bySurface = {}; for (const c of m.components.list) { const b = c.name.split('~')[0]; if (dupes.has(b)) { const k = `${b} · ${c.surface}`; bySurface[k] = (bySurface[k] || 0) + 1; } }
  const stem = (f) => String(f || '').split('/').pop().replace(/\.[^.]+$/, '');
  const byStem = {}; for (const c of m.components.list) { const b = c.name.split('~')[0]; if (bySurface[`${b} · ${c.surface}`] > 1) { const k = `${b} · ${stem(c.file)}`; byStem[k] = (byStem[k] || 0) + 1; } }
  const dn = (n) => { const c = compByName.get(n); const base = String(n).split('~')[0]; if (!c || !dupes.has(base)) return base; const k = `${base} · ${c.surface}`; if (!(bySurface[k] > 1)) return k; const k2 = `${base} · ${stem(c.file)}`; return byStem[k2] > 1 ? `${base} · ${c.file}` : k2; };
  const compHref = (n) => 'cmp-' + slug(n);
  const compLink = (n) => (compByName.has(n) ? link(compHref(n), dn(n)) : esc(n));
  const GT = (cat) => { for (const c of m.taxonomy) for (const g of c.groups) if (g.category === cat) return `${c.title} › ${g.title}`; return cat === 'config.flag' ? 'Config flags' : cat || ''; };
  return { byName, compByName, tokHref, tokPill, compHref, compLink, dn, GT, large, tokPage };
}

/* ============================================================== token grid (used by every token-set page) */
function tokenGrid(m, X, list, { groupBy = (t) => t.category, groupTitle = (g) => X.GT(g), groupNote = () => '', id, label = 'tokens', compact = false } = {}) {
  if (compact && list.length > COMPACT_ROWS) return compactGrid(X, capList(X, list, PAGE_ROWS).list, { groupBy, groupTitle, id, label });
  list = capList(X, list, PAGE_ROWS).list;
  const modes = [...new Set(list.flatMap((t) => [...Object.keys(t.resolved), ...t.values.filter((v) => !v.bp).map((v) => v.mode)]))].filter((x) => x !== 'light' || list.some((t) => t.values.some((v) => v.mode === 'light'))).sort(MODE_ORDER);
  if (!modes.length) modes.push('default');
  const cell = (t, mode) => {
    const decl = [...t.values].reverse().find((v) => v.mode === mode && !v.bp && v.scope === 'global') || [...t.values].reverse().find((v) => v.mode === mode && !v.bp);
    const res = t.resolved[mode];
    const bps = mode === 'default' ? (t.responsive || []).map((r) => `<div class="dim mono">@${esc(r.buckets.join('/') || r.query)}: ${esc(short(r.value, 28))}</div>`).join('') : '';
    if (!decl && !res) return '<span class="dim" aria-label="not set">—</span>';
    if (!decl) return `<div class="cell dim">${preview(t.category, res)}<span class="mono">${esc(short(res, 34))}</span></div><div class="dim" style="font-size:12px">inherited</div>${bps}`;
    const refs = [...String(decl.value).matchAll(/var\(\s*(--[\w-]+)|\{([\w.\-/]+)\}|(\$[\w-]+)/g)].map((x) => x[1] || x[2] || x[3]).filter((n) => X.byName.has(n));
    const pure = refs.length === 1 && String(decl.value).replace(/var\([^)]*\)|\{[^}]*\}|\$[\w-]+|hsl\(|\)/g, '').trim() === '';
    const main = pure ? X.tokPill(refs[0]) : `${preview(t.category, res ?? decl.value)}<span class="mono">${esc(short(decl.value, 40))}</span>`;
    return `<div class="cell">${main}</div>${(pure || refs.length) && res ? `<div class="cell dim" style="font-size:12px">${pure ? preview(t.category, res) : ''}<span class="mono">= ${esc(short(res, 34))}</span></div>` : ''}${refs.length && !pure ? `<div>${refs.map(X.tokPill).join('')}</div>` : ''}${bps}`;
  };
  const groups = new Map(); for (const t of list) { const g = groupBy(t); if (!groups.has(g)) groups.set(g, []); groups.get(g).push(t); }
  const rows = []; let order = 0;
  for (const [g, gl] of groups) {
    rows.push({ group: esc(groupTitle(g)), note: `${gl.length} ${gl.length === 1 ? 'token' : 'tokens'}${groupNote(g) ? ' · ' + esc(groupNote(g)) : ''}`, id: `grp-${slug(g)}` });
    for (const t of gl) {
      const sub = t.group.slice(2).join(' / ') || t.display; const h = X.tokHref(t.name);
      const dup = t.dup ? `<div style="font-size:12px" class="${t.dup.canonical ? 'ok' : 'warn'}">${t.dup.percent}% of uses${t.dup.canonical ? ' · canonical' : ` · same as ${esc(t.dup.canonicalName)}`}</div>${t.dup.inferred ? `<div style="font-size:12px" class="dim">likely ${esc(X.GT(t.dup.inferred.category))} (like ${esc(t.dup.inferred.from)})</div>` : ''}${t.dup.brand ? `<div style="font-size:12px" class="dim">matches brand: ${esc(t.dup.brand.join(', '))}</div>` : ''}` : '';
      const usedAs = t.usedAs?.length ? `<div style="font-size:12px" class="dim">used as ${esc(X.GT(t.usedAs[0].category))}</div>` : '';
      rows.push({ id: 'row-' + slug(t.name), data: { tier: t.tier, type: t.resolvedType, group: t.group.join('/'), category: t.category, mode: Object.keys(t.resolved).join(' '), kit: (t.surfaces || []).join(' '), brand: (t.brands || []).join(' '), sorder: order++, sname: t.name, susage: t.score ?? 0, sshare: t.dup?.percent ?? '', slightness: t.color?.oklch.l ?? '', schroma: t.color?.oklch.c ?? '', shue: t.color?.oklch.h ?? '', swarmth: t.color?.warmth.score ?? '', svalue: (pxOf(t.resolved.default) ?? parseFloat(t.resolved.default)) || t.resolved.default || '' },
        cells: [
          `<div class="nm"><b>${h ? `<a href="#/${esc(h)}">${esc(sub)}</a>` : esc(sub)}</b><div>${esc(t.name)}</div></div>`,
          ...modes.map((md) => cell(t, md)),
          `${typeOf(t.valueType)}${t.valueType === 'reference' ? ` → ${typeOf(t.resolvedType)}` : ''}`,
          `${tier(t.tier)}${t.rawSemantic ? '<div class="warn" style="font-size:12px">raw value</div>' : ''}`,
          `${t.usage.styles} css · ${t.usage.components.length} comp${dup}${usedAs}`,
          t.description ? esc(short(t.description, 140)) : '<span class="dim">—</span>',
        ] });
    }
  }
  const isColour = list.some((t) => t.color);
  return { type: 'table', id, columns: ['Name', ...modes.map(modeLabel), 'Type', 'Layer', 'Usage', 'Description'], rows, caption: `${label}: one row per token, one column per mode`,
    filter: 'text, or tier:semantic, type:color, mode:dark…',
    sort: [['order', 'Group order'], ['name', 'Name'], ['value', 'Value'], ['usage', 'Most used'], ['share', 'Share of duplicates'], ...(isColour ? [['lightness', 'Lightness'], ['chroma', 'Chroma'], ['hue', 'Hue'], ['warmth', 'Warmth']] : [])] };
}

// Compact rows for pages that repeat tokens shown in full elsewhere (large repos only).
function compactGrid(X, list, { groupBy, groupTitle, id, label }) {
  const groups = new Map(); for (const t of list) { const g = groupBy(t); if (!groups.has(g)) groups.set(g, []); groups.get(g).push(t); }
  const rows = [];
  for (const [g, gl] of groups) { rows.push({ group: esc(groupTitle(g)), note: `${gl.length} tokens`, id: `grp-${slug(g)}` }); for (const t of gl) rows.push({ data: { tier: t.tier, type: t.resolvedType, category: t.category }, cells: [X.tokPill(t.name), `<span class="mono">${esc(short(t.resolved.default, 40))}</span>`, typeOf(t.resolvedType), esc(t.tier)] }); }
  return { type: 'table', id, caption: label, filter: 'text, or tier:semantic, type:color…', columns: ['Token', 'Value', 'Type', 'Layer'], rows };
}

/* ============================================================== previews for sets */
function scaleChart(a) {
  const max = Math.max(...a.values.map((v) => v.n)) || 1;
  return `<div class="card"><div class="chart" role="img" aria-label="Bar chart of ${a.values.length} values from ${a.min} to ${a.max} ${a.unit}">${a.values.map((v) => `<figure><i style="height:${Math.max(2, Math.round((v.n / max) * 100))}%"></i><figcaption>${esc(String(v.n))}</figcaption></figure>`).join('')}</div>
<table class="props"><tbody><tr><td><b>Series</b><span class="type">${esc(a.series)}</span></td><td>${esc(a.detail || '—')}</td></tr><tr><td><b>Range</b><span class="type">${esc(a.unit)}</span></td><td>${a.min} to ${a.max} in ${a.steps} steps</td></tr>${a.grid4 != null ? `<tr><td><b>Grid fit</b><span class="type">4px / 8px</span></td><td>${a.grid4}% on 4px, ${a.grid8}% on 8px${a.offGrid.length ? ` · off grid: ${esc(a.offGrid.slice(0, 6).join(', '))}` : ''}</td></tr>` : ''}<tr><td><b>Mean ratio</b><span class="type">Number</span></td><td>× ${a.ratio} per step (mean difference ${a.step})</td></tr></tbody></table></div>`;
}
function rampStrip(r) {
  return `<div class="card"><div class="strip" role="img" aria-label="Colour ramp ${esc(r.family)} with ${r.steps.length} steps">${r.steps.map((s) => `<span style="background:${cssVal(s.hex)};color:${s.l > 0.6 ? '#111' : '#fff'}">${esc(String(s.step))}</span>`).join('')}</div>
<table class="props"><tbody><tr><td><b>Lightness order</b><span class="type">OKLCH L</span></td><td class="${r.monotonic ? 'ok' : 'bad'}">${r.monotonic ? 'Steady from step to step' : 'Breaks at ' + esc(r.breaks.join(', '))}</td></tr><tr><td><b>Lightness evenness</b><span class="type">Percent</span></td><td>${r.lightnessEvenness}%</td></tr><tr><td><b>Hue skew</b><span class="type">Angle</span></td><td>${r.hueSkew == null ? '—' : `${r.hueSkew}° from first to last step`}</td></tr><tr><td><b>Peak chroma</b><span class="type">OKLCH C</span></td><td>${esc(r.peakChroma.name)} (${r.peakChroma.c})</td></tr></tbody></table></div>`;
}

/* ============================================================== pages */
function overviewPage(m, X) {
  const s = m.summary; const d = m.diagnostics?.summary || {};
  return [
    { type: 'note', html: `${esc(m.meta.git?.repo || m.meta.root)}${m.meta.git?.sha ? ` at <code>${esc(m.meta.git.sha.slice(0, 7))}</code>` : ''}${m.meta.git?.branch ? ` on ${esc(m.meta.git.branch)}` : ''}. Scanned ${m.meta.filesScanned} files on ${esc(String(m.meta.generated).slice(0, 16).replace('T', ' '))} UTC.` },
    m.docs.intro ? { type: 'md', text: m.docs.intro } : null,
    { type: 'stats', items: [[s.tokens, 'tokens'], [s.byTier.primitive, 'primitives'], [s.byTier.semantic, 'semantic'], [s.byTier.component, 'component'], [s.components, 'components'], [s.componentTokens, 'component tokens'], m.issues.coverage.tokenized + m.issues.coverage.hardcoded ? [s.coverage + '%', 'of styles use tokens', s.coverage >= 80 ? 'ok' : s.coverage >= 50 ? 'warn' : 'bad'] : ['–', 'no styles scanned yet'], [d.error ?? 0, 'validation errors', d.error ? 'bad' : 'ok']] },
    { type: 'h', text: 'Token sets by category' },
    { type: 'table', columns: ['Set', 'Groups', 'Tokens', 'Primitive', 'Semantic', 'Component', 'Coverage in CSS'], rows: m.taxonomy.filter((c) => m.tokens.list.some((t) => t.collection === c.id)).map((c) => { const l = m.tokens.list.filter((t) => t.collection === c.id); const cv = m.issues.coverage.byCollection?.[c.id]; return [link('set-cat-' + c.id, c.title), `${new Set(l.map((t) => t.category)).size}`, `${l.length}`, `${l.filter((t) => t.tier === 'primitive').length}`, `${l.filter((t) => t.tier === 'semantic').length}`, `${l.filter((t) => t.tier === 'component').length}`, cv ? `<div class="cell"><div class="bar" aria-hidden="true"><i style="width:${cv.percent}%"></i></div>${cv.percent}%</div>` : '<span class="dim">—</span>']; }) },
    { type: 'h', text: 'Components by layer' },
    { type: 'table', columns: ['Layer', 'Components'], rows: m.components.layerOrder.filter((L) => m.components.layers[L].length).map((L) => [link('layer-' + L, L), m.components.layers[L].map(X.compLink).join(', ')]) },
    { type: 'h', text: 'Stack' }, { type: 'table', columns: ['Area', 'Detected'], rows: Object.entries(m.stack).filter(([, v]) => v.length).map(([k, v]) => [esc(k), chips(v)]) },
  ];
}

function tokenPage(m, X, t) {
  const decl = t.values.find((v) => v.mode === 'default' && !v.bp) || t.values[0];
  const chain = t.chain.length > 1 ? t.chain.slice(1).map((n) => `<span class="ar"> → </span>${X.tokHref(n) ? `<a href="#/${esc(X.tokHref(n))}">${esc(n)}</a>` : esc(n)}`).join('') : '';
  const sig = `<div class="sig" aria-label="Declaration"><span class="k">${esc(t.name)}</span><span class="ar">: </span>${esc(decl?.value ?? '')}${chain ? `<br>${chain}` : ''}<span class="ar"> → </span><span class="t">${esc(TYPE_LABEL[t.resolvedType] || t.resolvedType)}</span> <span>${esc(short(t.resolved.default, 80))}</span></div>`;
  const props = Object.entries(t.resolved).sort(([a], [b]) => MODE_ORDER(a, b)).map(([mode, v]) => `<tr><td><b>${esc(modeLabel(mode))}</b>${typeOf(t.resolvedType)}</td><td><div class="cell">${preview(t.category, v)}<span class="mono">${esc(v)}</span></div></td></tr>`).join('')
    + (t.responsive || []).map((r) => `<tr><td><b>@ ${esc(r.buckets.join(' / ') || r.query)}</b><span class="type">Breakpoint</span></td><td class="mono">${esc(r.value)} <span class="dim">(${esc(r.query)})</span></td></tr>`).join('');
  const C = t.color; const D = t.colorDark;
  const colour = C ? `<h2 id="colour">Colour</h2><table class="props"><tbody>
<tr><td><b>Hex</b><span class="type">Color</span></td><td class="mono">${esc(C.hex)}${D ? ` <span class="dim">· dark ${esc(D.hex)}</span>` : ''}</td></tr>
<tr><td><b>Alpha</b><span class="type">Number</span></td><td>${C.alpha}</td></tr>
<tr><td><b>Lightness</b><span class="type">OKLCH L</span></td><td>${C.oklch.l}</td></tr>
<tr><td><b>Chroma</b><span class="type">OKLCH C</span></td><td>${C.oklch.c}${C.chromaOfCusp != null ? ` · ${C.chromaOfCusp}% of the most this hue can reach in sRGB` : ''}</td></tr>
<tr><td><b>Hue</b><span class="type">Angle</span></td><td>${C.oklch.h == null ? 'none (neutral)' : `${C.oklch.h}° · ${esc(C.hueName)}`}</td></tr>
${C.cusp ? `<tr><td><b>Cusp</b><span class="type">OKLCH L / C</span></td><td>L ${C.cusp.L} · C ${C.cusp.C}: the lightness where this hue is most colourful</td></tr>` : ''}
<tr><td><b>Warmth</b><span class="type">Number</span></td><td>${esc(C.warmth.label)} (${C.warmth.score}, from −1 cool to +1 warm)</td></tr>
<tr><td><b>Contrast</b><span class="type">Ratio</span></td><td>${C.contrast.white}:1 on white · ${C.contrast.black}:1 on black${D ? ` · dark value ${D.contrast.white}:1 on white` : ''}</td></tr>
<tr><td><b>Luminance</b><span class="type">Number</span></td><td>${C.luminance}</td></tr>
${t.ramp ? `<tr><td><b>Ramp</b><span class="type">Step</span></td><td>${t.ramp.index} of ${t.ramp.of} in ${link('colour/ramp-' + slug(t.ramp.family), t.ramp.family)}</td></tr>` : ''}
</tbody></table>` : '';
  const why = t.classifiedBy || {};
  const WHY = { 'dtcg-type': 'its DTCG $type', namespace: 'its name prefix', 'string-content': 'its quoted value', 'palette-step': 'a hue name with a step number', 'name-rule': 'a word in its name', 'value-is-colour': 'its value is a colour and the name has no role', 'value-rule': 'the shape of its value', 'value-is-size': 'its value is a length and the name has no role', unclassified: 'no rule matched', override: 'an override in the config', 'tailwind-section': 'its Tailwind theme section', 'source-type': 'the type given in its source file' };
  const usedBy = t.usage.components.length || t.usage.styles ? `<h2 id="used-by">Used by</h2><p>${t.usage.components.map(X.compLink).join(', ') || '<span class="dim">no components</span>'} · ${t.usage.styles} CSS rules${t.usage.aliasedBy ? ` · aliased by ${t.usage.aliasedBy} tokens` : ''}</p>` : '';
  return [
    { type: 'html', html: `<p>${chips([`${X.GT(t.category)}`, `layer: ${t.tier}`, `kit: ${(t.surfaces || []).join(', ')}`, ...(t.brands?.length ? [`brands: ${t.brands.join(', ')}`] : [])])}</p>` },
    { type: 'html', html: `<h2 id="preview">Preview</h2><div class="card"><div class="cell" style="min-height:60px">${preview(t.category, t.resolved.default, true) || `<span class="mono" style="font-size:20px">${esc(short(t.resolved.default, 60))}</span>`}</div></div>` },
    { type: 'html', html: `<h2 id="signature">Signature</h2>${sig}` },
    { type: 'html', html: `<h2 id="properties">Properties</h2><table class="props"><tbody>${props}
<tr><td><b>Layer</b><span class="type">Tier</span></td><td>${esc(t.tier)}${t.rawSemantic ? ' <span class="warn">· holds a raw value; point it at a primitive</span>' : ''}</td></tr>
<tr><td><b>Filed under</b><span class="type">Category</span></td><td>${esc(X.GT(t.category))} <span class="dim">because of ${esc(WHY[why.by] || why.by || '?')}${why.rule ? ` (<code>${esc(short(why.rule, 50))}</code>)` : ''}</span></td></tr>
<tr><td><b>Value type</b><span class="type">Type</span></td><td>${esc(TYPE_LABEL[t.valueType] || t.valueType)}${t.valueType !== t.resolvedType ? ` → ${esc(TYPE_LABEL[t.resolvedType] || t.resolvedType)}` : ''}</td></tr>
${t.dup ? `<tr><td><b>Duplicates</b><span class="type">Percent</span></td><td>${t.dup.percent}% of uses among ${t.dup.peers.length + 1} tokens with this value${t.dup.canonical ? ' · <span class="ok">canonical</span>' : ` · canonical is ${X.tokPill(t.dup.canonicalName)}`}${t.dup.inferred ? `<br>Likely ${esc(X.GT(t.dup.inferred.category))}, like ${X.tokPill(t.dup.inferred.from)}` : ''}${t.dup.brand ? `<br>Matches brand value: ${esc(t.dup.brand.join(', '))}` : ''}<br>${t.dup.peers.map(X.tokPill).join('')}</td></tr>` : ''}
${t.usedAs?.length ? `<tr><td><b>Used as</b><span class="type">Role</span></td><td>${t.usedAs.map((u) => `${esc(X.GT(u.category))} via ${X.tokPill(u.via)}`).join('<br>')}</td></tr>` : ''}
${t.fallbacks?.length ? `<tr><td><b>Fallbacks</b><span class="type">var()</span></td><td class="mono">${t.fallbacks.map(esc).join('<br>')}</td></tr>` : ''}
${t.guide ? `<tr><td><b>Design guide</b><span class="type">Markdown</span></td><td>${esc(t.guide.value)} <span class="dim">(${esc(t.guide.file)}:${t.guide.line})</span></td></tr>` : ''}
</tbody></table>` },
    { type: 'html', html: colour },
    { type: 'html', html: `<h2 id="description">Description</h2>${t.description ? md(t.description, 3) : '<p class="dim">No description yet. Add a comment above the declaration, or an entry under "tokens" in design-library.docs.json.</p>'}` },
    { type: 'html', html: usedBy },
    { type: 'html', html: `<details class="hist"><summary>Definitions · ${t.values.length} ${t.values.length === 1 ? 'value' : 'values'}</summary><div>${table(['Mode', 'Breakpoint', 'Scope', 'Value', 'Source'], t.values.map((v) => [esc(modeLabel(v.mode)), esc(v.bp || '—'), `<span class="mono">${esc(short(v.scope, 40))}</span>`, `<span class="mono">${esc(v.value)}</span>`, `<span class="dim">${esc(v.file)}:${v.line}${v.source ? ' · ' + esc(v.source) : ''}</span>`]))}</div></details>` },
  ];
}

function categorySetPage(m, X, col) {
  const all = m.tokens.list.filter((t) => t.collection === col.id); const list = all;
  const capped = capList(X, all, PAGE_ROWS);
  const scaleBlocks = Object.entries(m.scales || {}).filter(([cat]) => cat.startsWith(col.id + '.')).map(([cat, a]) => `<h3>${esc(X.GT(cat))}</h3>${scaleChart(a)}`).join('');
  const ramps = col.id === 'color' ? (m.colour?.ramps || []).slice(0, 12).map((r) => `<h3 id="ramp-${slug(r.family)}">${esc(r.family)}</h3>${rampStrip(r)}`).join('') : '';
  const gDoc = (cat) => m.taxonomy.flatMap((c) => c.groups).find((g) => g.category === cat)?.doc || '';
  return [
    col.doc ? { type: 'md', text: col.doc } : null,
    { type: 'stats', items: [[list.length, 'tokens'], [new Set(list.map((t) => t.category)).size, 'groups'], [list.filter((t) => t.tier === 'semantic').length, 'semantic'], [list.filter((t) => t.dup).length, 'share a value']] },
    scaleBlocks || ramps ? { type: 'html', html: `<h2 id="preview">Preview</h2>${ramps}${scaleBlocks}` } : null,
    { type: 'h', text: 'Tokens', id: 'tokens' }, capped.note,
    tokenGrid(m, X, list, { groupNote: gDoc, id: 'grid-' + col.id, label: col.title }),
  ];
}

function textStylesPage(m, X) {
  const P = ['font-family', 'font-size', 'font-weight', 'line-height', 'letter-spacing', 'text-transform', 'color'];
  const val = (o) => (o ? `${o.tokens.length ? o.tokens.map(X.tokPill).join('') : ''}<div class="mono ${o.tokens.length ? 'dim' : 'warn'}" style="font-size:12px">${esc(short(o.resolved ?? o.value, 30))}</div>` : '<span class="dim">—</span>');
  const applyVal = (s, prop) => { const a = s.applies.filter((x) => !x.variants.length && x.prop && (x.prop === prop || (prop === 'font-weight' && x.prop === 'font'))); return a.length ? a.map((x) => `${x.token ? X.tokPill(x.token) : `<span class="pill">${esc(x.class)}</span>`}<div class="mono dim" style="font-size:12px">${esc(x.value ?? '')}${x.framework ? ' · Tailwind default' : ''}</div>`).join('') : null; };
  const style = (s) => { const g = (p) => s.base[p]?.resolved ?? s.applies.find((x) => !x.variants.length && x.prop === p)?.value; return [g('font-family') && `font-family:${g('font-family')}`, g('font-size') && `font-size:${g('font-size')}`, g('font-weight') && `font-weight:${g('font-weight')}`, g('line-height') && `line-height:${g('line-height')}`, g('letter-spacing') && `letter-spacing:${g('letter-spacing')}`, g('text-transform') && `text-transform:${g('text-transform')}`].filter(Boolean).map(cssVal).join(';'); };
  const rows = [];
  for (const s of m.styles.text) {
    rows.push({ id: 'ts-' + slug(s.selector), cells: [`<b class="mono">${esc(s.selector)}</b><div class="dim" style="font-size:12px">${esc(s.file)}:${s.line}</div><div class="sample" style="${style(s)}">The quick brown fox</div>`, ...P.map((p) => applyVal(s, p) ?? val(s.base[p]))] });
    for (const [label, props] of [...Object.entries(s.states).map(([k, v]) => [':' + k, v]), ...Object.entries(s.responsive).map(([q, r]) => [`@ ${r.buckets.join('/') || q}`, r.props]), ...Object.entries(s.modes).map(([k, v]) => [k + ' mode', v])])
      rows.push({ cells: [`<span class="dim">↳ ${esc(label)}</span>`, ...P.map((p) => (props[p] ? val(props[p]) : ''))] });
  }
  return [{ type: 'note', text: 'Every text style in CSS (h1–h6, p, a, body, type classes and @apply), one column per property, each mapped to its token. Values without a token are marked in orange.' },
    { type: 'table', filter: 'Filter styles…', columns: ['Style', 'Family', 'Size', 'Weight', 'Line height', 'Letter spacing', 'Case', 'Colour'], rows, caption: 'Text styles' }];
}
function styleKindPage(m, X, kind) {
  const list = m.styles.kinds?.[kind] || [];
  const props = [...new Set(list.flatMap((s) => Object.keys(s.props)))].slice(0, 10);
  return [{ type: 'note', text: `${list.length} single-class or element rules that set ${kind} properties, each property mapped to its token.` },
    { type: 'table', filter: 'Filter…', caption: `${kind} styles`, columns: ['Style', ...props], rows: list.map((s) => [`<b class="mono">${esc(s.selector)}</b><div class="dim" style="font-size:12px">${esc(s.file)}:${s.line}${s.media ? ' · ' + esc(s.media) : ''}${s.mode !== 'default' ? ' · ' + esc(s.mode) : ''}</div>`, ...props.map((p) => { const o = s.props[p]; return o ? `${o.tokens.map(X.tokPill).join('')}<div class="cell mono ${o.tokens.length ? 'dim' : 'warn'}" style="font-size:12px">${preview(kind === 'color' ? 'color' : kind === 'effect' && /shadow/.test(p) ? 'elevation.shadow' : kind === 'effect' && /blend/.test(p) ? 'blend.mixBlend' : '', o.resolved)}${esc(short(o.resolved, 34))}</div>` : ''; })]) }];
}

function componentPage(m, X, c) {
  const ct = m.foundry.componentTokens.filter((t) => t.component === c.name);
  const cc = m.foundry.contrastChecks.filter((x) => x.component === c.name);
  const ccSkip = (m.foundry.contrastSkipped || []).filter((x) => x.component === c.name);
  const d = c.docs || {};
  const states = [...new Set(ct.map((t) => t.state))].sort((a, b) => (a === 'default' ? -1 : b === 'default' ? 1 : a.localeCompare(b)));
  const variants = [...new Set(ct.map((t) => t.variant))].sort((a, b) => (a === 'base' ? -1 : b === 'base' ? 1 : a.localeCompare(b)));
  const tcell = (t) => (t ? `<div class="cell">${t.refs.length ? t.refs.map(X.tokPill).join('') : `${preview(['bg', 'fg', 'border'].includes(t.alias) ? 'color' : '', t.resolved)}<span class="mono ${t.status === 'hardcoded' ? 'bad' : t.status === 'framework' ? 'dim' : ''}">${esc(short(t.value, 28))}</span>`}</div>${t.status === 'framework' ? `<div class="mono dim" style="font-size:12px">= ${esc(short(t.resolved, 30))} · Tailwind default</div>` : ''}${t.refs.length ? `<div class="mono dim" style="font-size:12px">= ${esc(short(t.resolved, 30))}</div>` : ''}${t.suggest ? `<div style="font-size:12px">use ${X.tokPill(t.suggest)}</div>` : ''}` : '');
  const grid = [];
  for (const v of variants) { const props = [...new Set(ct.filter((t) => t.variant === v && !t.mode && !t.breakpoint).map((t) => t.alias))]; if (!props.length) continue; grid.push({ group: `Variant: ${esc(v)}` }); for (const p of props) grid.push([`<b class="mono">${esc(p)}</b>`, ...states.map((s) => tcell(ct.find((t) => t.variant === v && t.state === s && t.alias === p && !t.mode && !t.breakpoint)))]); }
  return [
    { type: 'html', html: `<p>${chips([`layer: ${c.layer}${c.layerSource !== 'path' ? ' (inferred)' : ''}`, `kit: ${c.surface}`, d.status ? `status: ${d.status}` : null].filter(Boolean))} <span class="dim mono">${esc(c.file)}</span></p>` },
    d.description ? { type: 'md', text: d.description } : null,
    d.do?.length || d.dont?.length ? { type: 'html', html: `<h2 id="usage">Usage</h2><div class="cards"><div class="card"><h3>Do</h3><ul class="do">${(d.do || []).map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div><div class="card"><h3>Don't</h3><ul class="dont">${(d.dont || []).map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div></div>` } : null,
    { type: 'h', text: 'Property × state', count: ct.length ? `${ct.length}` : '', id: 'states' },
    grid.length ? { type: 'table', columns: ['Property', ...states], rows: grid, caption: `${c.name} tokens by property and state` } : { type: 'note', text: 'No CSS or Tailwind styles were found for this component.' },
    Object.keys(c.variants).length ? { type: 'h', text: 'Variants', id: 'variants' } : null,
    Object.keys(c.variants).length ? { type: 'table', columns: ['Axis', 'Options', 'Default', 'Found in'], rows: Object.entries(c.variants).map(([k, v]) => [`<b>${esc(k)}</b>`, chips(v.options), esc(c.defaults[k] || ''), esc(v.source)]) } : null,
    cc.length ? { type: 'h', text: 'Contrast', id: 'contrast' } : null,
    cc.length ? { type: 'table', columns: ['Variant', 'State', 'Text on background', 'Ratio', 'WCAG'], rows: cc.map((x) => [esc(x.variant), esc(x.state), `<div class="cell">${preview('color', x.fg)}<span class="mono">${esc(x.fg)}${x.fgAlpha != null ? ` at ${Math.round(x.fgAlpha * 100)}%` : ''}</span> on ${preview('color', x.bgSeen || x.bg)}<span class="mono">${esc(x.bg)}${x.bgAlpha != null ? ` at ${Math.round(x.bgAlpha * 100)}% over the page` : ''}</span></div>`, `<b>${x.ratio}:1</b>`, `<span class="${x.AA ? 'ok' : 'bad'}">${x.AA ? 'AA pass' : x.AAlarge ? 'large text only' : 'fail'}</span>`]) } : null,
    ccSkip.length ? { type: 'note', html: `Not checked: ${ccSkip.map((x) => `${esc(x.variant)} · ${esc(x.state)} (${x.bgAlpha != null ? `<span class="mono">${esc(x.fg)}</span> on a ${Math.round(x.bgAlpha * 100)}% see-through background: the surface under it isn't known` : `<span class="mono">${esc(x.fg)}</span> for both text and background: almost always two different elements`})`).join(', ')}. Neither is scored, so they don't show as 1:1 failures.` } : null,
    d.a11y ? { type: 'html', html: `<h2 id="a11y">Accessibility</h2>${md(d.a11y, 3)}` } : null,
    c.props.length ? { type: 'h', text: 'Props', id: 'props' } : null,
    c.props.length ? { type: 'table', columns: ['Prop', 'Type', 'Optional'], rows: c.props.map((p) => [`<span class="mono">${esc(p.name)}</span>`, `<span class="type">${esc(short(p.type, 80))}</span>`, p.optional ? 'yes' : '']) } : null,
    { type: 'h', text: 'Relationships', id: 'relationships' },
    { type: 'table', columns: ['', ''], rows: [['Uses', c.uses.map(X.compLink).join(', ') || '—'], ['Used by', c.usedBy.map(X.compLink).join(', ') || '—'], ['Tokens', c.tokens.map(X.tokPill).join('') || '—'], ['Stories', chips(c.stories.map((s) => s.name)) || '—'], ['Devices', ['mobile', 'tablet', 'desktop', 'pwa', 'touch'].map((k) => `<span class="chip ${c.platform[k].length ? 'on' : ''}">${k}${c.platform[k].length ? ' ✓' : ''}</span>`).join('')]] },
  ];
}
function componentsIndexPage(m, X, layer) {
  const list = m.components.list.filter((c) => !layer || c.layer === layer);
  const hard = (c) => m.foundry.componentTokens.filter((t) => t.component === c.name && t.status === 'hardcoded').length;
  return [{ type: 'table', filter: 'Filter components…', caption: 'Components', columns: ['Component', 'Layer', 'Kit', 'Variants', 'States', 'Tokens', 'Hardcoded', 'Used by'], rows: list.map((c) => [`<b>${X.compLink(c.name)}</b><div class="dim mono" style="font-size:12px">${esc(c.file)}</div>`, esc(c.layer), esc(c.surface), Object.entries(c.variants).map(([k, v]) => `<div><span class="dim">${esc(k)}:</span> ${esc(v.options.join(', '))}</div>`).join(''), `${Object.keys(c.states).length}`, `${c.tokens.length}`, `<span class="${hard(c) ? 'bad' : 'ok'}">${hard(c)}</span>`, c.usedBy.map(X.compLink).join(', ')]) }];
}
function componentSetPage(m, X, comp, rows) {
  return [{ type: 'note', html: `Component tokens for ${X.compLink(comp)}, written as <code>component.variant.state.property</code>.` },
    { type: 'table', filter: 'Filter…', caption: 'Component tokens', columns: ['Token', 'Variant', 'State', 'CSS property', 'Value', 'Status'], rows: rows.map((t) => [`<span class="mono">${esc(t.token)}</span>${t.mode ? ` <span class="dim">@${esc(t.mode)}</span>` : ''}${t.breakpoint ? ` <span class="dim">@${esc(t.breakpoint)}</span>` : ''}`, esc(t.variant), esc(t.state), `<span class="mono">${esc(t.prop)}</span>`, `${t.refs.length ? t.refs.map(X.tokPill).join('') : `<span class="mono">${esc(short(t.value, 30))}</span>`}<div class="mono dim" style="font-size:12px">= ${esc(short(t.resolved, 30))}</div>${t.suggest ? `<div style="font-size:12px">use ${X.tokPill(t.suggest)}</div>` : ''}`, `<span class="${t.status === 'aliased' ? 'ok' : t.status === 'hardcoded' ? 'bad' : 'warn'}">${esc(t.status)}</span>`]) }];
}

function iconsLibraryPage(m, X) {
  const I = m.icons || {}; const S = I.summary || {};
  const card = (s) => `<div class="card" style="padding:14px;text-align:center"><div style="color:var(--ink);display:flex;justify-content:center;align-items:center;height:56px">${s.svg ? s.svg.replace('<svg', '<svg width="40" height="40"') : '<span class="dim">not shown</span>'}</div><div class="mono" style="font-size:12.5px;margin-top:8px">${esc(s.name)}</div><div class="dim" style="font-size:12px">${esc(s.size || '')}${s.strokeWidth ? ' · stroke ' + esc(s.strokeWidth) : ''} · ${esc(s.style)}${s.themeable ? '' : ' · <span class="warn">fixed colours</span>'}</div><div class="dim mono" style="font-size:11px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${esc(s.file)}">${esc(s.file)}</div></div>`;
  return [
    { type: 'note', html: 'Icon libraries the code imports, every SVG file and sprite in the repo (drawn after removing anything unsafe), and icon fonts. Icon tokens are in ' + setLink(m, 'icon', 'Token sets › Icons') + (m.tokens.list.some((t) => t.collection === 'icon') ? '' : ' (none yet)') + '.' },
    { type: 'stats', items: [[S.libraries ?? 0, 'libraries'], [S.iconsUsed ?? 0, 'library icons used'], [S.svgFiles ?? 0, 'SVG files'], [(I.iconFonts || []).length, 'icon fonts']] },
    { type: 'h', text: 'Libraries', count: (I.libraries || []).length, id: 'libraries' },
    { type: 'table', caption: 'Icon libraries', columns: ['Library', 'Icons used', 'Components', 'Sizes used'], rows: (I.libraries || []).map((L) => [`<b>${esc(L.lib)}</b>${L.installedOnly ? `<div class="dim" style="font-size:12px">installed ${esc(L.version || '')}, not imported in a component</div>` : ''}`, L.icons.slice(0, 40).map((e) => `<span class="pill">${esc(e.icon)} <span class="dim">×${e.uses}</span></span>`).join('') + (L.icons.length > 40 ? ` <span class="dim">+${L.icons.length - 40}</span>` : ''), L.components.map(X.compLink).join(', '), esc([...new Set(L.icons.flatMap((e) => e.sizes))].sort((a, b) => a - b).map((x) => x + 'px').join(', ') || '—')]) },
    { type: 'h', text: 'SVG files and sprites', count: (I.svgs || []).length, id: 'svgs' },
    (I.svgs || []).length ? { type: 'html', html: `<div class="cards" style="grid-template-columns:repeat(auto-fill,minmax(160px,1fr))">${I.svgs.slice(0, 400).map(card).join('')}</div>` } : { type: 'note', text: 'No .svg files were found.' },
    (I.svgs || []).some((s) => !s.themeable) ? { type: 'note', html: '<span class="warn">Icons with fixed colours</span> do not follow text colour or dark mode. Use <code>currentColor</code> for fill or stroke.' } : null,
    (I.iconFonts || []).length || (I.glyphClasses || []).length ? { type: 'h', text: 'Icon fonts', count: (I.iconFonts || []).length + (I.glyphClasses || []).length, id: 'fonts' } : null,
    (I.glyphClasses || []).length ? { type: 'table', columns: ['Class', 'Glyph', 'Source'], rows: I.glyphClasses.map((g) => [`<span class="mono">${esc(g.selector)}</span>`, `<span class="mono">${esc(g.content)}</span>`, `<span class="dim">${esc(g.file)}:${g.line}</span>`]) } : null,
    (I.iconFonts || []).length ? { type: 'table', columns: ['Font family', 'Source'], rows: I.iconFonts.map((f) => [esc(f.family), `<span class="dim">${esc(f.file)}</span>`]) } : null,
  ];
}
function iconButtonsPage(m, X) {
  const B = m.icons?.buttons || [];
  return [{ type: 'note', text: 'Components that place icons in buttons: icon slots (icon, leftIcon, endIcon …), icon-only variants, the icon sizes used, and whether icon-only buttons have a name for screen readers.' },
    { type: 'table', filter: 'Filter…', caption: 'Icon buttons', columns: ['Component', 'Icon slots', 'Icon-only variant', 'Icon positions', 'Icon sizes', 'Accessible name'], rows: B.map((b) => [X.compLink(b.component), chips(b.slots) || '—', chips(b.iconOnlyVariant) || '—', chips([...new Set(b.buttons.map((x) => x.position))]) || '—', esc(b.iconSizes.map((x) => x + 'px').join(', ') || '—'), b.unnamedIconOnly ? `<span class="bad">${b.unnamedIconOnly} icon-only button${b.unnamedIconOnly > 1 ? 's' : ''} without a name</span>` : '<span class="ok">ok</span>']) }];
}
function iconMotionPage(m, X) {
  const I = m.icons || {};
  return [{ type: 'note', text: 'How icons move and react: rotation when a menu opens, spinners, nudges on hover, and colour, opacity or shadow changes, from CSS and from Tailwind classes on icon elements.' },
    { type: 'h', text: 'In CSS', count: (I.css || []).length, id: 'css' },
    { type: 'table', filter: 'Filter…', caption: 'Icon motion and effects in CSS', columns: ['Selector', 'Trigger', 'Kind', 'Property', 'Value', 'Tokens', 'Source'], rows: (I.css || []).map((x) => [`<span class="mono">${esc(short(x.selector, 50))}</span>`, esc(x.trigger || 'always'), esc(x.kind) + (x.reduced ? ' <span class="dim">(reduced motion)</span>' : ''), `<span class="mono">${esc(x.prop)}</span>`, `<span class="mono">${esc(short(x.value, 50))}</span>`, x.tokens.map(X.tokPill).join('') || '<span class="warn">hardcoded</span>', `<span class="dim">${esc(x.file)}:${x.line}</span>`]) },
    { type: 'h', text: 'In Tailwind classes', count: (I.tailwind || []).length, id: 'tailwind' },
    { type: 'table', filter: 'Filter…', caption: 'Icon motion and effects in Tailwind', columns: ['Component', 'Icon', 'Motion', 'Effects', 'Source'], rows: (I.tailwind || []).map((x) => [X.compLink(x.component), `<span class="mono">${esc(x.icon)}</span> <span class="dim">${esc(x.lib)}</span>`, x.motion.map((c) => `<span class="pill">${esc(c)}</span>`).join(''), x.effects.map((c) => `<span class="pill">${esc(c)}</span>`).join(''), `<span class="dim">${esc(x.file)}:${x.line}</span>`]) }];
}
function colourPage(m, X) {
  const allCols = m.tokens.list.filter((t) => t.color); const capped = capList(X, allCols, 2000); const cols = capped.list;
  return [{ type: 'note', text: 'Every colour token measured in OKLCH. Chroma is also shown as a share of the cusp: the most colour that hue can reach inside sRGB. Warmth runs from −1 (blue-cyan) to +1 (orange).' },
    { type: 'h', text: 'Ramps', count: (m.colour?.ramps || []).length, id: 'ramps' }, { type: 'html', html: (m.colour?.ramps || []).map((r) => `<h3 id="ramp-${slug(r.family)}">${esc(r.family)}</h3>${rampStrip(r)}`).join('') || '<p class="dim">No numbered colour ramps (like blue-100 … blue-900) were found.</p>' },
    { type: 'h', text: 'All colours', count: allCols.length, id: 'all' }, capped.note,
    { type: 'table', id: 'colour-all', filter: 'Filter colours…', sort: [['order', 'Name order'], ['lightness', 'Lightness'], ['chroma', 'Chroma'], ['hue', 'Hue'], ['warmth', 'Warmth'], ['usage', 'Most used']], caption: 'Colour metrics', columns: ['Token', 'Colour', 'Alpha', 'L', 'C', 'Of cusp', 'Hue', 'Warmth', 'On white', 'On black'],
      rows: cols.map((t, i) => ({ data: { sorder: i, slightness: t.color.oklch.l, schroma: t.color.oklch.c, shue: t.color.oklch.h ?? '', swarmth: t.color.warmth.score, susage: t.score ?? 0, tier: t.tier }, cells: [X.tokPill(t.name), `<div class="cell">${preview('color', t.resolved.default)}<span class="mono">${esc(t.color.hex)}</span></div>`, `${t.color.alpha}`, `${t.color.oklch.l}`, `${t.color.oklch.c}`, t.color.chromaOfCusp != null ? `${t.color.chromaOfCusp}%` : '—', t.color.oklch.h == null ? 'neutral' : `${t.color.oklch.h}° ${esc(t.color.hueName)}`, `${esc(t.color.warmth.label)} (${t.color.warmth.score})`, `<span class="${t.color.contrast.white >= 4.5 ? 'ok' : ''}">${t.color.contrast.white}:1</span>`, `<span class="${t.color.contrast.black >= 4.5 ? 'ok' : ''}">${t.color.contrast.black}:1</span>`] })) }];
}
function scalesPage(m, X) {
  const e = Object.entries(m.scales || {});
  return [{ type: 'note', text: 'Each group of number tokens analysed as a series: linear (a fixed step), geometric (a fixed ratio, with its musical name), Fibonacci, or irregular, plus how well it fits a 4px and 8px grid.' }, ...e.map(([cat, a]) => ({ type: 'html', html: `<h2 id="sc-${slug(cat)}">${esc(X.GT(cat))}</h2>${scaleChart(a)}` })), e.length ? null : { type: 'note', text: 'No groups with three or more number tokens were found.' }];
}
function valueTypesPage(m, X) {
  const list = m.tokens.list; const capped = capList(X, list, PAGE_ROWS);
  return [{ type: 'note', text: 'Tokens grouped by the kind of value they hold, whatever their category: numbers, times, strings, lengths, aliases and more.' }, capped.note, tokenGrid(m, X, list, { groupBy: (t) => t.resolvedType || 'empty', groupTitle: (g) => TYPE_LABEL[g] || g, id: 'grid-vt', label: 'Value types', compact: true })];
}
function duplicatesPage(m, X) {
  return [{ type: 'note', text: 'Tokens defined separately with the same value. The share is each token’s part of all uses in its group, counting uses through aliases. The most used one is canonical. An unlabelled duplicate takes a likely role from its peers, and is flagged when it matches a brand value.' },
    { type: 'table', filter: 'Filter…', caption: 'Duplicate values', columns: ['Value', 'Group', 'Tokens by share of use'], rows: m.issues.duplicates.slice(0, X.large ? 300 : Infinity).map((x) => [`<div class="cell">${preview(x.category, x.value)}<span class="mono">${esc(x.value)}</span></div>`, esc(X.GT(x.category)), x.tokens.map((t) => `<div class="cell">${X.tokPill(t.name)}<b>${t.percent}%</b><span class="dim">${t.uses} uses · ${esc(t.tier)}${t.name === x.canonical ? ' · canonical' : ''}${t.inferred ? ` · likely ${esc(X.GT(t.inferred.category))}` : ''}${t.brand ? ` · brand ${esc(t.brand.join(', '))}` : ''}</span></div>`).join('')]) }];
}
function layerSetPage(m, X, layer) {
  const list = layer === 'alias' ? m.tokens.list.filter((t) => t.aliasOf.length) : m.tokens.list.filter((t) => t.tier === layer);
  const text = { primitive: 'Raw values with no meaning of their own: the palette, the spacing scale, the type scale.', semantic: 'Roles that point at primitives: text colour, surface, action, padding inside a control.', component: 'Values scoped to one component, or named after it.', alias: 'Every token whose value is a reference to another token, with the chain down to the raw value.' }[layer];
  return [{ type: 'note', text }, capList(X, list, PAGE_ROWS).note, tokenGrid(m, X, list, { groupBy: (t) => t.collection, groupTitle: (g) => m.taxonomy.find((c) => c.id === g)?.title || g, id: 'grid-layer-' + layer, label: layer, compact: true })];
}
function brandSetPage(m, X, key, kind) {
  const list = m.tokens.list.filter((t) => t.values.some((v) => v.mode === key));
  return [{ type: 'note', text: kind === 'brand' ? `Tokens with a value for the ${key} brand. Everything else inherits the default.` : kind === 'kit' ? `Overrides that apply inside the ${key.slice(4)} kit.` : `Tokens with a ${key} value.` }, tokenGrid(m, X, list, { id: 'grid-' + slug(key), label: key, compact: true })];
}
function kitsPage(m, X) {
  const K = m.kits;
  return [{ type: 'note', html: 'Kits come from folders: <code>apps/&lt;name&gt;</code>, <code>packages/&lt;name&gt;</code>, admin / dashboard / backoffice, and user / customer / storefront / portal. Everything else is <b>shared</b>. Set <code>surfaces</code> in the config to change this.' },
    { type: 'table', caption: 'Kits', columns: ['Kit', 'Components', 'Tokens defined', 'Tokens used', 'Text styles'], rows: Object.entries(K.surfaces).map(([s, v]) => [`<b>${esc(s)}</b>`, Object.entries(v.components).map(([L, l]) => `<div><span class="dim">${esc(L)}:</span> ${l.map(X.compLink).join(', ')}</div>`).join(''), `${v.tokensDefined.length}`, `${v.tokensConsumed.length}`, esc(v.textStyles.join(', '))]) },
    { type: 'h', text: 'Same component in more than one kit', id: 'dup' }, { type: 'table', columns: ['Component', 'Copies'], rows: K.crossSurfaceDuplicates.map((d) => [`<b>${esc(d.component)}</b>`, d.copies.map((c) => `<div><span class="chip">${esc(c.surface)}</span> <span class="dim mono">${esc(c.file)}</span></div>`).join('')]) }];
}
function motionPage(m, X) {
  const mo = m.motion;
  const kf = mo.keyframes.map((k, j) => `<style>@keyframes dlk${j}{${k.frames.map((f) => `${cssVal(f.stop)}{${f.decls.map((d) => `${cssVal(d.prop)}:${cssVal(d.value)}`).join(';')}}`).join('')}}</style>`).join('');
  const trow = (x) => [`<span class="mono">${esc(short(x.selector, 50))}</span>`, `<span class="mono">${esc(x.prop)}</span>`, `<span class="mono">${esc(short(x.value, 60))}</span>`, x.tokens.map(X.tokPill).join('') || '<span class="warn">hardcoded</span>', `<span class="dim">${esc(x.file)}:${x.line}</span>`];
  return [{ type: 'note', html: `Where motion is applied. Motion tokens are in ${setLink(m, 'motion', 'Token sets › Motion')}${m.tokens.list.some((t) => t.collection === 'motion') ? '' : ' (none yet)'}.` }, { type: 'html', html: kf },
    { type: 'h', text: 'Keyframes', count: mo.keyframes.length, id: 'keyframes' }, { type: 'table', columns: ['Play', 'Name', 'Frames', 'Source'], rows: mo.keyframes.map((k, j) => [`<button type="button" class="kf" data-anim="dlk${j} 1.2s ease 1" aria-label="Play ${esc(k.name)}"></button>`, `<b class="mono">${esc(k.name)}</b>`, `<span class="mono dim">${k.frames.map((f) => `${esc(f.stop)} { ${esc(f.decls.map((d) => `${d.prop}: ${d.value}`).join('; '))} }`).join('<br>')}</span>`, `<span class="dim">${esc(k.file)}:${k.line}</span>`]) },
    { type: 'h', text: 'Transitions', count: mo.transitions.length, id: 'transitions' }, { type: 'table', filter: 'Filter…', columns: ['Selector', 'Property', 'Value', 'Tokens', 'Source'], rows: mo.transitions.map(trow) },
    { type: 'h', text: 'Animations', count: mo.animations.length, id: 'animations' }, { type: 'table', columns: ['Selector', 'Property', 'Value', 'Tokens', 'Source'], rows: mo.animations.map(trow) },
    { type: 'h', text: 'Reduced motion', count: mo.reducedMotion.length, id: 'reduced' }, mo.reducedMotion.length ? { type: 'table', columns: ['Selector', 'Property', 'Value', 'Tokens', 'Source'], rows: mo.reducedMotion.map(trow) } : { type: 'html', html: '<p class="warn">No prefers-reduced-motion override was found.</p>' },
    { type: 'h', text: 'JavaScript animation', count: mo.runtime.usages.length, id: 'js' }, { type: 'chips', items: mo.runtime.libs }, mo.runtime.usages.length ? { type: 'table', columns: ['Call', 'Duration', 'Ease', 'Source'], rows: mo.runtime.usages.map((u) => [`<span class="mono">${esc(u.call)}</span>`, esc(u.duration ?? ''), `<span class="mono">${esc(u.ease ?? '')}</span>`, `<span class="dim">${esc(u.file)}:${u.line}</span>`]) } : null];
}
function responsivePage(m, X) {
  const r = m.responsive; const pw = r.pwa; const dot = (n) => `<span class="chip ${n ? 'on' : ''}">${n ? 'yes' : 'no'}</span>`;
  return [{ type: 'note', html: `Approach: <b>${esc(r.approach)}</b> · ${Object.entries(r.buckets).map(([k, v]) => `${k} ${esc(v)}`).join(' · ')} · container-query rules: ${r.containerQueries}` },
    { type: 'h', text: 'Breakpoints in CSS', id: 'bp' }, { type: 'table', columns: ['Media query', 'Rules', 'Bucket'], rows: r.detected.map((b) => [`<span class="mono">${esc(b.query)}</span>`, `${b.rules}`, chips(b.buckets)]) },
    { type: 'h', text: 'PWA', id: 'pwa' }, { type: 'table', columns: ['Item', 'Found'], rows: [['Manifest', pw.manifest ? `<span class="ok">yes</span> <code>${esc(pw.manifest.file)}</code> · display ${esc(pw.manifest.display || '—')} · icons ${esc((pw.manifest.icons || []).join(', ') || '—')}` : '<span class="warn">no</span>'], ['Service worker', pw.serviceWorker.length ? esc(pw.serviceWorker.join(', ')) : '<span class="warn">no</span>'], ['Viewport meta', `<span class="mono">${esc(pw.viewport || '—')}</span>`], ['theme-color', esc(pw.themeColor || '—')]] },
    { type: 'h', text: 'Component × device', id: 'matrix' }, { type: 'table', filter: 'Filter…', columns: ['Component', 'Layer', 'Mobile', 'Tablet', 'Desktop', 'PWA', 'Touch'], rows: r.matrix.map((x) => [X.compLink(x.component), esc(x.layer), dot(x.mobile), dot(x.tablet), dot(x.desktop), dot(x.pwa), dot(x.touch)]) }];
}
function mappingPage(m, X) {
  const U = m.mapping.tokenUsage;
  return [X.large ? { type: 'note', html: `Large repo: showing the ${X.tokPage.size} semantic, component and most used tokens. The full mapping is in <code>design-library.json</code>.` } : null, { type: 'note', html: 'Each token from its alias chain down to the raw value, then the tokens, CSS rules, text styles and component states that use it. To see what a change moves, run <code>node scripts/design-library/build-model.mjs --impact --token-name</code>.' },
    { type: 'table', filter: 'Filter by token, selector or component…', caption: 'Token mapping', columns: ['Token', 'Chain → value', 'Aliased by', 'CSS rules & text styles', 'Components'], rows: (X.large ? m.tokens.list.filter((t) => X.tokPage.has(t.name)) : m.tokens.list).map((t) => { const u = U[t.name]; return [X.tokPill(t.name), `<span class="mono dim">${t.chain.map(esc).join(' → ')}</span><div class="mono">${esc(short(t.resolved.default, 40))}</div>`, u.aliasedBy.map(X.tokPill).join(''), [...u.textStyles.map((s) => `<span class="pill">${esc(s.style)} · ${esc(s.prop)}</span>`), ...u.styles.slice(0, 6).map((s) => `<span class="pill">${esc(short(s.selector, 30))} · ${esc(s.prop)}</span>`)].join('') + (u.styleCount > 6 ? ` <span class="dim">+${u.styleCount - 6}</span>` : ''), u.components.map((c) => `<div>${X.compLink(c.component)} <span class="dim">${esc(c.uses.slice(0, 4).map((x) => `${x.state}: ${x.prop}`).join(', '))}</span></div>`).join('')]; }) }];
}
function validationPage(m, X) {
  const D = m.diagnostics || { list: [], summary: {} }; const s = D.summary;
  const byCode = {}; for (const d of D.list) (byCode[d.code] ??= []).push(d);
  return [
    { type: 'stats', items: [[s.error ?? 0, 'errors', s.error ? 'bad' : 'ok'], [s.structural ?? 0, 'structural', s.structural ? 'bad' : 'ok'], [s.warning ?? 0, 'warnings', s.warning ? 'warn' : 'ok'], [s.info ?? 0, 'notes'], [(s.new?.error ?? 0) + (s.new?.warning ?? 0), 'new since baseline', (s.new?.error ?? 0) ? 'bad' : (s.new?.warning ?? 0) ? 'warn' : 'ok'], [s.fixed ?? 0, 'fixed since baseline', 'ok']] },
    { type: 'note', html: D.baseline?.source ? `Compared with the ${esc(D.baseline.source)}${D.baseline.source === 'baseline file' ? ` <code>${esc(D.baseline.file)}</code>` : ''}${D.baseline.created ? ` from ${esc(String(D.baseline.created).slice(0, 10))}` : ''}. With <code>--strict</code>, only <b>${esc(D.baseline.failOn)}</b> fail the run. Filter with <code>status:new</code>.` : 'No baseline yet, so every problem counts as new. Run <code>node scripts/design-library/build-model.mjs --update-baseline</code> to accept the current problems, then commit the baseline file.' },
    { type: 'md', text: `**When the input is broken.** Structural errors (unclosed CSS blocks, invalid JSON or YAML, alias loops, broken DTCG nodes, a crash) mean the input was not read as intended. With the save policy **${esc(D.policy || 'keep-last-good')}**, the last good output is kept, the new result goes to \`partial/\`, and a banner says so. Each file is written to a temporary name and then renamed, so a crash never leaves half a file. \`node scripts/design-library/build-model.mjs --restore\` puts the previous output back.\n\n**Fallbacks.** Category: DTCG type → name prefix → name rule → value shape → peers with the same value → Unclassified. Value: \`var(--x, fallback)\` is used when \`--x\` is missing. Mode: a missing dark or brand value inherits the default. Export: every \`var(--x)\` in \`exports/tokens.css\` carries the resolved value as its fallback. Report: a page that fails to render shows an error box; the rest of the report still works.` },
    m.guardrails ? { type: 'h', text: 'Guardrails', id: 'guardrails' } : null,
    m.guardrails ? { type: 'note', html: 'Limits and naming rules checked on every run. Change them under <code>guardrails</code> in design-library.config.json.' } : null,
    m.guardrails ? { type: 'table', caption: 'Guardrails', columns: ['Rule', 'Setting', 'Findings'], rows: Object.entries(m.guardrails).map(([k, v]) => { const code = { maxModesPerCollection: 'guard-max-modes', maxVariablesPerCollection: 'guard-max-variables', maxModeNameLength: 'guard-mode-name-length', maxNameLength: 'guard-name-length', forbiddenNameChars: 'guard-name-chars', forbidLeadingDollar: 'guard-leading-dollar', nameStyle: 'guard-name-style', modeNameStyle: 'guard-mode-name-style', maxAliasDepth: 'guard-alias-depth', maxGroupDepth: 'guard-group-depth', requireDescription: 'guard-description' }[k]; const n = code ? D.list.filter((d) => d.code === code).length : ''; return [`<span class="mono">${esc(k)}</span>`, `<span class="mono">${esc(Array.isArray(v) ? v.join(', ') || 'none' : String(v))}</span>`, code ? `<span class="${n ? 'warn' : 'ok'}">${n}</span>` : '']; }) } : null,
    D.list.some((d) => d.hint) ? { type: 'h', text: 'Setup hints', count: D.list.filter((d) => d.hint).length, id: 'hints' } : null,
    D.list.some((d) => d.hint) ? { type: 'note', text: 'Decisions a person makes once per repo. Each comes with the config to paste into design-library.config.json. Hints never fail a run.' } : null,
    D.list.some((d) => d.hint) ? { type: 'table', caption: 'Setup hints', columns: ['Hint', 'Config to paste'], rows: D.list.filter((d) => d.hint).map((d) => [esc(d.message), `<code>${esc(JSON.stringify(d.config))}</code>`]) } : null,
    { type: 'h', text: 'Problems', count: D.list.length, id: 'problems' },
    { type: 'table', filter: 'text, or status:error…', caption: 'Diagnostics', columns: ['Severity', 'Check', 'Where', 'Problem', 'How to fix'], rows: [...D.list].sort((a, b) => (b.new === true) - (a.new === true)).slice(0, 1500).map((d) => ({ data: { status: `${d.severity}${d.new ? ' new' : ' known'}` }, cells: [`<span class="sev ${esc(d.severity)}">${esc(d.severity)}</span>${d.new ? '<div style="font-size:12px"><b>new</b></div>' : ''}${d.structural ? '<div class="bad" style="font-size:12px">structural</div>' : ''}`, `<span class="mono">${esc(d.code)}</span>`, d.file ? `<span class="mono dim">${esc(d.file)}${d.line ? ':' + d.line : ''}${d.column ? ':' + d.column : ''}</span>` : '', `${esc(d.message)}${d.token && X.tokHref(d.token) ? `<div>${X.tokPill(d.token)}</div>` : ''}`, `<span class="dim">${esc(d.fix || '')}</span>`] })) },
    { type: 'h', text: 'By check', id: 'by-check' }, { type: 'table', columns: ['Check', 'Count', 'What it means'], rows: Object.entries(byCode).sort((a, b) => b[1].length - a[1].length).map(([c, l]) => [`<span class="mono">${esc(c)}</span>`, `${l.length}`, `<span class="dim">${esc(l[0].fix || '')}</span>`]) },
  ];
}
function issuesPage(m, X) {
  const I = m.issues; const cov = I.coverage;
  const sec = (key, title, cols, rows, doc) => [{ type: 'h', text: title, count: rows.length, id: 'iss-' + slug(key) }, doc ? { type: 'note', text: doc } : null, rows.length ? { type: 'table', columns: cols, rows: rows.slice(0, 300), caption: title } : { type: 'html', html: '<p class="ok">None.</p>' }];
  return [
    { type: 'note', html: cov.tokenized + cov.hardcoded ? `<b>${cov.percent}%</b> of styles use tokens: ${cov.tokenized} use tokens, ${cov.hardcoded} hardcoded.${cov.classes ? ` Counted: ${cov.css.tokenized + cov.css.hardcoded} CSS declarations and ${cov.classes.tokenized + cov.classes.framework + cov.classes.arbitrary} Tailwind classes (${cov.classes.tokenized} on project tokens, ${cov.classes.framework} on Tailwind's own scale, ${cov.classes.arbitrary} arbitrary values such as <code>p-[13px]</code>).` : ''}` : 'No style declarations were scanned yet, so there is no coverage to report.' },
    { type: 'table', caption: 'Coverage by set', columns: ['Set', 'Use tokens', 'Hardcoded', 'Coverage'], rows: Object.entries(cov.byCollection || {}).map(([k, v]) => [setLink(m, k, k), `${v.tokenized}`, `${v.hardcoded}`, `<div class="cell"><div class="bar" aria-hidden="true"><i style="width:${v.percent}%"></i></div>${v.percent}%</div>`]) },
    ...sec('hardcoded', 'Hardcoded values in CSS', ['Where', 'Selector', 'Property', 'Value', 'Should come from', 'Use instead'], I.hardcoded.map((h) => [`<span class="dim">${esc(h.file)}:${h.line}</span>`, `<span class="mono">${esc(short(h.selector, 40))}</span>`, `<span class="mono">${esc(h.prop)}</span>`, `<div class="cell">${preview(h.expected || '', h.value)}<span class="mono">${esc(h.value)}</span></div>`, esc(X.GT(h.expected)), h.suggest ? X.tokPill(h.suggest) : '<span class="dim">no matching token</span>'])),
    ...sec('tokenCandidates', 'Token candidates', ['Value', 'Set', 'Times', 'Properties'], (I.tokenCandidates || []).map((x) => [`<div class="cell">${preview(x.category, x.value)}<span class="mono">${esc(x.value)}</span></div>`, esc(X.GT(x.category)), `${x.count}`, chips(x.props.slice(0, 6))]), 'Values hardcoded three or more times with no token.'),
    ...sec('contrastFailures', 'Contrast below WCAG AA', ['Component', 'Variant · state', 'Colours', 'Ratio'], (I.contrastFailures || []).map((x) => [X.compLink(x.component), `${esc(x.variant)} · ${esc(x.state)}`, `<div class="cell">${preview('color', x.fg)}${esc(x.fg)} on ${preview('color', x.bg)}${esc(x.bg)}</div>`, `<b class="bad">${x.ratio}:1</b>`])),
    ...sec('layerSkips', 'Components using primitives directly', ['Component', 'Primitive tokens'], I.layerSkips.map((x) => [X.compLink(x.component), x.tokens.map(X.tokPill).join('')])),
    ...sec('rawSemantic', 'Semantic tokens holding raw values', ['Token', 'Set', 'Value'], (I.rawSemantic || []).map((x) => [X.tokPill(x.token), esc(X.GT(x.category)), `<span class="mono">${esc(x.value)}</span>`])),
    ...sec('undefinedRefs', 'Undefined var() references', ['Token', 'Where'], I.undefinedRefs.map((x) => [`<span class="mono">${esc(x.token)}</span>`, `<span class="dim">${esc(x.file)}:${x.line}</span>`])),
    ...sec('unused', 'Unused tokens', ['Token', 'Layer', 'Defined'], I.unused.map((x) => [X.tokPill(x.token), tier(x.tier), `<span class="dim">${esc(x.file)}:${x.line}</span>`])),
    ...sec('aliasChains', 'Alias chains longer than 3', ['Token', 'Chain'], I.aliasChains.map((x) => [X.tokPill(x.token), `<span class="mono">${x.chain.map(esc).join(' → ')}</span>`])),
    ...sec('missingModes', 'Semantic colours missing a dark value', ['Token'], I.missingModes.map((x) => [X.tokPill(x.token)])),
  ];
}
function taxonomyPage(m) {
  return [{ type: 'note', html: 'Every token type the scanner knows, as set › group. Add a type in <code>scripts/design-library/taxonomy.mjs</code>, or move one token with <code>overrides.category</code> in the config.' },
    { type: 'table', filter: 'Filter types…', caption: 'Token types', columns: ['Set', 'Group', 'Id', 'CSS properties', 'Found'], rows: m.taxonomy.flatMap((c) => [{ group: esc(c.title), note: esc(c.doc || '') }, ...c.groups.map((g) => [esc(c.title), `<b>${esc(g.title)}</b>${g.doc ? `<div class="dim">${esc(g.doc)}</div>` : ''}`, `<span class="mono">${esc(g.category)}</span>`, `<span class="mono dim">${esc((g.props || []).join(', '))}</span>`, `${m.tokens.list.filter((t) => t.category === g.category).length}`])]) }];
}
function exportsPage(m) {
  const f = [['design-library.json', 'Everything in this report, as data'], ['tokens.dtcg.json', 'Every token in W3C DTCG format; extra detail in $extensions'], ['tokens.studio.json', 'Tokens Studio token sets (primitives, semantic, component, mode, brand, kit) with $themes'], ['component-tokens.json', 'Component tokens: component › variant › state › property'], ['exports/tokens.css', 'CSS variables with dark, brand, kit and breakpoint blocks; every var() carries a fallback'], ['exports/tokens.scss', 'SCSS variables'], ['exports/tokens.ts', 'Typed TypeScript map'], ['exports/tailwind.preset.js', 'Tailwind preset'], ['exports/component-tokens.css', 'Proposed component tokens'], ['diagnostics.json', 'Every validation result'], ['status.json', 'What the last run kept or replaced'], ['CHANGES.md', 'Changes since the previous run']];
  return [{ type: 'table', caption: 'Files', columns: ['File', 'Contents'], rows: f.map(([a, b]) => [`<a href="${a}">${a}</a>`, esc(b)]) }];
}

/* ============================================================== assemble */
export function renderHTML(m) {
  const X = indexes(m);
  const pages = []; const nav = [];
  const add = (id, title, crumb, blocks, prose = false) => pages.push({ id, title, crumb, blocks, prose });
  const item = (id, label, n, icon = '') => `<a href="#/${esc(id)}">${icon}<span>${esc(label)}</span>${n != null ? `<span class="cnt">${n}</span>` : ''}</a>`;
  const folder = (label, n, inner) => `<details class="fold"><summary>${ICON.folder}<span>${esc(label)}</span>${n != null ? `<span class="cnt">${n}</span>` : ''}</summary><div class="tree">${inner}</div></details>`;
  const section = (label, inner, open = true) => nav.push(`<details class="sec"${open ? ' open' : ''}><summary>${esc(label)}</summary>${inner}</details>`);
  // Short labels drop the group words ("color/palette/brand/500" -> "brand/500"). Use the full name instead when the short
  // one would lose the token's own last word ("sidebar" for sidebar-ring) or match another item in the same list.
  const tokenItems = (list) => {
    const shown = list.filter((t) => X.tokPage.has(t.name) && X.tokHref(t.name)).slice(0, X.large ? 60 : 400);
    const last = (t) => t.display.split(/[-./]/).pop();
    const short = shown.map((t) => { const s = t.group.slice(2).join('/') || t.display; return s.split(/[-./]/).pop() === last(t) ? s : t.display; });
    const count = {}; short.forEach((s) => { count[s] = (count[s] || 0) + 1; });
    return shown.map((t, i) => item(X.tokHref(t.name), count[short[i]] > 1 ? t.display : short[i])).join('');
  };

  add('overview', 'Overview', '', overviewPage(m, X));
  const libDocs = m.docs.pages.filter((p) => p.group === 'Library');
  for (const p of libDocs) add('doc-' + p.id, p.title, 'Library', [{ type: 'md', text: p.markdown }], true);
  section('Library', item('overview', 'Overview', null, ICON.page) + libDocs.map((p) => item('doc-' + p.id, p.title, null, ICON.page)).join(''));

  // Token sets
  const T = m.tokens.list; let ts = '';
  { let inner = ''; for (const col of m.taxonomy) { const l = T.filter((t) => t.collection === col.id); if (!l.length) continue; add('set-cat-' + col.id, col.title, 'Token sets › By category', categorySetPage(m, X, col));
      const groups = col.groups.filter((g) => l.some((t) => t.category === g.category));
      inner += folder(col.title, l.length, item('set-cat-' + col.id, 'All ' + col.title.toLowerCase()) + groups.map((g) => folder(g.title, l.filter((t) => t.category === g.category).length, tokenItems(l.filter((t) => t.category === g.category)))).join('')); }
    ts += folder('By category', new Set(T.map((t) => t.collection)).size, inner); }
  { let inner = ''; for (const L of ['primitive', 'semantic', 'component', 'alias']) { const n = L === 'alias' ? T.filter((t) => t.aliasOf.length).length : T.filter((t) => t.tier === L).length; if (!n) continue; add('set-layer-' + L, { primitive: 'Primitives', semantic: 'Semantic', component: 'Component', alias: 'Aliases' }[L], 'Token sets › By layer', layerSetPage(m, X, L)); inner += item('set-layer-' + L, { primitive: 'primitives', semantic: 'semantic', component: 'component', alias: 'aliases' }[L], n); }
    ts += folder('By layer', null, inner); }
  { const by = {}; for (const r of m.foundry.componentTokens) (by[r.component] ??= []).push(r); let inner = '';
    for (const [c, rows] of Object.entries(by)) { const id = 'set-comp-' + slug(c); add(id, X.dn(c), 'Token sets › By component', componentSetPage(m, X, c, rows)); inner += item(id, X.dn(c).toLowerCase(), rows.length); }
    if (inner) ts += folder('By component', Object.keys(by).length, inner); }
  { const brands = m.kits.brands || []; const modes = (m.kits.colorModes || []).filter((x) => x !== 'default'); const kits = m.kits.kitModes || []; let inner = '';
    for (const b of brands) { add('set-brand-' + slug(b), b, 'Token sets › By brand', brandSetPage(m, X, b, 'brand')); inner += item('set-brand-' + slug(b), b, T.filter((t) => t.values.some((v) => v.mode === b)).length); }
    for (const md of modes) { add('set-mode-' + slug(md), modeLabel(md) + ' mode', 'Token sets › By brand & mode', brandSetPage(m, X, md, 'mode')); inner += item('set-mode-' + slug(md), md + ' mode', T.filter((t) => t.values.some((v) => v.mode === md)).length); }
    for (const k of kits) { add('set-kit-' + slug(k), modeLabel(k), 'Token sets › By brand & kit', brandSetPage(m, X, k, 'kit')); inner += item('set-kit-' + slug(k), k.replace('kit:', 'kit: '), T.filter((t) => t.values.some((v) => v.mode === k)).length); }
    if (inner) ts += folder('By brand & mode', brands.length + modes.length + kits.length, inner); }
  section('Token sets', ts);

  // token pages
  for (const t of T.filter((x) => X.tokPage.has(x.name))) add(X.tokHref(t.name), t.group.slice(2).join('/') || t.display, `Token sets › ${X.GT(t.category)}`, tokenPage(m, X, t));

  // Styles
  add('styles-text', 'Text styles', 'Styles', textStylesPage(m, X));
  let st = item('styles-text', 'Text', m.styles.text.length, ICON.box);
  for (const k of ['color', 'effect', 'layout', 'motion', 'scroll']) { const n = (m.styles.kinds?.[k] || []).length; if (!n) continue; add('styles-' + k, k[0].toUpperCase() + k.slice(1) + ' styles', 'Styles', styleKindPage(m, X, k)); st += item('styles-' + k, k[0].toUpperCase() + k.slice(1), n, ICON.box); }
  add('motion', 'Motion in use', 'Styles', motionPage(m, X)); st += item('motion', 'Motion in use', m.motion.keyframes.length + m.motion.transitions.length, ICON.box);
  section('Styles', st);

  // Components
  add('components', 'All components', 'Components', componentsIndexPage(m, X)); let cs = item('components', 'All components', m.components.list.length, ICON.page);
  for (const L of m.components.layerOrder) { const list = m.components.list.filter((c) => c.layer === L); if (!list.length) continue; add('layer-' + L, L[0].toUpperCase() + L.slice(1), 'Components', componentsIndexPage(m, X, L)); cs += folder(L[0].toUpperCase() + L.slice(1), list.length, item('layer-' + L, 'Overview') + list.map((c) => item(X.compHref(c.name), X.dn(c.name))).join('')); for (const c of list) add(X.compHref(c.name), X.dn(c.name), `Components › ${L}`, componentPage(m, X, c)); }
  section('Components', cs);

  // Icons
  add('icons', 'Icon library', 'Icons', iconsLibraryPage(m, X)); add('icon-buttons', 'Icon buttons', 'Icons', iconButtonsPage(m, X)); add('icon-motion', 'Icon motion & effects', 'Icons', iconMotionPage(m, X));
  section('Icons', [['icons', 'Library', (m.icons?.summary?.svgFiles ?? 0) + (m.icons?.summary?.iconsUsed ?? 0)], ['icon-buttons', 'Icon buttons', (m.icons?.buttons || []).length], ['icon-motion', 'Motion & effects', (m.icons?.css || []).length + (m.icons?.tailwind || []).length], ...(T.some((t) => t.collection === 'icon') ? [['set-cat-icon', 'Icon tokens', T.filter((t) => t.collection === 'icon').length]] : [])].map(([a, b, n]) => item(a, b, n, ICON.box)).join(''));

  // Analysis
  add('colour', 'Colour science', 'Analysis', colourPage(m, X)); add('scales', 'Scales', 'Analysis', scalesPage(m, X)); add('value-types', 'Value types', 'Analysis', valueTypesPage(m, X)); add('duplicates', 'Duplicates', 'Analysis', duplicatesPage(m, X));
  add('kits', 'UI kits', 'Analysis', kitsPage(m, X)); add('responsive', 'Responsive & PWA', 'Analysis', responsivePage(m, X)); add('mapping', 'Mapping', 'Analysis', mappingPage(m, X));
  section('Analysis', [['colour', 'Colour science', T.filter((t) => t.color).length], ['scales', 'Scales', Object.keys(m.scales || {}).length], ['value-types', 'Value types', (m.valueTypes || []).length], ['duplicates', 'Duplicates', m.issues.duplicates.length], ['kits', 'UI kits', Object.keys(m.kits.surfaces).length], ['responsive', 'Responsive & PWA', null], ['mapping', 'Mapping', null]].map(([a, b, n]) => item(a, b, n, ICON.page)).join(''));

  // Quality
  add('data-map', 'Data map', 'Quality', dataMapPage(m)); add('validation', 'Validation', 'Quality', validationPage(m, X)); add('issues', 'Issues', 'Quality', issuesPage(m, X)); add('token-types', 'Token types', 'Quality', taxonomyPage(m));
  section('Quality', item('data-map', 'Data map', (m.meta.sources || []).filter((x) => x.files).length, ICON.page) + item('validation', 'Validation', (m.diagnostics?.summary?.error ?? 0) + (m.diagnostics?.summary?.warning ?? 0), ICON.check) + item('issues', 'Issues', m.issues.hardcoded.length + m.issues.unused.length, ICON.check) + item('token-types', 'Token types', null, ICON.page));

  // Docs
  const groups = [...new Set(m.docs.pages.filter((p) => p.group !== 'Library').map((p) => p.group))];
  for (const g of groups) { const ps = m.docs.pages.filter((x) => x.group === g); for (const p of ps) add('doc-' + p.id, p.title, g, [{ type: 'md', text: p.markdown }, p.file ? { type: 'note', html: `Source: <code>${esc(p.file)}</code>` } : null], true); section(g, ps.map((p) => item('doc-' + p.id, p.title, null, ICON.page)).join(''), false); }
  for (const p of EXTRA_PAGES) { add(p.id, p.title, p.group, p.blocks(m)); section(p.group || 'More', item(p.id, p.title, null, ICON.page)); }
  add('exports', 'Exports', 'Files', exportsPage(m)); section('Files', item('exports', 'Exports', null, ICON.page), false);

  const renderPage = (p) => { let body; try { body = p.blocks.filter(Boolean).map(renderBlock).join('\n'); } catch (e) { body = `<div role="alert" class="card bad"><b>This page could not be drawn.</b> ${esc(e.message)}. The rest of the report is unaffected; the data is in design-library.json.</div>`; }
    return `<section class="page${p.prose ? ' prose' : ''}" id="p-${esc(p.id)}" data-title="${esc(p.title)}" aria-labelledby="h-${esc(p.id)}" hidden>${p.crumb ? `<p class="crumb">${esc(p.crumb)}</p>` : ''}<h1 id="h-${esc(p.id)}">${esc(p.title)}</h1>${body}</section>`; };
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Design library · ${esc(m.meta.root)}</title><style>${CSS}</style></head>
<body><a class="skip" href="#main">Skip to content</a>
<header class="top"><a class="logo" href="#/overview">Design library<small>${esc(m.meta.root)}</small></a><button type="button" class="menu" id="menu" aria-controls="side" aria-expanded="false">Menu</button>
<div class="search" role="search"><label for="q" class="sr">Search the menu</label><svg class="ico" viewBox="0 0 16 16" aria-hidden="true"><circle cx="7" cy="7" r="4.5" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M10.5 10.5l3 3" stroke="currentColor" stroke-width="1.5"/></svg><input id="q" type="search" maxlength="80" placeholder="Search" autocomplete="off" aria-describedby="qmsg"><kbd aria-hidden="true">/</kbd></div><span id="qmsg" class="sr" aria-live="polite"></span>
<div class="toplinks"><a href="#/validation">Validation</a><a href="#/exports">Exports</a><button type="button" class="theme" id="theme">Dark theme</button></div></header>
<div class="layout"><nav class="side" id="side" aria-label="Library">${nav.join('')}</nav>
<div class="content"><main id="main" tabindex="-1">${pages.map(renderPage).join('\n')}</main><aside class="toc" aria-label="On this page"></aside></div></div>
<script>${JS}</script></body></html>`;
}
