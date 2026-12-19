(function(){
const $ = (s, el=document) => el.querySelector(s);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const KEY = 'guri-fridge-v1';
const STORE = {fridge:'냉장', freezer:'냉동', room:'실온'};
const STORE_ICON = {fridge:'🧊', freezer:'❄️', room:'🏠'};
const todayIso = () => { const d=new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; };
const fmtD = (iso) => { const [y,m,d]=iso.split('-'); return `${+m}/${+d}`; };
const ddTxt = (n) => n<0 ? `${-n}일 지남` : n===0 ? 'D-day' : `D-${n}`;
const expTable = (name, st) => st==='room' ? 'fridge' : st;

function fix(s){ s = s || L.emptyState(); s.recentBought = s.recentBought || []; s.shopping = s.shopping || {used:[],needed:[],extra:[]}; s.shopping.extra = s.shopping.extra || []; s.shopping.needed = s.shopping.needed || []; s.shopping.checked = s.shopping.checked || []; s.savedRecipes = s.savedRecipes || []; s.overrides = s.overrides || {}; s.usage = s.usage || {}; s.boughtInfo = s.boughtInfo || {}; s.items = s.items || {}; s.waste = s.waste || []; s.meals = s.meals || {}; s.savedRecipes.forEach(r=>{ if(!r.cuisine) r.cuisine=L.cuisineOf(r.name); }); return L.migrate(s, D.categoryOf); }
function load(){
  try { const t = localStorage.getItem(KEY); if (t) return fix(JSON.parse(t)); } catch(e){}
  return fix(null);
}
function save(){ try { localStorage.setItem(KEY, JSON.stringify(S)); } catch(e){} if (window.Cloud) window.Cloud.push(S); }
let S = load();
let undoState = null;
let editBought = false;
let editStatus = false;

/* ---------- 공통 ---------- */
const app = $('#app');
let view = 'home', sub = {};
function go(v, opts={}){ view=v; sub={...opts, cat: opts.cat || 'all'}; editBought=false; editStatus=false; render(); window.scrollTo(0,0); }
const IC = {
 add:'<path d="M4 13v5a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5"/><path d="M12 3v11m-4-4 4 4 4-4"/>',
 use:'<path d="M4 13v5a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5"/><path d="M12 14V3m-4 4 4-4 4 4"/>',
 list:'<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4.5V3h6v1.5M9 10h6M9 14h6M9 18h3"/>',
 pot:'<path d="M4 10h16v6a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4z"/><path d="M2 10h20M9 6c0-1 1-1 1-2M14 6c0-1 1-1 1-2"/>',
 back:'<path d="M15 5l-7 7 7 7"/>',
 cam:'<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
 plus:'<path d="M12 5v14M5 12h14"/>',
 cart:'<path d="M3 4h2l2.4 11h10.2L20 8H6.3"/><circle cx="9" cy="19" r="1.4"/><circle cx="17" cy="19" r="1.4"/>',
 spark:'<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 16l.7 1.8 1.8.7-1.8.7L19 21l-.7-1.8-1.8-.7 1.8-.7z"/>',
 x:'<path d="M6 6l12 12M18 6L6 18"/>',
 home:'<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/>',
};
IC.cal='<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/>';
const ico = (k) => `<svg class="i" viewBox="0 0 24 24">${IC[k]}</svg>`;
const SECT = { add:['p','add','재료 넣기'], status:['y','list','재료 현황'], shop:['s','cart','장보기 목록'], recipe:['v','pot','추천 요리'], meal:['m','cal','식단'] };
function top(key){ const [c,i,t]=SECT[key]; return `<div class="top"><button class="back" data-go="home" aria-label="홈으로">${ico('back')}</button><h2><span class="ic ${c}">${ico(i)}</span>${t}</h2></div>`; }
function navHTML(){ return `<nav class="nav"><div><button data-go="home">${ico('home')}홈</button>${Object.entries(SECT).map(([k,[c,i,t]])=>`<button data-go="${k}" class="${view===k?'on':''}">${ico(i)}${t}</button>`).join('')}</div></nav>`; }

function toast(msg, undo){
  document.querySelectorAll('.toast').forEach(t=>t.remove());
  const el = document.createElement('div'); el.className='toast';
  el.innerHTML = `<span>${esc(msg)}</span>` + (undo ? '<button>되돌리기</button>' : '');
  if (undo) el.querySelector('button').onclick = () => { S = undoState; save(); el.remove(); render(); };
  document.body.appendChild(el); setTimeout(()=>el.remove(), 3500);
}
function commit(next, msg, canUndo){ undoState = S; S = next; save(); closeSheet(); render(); if (msg) toast(msg, canUndo); }
function sheet(html, onMount){
  closeSheet();
  const d = document.createElement('div'); d.className='dim'; d.id='dim';
  d.innerHTML = `<div class="sheet">${html}</div>`;
  d.addEventListener('click', e => { if (e.target===d) closeSheet(); });
  document.body.appendChild(d); if (onMount) onMount(d.firstChild);
}
function closeSheet(){ const d=$('#dim'); if (d) d.remove(); if (pendingRemote){ pendingRemote=false; render(); } }
let pendingRemote = false;
function applyRemote(state){
  S = fix(state); try { localStorage.setItem(KEY, JSON.stringify(S)); } catch(e){}
  if ($('#dim')) { pendingRemote = true; return; }
  if (view!=='login') render();
}
function confirmBox(msg, okTxt, onOk){
  sheet(`<h3>${esc(msg)}</h3><div class="row"><button class="act w" id="no">취소</button><button class="act" id="ok">${esc(okTxt)}</button></div>`, el=>{
    $('#no',el).onclick=closeSheet; $('#ok',el).onclick=()=>{closeSheet(); onOk();};
  });
}
app.addEventListener('click', e => { const b=e.target.closest('[data-go]'); if (b) go(b.dataset.go); });

/* ---------- 메인 ---------- */
const RACCOONS = `<svg class="rc" viewBox="0 0 300 170" aria-label="너구리 커플">
<g transform="translate(78,98)">
 <ellipse cx="0" cy="52" rx="44" ry="18" fill="#F1E4D8"/>
 <ellipse cx="0" cy="30" rx="36" ry="32" fill="#B9ADA5"/><ellipse cx="0" cy="38" rx="22" ry="20" fill="#F4EEE8"/>
 <circle cx="-34" cy="-38" r="13" fill="#8E817A"/><circle cx="34" cy="-38" r="13" fill="#8E817A"/>
 <circle cx="-34" cy="-38" r="6" fill="#F4BFC4"/><circle cx="34" cy="-38" r="6" fill="#F4BFC4"/>
 <ellipse cx="0" cy="-12" rx="46" ry="40" fill="#B9ADA5"/>
 <path d="M-40 -14 Q-20 -30 0 -14 Q20 -30 40 -14 Q32 6 14 2 Q0 -4 -14 2 Q-32 6 -40 -14Z" fill="#5E524C"/>
 <ellipse cx="0" cy="8" rx="20" ry="15" fill="#F4EEE8"/>
 <circle cx="-17" cy="-12" r="5.5" fill="#fff"/><circle cx="17" cy="-12" r="5.5" fill="#fff"/>
 <circle cx="-16" cy="-12" r="3.4" fill="#3A302C"/><circle cx="18" cy="-12" r="3.4" fill="#3A302C"/>
 <ellipse cx="0" cy="2" rx="5" ry="3.6" fill="#3A302C"/><path d="M-5 9 Q0 13 5 9" stroke="#3A302C" stroke-width="2" fill="none" stroke-linecap="round"/>
 <ellipse cx="-28" cy="6" rx="7" ry="4" fill="#F4BFC4" opacity=".8"/><ellipse cx="28" cy="6" rx="7" ry="4" fill="#F4BFC4" opacity=".8"/>
 <path d="M30 40 Q62 34 66 6" stroke="#B9ADA5" stroke-width="14" fill="none" stroke-linecap="round"/>
 <path d="M54 22 l9 -6 M58 32 l10 -3" stroke="#5E524C" stroke-width="5" stroke-linecap="round"/>
</g>
<g transform="translate(222,98)">
 <ellipse cx="0" cy="52" rx="40" ry="16" fill="#F1E4D8"/>
 <ellipse cx="0" cy="30" rx="32" ry="30" fill="#C9BDB5"/><ellipse cx="0" cy="38" rx="20" ry="18" fill="#F7F1EB"/>
 <circle cx="-31" cy="-36" r="12" fill="#9E918A"/><circle cx="31" cy="-36" r="12" fill="#9E918A"/>
 <circle cx="-31" cy="-36" r="5.5" fill="#F4BFC4"/><circle cx="31" cy="-36" r="5.5" fill="#F4BFC4"/>
 <ellipse cx="0" cy="-12" rx="42" ry="37" fill="#C9BDB5"/>
 <path d="M-37 -14 Q-18 -28 0 -14 Q18 -28 37 -14 Q30 4 13 1 Q0 -4 -13 1 Q-30 4 -37 -14Z" fill="#6E625C"/>
 <ellipse cx="0" cy="7" rx="18" ry="14" fill="#F7F1EB"/>
 <circle cx="-15" cy="-12" r="5.5" fill="#fff"/><circle cx="15" cy="-12" r="5.5" fill="#fff"/>
 <circle cx="-16" cy="-12" r="3.4" fill="#3A302C"/><circle cx="14" cy="-12" r="3.4" fill="#3A302C"/>
 <path d="M-22 -19 l-5 -3 M22 -19 l5 -3" stroke="#3A302C" stroke-width="1.8" stroke-linecap="round"/>
 <ellipse cx="0" cy="1" rx="4.5" ry="3.3" fill="#3A302C"/><path d="M-5 8 Q0 12 5 8" stroke="#3A302C" stroke-width="2" fill="none" stroke-linecap="round"/>
 <ellipse cx="-26" cy="5" rx="7" ry="4" fill="#F4BFC4"/><ellipse cx="26" cy="5" rx="7" ry="4" fill="#F4BFC4"/>
 <g transform="translate(22,-46) rotate(18)"><path d="M0 0 L-14 -9 L-14 9Z M0 0 L14 -9 L14 9Z" fill="#E48F98"/><circle r="4.5" fill="#F4BFC4"/></g>
 <path d="M-28 40 Q-58 34 -62 6" stroke="#C9BDB5" stroke-width="13" fill="none" stroke-linecap="round"/>
</g>
<path d="M150 54 C150 44 136 40 132 50 C128 40 114 44 114 54 C114 66 132 76 132 76 C132 76 150 66 150 54Z" transform="translate(18,-6)" fill="#E48F98"/>
<circle cx="120" cy="30" r="4" fill="#F4BFC4"/><circle cx="186" cy="24" r="3" fill="#CFE5D2"/><circle cx="196" cy="44" r="2.5" fill="#F4BFC4"/>
</svg>`;
const EMO = {계란:'🥚',메추리알:'🥚',대파:'🌿',쪽파:'🌿',양파:'🧅',감자:'🥔',고구마:'🍠',당근:'🥕',애호박:'🥒',호박:'🎃',배추:'🥬',양배추:'🥬',무:'🥬',시금치:'🥬',콩나물:'🌱',숙주:'🌱',고추:'🌶️',청양고추:'🌶️',오이:'🥒',상추:'🥬',깻잎:'🌿',브로콜리:'🥦',파프리카:'🫑',피망:'🫑',토마토:'🍅',방울토마토:'🍅',마늘:'🧄',부추:'🌿',가지:'🍆',양상추:'🥬',생강:'🫚',
 버섯:'🍄',팽이버섯:'🍄',새송이버섯:'🍄',표고버섯:'🍄',느타리버섯:'🍄',양송이버섯:'🍄',
 돼지고기:'🥩',삼겹살:'🥓',목살:'🥩',앞다리살:'🥩',소고기:'🥩',등심:'🥩',안심:'🥩',차돌박이:'🥩',소불고기:'🥩',불고기:'🥩',다진고기:'🥩',닭고기:'🍗',닭가슴살:'🍗',닭다리:'🍗',오리고기:'🦆',
 베이컨:'🥓',햄:'🍖',스팸:'🥫',소시지:'🌭',어묵:'🍢',맛살:'🦀',
 고등어:'🐟',연어:'🍣',오징어:'🦑',새우:'🦐',조개:'🦪',바지락:'🦪',굴:'🦪',참치캔:'🥫',멸치:'🐟',김:'🍙',미역:'🌊',낙지:'🐙',쭈꾸미:'🐙',갈치:'🐟',
 우유:'🥛',치즈:'🧀',버터:'🧈',요거트:'🥛',생크림:'🥛',두유:'🥛',두부:'⬜',순두부:'⬜',연두부:'⬜',
 쌀:'🍚',현미:'🍚',라면:'🍜',국수:'🍜',소면:'🍜',우동면:'🍜',스파게티면:'🍝',떡:'🍡',떡국떡:'🍡',떡볶이떡:'🍡',식빵:'🍞',빵:'🥐',밀가루:'🌾',
 만두:'🥟',냉동만두:'🥟',돈까스:'🍖',치킨너겟:'🍗',피자:'🍕',아이스크림:'🍨',
 김치:'🥬',깍두기:'🥬',진미채:'🦑',진미채볶음:'🦑',멸치볶음:'🐟',장조림:'🥩',콩자반:'🫘',시금치나물:'🥬',무생채:'🥕',어묵볶음:'🍢',
 사과:'🍎',바나나:'🍌',귤:'🍊',오렌지:'🍊',딸기:'🍓',포도:'🍇',배:'🍐',키위:'🥝',레몬:'🍋',블루베리:'🫐',수박:'🍉',참외:'🍈',복숭아:'🍑',감:'🍅',아보카도:'🥑',
 주스:'🧃',오렌지주스:'🧃',콜라:'🥤',사이다:'🥤',탄산수:'🫧',맥주:'🍺',커피:'☕',생수:'💧'};
EMO.두부='🧈'; EMO.순두부='🧈'; EMO.연두부='🧈';
const CAT = Object.fromEntries(D.CATS.map(c=>[c.id,c]));
const catOf = (n) => (S.items[n] && CAT[S.items[n].cat] ? S.items[n].cat : (D.categoryOf(n) || 'etc'));
const emo = (n) => (S.items[n] && S.items[n].emoji) || EMO[n] || CAT[catOf(n)].emoji;
// 분류 탭: counts = {분류id: 개수}, all = 개수 없는 분류도 보이기
function catBar(cur, counts, all){
  const total = Object.values(counts).reduce((a,b)=>a+b,0);
  const cats = D.CATS.filter(c=> all || counts[c.id]).map((c,i)=>({c,i})).sort((a,b)=>(counts[b.c.id]||0)-(counts[a.c.id]||0) || a.i-b.i).map(x=>x.c);
  return `<div class="catbar" role="tablist"><button data-cat="all" class="${cur==='all'?'on':''}"><span class="ce">🗂️</span><span class="cn">전체</span>${total?`<i>${total}</i>`:''}</button>${cats.map(c=>`<button data-cat="${c.id}" class="${cur===c.id?'on':''}"><span class="ce">${c.emoji}</span><span class="cn">${c.name}</span>${counts[c.id]?`<i>${counts[c.id]}</i>`:''}</button>`).join('')}</div>`;
}
function countBy(names){ const m={}; for (const n of names){ const c=catOf(n); m[c]=(m[c]||0)+1; } return m; }
const catScroll = {};  // 화면별 분류 탭 스크롤 위치 기억
function mountCatBar(){
  const bar = app.querySelector('.catbar'); if (!bar) return;
  const k = view + (sub.shop||'');
  if (catScroll[k] != null) bar.scrollLeft = catScroll[k];
  const on = bar.querySelector('.on');   // 고른 탭이 화면 밖이면 보이게
  if (on && (on.offsetLeft < bar.scrollLeft || on.offsetLeft + on.offsetWidth > bar.scrollLeft + bar.clientWidth)) bar.scrollLeft = on.offsetLeft - 8;
  bar.addEventListener('scroll', ()=>{ catScroll[k] = bar.scrollLeft; }, { passive:true });
  bar.querySelectorAll('[data-cat]').forEach(b=>b.onclick=()=>{ catScroll[k] = bar.scrollLeft; sub.cat=b.dataset.cat; render(); });
}
/* 이모지 고르기 */
const EMOJI_SET = ['🥩','🍖','🥓','🍗','🦆','🌭','🥫','🐟','🍣','🦐','🦑','🐙','🦪','🦀','🥬','🥦','🥒','🥕','🧅','🧄','🥔','🍠','🌽','🌶️','🫑','🍅','🍆','🌿','🌱','🍄','🎃','🫛','🍎','🍐','🍊','🍋','🍌','🍉','🍇','🍓','🫐','🍈','🍑','🥝','🥑','🥥','🥚','🧈','🧀','🥛','🍚','🍜','🍝','🍞','🥐','🥖','🥯','🍡','🥟','🍕','🍔','🍱','🫘','🍯','🧃','🥤','☕','🍺','🍶','🍨','🍰','🍫','🍪','📦'];
function pickEmoji(cur, onPick){
  sheet(`<h3>이모지 고르기</h3><div class="emogrid">${EMOJI_SET.map(e=>`<button data-e="${e}" class="${e===cur?'on':''}">${e}</button>`).join('')}</div>
    <div class="lbl" style="margin-top:14px">목록에 없으면 직접 입력</div><div class="row" style="margin:0"><input class="inp" id="ei" maxlength="4" placeholder="🙂" style="flex:1"><button class="act g" id="eok" style="flex:0 0 auto;min-width:96px">확인</button></div>`, el=>{
    el.querySelectorAll('[data-e]').forEach(b=>b.onclick=()=>onPick(b.dataset.e));
    $('#eok',el).onclick=()=>{ const v=$('#ei',el).value.trim(); if (v) onPick([...v].slice(0,2).join('')); };
  });
}
// 새 재료가 생기면 Gemini가 이모지를 골라 줌 (형이 직접 고른 건 그대로 둠)
async function autoEmoji(name){
  try {
    const t = await Cloud.gemini(`식재료 "${name}"에 가장 잘 어울리는 음식 이모지 1개를 골라 JSON으로만 답해: {"emoji":"🥩"}`);
    const j = L.parseAiJson(t); const e = j && typeof j.emoji==='string' ? [...j.emoji.trim()].slice(0,2).join('') : '';
    if (!e || /[A-Za-z0-9가-힣]/.test(e)) return;
    if (S.items[name] && S.items[name].emoji) return;
    S = L.setItem(S, name, { emoji:e }); save(); if (!$('#dim')) render();
  } catch(e){}
}
const SHELF_ORDER = ['freezer','fridge','room'];
function fridgeHTML(inv, mode, editing){
  return `<div class="fridge">${SHELF_ORDER.map(k=>{
    const its = inv.filter(i=>i.storage===k);
    if (!its.length && sub.cat && sub.cat!=='all') return '';
    return `<section class="comp ${k}"><div class="comp-h"><span>${STORE_ICON[k]} ${STORE[k]}</span><em>${its.length}가지</em></div>
      <div class="shelf">${its.length ? its.map(i=>{ const key=esc(i.name+'|'+i.storage); return `<div class="jarw${editing?' editing':''}"><button class="jar ${i.status}" data-${mode}="${key}">
        ${i.status!=='ok'&&!editing?`<span class="jt">${i.status==='expired'?'지남':ddTxt(i.dday)}</span>`:''}
        <span class="je">${emo(i.name)}</span><b>${esc(i.name)}</b><small>${i.total}${esc(i.unitLabel)} · ${fmtD(i.soonest)}</small></button>${editing?`<button class="chipx" data-rmi="${key}" aria-label="${esc(i.name)} 지우기">${ico('x')}</button>`:''}</div>`; }).join('') : '<div class="none">비어 있어요</div>'}</div></section>`;
  }).join('')}</div>`;
}
const DAYS = ['일','월','화','수','목','금','토'];
function homeHTML(){
  const inv = L.inventory(S, todayIso());
  const soonN = inv.filter(i=>i.status==='soon').length, expN = inv.filter(i=>i.status==='expired').length;
  const shop = S.shopping.used.length + S.shopping.needed.reduce((a,n)=>a+n.items.length,0) + (S.shopping.extra||[]).length;
  return `<div class="homewrap"><div class="hero">${RACCOONS}
  <div class="title">구리네 <span>냉장고</span></div>
  <div class="hdate" id="date"></div><div class="hclock" id="clock"></div></div>
  <div class="homeright"><div class="grid4">
   <button class="hbig p" data-go="add"><span class="ico">📥</span>재료 넣기</button>
   <button class="hbig c" data-go="status"><span class="ico">📋</span>재료 현황<span class="badges">${soonN?`<span class="badge2 soon">임박 ${soonN}</span>`:''}${expN?`<span class="badge2 exp">지남 ${expN}</span>`:''}</span></button>
   <button class="hbig s" data-go="shop"><span class="ico">🛒</span>장보기 목록${shop?`<span class="badge" style="background:#5B8FB9">${shop}개</span>`:''}</button>
   <button class="hbig b" data-go="recipe"><span class="ico">🍳</span>추천 요리</button>
   <button class="hbig m wide" data-go="meal"><span class="ico">📅</span><span class="mealbtn"><b>식단</b><small>${esc(todayMealLine())}</small></span></button>
  </div>
  <div class="foot">${Cloud.isAdmin?`<button class="fam" id="fam">👪 가족 관리${Cloud.requests.length?`<span class="badge" style="position:static;margin-left:6px">승인 대기 ${Cloud.requests.length}</span>`:''}</button><br>`:''}<span class="who">${esc(Cloud.user?Cloud.user.email:'')}</span> · <button id="logout">로그아웃</button></div></div></div>`;
}
function tick(){
  const d=new Date(), de=$('#date'), ce=$('#clock'); if (!de) return;
  de.textContent = `${d.getFullYear()}년 ${d.getMonth()+1}월 ${d.getDate()}일 (${DAYS[d.getDay()]})`;
  const h=d.getHours(); ce.textContent = `${h<12?'오전':'오후'} ${((h+11)%12)+1}:${String(d.getMinutes()).padStart(2,'0')}`;
}
setInterval(tick, 1000);

/* ---------- 재료 넣기 ---------- */
// 자주 넣는 재료: 처음엔 비어 있고, 형이 넣은 재료로만 채워짐
function myItems(cat){
  return Object.keys(S.items).filter(n=> (cat==='all' ? (S.usage[n]||0)>0 : catOf(n)===cat))
    .sort((a,b)=>(S.usage[b]||0)-(S.usage[a]||0) || a.localeCompare(b,'ko'));
}
function addHTML(){
  const cur = sub.cat || 'all';
  const list = myItems(cur).slice(0, cur==='all'?30:200);
  const counts = {}; for (const n of Object.keys(S.items)) { const c=catOf(n); counts[c]=(counts[c]||0)+1; }
  return top('add') + `
  <div class="row"><button class="act" id="receipt">${ico('cam')} 영수증으로 넣기</button></div>
  <input type="file" accept="image/*" capture="environment" id="file" hidden>
  ${S.recentBought.length?`<div class="bought"><div class="bhead"><div class="sec" style="margin:4px 0 0;color:var(--saged)">🛒 장 본 재료 ${S.recentBought.length}개 <em style="font-style:normal;font-weight:500">· ${editBought?'✕를 눌러 빼 주세요':'눌러서 소분·유통기한 정하고 넣어 주세요'}</em></div><button class="bedit${editBought?' on':''}" id="bedit">${editBought?'완료':'편집'}</button></div>
  <div class="chips">${S.recentBought.map(n=>{ const bi=(S.boughtInfo||{})[n]; const tag = bi ? `영수증 · ${bi.count}${bi.unit}` : '장보기'; return `<div class="chipw${editBought?' editing':''}"><button class="chip new" data-ing="${esc(n)}"><span class="je">${emo(n)}</span>${esc(n)}<small>${esc(tag)}</small></button>${editBought?`<button class="chipx" data-rmb="${esc(n)}" aria-label="${esc(n)} 빼기">${ico('x')}</button>`:''}</div>`; }).join('')}</div></div>`:''}
  ${catBar(cur, counts, true)}
  <div class="sec">${cur==='all'?'자주 넣는 재료':`${CAT[cur].emoji} ${CAT[cur].name}`}</div>
  ${!list.length && cur==='all' ? `<div class="empty" style="padding:24px 10px">아직 넣은 재료가 없어요.<br>위에서 분류를 고르고 <b>＋ 새 재료</b>로 추가해 주세요 🦝</div>` : ''}
  <div class="chips">${list.map(n=>`<button class="chip" data-ing="${esc(n)}"><span class="je">${emo(n)}</span>${esc(n)}</button>`).join('')}${cur!=='all'?`<button class="chip addnew" id="newIng"><span class="je">＋</span>새 재료</button>`:''}</div>`;
}
function mountAdd(){
  mountCatBar();
  app.querySelectorAll('[data-ing]').forEach(b=> b.onclick = () => { if (editBought && b.closest('.chipw')) return; openAddSheet(b.dataset.ing); });
  const be=$('#bedit'); if (be) be.onclick=()=>{ editBought=!editBought; render(); };
  app.querySelectorAll('[data-rmb]').forEach(b=> b.onclick = (e) => { e.stopPropagation(); const n=b.dataset.rmb; const next=JSON.parse(JSON.stringify(S)); next.recentBought=next.recentBought.filter(x=>x!==n); if(next.boughtInfo) delete next.boughtInfo[n]; if(!next.recentBought.length) editBought=false; commit(next, `${n} 뺐어요`, true); });
  const ni=$('#newIng'); if (ni) ni.onclick = () => openNewItem(sub.cat);
  $('#receipt').onclick = () => $('#file').click();
  $('#file').onchange = e => { const f=e.target.files[0]; e.target.value=''; if (f) readReceipt(f); };
}
function unitFor(name){ const last=[...S.lots].reverse().find(l=>l.name===name); return last ? last.unitLabel : (/고기|삼겹|목살|닭|살$/.test(name) ? '팩':'개'); }
// 이름 입력/수정 창
function askName(cur, cat, onOk, onCancel){
  sheet(`<h3>${cur?'이름 수정':'＋ 새 재료'}</h3>
    <input class="inp" id="nm" value="${esc(cur||'')}" placeholder="재료 이름 (예: 등심, 진미채볶음)" maxlength="20">
    <div class="row dock"><button class="act w" id="no">취소</button><button class="act g" id="ok">확인</button></div>`, el=>{
    const i=$('#nm',el); setTimeout(()=>{ i.focus(); i.select(); }, 50);
    $('#no',el).onclick=()=> onCancel ? onCancel() : closeSheet();
    $('#ok',el).onclick=()=>{ const v=i.value.trim().slice(0,20); if (v) onOk(v); };
  });
}
// 새 재료: 분류 고르고 이름 적기 → 넣기 창 (이름은 넣기 창에서도 고칠 수 있음)
function openNewItem(cat0){
  let cat = cat0 && cat0!=='all' ? cat0 : 'etc';
  const draw = (el) => {
    el.innerHTML = `<h3>＋ 새 재료</h3><div class="lbl">분류</div>
      <div class="opt">${D.CATS.map(c=>`<button data-c="${c.id}" class="${c.id===cat?'on':''}">${c.emoji} ${c.name}</button>`).join('')}</div>
      <div class="lbl" style="margin-top:14px">이름</div><input class="inp" id="nm" placeholder="재료 이름 (예: 등심, 진미채볶음)" maxlength="20">
      <div class="row dock"><button class="act w" id="no">취소</button><button class="act g" id="ok">다음</button></div>`;
    el.querySelectorAll('[data-c]').forEach(b=>b.onclick=()=>{ const v=$('#nm',el).value; cat=b.dataset.c; draw(el); $('#nm',el).value=v; });
    $('#no',el).onclick=closeSheet;
    $('#ok',el).onclick=()=>{ const v=$('#nm',el).value.trim().slice(0,20); if (!v) { $('#nm',el).focus(); return; } openAddSheet(v, { cat: S.items[v] ? catOf(v) : cat }); };
  };
  sheet('', draw);
}
const COUNTS = Array.from({length:99},(_,i)=>i+1);
const GRAMS = Array.from({length:200},(_,i)=>(i+1)*10);
function openAddSheet(name0, opts={}){
  const t = todayIso();
  let name = name0; const existed = !!S.items[name0] && S.lots.some(l=>l.name===name0);
  let pickedEmoji = null; const cat = opts.cat || catOf(name0);
  const bi = (S.boughtInfo||{})[name];
  const st = { storage:'fridge', split:false, rows:[{g:200,c:1}], count:bi?Math.min(99,bi.count):1, unit:bi?bi.unit:unitFor(name) };
  const expFor = () => L.defaultExpiry(name, expTable(name,st.storage), t, S.overrides, D.EXPIRY_DAYS, ()=>cat);
  let expiry = expFor(), touched = false;
  const totalBags = () => st.rows.reduce((a,r)=>a+r.c,0);
  const totalG = () => st.rows.reduce((a,r)=>a+r.g*r.c,0);
  const draw = (el) => {
    const keep = el.scrollTop;
    el.innerHTML = `<div class="ihead"><button class="emob" id="emob" aria-label="이모지 바꾸기">${pickedEmoji || (S.items[name] && S.items[name].emoji) || EMO[name] || CAT[cat].emoji}</button><h3 style="margin:0;flex:1">${esc(name)}</h3><button class="act w" id="ren" style="flex:0 0 auto;min-width:0;min-height:44px;padding:8px 14px;font-size:15px">✏️ 이름 수정</button></div>
    <div class="blk"><div class="lbl"><i>1</i>보관</div><div class="opt" id="o-st">${Object.entries(STORE).map(([k,v])=>`<button data-v="${k}" class="${st.storage===k?'on':''}">${STORE_ICON[k]} ${v}</button>`).join('')}</div></div>
    <div class="blk"><div class="lbl"><i>2</i>소분 · 수량</div><div class="opt" id="o-sp"><button data-v="0" class="${st.split?'':'on'}">안 함</button><button data-v="1" class="${st.split?'on':''}">소분해서 넣기</button></div>
    ${st.split ? `
      <div class="list" style="margin-top:12px">${st.rows.map((r,i)=>`<div class="item" style="padding:10px 12px">
        <div id="pw${i}"></div>
        <span style="font-size:22px;color:var(--sub)">×</span><div id="pc${i}"></div>
        ${st.rows.length>1?`<button class="trash" data-rm="${i}">🗑</button>`:''}</div>`).join('')}</div>
      <div class="row" style="margin:10px 0 0"><button class="act o" id="addRow">${ico('plus')} 다른 양 추가</button></div>
      <div class="wsum">총 ${totalBags()}봉지 · ${totalG()}g</div></div>`
    : `<div class="opt" id="o-un" style="margin-top:14px">${['개','팩','봉지','단','모','통','병'].map(v=>`<button data-v="${v}" class="${st.unit===v?'on':''}">${v}</button>`).join('')}</div>
      <div style="height:12px"></div>
      <div class="porow"><div id="cw"></div></div></div>`}
    <div class="blk"><div class="lbl"><i>3</i>유통기한 <em>포장지 날짜에 맞춰 굴려 주세요</em></div><div id="wheel"></div></div>
    <div class="row dock"><button class="act" id="done">냉장고에 넣기</button></div>`;
    el.scrollTop = keep;
    $('#emob',el).onclick=()=>pickEmoji(pickedEmoji, e=>{ pickedEmoji=e; sheet('', draw); });
    $('#ren',el).onclick=()=>askName(name, cat, v=>{ name=v; sheet('', draw); }, ()=>sheet('', draw));
    el.querySelectorAll('#o-st button').forEach(b=>b.onclick=()=>{ st.storage=b.dataset.v; if(!touched) expiry=expFor(); draw(el); });
    el.querySelectorAll('#o-sp button').forEach(b=>b.onclick=()=>{ st.split=b.dataset.v==='1'; draw(el); });
    if (st.split){
      st.rows.forEach((r,i)=>numWheel($('#pw'+i,el), GRAMS, r.g, v=>v+'g', v=>{ r.g=v; draw(el); }));
      st.rows.forEach((r,i)=>numWheel($('#pc'+i,el), COUNTS, r.c, v=>v+'봉지', v=>{ r.c=v; draw(el); }));
      el.querySelectorAll('[data-rm]').forEach(b=>b.onclick=()=>{ st.rows.splice(+b.dataset.rm,1); draw(el); });
      $('#addRow',el).onclick=()=>{ const last=st.rows[st.rows.length-1]; st.rows.push({g:last?last.g:200,c:1}); draw(el); };
    } else {
      el.querySelectorAll('#o-un button').forEach(b=>b.onclick=()=>{ st.unit=b.dataset.v; draw(el); });
      numWheel($('#cw',el), COUNTS, st.count, v=>v+st.unit, v=>{ st.count=v; });
    }
    wheel($('#wheel',el), expiry, v=>{ if (v!==expiry){ expiry=v; touched=true; } });
    $('#done',el).onclick=()=>{
      let next = S, msg;
      if (name !== name0 && existed) next = L.renameItem(next, name0, name);
      if (name !== name0 && !existed) { next = JSON.parse(JSON.stringify(next)); next.recentBought=(next.recentBought||[]).map(x=>x===name0?name:x); }
      const isNewItem = !next.items[name];
      next = L.setItem(next, name, { cat: (next.items[name] && next.items[name].cat) || cat, ...(pickedEmoji?{emoji:pickedEmoji}:{}) });
      if (st.split){
        const merged = {}; st.rows.forEach(r=>{ merged[r.g]=(merged[r.g]||0)+r.c; });
        for (const [g,c] of Object.entries(merged)) next = L.addLots(next,{name, storage:st.storage, unitAmount:+g, unitLabel:'봉지', count:c, expiry});
        msg = `${name} ${totalBags()}봉지(${totalG()}g) 넣었어요`;
      } else {
        next = L.addLots(next,{name, storage:st.storage, unitAmount:0, unitLabel:st.unit, count:st.count, expiry});
        msg = `${name} ${st.count}${st.unit} 넣었어요`;
      }
      if (touched) next = L.rememberExpiry(next, name, expTable(name,st.storage), t, expiry);
      next.recentBought = (next.recentBought||[]).filter(n=>n!==name && n!==name0);
      commit(next, msg, true);
      if (isNewItem && !pickedEmoji && !EMO[name]) autoEmoji(name);
    };
  };
  sheet('', draw);
}
/* 날짜 휠 */
function wheel(host, iso, onChange){
  const H=52; let [y,m,d] = iso.split('-').map(Number);
  const ty = new Date().getFullYear();
  const years = [ty-1, ty, ty+1, ty+2, ty+3];
  host.innerHTML = `<div class="wheel"><div class="col" id="wy"></div><div class="col" id="wm"></div><div class="col" id="wd"></div></div><div class="wsum" id="ws"></div>`;
  const cols = { y:$('#wy',host), m:$('#wm',host), d:$('#wd',host) };
  const fill = (el, arr, suf) => { el.innerHTML = '<div class="pad"></div><div class="pad"></div>' + arr.map(v=>`<div>${String(v).padStart(suf==='년'?4:2,'0')}${suf}</div>`).join('') + '<div class="pad"></div><div class="pad"></div>'; };
  const months = Array.from({length:12},(_,i)=>i+1);
  const daysArr = () => Array.from({length:L.daysInMonth(y,m)},(_,i)=>i+1);
  fill(cols.y, years, '년'); fill(cols.m, months, '월'); fill(cols.d, daysArr(), '일');
  const setPos = () => { cols.y.scrollTop = years.indexOf(y)*H; cols.m.scrollTop=(m-1)*H; cols.d.scrollTop=(d-1)*H; };
  const out = () => { const v=`${y}-${String(m).padStart(2,'0')}-${String(d).padStart(2,'0')}`; $('#ws',host).textContent = `${y}년 ${String(m).padStart(2,'0')}월 ${String(d).padStart(2,'0')}일`; onChange(v); };
  let ready = false; setPos(); out();
  requestAnimationFrame(()=>{ setPos(); setTimeout(()=>{ ready = true; }, 200); });
  const bind = (el, k) => { let t; el.addEventListener('scroll', ()=>{ if (!ready) return; clearTimeout(t); t=setTimeout(()=>{
    const i = Math.round(el.scrollTop/H);
    if (k==='y') y = years[Math.min(Math.max(i,0),years.length-1)];
    if (k==='m') m = Math.min(Math.max(i,0),11)+1;
    if (k==='d') d = Math.min(Math.max(i,0),L.daysInMonth(y,m)-1)+1;
    if (k!=='d'){ const max=L.daysInMonth(y,m); if (cols.d.children.length-4!==max){ if(d>max) d=max; fill(cols.d, daysArr(), '일'); cols.d.scrollTop=(d-1)*H; } }
    out();
  }, 90); }); };
  bind(cols.y,'y'); bind(cols.m,'m'); bind(cols.d,'d');
}
/* 숫자 휠 (한 줄) */
function numWheel(host, values, value, fmt, onChange){
  const H=52; let cur = values.includes(value) ? value : values[0];
  host.innerHTML = `<div class="nw"><div class="col"><div class="pad"></div>${values.map(v=>`<div>${esc(fmt(v))}</div>`).join('')}<div class="pad"></div></div></div>`;
  const col = $('.col', host); let ready = false;
  col.scrollTop = values.indexOf(cur)*H;
  requestAnimationFrame(()=>{ col.scrollTop = values.indexOf(cur)*H; setTimeout(()=>{ ready = true; }, 200); });
  let t; col.addEventListener('scroll', ()=>{ if (!ready) return; clearTimeout(t); t=setTimeout(()=>{
    const v = values[Math.min(Math.max(Math.round(col.scrollTop/H),0),values.length-1)];
    if (v!==cur){ cur=v; onChange(v); }
  }, 120); });
}
/* 영수증 */
const ALL_INGS = () => [...new Set([...Object.keys(S.items), ...Object.values(D.KNOWN).flat()])];
async function readReceipt(file){
  sheet(`<h3>📷 영수증 읽는 중…</h3><p style="font-size:18px"><span class="spin"></span>&nbsp; 식재료만 골라내고 있어요</p>`);
  let items = null;
  try {
    const prompt = `이 마트 영수증 사진에서 "식재료(먹는 것)"만 골라줘. 휴지, 세제, 봉투값, 생활용품, 할인·합계 줄은 모두 빼.
영수증 줄임말은 일반적인 재료 이름으로 바꿔. 가능하면 이 목록의 이름을 그대로 써: ${ALL_INGS().join(', ')}.
분류(cat)는 다음 중 하나: ${D.CATS.map(c=>c.id+'='+c.name).join(', ')}. 이모지(emoji)는 재료에 어울리는 음식 이모지 1개.
수량(count)은 산 개수. 단위(unit)는 개/팩/봉지/단/모/통/병 중 하나.
JSON 배열만 답해: [{"name":"돼지고기","count":1,"unit":"팩","raw":"국내산돈앞다리","cat":"meat","emoji":"🥩"}]. 식재료가 없으면 [].`;
    const text = await Cloud.gemini(prompt, file);
    items = L.parseAiJson(text);
    if (!Array.isArray(items)) { sheet(`<h3>영수증을 못 읽었어요</h3><p style="font-size:17px">사진을 조금 더 밝고 반듯하게 다시 찍어 주세요.</p><div class="row"><button class="act" id="x">닫기</button></div>`, el=>$('#x',el).onclick=closeSheet); return; }
  } catch(e) {
    sheet(`<h3>영수증을 읽지 못했어요</h3><p style="font-size:17px">${esc(aiError(e))}</p><div class="row"><button class="act" id="x">닫기</button></div>`, el=>$('#x',el).onclick=closeSheet); return;
  }
  items = items.filter(i=>i && typeof i.name==='string' && i.name.trim()).map(i=>({name:i.name.trim().slice(0,20), count:Math.max(1,Math.min(99,parseInt(i.count)||1)), unit:['개','팩','봉지','단','모','통','병'].includes(i.unit)?i.unit:'개', raw:String(i.raw||'').slice(0,30), cat: CAT[i.cat] ? i.cat : null, emoji: typeof i.emoji==='string' ? [...i.emoji].slice(0,2).join('') : '', on:true, storage:'fridge'}));
  if (!items.length) { sheet(`<h3>식재료를 못 찾았어요</h3><p style="font-size:17px">영수증에 먹는 재료가 없거나 글씨가 잘 안 보여요.</p><div class="row"><button class="act" id="x">닫기</button></div>`, el=>$('#x',el).onclick=closeSheet); return; }
  const overlap = new Set(items.map(i=>i.name).filter(n=>S.recentBought.includes(n))).size;
  const n = new Set(items.map(i=>i.name)).size;
  let nx = L.receiptToBought(S, items);
  for (const it of items) if (!nx.items[it.name]) nx = L.setItem(nx, it.name, { cat: it.cat || D.categoryOf(it.name) || 'etc', ...(it.emoji && !/[A-Za-z0-9가-힣]/.test(it.emoji) && !EMO[it.name] ? {emoji:it.emoji} : {}) });
  commit(nx, `영수증 재료 ${n}개를 장 본 재료에 합쳤어요${overlap?` · 겹친 ${overlap}개는 하나로`:''}`, true);
  go('add', { cat: sub.cat });
}

/* ---------- 재료 현황 + 장보기 ---------- */
function statusHTML(){
  const tab = view==='shop' ? 'shop' : 'inv';
  let body = '';
  if (tab==='inv'){
    const all = L.inventory(S, todayIso());
    const cur = sub.cat || 'all';
    const inv = cur==='all' ? all : all.filter(i=>catOf(i.name)===cur);
    const soonN = all.filter(i=>i.status==='soon').length, expN = all.filter(i=>i.status==='expired').length;
    body = catBar(cur, countBy(all.map(i=>i.name)), false)
    + ((soonN||expN) && !editStatus ? `<div class="alerts">${expN?`<span class="al exp">⛔ 지남 ${expN}</span>`:''}${soonN?`<span class="al soon">⚠ 임박 ${soonN}</span>`:''}<em>재료를 눌러 쓰거나 버려 주세요</em></div>` : '')
    + `<div class="bhead" style="margin:-4px 4px 12px"><div class="legend" style="margin:0">${editStatus?'<span style="color:var(--pinkd)">재료를 눌러 이름·이모지·분류·묶음을 고치거나 ✕로 지워요</span>':'<span><i class="lg ok"></i>여유</span><span><i class="lg soon"></i>임박 (2일 이내)</span><span><i class="lg expired"></i>지남</span>'}</div><button class="bedit${editStatus?' on':''}" id="sedit">${editStatus?'완료':'편집'}</button></div>` + fridgeHTML(inv, 'info', editStatus);
  } else {
    const st = sub.shop || 'used';
    S.shopping.extra = S.shopping.extra || [];
    const usedN = S.shopping.used.length + S.shopping.extra.length;
    const needN = S.shopping.needed.reduce((a,n)=>a+n.items.length,0);
    const d = new Date();
    const checked = new Set(S.shopping.checked || []);
    const allNames = new Set([...S.shopping.used.map(u=>u.name), ...S.shopping.extra, ...S.shopping.needed.flatMap(g=>g.items)]);
    const nChecked = [...checked].filter(n=>allNames.has(n)).length;
    const cur = sub.cat || 'all';
    const inCat = (n) => cur==='all' || catOf(n)===cur;
    const shopNames = st==='used' ? [...S.shopping.used.map(u=>u.name), ...S.shopping.extra] : S.shopping.needed.flatMap(g=>g.items);
    const line = (buy, del, name, info) => `<button class="mrow${checked.has(name.label)?' done':''}" data-chk="${esc(name.label)}" data-dk="${del}" data-dv="${esc(name.key)}" data-info="${esc(info)}" aria-label="${esc(name.label)} 샀어요"><span class="mchk"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></span>
      <span class="me">${emo(name.label)}</span><span class="mnm">${esc(name.label)}</span></button>`;
    let lst = '';
    if (st==='used'){
      const rows = [...S.shopping.used.map(u=>({k:'u',name:u.name,info:`${fmtD(u.date)}에 다 씀`})), ...S.shopping.extra.map(x=>({k:'x',name:x,info:'직접 적음'}))].filter(r=>inCat(r.name));
      lst = rows.length ? `<div class="mgrid">${rows.map(r=>line('buy','del',{key:`${r.k}|${r.name}`,label:r.name}, r.info)).join('')}</div>`
        : `<div class="mempty">🦝 ${cur==='all'?'다 쓴 재료가 없어요':'이 분류엔 없어요'}</div>`;
      lst += `<button class="madd" id="addExtra">${ico('plus')} 살 것 직접 적기</button>`;
    } else {
      lst = S.shopping.needed.length ? S.shopping.needed.map((g,gi)=>{ const r = findRecipe(g.recipe);
        if (!g.items.some(inCat)) return '';
        return `<div class="mgrp">${esc(r&&r.emoji||'🍳')} ${esc(g.recipe)} 만들 재료</div>` + `<div class="mgrid">${g.items.filter(inCat).map(n=>line('nbuy','ndel',{key:`${gi}|${n}`,label:n}, `${g.recipe}용`)).join('')}</div>`; }).join('')
        : `<div class="mempty">🍳 추천 요리의 <b>[🛒 장보기에 담기]</b>를<br>누르면 여기에 모여요</div>`;
    }
    body = `<div class="seg"><button data-shop="used" class="${st==='used'?'on':''}">다 쓴 재료<i>${usedN}</i></button><button data-shop="need" class="${st==='need'?'on':''}">추천요리 필요<i>${needN}</i></button></div>
    ${catBar(cur, countBy(shopNames), false)}
    <div class="memo"><div class="mhead"><b>🛒 장보기 메모</b><span>${d.getMonth()+1}월 ${d.getDate()}일</span></div>${lst}</div>
    <div class="mhelp"><span><i class="mini on"></i>누르면 체크</span><span>길게 누르면 지우기</span></div>
    <button class="wastebtn" id="waste">🗑 자주 버린 재료 보기${(S.waste||[]).length?` <i>${L.wasteRanking(S).length}</i>`:''}</button>
    <div class="row" style="margin-top:16px"><button class="act g fin" id="finish" ${nChecked?'':'disabled'}>${ico('cart')} 장보기 완료${nChecked?` · 체크한 ${nChecked}개 재료 넣기로`:''}</button></div>
    ${nChecked?'':'<div class="note" style="margin-top:-6px">산 재료를 체크한 뒤 눌러 주세요</div>'}`;
  }
  return top(view) + body;
}
function findInv(key){ const [n,st]=key.split('|'); return L.inventory(S,todayIso()).find(i=>i.name===n && i.storage===st); }
const lotLine = (l) => `${l.unitAmount?`${l.unitAmount}g`:''}${l.unitAmount?' × ':''}${l.count}${esc(l.unitLabel)}`;
/* 재료 현황: 묶음(봉지)마다 골라서 사용·버림 */
function openInfo(key){
  const it=findInv(key); if(!it){ closeSheet(); return; }
  const name=it.name;
  const lots = it.lots.slice().sort((a,b)=>a.expiry<b.expiry?-1:1);
  let pick = lots[0].id, n = 1;
  const draw = (el) => {
    const lot = lots.find(l=>l.id===pick) || lots[0]; if (n>lot.count) n=lot.count;
    el.innerHTML = `<div class="ihead"><span class="emob static">${emo(name)}</span><div style="flex:1;min-width:0"><h3 style="margin:0">${esc(name)}</h3><div class="isub">${STORE_ICON[it.storage]} ${STORE[it.storage]} · ${it.total}${esc(it.unitLabel)}</div></div></div>
    <div class="irow"><button class="catchip" id="cat">${CAT[catOf(name)].emoji} ${CAT[catOf(name)].name} <small>▾ 분류</small></button><button class="catchip" id="ren">✏️ 이름 바꾸기</button></div>
    <div class="lbl" style="margin-top:6px">${lots.length>1?'꺼낼 묶음을 골라 주세요':'묶음'}</div>
    <div class="lots">${lots.map(l=>{const st=L.statusOf(l.expiry,todayIso());return `<button class="lotb ${st}${l.id===lot.id?' on':''}" data-lot="${l.id}"><span class="lw">${l.unitAmount?`${l.unitAmount}<small>g</small>`:`${l.count}<small>${esc(l.unitLabel)}</small>`}</span><span class="lc">${l.unitAmount?`${l.count}${esc(l.unitLabel)} · `:''}${fmtD(l.expiry)}까지</span><span class="dd ${st}">${st==='expired'?'지남':ddTxt(L.diffDays(todayIso(),l.expiry))}</span></button>`}).join('')}</div>
    ${lot.count>1?`<div class="blk"><div class="lbl">몇 ${esc(lot.unitLabel)}?</div><div class="porow"><div id="cw"></div></div></div>`:''}
    ${it.total>1?`<button class="linkb" id="all">${STORE[it.storage]}의 ${esc(name)} 전부 다 썼어요</button>`:''}
    <div class="row dock three"><button class="act w" id="x">닫기</button><button class="act bad" id="dis">🗑 버림</button><button class="act g" id="use">${ico('use')} 사용</button></div>`;
    el.querySelectorAll('[data-lot]').forEach(b=>b.onclick=()=>{ pick=+b.dataset.lot; n=1; draw(el); });
    $('#cat',el).onclick=()=>pickCat(name, ()=>openInfo(key));
    $('#ren',el).onclick=()=>askName(name, catOf(name), v=>{ if (v===name) return openInfo(key);
      commit(L.renameItem(S,name,v), `${name} → ${v} 이름을 바꿨어요`, true); autoCat(v); openInfo(v+'|'+it.storage); }, ()=>openInfo(key));
    if (lot.count>1) numWheel($('#cw',el), Array.from({length:lot.count},(_,i)=>i+1), n, v=>v+lot.unitLabel, v=>{ n=v; });
    $('#x',el).onclick=closeSheet;
    const left = (next) => next.lots.some(l=>l.name===name && l.storage===it.storage);
    $('#use',el).onclick=()=>{ const next=L.useLot(S, lot.id, n); const lf=left(next); commit(next, `${name} ${lotLine({...lot,count:n})} 사용했어요`, true); if (lf) openInfo(key); };
    $('#dis',el).onclick=()=>{ const next=L.discardLot(S, lot.id, n, todayIso()); const lf=left(next); commit(next, `${name} ${lotLine({...lot,count:n})} 버렸어요 (기록돼요)`, true); if (lf) openInfo(key); };
    if ($('#all',el)) $('#all',el).onclick=()=>confirmBox(`${STORE[it.storage]}의 ${name}을(를) 다 쓴 걸로 할까요?`, '다 썼어요', ()=>{ let next=S; for (const l of lots) next=L.useLot(next, l.id, l.count); commit(next, `${name} 다 썼어요`, true); });
  };
  sheet('', draw);
}

/* 분류 고르기 (형이 고르면 그게 우선) */
function pickCat(name, back){
  sheet(`<h3>${emo(name)} ${esc(name)} 분류</h3><div class="opt">${D.CATS.map(c=>`<button data-c="${c.id}" class="${catOf(name)===c.id?'on':''}">${c.emoji} ${c.name}</button>`).join('')}</div>
    <div class="row dock"><button class="act w" id="x">뒤로</button></div>`, el=>{
    $('#x',el).onclick=back;
    el.querySelectorAll('[data-c]').forEach(b=>b.onclick=()=>{ S=L.setItem(S,name,{cat:b.dataset.c, catBy:'user'}); save(); render(); toast(`${name} → ${CAT[b.dataset.c].name}`); back(); });
  });
}
// 이름이 바뀌면 제미나이가 분류(와 이모지)를 다시 골라 줌. 형이 직접 고른 분류는 그대로.
async function autoCat(name){
  try {
    const t = await Cloud.gemini(`식재료 "${name}"의 분류를 다음 중 하나로 골라 JSON으로만 답해: ${D.CATS.map(c=>c.id+'='+c.name).join(', ')}. 어울리는 음식 이모지도 1개. {"cat":"meat","emoji":"🥩"}`);
    const j = L.parseAiJson(t) || {};
    const cur = S.items[name] || {};
    const patch = {};
    if (CAT[j.cat] && cur.catBy!=='user') patch.cat = j.cat;
    const e = typeof j.emoji==='string' ? [...j.emoji.trim()].slice(0,2).join('') : '';
    if (e && !/[A-Za-z0-9가-힣]/.test(e) && !EMO[name]) patch.emoji = e;
    if (Object.keys(patch).length){ S = L.setItem(S, name, patch); save(); if (!$('#dim')) render(); if (patch.cat) toast(`${name} → ${CAT[patch.cat].name} (AI)`); }
  } catch(e){}
}
/* 재료 현황 편집: 이름·이모지·분류 + 묶음별 수정 */
function openLots(key){
  const it=findInv(key); if(!it){ closeSheet(); return; }
  const name=it.name;
  const lots = it.lots.slice().sort((a,b)=>a.expiry<b.expiry?-1:1);
  sheet(`<div class="ihead"><button class="emob" id="emob" aria-label="이모지 바꾸기">${emo(name)}</button><h3 style="margin:0;flex:1">${esc(name)}</h3><button class="act w" id="ren" style="flex:0 0 auto;min-width:0;min-height:44px;padding:8px 14px;font-size:15px">✏️ 이름</button></div>
    <div class="lbl">분류</div><div class="opt small">${D.CATS.map(c=>`<button data-c="${c.id}" class="${catOf(name)===c.id?'on':''}">${c.emoji} ${c.name}</button>`).join('')}</div>
    <div class="lbl" style="margin-top:12px">묶음 고치기</div>
    <div class="list">${lots.map(l=>{const st=L.statusOf(l.expiry,todayIso());return `<button class="item" data-lot="${l.id}" style="text-align:left;width:100%"><span class="dot ${st}"></span><div class="nm">${lotLine(l)}<small>${STORE[l.storage]} · ${fmtD(l.expiry)}까지</small></div><span style="color:var(--pinkd);font-weight:800;font-size:15px">수정 ›</span></button>`}).join('')}</div>
    <div class="row dock"><button class="act w" id="x">닫기</button></div>`, el=>{
    $('#x',el).onclick=closeSheet;
    $('#emob',el).onclick=()=>pickEmoji(emo(name), e=>{ S=L.setItem(S,name,{emoji:e}); save(); render(); openLots(key); toast(`${name} 이모지를 바꿨어요`); });
    $('#ren',el).onclick=()=>askName(name, catOf(name), v=>{ if (v===name) return openLots(key);
      commit(L.renameItem(S,name,v), `${name} → ${v} 이름을 바꿨어요`, true); autoCat(v); openLots(v+'|'+it.storage); }, ()=>openLots(key));
    el.querySelectorAll('[data-c]').forEach(b=>b.onclick=()=>{ S=L.setItem(S,name,{cat:b.dataset.c, catBy:'user'}); save(); render(); openLots(key); toast(`${name} → ${CAT[b.dataset.c].name}`); });
    el.querySelectorAll('[data-lot]').forEach(b=>b.onclick=()=>openLotEdit(name, +b.dataset.lot));
  });
}
function openLotEdit(name, id){
  const lot = S.lots.find(l=>l.id===id); if(!lot) return;
  const st = { storage: lot.storage, count: lot.count, expiry: lot.expiry };
  const draw = (el) => {
    const keep = el.scrollTop;
    el.innerHTML = `<h3>${emo(name)} ${esc(name)} <span style="color:var(--sub);font-size:17px">${lot.unitAmount?`${lot.unitAmount}g씩 `:''}묶음 고치기</span></h3>
    <div class="blk"><div class="lbl"><i>1</i>보관</div><div class="opt" id="o-st">${Object.entries(STORE).map(([k,v])=>`<button data-v="${k}" class="${st.storage===k?'on':''}">${STORE_ICON[k]} ${v}</button>`).join('')}</div></div>
    <div class="blk"><div class="lbl"><i>2</i>수량</div><div class="porow"><div id="cw"></div></div></div>
    <div class="blk"><div class="lbl"><i>3</i>유통기한</div><div id="wheel"></div></div>
    <div class="row dock"><button class="act w" id="del" style="color:var(--bad)">${ico('x')} 이 묶음 지우기</button><button class="act" id="ok">저장</button></div>`;
    el.scrollTop = keep;
    el.querySelectorAll('#o-st button').forEach(b=>b.onclick=()=>{ st.storage=b.dataset.v; draw(el); });
    numWheel($('#cw',el), COUNTS, Math.min(99,st.count), v=>v+lot.unitLabel, v=>{ st.count=v; });
    wheel($('#wheel',el), st.expiry, v=>{ st.expiry=v; });
    $('#ok',el).onclick=()=>{ commit(L.updateLot(S, id, { storage:st.storage, count:st.count, expiry:st.expiry }), `${name} 고쳤어요`, true); };
    $('#del',el).onclick=()=>{ if (b2(el)) commit(L.updateLot(S, id, { count:0 }), `${name} 묶음을 지웠어요`, true); };
  };
  const b2 = (el) => { const d=$('#del',el); if (d.dataset.sure) return true; d.dataset.sure='1'; d.textContent='한 번 더 누르면 지워요'; return false; };
  sheet('', draw);
}
function openWaste(){
  const r = L.wasteRanking(S);
  sheet(`<h3>🗑 자주 버린 재료</h3><div class="note" style="text-align:left;margin:0 0 10px">다음 장보기 땐 조금만 사 볼까요?</div>
    ${r.length ? `<div class="list">${r.map((w,i)=>`<div class="item"><span class="wrank">${i+1}</span><span class="je" style="font-size:28px">${emo(w.name)}</span><div class="nm">${esc(w.name)}<small>마지막 ${fmtD(w.last)} · 모두 ${w.total}${esc(w.unitLabel||'')}</small></div><span class="wtimes">${w.times}번</span></div>`).join('')}</div>`
      : `<div class="empty" style="padding:24px 10px">아직 버린 재료가 없어요 👍</div>`}
    <div class="row dock"><button class="act w" id="x">닫기</button></div>`, el=>{ $('#x',el).onclick=closeSheet; });
}
function bought(next, name){ next.recentBought = [name, ...(next.recentBought||[]).filter(n=>n!==name)]; return next; }
function mountStatus(){
  mountCatBar();
  const wb=$('#waste'); if (wb) wb.onclick=openWaste;
  app.querySelectorAll('[data-info]').forEach(b=>b.onclick=()=> editStatus ? openLots(b.dataset.info) : openInfo(b.dataset.info));
  const se=$('#sedit'); if (se) se.onclick=()=>{ editStatus=!editStatus; render(); };
  app.querySelectorAll('[data-rmi]').forEach(b=>b.onclick=(e)=>{ e.stopPropagation(); const [n,stg]=b.dataset.rmi.split('|'); confirmBox(`${STORE[stg]}의 ${n}을(를) 지울까요?`, '지우기', ()=>commit(L.removeItemAt(S,n,stg), `${n} 지웠어요 (장보기에는 안 올라가요)`, true)); });
  app.querySelectorAll('[data-shop]').forEach(b=>b.onclick=()=>go('shop',{shop:b.dataset.shop, cat:sub.cat}));
  const keep = () => ({shop:sub.shop||'used', cat:sub.cat||'all'});
  const rm = (k, name) => { const n=JSON.parse(JSON.stringify(S)); if(k==='u') n.shopping.used=n.shopping.used.filter(u=>u.name!==name); else n.shopping.extra=n.shopping.extra.filter(x=>x!==name); return n; };
  const nrm = (gi, name) => { const n=JSON.parse(JSON.stringify(S)); const g=n.shopping.needed[gi]; g.items=g.items.filter(x=>x!==name); if(!g.items.length) n.shopping.needed.splice(gi,1); return n; };
  const after = (next,msg,undo) => { const s=keep(); commit(next,msg,undo); sub=s; render(); };
  app.querySelectorAll('[data-chk]').forEach(b=>{
    let timer=null, longed=false;
    const start=()=>{ longed=false; clearTimeout(timer); timer=setTimeout(()=>{ longed=true; b.classList.add('held'); openShopItem(b); }, 550); };
    const stop=()=>{ clearTimeout(timer); b.classList.remove('held'); };
    b.addEventListener('pointerdown', start); ['pointerup','pointerleave','pointercancel'].forEach(e=>b.addEventListener(e, stop));
    b.addEventListener('contextmenu', e=>e.preventDefault());
    b.onclick=()=>{ if (longed){ longed=false; return; } const s0=keep(); b.classList.toggle('done'); setTimeout(()=>{ undoState=S; S=L.toggleChecked(S,b.dataset.chk); save(); sub=s0; render(); }, 250); };
  });
  const openShopItem=(b)=>{ const name=b.dataset.chk;
    sheet(`<h3>${emo(name)} ${esc(name)}</h3><p style="font-size:17px;color:var(--sub);margin:4px 0 0">${esc(b.dataset.info)}</p>
      <div class="row dock"><button class="act w" id="x">닫기</button><button class="act" id="d" style="background:var(--bad)">${ico('x')} 안 살래요 (지우기)</button></div>`, el=>{
      $('#x',el).onclick=closeSheet;
      $('#d',el).onclick=()=>{ const v=b.dataset.dv; let n;
        if (b.dataset.dk==='del'){ const [k,nm]=v.split('|'); n=rm(k,nm); } else { const [gi,nm]=v.split('|'); n=nrm(+gi,nm); }
        closeSheet(); after(n, `${name} 지웠어요`, true); };
    });
  };
  const fin=$('#finish'); if (fin) fin.onclick=()=>{ const n=(S.shopping.checked||[]).length; after(L.finishShopping(S), `장보기 완료! ${n}개를 재료 넣기로 보냈어요`, true); };

  const ax = $('#addExtra'); if (ax) ax.onclick=()=>sheet(`<h3>＋ 직접 추가</h3><input class="inp" id="v" placeholder="살 재료 이름"><div class="row" style="margin-top:14px"><button class="act" id="ok">추가</button></div>`, el=>{
    $('#ok',el).onclick=()=>{ const v=$('#v',el).value.trim(); if(!v) return; const n=JSON.parse(JSON.stringify(S)); n.shopping.extra=[...new Set([...(n.shopping.extra||[]), v])]; after(n, `${v} 추가했어요`); };
  });
}

/* ---------- 추천 요리 ---------- */
const CUI = { kor:['한식','🍚'], chi:['중식','🥟'], wes:['양식','🍝'], etc:['기타','🌮'] };
const cuiOf = (r) => L.CUISINES.includes(r.cuisine) ? r.cuisine : L.cuisineOf(r.name);
function bookRecipes(){ return [...D.RECIPES.map(r=>({...r, book:'basic'})), ...(S.savedRecipes||[]).map(r=>({...r, book:'saved'}))]; }
function allRecipes(){ const a=S.aiRec||{}; return [...bookRecipes(), ...(a.now||[]), ...(a.buy||[])]; }
function savedBook(){ return (S.savedRecipes||[]).map(r=>({...r, book:'saved'})); }
function findRecipe(name){ return allRecipes().find(r=>r.name===name); }
function isSaved(name){ return (S.savedRecipes||[]).some(r=>r.name===name) || D.RECIPES.some(r=>r.name===name); }
function recipeCard(r, missing){
  return `<button class="rcard" data-rec="${esc(r.name)}" style="text-align:left">
    <div class="rt">${esc(r.emoji||'🍽️')} ${esc(r.name)} ${r.soonItems&&r.soonItems.length?`<span class="tag">⚠ ${esc(r.soonItems.join(', '))} 빨리 쓰기</span>`:''}${r.book==='saved'?'<span class="tag ai">저장</span>':''}</div>
    <div class="ri">${missing&&missing.length?`<span class="miss">🛒 ${esc(missing.join(', '))}만 사면</span> · `:''}${esc(r.ingredients.filter(x=>!(missing||[]).includes(x)).join(' · '))}</div></button>`;
}

/* 굽거나 데우기만 하면 되는 내 재료 (고등어·목살·등심·만두 …) */
function simpleDishes(){
  const inv = L.inventory(S, todayIso()).filter(i=>i.status!=='expired');
  const out = [], seen = new Set();
  for (const i of inv) {
    if (seen.has(i.name)) continue;
    const c = catOf(i.name), n = i.name;
    if (/미역|다시마|육수|멸치|젓|^김$|가루|소스|페스토/.test(n)) continue;
    let how = null;
    if (c==='meat') how = /불고기|양념|갈비/.test(n) ? '볶음' : /샤브/.test(n) ? '샤브샤브' : '구이';
    else if (c==='sea') how = /오징어|낙지|쭈꾸미|문어/.test(n) ? '볶음' : /새우|조개|굴|바지락/.test(n) ? '찜' : '구이';
    else if (c==='processed') how = /어묵/.test(n) ? '볶음' : '구이';
    else if (c==='frozen') how = /국밥|곰탕|육수|탕$|국$/.test(n) ? '데우기' : '조리';
    if (!how) continue;
    seen.add(n);
    const dish = how==='데우기'||how==='조리' ? n : (n.endsWith(how) ? n : `${n} ${how}`);
    out.push({ name:n, how, dish, emoji:emo(n), status:i.status });
  }
  return out.sort((a,b)=>(a.status==='soon'?0:1)-(b.status==='soon'?0:1));
}
function recipeHTML(){
  const tab = sub.tab || 'now', cur = sub.cui || 'kor';
  const m = L.splitRecipes(savedBook(), S, todayIso(), D.BASIC_SEASONINGS);
  const ai = S.aiRec || {};
  const aiList = (tab==='now' ? ai.now : ai.buy) || [];
  const cnt = {}; for (const c of L.CUISINES) cnt[c] = aiList.filter(r=>cuiOf(r)===c).length + (tab==='now'?m.now[c]:m.buy[c]).filter(x=>!aiList.some(a=>a.name===(x.recipe||x).name)).length;
  const aiC = aiList.filter(r=>cuiOf(r)===cur);
  const bookC = (tab==='now' ? m.now[cur].map(r=>({r, miss:[]})) : m.buy[cur].map(a=>({r:a.recipe, miss:a.missing}))).filter(x=>!aiC.some(a=>a.name===x.r.name));
  const when = ai.at ? `${fmtD(ai.at.slice(0,10))} ${ai.at.slice(11,16)}에 물어봄` : '';
  const simple = tab==='now' ? simpleDishes() : [];
  return top('recipe') + `<div class="tabs"><button data-rt="now" class="${tab==='now'?'on':''}">🍽️ 지금 뭐 먹지</button><button data-rt="buy" class="${tab==='buy'?'on':''}">🛒 이것만 사면</button></div>
  ${simple.length?`<div class="simple"><div class="simh">🔥 굽거나 데우기만 하면 돼요 <small>누르면 식단에 넣어요</small></div><div class="simc">${simple.map(x=>`<button data-simple="${esc(x.dish)}" class="${x.status==='soon'?'soon':''}"><span class="je">${x.emoji}</span><b>${esc(x.name)}</b><small>${x.how}${x.status==='soon'?' · 임박':''}</small></button>`).join('')}</div></div>`:''}
  <div class="cuibar">${L.CUISINES.map(c=>`<button data-cui="${c}" class="${cur===c?'on':''}">${CUI[c][1]} ${CUI[c][0]}${cnt[c]?` <i>${cnt[c]}</i>`:''}</button>`).join('')}</div>
  <div class="aihead"><div><b>🤖 AI 추천</b>${when?`<small>${when}</small>`:''}</div><button class="act w" id="ai" style="color:#8576BE;flex:0 0 auto;min-width:0">${ico('spark')} ${ai.at?'다시 물어보기':'AI에게 물어보기'}</button></div>
  ${aiC.length ? `<div class="list">${aiC.map(r=>recipeCard(r, tab==='buy'?r.buy:null)).join('')}</div>` : `<div class="empty small">${ai.at?`${CUI[cur][0]}은 AI 추천이 없어요`:'버튼을 누르면 냉장고 재료로 만들 요리를 골라 줘요'}</div>`}
  <div class="sec" style="margin-top:18px">📖 우리집 레시피</div>
  ${bookC.length ? `<div class="list">${bookC.map(x=>recipeCard(x.r, x.miss)).join('')}</div>` : `<div class="empty small">${(S.savedRecipes||[]).length?(tab==='now'?'지금 재료로 되는 저장 레시피가 없어요':'1~2개만 사면 되는 저장 레시피가 없어요'):'AI 추천을 눌러 💾 저장하면 여기에 모여요'}</div>`}`;
}
function mountRecipe(){
  app.querySelectorAll('[data-rt]').forEach(b=>b.onclick=()=>go('recipe',{tab:b.dataset.rt, cui:sub.cui}));
  app.querySelectorAll('[data-cui]').forEach(b=>b.onclick=()=>{ sub.cui=b.dataset.cui; render(); });
  app.querySelectorAll('[data-rec]').forEach(b=>b.onclick=()=>openRecipe(findRecipe(b.dataset.rec)));
  app.querySelectorAll('[data-simple]').forEach(b=>b.onclick=()=>{ const x=simpleDishes().find(y=>y.dish===b.dataset.simple); openMealAdd(todayIso(), guessSlot(), {name:x.dish, emoji:x.emoji}); });
  $('#ai').onclick = askAI;
}
function missingOf(r){
  const have = new Set(L.inventory(S,todayIso()).filter(i=>i.status!=='expired').map(i=>i.name));
  return r.ingredients.filter(x=>!D.BASIC_SEASONINGS.includes(x) && !have.has(x));
}
function openRecipe(r){
  if (!r) return;
  const have = new Set(L.inventory(S,todayIso()).filter(i=>i.status!=='expired').map(i=>i.name));
  const miss = r.buy && r.buy.length ? r.buy : missingOf(r);
  const saved = (S.savedRecipes||[]).some(x=>x.name===r.name), basic = D.RECIPES.some(x=>x.name===r.name);
  sheet(`<h3>${esc(r.emoji||'🍽️')} ${esc(r.name)}</h3>
   <div class="lbl">분류</div><div class="opt small">${L.CUISINES.map(c=>`<button data-cu="${c}" class="${cuiOf(r)===c?'on':''}" ${saved?'':'disabled'}>${CUI[c][1]} ${CUI[c][0]}</button>`).join('')}</div>
   <div class="lbl" style="margin-top:12px">재료 <small style="font-weight:500;color:var(--sub)">(쌀·양념은 항상 있음)</small></div><div class="opt">${r.ingredients.map(x=>{ const ok=D.BASIC_SEASONINGS.includes(x)||have.has(x); return `<button style="${ok?'':'background:#FFE7E7'}">${ok?'✔':'✖'} ${esc(x)}</button>`; }).join('')}${(r.buy||[]).filter(x=>!r.ingredients.includes(x)).map(x=>`<button style="background:#FFE7E7">🛒 ${esc(x)}</button>`).join('')}</div>
   ${r.steps&&r.steps.length?`<div class="lbl">만드는 법</div><ol class="steps">${r.steps.map(s=>`<li>${esc(s)}</li>`).join('')}</ol>`:''}
   <div class="row"><button class="act" id="meal">📅 식단에 넣기</button>${miss.length?`<button class="act gl" id="need">🛒 장보기에 담기</button>`:`<button class="act g" id="cook">🍽️ 이거 만들었어</button>`}</div>
   <div class="row">${!saved&&!basic?`<button class="act w" id="save">💾 레시피에 저장</button>`:''}${saved?`<button class="act w" id="del" style="color:var(--bad)">🗑 레시피 지우기</button>`:''}</div>`, el=>{
    const keep = {...sub};
    el.querySelectorAll('[data-cu]').forEach(b=>b.onclick=()=>{ if(!saved) return; const n=JSON.parse(JSON.stringify(S)); n.savedRecipes.forEach(x=>{ if(x.name===r.name) x.cuisine=b.dataset.cu; }); commit(n, `${r.name} → ${CUI[b.dataset.cu][0]}`, true); sub=keep; render(); openRecipe(findRecipe(r.name)); });
    $('#meal',el).onclick=()=>openMealAdd(todayIso(), guessSlot(), r);
    const ck=$('#cook',el); if (ck) ck.onclick=()=>{ commit(L.cooked(S,{...r, ingredients:r.ingredients.filter(x=>!D.BASIC_SEASONINGS.includes(x))}), `${r.name} 맛있게 드세요! 재료를 사용 처리했어요`, true); sub=keep; render(); };
    const nd=$('#need',el); if (nd) nd.onclick=()=>{ commit(L.addNeeded(S, r, miss), `${miss.join(', ')} 장보기에 담았어요`, true); sub=keep; render(); };
    const sv=$('#save',el); if (sv) sv.onclick=()=>{ const n=JSON.parse(JSON.stringify(S)); const {book, buy, soonItems, urgency, ...clean} = r; n.savedRecipes=[...(n.savedRecipes||[]).filter(x=>x.name!==r.name), {...clean, cuisine:cuiOf(r)}]; commit(n, `${r.name} 레시피에 저장했어요`, true); sub=keep; render(); };
    const dl=$('#del',el); if (dl) dl.onclick=()=>confirmBox(`${r.name} 레시피를 지울까요?`,'삭제',()=>{ const n=JSON.parse(JSON.stringify(S)); n.savedRecipes=n.savedRecipes.filter(x=>x.name!==r.name); commit(n,'레시피를 지웠어요',true); sub=keep; render(); });
  });
}
const cleanR = (r) => ({ name:String(r.name).slice(0,30), emoji:[...String(r.emoji||'🍽️')].slice(0,2).join(''), cuisine: L.CUISINES.includes(r.cuisine)?r.cuisine:L.cuisineOf(r.name), ingredients:(r.ingredients||[]).map(x=>String(x).slice(0,20)).slice(0,12), steps:(r.steps||[]).map(x=>String(x).slice(0,200)).slice(0,8) });
async function askAI(){
  const inv = L.inventory(S, todayIso()).filter(i=>i.status!=='expired');
  if (!inv.length) { toast('냉장고에 재료가 없어요'); return; }
  sheet(`<h3>🤖 AI가 요리를 고르는 중…</h3><p style="font-size:18px"><span class="spin"></span>&nbsp; 냉장고 재료를 보고 있어요 (15초쯤 걸려요)</p>`);
  try {
    const have = [...new Set(inv.map(i=>i.name))].map(n=>{ const s=inv.filter(i=>i.name===n); return `${n}${s.some(i=>i.status==='soon')?'(유통기한 임박)':''}`; }).join(', ');
    const prompt = `신혼부부 둘이 먹을 집밥을 추천해줘.
냉장고 재료: ${have}
항상 있는 재료(쌀·밥·양념): ${D.BASIC_SEASONINGS.join(', ')}
두 가지로 나눠서 추천해:
1) now: 냉장고 재료와 항상 있는 재료만으로 지금 만들 수 있는 요리
2) buy: 재료 1~2개만 더 사면 만들 수 있는 요리. 예) 소고기 샤브샤브 재료가 있으면 칼국수면을 사서 "소고기 샤브샤브 칼국수". now에 넣은 요리와 겹치면 안 됨.
한식(kor)·중식(chi)·양식(wes)·기타(etc) 분류마다 now와 buy를 각각 3개씩 채워. 냉장고 재료를 골고루 써서 여러 재료가 활용되게 해. 정말 현실적으로 만들 수 없는 분류만 비워.
재료를 굽기만 하는 요리(예: 고등어 구이, 목살 구이)는 빼고, 조리가 들어간 요리를 추천해.
유통기한 임박 재료를 쓰는 요리를 앞에. 재료 이름은 냉장고 재료·항상 있는 재료 이름을 글자 그대로 쓰고, 새로 사야 할 재료는 buy 배열에 짧은 일반 이름으로.
만드는 법은 3~4단계, 한 단계 한 문장으로 짧게.
JSON만 답해: {"now":[{"name":"요리","emoji":"🍲","cuisine":"kor","ingredients":["재료"],"steps":["단계"]}],"buy":[{"name":"요리","emoji":"🍜","cuisine":"kor","ingredients":["재료"],"buy":["살 재료"],"steps":["단계"]}]}`;
    // 답이 이상하면 한 번 더, 그래도 안 되면 다른 모델(제미나이 헬륨 → 3.8 플래시)로
    const tries = [{}, {}, { models:['gemini-helium','gemini-3.8-flash'], timeout:45000 }];
    let j = null;
    for (let k=0; k<tries.length && !j; k++) {
      if (k) { const p=document.querySelector('#dim .sheet p'); if (p) p.innerHTML = `<span class="spin"></span>&nbsp; ${k===1?'한 번 더 물어보는 중이에요':'다른 AI 모델에게 물어보는 중이에요 (조금 걸려요)'}`; }
      try { const r = L.parseAiJson(await Cloud.gemini(prompt, null, tries[k])); if (r && (Array.isArray(r.now) || Array.isArray(r.buy))) j = r; else console.warn('AI 답 형식 이상', r); }
      catch (e) { if (e && e.code==='quota' || e && e.code==='nokey' || e && e.code==='offline') throw e; console.warn('AI 오류', e); }
    }
    if (!j) throw {code:'bad'};
    const ok = (r) => r && typeof r.name==='string' && Array.isArray(r.ingredients);
    const withBuy = (r) => ({...cleanR(r), buy:(Array.isArray(r.buy)?r.buy:[]).map(x=>String(x).slice(0,20))});
    // 앱이 한 번 더 확인: 없는 재료가 있으면 '이것만 사면'으로 옮기고, 3개 이상 모자라면 빼요
    const { now, buy } = L.reconcileAi({ now:(j.now||[]).filter(ok).map(withBuy), buy:(j.buy||[]).filter(ok).map(withBuy) },
      [...new Set(inv.map(i=>i.name))], D.BASIC_SEASONINGS, simpleDishes().map(x=>x.dish));
    if (!now.length && !buy.length) throw {code:'bad'};
    const n = JSON.parse(JSON.stringify(S)); n.aiRec = { at: new Date(Date.now()+9*3600e3).toISOString().slice(0,16), now, buy };
    const keep = {...sub}; commit(n, `AI 추천: 지금 ${now.length}개 · 이것만 사면 ${buy.length}개`, false); sub=keep;
    const first = L.CUISINES.find(c=>(keep.tab==='buy'?buy:now).some(r=>r.cuisine===c)); if (first) sub.cui=first;
    closeSheet(); render();
  } catch(e) {
    const msg = e && e.code==='bad' ? 'AI 답을 이해하지 못했어요. 한 번 더 눌러 주세요.' : aiError(e);
    sheet(`<h3>🤖 AI에게 물어보기</h3><p style="font-size:18px">${esc(msg)}</p><div class="row"><button class="act" id="x">닫기</button></div>`, el=>$('#x',el).onclick=closeSheet);
  }
}

/* ---------- 식단 ---------- */
const SLOT = { b:['아침','🌅'], l:['점심','☀️'], d:['저녁','🌙'] };
const DOW = ['월','화','수','목','금','토','일'];
const dowOf = (iso) => { const [y,m,d]=iso.split('-').map(Number); return DOW[(new Date(y,m-1,d).getDay()+6)%7]; };
function me(){ const u=(window.Cloud&&Cloud.user)||{}; return { key:u.email||'me', name:(u.displayName||u.email||'').split(/[ @]/)[0] || '나' }; }
function guessSlot(){ const h=new Date().getHours(); return h<10?'b':h<15?'l':'d'; }
function todayMealLine(){
  const day=(S.meals||{})[todayIso()]; if(!day) return '오늘 뭐 먹을지 정해요';
  const parts = L.SLOTS.filter(k=>(day[k]||[]).length).map(k=>`${SLOT[k][0]} ${day[k].map(e=>e.name).join('·')}`);
  return parts.length ? '오늘 '+parts.join(' / ') : '오늘 뭐 먹을지 정해요';
}
function mealChip(date, slot, e){
  const up=L.likeCount(e,1), dn=L.likeCount(e,-1), cm=(e.comments||[]).length;
  return `<button class="mchip" data-meal="${date}|${slot}|${e.id}"><span>${esc(e.emoji||'🍽️')} ${esc(e.name)}</span>${up||dn||cm?`<small>${up?`👍${up}`:''}${dn?` 👎${dn}`:''}${cm?` 💬${cm}`:''}</small>`:''}</button>`;
}
function mealHTML(){
  const base = sub.week || todayIso();
  const days = L.weekDates(base), t = todayIso();
  const [y,m] = days[0].split('-').map(Number);
  return top('meal') + `<div class="wkbar"><button class="act w" data-wk="-7">◀</button><div class="wkt"><b>${fmtD(days[0])} ~ ${fmtD(days[6])}</b>${days.includes(t)?'<small>이번 주</small>':`<button class="linkb" data-wk="0" style="margin:0">이번 주로</button>`}</div><button class="act w" data-wk="7">▶</button></div>
  <div class="week">${days.map((d,i)=>{ const day=(S.meals||{})[d]||{};
    return `<section class="dcard${d===t?' today':''}${i>=5?' wkend':''}"><div class="dh"><b>${fmtD(d)}</b> <span>${DOW[i]}</span>${d===t?'<em>오늘</em>':''}</div>
    ${L.SLOTS.map(k=>`<div class="slot"><span class="sl">${SLOT[k][1]} ${SLOT[k][0]}</span><div class="sv">${(day[k]||[]).map(e=>mealChip(d,k,e)).join('')}<button class="madd" data-add="${d}|${k}" aria-label="${fmtD(d)} ${SLOT[k][0]} 추가">＋</button></div></div>`).join('')}</section>`; }).join('')}</div>
  <button class="wastebtn" id="mdel" style="margin-top:16px">🗑 기록 지우기</button>`;
}
function mountMeal(){
  app.querySelectorAll('[data-wk]').forEach(b=>b.onclick=()=>{ const d=+b.dataset.wk; sub.week = d ? L.addDays(sub.week||todayIso(), d) : todayIso(); render(); });
  app.querySelectorAll('[data-add]').forEach(b=>b.onclick=()=>{ const [d,k]=b.dataset.add.split('|'); openMealAdd(d,k,null); });
  app.querySelectorAll('[data-meal]').forEach(b=>b.onclick=()=>{ const [d,k,id]=b.dataset.meal.split('|'); openMeal(d,k,+id); });
  $('#mdel').onclick=openMealDelete;
}
/* 식단에 넣기: 날짜·끼니 고르고, 레시피 검색하거나 직접 적기 */
function openMealAdd(date0, slot0, preset){
  let date=date0, slot=slot0, picked=preset?{name:preset.name, emoji:preset.emoji||'🍽️'}:null, q=preset?preset.name:'';
  // 추천 요리에서 넣을 땐 오늘부터 7일, 식단 칸의 ＋로 넣을 땐 그 주
  // 월~일 주 단위. 추천 요리에서 넣을 땐 지난 날짜는 빼고, 지난주로는 못 감.
  let wk = preset ? todayIso() : date0;
  const weekOf = () => preset ? L.weekDates(wk).filter(d=>d>=todayIso()) : L.weekDates(wk);
  const cands = () => { const seen=new Set(); return [...(preset?[preset]:[]), ...simpleDishes().map(x=>({name:x.dish, emoji:x.emoji, cuisine:'grill'})), ...((S.aiRec||{}).now||[]), ...((S.aiRec||{}).buy||[]), ...(S.savedRecipes||[]), ...D.RECIPES].filter(r=>{ if(seen.has(r.name)) return false; seen.add(r.name); return true; }); };
  let ft = 'all';
  const ftOf = (r) => r.cuisine==='grill' ? 'grill' : cuiOf(r);
  const FT = [['all','전체','🗂️'],['grill','바로','🔥'], ...L.CUISINES.map(c=>[c, CUI[c][0], CUI[c][1]])];
  const ftHTML = () => FT.map(([k,n,e])=>{ const c = k==='all' ? 0 : cands().filter(r=>ftOf(r)===k).length; return `<button data-ft="${k}" class="${ft===k?'on':''}"><span>${e}</span><b>${n}</b>${c?`<i>${c}</i>`:''}</button>`; }).join('');
  const pickHTML = () => cands().filter(r=>(ft==='all' || ftOf(r)===ft) && (!q || r.name.includes(q))).slice(0,60).map(r=>`<button data-r="${esc(r.name)}" class="${picked&&picked.name===r.name?'on':''}">${esc(r.emoji||'🍽️')} ${esc(r.name)}<small>${r.cuisine==='grill'?'바로 먹기':CUI[cuiOf(r)][0]}</small></button>`).join('') || `<div class="none">찾는 레시피가 없어요. 적은 그대로 넣을게요</div>`;
  const bindPick = (el) => el.querySelectorAll('[data-r]').forEach(b=>b.onclick=()=>{ const r=cands().find(x=>x.name===b.dataset.r); picked={name:r.name, emoji:r.emoji||'🍽️'}; q=r.name; $('#q',el).value=q; el.querySelectorAll('[data-r]').forEach(x=>x.classList.toggle('on', x===b)); });
  const draw = (el) => {
    const keepTop = el.scrollTop;
    const week = weekOf();
    el.classList.add('mealsheet');
    el.innerHTML = `<h3>📅 식단에 넣기</h3>
    <div class="lbl">날짜</div>${`<div class="wkmini"><button class="act w" data-mw="-7" aria-label="이전 주" ${preset&&L.weekDates(wk).includes(todayIso())?'disabled':''}>◀</button><b>${fmtD(L.weekDates(wk)[0])} ~ ${fmtD(L.weekDates(wk)[6])}</b><button class="act w" data-mw="7" aria-label="다음 주">▶</button></div>`}<div class="dgrid">${L.weekDates(wk).map((d,i)=> week.includes(d) ? `<button data-d="${d}" class="${d===date?'on':''}${i>=5?' we':''}${d===todayIso()?' td':''}"><span>${DOW[i]}</span><b>${fmtD(d)}</b>${d===todayIso()?'<em>오늘</em>':''}</button>` : `<span class="dgap"></span>`).join('')}</div>
    <div class="lbl" style="margin-top:12px">끼니</div><div class="tabs small">${L.SLOTS.map(k=>`<button data-s="${k}" class="${k===slot?'on':''}">${SLOT[k][1]} ${SLOT[k][0]}</button>`).join('')}</div>
    <div class="lbl">메뉴 <small style="font-weight:500;color:var(--sub)">레시피를 찾아 고르거나 직접 적어요</small></div>
    <input class="inp" id="q" value="${esc(q)}" placeholder="🔍 메뉴 찾기 / 직접 적기 (예: 외식, 라면)" maxlength="30">
    <div class="ftbar">${ftHTML()}</div>
    <div class="pick">${pickHTML()}</div>
    <div class="row dock"><button class="act w" id="no">취소</button><button class="act g" id="ok">${SLOT[slot][0]}에 넣기</button></div>`;
    el.scrollTop = keepTop;
    const qi=$('#q',el);
    // 입력칸은 다시 그리지 않음 (다시 그리면 한글이 ㅂㅜㄹ처럼 풀려요)
    qi.oninput=()=>{ q=qi.value.trim(); if (picked && picked.name!==q) picked=null; const pk=$('.pick',el); pk.innerHTML=pickHTML(); bindPick(el); };
    el.querySelectorAll('[data-d]').forEach(b=>b.onclick=()=>{ date=b.dataset.d; draw(el); });
    el.querySelectorAll('[data-mw]').forEach(b=>b.onclick=()=>{ const n=+b.dataset.mw; if (preset && L.weekDates(L.addDays(wk,n))[6]<todayIso()) return; wk=L.addDays(wk,n); date=L.addDays(date,n); if (date<todayIso() && preset) date=todayIso(); draw(el); });
    el.querySelectorAll('[data-s]').forEach(b=>b.onclick=()=>{ slot=b.dataset.s; draw(el); });
    bindPick(el);
    el.querySelectorAll('[data-ft]').forEach(b=>b.onclick=()=>{ ft=b.dataset.ft; el.querySelectorAll('[data-ft]').forEach(x=>x.classList.toggle('on', x===b)); $('.pick',el).innerHTML=pickHTML(); bindPick(el); });
    $('#no',el).onclick=closeSheet;
    $('#ok',el).onclick=()=>{ const name=(picked?picked.name:q).trim(); if(!name){ $('#q',el).focus(); return; }
      const keep={...sub}; commit(L.addMeal(S, date, slot, {name, emoji:picked?picked.emoji:'🍽️', by:me().name, at:new Date().toISOString()}), `${fmtD(date)} ${SLOT[slot][0]}에 ${name} 넣었어요`, true); sub=keep; if(view==='meal'){ sub.week=date; } render(); };
  };
  sheet('', draw);
}
/* 식단 한 칸: 좋아요·싫어요·댓글 */
function openMeal(date, slot, id){
  const e = (((S.meals||{})[date]||{})[slot]||[]).find(x=>x.id===id); if(!e){ closeSheet(); return; }
  const mine = (e.likes||{})[me().key];
  const r = findRecipe(e.name);
  sheet(`<h3>${esc(e.emoji||'🍽️')} ${esc(e.name)}</h3>
    <div class="isub" style="margin:-6px 0 12px">${fmtD(date)} ${SLOT[slot][1]} ${SLOT[slot][0]}${e.by?` · ${esc(e.by)}이(가) 넣음`:''}</div>
    <div class="row" style="margin:0 0 14px"><button class="act ${mine===1?'g':'w'}" data-v="1">👍 좋아 ${L.likeCount(e,1)||''}</button><button class="act ${mine===-1?'bad':'w'}" data-v="-1">👎 별로 ${L.likeCount(e,-1)||''}</button></div>
    <div class="lbl">댓글</div>
    <div class="cmts">${(e.comments||[]).map(c=>`<div class="cmt"><b>${esc(c.by)}</b><span>${esc(c.text)}</span></div>`).join('') || '<div class="none">아직 댓글이 없어요</div>'}</div>
    <div class="row" style="margin:8px 0"><input class="inp" id="c" placeholder="짧게 한마디 (예: 이거 먹자!)" maxlength="100" style="flex:1"><button class="act g" id="send" style="flex:0 0 auto;min-width:80px">등록</button></div>
    <div class="row dock">${r?`<button class="act w" id="rec">📖 레시피</button>`:''}<button class="act w" id="del" style="color:var(--bad)">🗑 빼기</button><button class="act" id="x">닫기</button></div>`, el=>{
    const keep={...sub};
    el.querySelectorAll('[data-v]').forEach(b=>b.onclick=()=>{ S=L.reactMeal(S,date,slot,id,me().key,+b.dataset.v); save(); sub=keep; render(); openMeal(date,slot,id); });
    const send=()=>{ const v=$('#c',el).value.trim(); if(!v) return; S=L.commentMeal(S,date,slot,id,me().name,v,new Date().toISOString()); save(); sub=keep; render(); openMeal(date,slot,id); };
    $('#send',el).onclick=send; $('#c',el).onkeydown=(ev)=>{ if(ev.key==='Enter') send(); };
    const rb=$('#rec',el); if (rb) rb.onclick=()=>openRecipe(r);
    $('#del',el).onclick=()=>confirmBox(`${fmtD(date)} ${SLOT[slot][0]}의 ${e.name}을(를) 뺄까요?`,'빼기',()=>{ commit(L.removeMeal(S,date,slot,id), `${e.name} 뺐어요`, true); sub=keep; render(); });
    $('#x',el).onclick=closeSheet;
  });
}
/* 기록 지우기: 기간 골라서 */
function openMealDelete(){
  const ds = Object.keys(S.meals||{}).sort();
  let from = ds[0] || todayIso(), to = L.addDays(todayIso(), -1);
  const draw = (el) => {
    const n = ds.filter(d=>d>=from && d<=to).length;
    el.innerHTML = `<h3>🗑 식단 기록 지우기</h3>
    <div class="note" style="text-align:left;margin:0 0 12px">기록은 자동으로 지워지지 않아요. 지우고 싶은 기간을 골라 주세요.</div>
    <div class="lbl">시작</div><div id="w1"></div><div class="lbl">끝</div><div id="w2"></div>
    <div class="note" style="margin:12px 0">${n ? `<b>${n}일</b> 치 식단이 지워져요` : '이 기간에는 기록이 없어요'}</div>
    <div class="row dock"><button class="act w" id="x">취소</button><button class="act bad" id="ok" ${n?'':'disabled'}>지우기</button></div>`;
    wheel($('#w1',el), from, v=>{ from=v; refresh(el); });
    wheel($('#w2',el), to, v=>{ to=v; refresh(el); });
    $('#x',el).onclick=closeSheet;
    $('#ok',el).onclick=()=>{ if (from>to) { toast('시작이 끝보다 늦어요'); return; } const r=L.deleteMealsRange(S,from,to); confirmBox(`${fmtD(from)} ~ ${fmtD(to)} 식단 ${r.days}일 치를 지울까요?`,'지우기',()=>{ const keep={...sub}; commit(r.state, `식단 ${r.days}일 치를 지웠어요`, true); sub=keep; render(); }); };
  };
  const refresh = (el) => { const n = ds.filter(d=>d>=from && d<=to).length; const nt=el.querySelectorAll('.note')[1]; if(nt) nt.innerHTML = from>to ? '시작이 끝보다 늦어요' : (n?`<b>${n}일</b> 치 식단이 지워져요`:'이 기간에는 기록이 없어요'); const ok=$('#ok',el); if(ok) ok.disabled=!n||from>to; };
  sheet('', draw);
}

/* ---------- AI 오류 ---------- */
function aiError(e){
  const c = e && e.code;
  if (c==='quota') return '오늘 AI 무료 사용량을 다 썼어요. 내일 다시 해 주세요.';
  if (c==='nokey') return 'AI 열쇠가 아직 설정되지 않았어요.';
  if (c==='offline') return '인터넷 연결을 확인해 주세요.';
  return '잠시 뒤에 다시 해 주세요.';
}

/* ---------- 로그인 ---------- */
function loginHTML(){
  const st = window.Cloud ? Cloud.status : 'loading';
  let inner;
  if (st==='pending') inner = `<p class="lmsg"><b>${esc(Cloud.user?Cloud.user.email:'')}</b><br>승인을 기다리고 있어요 🦝<br>관리자가 승인하면 바로 열려요.</p><button class="act w" id="out">다른 계정으로 로그인</button>`;
  else if (st==='signedOut') inner = `<button class="act" id="in">구글 계정으로 로그인</button><p class="lmsg">처음 로그인하면 관리자 승인 후 쓸 수 있어요.</p>`;
  else if (st==='error') inner = `<p class="lmsg">연결에 문제가 있어요.<br>${esc(Cloud.error||'')}</p><button class="act w" id="retry">다시 시도</button>`;
  else inner = `<p class="lmsg"><span class="spin"></span>&nbsp; 불러오는 중…</p>`;
  return `<div class="hero" style="padding-top:12vh">${RACCOONS}<div class="title">구리네 <span>냉장고</span></div></div><div class="login">${inner}</div>`;
}
function mountLogin(){
  const i=$('#in'); if (i) i.onclick=()=>Cloud.login().catch(e=>{ toast('로그인하지 못했어요. 다시 눌러 주세요'); });
  const o=$('#out'); if (o) o.onclick=()=>Cloud.logout();
  const r=$('#retry'); if (r) r.onclick=()=>location.reload();
}

/* ---------- 가족 관리 (관리자) ---------- */
function openFamily(){
  const draw = (el) => {
    const rq = Cloud.requests, mb = Cloud.members;
    el.innerHTML = `<h3>👪 가족 관리</h3>
    <div class="lbl" style="margin-top:14px">승인 대기 ${rq.length}명</div>
    <div class="list">${rq.length ? rq.map((r,i)=>`<div class="item"><div class="nm">${esc(r.name||'이름 없음')}<small>${esc(r.email)}</small></div><button class="act w" data-rj="${i}" style="flex:0 0 auto;min-width:0;min-height:48px">거절</button><button class="act g" data-ap="${i}" style="flex:0 0 auto;min-width:0;min-height:48px">승인</button></div>`).join('') : '<div class="note" style="text-align:left">새 요청이 없어요</div>'}</div>
    <div class="lbl" style="margin-top:20px">함께 쓰는 가족 ${mb.length+1}명</div>
    <div class="list"><div class="item"><div class="nm">나 (관리자)<small>${esc(Cloud.user.email)}</small></div></div>${mb.map((m,i)=>`<div class="item"><div class="nm">${esc(m.name||'가족')}<small>${esc(m.email)}</small></div><button class="act w" data-rm="${i}" style="flex:0 0 auto;min-width:0;min-height:48px">내보내기</button></div>`).join('')}</div>
    <div class="row dock"><button class="act w" id="x">닫기</button></div>`;
    $('#x',el).onclick=closeSheet;
    el.querySelectorAll('[data-ap]').forEach(b=>b.onclick=()=>Cloud.approve(rq[+b.dataset.ap]).then(()=>toast('승인했어요')));
    el.querySelectorAll('[data-rj]').forEach(b=>b.onclick=()=>Cloud.reject(rq[+b.dataset.rj]).then(()=>toast('거절했어요')));
    el.querySelectorAll('[data-rm]').forEach(b=>b.onclick=()=>{ const m=mb[+b.dataset.rm]; if (b.dataset.sure){ Cloud.removeMember(m).then(()=>toast('내보냈어요')); } else { b.dataset.sure='1'; b.textContent='정말요?'; } });
  };
  sheet('', el => { draw(el); famDraw = () => { if (document.body.contains(el)) draw(el); }; });
}
let famDraw = null;

/* ---------- 화면 켜두기 (아이패드) ---------- */
const isIPad = /iPad/.test(navigator.userAgent) || (navigator.platform==='MacIntel' && navigator.maxTouchPoints>1);
let wake = null;
async function keepAwake(){ if (!isIPad || !('wakeLock' in navigator)) return; try { wake = await navigator.wakeLock.request('screen'); } catch(e){} }
document.addEventListener('visibilitychange', ()=>{ if (document.visibilityState==='visible') keepAwake(); });

/* ---------- 렌더 ---------- */
function render(){
  if (view==='login'){ app.innerHTML=loginHTML(); mountLogin(); }
  else if (view==='home'){ app.innerHTML=homeHTML(); tick(); $('#logout').onclick=()=>confirmBox('로그아웃할까요?','로그아웃',()=>Cloud.logout()); const f=$('#fam'); if (f) f.onclick=openFamily; }
  else if (view==='add'){ app.innerHTML=addHTML()+navHTML(); mountAdd(); }
  else if (view==='status' || view==='shop'){ app.innerHTML=statusHTML()+navHTML(); mountStatus(); }
  else if (view==='recipe'){ app.innerHTML=recipeHTML()+navHTML(); mountRecipe(); }
  else if (view==='meal'){ app.innerHTML=mealHTML()+navHTML(); mountMeal(); }
}
function boot(){
  view = 'login'; render();
  Cloud.on((type, data) => {
    if (type==='status'){
      if (Cloud.status==='ready'){ if (view==='login'){ view='home'; render(); keepAwake(); } }
      else { closeSheet(); view='login'; render(); }
    }
    if (type==='admin'){ if (famDraw) famDraw(); if (view==='home' && !$('#dim')) render(); }
    if (type==='state'){
      if (data) applyRemote(data);
      else Cloud.push(S);   // 처음 쓰는 집: 지금 상태를 올림
    }
  });
}
if (window.Cloud) boot(); else window.addEventListener('cloud-ready', boot, { once:true });
})();
