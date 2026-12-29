// Run: node test/check.mjs   (fetches today's real feeds, then checks the rules)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SOURCES, daysOf, load, parse, inWindow, DAY } from '../js/sources.js';
import { rate, WORTH, MUST } from '../js/rating.js';
const side = (name, o = {}) => ({ name, record: null, rank: null, score: null, ...o });
const ev = o => ({ sport: 'soccer', league: 'English Premier League', leagueKey: 'x', state: 'pre', note: '', channels: [], spread: null, title: '', ...o });
const r = o => rate(ev(o)).rating;
assert(r({ sides: [side('Liverpool'), side('Everton')] }) >= MUST);
assert(r({ sides: [side('Hull City'), side('Leeds United')] }) < WORTH);
assert(r({ league: 'Club Friendly', sides: [side('Santos'), side('América')] }) < WORTH);
const late = { sides: [side('Hull City', { score: 1 }), side('Leeds United', { score: 1 })], state: 'in', period: 2, clock: 4800 };
assert(r(late) > r({ ...late, clock: 600 }));
assert(r({ sport: 'football', leagueKey: 'nfl', league: 'NFL', spread: 1, sides: [side('A', { record: '11-4' }), side('B', { record: '12-3' })] }) >= MUST);
const now = Date.now();
assert(!inWindow({ state: 'pre', start: now + DAY + 6e4 }, now)); assert(!inWindow({ state: 'post', start: now }, now)); assert(!inWindow({ off: true, state: 'pre', start: now + 1 }, now));
assert.deepEqual(parse({}, SOURCES[0]), []);
// Worldwide channels
const data = JSON.parse(readFileSync(new URL('../data/channels.json', import.meta.url)));
globalThis.realFetch = fetch; globalThis.fetch = async f => ({ ok: true, json: async () => (/tv/.test(f) ? { updated: 'x', games: { g1: [['MENA', 'beIN Sports 1', 'Arabic'], ['FR', 'Canal+ Foot', 'French'], ['US', 'USA Network', 'English']] } } : data) });
const { loadChannels, worldwide, find } = await import('../js/channels.js'); await loadChannels(); globalThis.fetch = globalThis.realFetch;
const chans = o => worldwide(ev({ channels: [], ...o }));
const epl = chans({}); assert(epl.length > 80); assert(find(epl, 'sky sports').some(p => p.code === 'GB')); assert(find(epl, 'bein').some(p => p.code === 'MENA'));
assert(chans({ league: 'UEFA Champions League' }).length > 60); assert(chans({ sport: 'f1', league: 'Abu Dhabi Grand Prix' }).length > 50);
assert.equal(chans({ league: "Women's FA Cup" }).length, 0); // never borrows the men's list
assert.equal(chans({ channels: [{ name: 'Peacock' }] })[0].exact, true);
for (const [k, r] of Object.entries(data.rights)) for (const [c, ch] of Object.entries(r)) { assert(data.names[c], c); assert(ch.length && ch.every(x => x.length > 1 && !/[\[\]{}|<>]/.test(x)), `${k} ${c} ${ch}`); }
const g1 = chans({ id: 'g1', channels: [{ name: 'USA Net', local: false }] });
assert.deepEqual(g1.find(p => p.code === 'FR').ch, [{ name: 'Canal+ Foot', lang: 'French' }]); assert(g1.find(p => p.code === 'FR').exact); // a guide listing replaces the rights holder
assert.equal(g1.find(p => p.code === 'US').ch.length, 1); assert.equal(find(g1, 'arabic').length, 1);
const tv = JSON.parse(readFileSync(new URL('../data/tv.json', import.meta.url)));
for (const [id, l] of Object.entries(tv.games)) for (const x of l) assert(x.length === 3 && /^[A-Z]{2,5}$/.test(x[0]) && x[1].length > 1, id);
let bad = 0;
await Promise.all(SOURCES.map(async s => { for (const d of daysOf(s, now)) try {
  const evs = await load(s, d); for (const e of evs) assert(e.id && e.title && Number.isFinite(e.start) && e.rating >= 0 && e.rating <= 100, e.id);
  console.log(s.path, d, evs.length, 'events,', evs.filter(e => inWindow(e, now)).length, 'in window');
} catch (e) { bad++; console.error('FAILED', s.path, d, e.message); } }));
console.log(bad ? `${bad} feeds failed` : 'All good'); process.exit(bad ? 1 : 0);
