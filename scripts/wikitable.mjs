// Reads "country | broadcaster" tables out of Wikipedia wikitext.
const en = new Intl.DisplayNames(['en'], { type: 'region' });
export const ISO = {};
for (let a = 65; a < 91; a++) for (let b = 65; b < 91; b++) {
  const c = String.fromCharCode(a, b), n = en.of(c);
  if (n && n !== c && !/Unknown|Outlying|Eurozone|United Nations|Pseudo|European Union/.test(n) && !['AC', 'CP', 'DG', 'EA', 'IC', 'TA', 'CQ', 'SU', 'DD', 'YU', 'FX', 'UK', 'BU', 'TP', 'ZR', 'AN', 'CS', 'NT', 'QU', 'HV', 'DY', 'NH', 'RH', 'VD', 'YD'].includes(c)) ISO[n] ??= c;
}
const ALIAS = { Turkey: 'TR', 'Türkiye': 'TR', Czechia: 'CZ', 'Czech Republic': 'CZ', 'Ivory Coast': 'CI', "Côte d'Ivoire": 'CI', 'Bosnia and Herzegovina': 'BA', 'Bosnia & Herzegovina': 'BA', 'Hong Kong': 'HK', Macau: 'MO', Macao: 'MO', Myanmar: 'MM', 'DR Congo': 'CD', 'Democratic Republic of the Congo': 'CD', Congo: 'CG', 'Republic of the Congo': 'CG', 'Cape Verde': 'CV', Palestine: 'PS', 'Trinidad and Tobago': 'TT', 'Republic of Ireland': 'IE', 'United States': 'US', USA: 'US', UK: 'GB', 'Great Britain': 'GB', England: 'GB', Scotland: 'GB', Vatican: 'VA', 'Vatican City': 'VA', 'São Tomé and Príncipe': 'ST', 'Antigua and Barbuda': 'AG', 'Saint Kitts and Nevis': 'KN', 'Saint Lucia': 'LC', 'Saint Vincent and the Grenadines': 'VC', 'Turks and Caicos Islands': 'TC', 'East Timor': 'TL', Swaziland: 'SZ', Macedonia: 'MK', 'Mainland China': 'CN', 'The Gambia': 'GM', 'The Bahamas': 'BS', Curaçao: 'CW', Curacao: 'CW', 'United Arab Emirates': 'AE', 'Papua New Guinea': 'PG', Kosovo: 'XK', Holland: 'NL', 'The Netherlands': 'NL', 'French Guiana': 'GF', Réunion: 'RE', 'Timor Leste': 'TL', 'Timor-Leste': 'TL', 'Sao Tome & Principe': 'ST', 'Guinea Bissau': 'GW', 'Bosnia-Herzegovina': 'BA' };
const IOC = 'ALB AL,ARM AM,AUS AU,AUT AT,AZE AZ,BAN BD,BEL BE,BIH BA,BLR BY,BOL BO,BRA BR,BRU BN,BUL BG,CAM KH,CAN CA,CHI CL,CHN CN,COL CO,CRC CR,CRO HR,CUB CU,CYP CY,CZE CZ,DEN DK,DNK DK,DOM DO,ECU EC,EGY EG,ENG GB,ESP ES,EST EE,FIN FI,FRA FR,GEO GE,GER DE,DEU DE,GRE GR,GRC GR,GUA GT,HAI HT,HKG HK,HON HN,HUN HU,INA ID,IDN ID,IND IN,IRI IR,IRN IR,IRL IE,IRQ IQ,ISL IS,ISR IL,ITA IT,JAM JM,JPN JP,KAZ KZ,KEN KE,KGZ KG,KOR KR,KOS XK,LAO LA,LAT LV,LVA LV,LIE LI,LTU LT,LUX LU,MAC MO,MAS MY,MYS MY,MDA MD,MDV MV,MEX MX,MGL MN,MKD MK,MLT MT,MNE ME,MON MC,MOZ MZ,MYA MM,MMR MM,NCA NI,NED NL,NLD NL,NEP NP,NGA NG,NGR NG,NOR NO,NZL NZ,PAK PK,PAN PA,PAR PY,PER PE,PHI PH,PHL PH,POL PL,POR PT,PRT PT,PUR PR,QAT QA,ROU RO,ROM RO,RSA ZA,ZAF ZA,RUS RU,KSA SA,SCO GB,SGP SG,SIN SG,SLV SV,ESA SV,SRB RS,SRI LK,LKA LK,SUI CH,CHE CH,SUR SR,SVK SK,SVN SI,SLO SI,SWE SE,TAI TW,TPE TW,TWN TW,THA TH,TJK TJ,TKM TM,TUR TR,UAE AE,UGA UG,UKR UA,URU UY,USA US,UZB UZ,VEN VE,VIE VN,VNM VN,GHA GH,TAN TZ,AFG AF,BHU BT,TLS TL,PNG PG,GIB GI,AND AD,SMR SM,FRO FO,ZIM ZW,ZAM ZM,GBR GB,UK GB'.split(',').map(x => x.split(' '));
const CODE = Object.fromEntries(IOC);
export const nameOf = c => ({ TR: 'Turkey', CZ: 'Czech Republic', MM: 'Myanmar', HK: 'Hong Kong', MO: 'Macau', BA: 'Bosnia and Herzegovina', CI: 'Ivory Coast', PS: 'Palestine', CD: 'DR Congo', CG: 'Congo', TT: 'Trinidad and Tobago' }[c] || en.of(c));
// Groups of countries that tables use, with one spelling each.
const REGIONS = [[/^(mena|middle east.*)$/i, 'MENA', 'Middle East & North Africa'], [/^sub-?saharan africa/i, 'SSA', 'Sub-Saharan Africa'], [/^africa$/i, 'AFR', 'Africa'], [/^latin america/i, 'LATAM', 'Latin America'], [/^central america/i, 'CAM', 'Central America'], [/^south america/i, 'SAM', 'South America'], [/^caribbean/i, 'CAR', 'Caribbean'], [/^central asia/i, 'CAS', 'Central Asia'], [/^indian sub-?continent|^south asia/i, 'ISC', 'Indian subcontinent'], [/^south-?\s?east asia/i, 'SEA', 'Southeast Asia'], [/^pacific islands/i, 'PAC', 'Pacific Islands'], [/^(continental )?europe$/i, 'EUR', 'Europe'], [/^(international|worldwide|global)$/i, 'WORLD', 'Worldwide']];
const place = n => { n = n.replace(/[¹²³*†]+$/, '').trim(); const c = isoOf(n); if (c) return { code: c, name: nameOf(c) }; const g = REGIONS.find(x => x[0].test(n)); return g ? { code: g[1], name: g[2] } : null; };
const isoOf = n => ALIAS[n] || ISO[n] || ISO[n.replace(' and ', ' & ')] || (CODE[n] ?? null);

// Pick the heading whose years cover today, e.g. "2025–2028" or "2026 broadcasters".
function bySeason(names, now) {
  const y = now.getUTCFullYear();
  return names.map(n => { const m = n.match(/^(\d{4})(?:\s*[–-]\s*(\d{2,4}))?/); if (!m) return null; const a = +m[1], b = m[2] ? +(m[2].length < 4 ? m[1].slice(0, 4 - m[2].length) + m[2] : m[2]) : a; return { n, a, b }; })
    .filter(x => x && x.a <= y && x.b >= y).sort((p, q) => (now.getUTCMonth() >= 6 ? q.a - p.a : p.a - q.a))[0]?.n;
}
export const SEASON = Symbol('season');
export function section(text, heads, now = new Date()) {
  let t = text;
  for (let h of heads) {
    const all = [...t.matchAll(/^(=+)\s*(.*?)\s*\1\s*$/gm)];
    if (h === SEASON) h = bySeason(all.map(x => x[2]), now);
    const m = all.find(x => x[2].replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1') === h);
    if (!m) return null;
    const rest = t.slice(m.index + m[0].length), end = rest.search(new RegExp(`^={2,${m[1].length}}[^=]`, 'm'));
    t = end < 0 ? rest : rest.slice(0, end);
  }
  return t;
}

// Unwrap or drop templates, innermost first.
function templates(s) {
  for (let i = 0; i < 12 && /\{\{/.test(s); i++) {
    s = s.replace(/\{\{([^{}]*)\}\}/g, (_, b) => {
      const p = b.split('|').map(x => x.trim()), n = p[0].toLowerCase(), args = p.slice(1).filter(x => !/^\w+\s*=/.test(x));
      if (/^(flag|flagcountry|flagu|flagdeco|nowrap|nobold|small|abbr|lang|flag country|flagg|noitalic|sort)$/.test(n)) return n === 'lang' || n === 'sort' ? args[1] || '' : args[0] || '';
      if (/^(flatlist|plainlist|ubl|unbulleted list|hlist|bulleted list|plain list|indented plainlist)$/.test(n)) return '\n' + args.join('\n');
      if (n === 'hidden begin') return '\n';
      if (n === 'mena') return 'Middle East and North Africa';
      if (n === 'yes' || n === 'no') return args[0] || p[0];
      if (CODE[p[0]]) return nameOf(CODE[p[0]]);
      return '';
    });
  }
  return s;
}
const clean = s => templates(s.replace(/<!--[\s\S]*?-->/g, '').replace(/<ref[^>]*\/>|<ref[\s\S]*?<\/ref>/gi, '')
  .replace(/\[\[(?:File|Image):(?:[^[\]]|\[\[[^\]]*\]\])*\]\]/gi, '').replace(/\[\[([^\]|]*)\|([^\]]*)\]\]/g, (_, a, b) => b || a).replace(/\[\[([^\]]*)\]\]/g, '$1'))
  .replace(/\[https?:\S+\s*([^\]]*)\]/g, '$1').replace(/<br\s*\/?>/gi, '\n').replace(/<\/?[a-z][^>]*>/gi, '').replace(/'{2,}/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');

export function tables(wikitext) {
  const out = [];
  for (const [, body] of clean(wikitext).matchAll(/^:*\{\|([\s\S]*?)^\|\}/gm)) {
    const rows = [], span = [];
    for (const raw of body.split(/^\|-.*$/m).map((r, i) => (i ? r : r.replace(/^[^\n]*\n?/, '')))) {
      const cells = [];
      for (const line of raw.split('\n')) {
        if (/^\|\+/.test(line)) continue;
        if (/^[|!]/.test(line)) for (const c of line.slice(1).split(line[0] === '!' ? /\|\||!!/ : /\|\|/)) {
          const m = c.match(/^([^|]*(?:=|\bnowrap\b)[^|]*)\|(?!\|)([\s\S]*)$/);
          cells.push({ head: line[0] === '!', attr: m ? m[1] : '', text: m ? m[2] : c });
        } else if (cells.length) { const [t, ...more] = line.split('||'); cells.at(-1).text += '\n' + t; more.forEach(x => cells.push({ head: false, attr: '', text: x })); }
      }
      if (!cells.length) continue;
      const row = []; let i = 0;
      const fill = () => { while (span[i]?.n > 0) { span[i].n--; row[i] = span[i].cell; i++; } };
      for (const c of cells) {
        fill();
        const rs = +(c.attr.match(/rowspan\s*=\s*"?\s*(\d+)/i)?.[1] || 1), cs = +(c.attr.match(/colspan\s*=\s*"?\s*(\d+)/i)?.[1] || 1);
        for (let k = 0; k < cs; k++) { row[i] = c; span[i] = { n: rs - 1, cell: c }; i++; }
      }
      fill(); rows.push(row);
    }
    out.push(rows);
  }
  return out;
}

const lines = s => s.split('\n').flatMap(x => x.split(/\s*•\s*|\s+·\s+/)).map(x => x.replace(/^[*:#;\s]+/, '').replace(/\s+/g, ' ').trim()).filter(Boolean);
const JUNK = /^(tba|tbd|tbc|n\/a|none|english|various|no broadcaster.*|to be .*|unknown|and|or|yes|no|live|pay|free|free-to-air|online|exclusive|sportfive|nent|regional broadcaster|streaming)$/i;
const FIX = [[/^be[ -]?in sports?$/i, 'beIN Sports'], [/^fan ?code$/i, 'FanCode'], [/^tapmad$/i, 'Tapmad'], [/^megogo$/i, 'Megogo'], [/^supersport$/i, 'SuperSport'], [/^fubo ?tv$/i, 'Fubo'], [/^sporty ?tv$/i, 'SportyTV'], [/^x-?sports$/i, 'XSports'], [/^now sports?$/i, 'Now Sports'], [/^mola( tv)?$/i, 'Mola'], [/^total sports network$/i, 'TSN'], [/^(amazon )?prime video$/i, 'Prime Video'], [/^canal\+? ?plus$/i, 'Canal+'], [/^sport1$/i, 'Sport 1'], [/^sport5$/i, 'Sport 5'], [/^cyta$/i, 'Cytavision'], [/^voyo$/i, 'Voyo'], [/^tring$/i, 'Tring Sport'], [/^coupang$/i, 'Coupang Play'], [/^movistar\+$/i, 'Movistar Plus+'], [/^viaplay (group|tv)$/i, 'Viaplay'], [/^maincast$/i, 'Maincast'], [/^wowow$/i, 'WOWOW'], [/^1001$/, '1001 TV'], [/^network4$/i, 'Network 4'], [/^idman/i, 'İdman TV'], [/^rtl television$/i, 'RTL'], [/^mnc media$/i, 'MNC'], [/^sky deutschland$/i, 'Sky Sport'], [/^sky italia$/i, 'Sky Sport']];
export function channelsIn(s) {
  // Drop bracketed asides first: they often hold comma-separated match notes.
  for (let i = 0; i < 3; i++) s = s.replace(/\((?:[^()]|\n)*\)/g, '');
  const out = lines(s).flatMap(l => {
    const head = l.split(/:\s| – | - /)[0]; // "DAZN: Kickoff game, ..." -> DAZN
    return head.split(/\s*[,;]\s+(?:and\s+)?|\s+and\s+|\s+\/\s*|(?<=[\p{L}0-9+])\/(?=\p{Lu})/u);
  }).map(x => x.replace(/[¹²³*†()]+/g, '').replace(/\s+(rights|until|from)\b.*$/i, '').replace(/\s+and$/, '').replace(/^[^\p{L}0-9]+/u, '').replace(/[\s:,.]+$/, '').trim())
    .filter(x => x.length > 1 && x.length < 34 && !JUNK.test(x) && !/=|highlights|\bonly\b|match|\bgames?\b|super bowl|playoff|thanksgiving|season|select|\bfinal\b|https?|\bper\b|\bvia\b/i.test(x))
    .filter(x => /^[\p{Lu}0-9]/u.test(x) || /^(be ?in|fubo|tapmad|b?tv|iqiyi|now|sport\.tv|discovery\+|port|myco|e\.tv|oneplay)/i.test(x));
  return [...new Set(out.map(x => FIX.find(f => f[0].test(x))?.[1] || x))];
}

export function placesIn(s) {
  const out = [];
  for (const l of lines(s)) {
    const one = l.replace(/\s*\([^)]*\)?\s*$/, '').replace(/[:,\s]+$/, '');
    const whole = place(one);
    if (whole) { out.push(whole); continue; }
    const parts = one.split(/\s*,\s*(?:and\s+)?|\s+and\s+|\s+&\s+|\s*\/\s*/).map(place);
    if (parts.length > 1) out.push(...parts.filter(Boolean)); // anything unrecognised is not a place
  }
  return out;
}

export function extract(wikitext) {
  const res = new Map();
  const add = (places, ch) => { for (const p of places) if (ch.length) { if (!res.has(p.code)) res.set(p.code, { ...p, ch: new Set() }); ch.forEach(x => res.get(p.code).ch.add(x)); } };
  for (const rows of tables(wikitext)) {
    let c = 0, b = 1;
    for (const row of rows) {
      const heads = row.filter(Boolean).every(x => x.head);
      if (heads) {
        const t = row.map(x => (x?.text || '').toLowerCase());
        const ci = t.findIndex(x => /country|territor|region|nation|market/.test(x)), bi = t.findIndex((x, i) => i !== ci && /broadcast|network|rights|channel|service|station|holder|outlet/.test(x));
        if (ci >= 0 && bi >= 0) { c = ci; b = bi; }
        continue;
      }
      if (!row[c] || !row[b] || row[c] === row[b]) continue;
      const ch = channelsIn(row[b].text); if (!ch.length) continue;
      add(placesIn(row[c].text), ch);
    }
  }
  // Bullet lists: "* Italy: DAZN, Sky Sport"
  for (const l of clean(wikitext).replace(/^:*\{\|\s*class[\s\S]*?^\|\}/gm, '').split('\n')) {
    const m = l.match(/^\*+\s*([^:]{3,160}):\s*(.+)$/);
    if (m) add(placesIn(m[1]), channelsIn(m[2]));
  }
  return [...res.values()].map(r => ({ ...r, ch: [...r.ch] }));
}
