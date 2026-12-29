// Builds data/tv.json: the actual TV channels listing each game, by country.
// Compares the schedule with public TV guides from github.com/worldwide-tv-logos/epg.
// Usage: node scripts/build-tv.mjs [folder for downloaded guides]
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { SOURCES, daysOf, load } from '../js/sources.js';

const HOUR = 36e5, MIN = 6e4, AHEAD = 32 * HOUR;
const COUNTRIES = 'uk ie fr de at ch be nl es it pt pl qa tr gr cy ro rs hr ba bg hu cz sk al il ua ru no se dk fi is ee lv lt us ca mx br ar cl co pe uy ec ve cr au nz in jp kr cn hk sg my th id ph vn za ng ma tn dz eg sa ae'.split(' ');
const BASE = 'https://github.com/worldwide-tv-logos/epg/releases/download';
const cache = process.argv[2]; if (cache) mkdirSync(cache, { recursive: true });

/* ---------- names ---------- */
// One spelling for places and clubs that guides translate.
const SAME = [['munich', 'munchen', 'muenchen', 'monaco di baviera', 'bayern'], ['cologne', 'koln', 'koeln', 'colonia'], ['lisbon', 'lissabon', 'lisbonne', 'lisboa', 'lisbona'], ['sevilla', 'seville', 'siviglia', 'sewilla'], ['milan', 'ac milan', 'milano'], ['inter', 'internazionale', 'inter milan', 'inter mailand', 'inter mediolan'], ['roma', 'rome', 'rzym'], ['napoli', 'naples', 'neapel'], ['torino', 'turin'], ['juventus', 'juve'], ['marseille', 'marsella', 'marsiglia', 'marsylia', 'om'], ['psg', 'paris saint germain', 'paris sg', 'paris st germain'], ['barcelona', 'barcelone', 'barcellona', 'barca'], ['atletico madrid', 'atletico', 'atl madrid'], ['athletic club', 'athletic bilbao', 'bilbao'], ['man city', 'manchester city', 'mancity'], ['man united', 'manchester united', 'man utd', 'manchester utd'], ['tottenham', 'tottenham hotspur', 'spurs'], ['wolves', 'wolverhampton'], ['sporting cp', 'sporting clube de portugal', 'sporting lissabon', 'sporting portugal', 'scp', 'sporting'], ['benfica', 'slb'], ['porto', 'fcp'], ['monchengladbach', 'gladbach', 'moenchengladbach'], ['red star', 'crvena zvezda', 'etoile rouge', 'roter stern', 'stella rossa'], ['olympiacos', 'olympiakos', 'olimpiacos', 'olympiacos piraeus'], ['copenhagen', 'kobenhavn', 'copenhague', 'kopenhagen'], ['prague', 'praha', 'prag', 'praga'], ['bruges', 'brugge'], ['leverkusen', 'leverkusen'], ['al ahly', 'al ahli'], ['west brom', 'west bromwich'], ['qpr', 'queens park rangers'], ['sheffield utd', 'sheffield united'], ['nottm forest', 'nottingham forest', 'nottingham'], ['zalgiris', 'zalgiris kaunas'], ['efes', 'anadolu efes'], ['maccabi', 'maccabi tel aviv'], ['vitoria', 'baskonia'], ['olimpia', 'olimpia milano', 'ea7'], ['asvel', 'villeurbanne', 'ldlc asvel'],
  ['germany', 'deutschland', 'allemagne', 'alemania', 'germania', 'alemanha', 'duitsland', 'niemcy'], ['france', 'frankreich', 'francia', 'franca', 'frankrijk', 'francja'], ['spain', 'spanien', 'espagne', 'espana', 'spagna', 'espanha', 'spanje', 'hiszpania'], ['italy', 'italien', 'italie', 'italia', 'wlochy'], ['england', 'angleterre', 'inglaterra', 'inghilterra', 'engeland', 'anglia'], ['netherlands', 'niederlande', 'pays bas', 'paises bajos', 'paesi bassi', 'nederland', 'holanda', 'holandia'], ['portugal', 'portogallo', 'portugalia'], ['belgium', 'belgien', 'belgique', 'belgica', 'belgio', 'belgie', 'belgia'], ['brazil', 'brasilien', 'bresil', 'brasil', 'brasile', 'brazylia'], ['argentina', 'argentinien', 'argentine', 'argentinie', 'argentyna'], ['croatia', 'kroatien', 'croatie', 'croacia', 'croazia', 'kroatie', 'chorwacja'], ['poland', 'polen', 'pologne', 'polonia', 'polska'], ['switzerland', 'schweiz', 'suisse', 'suiza', 'svizzera', 'suica', 'zwitserland', 'szwajcaria'], ['turkey', 'turkiye', 'turkei', 'turquie', 'turquia', 'turchia', 'turkije', 'turcja'], ['morocco', 'marokko', 'maroc', 'marruecos', 'marocco', 'marrocos'], ['japan', 'japon', 'giappone', 'japao', 'japonia'], ['united states', 'usa', 'etats unis', 'estados unidos', 'stati uniti']];
const plain = s => ` ${(s || '').toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/ł/g, 'l').replace(/ø/g, 'o').replace(/ß/g, 'ss').replace(/&/g, ' and ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `;
const DULL = new Set('fc afc cf sc ac as ss us sv vfb vfl tsv fk nk bk if ff cd ud rcd rc og ogc osc sl bsc calcio club clube de del la le los las the and city united town county rovers wanderers athletic albion hotspur real sporting racing union deportivo atletico women men university state st saint san new north south east west northern southern eastern western central al bc kk basket basketball volley volleyball'.split(' '));
const AFTER = 'state|st|tech|a and m|am|southern|valley|christian|atlantic|international|poly|city|commerce|wesleyan|baptist|women|corpus christi|rio grande|san antonio|arlington|dallas|pan american|greensboro|charlotte|asheville|wilmington|omaha|kansas city';
const BEFORE = 'north|south|east|west|northern|southern|eastern|western|central|middle|new|old|texas|san diego|miami|boston|grand|se|sw|ne|nw';
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function patterns(side, college) {
  const full = plain(side.name).trim(), short = plain(side.short).trim().replace(/ st$/, ' state'), out = new Set([full]);
  if (short.length > 3) out.add(short);
  for (const group of SAME) if (group.some(g => g === short || g === full || (!DULL.has(g) && g.length > 4 && ` ${full} `.includes(` ${g} `)))) group.forEach(g => out.add(g));
  if (college) return [...out].map(p => new RegExp(`(?<! (?:${BEFORE})) ${esc(p)} (?!(?:${AFTER}) )`));
  for (const w of full.split(' ')) if (w.length > 3 && !DULL.has(w)) out.add(w);
  return [...out].map(p => new RegExp(` ${esc(p)} `));
}

/* ---------- guides ---------- */
const now = Date.parse(process.env.AT || '') || Date.now(), past = !!process.env.AT; // AT replays an earlier day, for testing
const days = []; for (let t = now - 3 * HOUR; t < now + AHEAD + 24 * HOUR; t += 24 * HOUR) { const d = new Date(Math.min(t, now + AHEAD)).toISOString().slice(0, 10); if (!days.includes(d)) days.push(d); }
async function guide(country, day) {
  const file = cache && `${cache}/${country}-${day}.json.gz`;
  let buf = file && existsSync(file) ? readFileSync(file) : null;
  for (let i = 0; !buf && i < 3; i++) try {
    const r = await fetch(`${BASE}/${day}/${country}.json.gz`, { signal: AbortSignal.timeout(60000) });
    if (r.status === 404) return []; // no guide for this country
    if (!r.ok) throw new Error(r.status);
    buf = Buffer.from(await r.arrayBuffer()); if (file) writeFileSync(file, buf);
  } catch (e) { if (i === 2) { console.warn('guide failed', country, day, e.message); return null; } await new Promise(s => setTimeout(s, 2000 * (i + 1))); }
  try { return JSON.parse(gunzipSync(buf)).channels || []; } catch { return null; }
}

const CODE = { uk: 'GB', qa: 'MENA' };
const LANG = { uk: 'English', ie: 'English', us: 'English', ca: 'English', au: 'English', nz: 'English', in: 'English', za: 'English', ng: 'English', sg: 'English', ph: 'English', fr: 'French', de: 'German', at: 'German', ch: 'German', be: 'Dutch', nl: 'Dutch', es: 'Spanish', mx: 'Spanish', ar: 'Spanish', cl: 'Spanish', co: 'Spanish', pe: 'Spanish', uy: 'Spanish', ec: 'Spanish', ve: 'Spanish', cr: 'Spanish', it: 'Italian', pt: 'Portuguese', br: 'Portuguese', pl: 'Polish', qa: 'Arabic', ma: 'Arabic', tn: 'Arabic', dz: 'Arabic', eg: 'Arabic', sa: 'Arabic', ae: 'Arabic', iq: 'Arabic', tr: 'Turkish', gr: 'Greek', cy: 'Greek', ro: 'Romanian', rs: 'Serbian', hr: 'Croatian', ba: 'Bosnian', bg: 'Bulgarian', hu: 'Hungarian', cz: 'Czech', sk: 'Slovak', al: 'Albanian', il: 'Hebrew', ua: 'Ukrainian', ru: 'Russian', no: 'Norwegian', se: 'Swedish', dk: 'Danish', fi: 'Finnish', is: 'Icelandic', ee: 'Estonian', lv: 'Latvian', lt: 'Lithuanian', jp: 'Japanese', kr: 'Korean', cn: 'Chinese', hk: 'Cantonese', my: 'Malay', th: 'Thai', id: 'Indonesian', vn: 'Vietnamese' };
function language(c, name) {
  if (/\benglish\b/i.test(name)) return 'English';
  if (/\bFR\b|french|\bF$/.test(name) || (c === 'ca' && /^(RDS|TVA|Noovo|ICI)/.test(name)) || (c === 'ch' && /^(RTS|Canal)/.test(name)) || (c === 'be' && /^(RTBF|La Une|Tipik|RTL|Club RTL)/i.test(name))) return 'French';
  if (c === 'ch' && (/^RSI/.test(name) || /\bI$/.test(name))) return 'Italian';
  if (c === 'us' && /universo|telemundo|tudn|unimas|univision|unim[aá]s|deportes|telexitos|espa[nñ]ol|galavisi/i.test(name)) return 'Spanish';
  return LANG[c] || '';
}
const tidy = n => n.replace(/^10 (Adelaide|Brisbane|Hobart|Melbourne|Perth|Sydney)$/, 'Network 10').replace(/^(RTL|SAT\.1|7|9|7mate) (Hessen|Nord|NRW|Bayern|HH SH|NDS HB|HB NDS|FFM|West|Adelaide|Brisbane|Hobart|Melbourne|Perth|Sydney)$/i, '$1').replace(/\s+(HD|FHD|UHD|HEVC|4K|ROI|HD HEVC)\b/g, '').replace(/\s+(France|Spain|Portugal|Germany|Italy|Netherlands|Poland|Austria|Switzerland|Belgium|Brazil|UK|Canada|Australia|New Zealand|Ireland)$/, '').replace(/ (Sports|Network) USA$/i, ' $1').replace(/^blue Sport/i, 'blue Sport').replace(/ Live( [DFI])?$/, '$1').trim();
const LOCAL = /\b[KW][A-Z]{2,3}(-[A-Z]{2}\d?|\d*)?$|\b[KW][A-Z]{2,3}-(LD|CD|TV|DT)|\b(West|East|Pacific)$|\bNEWS\b|\b(4K|UHD)\b|League Pass|Ayozat|LFCTV|MUTV|Overflow/;

/* ---------- matching ---------- */
const NOT_LIVE = /highlight|classic|preview|review|next game|resumo|summary|zusammenfassung|vorbericht|antevis|condensed|goal rush|throwback|rewind|\bhls\b|r[ée]sum[ée]|r[ée]trospect|magazin|sintesi|samenvatting|skr[oó]t|repetici[oó]n|rediffusion|wiederholung|^VT\b|\bdiferido\b|replay|re-?live|konferenz|compacto|\bRPT\b|post ?game|pre ?game|esports|e-?serie|radio|relato\b|matchday live|pr[oó]ximo partido|multiplex|countdown|al t[eé]rmino/i;
const LENGTH = { soccer: 80, football: 120, basketball: 80, volleyball: 60, tennis: 45, f1: 40, ufc: 60 };
const TENNIS = [[/australian open/i, /australian open|open d australie|abierto de australia|open de australia/], [/roland|french open/i, /roland garros|french open/], [/wimbledon/i, /wimbledon/], [/us open/i, /us open/]];
const WOMEN = / (women|womens|frauen|femenin[oa]|feminin[oa]?|feminines?|femminile|vrouwen|damen|kobiet|wsl|w) /;
const YOUTH = / (u ?1[5-9]|u ?2[0-3]|sub ?\d\d|youth|primavera|reserve[s]?) /;
const OTHER = { soccer: / (basket\w*|basquete\w*|baloncesto|koszykowka|handball|handebol|hockey|futsal|volley\w*|voleibol|rugby|cricket) /, basketball: / (football|fussball|futbol|futebol|calcio|voetbal|handball|hockey|volley\w*|voleibol|futsal) /, volleyball: / (basket\w*|basquete\w*|football|fussball|futbol|calcio|handball|hockey|futsal|soccer) /, football: / (soccer|basket\w*|volleyball|hockey|baseball) / };

function matcher(e) {
  const start = e.start, need = LENGTH[e.sport] * MIN;
  const inTime = (s, t) => s >= start - 100 * MIN && s <= start + 20 * MIN && t >= start + need;
  if (e.sides && e.sport !== 'tennis' && e.sport !== 'ufc') {
    const [a, b] = e.sides.map(s => patterns(s, /college|ncaa/i.test(e.league))), women = WOMEN.test(plain(`${e.league} ${e.title}`)) || /wnba|super league w|liga f\b|nwsl/i.test(e.league), youth = YOUTH.test(plain(`${e.league} ${e.title}`));
    return (s, t, head, all) => {
      if (!inTime(s, t)) return false;
      // The names must be in the title or subtitle; the description only settles the sport.
      const A = a.map(r => head.match(r)).filter(Boolean), B = b.map(r => head.match(r)).filter(Boolean);
      if (!A.some(x => B.some(y => x.index !== y.index))) return false;
      if (OTHER[e.sport]?.test(head) || (e.sport !== 'football' && OTHER[e.sport]?.test(all.cats))) return false;
      return WOMEN.test(head) === women || (women && WOMEN.test(all.text)) ? YOUTH.test(head) === youth : false;
    };
  }
  if (e.sport === 'f1') return (s, t, head) => inTime(s, t) && / (formula 1|formel 1|formule 1|formuła 1|f1) /.test(head) && !/ (f2|f3|academy|formula 2|formula 3) /.test(head);
  if (e.sport === 'ufc') {
    const num = e.title.match(/UFC (\d+)/)?.[1], names = (e.sides || []).map(x => plain(x.name).trim().split(' ').at(-1));
    return (s, t, head) => s >= start - 60 * MIN && s <= (e.mainCard || start) + 30 * MIN && t >= start + 60 * MIN && / ufc /.test(head) && (num ? head.includes(` ${num} `) : names.some(x => head.includes(` ${x} `)));
  }
  const slam = TENNIS.find(x => x[0].test(e.league))?.[1];
  return (s, t, head) => !!slam && s <= start + 20 * MIN && t >= start + need && slam.test(head);
}

/* ---------- run ---------- */
const events = [];
let failed = 0;
await Promise.all(SOURCES.map(async src => { for (const d of daysOf(src, now)) try { events.push(...await load(src, d)); } catch { failed++; } }));
const wanted = [...new Map(events.filter(e => !e.off && !e.tba && (past || e.state !== 'post') && e.start > now - 4 * HOUR && e.start < now + AHEAD).map(e => [e.id, e])).values()].map(e => ({ e, test: matcher(e), hits: new Map() }));
if (!wanted.length || failed > SOURCES.length / 2) throw new Error('No schedule; keeping the current file');

let read = 0, listed = 0;
const jobs = COUNTRIES.flatMap(c => days.map(d => [c, d]));
await Promise.all(Array.from({ length: 6 }, async () => { for (let j; (j = jobs.shift());) {
  const [c, d] = j, channels = await guide(c, d); if (!channels?.length) continue; read++;
  for (const ch of channels) {
    if (LOCAL.test(ch.name)) continue;
    const seen = ch.programmes;
    for (let i = 0; i < seen.length; i++) {
      const p = seen[i], s = Date.parse(p.start), t = Date.parse(p.stop || seen[i + 1]?.start || '') || s + 2 * HOUR;
      if (t < now - HOUR || p.previously_shown || t - s < 40 * MIN) continue;
      const raw = `${p.title || ''} | ${p.subtitle || ''}`; if (NOT_LIVE.test(raw)) continue;
      const head = plain(raw), all = { text: plain(`${raw} ${p.desc || ''}`), cats: plain((p.categories || []).join(' ')) };
      for (const w of wanted) if (w.test(s, t, head, all)) { const name = tidy(ch.name), code = CODE[c] || c.toUpperCase(), key = `${code}|${name.toLowerCase()}`; if (!w.hits.has(key)) { w.hits.set(key, [code, name, language(c, ch.name)]); listed++; } if (process.env.SHOW) console.log(w.e.title, '=>', c, ch.name, '|', raw.slice(0, 90)); }
    }
  }
} }));
if (read < 15) throw new Error(`Only ${read} guides loaded; keeping the current file`);
const natural = (a, b) => a[0].localeCompare(b[0]) || a[1].localeCompare(b[1], 'en', { numeric: true });
const games = Object.fromEntries(wanted.filter(w => w.hits.size).map(w => [w.e.id, [...w.hits.values()].filter(([c, n], _, all) => n !== 'Sky Sport' || !all.some(x => x[0] === c && /^Sky Sport ./.test(x[1]))).sort(natural)]).sort((a, b) => a[0].localeCompare(b[0])));
if (!past) writeFileSync(new URL('../data/tv.json', import.meta.url), JSON.stringify({ updated: new Date().toISOString(), games }));
console.log(`${wanted.length} games, ${Object.keys(games).length} with TV listings, ${listed} listings from ${read} guides, ${failed} feeds failed`);
if (process.env.MISS) for (const w of wanted.filter(w => w.hits.size < 3 && w.e.rating >= 40)) console.log('few:', w.e.league, '|', w.e.title, w.hits.size);
