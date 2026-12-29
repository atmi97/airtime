import { SPORTS, SOURCES, DAY, daysOf, load, inWindow, current } from './sources.js';
import { WORTH, MUST } from './rating.js';
import { loadChannels, worldwide, find, says, flag, brand, guidesAt } from './channels.js';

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
const state = { level: 'all', sport: '', live: false, q: '', channel: '', tz: LOCAL, pins: ['GB', 'MENA', 'CA', 'FR', 'ES', 'DE', 'IT', 'PT', 'TR', 'AU'], ...store.get('prefs', {}), q: '', channel: '' };
const buckets = new Map(); // "path|day" -> events
const fetched = new Map(); // same key -> when it last loaded
const failed = new Set();
const toggled = new Map(); // league key -> open?, once the visitor has touched it
const nextUp = {};
let loadedAt = 0, busy = true, channelsReady = '';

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
  if (!preview) store.set('cache2', { t: loadedAt, b: [...buckets].map(([k, v]) => [k, v.filter(e => inWindow(e, now())), fetched.get(k)]) });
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
  (!state.channel || find(worldwide(e), state.channel).length) &&
  (!state.q || `${e.title} ${(e.sides || []).map(s => s.short + ' ' + s.abbr).join(' ')} ${e.league} ${e.note} ${(e.fights || []).map(f => f.names).join(' ')}`.toLowerCase().includes(state.q.toLowerCase()));

/* ---------- view ---------- */
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const ICON = {
  soccer: '<circle cx="12" cy="12" r="9"/><path d="m12 7.5 4.3 3.1-1.6 5H9.300l-1.6-5zM12 3v4.500M20.6 9.500l-4.3 1.1M17.5 19l-2.8-3.400M6.5 19l2.8-3.400M3.4 9.500l4.3 1.1"/>',
  football: '<path d="M4 20C2.5 11 11 2.5 20 4c1.5 9-7 17.5-16 16zM8.5 15.5l7-7M10 11l3 3M12.5 8.500l3 3"/>',
  basketball: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3v18M5.6 5.600c3.6 3.6 3.6 9.2 0 12.8M18.4 5.600c-3.6 3.6-3.6 9.2 0 12.8"/>',
  volleyball: '<circle cx="12" cy="12" r="9"/><path d="M12 12c0-4 1.5-7 4.5-7.800M12 12c3.5 2 6.8 2 9 .200M12 12c-3.5 2-5.3 4.8-4.7 7.9M8.5 3.700c-1 3.8 0 6.3 3.5 8.300M20 16.500c-3.3 1.3-6 .200-8-4.500M3 12.500c2.7 2.8 5.5 2.5 9-.500"/>',
  tennis: '<circle cx="12" cy="12" r="9"/><path d="M5.5 5.800c4 3.4 4 9 0 12.400M18.5 5.800c-4 3.4-4 9 0 12.4"/>',
  f1: '<path d="M5 21V4M5 5h14v9H5M9.7 5v9M14.3 5v9M5 9.500h14"/>',
  ufc: '<path d="M8 3h8l5 5v8l-5 5H8l-5-5V8zM8.5 9.5 12 13l3.5-3.5M12 13v3.5"/>',
};
const icon = id => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[id]}</svg>`;

/* Team colours: readable on dark, and the two sides never look alike. */
const rgb = h => [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16));
const lum = h => { const [r, g, b] = rgb(h); return (0.299 * r + 0.587 * g + 0.114 * b) / 255; };
const gap = (a, b) => Math.hypot(...rgb(a).map((v, i) => v - rgb(b)[i]));
const POOL = ['b3261e', '1f5fbf', '1d7a4c', 'c46a11', '6b3fa0', '0f7c86', 'a12a5e', '4a5a78'];
const hashed = n => POOL[[...n].reduce((a, c) => (a * 31 + c.codePointAt(0)) >>> 0, 7) % POOL.length];
const usable = c => lum(c) < 0.86 && lum(c) > 0.05;
function hues(e) {
  if (!e.sides) return e.sport === 'f1' ? ['c8102e', '30343f'] : ['4a5a78', '30343f'];
  const [a, b] = e.sides.map(s => [...s.colors.filter(usable), hashed(s.name)]);
  const second = [...b, ...POOL].find(c => gap(c, a[0]) > 95);
  return [a[0], second];
}
const paint = e => { const [a, b] = hues(e); return `--a:#${a};--b:#${b};--at:${lum(a) > 0.62 ? '#10141d' : '#fff'};--bt:${lum(b) > 0.62 ? '#10141d' : '#fff'}`; };

const crest = (s, cls = '') => (s.logo ? `<span class="crest ${cls}${s.flag ? ' flagged' : ''}"><img src="${esc(s.logo)}" alt="" loading="lazy"><b>${esc((s.abbr || s.short).slice(0, 3).toUpperCase())}</b></span>` : `<span class="crest none ${cls}"><b>${esc((s.abbr || s.short).slice(0, 3).toUpperCase())}</b></span>`);
const form = s => (s.form ? `<span class="form" role="img" aria-label="Recent form ${esc(s.form.split('').join(' '))}">${[...s.form].map(c => `<i class="${c}">${c}</i>`).join('')}</span>` : '');
const score = (e, i) => { const s = e.sides[i]; return s.score != null ? s.score : s.sets?.length ? s.sets.join(' ') : ''; };
const scored = e => e.sides && e.sides.some((s, i) => score(e, i) !== '');
const lead = e => { const [a, b] = e.sides || []; return a?.score == null || a.score === b.score ? -1 : a.score > b.score ? 0 : 1; };

function when(e) {
  if (e.state === 'in') return { big: 'Live', small: e.detail, live: true };
  if (e.tba) return { big: 'TBA', small: dayWord(e.start) };
  const mins = Math.round((e.start - now()) / 6e4);
  return { big: clock(e.start), small: mins <= 0 ? 'Starting' : mins < 60 ? `in ${mins} min` : dayWord(e.start) };
}
const whenHtml = e => { const w = when(e); return `<span class="when${w.live ? ' live' : ''}">${w.live ? '<span class="dot"></span>' : ''}<strong>${esc(w.big)}</strong> <small>${esc(w.small)}</small></span>`; };
const badge = e => (e.rating >= WORTH ? `<span class="badge${e.rating >= MUST ? ' must' : ''}">${e.rating >= MUST ? 'Must-see' : 'Worth watching'}</span>` : '');

function odds(e, labels) {
  if (!e.chance) return '';
  const [a, d, b] = e.chance, [x, y] = e.sides;
  return `<div class="odds" role="img" aria-label="Chance to win from betting odds: ${esc(x.short)} ${a}%${d ? `, draw ${d}%` : ''}, ${esc(y.short)} ${b}%"><div><i style="width:${a}%"></i>${d ? `<i class="d" style="width:${d}%"></i>` : ''}<i style="width:${b}%"></i></div>${labels ? `<p><span>${a}%</span><span>${d ? `Draw ${d}%` : 'Chance to win'}</span><span>${b}%</span></p>` : ''}</div>`;
}

/* A card shows a few channels: this game's TV listings first, starred countries
   first, and never the same broadcaster twice. */
function shortlist(e, n) {
  const all = worldwide(e), q = state.channel, hit = q ? find(all, q) : [];
  const rank = p => (hit.includes(p) ? -500 : 0) + (p.exact ? 0 : 200) + (state.pins.includes(p.code) ? state.pins.indexOf(p.code) : p.code === 'US' ? 40 : 90);
  const top = [], brands = new Set();
  for (const p of [...all].sort((a, b) => rank(a) - rank(b))) {
    if (top.length === n) break;
    const c = (q && p.ch.find(x => says(x, q))) || p.ch.find(x => !brands.has(brand(x.name)));
    if (!c || (brands.has(brand(c.name)) && !hit.includes(p))) continue;
    brands.add(brand(c.name)); top.push({ p, c });
  }
  return { all, top };
}
const place = p => (p.code.length > 2 && p.code !== 'WORLD' ? p.code : flag(p.code));
const chip = ({ p, c }) => `<span class="ch${p.exact ? '' : ' maybe'}" title="${esc(`${p.name}: ${p.ch.map(x => x.name).join(', ')}${p.exact ? '' : ' (holds the rights)'}`)}"><span class="cc" aria-hidden="true">${esc(place(p))}</span><span class="sr">${esc(p.name)}: </span>${esc(c.name)}</span>`;
function chans(e, n, where) {
  const { all, top } = shortlist(e, n), listed = all.filter(p => p.exact).reduce((s, p) => s + p.ch.length, 0), more = all.length > top.length || listed > top.length;
  return `<div class="chans">${top.map(chip).join('') || '<span class="nochan">No channels listed</span>'}<button class="more" data-open="${esc(e.id)}" data-focus="${where}-${esc(e.id)}" aria-label="All channels and details for ${esc(e.title)}">${more ? 'All channels' : 'Details'}</button></div>`;
}
const reach = e => {
  const on = worldwide(e).filter(p => p.exact), ch = on.flatMap(p => p.ch), langs = new Set(ch.map(c => c.lang).filter(Boolean)).size;
  return on.length < 2 ? '' : `On ${plural(ch.length, 'TV channel')} in ${on.length} countries and regions, in ${plural(langs, 'language')}`;
};

function hero(evs) {
  const pool = evs.filter(e => matches(e)).sort((a, b) => b.rating + (b.state === 'in' ? 12 : 0) - a.rating - (a.state === 'in' ? 12 : 0) || a.start - b.start);
  const n = {}, best = [];
  for (const e of pool) { if (best.length === 5) break; if (state.sport || (n[e.sport] = (n[e.sport] || 0) + 1) <= 2) best.push(e); }
  if (!best.length || state.q) return '';
  const e = best[0], S = e.sides, w = when(e);
  const middle = scored(e) ? `<p class="score"><b>${score(e, 0)}</b><i></i><b>${score(e, 1)}</b></p><p class="clock">${whenHtml(e)}</p>` : `<p class="kick">${esc(w.big)}</p><p class="clock">${esc(w.small)}</p>`;
  const feature = `<article class="feature${S ? '' : ' solo'}" style="${paint(e)}">
    <p class="tag">${icon(e.sport)}<span>${esc(e.league)}${e.note && e.note !== e.league ? `, ${esc(e.note)}` : ''}</span>${badge(e)}</p>
    ${S ? `<div class="versus"><div>${crest(S[0], 'xl')}<h2>${esc(S[0].short)}</h2>${form(S[0]) || `<small>${esc(S[0].record || '')}</small>`}</div><div class="mid">${middle}</div><div>${crest(S[1], 'xl')}<h2>${esc(S[1].short)}</h2>${form(S[1]) || `<small>${esc(S[1].record || '')}</small>`}</div></div>` : `<div class="versus one"><h2>${esc(e.title)}</h2>${middle}</div>`}
    ${odds(e, true)}
    <div class="foot"><p>${esc([e.why.join(', '), e.venue].filter(Boolean).join('. '))}</p>${chans(e, 6, 'hero')}${reach(e) ? `<p class="reach">${reach(e)}</p>` : ''}</div>
  </article>`;
  const side = best.slice(1).map(x => `<button class="next" style="${paint(x)}" data-open="${esc(x.id)}" data-focus="next-${esc(x.id)}">
    <span class="next-top">${whenHtml(x)}<span>${esc(x.league)}</span></span>
    ${x.sides ? x.sides.map((s, i) => `<span class="line">${crest(s)}<span>${esc(s.short)}</span><b>${score(x, i)}</b></span>`).join('') : `<span class="line big">${icon(x.sport)}<span>${esc(x.title)}</span></span>`}</button>`).join('');
  return feature + (side ? `<div class="nexts">${side}</div>` : '');
}

function tabs(evs) {
  const count = id => evs.filter(e => (!id || e.sport === id) && matches(e, true));
  const tab = (id, name) => {
    const mine = count(id), live = mine.filter(e => e.state === 'in').length, next = nextUp[id];
    const none = busy ? '' : next ? fmt(next.start, { month: 'short', day: 'numeric' }) : 'None';
    return `<button data-sport="${id}" data-focus="tab-${id}" aria-pressed="${state.sport === id}"${mine.length ? '' : ` class="idle" title="${esc(next ? `Next: ${next.title}` : 'Nothing in the next 24 hours')}"`}>${id ? icon(id) : ''}<span>${name}</span><b>${mine.length || none}</b>${live ? `<span class="dot" title="${live} live"></span>` : ''}</button>`;
  };
  return tab('', 'All') + SPORTS.map(s => tab(s.id, s.name)).join('');
}

/* TV guide: the best games laid out on a 24-hour track. */
const HOURS = { soccer: 2, football: 3.4, basketball: 2.4, volleyball: 2, tennis: 2.5, f1: 2, ufc: 5 };
const PX = 124;
function guide(evs) {
  const t0 = Math.floor((now() - 36e5) / 36e5) * 36e5, span = 26, W = span * PX;
  const x = t => ((t - t0) / 36e5) * PX;
  const lanes = SPORTS.map(s => {
    const mine = evs.filter(e => e.sport === s.id && matches(e) && !e.tba).sort((a, b) => b.rating + b.tier / 10 - a.rating - a.tier / 10);
    if (!mine.length) return '';
    const max = state.sport ? 8 : 3, rows = []; let hidden = 0;
    for (const e of mine) {
      const l = Math.max(0, x(e.start)), r = Math.max(l + 200, x(e.start + HOURS[e.sport] * 36e5)) - 5;
      let row = rows.find(v => v.every(o => r < o.l || l > o.r));
      if (!row) { if (rows.length >= max) { hidden++; continue; } rows.push(row = []); }
      row.push({ e, l, r: r + 5 });
    }
    return `<div class="lane"><div class="lane-name">${icon(s.id)}<span><b>${s.name}</b>${hidden ? `<small>${hidden} more below</small>` : ''}</span></div><div class="rows">${rows.map(v => `<div class="row">${v.sort((p, q) => p.l - q.l).map(({ e, l, r }) => `<button class="block${e.rating >= WORTH ? ' pick' : ''}" style="left:${l.toFixed(0)}px;width:${(r - l - 5).toFixed(0)}px;${paint(e)}" data-open="${esc(e.id)}" data-focus="g-${esc(e.id)}">
      ${e.sides ? `<span class="pair">${crest(e.sides[0])}${crest(e.sides[1])}</span><span class="bt"><b>${esc(e.sides[0].short)}${scored(e) && e.sides[0].score != null ? ` ${score(e, 0)}` : ''}</b><b>${esc(e.sides[1].short)}${scored(e) && e.sides[1].score != null ? ` ${score(e, 1)}` : ''}</b></span>` : `<span class="bt"><b>${esc(e.title)}</b><b>${esc(e.league)}</b></span>`}<span class="bw${e.state === 'in' ? ' live' : ''}">${e.state === 'in' ? '<span class="dot"></span>' : ''}${esc(e.state === 'in' ? e.detail.replace('In progress', 'Live') : clock(e.start))}</span></button>`).join('')}</div>`).join('')}</div></div>`;
  }).join('');
  if (!lanes) return '';
  const ticks = Array.from({ length: span }, (_, i) => { const t = t0 + i * 36e5, day = i && dayKey(t) !== dayKey(t - 36e5); return `<span style="left:${i * PX}px"${day ? ' class="day"' : ''}>${day ? `${esc(fmt(t, { weekday: 'long' }))} ` : ''}${esc(fmt(t, { hour: 'numeric' }))}</span>`; }).join('');
  return `<div class="track" style="--w:${W}px;--h:${PX}px"><div class="hours"><div class="lane-name"></div><div class="ticks">${ticks}</div></div>${lanes}<div class="now" style="left:calc(var(--lane) + ${x(now()).toFixed(0)}px)"><span>Now</span></div></div>`;
}

function card(e) {
  const S = e.sides, L = S ? lead(e) : -1;
  return `<li class="card${e.rating >= WORTH ? ' pick' : ''}" style="${paint(e)}">
    <p class="card-top">${whenHtml(e)}${badge(e)}</p>
    ${S ? S.map((s, i) => `<div class="team t${i}${L === 1 - i ? ' behind' : ''}">${crest(s, 'md')}<div><h4>${s.rank ? `<sup>${s.rank}</sup>` : ''}${esc(s.name)}</h4>${form(s) || (s.record ? `<small>${esc(s.record)}</small>` : '')}</div><b>${score(e, i)}</b></div>`).join('') : `<h4 class="solo">${esc(e.title)}</h4>`}
    ${odds(e, true)}
    ${e.goals?.length ? `<p class="goals">${e.goals.slice(-4).map(g => `${esc(g.who)} ${esc(g.at)}${g.kind ? ` (${g.kind})` : ''}`).join(', ')}</p>` : ''}
    <p class="meta">${esc([e.why.length && e.rating >= WORTH ? e.why.join(', ') : '', e.note && !e.why.some(w => w.toLowerCase() === e.note.toLowerCase()) ? e.note : '', e.venue].filter(Boolean).join('. '))}</p>
    ${chans(e, 4, 'card')}</li>`;
}

const FIRST = 9;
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
    const weight = g => Math.max(...g.map(e => e.tier));
    const body = [...groups].sort((a, b) => weight(b[1]) - weight(a[1]) || a[0].localeCompare(b[0])).map(([name, g], i) => {
      const key = `${s.id}/${name}`, best = g.filter(e => e.rating >= WORTH).length, live = g.filter(e => e.state === 'in').length;
      const open = toggled.get(key) ?? (narrow || i === 0 || weight(g) >= 20 || best > 0);
      // Long leagues start with their best games; the rest are one click away.
      const all = toggled.get(key + '+') || g.length <= FIRST + 3;
      const pick = all ? g : [...g].sort((a, b) => b.rating - a.rating).slice(0, FIRST).sort((a, b) => a.start - b.start);
      return `<details class="league" data-key="${esc(key)}"${open ? ' open' : ''}><summary data-focus="${esc(key)}"><h3>${esc(name)}</h3><span>${plural(g.length, 'game')}${live ? `, ${live} live` : ''}${best && state.level === 'all' ? `, ${best} worth watching` : ''}</span></summary>${open ? `<ul>${pick.map(card).join('')}</ul>${all ? '' : `<button class="showall" data-all="${esc(key)}" data-focus="all-${esc(key)}">Show all ${g.length} games</button>`}` : ''}</details>`;
    }).join('');
    return `<section id="${s.id}"><h2>${icon(s.id)}${s.name}</h2>${body}</section>`;
  }).join('');
}

/* Details: everything about one game, with every country's channels. */
let openId = null, chanQ = '', lang = '';
const dlg = $('#game');
function detailHead(e) {
  const S = e.sides, w = when(e);
  return `<div class="feature small${S ? '' : ' solo'}" style="${paint(e)}"><p class="tag">${icon(e.sport)}<span>${esc(e.league)}${e.note ? `, ${esc(e.note)}` : ''}</span>${badge(e)}</p>
    ${S ? `<div class="versus"><div>${crest(S[0], 'lg')}<h2>${esc(S[0].name)}</h2>${form(S[0])}</div><div class="mid">${scored(e) ? `<p class="score"><b>${score(e, 0)}</b><i></i><b>${score(e, 1)}</b></p><p class="clock">${whenHtml(e)}</p>` : `<p class="kick">${esc(w.big)}</p><p class="clock">${esc(w.small)}</p>`}</div><div>${crest(S[1], 'lg')}<h2>${esc(S[1].name)}</h2>${form(S[1])}</div></div>` : `<div class="versus one"><h2>${esc(e.title)}</h2><p class="kick">${esc(w.big)}</p><p class="clock">${esc(w.small)}</p></div>`}${odds(e, true)}</div>
    <dl class="facts">${[['Starts', e.tba ? 'Time to be announced' : fmt(e.start, { weekday: 'long', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' })], ['Where', e.venue], ['Main card', e.mainCard && e.mainCard !== e.start ? clock(e.mainCard) : ''], ['Records', S && S.every(s => s.record) ? `${S[0].short} ${S[0].record}, ${S[1].short} ${S[1].record}` : ''], ['Possession', S && S.every(s => s.poss != null) ? `${S[0].short} ${Math.round(S[0].poss)}%, ${S[1].short} ${Math.round(S[1].poss)}%` : ''], ['Goals', (e.goals || []).map(g => `${g.who} ${g.at}${g.kind ? ` (${g.kind})` : ''}`).join(', ')], ['Why watch', e.rating >= WORTH ? e.why.join(', ') : '']].filter(x => x[1]).map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
    ${e.fights ? `<details class="fights" data-key="${esc(e.id)}"${toggled.get(e.id) ? ' open' : ''}><summary>All ${e.fights.length} fights</summary><ol>${e.fights.map(f => `<li><time>${esc(clock(f.at))}</time><span>${esc(f.names)}</span><small>${esc(f.weight)}</small></li>`).join('')}</ol></details>` : ''}`;
}
const pin = p => `<button class="pin" data-pin="${p.code}" data-focus="pin-${p.code}" aria-pressed="${state.pins.includes(p.code)}" aria-label="Show ${esc(p.name)} first on every game" title="Show first on every game"><svg viewBox="0 0 24 24"><path d="m12 3.5 2.7 5.5 6 .9-4.4 4.2 1.1 6-5.4-2.8-5.4 2.8 1.1-6L3.3 9.9l6-.9z"/></svg></button>`;
function detailChannels(e) {
  const every = worldwide(e), all = chanQ ? find(every, chanQ) : every;
  const order = p => (state.pins.includes(p.code) ? state.pins.indexOf(p.code) : 999);
  const on = all.filter(p => p.exact && (!lang || p.ch.some(c => c.lang === lang))).sort((a, b) => order(a) - order(b) || a.name.localeCompare(b.name));
  const langs = [...new Set(every.filter(p => p.exact).flatMap(p => p.ch.map(c => c.lang)).filter(Boolean))].sort();
  const tabs = langs.length > 1 ? `<div class="langs" role="group" aria-label="Commentary language">${['', ...langs].map(l => `<button data-lang="${l}" data-focus="lang-${l}" aria-pressed="${l === lang}">${l || 'All languages'}</button>`).join('')}</div>` : '';
  const rows = on.map(p => `<li>${pin(p)}<span class="flag" aria-hidden="true">${flag(p.code)}</span><span class="pn">${esc(p.name)}</span><span class="pc">${p.ch.filter(c => !lang || c.lang === lang).map(c => `<span class="${chanQ && says(c, chanQ) ? 'hit' : ''}">${esc(c.name)}${c.lang ? ` <i>${esc(c.lang)}</i>` : ''}</span>`).join('')}</span></li>`).join('');
  // Rights holders are grouped by broadcaster, so each one appears once.
  const groups = new Map();
  if (!lang) for (const p of all.filter(p => !p.exact)) for (const c of p.ch) if (!chanQ || says(c, chanQ) || !p.ch.some(x => says(x, chanQ))) { if (!groups.has(c.name)) groups.set(c.name, []); groups.get(c.name).push(p); }
  const rights = [...groups].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0])).map(([name, ps]) => `<li><b class="${chanQ && says({ name }, chanQ) ? 'hit' : ''}">${esc(name)}</b><span>${ps.sort((a, b) => a.name.localeCompare(b.name)).map(p => `<span class="nb"><span aria-hidden="true">${flag(p.code)}</span> ${esc(p.name)}</span>`).join(', ')}</span></li>`).join('');
  if (!every.length) return '<p class="empty">No TV guide lists this game yet. Try the search link below.</p>';
  if (!rows && !rights) return `${tabs}<p class="empty">No country or channel here matches${chanQ ? ` “${esc(chanQ)}”` : ''}.</p>`;
  return `${tabs}${rows ? `<h4>TV channels listing this game</h4><ul class="places">${rows}</ul>` : ''}${rights ? `<h4>Other countries</h4><p class="note">These broadcasters hold the rights to this competition there. We have no TV guide confirming this game, so check their schedule.</p><ul class="rights">${rights}</ul>` : ''}`;
}
function renderDetail() {
  if (!openId) return;
  const e = all().find(x => x.id === openId); if (!e) return;
  put('#g-head', detailHead(e)); put('#g-chans', detailChannels(e));
  $('#g-count').textContent = reach(e) || 'Channels';
  $('#g-find').href = `https://www.google.com/search?q=${encodeURIComponent(`where to watch ${e.sport === 'f1' ? `${e.league} ${e.title}` : e.title} tv channel`)}`;
  $('#g-espn').hidden = !e.link; if (e.link) $('#g-espn').href = e.link;
}

function put(sel, html) {
  const el = $(sel);
  if (el._html === html) return;
  const f = el.contains(document.activeElement) ? document.activeElement.dataset.focus : null;
  el.innerHTML = el._html = html;
  if (f) el.querySelector(`[data-focus="${CSS.escape(f)}"]`)?.focus({ preventScroll: true });
}

let optionsFor = '';
function render() {
  const evs = all();
  const live = evs.filter(e => e.state === 'in').length;
  $('#today').textContent = fmt(now(), { weekday: 'long', month: 'long', day: 'numeric' });
  $('#sum').textContent = evs.length ? `${plural(evs.length, 'game')} in the next 24 hours, ${live ? `${live} live now` : 'none live right now'}` : busy ? 'Loading the schedule' : 'No games found';
  $('#status').textContent = `${loadedAt ? `Updated ${clock(loadedAt)}` : busy ? 'Loading' : 'Not updated yet'}${failed.size && !busy ? '. Some leagues did not load; retrying' : ''}${guidesAt() ? `. TV guides read ${fmt(guidesAt(), { weekday: 'short', hour: 'numeric', minute: '2-digit' })}` : ''}${preview ? `. Preview of ${fmt(at, { dateStyle: 'medium', timeStyle: 'short' })}` : ''}`;
  put('#hero', hero(evs)); put('#tabs', tabs(evs)); put('#guide', guide(evs)); put('#list', sections(evs));
  $('#guide-wrap').hidden = !$('#guide')._html;
  document.querySelectorAll('[data-level]').forEach(b => b.setAttribute('aria-pressed', b.dataset.level === state.level));
  $('#live').setAttribute('aria-pressed', state.live);
  const sig = evs.length + '|' + evs.map(e => e.league).join().length + channelsReady;
  if (sig !== optionsFor) {
    optionsFor = sig;
    const n = new Map();
    for (const e of evs) for (const p of worldwide(e)) { n.set(p.name, (n.get(p.name) || 0) + 1); p.ch.forEach(c => { n.set(c.name, (n.get(c.name) || 0) + 1); if (c.lang) n.set(c.lang, (n.get(c.lang) || 0) + 1); }); }
    $('#channels').innerHTML = [...n].sort((a, b) => b[1] - a[1]).map(([c]) => `<option value="${esc(c)}">`).join('');
  }
  renderDetail();
}

/* ---------- events ---------- */
const save = () => { const { q, channel, ...p } = state; store.set('prefs', p); render(); };
function open(id) { openId = id; chanQ = lang = ''; $('#g-q').value = state.channel && (chanQ = state.channel) ? chanQ : ''; renderDetail(); dlg.showModal(); dlg.scrollTop = 0; }
dlg.addEventListener('close', () => { openId = null; });
dlg.addEventListener('click', ev => { if (ev.target === dlg) dlg.close(); });
document.addEventListener('click', ev => {
  const b = ev.target.closest('button'); if (!b) return;
  const d = b.dataset;
  if (d.open) return open(d.open);
  if (d.lang != null) { lang = d.lang; return renderDetail(); }
  if (d.pin) state.pins = state.pins.includes(d.pin) ? state.pins.filter(c => c !== d.pin) : [d.pin, ...state.pins];
  else if (d.all) { toggled.set(d.all + '+', true); return render(); }
  else if (d.level) state.level = d.level;
  else if (d.sport != null) state.sport = state.sport === d.sport ? '' : d.sport;
  else if (b.id === 'live') state.live = !state.live;
  else if (d.act === 'clear') { Object.assign(state, { level: 'all', sport: '', live: false, q: '', channel: '' }); $('#q').value = $('#channel').value = ''; }
  else if (d.scroll) return $('#guide').scrollBy({ left: d.scroll * $('#guide').clientWidth * 0.7, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  else if (b.id === 'g-close') return dlg.close();
  else if (b.id === 'theme') { const t = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light'; document.documentElement.dataset.theme = t; store.set('theme', t); return; }
  else return;
  save();
});
document.addEventListener('click', ev => { // record only toggles the visitor makes
  const s = ev.target.closest('summary'), k = s?.parentElement.dataset.key; if (!k) return;
  ev.preventDefault(); toggled.set(k, !s.parentElement.open); render();
});
document.addEventListener('error', ev => { if (ev.target.tagName === 'IMG') ev.target.closest('.crest')?.classList.add('none'); }, true);
$('#q').addEventListener('input', ev => { state.q = ev.target.value.trim(); render(); });
$('#channel').addEventListener('input', ev => { state.channel = ev.target.value.trim(); render(); });
$('#g-q').addEventListener('input', ev => { chanQ = ev.target.value.trim(); renderDetail(); });
$('#tz').addEventListener('change', ev => { state.tz = safeTz(ev.target.value); save(); });

const zones = [...new Set([LOCAL, state.tz, 'UTC', ...(Intl.supportedValuesOf?.('timeZone') || [])])];
$('#tz').innerHTML = zones.map(z => `<option value="${esc(z)}"${z === state.tz ? ' selected' : ''}>${esc(z.replaceAll('_', ' '))}${z === LOCAL ? ' (yours)' : ''}</option>`).join('');

const cache = !preview && store.get('cache2', null);
if (cache?.b) { cache.b.forEach(([k, v, t]) => { buckets.set(k, v); if (t) fetched.set(k, t); }); loadedAt = cache.t; }
render();
const channels = () => loadChannels().then(d => { channelsReady = d || 'none'; render(); });
channels(); setInterval(channels, 18e5);
let lastFull = Date.now(), running = refresh(true);
const tick = () => {
  if (document.hidden) return;
  render();
  const full = Date.now() - lastFull > 10 * 6e4;
  running = running.then(() => { if (full) lastFull = Date.now(); return refresh(full); }).catch(console.error);
};
if (!preview) { setInterval(tick, 6e4); document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - loadedAt > 6e4) tick(); }); }
