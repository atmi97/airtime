// Loads schedules, scores and channels straight from public feeds that allow
// cross-origin reads, so no server or private key is needed. ESPN covers nearly
// everything; EuroLeague and TheSportsDB (international volleyball) fill gaps.
import { rate, baseFor } from './rating.js';

const API = 'https://site.api.espn.com/apis/site/v2/sports/';
export const DAY = 864e5;

export const SPORTS = [
  { id: 'soccer', name: 'Soccer' },
  { id: 'football', name: 'Football' },
  { id: 'basketball', name: 'Basketball' },
  { id: 'volleyball', name: 'Volleyball' },
  { id: 'tennis', name: 'Tennis' },
  { id: 'f1', name: 'Formula 1' },
  { id: 'ufc', name: 'UFC' },
];

const HOUR = 36e5;
// TheSportsDB's free key returns three events per query, so ask league by league.
const VOLLEY = [['5083', 'volley-major'], ['5084', 'volley-major'], ['5612', 'volley-major'], ['5613', 'volley-major'], ['5616', 'volley-cup'], ['4544', 'volley-league'], ['4584', 'volley-league'], ['5619', 'volley-league'], ['4543', 'volley-league'], ['', 'volley-other']];
const VOLLEY_KEY = Object.fromEntries(VOLLEY);

// kind: which reader to use (ESPN if unset). once: one request covers every day.
// ttl: do not ask again sooner than this.
export const SOURCES = [
  { sport: 'soccer', path: 'soccer/all' },
  { sport: 'football', path: 'football/nfl', league: 'NFL' },
  { sport: 'football', path: 'football/college-football', league: 'College football', query: '&groups=80&limit=300' },
  { sport: 'football', path: 'football/cfl', league: 'CFL' },
  { sport: 'football', path: 'football/ufl', league: 'UFL' },
  { sport: 'basketball', path: 'basketball/nba', league: 'NBA' },
  { sport: 'basketball', path: 'basketball/wnba', league: 'WNBA' },
  { sport: 'basketball', path: 'basketball/fiba', league: 'FIBA' },
  { sport: 'basketball', path: 'basketball/nbl', league: 'NBL Australia' },
  { sport: 'basketball', path: 'basketball/mens-college-basketball', league: "Men's college basketball", query: '&groups=50&limit=400' },
  { sport: 'basketball', path: 'basketball/womens-college-basketball', league: "Women's college basketball", query: '&groups=50&limit=400' },
  { sport: 'basketball', path: 'basketball/nba-development', league: 'NBA G League' },
  { sport: 'volleyball', path: 'volleyball/womens-college-volleyball', league: "Women's college volleyball", query: '&limit=300' },
  { sport: 'volleyball', path: 'volleyball/mens-college-volleyball', league: "Men's college volleyball", query: '&limit=300' },
  { sport: 'basketball', path: 'euroleague', league: 'EuroLeague', kind: 'euroleague', once: true, ttl: 5 * 6e4 },
  ...VOLLEY.map(([id]) => ({ sport: 'volleyball', path: `volley/${id || 'any'}`, id, kind: 'sportsdb', ttl: HOUR })),
  { sport: 'tennis', path: 'tennis/atp', once: true },
  { sport: 'tennis', path: 'tennis/wta', once: true },
  { sport: 'f1', path: 'racing/f1' },
  { sport: 'ufc', path: 'mma/ufc' },
];

// Tennis is limited to the slams (flagged "major" by ESPN) and these events.
const BIG_TENNIS = /indian wells|bnp paribas open|miami open|monte.?carlo|madrid open|internazionali|italian open|national bank open|canadian open|cincinnati|shanghai masters|paris masters|china open|wuhan|(atp|wta) finals|davis cup|billie jean king|laver cup|olympic/i;
const CHANNEL_NAMES = { 'USA Net': 'USA Network', Tele: 'Telemundo', CBSSN: 'CBS Sports Network', FS1: 'FS1', TruTV: 'truTV' };
const OFF = /POSTPONED|CANCEL|ABANDONED|FORFEIT|SUSPENDED/;
const SESSIONS = { FP1: 'Practice 1', FP2: 'Practice 2', FP3: 'Practice 3', Qual: 'Qualifying', Race: 'Race', Sprint: 'Sprint', SQ: 'Sprint qualifying', SS: 'Sprint shootout' };

const https = u => (/^https:\/\//.test(u || '') ? u : null);
const num = v => (v == null || v === '' || Number.isNaN(Number(v)) ? null : Number(v));

// ESPN files games under the US Eastern calendar day.
const etDay = ms => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(ms).replaceAll('-', '');
function daysFor(now) {
  // Look back 9 hours so games that started late last night stay on while live.
  return [...new Set([etDay(now - 9 * 36e5), etDay(now), etDay(now + DAY)])];
}

function channels(c) {
  const radio = new Set((c.geoBroadcasts || []).filter(g => /radio/i.test(g.type?.shortName)).map(g => g.media?.shortName));
  const out = new Map();
  for (const b of c.broadcasts || []) for (const n of b.names || []) {
    if (radio.has(n)) continue;
    const name = CHANNEL_NAMES[n] || n;
    if (!out.has(name)) out.set(name, { name, local: b.market === 'home' || b.market === 'away' });
  }
  return [...out.values()].map(c => (/league pass/i.test(c.name) ? { ...c, local: false } : c));
}

function side(c, state) {
  const t = c.team || c.athlete || {};
  const rank = c.curatedRank?.current;
  return {
    name: t.displayName || 'TBD',
    short: t.shortDisplayName || t.shortName || t.displayName || 'TBD',
    abbr: t.abbreviation || '',
    logo: https(t.logo || t.flag?.href), flag: !t.logo && !!t.flag,
    colors: [t.color, t.alternateColor].filter(c => /^[0-9a-f]{6}$/i.test(c || '')),
    form: /^[WDL]{2,6}$/.test(c.form || '') ? c.form : '',
    poss: state === 'in' ? num(c.statistics?.find(s => s.name === 'possessionPct')?.displayValue) : null,
    record: c.records?.[0]?.summary || null,
    rank: rank > 0 && rank < 99 ? rank : null,
    score: state === 'pre' ? null : num(c.score),
    sets: state === 'pre' ? null : c.linescores?.map(l => l.value).filter(v => v != null) || null,
  };
}

function common(e, c, src) {
  const st = (c.status || e.status || {});
  const v = c.venue || e.venues?.[0] || e.venue || {};
  return {
    id: `${src.path}:${c.id || e.id}`, sport: src.sport, src: src.path,
    start: Date.parse(c.date || e.date), tba: c.timeValid === false,
    state: st.type?.state || 'pre', off: OFF.test(st.type?.name || ''),
    detail: st.type?.shortDetail || '', period: st.period || 0, clock: st.clock || 0,
    channels: channels(c),
    venue: [v.fullName || v.displayName, v.address?.city].filter(Boolean).join(', '),
    link: https(e.links?.[0]?.href),
  };
}

// Betting odds as chances, with the bookmaker's margin removed: [first side, draw, second side].
function chances(o, homeFirst) {
  const price = s => { for (const k of ['current', 'close', 'open']) { const v = Number(String(o?.moneyline?.[s]?.[k]?.odds || '').replace('EVEN', '100')); if (v) return v; } return null; };
  const p = v => (v == null ? 0 : v > 0 ? 100 / (v + 100) : -v / (100 - v));
  const h = p(price('home')), a = p(price('away')), d = p(num(o?.drawOdds?.moneyLine));
  if (!h || !a) return null;
  const sum = h + a + d;
  return (homeFirst ? [h, d, a] : [a, d, h]).map(x => Math.round((x / sum) * 100));
}

function parseMatch(e, src) {
  const c = e.competitions?.[0];
  if (!c || (c.competitors || []).length < 2) return [];
  const base = common(e, c, src);
  const home = c.competitors.find(x => x.homeAway === 'home') || c.competitors[0];
  const away = c.competitors.find(x => x !== home);
  const soccer = src.sport === 'soccer';
  // Soccer lists the home side first, US sports the away side.
  const sides = (soccer ? [home, away] : [away, home]).map(x => side(x, base.state));
  const full = soccer ? c.altGameNote || 'Other soccer' : src.league;
  const [league, ...stage] = soccer ? full.split(', ') : [full];
  return [{
    ...base, sides, league: league === 'LALIGA' ? 'LaLiga' : league === 'LALIGA 2' ? 'LaLiga 2' : league,
    leagueKey: soccer ? e.uid?.split('~')[1] || league : src.path.split('/')[1],
    title: sides.map(s => s.name).join(soccer ? ' v ' : ' at '),
    note: soccer ? stage.join(', ') : c.notes?.find(n => n.headline)?.headline || '',
    spread: num(c.odds?.[0]?.spread),
    chance: base.state === 'pre' ? chances(c.odds?.[0], soccer) : null,
    goals: soccer ? (c.details || []).filter(d => d.scoringPlay && !d.shootout).map(d => ({ at: d.clock?.displayValue || '', who: d.athletesInvolved?.[0]?.shortName || d.athletesInvolved?.[0]?.displayName || '', side: d.team?.id === home.id ? 0 : 1, kind: d.ownGoal ? 'own goal' : d.penaltyKick ? 'pen' : '' })) : [],
  }];
}

function parseTennis(e, src) {
  if (!e.major && (!BIG_TENNIS.test(e.name) || /next gen|challenger|125/i.test(e.name))) return [];
  const out = [];
  for (const g of e.groupings || []) for (const c of g.competitions || []) {
    const draw = c.type?.text || g.grouping?.displayName || '';
    const round = c.round?.displayName || '';
    if (/qualifying/i.test(round) || (/doubles/i.test(draw) && !/^final|semi/i.test(round))) continue;
    const base = common(e, c, src);
    const sides = (c.competitors || []).map(x => side({ ...x, athlete: x.athlete || { displayName: x.roster?.displayName } }, base.state));
    if (sides.length < 2 || sides.every(s => s.name === 'TBD')) continue;
    out.push({ ...base, id: `tennis:${c.id}`, sides, major: !!e.major, round, league: e.name, leagueKey: 'tennis', title: sides.map(s => s.name).join(' v '), note: `${draw}, ${round}`, venue: c.venue?.court || base.venue });
  }
  return out;
}

function parseF1(e, src) {
  return (e.competitions || []).map(c => {
    const key = c.type?.abbreviation || '';
    const base = common(e, c, src);
    const leaders = base.state === 'in' ? [...(c.competitors || [])].sort((a, b) => a.order - b.order).slice(0, 3).map(x => x.athlete?.shortName).filter(Boolean) : [];
    return { ...base, league: e.name, leagueKey: key, title: SESSIONS[key] || key || 'Session', note: leaders.join(', '), venue: e.circuit?.fullName || '' };
  });
}

function parseUfc(e, src) {
  const cs = e.competitions || [];
  if (!cs.length) return [];
  const main = cs.at(-1); // ESPN lists the main event last
  const first = cs.reduce((a, b) => (Date.parse(b.date) < Date.parse(a.date) ? b : a));
  const live = cs.some(c => c.status?.type?.state === 'in') || (cs.some(c => c.status?.type?.state === 'post') && cs.some(c => c.status?.type?.state === 'pre'));
  const done = cs.every(c => c.status?.type?.state === 'post');
  const base = common(e, { ...main, date: first.date }, src);
  return [{
    ...base, id: `ufc:${e.id}`, state: live ? 'in' : done ? 'post' : 'pre', detail: live ? 'Card under way' : '',
    league: 'UFC', leagueKey: 'ufc', title: e.name, note: '', mainCard: Date.parse(main.date),
    sides: (main.competitors || []).map(x => ({ ...side(x, 'pre') })).sort((a, b) => (e.name.indexOf(a.name.split(' ').at(-1)) - e.name.indexOf(b.name.split(' ').at(-1)))),
    fights: cs.map(c => ({ at: Date.parse(c.date), weight: c.type?.abbreviation || '', names: (c.competitors || []).map(x => x.athlete?.displayName || 'TBD').join(' v '), state: c.status?.type?.state })).reverse(),
  }];
}

// Neither of the two readers below reports play as it happens, so a game counts
// as under way for its usual length after the start time.
const presumed = (start, over, hours, now) => (over || now > start + hours * HOUR ? 'post' : now >= start ? 'in' : 'pre');
const plain = (name, logo, record, abbr = '', short = name) => ({ name, short, abbr, colors: [], form: '', logo: https(logo), record: record || null, rank: null, score: null, sets: null });

function parseEuroleague(json, src, now) {
  const rec = {};
  for (const g of json.data || []) if (g.played) for (const [us, them] of [[g.local, g.road], [g.road, g.local]]) (rec[us.club.code] ??= [0, 0])[us.score > them.score ? 0 : 1]++;
  return (json.data || []).map(g => {
    const start = Date.parse(g.utcDate), state = presumed(start, g.played, 2.25, now);
    const sides = [g.road, g.local].map(t => plain(t.club.name, t.club.images?.crest, rec[t.club.code]?.join('-'), t.club.tvCode, t.club.abbreviatedName || t.club.name));
    return {
      id: `euroleague:${g.identifier}`, sport: src.sport, src: src.path, start, tba: g.confirmedHour === false, state, off: OFF.test((g.gameStatus || '').toUpperCase()),
      detail: 'In progress', period: 0, clock: 0, channels: [], venue: g.venue?.name || '', link: null, sides, league: src.league, leagueKey: 'euroleague', presumed: true,
      title: sides.map(s => s.name).join(' at '), note: /regular/i.test(g.phaseType?.name) ? g.roundName || '' : g.phaseType?.name || '', spread: null,
    };
  });
}

const STAGE = { 125: 'Quarterfinal', 150: 'Semifinal', 160: 'Playoff', 200: 'Final' };
function parseSportsDb(json, src, now) {
  return (json.events || []).map(e => {
    const start = Date.parse(`${e.strTimestamp || `${e.dateEvent}T00:00:00`}Z`), st = (e.strStatus || '').toUpperCase();
    const sides = [plain(e.strHomeTeam, e.strHomeTeamBadge), plain(e.strAwayTeam, e.strAwayTeamBadge)];
    return {
      id: `sportsdb:${e.idEvent}`, sport: src.sport, src: src.path, start, tba: !e.strTimestamp, state: presumed(start, /^(FT|AET|AW|AWD|WO)$/.test(st), 2.25, now),
      off: e.strPostponed === 'yes' || /^(PST|POSTP|CANC|ABD|INTR)/.test(st), detail: 'In progress', period: 0, clock: 0, channels: [], venue: [e.strVenue, e.strCity].filter(Boolean).join(', '), link: null,
      sides, league: (e.strLeague || 'Volleyball').replace('Mens', "Men's").replace('Womens', "Women's"), leagueKey: VOLLEY_KEY[e.idLeague] || 'volley-other', presumed: true,
      title: sides.map(s => s.name).join(' v '), note: STAGE[e.intRound] || '', spread: null,
    };
  });
}

const finish = ev => ({ ...ev, ...rate(ev), tier: ev.sport === 'tennis' ? (ev.major ? 60 : 45) : baseFor(ev) });

export function parse(json, src, now = Date.now()) {
  if (src.kind) return { euroleague: parseEuroleague, sportsdb: parseSportsDb }[src.kind](json, src, now).filter(e => Number.isFinite(e.start) && Math.abs(e.start - now) < 3 * DAY).map(finish);
  const fn = { tennis: parseTennis, f1: parseF1, ufc: parseUfc }[src.sport] || parseMatch;
  const out = [];
  for (const e of json.events || []) {
    try {
      for (const ev of fn(e, src)) if (Number.isFinite(ev.start)) out.push(finish(ev));
    } catch (err) { console.warn('Skipped an event', src.path, err); }
  }
  return out;
}

function urlFor(src, day, now) {
  if (src.kind === 'sportsdb') return `https://www.thesportsdb.com/api/v1/json/123/eventsday.php?d=${day}&s=Volleyball${src.id ? `&l=${src.id}` : ''}`;
  if (src.kind === 'euroleague') {
    const d = new Date(now), y = d.getUTCFullYear() - (d.getUTCMonth() < 6 ? 1 : 0); // seasons start in autumn
    return `https://api-live.euroleague.net/v2/competitions/E/seasons/E${y}/games`;
  }
  return `${API}${src.path}/scoreboard?${day ? `dates=${day}` : ''}${src.query || ''}`;
}

// The days a source must be asked about to cover the window.
export function daysOf(src, now) {
  if (src.kind === 'sportsdb') return [...new Set([now - 2 * HOUR, now, now + DAY].map(t => new Date(t).toISOString().slice(0, 10)))];
  return src.once ? [etDay(now)] : daysFor(now);
}

export async function load(src, day, now = Date.now()) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 20000);
  try {
    const r = await fetch(urlFor(src, day, now), { signal: ctl.signal });
    if (!r.ok) throw new Error(`${src.path} answered ${r.status}`);
    return parse(await r.json(), src, now);
  } finally { clearTimeout(timer); }
}

// Re-derive the presumed state as time passes, without another request.
export const current = (e, now) => (e.presumed ? { ...e, state: presumed(e.start, e.state === 'post', 2.25, now) } : e);

// Live now, or starting inside the next 24 hours.
export const inWindow = (ev, now) => !ev.off && ev.state !== 'post' && (ev.state === 'in' ? ev.start > now - DAY : ev.start >= now - 3 * 36e5 && ev.start <= now + DAY);
