import { SPORTS, SOURCES, DAY, daysOf, load, inWindow, current } from './sources.js';
import { WORTH, MUST } from './rating.js';

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem('airtime.' + k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('airtime.' + k, JSON.stringify(v)); } catch { /* storage full or blocked */ } },
};

// ?at=2026-12-05T12:00Z previews the page as of another moment.
const at = Date.parse(new URLSearchParams(location.search).get('at') || '');
const preview = Number.isFinite(at);
const now = () => (preview ? at : Date.now());

const LOCAL = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
const state = { level: 'all', sport: '', live: false, q: '', channel: '', tz: LOCAL, ...store.get('prefs', {}), q: '' };
const buckets = new Map(); // "path|day" -> events
const fetched = new Map(); // same key -> when it last loaded
const failed = new Set();
const toggled = new Map(); // league key -> open?, once the visitor has touched it
const nextUp = {};
let loadedAt = 0, busy = true;

const safeTz = tz => { try { new Intl.DateTimeFormat('en', { timeZone: tz }); return tz; } catch { return LOCAL; } };
state.tz = safeTz(state.tz);
const fmt = (ms, o) => new Intl.DateTimeFormat(undefined, { timeZone: state.tz, ...o }).format(ms);
const clock = ms => fmt(ms, { hour: 'numeric', minute: '2-digit' });
const dayKey = ms => fmt(ms, { year: 'numeric', month: 'numeric', day: 'numeric' });
const dayWord = ms => (dayKey(ms) === dayKey(now()) ? 'Today' : dayKey(ms) === dayKey(now() + DAY) ? 'Tomorrow' : fmt(ms, { weekday: 'short' }));

/* ---------- data ---------- */
// Previewing a past day: show finished events the way they looked beforehand.
const asUpcoming = e => (e.start < now() ? e : { ...e, state: 'pre', sides: e.sides?.map(s => ({ ...s, score: null, sets: null })) });

async function refresh(full) {
  const jobs = [], wanted = new Set();
  for (const src of SOURCES) {
    for (const day of daysOf(src, now())) {
      const key = `${src.path}|${day}`;
      wanted.add(key);
      if (src.ttl && buckets.has(key) && Date.now() - (fetched.get(key) || 0) < src.ttl) continue;
      const hot = (buckets.get(key) || []).some(e => e.state === 'in' || (e.state === 'pre' && !e.off && e.start < now() + 10 * 6e4 && e.start > now() - 6 * 36e5));
      if (!full && (!hot || src.ttl) && buckets.has(key)) continue;
      jobs.push(load(src, day, now()).then(evs => { if (preview) evs = evs.map(asUpcoming); buckets.set(key, evs); fetched.set(key, Date.now()); failed.delete(key); }, () => { failed.add(key); }));
    }
  }
  let painted = 0;
  jobs.forEach(j => j.then(() => { if (performance.now() - painted > 400) { painted = performance.now(); render(); } }));
  await Promise.all(jobs);
  for (const k of [...buckets.keys(), ...failed]) if (!wanted.has(k)) { buckets.delete(k); failed.delete(k); }
  busy = false;
  if (jobs.length && failed.size < jobs.length) loadedAt = Date.now();
  render();
  if (!preview) store.set('cache', { t: loadedAt, b: [...buckets].map(([k, v]) => [k, v.filter(e => inWindow(e, now())), fetched.get(k)]) });
  if (full) findNext();
}

// For a sport with nothing on, find its next scheduled event instead.
async function findNext() {
  const evs = all();
  await Promise.all(SPORTS.filter(s => s.id !== 'tennis' && !evs.some(e => e.sport === s.id)).map(async s => {
    const lists = await Promise.all(SOURCES.filter(x => x.sport === s.id && !x.kind).map(x => load({ ...x, query: '' }).catch(() => [])));
    nextUp[s.id] = lists.flat().filter(e => !e.off && e.state === 'pre' && e.start > now() + DAY).sort((a, b) => a.start - b.start)[0];
  }));
  render();
}

function all() {
  const seen = new Map();
  for (const evs of buckets.values()) for (const x of evs) { const e = current(x, now()); if (inWindow(e, now())) seen.set(e.id, e); }
  return [...seen.values()].sort((a, b) => a.start - b.start || b.rating - a.rating);
}

const matches = (e, skipSport) =>
  (skipSport || !state.sport || e.sport === state.sport) &&
  (state.level === 'all' || e.rating >= (state.level === 'must' ? MUST : WORTH)) &&
  (!state.live || e.state === 'in') &&
  (!state.channel || e.channels.some(c => c.name === state.channel)) &&
  (!state.q || `${e.title} ${e.league} ${e.note} ${(e.fights || []).map(f => f.names).join(' ')}`.toLowerCase().includes(state.q.toLowerCase()));

/* ---------- view ---------- */
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

function lanes(evs) {
  const start = Math.floor(now() / 18e5) * 18e5, N = 48;
  const rows = SPORTS.map(s => {
    const mine = evs.filter(e => e.sport === s.id && matches(e, true));
    const bins = Array.from({ length: N }, () => [0, 0]);
    for (const e of mine) {
      const i = Math.max(0, Math.min(N - 1, Math.floor((e.start - start) / 18e5)));
      bins[i][0]++; if (e.rating >= WORTH) bins[i][1]++;
    }
    return { s, mine, bins };
  });
  const peak = Math.max(4, ...rows.flatMap(r => r.bins.map(b => b[0])));
  const h = n => (n ? Math.max(16, Math.sqrt(n / peak) * 100) : 0);
  const ticks = [];
  for (let i = 0; i < N; i++) {
    const t = start + i * 18e5;
    const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: state.tz, hour: '2-digit', hourCycle: 'h23' }).format(t));
    if (hour % 3 === 0 && fmt(t, { minute: 'numeric' }).padStart(2, '0') === '00' && i > 2 && i < N - 2)
      ticks.push(`<span class="${hour % 6 ? 'minor' : ''}" style="left:${(i / N) * 100}%">${esc(hour === 0 ? fmt(t, { weekday: 'short' }) : fmt(t, { hour: 'numeric' }))}</span>`);
  }
  const html = rows.map(({ s, mine, bins }) => {
    const live = mine.filter(e => e.state === 'in').length;
    const next = nextUp[s.id];
    const strip = mine.length
      ? bins.map(([n, w], i) => (n ? `<i style="left:${(i / N) * 100}%;height:${h(n)}%" title="${esc(`${clock(start + i * 18e5)}: ${plural(n, 'event')}${w ? `, ${w} worth watching` : ''}`)}">${w ? `<b style="height:${Math.max(30, (w / n) * 100)}%"></b>` : ''}</i>` : '')).join('')
      : `<em>${busy ? 'Loading' : evs.some(e => e.sport === s.id) ? 'Nothing matches your filters' : next ? `Next: ${esc(next.title)}, ${esc(fmt(next.start, { month: 'short', day: 'numeric' }))}` : s.id === 'tennis' ? 'No major tournament on' : 'Nothing scheduled'}</em>`;
    return `<button class="lane" data-sport="${s.id}" data-focus="lane-${s.id}" aria-pressed="${state.sport === s.id}">
      <span class="lane-name">${s.name}</span><span class="lane-n">${mine.length || ''}${live ? `<span class="dot" title="${live} live"></span>` : ''}</span><span class="strip">${strip}</span></button>`;
  }).join('');
  return `<div class="axis" aria-hidden="true"><div><span class="nowtick" style="left:0">Now</span>${ticks.join('')}</div></div>${html}`;
}

const crest = s => (s.logo ? `<img src="${esc(s.logo)}" alt="" width="22" height="22" loading="lazy">` : '<span class="nologo"></span>');
const chans = e => {
  const wide = e.channels.filter(c => !c.local), local = e.channels.filter(c => c.local);
  const where = `https://www.google.com/search?q=${encodeURIComponent(`where to watch ${e.sport === 'f1' ? `${e.league} ${e.title}` : e.title}`)}`;
  const list = [...wide, ...local].map(c => `<span class="ch${c.local ? ' local' : ''}"${c.local ? ' title="Local market broadcast"' : ''}>${esc(c.name)}</span>`).join('');
  return `${list || '<span class="nochan">No US channel listed</span>'}<a class="find" href="${esc(where)}" target="_blank" rel="noopener" aria-label="Find where to watch ${esc(e.title)} in your country">Find</a>`;
};

function when(e) {
  if (e.state === 'in') return `<strong class="live"><span class="dot"></span>Live</strong><small>${esc(e.detail)}</small>`;
  if (e.tba) return `<strong>TBA</strong><small>${esc(dayWord(e.start))}</small>`;
  const mins = Math.round((e.start - now()) / 6e4);
  return `<strong>${esc(clock(e.start))}</strong><small>${mins <= 0 ? 'Starting' : mins < 60 ? `in ${mins} min` : esc(dayWord(e.start))}</small>`;
}

function who(e) {
  if (!e.sides) return `<p class="solo">${e.link ? `<a href="${esc(e.link)}" target="_blank" rel="noopener">${esc(e.title)}</a>` : esc(e.title)}</p>`;
  const lead = e.sides[0].score != null && e.sides[0].score !== e.sides[1].score ? (e.sides[0].score > e.sides[1].score ? 0 : 1) : -1;
  return e.sides.map((s, i) => `<p class="team${lead === 1 - i ? ' behind' : ''}">${crest(s)}<span>${s.rank ? `<sup>${s.rank}</sup>` : ''}${esc(s.name)}</span>${s.record && e.state === 'pre' ? `<small>${esc(s.record)}</small>` : ''}${s.score != null ? `<b>${s.score}</b>` : s.sets?.length ? `<b>${s.sets.join(' ')}</b>` : ''}</p>`).join('');
}

function card(e) {
  const label = e.rating >= MUST ? 'Must-see' : 'Worth watching';
  return `<li class="ev${e.rating >= WORTH ? ' pick' : ''}">
    <div class="when">${when(e)}</div>
    <div class="who">${who(e)}</div>
    <div class="info">${e.rating >= WORTH ? `<p class="why"><b class="${e.rating >= MUST ? 'must' : ''}">${label}</b>${e.why.length ? ` ${esc(e.why.join(', '))}` : ''}</p>` : ''}
      ${e.note && !e.why.some(w => w.toLowerCase() === e.note.toLowerCase()) ? `<p>${esc(e.note)}</p>` : ''}${e.mainCard && e.mainCard !== e.start ? `<p>Main card ${esc(clock(e.mainCard))}</p>` : ''}${e.venue ? `<p class="venue">${esc(e.venue)}</p>` : ''}</div>
    <div class="chans">${chans(e)}</div>
    ${e.fights ? `<details class="fights" data-key="${esc(e.id)}"${toggled.get(e.id) ? ' open' : ''}><summary data-focus="${esc(e.id)}">All ${e.fights.length} fights</summary><ol>${e.fights.map(f => `<li><time>${esc(clock(f.at))}</time><span>${esc(f.names)}</span><small>${esc(f.weight)}</small></li>`).join('')}</ol></details>` : ''}
  </li>`;
}

function sections(evs) {
  const shown = evs.filter(e => matches(e));
  if (!shown.length) {
    if (busy) return '<p class="empty">Loading the schedule</p>';
    if (!evs.length && failed.size) return '<p class="empty">The schedule feed did not answer. Check your connection. This page will try again within a minute.</p>';
    return '<p class="empty">Nothing in the next 24 hours matches. <button data-act="clear" data-focus="clear">Clear filters</button></p>';
  }
  const narrow = state.level !== 'all' || state.live || state.q || state.channel;
  return SPORTS.map(s => {
    const mine = shown.filter(e => e.sport === s.id);
    if (!mine.length) return '';
    const groups = new Map();
    for (const e of mine) { if (!groups.has(e.league)) groups.set(e.league, []); groups.get(e.league).push(e); }
    const score = g => Math.max(...g.map(e => e.tier));
    const body = [...groups].sort((a, b) => score(b[1]) - score(a[1]) || a[0].localeCompare(b[0])).map(([name, g], i) => {
      const key = `${s.id}/${name}`;
      const best = g.filter(e => e.rating >= WORTH).length, live = g.filter(e => e.state === 'in').length;
      const open = toggled.get(key) ?? (narrow || i === 0 || score(g) >= 20 || best > 0 || live > 0);
      return `<details class="league" data-key="${esc(key)}"${open ? ' open' : ''}><summary data-focus="${esc(key)}"><h3>${esc(name)}</h3><span>${plural(g.length, 'event')}${live ? `, ${live} live` : ''}${best && state.level === 'all' ? `, ${best} worth watching` : ''}</span></summary><ul>${g.map(card).join('')}</ul></details>`;
    }).join('');
    return `<section id="${s.id}"><h2>${s.name}</h2><div>${body}</div></section>`;
  }).join('');
}

function top(evs) {
  if (state.sport || state.level !== 'all' || state.live || state.q || state.channel) return '';
  // At most two per sport, so one busy league cannot fill the shortlist.
  const n = {}, best = [];
  for (const e of [...evs].sort((a, b) => b.rating - a.rating || a.start - b.start)) {
    if (e.rating < WORTH || best.length === 4) break;
    if ((n[e.sport] = (n[e.sport] || 0) + 1) <= 2) best.push(e);
  }
  if (!best.length) return '';
  return `<h2>If you only watch a few</h2><ol>${best.sort((a, b) => a.start - b.start).map(e => `<li>
    <div class="when">${when(e)}</div><p class="lg">${esc(e.sport === 'f1' || e.sport === 'tennis' ? e.league : e.league === 'UFC' ? 'UFC' : e.league)}</p><div class="who">${who(e)}</div><p class="why">${esc(e.why.join(', '))}</p><div class="chans">${chans(e)}</div></li>`).join('')}</ol>`;
}

function put(sel, html) {
  const el = $(sel);
  if (el._html === html) return;
  const f = el.contains(document.activeElement) ? document.activeElement.dataset.focus : null;
  el.innerHTML = el._html = html;
  if (f) el.querySelector(`[data-focus="${CSS.escape(f)}"]`)?.focus({ preventScroll: true });
}

function render() {
  const evs = all();
  const live = evs.filter(e => e.state === 'in').length;
  $('#today').textContent = fmt(now(), { weekday: 'long', month: 'long', day: 'numeric' });
  $('#sum').textContent = evs.length ? `${plural(evs.length, 'event')} in the next 24 hours, ${live ? `${live} live now` : 'none live right now'}` : busy ? 'Loading the schedule' : 'No events found';
  $('#status').textContent = `${loadedAt ? `Updated ${clock(loadedAt)}` : busy ? 'Loading' : 'Not updated yet'}${failed.size && !busy ? '. Some leagues did not load; retrying' : ''}${preview ? `. Preview of ${fmt(at, { dateStyle: 'medium', timeStyle: 'short' })}` : ''}`;
  put('#lanes', lanes(evs)); put('#top', top(evs)); put('#list', sections(evs));
  document.querySelectorAll('[data-level]').forEach(b => b.setAttribute('aria-pressed', b.dataset.level === state.level));
  $('#live').setAttribute('aria-pressed', state.live);
  const names = [...new Set(evs.flatMap(e => e.channels.filter(c => !c.local).map(c => c.name)))].sort((a, b) => a.localeCompare(b));
  if (state.channel && !names.includes(state.channel)) names.unshift(state.channel);
  put('#channel', `<option value="">Any channel</option>${names.map(n => `<option${n === state.channel ? ' selected' : ''}>${esc(n)}</option>`).join('')}`);
  $('#channel').value = state.channel;
}

/* ---------- events ---------- */
const save = () => { const { q, ...p } = state; store.set('prefs', p); render(); };
document.addEventListener('click', ev => {
  const b = ev.target.closest('button'); if (!b) return;
  if (b.dataset.level) state.level = b.dataset.level;
  else if (b.dataset.sport) state.sport = state.sport === b.dataset.sport ? '' : b.dataset.sport;
  else if (b.id === 'live') state.live = !state.live;
  else if (b.dataset.act === 'clear') { Object.assign(state, { level: 'all', sport: '', live: false, q: '', channel: '' }); $('#q').value = ''; }
  else if (b.id === 'theme') { const t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'; document.documentElement.dataset.theme = t; store.set('theme', t); return; }
  else return;
  save();
});
document.addEventListener('click', ev => { // record only toggles the visitor makes
  const s = ev.target.closest('summary'); if (s) toggled.set(s.parentElement.dataset.key, !s.parentElement.open);
});
document.addEventListener('error', ev => { if (ev.target.tagName === 'IMG') ev.target.classList.add('broken'); }, true);
$('#q').addEventListener('input', ev => { state.q = ev.target.value.trim(); render(); });
$('#channel').addEventListener('change', ev => { state.channel = ev.target.value; save(); });
$('#tz').addEventListener('change', ev => { state.tz = safeTz(ev.target.value); save(); });

const zones = [...new Set([LOCAL, state.tz, 'UTC', ...(Intl.supportedValuesOf?.('timeZone') || [])])];
$('#tz').innerHTML = zones.map(z => `<option value="${esc(z)}"${z === state.tz ? ' selected' : ''}>${esc(z.replaceAll('_', ' '))}${z === LOCAL ? ' (yours)' : ''}</option>`).join('');

const cache = !preview && store.get('cache', null);
if (cache?.b) { cache.b.forEach(([k, v, t]) => { buckets.set(k, v); if (t) fetched.set(k, t); }); loadedAt = cache.t; }
render();
let lastFull = Date.now(), running = refresh(true);
const tick = () => {
  if (document.hidden) return;
  render();
  const full = Date.now() - lastFull > 10 * 6e4;
  running = running.then(() => { if (full) lastFull = Date.now(); return refresh(full); }).catch(console.error);
};
if (!preview) { setInterval(tick, 6e4); document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - loadedAt > 6e4) tick(); }); }
