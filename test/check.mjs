// Run: node test/check.mjs   (fetches today's real feeds, then checks the rules)
import assert from 'node:assert/strict';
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
let bad = 0;
await Promise.all(SOURCES.map(async s => { for (const d of daysOf(s, now)) try {
  const evs = await load(s, d); for (const e of evs) assert(e.id && e.title && Number.isFinite(e.start) && e.rating >= 0 && e.rating <= 100, e.id);
  console.log(s.path, d, evs.length, 'events,', evs.filter(e => inWindow(e, now)).length, 'in window');
} catch (e) { bad++; console.error('FAILED', s.path, d, e.message); } }));
console.log(bad ? `${bad} feeds failed` : 'All good'); process.exit(bad ? 1 : 0);
