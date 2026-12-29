// "Worth watching" rating: plain rules, no AI, runs in the visitor's browser.
// Each event gets 0-100 plus the reasons behind it. Tune anything here.

export const WORTH = 50;
export const MUST = 72;

// Starting score by competition name. First match wins.
const SOCCER = [
  [/women|femen|femin|féminine|liga f\b|première ligue/i, 16, [[/champions league|world cup|euro/i, 45], [/super league|nwsl/i, 24]]],
  [/u-?(17|19|20|21|23)\b|under-/i, 12],
  [/friendl/i, 4, [[/international/i, 20]]],
  [/world cup(?!.*qual)/i, 66],
  [/uefa champions league(?!.*qual)/i, 50],
  [/uefa euro|european championship|copa am[eé]rica/i, 60],
  [/nations cup|asian cup|gold cup/i, 42],
  [/world cup.*qual|qualif/i, 32],
  [/nations league/i, 40],
  [/europa league/i, 36], [/conference league/i, 28],
  [/libertadores/i, 38], [/club world cup/i, 46], [/intercontinental/i, 34],
  [/^english premier league/i, 40], [/^la ?liga(?! ?2)/i, 34], [/^serie a\b/i, 34], [/^bundesliga/i, 34], [/^ligue 1/i, 28],
  [/fa cup|carabao|copa del rey|coppa italia|dfb|super ?cup|supercopa/i, 28],
  [/mls|major league soccer|liga mx|brasileir|brazilian serie a|argentin/i, 24],
  [/liga portugal|eredivisie|spfl premiership|scottish prem|super lig|belgian pro|saudi pro|championship$/i, 22],
];
const OTHER = {
  nfl: 48, 'college-football': 28, cfl: 25, ufl: 18,
  nba: 28, wnba: 28, 'mens-college-basketball': 10, 'womens-college-basketball': 9, 'nba-development': 4, nbl: 14, fiba: 38, euroleague: 34,
  'womens-college-volleyball': 26, 'mens-college-volleyball': 22, 'volley-major': 44, 'volley-cup': 38, 'volley-league': 30, 'volley-other': 20,
};
const BIG_CLUBS = new Set(['Arsenal', 'Chelsea', 'Liverpool', 'Manchester City', 'Manchester United', 'Tottenham Hotspur', 'Real Madrid', 'Barcelona', 'Atlético Madrid', 'Bayern Munich', 'Borussia Dortmund', 'Juventus', 'Internazionale', 'AC Milan', 'Napoli', 'AS Roma', 'Paris Saint-Germain', 'Marseille', 'Benfica', 'Sporting CP', 'FC Porto', 'Ajax Amsterdam', 'Ajax', 'PSV Eindhoven', 'Feyenoord Rotterdam', 'Celtic', 'Rangers', 'Galatasaray', 'Fenerbahce', 'Fenerbahçe', 'Boca Juniors', 'River Plate', 'Flamengo', 'Palmeiras', 'América', 'Guadalajara', 'Inter Miami CF', 'Brazil', 'Argentina', 'France', 'England', 'Spain', 'Germany', 'Portugal', 'Italy', 'Netherlands']);
const RIVALS = [
  ['Real Madrid', 'Barcelona'], ['Real Madrid', 'Atlético Madrid'], ['Liverpool', 'Manchester United'], ['Liverpool', 'Everton'], ['Manchester City', 'Manchester United'], ['Arsenal', 'Tottenham Hotspur'], ['Arsenal', 'Chelsea'], ['Internazionale', 'AC Milan'], ['Internazionale', 'Juventus'], ['AS Roma', 'Lazio'], ['Celtic', 'Rangers'], ['Benfica', 'Sporting CP'], ['Benfica', 'FC Porto'], ['Sporting CP', 'FC Porto'], ['Bayern Munich', 'Borussia Dortmund'], ['Borussia Dortmund', 'Schalke 04'], ['Paris Saint-Germain', 'Marseille'], ['Galatasaray', 'Fenerbahce'], ['Galatasaray', 'Fenerbahçe'], ['Boca Juniors', 'River Plate'], ['Flamengo', 'Fluminense'], ['América', 'Guadalajara'], ['Sevilla', 'Real Betis'], ['Newcastle United', 'Sunderland'],
  ['Los Angeles Lakers', 'Boston Celtics'], ['Golden State Warriors', 'Los Angeles Lakers'], ['New York Knicks', 'Boston Celtics'], ['Green Bay Packers', 'Chicago Bears'], ['Dallas Cowboys', 'Philadelphia Eagles'], ['Pittsburgh Steelers', 'Baltimore Ravens'], ['Kansas City Chiefs', 'Buffalo Bills'], ['Michigan Wolverines', 'Ohio State Buckeyes'], ['Duke Blue Devils', 'North Carolina Tar Heels'], ['Alabama Crimson Tide', 'Auburn Tigers'],
];
const KNOCKOUT = [[/semi-?final/i, 14, 'Semifinal'], [/quarter-?final/i, 10, 'Quarterfinal'], [/\bfinals?\b/i, 18, 'Final'], [/playoff|play-off/i, 12, 'Playoffs']];
const NATIONAL_TV = /^(ABC|NBC|CBS|FOX|ESPN|TNT|Prime Video|Netflix|USA Network)$/;

export function baseFor(ev) {
  if (ev.sport !== 'soccer') return OTHER[ev.leagueKey] ?? 15;
  for (const [re, base, sub] of SOCCER) {
    if (!re.test(ev.league)) continue;
    for (const [r2, b2] of sub || []) if (r2.test(ev.league)) return b2;
    return base;
  }
  return 12;
}

// Win rate 0..1 from a record. Soccer records read W-D-L, the rest W-L(-T).
function strength(record, soccer) {
  const n = (record || '').split('-').map(Number);
  if (n.length < 2 || n.some(Number.isNaN)) return null;
  const games = n.reduce((a, b) => a + b, 0);
  if (games < 5) return null;
  if (soccer) return n.length === 3 ? (3 * n[0] + n[1]) / (3 * games) : null;
  return (n[0] + (n[2] || 0) / 2) / games;
}

function rateMatch(ev) {
  const why = [];
  let s = baseFor(ev);
  const [a, b] = ev.sides;
  const soccer = ev.sport === 'soccer';
  const minor = s < 20;
  const text = `${ev.league} ${ev.note || ''}`;

  if (ev.sport === 'football' && /playoff|national championship/i.test(ev.note || '')) { s += 40; why.push('College Football Playoff'); }
  else if (/bowl/i.test(ev.note || '')) { s += 20; why.push(ev.note); }
  else for (const [re, pts, label] of KNOCKOUT) if (re.test(text)) { s += minor ? pts / 2 : pts; why.push(label); break; }

  if (a.rank && b.rank) { s += 40 + (Math.max(a.rank, b.rank) <= 10 ? 12 : 0); why.push(`No. ${a.rank} v No. ${b.rank}`); }
  else if (a.rank || b.rank) { const r = a.rank || b.rank; s += r <= 10 ? 12 : 7; why.push(`No. ${r} in action`); }

  if (RIVALS.some(([x, y]) => (a.name === x && b.name === y) || (a.name === y && b.name === x))) { s += 22; why.push('Classic rivalry'); }
  if (soccer && !minor) {
    const big = [a, b].filter(t => BIG_CLUBS.has(t.name));
    if (big.length === 2) { s += 24; why.push('Two heavyweights'); }
    else if (big.length) { s += 11; why.push('Big club in action'); }
  }

  const sa = strength(a.record, soccer), sb = strength(b.record, soccer);
  const college = /college/.test(ev.leagueKey);
  if (sa != null && sb != null && !minor && !college) {
    if (Math.min(sa, sb) >= (soccer ? 0.52 : 0.56)) { s += 18; why.push('Both teams in strong form'); }
    else if (Math.max(sa, sb) < 0.4) s -= 8;
  }
  if (ev.spread != null && !minor) {
    const gap = Math.abs(ev.spread);
    if (gap <= 3.5) { s += 7; why.push('Tight odds'); }
    else if (gap >= 14) s -= 6;
  }
  if (!soccer && !minor && ev.channels.some(c => NATIONAL_TV.test(c.name))) { s += 7; if (ev.leagueKey === 'nba') why.push('National TV game'); }

  if (ev.state === 'in' && a.score != null && b.score != null) {
    const gap = Math.abs(a.score - b.score);
    const late = soccer ? ev.period >= 2 && ev.clock >= 70 * 60 && gap <= 1
      : ev.sport === 'volleyball' ? ev.period >= 5
      : ev.period >= (/^mens-college-b/.test(ev.leagueKey) ? 2 : 4) && gap <= (ev.sport === 'football' ? 8 : 6);
    if (late) { s += minor ? 10 : 18; why.unshift('Close finish'); }
  }
  return [s, why];
}

function rateTennis(ev) {
  const r = ev.round || '';
  let s = /^final$/i.test(r) ? 80 : /semi/i.test(r) ? 68 : /quarter/i.test(r) ? 56 : /round of 16|round 4|4th round/i.test(r) ? 44 : 28;
  if (ev.major) s += 14;
  if (/doubles/i.test(ev.note || '')) s -= 38;
  const why = [];
  if (s >= 56) why.push(`${ev.major ? 'Grand Slam' : 'Tour'} ${r.toLowerCase()}`);
  const seeds = ev.sides.map(x => x.rank).filter(Boolean);
  if (seeds.length === 2 && Math.max(...seeds) <= 16) { s += 16; why.push(`Seed ${seeds[0]} v seed ${seeds[1]}`); }
  else if (seeds.some(x => x <= 5)) { s += 10; why.push('Top-five seed playing'); }
  return [s, why];
}

export function rate(ev) {
  let s, why;
  if (ev.sport === 'f1') {
    [s, why] = ev.leagueKey === 'Race' ? [92, ['Grand Prix race']] : ev.leagueKey === 'Sprint' ? [66, ['Sprint race']]
      : /^Q/.test(ev.leagueKey) ? [68, ['Decides the grid']] : /SQ|SS|Shootout/i.test(ev.leagueKey) ? [52, ['Sprint grid at stake']] : [22, []];
  } else if (ev.sport === 'ufc') {
    [s, why] = /UFC \d+/.test(ev.title) ? [86, ['Numbered UFC card']] : [58, ['UFC card']];
  } else if (ev.sport === 'tennis') [s, why] = rateTennis(ev);
  else [s, why] = rateMatch(ev);
  return { rating: Math.max(0, Math.min(100, Math.round(s))), why: why.slice(0, 2).map((w, i) => (i && /^(Classic|Two|Both|Tight|Close|Top|Seed|Big)/.test(w) ? w[0].toLowerCase() + w.slice(1) : w)) };
}
