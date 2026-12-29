// Worldwide channels: rights holders per competition, plus the channels ESPN
// lists for the specific game in the US.
let db = { rights: {}, names: {}, updated: '' };
export async function loadChannels() {
  try { const r = await fetch('data/channels.json'); if (r.ok) db = await r.json(); } catch { /* US listings still work */ }
  return db.updated;
}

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
export const placeName = c => db.names[c] || (c === 'US' ? 'United States' : c);

const memo = new WeakMap();
// [{ code, name, ch: [names], exact }] with game-specific listings first.
export function worldwide(e) {
  const hit = memo.get(e.channels); if (hit?.db === db && hit.league === e.league) return hit.list;
  const list = [];
  const us = e.channels.filter(c => !c.local).concat(e.channels.filter(c => c.local)).map(c => c.name);
  if (us.length) list.push({ code: 'US', name: 'United States', ch: us, exact: true });
  for (const [code, ch] of Object.entries(db.rights[keyFor(e)] || {})) if (code !== 'US' || !us.length) list.push({ code, name: placeName(code), ch, exact: false });
  memo.set(e.channels, { db, league: e.league, list });
  return list;
}

const fold = s => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
export const find = (list, q) => { const f = fold(q); return list.filter(p => fold(p.name).includes(f) || p.ch.some(c => fold(c).includes(f))); };
export const says = (name, q) => fold(name).includes(fold(q));
