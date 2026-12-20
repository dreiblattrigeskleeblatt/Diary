'use strict';
const NOW = new Date().getFullYear(), START = 2007, START_MONTH = {2007: 4};
const HUES = [340,10,40,100,150,180,205,230,260,285,310,0];
const $ = id => document.getElementById(id);
let DIARY = {}, year = NOW, stack = ['s0'], fails = 0, locked = false;

/* ---------- 비밀번호 복호화 (PBKDF2 → AES-GCM) ---------- */
const b64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
async function decrypt(pw) {
  const f = await (await fetch('data/diary.enc.json', {cache: 'no-store'})).json();
  const km = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey({name: 'PBKDF2', salt: b64(f.salt), iterations: f.iters, hash: 'SHA-256'}, km, {name: 'AES-GCM', length: 256}, false, ['decrypt']);
  const buf = await crypto.subtle.decrypt({name: 'AES-GCM', iv: b64(f.iv)}, key, b64(f.data));
  return JSON.parse(new TextDecoder().decode(buf));
}
$('pw').addEventListener('keydown', async e => {
  if (e.key !== 'Enter' || locked) return;
  locked = true; $('msg').textContent = '확인 중…';
  try {
    DIARY = await decrypt($('pw').value);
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
  ['s0','s1','s2','s3'].forEach(s => $(s).classList.toggle('on', s === id));
  if (stack[stack.length - 1] !== id) stack.push(id);
  $('back').style.display = (id === 's0' || id === 's1') ? 'none' : 'block';
}
$('back').onclick = () => { stack.pop(); const p = stack.pop(); show(p); };

/* ---------- 연도: 올해가 맨 위, 아래로 스크롤하면 과거 ---------- */
const box = $('box');
function initYears() {
  box.innerHTML = '';
  for (let y = NOW; y >= START; y--) {
    const e = document.createElement('div'); e.className = 'yr'; e.textContent = y; e.dataset.y = y; box.appendChild(e);
  }
  box.scrollTop = 0; sync();
}
function sync() {
  const i = Math.max(0, Math.min(Math.round(box.scrollTop / 60), NOW - START));
  [...box.children].forEach((c, k) => c.classList.toggle('sel', k === i));
  year = NOW - i;
}
box.addEventListener('scroll', sync);
box.onclick = ev => {
  const y = +ev.target.dataset.y; if (!y) return;
  if (y === year) openYear(); else box.scrollTo({top: (NOW - y) * 60, behavior: 'smooth'});
};

/* ---------- 월 표지 ---------- */
const cover = (m, el) => {
  el.style.background = `linear-gradient(145deg,hsl(${HUES[m-1]},55%,45%),hsl(${HUES[m-1]},60%,28%))`;
  el.innerHTML = '<small></small><b></b><span>♥</span>';
  el.querySelector('small').textContent = year; el.querySelector('b').textContent = m + '월';
};
function openYear() {
  const row = $('row'); row.innerHTML = '';
  for (let m = START_MONTH[year] || 1; m <= 12; m++) {
    const c = document.createElement('div'); c.className = 'cv'; c.dataset.m = m; cover(m, c); row.appendChild(c);
  }
  row.onclick = ev => { const c = ev.target.closest('.cv'); if (c) openBook(+c.dataset.m); };
  show('s2');
  const first = START_MONTH[year] || 1, cur = year === NOW ? new Date().getMonth() + 1 : first;
  row.scrollLeft = Math.max(0, cur - first) * 200;
}

/* ---------- 기록 블록 렌더 (innerHTML 미사용, URL 검증) ---------- */
const okLink = u => { try { return ['http:', 'https:'].includes(new URL(u).protocol) ? u : null; } catch (_) { return null; } };
const okAsset = u => /^assets\/[\w\-./]+$/.test(u) && !u.includes('..') ? u : null;
function block(b) {
  let e;
  if (b.type === 'text') { e = document.createElement('p'); e.textContent = b.text; }
  else if (b.type === 'image' && okAsset(b.src)) { e = document.createElement('img'); e.src = b.src; e.alt = b.alt || ''; e.loading = 'lazy'; }
  else if (b.type === 'video' && okAsset(b.src)) { e = document.createElement('video'); e.src = b.src; e.controls = true; e.preload = 'metadata'; }
  else if (b.type === 'youtube' && /^[\w-]{11}$/.test(b.id)) { e = document.createElement('iframe'); e.src = 'https://www.youtube-nocookie.com/embed/' + b.id; e.allowFullscreen = true; e.referrerPolicy = 'no-referrer'; }
  else if (b.type === 'link' && okLink(b.url)) { e = document.createElement('a'); e.href = b.url; e.textContent = '🔗 ' + (b.label || b.url); e.target = '_blank'; e.rel = 'noopener noreferrer'; }
  return e;
}

/* ---------- 다이어리 펼치기 ---------- */
let k = 0, items = [];
function openBook(m) {
  const data = DIARY[year + '-' + String(m).padStart(2, '0')] || {};
  let days = Object.keys(data).map(Number).sort((a, b) => a - b);
  const bk = $('book'); bk.innerHTML = ''; items = []; k = 0;
  const c = document.createElement('div'); c.className = 'pg bk-cover'; cover(m, c); items.push(c);
  if (!days.length) days = [0];
  days.forEach((d, i) => {
    const p = document.createElement('div'); p.className = 'pg paper';
    const body = document.createElement('div'); body.className = 'body';
    if (!d) { const t = document.createElement('p'); t.textContent = '아직 기록이 없어요.'; body.appendChild(t); p.appendChild(body); }
    else {
      const wd = new Date(year, m - 1, d).toLocaleDateString('ko-KR', {weekday: 'long'});
      const dt = document.createElement('div'); dt.className = 'd'; dt.textContent = `${year}. ${m}. ${d} · ${wd}`;
      const h = document.createElement('h3'); h.textContent = data[d].title;
      (data[d].blocks || []).forEach(b => { const e = block(b); if (e) body.appendChild(e); });
      const n = document.createElement('div'); n.className = 'n'; n.textContent = `${i + 1} / ${days.length}`;
      p.append(dt, h, body, n);
    }
    items.push(p);
  });
  items.forEach((p, i) => { p.style.zIndex = items.length - i; bk.appendChild(p); });
  show('s3'); setTimeout(() => go(1), 450);
}
function go(dir) {
  if (dir > 0 && k < items.length - 1) items[k++].classList.add('flip');
  else if (dir < 0 && k > 0) items[--k].classList.remove('flip');
}
const bkEl = $('book'); let sx = null, sy = 0;
bkEl.addEventListener('click', ev => {
  if (ev.target.closest('a,video')) return;
  const r = bkEl.getBoundingClientRect(); go(ev.clientX > r.left + r.width / 2 ? 1 : -1);
});
bkEl.addEventListener('touchstart', e => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, {passive: true});
bkEl.addEventListener('touchend', e => {
  if (sx === null) return;
  const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy;
  if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) { go(dx < 0 ? 1 : -1); e.preventDefault(); }
  sx = null;
});
