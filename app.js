'use strict';
const NOW = new Date().getFullYear(), START = 2007, START_MONTH = {2007: 4};
const HUES = [340,10,40,100,150,180,205,230,260,285,310,0];
const $ = id => document.getElementById(id);
const pad = n => String(n).padStart(2, '0');
const h = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
let DIARY = {}, THEME = {cover: {}, paper: ''}, year = NOW, stack = ['s0'], fails = 0, locked = false, tab = 'photo', order = {photo: 'new', video: 'new', link: 'new'};

/* ---------- 비밀번호 복호화 (PBKDF2 → AES-GCM) ---------- */
const b64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
async function decrypt(pw) {
  const f = await (await fetch('data/diary.enc.json', {cache: 'no-store'})).json();
  const km = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey({name: 'PBKDF2', salt: b64(f.salt), iterations: f.iters, hash: 'SHA-256'}, km, {name: 'AES-GCM', length: 256}, false, ['decrypt']);
  return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name: 'AES-GCM', iv: b64(f.iv)}, key, b64(f.data))));
}
$('pw').addEventListener('keydown', async e => {
  if (e.key !== 'Enter' || locked) return;
  locked = true; $('msg').textContent = '확인 중…';
  try {
    DIARY = await decrypt($('pw').value);
    try { THEME = Object.assign({cover: {}, paper: ''}, await (await fetch('data/theme.json', {cache: 'no-store'})).json()); } catch (_) {}
    $('pw').value = ''; stack = []; show('s1'); initYears();
  } catch (_) {
    fails++; $('pw').value = '';
    const wait = Math.min(2 ** fails, 60);
    $('msg').textContent = '비밀번호가 달라요. ' + wait + '초 후 다시 시도할 수 있어요';
    await new Promise(r => setTimeout(r, wait * 1000));
    $('msg').textContent = '비밀번호를 입력하고 Enter';
  }
  locked = false;
});

/* ---------- 화면 전환 ---------- */
function show(id) {
  ['s0','s1','s2','s3','s4'].forEach(s => $(s).classList.toggle('on', s === id));
  if (stack[stack.length - 1] !== id) stack.push(id);
  $('back').style.display = (id === 's0' || id === 's1') ? 'none' : 'block';
  $('jump').style.display = id === 's3' ? 'block' : 'none';
  $('panel').classList.remove('on');
}
$('back').onclick = () => { stack.pop(); show(stack.pop()); };

/* ---------- 연도: 올해가 맨 위, 아래로 스크롤하면 과거 ---------- */
const box = $('box');
function initYears() {
  box.innerHTML = '';
  for (let y = NOW; y >= START; y--) { const e = h('div', 'yr'), n = h('span', '', y); n.dataset.y = y; e.append(n); box.appendChild(e); }
  box.scrollTop = 0; sync();
}
function sync() {
  const i = Math.max(0, Math.min(Math.round(box.scrollTop / 60), NOW - START));
  [...box.children].forEach((c, k) => c.classList.toggle('sel', k === i));
  year = NOW - i;
}
box.addEventListener('scroll', sync);
box.onclick = ev => {
  const y = +ev.target.dataset.y;
  if (!y) { openAlbum(); return; }
  if (y === year) openYear(); else box.scrollTo({top: (NOW - y) * 60, behavior: 'smooth'});
};

/* ---------- 검증 ---------- */
const okLink = u => { try { return ['http:', 'https:'].includes(new URL(u).protocol) ? u : null; } catch (_) { return null; } };
const okAsset = u => typeof u === 'string' && /^assets\/[\w\-./]+$/.test(u) && !u.includes('..') ? u : null;

/* ---------- 표지 (theme.json 이미지가 있으면 사용) ---------- */
function cover(y, m, el) {
  const u = okAsset(THEME.cover[y + '-' + pad(m)] || THEME.cover.default);
  if (u) { el.style.backgroundImage = `url("${u}")`; el.classList.add('img'); el.textContent = ''; return; }
  el.style.background = `linear-gradient(145deg,hsl(${HUES[m-1]},55%,45%),hsl(${HUES[m-1]},60%,28%))`;
  el.append(h('small', '', y), h('b', '', m + '월'), h('span', '', '♥'));
}
function openYear() {
  const row = $('row'); row.innerHTML = '';
  for (let m = START_MONTH[year] || 1; m <= 12; m++) { const c = h('div', 'cv'); c.dataset.m = m; cover(year, m, c); row.appendChild(c); }
  row.onclick = ev => { const c = ev.target.closest('.cv'); if (c) openBook(year, +c.dataset.m); };
  show('s2');
  const first = START_MONTH[year] || 1, cur = year === NOW ? new Date().getMonth() + 1 : first;
  row.scrollLeft = Math.max(0, cur - first) * 200;
}

/* ---------- 블록 렌더 ---------- */
function block(b) {
  let e;
  if (b.type === 'text') { e = h('p', '', b.text); }
  else if (b.type === 'image' && okAsset(b.src)) { e = h('img'); e.src = b.src; e.alt = b.alt || ''; e.loading = 'lazy'; }
  else if (b.type === 'video' && okAsset(b.src)) { e = h('video'); e.src = b.src; e.controls = true; e.preload = 'metadata'; }
  else if (b.type === 'youtube' && /^[\w-]{11}$/.test(b.id)) { e = h('iframe'); e.src = 'https://www.youtube-nocookie.com/embed/' + b.id; e.allowFullscreen = true; e.referrerPolicy = 'no-referrer'; }
  else if (b.type === 'link' && okLink(b.url)) { e = h('a', '', '🔗 ' + (b.label || b.url)); e.href = b.url; e.target = '_blank'; e.rel = 'noopener noreferrer'; }
  return e;
}
function gallery(list) {
  const g = h('div', 'gal'), im = h('img'), cnt = h('div', 'cnt');
  const pv = h('button', 'gb l', '‹'), nx = h('button', 'gb r', '›'); pv.ariaLabel = '이전 사진'; nx.ariaLabel = '다음 사진';
  let i = 0;
  const set = j => { i = (j + list.length) % list.length; im.src = list[i].src; im.alt = list[i].alt || ''; cnt.textContent = `${i + 1} / ${list.length}`; };
  pv.onclick = () => set(i - 1); nx.onclick = () => set(i + 1);
  g.append(im, pv, nx, cnt); set(0); return g;
}

/* ---------- 다이어리 펼치기 ---------- */
let k = 0, items = [], curDays = [], curY = 0, curM = 0;
function openBook(y, m, day) {
  year = y; curY = y; curM = m;
  const data = DIARY[y + '-' + pad(m)] || {};
  curDays = Object.keys(data).map(Number).sort((a, b) => a - b);
  const days = curDays.length ? curDays : [0];
  const bk = $('book'); bk.innerHTML = ''; items = []; k = 0;
  const c = h('div', 'pg bk-cover'); cover(y, m, c); items.push(c);
  const pu = okAsset(THEME.paper);
  days.forEach((d, i) => {
    const p = h('div', 'pg paper'), body = h('div', 'body');
    if (pu) { p.classList.add('themed'); p.style.backgroundImage = `url("${pu}")`; }
    if (!d) { body.append(h('p', '', '아직 기록이 없어요.')); p.append(body); }
    else {
      const wd = new Date(y, m - 1, d).toLocaleDateString('ko-KR', {weekday: 'long'});
      const bl = data[d].blocks || [], imgs = bl.filter(b => b.type === 'image' && okAsset(b.src));
      let gal = false;
      bl.forEach(b => {
        if (b.type === 'image') {
          if (!okAsset(b.src)) return;
          if (imgs.length < 2) body.append(block(b)); else if (!gal) { gal = true; body.append(gallery(imgs)); }
          return;
        }
        const e = block(b); if (e) body.append(e);
      });
      p.append(h('div', 'd', `${y}. ${m}. ${d} · ${wd}`), h('h3', '', data[d].title), body, h('div', 'n', `${i + 1} / ${days.length}`));
    }
    items.push(p);
  });
  items.forEach((p, i) => { p.style.zIndex = items.length - i; bk.appendChild(p); });
  show('s3');
  const t = day ? curDays.indexOf(day) + 1 : 1;
  setTimeout(() => flipTo(Math.max(1, t)), 450);
}
function flipTo(t) { t = Math.max(0, Math.min(t, items.length - 1)); items.forEach((p, i) => p.classList.toggle('flip', i < t)); k = t; }
const go = dir => flipTo(k + dir);
const bkEl = $('book'); let sx = null, sy = 0;
bkEl.addEventListener('click', ev => {
  if (ev.target.closest('a,video,button,.gal')) return;
  const r = bkEl.getBoundingClientRect(); go(ev.clientX > r.left + r.width / 2 ? 1 : -1);
});
bkEl.addEventListener('touchstart', e => { sx = e.target.closest('.gal,video') ? null : e.touches[0].clientX; sy = e.touches[0].clientY; }, {passive: true});
bkEl.addEventListener('touchend', e => {
  if (sx === null) return;
  const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy;
  if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) { go(dx < 0 ? 1 : -1); e.preventDefault(); }
  sx = null;
});

/* ---------- 날짜로 바로 이동 ---------- */
$('jump').onclick = () => {
  const p = $('panel'); p.innerHTML = '';
  const pb = h('div', 'pbox'), dg = h('div', 'dg');
  pb.append(h('h4', '', `${curY}년 ${curM}월 · 날짜로 이동`));
  const last = new Date(curY, curM, 0).getDate();
  for (let d = 1; d <= last; d++) {
    const b = h('button', '', d), has = curDays.includes(d); b.disabled = !has;
    if (has) b.onclick = () => { flipTo(curDays.indexOf(d) + 1); p.classList.remove('on'); };
    dg.append(b);
  }
  pb.append(dg); p.append(pb); p.classList.add('on');
};
$('panel').onclick = e => { if (e.target === $('panel')) $('panel').classList.remove('on'); };

/* ---------- 앨범 (사진 · 영상 · 링크 모아보기) ---------- */
function openAlbum() { show('s4'); renderAlbum(); }
function renderAlbum() {
  const tabs = $('tabs'), grid = $('grid'); tabs.innerHTML = ''; grid.innerHTML = '';
  [['photo', '사진'], ['video', '영상'], ['link', '링크']].forEach(([t, n]) => {
    const s = h('span', t === tab ? 'on' : '', n); s.onclick = () => { tab = t; renderAlbum(); }; tabs.append(s);
  });
  const sr = $('sortrow'); sr.innerHTML = '';
  const so = h('span', 'sort', (order[tab] === 'new' ? '최신순' : '오래된순') + ' ⇅'); so.onclick = () => { order[tab] = order[tab] === 'new' ? 'old' : 'new'; renderAlbum(); }; sr.append(so);
  grid.className = 'grid' + (tab === 'link' ? ' links' : '');
  const dir = order[tab] === 'new' ? -1 : 1;
  Object.keys(DIARY).sort((a, b) => dir * (a < b ? -1 : a > b ? 1 : 0)).forEach(key => {
    const [y, m] = key.split('-').map(Number);
    Object.keys(DIARY[key]).map(Number).sort((a, b) => dir * (a - b)).forEach(d => {
      (DIARY[key][d].blocks || []).forEach(b => {
        let t = null, kind = null;
        if (tab === 'photo' && b.type === 'image' && okAsset(b.src)) { t = h('div', 'tile'); const i = h('img'); i.src = b.src; i.alt = ''; i.loading = 'lazy'; t.append(i); }
        else if (tab === 'video' && (b.type === 'video' || b.type === 'youtube')) { t = h('div', 'tile', '▶'); }
        else if (tab === 'link' && b.type === 'link' && okLink(b.url)) { t = h('div', 'tile'); const a = h('a', '', '🔗 ' + (b.label || b.url)); a.href = b.url; a.target = '_blank'; a.rel = 'noopener noreferrer'; t.append(a); }
        if (!t) return;
        t.append(h('small', '', `${y}.${m}.${d}`));
        t.onclick = ev => { if (!ev.target.closest('a')) openBook(y, m, d); };
        grid.append(t);
      });
    });
  });
  if (!grid.children.length) grid.append(h('div', 'hint', '아직 없어요'));
}
