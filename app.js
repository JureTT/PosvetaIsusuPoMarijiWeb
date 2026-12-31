'use strict';
/* Posveta Isusu Kristu po Mariji – web verzija (PWA). Sve se čuva na uređaju (localStorage). */

const SCALES = [0.85, 1, 1.15, 1.3, 1.5];
const SPEEDS = [0.85, 1, 1.2];
const FEASTS = [
  [3, 25, '25. ožujka - Navještenje Gospodinovo'],
  [5, 31, '31. svibnja - Pohod Blažene Djevice Marije'],
  [8, 15, '15. kolovoza - Uznesenje Blažene Djevice Marije'],
  [9, 8, '8. rujna - Rođenje Blažene Djevice Marije'],
  [12, 8, '8. prosinca - Bezgrješno začeće Blažene Djevice Marije']
];

/* ---------- storage ---------- */
const store = {
  get(k, def) { try { const v = localStorage.getItem('p_' + k); return v === null ? def : JSON.parse(v); } catch (e) { return def; } },
  set(k, v) { try { localStorage.setItem('p_' + k, JSON.stringify(v)); } catch (e) { /* private mode */ } },
  del(k) { try { localStorage.removeItem('p_' + k); } catch (e) { /* ignore */ } }
};

/* ---------- helpers ---------- */
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const epochOf = (y, m, d) => Math.round(Date.UTC(y, m - 1, d) / 86400000);
const todayEpoch = () => { const n = new Date(); return epochOf(n.getFullYear(), n.getMonth() + 1, n.getDate()); };
const fmtDate = e => { const d = new Date(e * 86400000); return d.getUTCDate() + '.' + (d.getUTCMonth() + 1) + '.' + d.getUTCFullYear() + '.'; };
const WD = ['ned', 'pon', 'uto', 'sri', 'čet', 'pet', 'sub'];
const fmtDateWd = e => { const d = new Date(e * 86400000); return WD[d.getUTCDay()] + ', ' + d.getUTCDate() + '. ' + (d.getUTCMonth() + 1) + '. ' + d.getUTCFullYear() + '.'; };
const isoOf = e => new Date(e * 86400000).toISOString().slice(0, 10);

let ENT = [], DAYS = [], INTRO = [], PRAYERS = [], BOOK_TITLE = 'Posveta Isusu Kristu po Mariji';

const startDay = () => store.get('start', null);
const total = () => DAYS.length;
const begun = () => { const s = startDay(); return s !== null && todayEpoch() >= s; };
const inSeries = () => { const s = startDay(); if (s === null) return false; const d = todayEpoch() - s; return d >= 0 && d < total(); };
const todayIndex = () => { const s = startDay(); if (s === null) return 0; return Math.min(Math.max(todayEpoch() - s, 0), Math.max(total() - 1, 0)); };
const doneSet = () => new Set(store.get('done', []));
const isDone = i => doneSet().has(i);
const isDoneP = i => new Set(store.get('doneP', [])).has(i);
const setDoneP = (i, v) => { const s = new Set(store.get('doneP', [])); v ? s.add(i) : s.delete(i); store.set('doneP', [...s]); };
const setDone = (i, v) => { const s = doneSet(); v ? s.add(i) : s.delete(i); store.set('done', [...s]); };
const doneCount = () => { const s = doneSet(); let n = 0; for (let i = 0; i < total(); i++) if (s.has(i)) n++; return n; };
const missedDays = () => { if (!begun()) return []; const t = todayIndex(), s = doneSet(), out = []; for (let i = 0; i < t; i++) if (!s.has(i)) out.push(i); return out; };

/* ---------- theme ---------- */
function applyTheme() {
  const p = applyPalette(store.get('theme', 'light'));
  document.documentElement.style.setProperty('--scale', SCALES[scaleIndex()]);
  document.body.classList.toggle('justify', store.get('justify', false));
  const f = fontOf(), r = document.documentElement.style;
  r.setProperty('--bodyfont', f[2]); r.setProperty('--fscale', f[3]); r.setProperty('--fw', f[4]);
  let m = document.querySelector('meta[name=theme-color]');
  if (m) m.setAttribute('content', p.bg);
}
const scaleIndex = () => Math.min(Math.max(store.get('scale', 1), 0), SCALES.length - 1);

/* ---------- text ---------- */
const CUT = '\n\n\u2014\n\n';
const hLevel = p => p.startsWith('#### ') ? 4 : p.startsWith('### ') ? 3 : p.startsWith('## ') ? 2 : 0;
const hText = p => { const l = hLevel(p); return l === 4 ? p.slice(5) : l === 3 ? p.slice(4) : l === 2 ? p.slice(3) : p; };
const isFoot = p => hLevel(p) === 0 && /^\*{1,4} [\s\S]*$/.test(p);
const isQuote = p => p.startsWith('> ');
const paragraphs = text => text.split('\n\n');
function chapterKind(h) {
  const k = h.toLowerCase().trim().replace(/:+$/, '').trim();
  if (k === 'razmatranje') return 'M';
  if (k === 'molitva prije razmatranja') return 'P';
  if (k === 'citati iz biblije') return 'B';
  if (k.startsWith('međugorsk')) return 'G';
  if (k === 'duhovni tekst') return 'S';
  if (k === 'duhovna vježba') return 'E';
  return null;
}
function findChapters(pars) {
  const out = [];
  let med = false, spirit = false, prayerAt = -1, first = -1;
  pars.forEach((p, i) => {
    if (!p.startsWith('## ')) return;
    const m = chapterKind(p.slice(3));
    if (!m) return;
    if (first < 0) first = i;
    if (m === 'P') { if (!med && prayerAt < 0) prayerAt = i; }
    else if (m === 'M') {
      if (!med) { med = true; out.push(prayerAt >= 0 ? {i: prayerAt, t: 'Razmatranje i molitva'} : {i, t: 'Razmatranje'}); }
      else if (!spirit) { spirit = true; out.push({i, t: 'Duhovni tekst'}); }
    }
    else if (m === 'B') out.push({i, t: 'Citati iz Biblije'});
    else if (m === 'G') out.push({i, t: 'Gospina poruka'});
    else if (m === 'S') { if (!spirit) { spirit = true; out.push({i, t: 'Duhovni tekst'}); } }
    else if (m === 'E') out.push({i, t: 'Duhovna vježba'});
  });
  if (first >= 8) { out.unshift({i: 0, t: 'Dnevni red'}); return out.length >= 2 ? out : []; }
  return out.length >= 2 ? out : [];
}
function tocHtml(pars) {
  const ch = findChapters(pars);
  if (!ch.length) return '';
  return `<div class="box toc"><button class="link" data-act="toc" id="tocBtn">Sadržaj ▾</button><div id="tocList" hidden>${ch.map(c => `<button class="link" data-act="goto" data-p="${c.i}">› ${esc(c.t)}</button>`).join('')}</div></div>`;
}

/* footnote markers (* ** *** ****) inside text become small raised links; the first one of a kind is the target of the way back */
function textHtml(t, ctx) {
  let out = '', last = 0, m;
  const re = /\*+/g;
  while ((m = re.exec(t))) {
    if (m[0].length > 4) continue;
    out += esc(t.slice(last, m.index));
    const key = m[0] + '#' + ctx.sec;
    const first = !ctx.seen.has(key); ctx.seen.add(key);
    out += `<sup class="fr"${first ? ` data-ref="${key}"` : ''}><a data-fn="${key}">${m[0]}</a></sup>`;
    last = m.index + m[0].length;
  }
  return out + esc(t.slice(last));
}
function blockHtml(p, centred, i, ctx) {
  const quote = isQuote(p);
  const lines = (quote ? p.slice(2) : p).split('\n');
  const body = lines.map(line => {
    const lv = hLevel(line), inner = textHtml(hText(line), ctx);
    if (lv === 2) return `<span class="l h2">${inner}</span>`;
    if (lv === 3) return `<span class="l h3">${inner}</span>`;
    if (lv === 4) return `<span class="l h4">${inner}</span>`;
    return `<span class="l${quote || centred ? ' it' : ''}">${inner}</span>`;
  }).join('');
  return `<p data-p="${i}"${quote || centred ? ' class="ctr"' : ''}>${body}</p>`;
}
function footHtml(p, i, ctx, prevNote) {
  const m = /^(\*{1,4}) ([\s\S]*)$/.exec(p), key = m[1] + '#' + ctx.sec;
  return (prevNote ? '' : '<hr class="fnrule">') + `<p class="fn" data-p="${i}" data-note="${key}"><a class="fnm" data-back="${key}"><b>${m[1]}</b> </a>${textHtml(m[2], ctx)} <a class="fnb" data-back="${key}">↩</a></p>`;
}
/* mode 'day': flame dividers before chapters, Bible and Mary passages centred; 'page': plain */
function bodyHtml(text, mode) {
  const pars = paragraphs(text), ctx = {sec: 0, seen: new Set()};
  const at = mode === 'day' ? new Map(findChapters(pars).map(c => [c.i, c])) : new Map();
  let centred = false, prev = false, out = '';
  pars.forEach((p, i) => {
    if (!p.trim()) return;
    if (p === '\u2014') { ctx.sec++; return; }
    if (at.has(i) && i > 0) out += '<div class="divider"><i></i><span class="flame dv"></span><i></i></div>';
    if (isFoot(p)) { out += footHtml(p, i, ctx, prev); prev = true; return; }
    prev = false;
    if (mode === 'day' && p.startsWith('## ')) { const k = chapterKind(p.slice(3).split('\n')[0]); centred = k === 'B' || k === 'G'; }
    out += blockHtml(p, mode === 'day' && centred, i, ctx);
  });
  return out;
}
/* what is read aloud: no notes, no markers */
const LITANY = {
  litanije_lauretanske: [['Sveta Marijo,', 'Kraljice mira,', 'Moli za nas.']],
  litanije_isus: [['Isuse, sjajnost Očeva,', 'Isuse, kruno svih svetih,', 'Smiluj nam se.'], ['Od svakoga grijeha,', 'Po slavi svojoj,', 'Oslobodi nas, Isuse.']],
  litanije_srce: [['Sine, Otkupitelju svijeta, Bože,', 'Sveto Trojstvo, jedan Bože,', 'Smiluj nam se.'], ['Srce Isusovo, u krilu Djevice Majke od Duha Svetoga sazdano,', 'Srce Isusovo, milino sviju svetih,', 'Smiluj nam se.']],
  litanije_duh: [['Duše Sveti, po čijem su nadahnuću govorili proroci,', 'Duše Sveti, koji si poput gorućih jezika sišao nad apostole,', 'Smiluj nam se.'], ['Od svakoga grijeha,', 'Na veliki dan suda Božjega,', 'Oslobodi nas, Gospodine.'], ['Da po Tebi sveto živimo,', 'Da nas obogatiš božanskom istinom i milošću,', 'Tebe molimo, usliši nas.']]
};
/* litanies are printed with the invocations only; for reading aloud the people's response follows each one */
function speakable(id, text) {
  const rs = LITANY[id]; if (!rs) return text;
  let out = '', active = null, count = 0;
  for (const line of text.split('\n')) {
    const t = line.trim();
    if (!active) { active = rs.find(r => r[0] === t) || null; count = 0; }
    out += line + '\n';
    if (active) { out += active[2] + '\n'; count++; if (count % 8 === 0) out += '\n'; if (t === active[1]) active = null; }
  }
  return out.replace(/\s+$/, '');
}
function readable(text) {
  const out = [];
  paragraphs(text).forEach((p, i) => {
    if (!p.trim() || p === '\u2014' || isFoot(p)) return;
    const t = (isQuote(p) ? p.slice(2) : p).split('\n').map(hText).join(' ').replace(/\*{1,4}/g, '').replace(/\s+/g, ' ').trim();
    if (t) out.push({i, t});
  });
  return out;
}
const plainText = text => paragraphs(text).filter(p => p.trim() && p !== '\u2014').map(p => (isQuote(p) ? p.slice(2) : p).split('\n').map(hText).join('\n').replace(/\*{1,4}/g, '')).join('\n\n');

/* ---------- search (accents and case ignored; every character keeps its length) ---------- */
const foldCh = c => { if (c === 'đ' || c === 'Đ') return 'd'; const n = c.normalize('NFD')[0]; return (n || c).toLowerCase(); };
const fold = s => { let o = ''; for (const c of s) o += c.length === 1 ? foldCh(c) : c; return o; };
function hitsIn(text, q) {
  const f = fold(text), fq = fold(q), out = [];
  if (!fq) return out;
  let k = f.indexOf(fq);
  while (k >= 0) { out.push(k); k = f.indexOf(fq, k + fq.length); }
  return out;
}
const PS = {marks: [], i: -1};
function clearMarks() {
  document.querySelectorAll('mark.hit').forEach(m => { const p = m.parentNode; p.replaceChild(document.createTextNode(m.textContent), m); p.normalize(); });
  PS.marks = []; PS.i = -1;
}
function markAll(root, q) {
  clearMarks();
  const fq = fold(q);
  if (!fq) return 0;
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), nodes = [];
  while (w.nextNode()) nodes.push(w.currentNode);
  nodes.forEach(n => {
    const f = fold(n.nodeValue), spots = [];
    let k = f.indexOf(fq);
    while (k >= 0) { spots.push(k); k = f.indexOf(fq, k + fq.length); }
    for (let j = spots.length - 1; j >= 0; j--) {
      const r = document.createRange(); r.setStart(n, spots[j]); r.setEnd(n, spots[j] + fq.length);
      const m = document.createElement('mark'); m.className = 'hit'; r.surroundContents(m);
    }
  });
  PS.marks = [...root.querySelectorAll('mark.hit')];
  return PS.marks.length;
}
function showHit(i) {
  if (!PS.marks.length) { PS.i = -1; updateCount(); return; }
  PS.i = (i + PS.marks.length) % PS.marks.length;
  PS.marks.forEach((m, k) => m.classList.toggle('on', k === PS.i));
  PS.marks[PS.i].scrollIntoView({block: 'center', behavior: 'smooth'});
  updateCount();
}
function updateCount() { const c = document.getElementById('scount'); if (c) c.textContent = PS.marks.length ? (PS.i + 1) + '/' + PS.marks.length : (document.getElementById('sfield').value ? '0' : ''); }


/* ---------- read aloud (Web Speech API) ---------- */
const TTS = {
  segs: [], i: 0, state: 'idle', gen: 0, key: '', pars: [],
  load(key, text) {
    if (this.key === key && this.segs.length) return;
    this.stop();
    this.key = key;
    this.pars = readable(text);
    this.segs = [];
    this.pars.forEach((pp, pi) => {
      const p = pp;
      const sentences = p.t.match(/[^.!?…]+[.!?…]*["”“»)]*\s*|[^.!?…]+$/g) || [p.t];
      let cur = '';
      sentences.forEach(s => {
        if (cur && (cur + s).length > 220) { this.segs.push({par: p.i, pi, t: cur.trim()}); cur = ''; }
        cur += s;
      });
      if (cur.trim()) this.segs.push({par: p.i, pi, t: cur.trim()});
    });
    const savedPar = store.get('ri_' + key, 0);
    const idx = this.segs.findIndex(s => s.par >= savedPar);
    this.i = idx < 0 ? 0 : idx;
  },
  supported() { return 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window; },
  vkey(v) { return (v.voiceURI || '') + '|' + v.name + '|' + v.lang; },
  voices() {
    try {
      const seen = new Set(), out = [];
      speechSynthesis.getVoices().filter(v => /^hr/i.test(v.lang)).forEach(v => { const k = this.vkey(v); if (!seen.has(k)) { seen.add(k); out.push(v); } });
      return out.slice(0, 5);
    } catch (e) { return []; }
  },
  vindex() { const l = this.voices(), n = store.get('voice', null); const i = l.findIndex(v => this.vkey(v) === n || v.name === n); return i < 0 ? 0 : i; },
  voice() { const l = this.voices(); return l[this.vindex()] || null; },
  rate() { return SPEEDS[Math.min(Math.max(store.get('speed', 1), 0), SPEEDS.length - 1)]; },
  par() { return this.segs.length ? this.segs[this.i].par : 0; },
  speak(i) {
    if (!this.segs.length) return;
    this.gen++;
    const g = this.gen;
    this.i = Math.min(Math.max(i, 0), this.segs.length - 1);
    const seg = this.segs[this.i];
    const u = new SpeechSynthesisUtterance(seg.t);
    u.lang = 'hr-HR';
    const v = this.voice();
    if (v) { u.voice = v; u.lang = v.lang; }
    u.rate = this.rate();
    const idx = this.i;
    u.onend = () => {
      if (g !== this.gen || this.state !== 'playing') return;
      if (idx + 1 < this.segs.length) this.speak(idx + 1);
      else { this.state = 'idle'; this.i = 0; store.set('ri_' + this.key, 0); this.notify(); }
    };
    u.onerror = e => {
      if (g !== this.gen) return;
      if (e && (e.error === 'canceled' || e.error === 'interrupted')) return;
      this.state = 'error'; this.notify();
    };
    window.__utterance = u; // keeps a reference (some browsers drop the end event otherwise)
    try { speechSynthesis.cancel(); speechSynthesis.speak(u); } catch (e) { this.state = 'error'; }
    store.set('ri_' + this.key, seg.par);
    this.notify();
  },
  play() { if (!this.segs.length) return; this.state = 'playing'; this.speak(this.i); },
  pause() { this.state = 'paused'; this.gen++; try { speechSynthesis.cancel(); } catch (e) { /* ignore */ } this.notify(); },
  toggle() { this.state === 'playing' ? this.pause() : this.play(); },
  stop() { this.state = 'idle'; this.gen++; try { speechSynthesis.cancel(); } catch (e) { /* ignore */ } },
  restart() { this.i = 0; store.set('ri_' + this.key, 0); this.play(); },
  skip(d) {
    if (!this.segs.length) return;
    const target = Math.min(Math.max(this.segs[this.i].pi + d, 0), this.pars.length - 1);
    let idx = this.segs.findIndex(s => s.pi >= target);
    if (idx < 0) idx = this.segs.length - 1;
    if (this.state === 'playing') this.speak(idx); else { this.i = idx; store.set('ri_' + this.key, this.segs[idx].par); this.notify(); }
  },
  cycleSpeed() { store.set('speed', (store.get('speed', 1) + 1) % SPEEDS.length); if (this.state === 'playing') this.speak(this.i); else this.notify(); },
  cycleVoice() {
    const l = this.voices(); if (l.length < 2) return;
    const cur = l.indexOf(this.voice());
    store.set('voice', l[(cur + 1) % l.length].name);
    if (this.state === 'playing') this.speak(this.i); else this.notify();
  },
  notify() { updateTtsUi(); }
};


/* ---------- recordings (streamed from the recordings site) ---------- */
const AUDIO = {
  base: 'https://jurett.github.io/Posveta-snimke/audio/mp3/',
  days: 33, /* dan 34 nema snimke */
  intro: {priprema: 'uvod_priprema', razmatranje: 'uvod_razmatranje', krunica: 'uvod_napomena_za_krunicu'},
  /* every recording that exists on the server (mp3), so the player knows what to offer without asking the network */
  files: new Set('dio-dan13 dio-dan20 dio-dan27 dan01 dan01-kratko dan01-zaziv-ivan dan01-zdravo-ivan dan02 dan02-kratko dan02-zaziv-vjeran dan02-zdravo-vjeran dan03 dan03-kratko dan03-zaziv-ivan dan03-zdravo-ivan dan04 dan04-kratko dan04-zaziv-vjeran dan04-zdravo-vjeran dan05 dan05-kratko dan05-zaziv-ivan dan05-zdravo-ivan dan06 dan06-kratko dan06-zaziv-vjeran dan06-zdravo-vjeran dan07 dan07-kratko dan07-zaziv-ivan dan07-zdravo-ivan dan08 dan08-kratko dan08-zaziv-vjeran dan08-zdravo-vjeran dan09 dan09-kratko dan09-zaziv-ivan dan09-zdravo-ivan dan10 dan10-kratko dan10-zaziv-vjeran dan10-zdravo-vjeran dan11 dan11-kratko dan11-zaziv-ivan dan11-zdravo-ivan dan12 dan12-kratko dan12-zaziv-vjeran dan12-zdravo-vjeran dan13 dan13-kratko dan13-litanije_duh-ivan dan13-zdravo-ivan dan14 dan14-kratko dan14-litanije_duh-vjeran dan14-zdravo-vjeran dan15 dan15-kratko dan15-litanije_duh-ivan dan15-zdravo-ivan dan16 dan16-kratko dan16-litanije_duh-vjeran dan16-zdravo-vjeran dan17 dan17-kratko dan17-litanije_duh-ivan dan17-zdravo-ivan dan18 dan18-kratko dan18-litanije_duh-vjeran dan18-zdravo-vjeran dan19 dan19-kratko dan19-litanije_duh-ivan dan19-zdravo-ivan dan20 dan20-kratko dan20-molitva_marija-vjeran dan20-zaziv-vjeran dan21 dan21-kratko dan21-litanije_lauretanske-vjeran dan21-zaziv-vjeran dan22 dan22-kratko dan22-molitva_marija-vjeran dan22-zaziv-vjeran dan23 dan23-kratko dan23-litanije_lauretanske-ivan dan23-zaziv-ivan dan24 dan24-kratko dan24-molitva_marija-vjeran dan24-zaziv-vjeran dan25 dan25-kratko dan25-litanije_lauretanske-vjeran dan25-zaziv-vjeran dan26 dan26-kratko dan26-molitva_marija-vjeran dan26-zaziv-vjeran dan27 dan27-kratko dan27-litanije_isus-ivan dan27-molitva_isus-ivan dan28 dan28-kratko dan28-litanije_srce-ivan dan28-molitva_isus-ivan dan29 dan29-kratko dan29-litanije_isus-ivan dan30 dan30-kratko dan30-litanije_srce-vjeran dan30-molitva_isus-vjeran dan31 dan31-kratko dan31-litanije_isus-ivan dan31-molitva_isus-ivan dan32 dan32-kratko dan32-litanije_srce-vjeran dan32-molitva_isus-vjeran dan33 dan33-kratko dan33-litanije_isus-vjeran dan33-molitva_isus-vjeran molitva-litanije_duh-ivan molitva-litanije_duh-vjeran molitva-litanije_isus-ivan molitva-litanije_isus-vjeran molitva-litanije_lauretanske-ivan molitva-litanije_lauretanske-vjeran molitva-litanije_srce-ivan molitva-litanije_srce-vjeran molitva-molitva_isus-ivan molitva-molitva_isus-vjeran molitva-molitva_marija-vjeran molitva-zaziv-ivan molitva-zaziv-vjeran molitva-zdravo-ivan molitva-zdravo-vjeran uvod_napomena_za_krunicu uvod_priprema uvod_razmatranje'.split(' '))
};
const fmtTime = t => { t = Math.max(0, Math.floor(t || 0)); const m = Math.floor(t / 60), s = t % 60; return m + ':' + String(s).padStart(2, '0'); };
let PAGE = {key: '', text: '', rec: null, title: ''};

const REC = {
  a: null, key: '', url: '', state: 'idle', pos: 0, pendingSeek: null, lastSave: 0,
  load(key, url) {
    if (this.key === key && this.url === url) return;
    this.stop();
    this.key = key; this.url = url;
    this.pos = store.get('rp_' + key, 0);
  },
  rate() { return SPEEDS[Math.min(Math.max(store.get('speed', 1), 0), SPEEDS.length - 1)]; },
  ensure() {
    if (this.a) return this.a;
    const a = new Audio();
    a.preload = 'none';
    a.addEventListener('loadedmetadata', () => {
      if (this.pendingSeek !== null) {
        const t = this.pendingSeek; this.pendingSeek = null;
        if (t > 1 && (!isFinite(a.duration) || t < a.duration - 3)) { try { a.currentTime = t; } catch (e) { /* ignore */ } }
      }
      this.notify();
    });
    a.addEventListener('playing', () => { this.state = 'playing'; this.notify(); });
    a.addEventListener('waiting', () => { if (this.state === 'playing') { this.state = 'loading'; this.notify(); } });
    a.addEventListener('pause', () => { if (this.state === 'playing' || this.state === 'loading') { this.state = 'paused'; this.savePos(true); this.notify(); } });
    a.addEventListener('ended', () => { this.state = 'idle'; this.pos = 0; store.set('rp_' + this.key, 0); this.notify(); });
    a.addEventListener('error', () => { if (this.url) { this.state = 'error'; this.notify(); } });
    a.addEventListener('timeupdate', () => { this.savePos(false); updateProgress(); });
    this.a = a;
    try {
      if ('mediaSession' in navigator) {
        const ms = navigator.mediaSession;
        ms.setActionHandler('play', () => this.play());
        ms.setActionHandler('pause', () => this.pause());
        ms.setActionHandler('seekbackward', () => this.skip(-15));
        ms.setActionHandler('seekforward', () => this.skip(15));
      }
    } catch (e) { /* ignore */ }
    return a;
  },
  loaded() { return !!(this.a && this.a.dataset.url === this.url && this.a.readyState > 0); },
  savePos(force) {
    if (!this.a || this.a.dataset.url !== this.url) return;
    const now = Date.now();
    if (!force && now - this.lastSave < 3000) return;
    this.lastSave = now;
    this.pos = this.a.currentTime || 0;
    store.set('rp_' + this.key, Math.floor(this.pos));
  },
  play() {
    if (!this.url) return;
    const a = this.ensure();
    if (a.dataset.url !== this.url) {
      this.pendingSeek = this.pos;
      a.dataset.url = this.url;
      a.src = this.url;
    }
    a.playbackRate = this.rate();
    this.state = 'loading'; this.notify();
    try {
      if ('mediaSession' in navigator) navigator.mediaSession.metadata = new MediaMetadata({title: PAGE.title || 'Snimka', artist: BOOK_TITLE});
    } catch (e) { /* ignore */ }
    const pr = a.play();
    if (pr && pr.catch) pr.catch(err => { if (err && err.name === 'AbortError') return; this.state = 'error'; this.notify(); });
  },
  pause() { this.state = 'paused'; if (this.a) { this.a.pause(); this.savePos(true); } this.notify(); },
  toggle() { (this.state === 'playing' || this.state === 'loading') ? this.pause() : this.play(); },
  stop() {
    this.state = 'idle';
    if (this.a && this.a.dataset.url === this.url) { this.savePos(true); }
    if (this.a) this.a.pause();
  },
  restart() {
    this.pos = 0; store.set('rp_' + this.key, 0);
    if (this.loaded()) { this.a.currentTime = 0; this.pendingSeek = null; } else this.pendingSeek = null;
    this.play();
  },
  skip(d) {
    if (this.loaded()) {
      const dur = isFinite(this.a.duration) ? this.a.duration : Infinity;
      this.a.currentTime = Math.min(Math.max(this.a.currentTime + d, 0), dur);
      this.savePos(true);
    } else {
      this.pos = Math.max(0, this.pos + d);
      store.set('rp_' + this.key, Math.floor(this.pos));
    }
    this.notify();
  },
  applyRate() { if (this.a) this.a.playbackRate = this.rate(); this.notify(); },
  notify() { updateTtsUi(); }
};

const ICON = {
  play: '<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>',
  pause: '<svg viewBox="0 0 24 24"><path d="M6 5h4v14H6zM14 5h4v14h-4z"/></svg>',
  restart: '<svg viewBox="0 0 24 24"><path d="M12 5V2L7 6.5 12 11V8a5 5 0 1 1-5 5H5a7 7 0 1 0 7-8z"/></svg>',
  prev: '<svg viewBox="0 0 24 24"><path d="M6 6h2v12H6zM20 6v12L9.5 12z"/></svg>',
  next: '<svg viewBox="0 0 24 24"><path d="M16 6h2v12h-2zM4 6l10.5 6L4 18z"/></svg>',
  mic: '<svg viewBox="0 0 24 24"><path d="M12 14a3 3 0 0 0 3-3V5a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.92V21h2v-3.08A7 7 0 0 0 19 11z"/></svg>'
};

function ttsHtml() {
  if (!TTS.supported() && !PAGE.rec) return '<div class="hint">Čitanje naglas nije dostupno u ovom pregledniku.</div>';
  return `<div class="tts" id="tts">
    <button class="main primary" data-act="tts-toggle" id="ttsPlay" aria-label="Čitaj naglas">${ICON.play}</button>
    <button data-act="tts-restart" aria-label="Čitaj od početka">${ICON.restart}</button>
    <button data-act="tts-prev" aria-label="Prethodni odlomak">${ICON.prev}</button>
    <button data-act="tts-next" aria-label="Sljedeći odlomak">${ICON.next}</button>
    <button class="small" data-act="tts-speed" id="ttsSpeed"></button>
    <button class="small" data-act="tts-voice" id="ttsVoice" style="display:none"></button>
  </div><div class="pbar" aria-hidden="true"><div id="pbarFill"></div></div><div class="ttsStatus" id="ttsStatus"></div>`;
}

/* ---- recordings: short / long day, readers Ivan / Vjeran for prayers, as in the app ---- */
const pad2 = n => String(n).padStart(2, '0');
const recHas = n => AUDIO.files.has(n);
const recDay = i => (i >= 0 && i < AUDIO.days) ? {long: 'dan' + pad2(i + 1), short: 'dan' + pad2(i + 1) + '-kratko'} : null;
const recPart = i => recHas('dio-dan' + pad2(i + 1)) ? {short: 'dio-dan' + pad2(i + 1)} : null;
const recIntro = id => AUDIO.intro[id] ? {long: AUDIO.intro[id]} : null;
function recPrayer(id, day) {
  const cand = r => { const o = []; if (day !== null && day >= 0 && day < AUDIO.days) o.push('dan' + pad2(day + 1) + '-' + id + '-' + r); o.push('molitva-' + id + '-' + r); return o; };
  const readers = [cand('ivan'), cand('vjeran')];
  return readers.some(c => c.some(recHas)) ? {readers} : null;
}
function recVariants() {
  const r = PAGE.rec; if (!r) return [];
  if (r.readers) {
    const out = [];
    r.readers.forEach((c, i) => { const f = c.find(recHas); if (f) out.push({file: f, label: i === 0 ? 'I' : 'V'}); });
    return out;
  }
  const out = [];
  if (r.short && recHas(r.short)) out.push({file: r.short, label: '1'});
  if (r.long && recHas(r.long)) out.push({file: r.long, label: '2'});
  return out;
}
function recActive() {
  const vs = recVariants(); if (!vs.length) return null;
  if (PAGE.rec.readers) { const want = store.get('prayerReader', 0) === 0 ? 'I' : 'V'; return vs.find(v => v.label === want) || vs[0]; }
  const s = vs.find(v => v.label === '1'), l = vs.find(v => v.label === '2');
  return s && (store.get('recShort', true) || !l) ? s : l;
}
/* points the player at the chosen recording; never while something is playing */
function syncRec() {
  const v = recActive();
  if (!v) { if (REC.state !== 'playing' && REC.state !== 'loading') { REC.stop(); REC.url = ''; REC.key = ''; } return; }
  if (REC.state === 'playing' || REC.state === 'loading') return;
  const suffix = v.label === '1' ? ':kratko' : (v.label === 'I' || v.label === 'V') ? ':' + v.label : '';
  REC.load(PAGE.key + suffix, AUDIO.base + v.file + '.mp3');
}
const hasRec = () => recVariants().length > 0;
function curMode() {
  if (!hasRec()) return 'tts';
  if (!TTS.supported() || !TTS.voices().length) return 'rec';
  return store.get('mode', 'rec') === 'tts' ? 'tts' : 'rec';
}
const eng = () => curMode() === 'rec' ? REC : TTS;
const optionCount = () => (TTS.supported() ? TTS.voices().length : 0) + recVariants().length;

function cycleSource() {
  const vs = TTS.supported() ? TTS.voices() : [], variants = recVariants();
  const n = vs.length + variants.length;
  if (n < 2) return;
  const act = recActive();
  const cur = curMode() === 'rec' ? vs.length + Math.max(variants.findIndex(v => act && v.file === act.file), 0) : TTS.vindex();   /* glasovi 0..k-1, zatim snimke */
  const next = (cur + 1) % n;
  const e = eng();
  const wasPlaying = e.state === 'playing' || e.state === 'loading';
  e.stop();
  if (next >= vs.length && variants.length) {
    store.set('mode', 'rec');
    const v = variants[next - vs.length];
    if (PAGE.rec.readers) store.set('prayerReader', v.label === 'I' ? 0 : 1); else store.set('recShort', v.label === '1');
    syncRec();
  } else { store.set('mode', 'tts'); store.set('voice', TTS.vkey(vs[next])); }
  if (wasPlaying) eng().play(); else updateTtsUi();
}

function updateProgress() {
  const fill = document.getElementById('pbarFill');
  if (!fill) return;
  let f = 0;
  if (curMode() === 'rec') {
    const a = REC.a;
    if (REC.loaded() && isFinite(a.duration) && a.duration > 0) f = a.currentTime / a.duration;
  } else if (TTS.pars.length && TTS.segs.length) f = (TTS.segs[TTS.i].pi + (TTS.state === 'idle' ? 0 : 1)) / TTS.pars.length;
  fill.style.width = Math.min(Math.max(f, 0), 1) * 100 + '%';
  if (curMode() === 'rec' && (REC.state === 'playing' || REC.state === 'paused')) {
    const st = document.getElementById('ttsStatus');
    if (st && REC.loaded()) st.textContent = 'Snimka · ' + fmtTime(REC.a.currentTime) + (isFinite(REC.a.duration) ? ' / ' + fmtTime(REC.a.duration) : '');
  }
}

function updateTtsUi() {
  const play = document.getElementById('ttsPlay');
  if (!play) return;
  const m = curMode(), e = eng();
  const playing = e.state === 'playing' || (m === 'rec' && e.state === 'loading');
  play.innerHTML = playing ? ICON.pause : ICON.play;
  play.setAttribute('aria-label', playing ? 'Pauza' : (m === 'rec' ? 'Slušaj snimku' : 'Čitaj naglas'));
  const prev = document.querySelector('[data-act=tts-prev]'), next = document.querySelector('[data-act=tts-next]');
  if (prev) prev.setAttribute('aria-label', m === 'rec' ? 'Natrag 15 sekundi' : 'Prethodni odlomak');
  if (next) next.setAttribute('aria-label', m === 'rec' ? 'Naprijed 15 sekundi' : 'Sljedeći odlomak');
  document.getElementById('ttsSpeed').textContent = TTS.rate() + '×';
  const vs = TTS.supported() ? TTS.voices() : [], vb = document.getElementById('ttsVoice');
  vb.style.display = optionCount() > 1 ? '' : 'none';
  if (m === 'rec') { const act = recActive(); vb.innerHTML = ICON.mic + (recVariants().length > 1 && act ? `<span class="vl">${act.label}</span>` : ''); vb.setAttribute('aria-label', 'Izvor: snimka'); }
  else { vb.textContent = '♪ ' + (TTS.vindex() + 1); vb.setAttribute('aria-label', 'Izvor: računalni glas'); }
  let msg = '';
  if (m === 'rec') {
    if (REC.state === 'error') msg = 'Snimka se ne može učitati. Provjerite internetsku vezu ili odaberite računalni glas.';
    else if (REC.state === 'loading') msg = 'Učitavam snimku…';
    else if (REC.state === 'playing' || REC.state === 'paused') msg = REC.loaded() ? 'Snimka · ' + fmtTime(REC.a.currentTime) + (isFinite(REC.a.duration) ? ' / ' + fmtTime(REC.a.duration) : '') : 'Snimka';
    else msg = 'Snimka' + (REC.pos > 1 ? ' · nastavak od ' + fmtTime(REC.pos) : '');
  } else {
    if (TTS.state === 'playing' || TTS.state === 'paused') msg = 'Odlomak ' + (TTS.segs[TTS.i].pi + 1) + ' od ' + TTS.pars.length;
    else if (TTS.state === 'error') msg = 'Čitanje naglas nije uspjelo.';
    else if (!vs.length && TTS.supported() && speechSynthesis.getVoices().length) msg = 'Hrvatski glas nije pronađen. Na iPhoneu: Postavke → Pristupačnost → Izgovoreni sadržaj → Glasovi → Hrvatski.';
  }
  document.getElementById('ttsStatus').textContent = msg;
  updateProgress();
  document.querySelectorAll('.body .cur').forEach(x => x.classList.remove('cur'));
  if (m === 'tts' && (TTS.state === 'playing' || TTS.state === 'paused')) {
    const el = document.querySelector(`.body [data-p="${TTS.par()}"]`);
    if (el) { el.classList.add('cur'); if (TTS.state === 'playing') el.scrollIntoView({block: 'center', behavior: 'smooth'}); }
  }
}
if (TTS.supported()) { try { speechSynthesis.onvoiceschanged = () => updateTtsUi(); } catch (e) { /* ignore */ } }
document.addEventListener('visibilitychange', () => { if (document.hidden && TTS.state === 'playing') TTS.pause(); });

/* ---------- fonts (only fonts that exist on the device; Cormorant is part of the page) ---------- */
const FONTS = [
  ['cormorant', 'Cormorant (knjiški, ukrasni)', "'Cormorant Garamond',Georgia,'Times New Roman',serif", 1, 600],
  ['georgia', 'Serif (Georgia)', "Georgia,'Times New Roman',serif", .8, 400],
  ['palatino', 'Palatino (klasični)', "Palatino,'Palatino Linotype','Book Antiqua',Georgia,serif", .82, 400],
  ['baskerville', 'Baskerville', "Baskerville,'Baskerville Old Face',Georgia,serif", .8, 400],
  ['sans', 'Sans (sustavni)', "-apple-system,BlinkMacSystemFont,'Helvetica Neue',Arial,sans-serif", .76, 400],
  ['narrow', 'Sans uski', "'Avenir Next Condensed','Arial Narrow','Helvetica Neue',sans-serif", .84, 400],
  ['mono', 'Pisaći stroj (monospace)', "'American Typewriter','Courier New',Menlo,monospace", .7, 400],
  ['hand', 'Rukopis', "'Bradley Hand','Noteworthy','Snell Roundhand',cursive", .85, 400]
];
const fontOf = () => FONTS.find(f => f[0] === store.get('font', 'cormorant')) || FONTS[0];

/* ---------- pages ---------- */
const app = () => document.getElementById('app');
const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
const standalone = () => window.navigator.standalone === true || window.matchMedia('(display-mode: standalone)').matches;

const fmtShort = e => { const d = new Date(e * 86400000); return d.getUTCDate() + '.' + (d.getUTCMonth() + 1) + '.'; };
const remTime = () => pad2(store.get('remH', 8)) + ':' + pad2(store.get('remM', 0));

/* ---------- dialogs ---------- */
function dlg(html, handlers) {
  return new Promise(res => {
    let d = document.getElementById('dlg');
    if (!d) { d = document.createElement('dialog'); d.id = 'dlg'; document.body.appendChild(d); }
    d.innerHTML = html;
    d.onclose = () => res(d.returnValue || null);
    d.onclick = e => { const b = e.target.closest('[data-v]'); if (b) d.close(b.dataset.v); };
    if (handlers) handlers(d);
    d.returnValue = '';
    d.showModal();
  });
}
const DF = '<div class="flame dflame"></div>';
function showCongrats() {
  return dlg(`<div class="flame dflame" style="width:34px;height:46px;margin-bottom:12px"></div><p class="dmsg" style="font-family:var(--serif);font-weight:700;font-size:30px;line-height:1.1;color:var(--primary);margin:0 0 8px">Čestitamo na posveti!</p><p class="dmsg" style="font-size:16px;margin:0 0 18px">Završili ste svih ${total()} dana.</p><button data-v="ok" class="primary">Aleluja</button>`);
}
const askYesNo = msg => dlg(`${DF}<p class="dmsg">${esc(msg)}</p><div class="drow"><button data-v="yes" class="primary">Da</button><button data-v="no">Ne</button></div>`).then(v => v === 'yes');
const info = msg => dlg(`${DF}<p class="dmsg">${esc(msg)}</p><button data-v="ok">U redu</button>`);
function toast(msg) {
  let t = document.getElementById('toast');
  if (!t) { t = document.createElement('div'); t.id = 'toast'; document.body.appendChild(t); }
  t.textContent = msg; t.classList.add('on');
  clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('on'), 2200);
}
function pickTime() {
  let val = remTime();
  return dlg(`<p class="dmsg">Odaberite vrijeme podsjetnika</p><input type="time" id="dlgTime" value="${val}" style="width:100%"><div class="drow"><button data-v="ok" class="primary">U redu</button><button data-v="cancel">Odustani</button></div>`,
    d => { d.querySelector('#dlgTime').oninput = e => { val = e.target.value; }; })
    .then(v => v === 'ok' && /^\d\d:\d\d$/.test(val) ? val : null);
}

/* ---------- font picker ---------- */
async function pickFont() {
  const row = f => `<button class="frow${f[0] === fontOf()[0] ? ' sel' : ''}" data-f="${f[0]}" style="font-family:${f[2]}">${esc(f[1])}</button>`;
  const f0 = fontOf();
  await dlg(`<p class="dmsg" style="margin-bottom:6px;color:var(--primary);font-size:22px"><b>Vrsta slova</b></p>
    <div class="fprev" id="fprev" style="font-family:${f0[2]}"><div class="fh">Razmatranje</div><div class="fs">Podnaslov unutar poglavlja</div><div class="fb">Isuse, Mudrosti utjelovljena, tebe želim ljubiti i slijediti. Š č ć ž đ – Š Č Ć Ž Đ.</div><div class="fi">Qui tenet, teneat. – kurziv</div></div>
    <div class="flist" id="flist">${FONTS.map(row).join('')}</div><button data-v="ok" class="primary">Zatvori</button>`,
    d => {
      d.querySelector('#flist').onclick = e => {
        const b = e.target.closest('[data-f]'); if (!b) return;
        store.set('font', b.dataset.f); applyTheme();
        const f = fontOf();
        d.querySelector('#fprev').style.fontFamily = f[2];
        d.querySelectorAll('.frow').forEach(x => x.classList.toggle('sel', x.dataset.f === f[0]));
      };
    });
  if ((location.hash || '#/') === '#/' || location.hash === '') renderHome();
}

/* ---------- calendar (.ics) ---------- */
const icsDate = e => new Date(e * 86400000).toISOString().slice(0, 10).replace(/-/g, '');
function makeIcs(kind) {
  const h = store.get('remH', 8), m = store.get('remM', 0), s = startDay();
  const t = pad2(h) + pad2(m) + '00', t2 = pad2(m >= 45 ? (h + 1) % 24 : h) + pad2((m + 15) % 60) + '00';
  const url = location.origin + location.pathname;
  const daily = kind === 'daily';
  const day = daily ? s : s + total() - 1;
  const stamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
  const title = daily ? 'Posveta Isusu po Mariji: današnja molitva' : 'Obnova posvete Isusu po Mariji';
  const desc = (daily ? 'Vrijeme je za današnju molitvu. ' : 'Danas je godišnjica vaše posvete Isusu po Mariji. ') + url;
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Posveta//HR', 'CALSCALE:GREGORIAN', 'BEGIN:VEVENT',
    'UID:posveta-' + kind + '-' + icsDate(day) + '@posveta', 'DTSTAMP:' + stamp,
    'DTSTART:' + icsDate(day) + 'T' + t, 'DTEND:' + icsDate(day) + 'T' + t2,
    daily ? 'RRULE:FREQ=DAILY;COUNT=' + total() : 'RRULE:FREQ=YEARLY',
    'SUMMARY:' + title, 'DESCRIPTION:' + desc.replace(/,/g, '\\,'), 'URL:' + url,
    'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + title, 'TRIGGER:PT0S', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n') + '\r\n';
}
function downloadIcs(kind) {
  const blob = new Blob([makeIcs(kind)], {type: 'text/calendar;charset=utf-8'});
  const u = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = u; a.download = kind === 'daily' ? 'posveta-podsjetnik.ics' : 'posveta-obnova.ics';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 60000);
}
async function offerCalendar(kind) {
  if (await askYesNo(kind === 'daily' ? 'Dodati podsjetnik u kalendar? (jedan događaj koji se ponavlja svaki dan posvete)' : 'Dodati godišnji podsjetnik na obnovu posvete u kalendar?')) downloadIcs(kind);
}
const OFFNOTE = 'Podsjetnik je isključen. Događaj koji ste dodali u kalendar obrišite ručno u aplikaciji Kalendar.';
async function toggleDaily(on, box) {
  if (!on) { store.set('remOn', false); await info(OFFNOTE); return; }
  if (startDay() === null) { box.checked = false; await info('Najprije odaberite datum početka.'); return; }
  const v = await pickTime();
  if (!v) { box.checked = false; return; }
  store.set('remH', +v.slice(0, 2)); store.set('remM', +v.slice(3)); store.set('remOn', true);
  renderHome(); await offerCalendar('daily');
}
async function toggleRenewal(on, box) {
  if (!on) { store.set('renOn', false); await info(OFFNOTE); return; }
  store.set('renOn', true); renderHome(); await offerCalendar('renewal');
}

/* ---------- home ---------- */
function flamesHtml() {
  const n = total(), ds = doneSet(), t = inSeries() ? todayIndex() : -1;
  let s = '';
  for (let i = 0; i < n; i++) s += `<span class="fl${ds.has(i) ? ' on' : ''}">${i === t ? '<i class="cr"></i>' : ''}</span>`;
  return `<div class="flrow" aria-hidden="true">${s}</div>`;
}
function renderHome() {
  const n = total(), s = startDay();
  let status, startLabel;
  if (s === null) { status = 'Prije početka pročitajte uvod. Kad ste spremni, pritisnite „Započni posvetu“ (prvi dan je danas) ili niže odaberite datum početka.'; startLabel = 'Započni posvetu'; }
  else if (begun()) { const i = todayIndex(); status = `Danas: dan ${i + 1} od ${n} - ${DAYS[i].title}`; startLabel = `Nastavi: dan ${i + 1}`; }
  else { status = `Posveta počinje ${fmtDate(s)}`; startLabel = 'Otvori: dan 1'; }
  const missed = missedDays(), done = doneCount();
  const prog = s === null ? '' : flamesHtml() + `<div class="muted" style="margin-top:4px;font-size:calc(13px*var(--scale))">Završeno ${done} od ${n} dana</div>` +
    (missed.length ? `<div style="margin-top:6px;font-size:calc(15px*var(--scale))">Propušteno dana: ${missed.length}. Možete nastaviti od dana ${missed[0] + 1}.</div>` : '');
  const cur = store.get('theme', 'light');
  const sw = PALETTES.map(p => `<button class="sw ${p.id === cur ? 'sel' : ''}" data-act="theme" data-id="${p.id}" aria-label="${esc(p.name)}" style="background:${p.bg};--d:${p.accent}"></button>`).join('');
  const links = (arr, kind) => arr.map(p => `<button class="link" data-go="#/page/${kind}/${esc(p.id)}">› ${esc(p.title)}</button>`).join('');
  const install = isIOS && !standalone() ? '<div class="hint">Za instalaciju na iPhone: otvorite ovu stranicu u Safariju, dodirnite Dijeli, pa „Dodaj na početni zaslon“.</div>' : '';
  app().innerHTML = `
    <div class="band"><div class="band-bg"></div><div class="hflame flame"></div>
      <div class="band-text"><div class="kicker">Totus Tuus</div><h1 class="btitle">${esc(BOOK_TITLE)}</h1></div></div>
    <div class="quote">„Budite apostoli slave Marijine nasljedujući sv. Ljudevita Grigniona Montfortskog i bit ćete pobjednici u ovom boju koji nadilazi ljudske snage.“</div>
    <div class="muted" style="font-size:calc(14px*var(--scale));margin-top:6px">Blaženi kardinal Alojzije Stepinac</div>
    ${install}
    <p style="margin:24px 0 0">${esc(status)}</p>${prog}
    <button class="primary block" data-act="start">${esc(startLabel)}</button>
    <button class="block" data-go="#/days">Svi dani</button>
    <div class="row" style="align-items:center;margin-top:14px"><span style="flex:1">Datum početka</span>
      <div class="ov"><button class="block" style="margin:0">${s === null ? 'Odaberi datum' : fmtDate(s)}</button><input type="date" id="startDate" value="${s === null ? '' : isoOf(s)}"></div></div>
    <button class="block" data-act="feasts">Početak prema Marijinom blagdanu</button>
    <div class="swatches">${sw}</div>
    <div class="row" style="align-items:center;margin-top:14px"><span style="flex:1">Veličina slova</span>
      <button style="flex:0 0 96px" data-act="font-" aria-label="Manja slova">A−</button><button style="flex:0 0 96px" data-act="font+" aria-label="Veća slova">A+</button></div>
    <div class="row" style="align-items:center;margin-top:10px"><span style="flex:1">Vrsta slova</span>
      <button data-act="font-face" style="max-width:220px;margin-left:12px">${esc(fontOf()[1])}</button></div>
    <label class="row sw-row" style="align-items:center;margin-top:14px"><span style="flex:1">Obostrano poravnanje teksta</span>
      <span class="switch"><input type="checkbox" id="swJustify" ${store.get('justify', false) ? 'checked' : ''}><i></i></span></label>
    <label class="row sw-row" style="align-items:center;margin-top:10px"><span style="flex:1">Tipke za listanje</span>
      <span class="switch"><input type="checkbox" id="swNav" ${navOn() ? 'checked' : ''}><i></i></span></label>
    <div class="box"><div class="sec">UVOD</div>${links(INTRO, 'intro')}</div>
    <div class="box"><div class="sec">MOLITVE</div>${links(PRAYERS, 'prayer')}</div>
    <div class="sec" style="margin-top:28px">PODSJETNIK</div><div>
      <div class="row sw-row" style="align-items:center"><label style="flex:1" for="swRem">Dnevni podsjetnik (vrijeme)</label>
        <span class="switch"><input type="checkbox" id="swRem" ${store.get('remOn', false) ? 'checked' : ''}><i></i></span>
        <div class="ov" style="flex:0 0 84px"><button class="block" style="margin:0;min-height:40px">${remTime()}</button><input type="time" id="remTime" value="${remTime()}"></div></div>
      ${true ? '' : `<div class="row sw-row" style="align-items:center"><label style="flex:1" for="swRen">Godišnji podsjetnik na obnovu posvete (${fmtShort(s + n - 1)})</label>
        <span class="switch"><input type="checkbox" id="swRen" ${store.get('renOn', false) ? 'checked' : ''}><i></i></span></div>`}
    </div>
    <div class="row" style="margin-top:14px"><button data-act="share-notes">Podijeli bilješke</button><button data-act="reset">Započni iznova</button></div>`;
}


/* ---------- floating scroll buttons ("Tipke za listanje"), as in the app ---------- */
const navOn = () => store.get('navOn', true);
let NAV = null;
const NAVSVG = {
  updown: 'M6,10 L12,4 L18,10 M6,14 L12,20 L18,14',
  close: 'M6,6 L18,18 M18,6 L6,18',
  search: 'M10.5,3.8 A6.7,6.7 0 1 0 10.5,17.2 A6.7,6.7 0 1 0 10.5,3.8 Z M15.4,15.4 L20.4,20.4',
  top: 'M4,3.5 L20,3.5 M5,16 L12,9 L19,16',
  up: 'M4,16 L12,8 L20,16',
  down: 'M4,8 L12,16 L20,8',
  bottom: 'M4,20.5 L20,20.5 M5,8 L12,15 L19,8'
};
const navIcon = (k, w) => `<svg viewBox="0 0 24 24" width="${w || 24}" height="${w || 24}" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${NAVSVG[k]}"/></svg>`;
function unmountNav() {
  if (NAV) { NAV.off(); NAV = null; }
  const e = document.getElementById('fnav'); if (e) e.remove();
}
function mountNav(onSearch) {
  unmountNav();
  if (!navOn()) return;
  const el = document.createElement('div'); el.id = 'fnav'; el.className = 'fnav';
  el.innerHTML = `<button class="fn-tab" data-n="open" aria-label="Tipke za listanje">${navIcon('updown', 16)}</button>
    <div class="fn-bar" hidden>
      <button class="fn-b circ" data-n="close" aria-label="Zatvori">${navIcon('close')}</button>
      ${onSearch ? `<button class="fn-b" data-n="search" aria-label="Traži">${navIcon('search')}</button>` : ''}
      <button class="fn-b" data-n="top" aria-label="Na vrh">${navIcon('top')}</button>
      <button class="fn-b" data-n="up" aria-label="Stranica gore">${navIcon('up')}</button>
      <button class="fn-b" data-n="down" aria-label="Stranica dolje">${navIcon('down')}</button>
      <button class="fn-b" data-n="bottom" aria-label="Na dno">${navIcon('bottom')}</button>
    </div>`;
  document.body.appendChild(el);
  const tab = el.querySelector('.fn-tab'), bar = el.querySelector('.fn-bar'), q = k => el.querySelector(`[data-n="${k}"]`);
  let open = false, want = false, byBtn = false, t1 = 0, t2 = 0;
  const maxY = () => Math.max(document.documentElement.scrollHeight - window.innerHeight, 0);
  const step = () => Math.max(window.innerHeight - 72, 120);
  const upd = () => {
    el.style.display = maxY() <= 0 ? 'none' : '';
    if (!open) return;
    const y = window.scrollY, atTop = y <= 4, atBottom = y >= maxY() - 4;
    q('top').style.visibility = q('up').style.visibility = atTop ? 'hidden' : '';
    q('down').style.visibility = q('bottom').style.visibility = atBottom ? 'hidden' : '';
  };
  const show = on => { open = on; tab.hidden = on; bar.hidden = !on; upd(); };
  const restore = () => { byBtn = false; if (want) show(true); };
  const press = () => { byBtn = true; clearTimeout(t1); t1 = setTimeout(restore, 700); };
  const onScroll = () => {
    if (want && !byBtn) { show(false); clearTimeout(t2); t2 = setTimeout(restore, 900); }
    upd();
  };
  el.addEventListener('click', e => {
    const b = e.target.closest('[data-n]'); if (!b) return;
    switch (b.dataset.n) {
      case 'open': want = true; show(true); break;
      case 'close': want = false; show(false); break;
      case 'search': if (onSearch) onSearch(); break;
      case 'top': press(); window.scrollTo({top: 0, behavior: 'smooth'}); break;
      case 'bottom': press(); window.scrollTo({top: maxY(), behavior: 'smooth'}); break;
      case 'up': press(); window.scrollBy({top: -step(), behavior: 'smooth'}); break;
      case 'down': press(); window.scrollBy({top: step(), behavior: 'smooth'}); break;
    }
  });
  window.addEventListener('scroll', onScroll, {passive: true});
  window.addEventListener('resize', upd);
  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(upd) : null; if (ro) ro.observe(document.body);
  NAV = {
    openBar() { want = true; show(true); },
    search(on) { const s = q('search'); if (s) s.classList.toggle('circ', !!on); },
    off() { window.removeEventListener('scroll', onScroll); window.removeEventListener('resize', upd); if (ro) ro.disconnect(); clearTimeout(t1); clearTimeout(t2); }
  };
  upd();
}
function toggleDaysPanel(force) {
  const p = document.getElementById('dpanel'); if (!p) return;
  const on = force === undefined ? p.hidden : force;
  p.hidden = !on;
  if (NAV) NAV.search(on);
  if (on) { const f = document.getElementById('dq'); fillDays(f.value); f.focus(); }
}

/* ---------- all days ---------- */
function renderDays() {
  const nv = navOn();
  app().innerHTML = `${bandHtml('34 dana', 'Svi dani', false)}<div class="top"><button data-act="back">‹ Natrag</button></div>
    <div id="dpanel" class="dpanel${nv ? ' float' : ''}" ${nv ? 'hidden' : ''}>
      <input type="search" id="dq" class="dq" placeholder="Traži u svim danima" autocomplete="off" autocapitalize="off" enterkeyhint="search">
      <div id="dres"></div></div>
    <div id="dlist">${dayListHtml()}</div>`;
  const q = store.get('dq', '');
  document.getElementById('dq').value = q;
  if (!nv) fillDays(q);
  mountNav(() => toggleDaysPanel());
}
function dayListHtml() {
  const t = todayIndex(), inS = inSeries(), ds = doneSet();
  const dot = i => ds.has(i) ? '<span class="fl on mini"></span>' : '<span class="mini"></span>';
  const xr = i => inS && i === t ? '<span class="xr" aria-label="danas"></span>' : '';
  let rows = '';
  DAYS.forEach((d, i) => {
    if (d.part != null) rows += `<button class="link partrow" data-go="#/part/${i}"><span>${esc(d.partTitle)}</span></button>`;
    rows += `<button class="link${inS && i === t ? ' today' : ''}" data-go="#/day/${i}">${xr(i)}<span>${i + 1}. ${esc(d.title)}</span>${dot(i)}</button>`;
  });
  return `<div class="legend muted"><span class="xr in"></span> danas &nbsp; <span class="fl on mini"></span> završeno</div><div class="box daylist">${rows}</div>`;
}
function searchAll(q) {
  const res = [];
  const add = (title, text, href) => {
    const pt = plainText(text), hits = hitsIn(pt, q);
    if (hits.length) res.push({title, pt, hits, href});
  };
  DAYS.forEach((d, i) => {
    if (d.part != null) add(d.partTitle, d.part, '#/part/' + i);
    add((i + 1) + '. ' + d.title, d.text, '#/day/' + i);
  });
  return res;
}
function fillDays(q) {
  const box = document.getElementById('dres');
  if (!box) return;
  const lst = document.getElementById('dlist');
  if (lst) lst.hidden = !navOn() && q.trim().length >= 2;
  if (q.trim().length < 2) { box.innerHTML = ''; return; }
  const res = searchAll(q), len = q.length;
  if (!res.length) { box.innerHTML = '<p class="muted">Nema rezultata.</p>'; return; }
  box.innerHTML = res.map(r => {
    const lines = r.hits.slice(0, 3).map((k, j) => {
      const a = Math.max(0, k - 45), b = Math.min(r.pt.length, k + len + 45);
      const pre = r.pt.slice(a, k).replace(/\s+/g, ' '), mid = r.pt.slice(k, k + len), post = r.pt.slice(k + len, b).replace(/\s+/g, ' ');
      return `<button class="link hitrow" data-go="${r.href}?q=${encodeURIComponent(q)}&hit=${j}">${a > 0 ? '… ' : ''}${esc(pre)}<mark class="hit on">${esc(mid)}</mark>${esc(post)}${b < r.pt.length ? ' …' : ''}</button>`;
    }).join('');
    const more = r.hits.length > 3 ? `<button class="link hitrow muted" data-go="${r.href}?q=${encodeURIComponent(q)}&hit=3">… još ${r.hits.length - 3}</button>` : '';
    return `<div class="box"><div class="rtitle">${esc(r.title)} (${r.hits.length})</div>${lines}${more}</div>`;
  }).join('');
}

/* ---------- day and part pages ---------- */
const bandHtml = (kicker, title, big) => `<div class="band2${big ? ' big' : ''}"><div class="band-bg"></div><div class="b2-flame flame"></div><div class="b2-text"><div class="b2-kick">${esc(kicker)}</div><h1 class="b2-title">${esc(title)}</h1></div></div>`;
const entryIdx = (day, part) => ENT.findIndex(e => e.day === day && e.part === part);
const entryHash = e => '#/' + (e.part ? 'part' : 'day') + '/' + e.day;
function renderEntry(i, part, toReading, q, hit) {
  if (!(i >= 0 && i < total()) || (part && DAYS[i].part == null)) { location.hash = '#/'; return; }
  const d = DAYS[i], k = entryIdx(i, part);
  const isToday = !part && i === todayIndex() && inSeries();
  const sd = startDay(), dateTxt = sd === null || part ? '' : ' · ' + fmtDateWd(sd + i);
  const src = part ? d.part : d.text, title = part ? d.partTitle : d.title;
  PAGE = {key: (part ? 'part:' : 'day:') + i, text: src, rec: part ? recPart(i) : recDay(i), title};
  const prayers = part ? [] : (d.prayers || []).map(id => PRAYERS.find(p => p.id === id)).filter(Boolean);
  const pbox = prayers.length ? `<div class="box"><div class="muted">Molitve za danas:</div>${prayers.map(p => `<button class="link" data-go="#/page/prayer/${esc(p.id)}?day=${i}">› ${esc(p.title)}</button>`).join('')}</div>` : '';
  const prev = ENT[k - 1], next = ENT[k + 1];
  app().innerHTML = `
    ${bandHtml(part ? 'Dio posvete' : `Dan ${i + 1} od ${total()}${dateTxt}${isToday ? ' · danas' : ''}`, !part && i === total() - 1 ? 'Dan posvete' : title, !part && i === total() - 1)}
    <div class="top"><button data-act="back">‹ Natrag</button>${navOn() ? '' : '<button data-act="psearch" aria-label="Traži u tekstu">Traži</button>'}</div>
    <div class="sbar${navOn() ? ' nonx' : ''}" id="sbar" hidden><input type="search" id="sfield" placeholder="Traži u tekstu" autocomplete="off" autocapitalize="off"><span id="scount" class="muted"></span>
      <button data-act="sprev" aria-label="Prethodni">▲</button><button data-act="snext" aria-label="Sljedeći">▼</button><button data-act="sclose" aria-label="Zatvori">✕</button></div>
    ${pbox}
    <div class="box">${ttsHtml()}</div>
    ${part ? '' : tocHtml(paragraphs(src))}
    <div class="body jok pg">${bodyHtml(src, part ? 'page' : 'day')}</div>
    <div class="sec" style="margin-top:44px;margin-bottom:6px">Moje bilješke</div>
    <textarea id="note" placeholder="Zapišite svoje misli uz današnju duhovnu vježbu">${esc(store.get('note_' + (part ? 'p' : '') + i, ''))}</textarea>
    <button class="block done${(part ? isDoneP(i) : isDone(i)) ? ' primary' : ''}" data-act="done" data-i="${i}"${part ? ' data-p="1"' : ''}>${(part ? isDoneP(i) : isDone(i)) ? 'Završeno' : 'Označi kao završeno'}</button>
    <div class="row"><button data-rep="${prev ? entryHash(prev) : '#/days'}">‹ Prethodni</button><button data-rep="${next ? entryHash(next) : '#/days'}">Sljedeći ›</button></div>
    <div class="row"><button data-go="#/">Naslovnica</button><button data-go="#/days">Svi dani</button></div>`;
  TTS.load(PAGE.key, src);
  syncRec();
  updateTtsUi();
  mountNav(() => { const b = document.getElementById('sbar'); if (b && b.hidden) openSearch('', 0); else closeSearch(); });
  if (q) { openSearch(q, hit); return; }
  const y = store.get('scroll_' + (part ? 'p' : '') + i, 0);
  if (toReading) { const t = document.getElementById('tts'); if (t) window.scrollTo(0, Math.max(t.getBoundingClientRect().top + window.scrollY - 16, 0)); }
  else if (y > 0) window.scrollTo(0, y);
}
function closeSearch() { clearMarks(); const b = document.getElementById('sbar'); if (b) b.hidden = true; if (NAV) NAV.search(false); }
function openSearch(q, hit) {
  const bar = document.getElementById('sbar'), f = document.getElementById('sfield');
  if (!bar) return;
  bar.hidden = false; f.value = q || ''; if (NAV) NAV.search(true);
  const root = document.querySelector('.body');
  markAll(root, f.value);
  if (q) showHit(hit || 0); else { updateCount(); f.focus(); }
}
function nextTarget(kind, id, dayCtx) {
  if (kind !== 'prayer' || dayCtx === null || !(dayCtx >= 0 && dayCtx < total())) return null;
  const ids = (DAYS[dayCtx].prayers || []).filter(x => PRAYERS.some(p => p.id === x));
  const k = ids.indexOf(id);
  if (k < 0) return null;
  return k + 1 < ids.length ? '#/page/prayer/' + ids[k + 1] + '?day=' + dayCtx : '#/day/' + dayCtx + '?r=1';
}
function navHtml(kind, id, dayCtx) {
  const nx = nextTarget(kind, id, dayCtx);
  if (!nx) return '<button class="block" data-act="back">‹ Natrag</button>';
  return `<div class="row"><button data-act="back">‹ Natrag</button><button data-rep="${esc(nx)}">Naprijed ›</button></div>`;
}
function renderPage(kind, id, dayCtx) {
  const page = (kind === 'intro' ? INTRO : PRAYERS).find(p => p.id === id);
  if (!page) { location.hash = '#/'; return; }
  PAGE = {key: 'page:' + kind + ':' + id, text: page.text, rec: kind === 'intro' ? recIntro(id) : (kind === 'prayer' ? recPrayer(id, dayCtx === undefined ? null : dayCtx) : null), title: page.title};
  app().innerHTML = `
    ${bandHtml(kind === 'intro' ? 'Uvod' : 'Molitva', page.title, false)}
    <div class="top"><button data-act="back">‹ Natrag</button></div>
    <div class="box">${ttsHtml()}</div>
    <div class="body pg${kind === 'intro' ? ' jok' : ''}">${bodyHtml(page.text, 'page')}</div>
    ${navHtml(kind, id, dayCtx)}`;
  mountNav(null);
  TTS.load('page:' + kind + ':' + id, kind === 'prayer' ? speakable(id, page.text) : page.text);
  syncRec();
  updateTtsUi();
}

/* ---------- router ---------- */
let currentRoute = '';
function saveScroll() {
  const m = /^#\/(day|part)\/(\d+)/.exec(currentRoute);
  if (m) store.set('scroll_' + (m[1] === 'part' ? 'p' : '') + m[2], Math.round(window.scrollY));
}
function saveNote() {
  const m = /^#\/(day|part)\/(\d+)/.exec(currentRoute), ta = document.getElementById('note');
  if (m && ta) { const k = 'note_' + (m[1] === 'part' ? 'p' : '') + m[2]; ta.value.trim() ? store.set(k, ta.value) : store.del(k); }
}
function route() {
  saveScroll(); saveNote();
  TTS.stop(); REC.stop(); clearMarks(); unmountNav();
  PAGE = {key: '', text: '', rec: null, title: ''};
  const h = location.hash || '#/';
  currentRoute = h;
  window.scrollTo(0, 0);
  const [path, qs] = h.split('?'), P = new URLSearchParams(qs || ''), m = path.split('/');
  if (path === '#/' || path === '') renderHome();
  else if (path === '#/days') renderDays();
  else if (m[1] === 'day' && /^\d+$/.test(m[2] || '')) renderEntry(+m[2], false, P.get('r') === '1', P.get('q'), +(P.get('hit') || 0));
  else if (m[1] === 'part' && /^\d+$/.test(m[2] || '')) renderEntry(+m[2], true, false, P.get('q'), +(P.get('hit') || 0));
  else if (m[1] === 'page' && /^(intro|prayer)$/.test(m[2] || '') && /^[\w-]+$/.test(m[3] || '')) renderPage(m[2], m[3], P.get('day') === null ? null : +P.get('day'));
  else renderHome();
}
window.addEventListener('hashchange', route);
window.addEventListener('pagehide', () => { saveScroll(); saveNote(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) { saveScroll(); saveNote(); } });

/* ---------- actions ---------- */
function shareNotes() {
  const lines = [];
  DAYS.forEach((d, i) => { const n = (store.get('note_' + i, '') || '').trim(); if (n) lines.push(`Dan ${i + 1} - ${d.title}\n${n}`); });
  if (!lines.length) { toast('Još nema zapisanih bilješki.'); return; }
  const text = 'Bilješke - ' + BOOK_TITLE + '\n\n' + lines.join('\n\n');
  if (navigator.share) navigator.share({title: 'Bilješke', text}).catch(() => {});
  else if (navigator.clipboard) navigator.clipboard.writeText(text).then(() => toast('Bilješke su kopirane.'));
  else alert(text);
}

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
async function showFeasts() {
  const today = todayEpoch(), yr = new Date().getFullYear(), s = startDay(), n = total();
  const endCur = s === null ? null : new Date((s + n - 1) * 86400000);
  const items = FEASTS.map(f => {
    const preset = !!endCur && endCur.getUTCMonth() + 1 === f[0] && endCur.getUTCDate() === f[1];
    let feast;
    if (preset) feast = s + n - 1;
    else { feast = epochOf(yr, f[0], f[1]); if (feast - (n - 1) < today) feast = epochOf(yr + 1, f[0], f[1]); }
    return {f, feast, start: feast - (n - 1), preset, name: f[2].split(' - ')[1] || f[2]};
  });
  let chosen = items.findIndex(x => x.preset);
  const card = (x, k) => `<button class="fcard${k === chosen ? ' sel' : ''}" data-k="${k}"><span class="fday"><b>${x.f[1]}.</b><small>${ROMAN[x.f[0] - 1]}.</small></span><span class="ftxt"><b>${esc(x.name)}</b><small>početak ${fmtDate(x.start)}</small><small>dan posvete ${fmtDate(x.feast)}</small></span></button>`;
  const v = await dlg(`${DF}<p class="dmsg" style="text-align:center;color:var(--primary);font-family:var(--serif);font-size:25px;line-height:1.1;margin-bottom:8px"><b>Dan posvete na blagdan</b></p><p class="muted" style="text-align:center;margin:0 0 8px">Odaberi blagdan: ${n}. dan, dan posvete, pada točno na taj datum.</p>
    <div id="fcards">${items.map(card).join('')}</div><div class="drow"><button data-v="ok" class="primary">Potvrdi</button><button data-v="cancel">Odustani</button></div>`,
    d => {
      d.querySelector('#fcards').onclick = e => {
        const b = e.target.closest('[data-k]'); if (!b) return;
        const k = +b.dataset.k; chosen = chosen === k ? -1 : k;
        d.querySelectorAll('.fcard').forEach((c, j) => c.classList.toggle('sel', j === chosen));
      };
    });
  if (v !== 'ok') return;
  if (chosen >= 0) store.set('start', items[chosen].start); else store.del('start');
  renderHome();
}

function jumpTo(el) {
  if (!el) return;
  const sel = window.getSelection && window.getSelection();
  if (sel && !sel.isCollapsed) sel.removeAllRanges();
  window.scrollTo({top: Math.max(el.getBoundingClientRect().top + window.scrollY - 12, 0), behavior: 'smooth'});
}

document.addEventListener('click', e => {
  const fn = e.target.closest('a[data-fn]');
  if (fn) { jumpTo(document.querySelector('[data-note="' + fn.dataset.fn + '"]')); return; }
  const bk = e.target.closest('[data-back]');
  if (bk) { jumpTo(document.querySelector('[data-ref="' + bk.dataset.back + '"]')); return; }
  const el = e.target.closest('[data-act],[data-go],[data-rep]');
  if (!el) return;
  if (el.dataset.rep) { location.replace(location.pathname + location.search + el.dataset.rep); return; }
  if (el.dataset.go) { location.hash = el.dataset.go; return; }
  switch (el.dataset.act) {
    case 'back': history.length > 1 ? history.back() : (location.hash = '#/'); break;
    case 'start': {
      if (!total()) return;
      if (startDay() === null) store.set('start', todayEpoch());
      location.hash = '#/day/' + todayIndex(); break;
    }
    case 'feasts': showFeasts(); break;
    case 'toc': { const l = document.getElementById('tocList'); l.hidden = !l.hidden; el.textContent = l.hidden ? 'Sadržaj ▾' : 'Sadržaj ▴'; break; }
    case 'goto': { let t = document.querySelector('.body [data-p="' + el.dataset.p + '"]'); const pv = t && t.previousElementSibling; if (pv && pv.classList.contains('divider')) t = pv; if (t) window.scrollTo({top: Math.max(t.getBoundingClientRect().top + window.scrollY - 12, 0), behavior: 'smooth'}); break; }
    case 'top': window.scrollTo({top: 0, behavior: 'smooth'}); break;
    case 'theme': store.set('theme', el.dataset.id); applyTheme(); renderHome(); break;
    case 'font+': store.set('scale', Math.min(scaleIndex() + 1, SCALES.length - 1)); applyTheme(); break;
    case 'font-': store.set('scale', Math.max(scaleIndex() - 1, 0)); applyTheme(); break;
    case 'font-face': pickFont(); break;
    case 'psearch': openSearch('', 0); break;
    case 'sprev': showHit(PS.i - 1); break;
    case 'snext': showHit(PS.i + 1); break;
    case 'sclose': closeSearch(); break;
    case 'done': {
      const i = parseInt(el.dataset.i, 10), isP = el.dataset.p === '1', v = !(isP ? isDoneP(i) : isDone(i)); isP ? setDoneP(i, v) : setDone(i, v);
      clearTimeout(el._t); el.classList.toggle('primary', v);
      if (v) el.textContent = 'Završeno'; else el._t = setTimeout(() => { el.textContent = 'Označi kao završeno'; }, 350);
      if (v && !isP && i === total() - 1) showCongrats();
      break; }
    case 'share-notes': shareNotes(); break;
    case 'reset': dlg(`${DF}<p class="dmsg">Vratiti na početak? Dosadašnji napredak bit će izbrisan.</p><div class="drow"><button data-v="yes" class="primary">Da</button><button data-v="no">Ne</button></div>`).then(v => { if (v === 'yes') { store.del('start'); store.del('done'); renderHome(); } }); break;
    case 'tts-toggle': eng().toggle(); break;
    case 'tts-restart': eng().restart(); break;
    case 'tts-prev': curMode() === 'rec' ? REC.skip(-15) : TTS.skip(-1); break;
    case 'tts-next': curMode() === 'rec' ? REC.skip(15) : TTS.skip(1); break;
    case 'tts-speed': store.set('speed', (store.get('speed', 1) + 1) % SPEEDS.length); curMode() === 'rec' ? REC.applyRate() : (TTS.state === 'playing' ? TTS.speak(TTS.i) : TTS.notify()); break;
    case 'tts-voice': cycleSource(); break;
  }
});
document.addEventListener('keydown', e => {
  if (!e.target || e.target.id !== 'sfield') return;
  if (e.key === 'Enter') { e.preventDefault(); showHit(PS.i + 1); }
  else if (e.key === 'Escape') closeSearch();
});
document.addEventListener('change', e => {
  const id = e.target && e.target.id;
  if (id === 'swJustify') { store.set('justify', e.target.checked); applyTheme(); return; }
  if (id === 'swNav') { store.set('navOn', e.target.checked); return; }
  if (id === 'swRem') { toggleDaily(e.target.checked, e.target); return; }
  if (id === 'swRen') { toggleRenewal(e.target.checked, e.target); return; }
  if (id === 'remTime' && /^\d\d:\d\d$/.test(e.target.value)) {
    store.set('remH', +e.target.value.slice(0, 2)); store.set('remM', +e.target.value.slice(3)); renderHome();
    if (store.get('remOn', false)) offerCalendar('daily');
    return;
  }
  if (id === 'startDate' && e.target.value) {
    const [y, m, d] = e.target.value.split('-').map(Number);
    store.set('start', epochOf(y, m, d)); renderHome();
  }
});
document.addEventListener('input', e => {
  const id = e.target && e.target.id;
  if (id === 'note') saveNote();
  else if (id === 'dq') { store.set('dq', e.target.value); fillDays(e.target.value); }
  else if (id === 'sfield') { markAll(document.querySelector('.body'), e.target.value); showHit(0); }
});

/* ---------- selected text: search it on the internet ---------- */
let lastSel = '';
document.addEventListener('selectionchange', () => {
  const s = window.getSelection(), t = s && !s.isCollapsed ? s.toString().trim() : '';
  const inBody = t && s.anchorNode && (s.anchorNode.nodeType === 1 ? s.anchorNode : s.anchorNode.parentElement).closest('.body');
  let b = document.getElementById('selbar');
  if (inBody && t.length > 1) {
    lastSel = t.slice(0, 200);
    if (!b) {
      b = document.createElement('button'); b.id = 'selbar'; b.textContent = 'Traži na internetu';
      b.addEventListener('pointerdown', ev => ev.preventDefault());
      b.addEventListener('click', () => { window.open('https://www.google.com/search?q=' + encodeURIComponent(lastSel), '_blank', 'noopener'); });
      document.body.appendChild(b);
    }
    b.classList.add('on');
  } else if (b) b.classList.remove('on');
});

/* ---------- start ---------- */
async function load(name) { const r = await fetch('content/' + name + '.json'); if (!r.ok) throw new Error(name); return r.json(); }

function prepareDays() {
  ENT = [];
  DAYS.forEach((d, i) => {
    const cut = d.text.indexOf(CUT);
    if (cut > 0) {
      const head = d.text.slice(0, cut), nl = head.indexOf('\n\n');
      d.text = d.text.slice(cut + CUT.length);
      d.partTitle = (nl > 0 ? head.slice(0, nl) : head).replace(/^## /, '').trim();
      d.part = nl > 0 ? head.slice(nl + 2) : '';
      ENT.push({day: i, part: true});
    }
    ENT.push({day: i, part: false});
  });
}
async function init() {
  applyTheme();
  try {
    const [d, i, p] = await Promise.all([load('days'), load('intro'), load('prayers')]);
    DAYS = d.days || []; BOOK_TITLE = d.title || BOOK_TITLE; INTRO = i.pages || []; PRAYERS = p.pages || [];
    prepareDays();
  } catch (err) {
    app().innerHTML = '<p>Sadržaj se nije mogao učitati. Provjerite internetsku vezu i osvježite stranicu.</p>';
    return;
  }
  route();
  startSplash();
}

/* ---------- splash ---------- */
function startSplash() {
  const sp = document.getElementById('splash');
  if (!sp) return;
  if (!document.documentElement.classList.contains('splash-on')) { sp.remove(); return; }
  sp.addEventListener('pointerdown', dismissSplash);
  setTimeout(dismissSplash, 2000);
}
function dismissSplash() {
  const sp = document.getElementById('splash');
  if (!sp || sp.dataset.done) return;
  sp.dataset.done = '1';
  const finish = () => { document.documentElement.classList.remove('splash-on'); sp.remove(); const hf = document.querySelector('.hflame'); if (hf) hf.style.visibility = ''; app().classList.remove('app-in'); };
  const hf = document.querySelector('.hflame'), sf = sp.querySelector('.sp-flame'), plate = sp.querySelector('.sp-plate');
  if (!hf || !sf || !plate || !sf.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) { finish(); return; }
  const a = sf.getBoundingClientRect(), b = hf.getBoundingClientRect(), pr = plate.getBoundingClientRect();
  const band = document.querySelector('.band').getBoundingClientRect();
  hf.style.visibility = 'hidden';
  app().classList.add('app-in');
  const D = 700, ease = 'cubic-bezier(.65,0,.25,1)';
  sf.animate([{transform: 'translate(0,0) scale(1)'}, {transform: `translate(${b.left - a.left}px,${b.top - a.top}px) scale(${b.width / a.width})`}], {duration: D, easing: ease, fill: 'forwards'});
  plate.style.height = pr.height + 'px'; plate.style.bottom = 'auto';
  plate.animate([{height: pr.height + 'px'}, {height: band.height + 'px'}], {duration: D, easing: ease, fill: 'forwards'});
  sp.querySelector('.sp-text').animate([{opacity: 1}, {opacity: 0}], {duration: 250, fill: 'forwards'});
  const bgAnim = sp.animate([{backgroundColor: getComputedStyle(sp).backgroundColor}, {backgroundColor: 'rgba(0,0,0,0)'}], {duration: 500, delay: 150, fill: 'forwards'});
  setTimeout(finish, D + 60);
}
if ('serviceWorker' in navigator) window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
init();
