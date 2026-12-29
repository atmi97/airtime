// Channels for a game, best evidence first:
// 1. TV guides that list this exact game (data/tv.json) and ESPN's US listing;
// 2. broadcasters that hold the rights to the competition (data/channels.json).
let db = { rights: {}, names: {}, updated: '' }, tv = { games: {}, updated: '' };
const get = async (file, old) => { try { const r = await fetch(file, { cache: 'no-cache' }); return r.ok ? await r.json() : old; } catch { return old; } };
export async function loadChannels() {
  [db, tv] = await Promise.all([get('data/channels.json', db), get('data/tv.json', tv)]);
  return db.updated + tv.updated;
}
export const guidesAt = () => Date.parse(tv.updated) || 0;

// Which list applies to which competition. First match wins.
const RULES = {
  soccer: [
    [/champions league.*women|women.*champions league/i, 'uwcl'], [/women.?s super league/i, 'wsl'],
    [/^liga f$/i, 'ligaf'], [/nwsl/i, 'nwsl'], [/women|femen|femin|féminine|vrouwen|u-?\d\d|ncaa/i, null],
    [/^english premier league|^premier league$/i, 'epl'], [/^efl (championship|league (one|two))/i, 'efl'], [/carabao|^(english )?(efl|league) cup/i, 'eflcup'], [/^(english )?(emirates )?fa cup/i, 'facup'],
    [/^uefa champions league/i, 'ucl'], [/^uefa (europa|conference|europa conference) league/i, 'uel'], [/^(spanish )?la ?liga$/i, 'laliga'], [/^(italian )?serie a$/i, 'seriea'], [/^(french )?ligue 1$/i, 'ligue1'], [/^(german )?bundesliga$/i, 'bundesliga'],
    [/copa del rey/i, 'copadelrey'], [/dfb.?pokal|german cup/i, 'dfbpokal'], [/coppa italia/i, 'coppaitalia'], [/^(spfl|scottish) prem/i, 'spfl'], [/saudi pro/i, 'saudi'], [/s[uü]per lig$/i, 'superlig'],
    [/liga portugal$|primeira liga/i, 'ligaportugal'], [/^a-league men/i, 'aleague'], [/^mls|major league soccer/i, 'mls'], [/^eredivisie/i, 'eredivisie'], [/uefa nations/i, 'nationsleague'], [/^belgian pro/i, 'belgium'], [/greek super/i, 'greece'], [/ekstraklasa/i, 'ekstraklasa'], [/south african prem/i, 'southafrica'], [/^laliga 2|segunda divisi/i, 'laliga2'], [/^indian super/i, 'isl'], [/^2\. bundesliga/i, 'bundesliga2'], [/^austrian bundes/i, 'austria'], [/^argentine (liga|primera divisi)/i, 'argentina'], [/^(english )?national league$/i, 'nationalleague'], [/^(mexican )?liga mx/i, 'ligamx'], [/allsvenskan/i, 'allsvenskan'], [/coupe de france/i, 'coupedefrance'], [/russian prem/i, 'russia'], [/sudamericana/i, 'sudamericana'], [/^caf champions/i, 'caf'], [/concacaf champions/i, 'concacafcup'], [/concacaf nations/i, 'concacafnl'], [/libertadores/i, 'libertadores'], [/brasileir|brazil(ian)? serie a/i, 'brasileirao'],
  ],
  tennis: [[/australian open/i, 'ausopen'], [/roland|french open/i, 'frenchopen'], [/wimbledon/i, 'wimbledon'], [/^us open/i, 'usopen'], [/./, 'atp']],
};
const DIRECT = { nfl: 'nfl', nba: 'nba', wnba: 'wnba', nbl: 'nbl', euroleague: 'euroleague', 'volley-cup': 'cev', ufc: 'ufc', 'college-football': 'ncaaf', 'mens-college-basketball': 'ncaa', 'womens-college-basketball': 'ncaa' };
const keyFor = e => (e.sport === 'f1' ? 'f1' : RULES[e.sport] ? RULES[e.sport].find(r => r[0].test(e.league))?.[1] : DIRECT[e.leagueKey]) || null;

export const flag = c => (c.length === 2 ? String.fromCodePoint(...[...c].map(x => 127397 + x.charCodeAt(0))) : '🌐');
const EXTRA = { US: 'United States', MENA: 'Middle East & North Africa' };
export const placeName = c => db.names[c] || EXTRA[c] || c;

const fold = s => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
const same = s => fold(s).replace(/\b(network|net|usa|tv|hd)\b|[^a-z0-9+]/g, '');
const memo = new WeakMap();
// [{ code, name, ch: [{ name, lang }], exact }]: exact entries list this very game.
export function worldwide(e) {
  const hit = memo.get(e.channels); if (hit?.db === db && hit.tv === tv && hit.league === e.league) return hit.list;
  const by = new Map(), add = (code, name, lang) => {
    if (!by.has(code)) by.set(code, { code, name: placeName(code), ch: [], exact: true });
    const p = by.get(code); if (!p.ch.some(c => same(c.name) === same(name))) p.ch.push({ name, lang });
  };
  for (const c of [...e.channels].sort((a, b) => a.local - b.local)) add('US', c.name, /deportes|universo|telemundo|tudn|univision|unim/i.test(c.name) ? 'Spanish' : 'English');
  for (const [code, name, lang] of tv.games[e.id] || []) add(code, name, lang);
  const list = [...by.values()];
  for (const [code, ch] of Object.entries(db.rights[keyFor(e)] || {})) if (!by.has(code)) list.push({ code, name: placeName(code), ch: ch.map(name => ({ name, lang: '' })), exact: false });
  memo.set(e.channels, { db, tv, league: e.league, list });
  return list;
}
export const brand = n => fold(n).split(/[ \d]/)[0];
export const says = (c, q) => fold(c.name).includes(fold(q)) || (c.lang && fold(c.lang) === fold(q));
export const find = (list, q) => list.filter(p => fold(p.name).includes(fold(q)) || p.ch.some(c => says(c, q)));
