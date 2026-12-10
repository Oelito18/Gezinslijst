// Pure hulpfuncties (zonder scherm): nachtschade-check en recept-plakker.

const NIGHTSHADE = [
  'tomaat', 'tomaten', 'tomato', 'aardappel', 'kriel', 'friet', 'fries', 'patat', 'paprika', 'chili', 'chilli',
  'jalape', 'sambal', 'cayenne', 'aubergine', 'terong', 'pepers', 'rode peper', 'groene peper', 'spaanse peper',
  'peperoni', 'pepperoni', 'chorizo', 'goji', 'tomatillo', 'harissa', 'gochujang', 'sriracha', 'tabasco',
  'ketchup', 'piment', 'gnocchi', 'gnocci', 'rendang', 'goulash', 'moussaka', 'gazpacho', 'borsjtsj',
  'puttanesca', 'pizza', 'nacho', 'salsa', 'enchilada', 'burrito', 'fajita', 'taco', 'mexica', 'jambalaya',
  'currywurst', 'curry', 'masala', 'roedjak', 'boemboe', 'paniki', 'gado', 'soto', 'rijsttafel', 'hot pot',
  'bibimbap', 'korean', 'koreaanse', 'english breakfast', 'rode saus', 'shakshuka', 'pad thai', 'pittig',
  'chimichurri', 'tamale', 'empanada', 'empenada', 'ceviche', 'gyros', 'shoarma', 'shuarma', 'lasagne',
  'babi pangan', 'moqueca', 'hete ', 'saté', 'sate ', 'satésaus', 'bami', 'mediterraanse',
];

// Geeft het gevonden trefwoord terug, of null.
export function nightshadeHit(...texts) {
  let t = ' ' + texts.join(' \n ').toLowerCase() + ' ';
  t = t.replace(/zoete[\s-]?aardappel\w*/g, ' ');
  for (const k of NIGHTSHADE) if (t.includes(k)) return k.trim();
  return null;
}

// 'ja' | 'nee' | 'misschien'  (handmatig wint van automatisch)
export function nightshadeStatus(r) {
  if (r.nightshade === 'ja') return 'ja';
  if (r.nightshade === 'nee') return 'nee';
  return nightshadeHit(r.name, r.ingredients || '') ? 'misschien' : 'nee';
}

const START = /^\s*(ingredi[eë]nt(en)?|benodigdheden|wat heb je nodig|boodschappen|ingredients)\b/i;
const STOP = /^\s*(bereiding(swijze)?|werkwijze|instructies|zo maak je( het)?|aan de slag|method|instructions|directions|stappen|preparation)\b/i;
const BULLET = /^[\s•\-\*–·▢□❏☐✓✔►▪●◦]+\s*/;

export function cleanLine(l) {
  return l.replace(BULLET, '').replace(/\s+/g, ' ').trim();
}

export function parseRecipe(text) {
  const raw = (text || '').replace(/\r/g, '');
  const trimmed = raw.trim();
  if (/^https?:\/\/\S+$/.test(trimmed)) return { ingredients: [], notes: '', url: trimmed };
  const lines = raw.split('\n');
  let s = lines.findIndex((l) => START.test(l));
  let ingredients = [];
  let notes = trimmed;
  if (s >= 0) {
    let e = lines.findIndex((l, i) => i > s && STOP.test(l));
    if (e < 0) e = lines.length;
    ingredients = lines.slice(s + 1, e).map(cleanLine).filter((l) => l && !/:$/.test(l));
    notes = [...lines.slice(0, s), ...lines.slice(e)].join('\n').trim();
  } else {
    ingredients = lines
      .filter((l) => BULLET.test(l) || /^\s*(\d+([.,/]\d+)?|½|¼|¾|een|twee|drie|snufje|scheutje)\s+\S/i.test(l))
      .map(cleanLine)
      .filter((l) => l && l.length <= 80 && !/^\d+[.)]\s/.test(l));
  }
  const url = (trimmed.match(/https?:\/\/\S+/) || [''])[0];
  return { ingredients, notes, url };
}

export function ingredientLines(text) {
  return (text || '').split('\n').map(cleanLine).filter((l) => l && !/:$/.test(l));
}
