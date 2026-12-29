// Builds data/channels.json: who holds the rights to each competition, by country.
// Reads Wikipedia's broadcaster tables, then adds scripts/channels-manual.json.
// Usage: node scripts/build-channels.mjs [folder of saved API answers]
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { section, extract, SEASON, nameOf } from './wikitable.mjs';

const UEFA = 'List of UEFA Champions League, Europa League, Conference League, and Super Cup broadcasters';
const INTL = 'International broadcasters';
// key: [page, path of headings]
const PAGES = {
  epl: ['List of Premier League overseas broadcasters', [SEASON]],
  ucl: [UEFA, ['List of broadcasters', 'UEFA Champions League', SEASON]],
  uwcl: [UEFA, ['List of broadcasters', "Women's competition"]],
  laliga: ['List of La Liga broadcasters', [INTL]],
  seriea: ['List of Serie A broadcasters', [INTL]],
  ligue1: ['Ligue 1', [INTL]],
  efl: ['English Football League', [INTL]],
  eflcup: ['EFL Cup', [INTL]],
  facup: ['FA Cup', [INTL]],
  copadelrey: ['Copa del Rey', ['International']],
  dfbpokal: ['DFB-Pokal', ['Media coverage', 'International']],
  coppaitalia: ['Coppa Italia', ['International']],
  spfl: ['Scottish Premiership', ['International']],
  wsl: ["Women's Super League", ['International']],
  saudi: ['Saudi Pro League', ['Broadcasters']],
  aleague: ['A-League Men', ['Current broadcasters']],
  libertadores: ['Copa Libertadores', ['Broadcasting rights']],
  brasileirao: ['Campeonato Brasileiro Série A', ['Media coverage']],
  nfl: ['List of current NFL broadcasters', [INTL]],
  nba: ['List of current NBA broadcasters', [INTL]],
  wnba: ['List of current WNBA broadcasters', [INTL]],
  euroleague: ['EuroLeague', ['Broadcasters']],
  f1: ['List of Formula One broadcasters', [SEASON]],
  ligamx: ['Liga MX', ['Broadcast rights']],
  allsvenskan: ['Allsvenskan', ['Current broadcast rights']],
  coupedefrance: ['Coupe de France', ['Media coverage']],
  russia: ['Russian Premier League', ['Media coverage']],
  sudamericana: ['Copa Sudamericana', ['Broadcasting rights']],
  caf: ['CAF Champions League', ['Broadcast coverage']],
  concacafcup: ['CONCACAF Champions Cup', ['Broadcasting']],
  concacafnl: ['CONCACAF Nations League', ['Broadcasting']],
  ligaf: ['Liga F', ['Media coverage']],
  atp: ['ATP Masters 1000 tournaments', ['Broadcasting rights']],
};

const pages = {};
const keep = json => { for (const p of json.query?.pages || []) if (p.revisions) pages[p.title] = p.revisions[0].slots.main.content; };
const saved = process.argv[2];
if (saved) for (const f of readdirSync(saved).filter(f => /^(big|ext)\d*\.json$/.test(f))) keep(JSON.parse(readFileSync(`${saved}/${f}`)));
else {
  const titles = [...new Set(Object.values(PAGES).map(p => p[0]))];
  for (let i = 0; i < titles.length; i += 15) {
    const body = new URLSearchParams({ format: 'json', formatversion: '2', action: 'query', redirects: '1', prop: 'revisions', rvprop: 'content', rvslots: 'main', titles: titles.slice(i, i + 15).join('|') });
    let ok = false;
    for (let n = 1; n <= 6 && !ok; n++) {
      const r = await fetch('https://en.wikipedia.org/w/api.php', { method: 'POST', body, headers: { 'User-Agent': 'airtime-dashboard/1.0 (static sports schedule)' } });
      if (r.ok) { keep(await r.json()); ok = true; } else await new Promise(s => setTimeout(s, 1000 * ((+r.headers.get('retry-after') || 5) + 5 * n)));
    }
    if (!ok) throw new Error('Wikipedia did not answer; keeping the current file');
  }
}

const file = new URL('../data/channels.json', import.meta.url);
const old = existsSync(file) ? JSON.parse(readFileSync(file)).rights : {};
const manual = JSON.parse(readFileSync(new URL('./channels-manual.json', import.meta.url)));
const rights = {}, names = {};
for (const key of new Set([...Object.keys(PAGES), ...Object.keys(manual)])) {
  const got = {};
  if (PAGES[key]) {
    const [page, path] = PAGES[key], text = pages[page] && section(pages[page], path);
    for (const r of text ? extract(text) : []) { got[r.code] = r.ch; names[r.code] = r.name; }
    // A page that was restructured or vandalised must not wipe good data.
    const was = Object.keys(old[key] || {}).length;
    if (Object.keys(got).length < was * 0.6) { console.warn(`${key}: only ${Object.keys(got).length} of ${was} places found, keeping the previous list`); rights[key] = old[key]; continue; }
  }
  for (const [places, ch] of Object.entries(manual[key] || {})) for (const c of places.split(' ')) got[c] = [...new Set([...ch, ...(got[c] || [])])];
  rights[key] = got;
}
const old2 = existsSync(file) ? JSON.parse(readFileSync(file)) : {};
for (const r of Object.values(rights)) for (const c of Object.keys(r)) names[c] ??= old2.names?.[c] || (c.length === 2 ? nameOf(c) : c);
const same = JSON.stringify(old) === JSON.stringify(rights);
if (!same) writeFileSync(file, JSON.stringify({ updated: new Date().toISOString().slice(0, 10), names, rights }));
for (const [k, r] of Object.entries(rights)) console.log(k.padEnd(13), String(Object.keys(r).length).padStart(3), 'places', new Set(Object.values(r).flat()).size, 'channels');
console.log(same ? 'No change' : 'Wrote data/channels.json');
