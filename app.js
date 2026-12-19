/* Every Bite (food diary).  Everything is saved on this phone only. Nothing is sent anywhere. */
{
/* ---------- design defaults (the ?dev panel's "Copy settings" output goes here) ---------- */
const DESIGN = {
  size: { text: 16, tileHeight: 52, spacing: 8, corners: 18, barThickness: 10 },
  colours: { calLight: '#0b7a85', proLight: '#3d3fb8', bonusLight: '#946f00', calDark: '#45c6d1', proDark: '#a9abff', bonusDark: '#f2d14b', thickerLight: '#9a4a1c', thinnerLight: '#1d64a8', reachedLight: '#2b7a3a', thickerDark: '#f2a36b', thinnerDark: '#86bff2', reachedDark: '#80d68f' },
  show: { quickBoost: true, todaySoFar: true, moreNumbers: true, undoMessage: true, backupReminder: true, patternColour: true, patternPictures: true }
};
const QUICK_NOTES = ['Liked it', 'Thickened output', 'Loosened output'];
// A1 (A, 2026-12-15): sections by how you eat it. Protein split into Quick protein (a grab-and-go meal on its own: smoothies,
// protein pancakes, protein lattes, bars) and Meat, fish and eggs (part of a plate). No Other: anything there is sorted.
// Builders (Smoothie, Pasta bowl...) are no longer a menu section (B1): they open from the Build it button.
// order from A, 2026-12-15 (Meals and Takeout placed by Claude, A to confirm)
const GROUPS = ['Quick protein', 'Meals', 'Snacks', 'Breads and baking', 'Cheese and dairy', 'Meat, fish and eggs', 'Fruit and vegetables', 'Sides and staples', 'Takeout', 'Add-ons'];
const GROUP_TIPS = { 'Quick protein': 'smoothies, protein pancakes, protein lattes and bars: a quick meal on their own', 'Meat, fish and eggs': 'part of a plate, like chicken, deli ham or eggs', 'Add-ons': 'things you put on or in something else, like syrup, almond butter or oat milk' };
const QUICK_RE = /smoothie|\bshake|protein|rxbar|latte|golden milk/i;
const PLATE_RE = /chicken|beef|pork|turkey|tuna|salmon|fish|\beggs?\b|ham\b|bacon|sausage|shrimp|tofu|salami|kielbasa|pepperoni|steak|meatball|lamb|jerky/i;
const PLANT_MILK_RE = /\b(oat|almond|soy|rice|cashew|coconut) ?milk|oatmilk|creamer/i;
// an old or unknown section name to one of today's (V1 2026-12-07: Fruit became Fruit and vegetables)
function sect(g, name) {
  name = name || '';
  if (g === 'Fruit') return 'Fruit and vegetables';
  if (g === 'Protein') return QUICK_RE.test(name) && !PLATE_RE.test(name) ? 'Quick protein' : 'Meat, fish and eggs';
  if (GROUPS.includes(g)) return g;
  if (QUICK_RE.test(name) && !PLATE_RE.test(name)) return 'Quick protein';
  if (PLANT_MILK_RE.test(name)) return 'Add-ons';
  return guessGroup({ name });
}
const groupOf = f => { if (f.kind && BUILDERS[f.kind]) return 'Build a meal'; if (!GROUPS.includes(f.group)) f.group = sect(f.group, f.name); return f.group; };
// how often each food was logged (on its own or added to something) in the last 30 days
function useCounts(days = 30) { const since = addDays(todayStr(), -days), c = {}; S.log.forEach(e => { if (e.date < since) return; allParts(e).forEach(p => { if (p.foodId) c[p.foodId] = (c[p.foodId] || 0) + 1; }); }); return c; }
const KEY = 'food-diary-v1', DKEY = 'food-diary-design';

/* ---------- small helpers ---------- */
const $ = (s, r = document) => r.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = n => Math.round(n).toLocaleString('en-CA');
const fmt1 = n => { const r = Math.round(n * 10) / 10; return r.toLocaleString('en-CA'); };
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const pad = n => String(n).padStart(2, '0');
const dstr = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
// A, 2026-12-19: late nights belong to the day before. Anything added before 4 a.m. counts on the day that's ending, and the app says so.
const LATE = '04:00', LATE_H = 4;
const realToday = () => dstr(new Date());
const isLate = () => new Date().getHours() < LATE_H;
const todayStr = () => { const d = new Date(); if (d.getHours() < LATE_H) d.setDate(d.getDate() - 1); return dstr(d); };
// a sort key for times: after midnight (before 4 a.m.) comes after 11:59 pm, so a day reads in the order it was lived
const tk = t => t && t < LATE ? (24 + +t.slice(0, 2)) + t.slice(2) : (t || '');
const nowTime = () => { const d = new Date(); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
// when someone catches up later, the time they pick sticks for the next foods on that day, until they go back to now
const logAt = () => (S.logAt && S.logAt.day === day ? S.logAt.time : null);
const defTime = () => logAt() || (day === todayStr() ? nowTime() : '12:00');
const parseD = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (s, n) => { const d = parseD(s); d.setDate(d.getDate() + n); return dstr(d); };
const longDate = s => parseD(s).toLocaleDateString('en-CA', { weekday: 'long', month: 'long', day: 'numeric' });
const shortDate = s => parseD(s).toLocaleDateString('en-CA', { weekday: 'short', month: 'short', day: 'numeric' });
const time12 = t => { if (!t) return ''; let [h, m] = t.split(':').map(Number); const ap = h < 12 ? 'am' : 'pm'; h = h % 12 || 12; return `${h}:${pad(m)} ${ap}`; };
const num = v => { const n = parseFloat(String(v).replace(',', '.')); return isFinite(n) ? n : NaN; };
// D1 (A, 2026-12-11): one set of words for foods everywhere: Add to today, Add and keep on my menu, Just this once, Change, Remove from today, Take off my menu
const addKeep = dw => dw === 'today' ? 'Add and keep on my menu' : `Add to ${dw} and keep on my menu`;
const multWords = m => { const map = { 0.25: '¼', 0.5: '½', 0.75: '¾', 1.5: '1½', 2: '2', 1.25: '1¼', 1.75: '1¾', 3: '3' }; return map[m] || fmt1(m); };

/* ---------- saving ---------- */
let canSave = true;
const blank = () => ({ v: 1, targets: [], foods: [], log: [], outputs: [], drinks: [], track: { drinks: true, output: false }, e1: true, boostHidden: false, lastBackup: null, sample: false });
function load() {
  try { const raw = localStorage.getItem(KEY); return raw ? Object.assign(blank(), JSON.parse(raw)) : blank(); }
  catch (_) { canSave = false; return blank(); }
}
let S = load();
{ let ch = false; S.foods.forEach(f => { if (f.group === 'Fruit') { f.group = 'Fruit and vegetables'; ch = true; } }); if ((S.openGroups || []).includes('Fruit')) { S.openGroups = ['Fruit and vegetables']; ch = true; } if (ch) try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (_) {} }
const GUESS = {"Premier Protein pancakes": "Breads and baking", "Lay's plain chips": "Snacks", "Pretzel crackers (Costco)": "Snacks", "Cedar Valley pita chips": "Snacks", "Soda crackers": "Snacks", "Cheese slice": "Cheese and dairy", "Old cheddar": "Cheese and dairy", "Marble cheese": "Cheese and dairy", "Brie": "Cheese and dairy", "Babybel": "Cheese and dairy", "Laughing Cow": "Cheese and dairy", "PC lactose-free Greek yogurt": "Cheese and dairy", "Deli ham": "Protein", "Smoked salmon": "Protein", "Renée's cucumber and dill dip": "Add-ons", "Hummus": "Add-ons", "Kirkland almond butter": "Add-ons", "Maple syrup": "Add-ons", "Becel avocado oil margarine": "Add-ons", "Good Protein vanilla": "Protein", "Good Protein chocolate": "Protein", "Good Protein unflavoured": "Protein", "RXBAR": "Protein", "Greek yogurt blueberry muffin": "Breads and baking", "Banana oatmeal muffin": "Breads and baking", "Energy ball": "Snacks", "Meat and cheese lasagna": "Meals", "Maple curry squash soup": "Meals", "Tea biscuit": "Breads and baking", "Bagel": "Breads and baking", "Hellmann's mayo": "Add-ons", "Butter chicken with rice and naan": "Meals", "Annie's mac and cheese": "Meals", "Kraft Dinner": "Meals", "Chapman's lactose-free sugar-free ice cream": "Cheese and dairy", "Banana": "Fruit and vegetables"};
S.foods.forEach(f => { if (!f.group && GUESS[f.name]) f.group = GUESS[f.name]; if (f.source) f.source = f.source.replace('Send Claude your recipe to make it exact', 'Edit it to match your recipe').replace('; tell Claude the brand', ''); });
S.drinks = S.drinks || []; if (!S.track) S.track = { drinks: false, output: (S.outputs || []).length > 0 };
if (!S.e1) { S.track.drinks = true; S.e1 = true; }
const trackOn = k => !!(S.track && S.track[k]);
// meds moved from the Output tab to their own card on Today (2026-12-10): on for anyone who already uses them
if (S.track && S.track.meds === undefined && (S.medTypes || []).length) { S.track.meds = true; try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (_) {} }
function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); canSave = true; } catch (_) { canSave = false; } }
try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch (_) {}

/* ---------- design panel values ---------- */
const DEV = /[?&]dev\b/.test(location.search) || location.hash === '#dev';
let D = JSON.parse(JSON.stringify(DESIGN));
if (DEV) { try { const x = JSON.parse(localStorage.getItem(DKEY) || 'null'); if (x) D = { size: { ...D.size, ...x.size }, colours: { ...D.colours, ...x.colours }, show: { ...D.show, ...x.show } }; } catch (_) {} }
function applyDesign() {
  const r = document.documentElement.style, z = D.size, c = D.colours;
  r.setProperty('--fs', `calc(var(--u)*${z.text})`); r.setProperty('--tileh', z.tileHeight + 'px'); r.setProperty('--gap', z.spacing + 'px');
  r.setProperty('--r', z.corners + 'px'); r.setProperty('--barh', z.barThickness + 'px');
  r.setProperty('--cal-l', c.calLight); r.setProperty('--pro-l', c.proLight); r.setProperty('--bon-l', c.bonusLight);
  r.setProperty('--cal-d', c.calDark); r.setProperty('--pro-d', c.proDark); r.setProperty('--bon-d', c.bonusDark);
  [['thk', 'thicker'], ['thn', 'thinner'], ['ok', 'reached']].forEach(([v, k]) => { if (c[k + 'Light']) r.setProperty(`--${v}-l`, c[k + 'Light']); if (c[k + 'Dark']) r.setProperty(`--${v}-d`, c[k + 'Dark']); });
}
applyDesign();

/* ---------- data rules ---------- */
// a target counts as reached on the rounded numbers people see, so every screen agrees ("80 of 80 g" is reached)
const reached = (v, t) => Math.round(v) >= Math.round(t);
const targetFor = date => { const t = S.targets.filter(x => x.from <= date).sort((a, b) => a.from < b.from ? -1 : 1).pop(); return t || null; };
const food = id => S.foods.find(f => f.id === id);
// a batch's leftovers (Build a meal > A batch to share out): what's left is worked out from what's been logged, so logging all of it takes it off the menu and Undo brings it back
const isLeft = f => !!f && (!!f.batchLeft || f.usual === 'all that\'s left' && /the rest of the batch$/.test(f.name || ''));
const leftOf = f => Math.max(0, 1 - S.log.reduce((a, e) => a + allParts(e).reduce((b, p) => b + (p.foodId === f.id ? (p.mult || 0) : 0), 0), 0));
// C1 (A, 2026-12-15): add-ons are the Add-ons menu section plus any food kept as an add-on (Brie stays in Cheese and dairy too). f.addon keeps one, f.notAddon takes one off the list.
const isAddon = f => !!f && !f.kind && !f.notAddon && (f.addon || (groupOf(f) === 'Add-ons' && !f.once && !f.removed));
const addonFoods = () => S.foods.filter(isAddon);
const menuFoods = () => S.foods.filter(f => !f.once && !f.removed && !(f.until && f.until < todayStr()) && !(isLeft(f) && leftOf(f) < 0.02));
const portionsOf = f => { if (f.batchLeft) return [{ name: 'all that\'s left', mult: leftOf(f) }]; if (isLeft(f)) { const r = leftOf(f); return [{ name: 'all that\'s left', mult: r }, ...(r > 0.1 ? [{ name: 'half of what\'s left', mult: r / 2 }] : []), ...(f.portions || []).filter(p => !/what's left/.test(p.name) && p.mult < r - 0.01)]; }
  const ps = [{ name: f.usual || 'usual amount', mult: 1 }, ...(f.portions || [])];
  // soft cheeses sold as a round (brie, camembert): slices of the round are easier to picture than ounces
  if (f.g > 0 && /\b(camembert|brie)\b/i.test(f.srcName || f.name) && !ps.some(p => /round/.test(p.name))) ps.splice(1, 0, ...ROUND.map(([n, g]) => ({ name: n, mult: g / f.g, est: true })));
  return ps; };
// piece counts: when an amount names a number of pieces ("8 crackers", "1 serving, 3 cookies"), you can count them out instead ("6 crackers"), no maths
const PIECE = /\b(\d+)\s+(crackers?|saltines?|cookies?|biscuits?|slices?|pieces?|chips|pretzels?|wafers?|nuggets?|meatballs?|pancakes?|waffles?|balls?|bites?|squares?|sticks?|strips?|wings?|dumplings?|perogies|pierogi|rolls?|bars?|crisps?|rings?|tots?|fingers?|shrimp|olives?|dates?|apricots?|prunes?|candies|gummies|chunks?|triangles?|cups?(?= of yogurt| yogurt))\b/i;
const pieceOf = f => { for (const p of portionsOf(f)) { const m = String(p.name).match(PIECE); if (m && +m[1] >= 2 && p.mult > 0) { const w = m[2].toLowerCase();
    return { per: p.mult / +m[1], one: w.replace(/ies$/, 'ie').replace(/(?<!s)s$/, '').replace(/^shrimp$/, 'shrimp'), many: w.endsWith('s') || w === 'shrimp' ? w : w + 's' }; } } return null; };
const PCOUNT = [1, 2, 3, 4, 5, 6, 8, 10, 12];
// a round of brie or camembert in Canadian stores is usually 125 to 250 g; these slices assume about 225 g, so they are estimates
const ROUND = [['⅛ of a round (a thin wedge)', 28], ['¼ of a round (a wedge)', 56], ['Half a round', 113], ['A whole round', 225]];
// amounts you can picture, next to ounces, cups and spoons. Comparisons from MedlinePlus "Portion size", except cheese, where the app has used "the size of your thumb" for 1 oz since 2026-12-07
const PIC_SRC = 'https://medlineplus.gov/ency/patientinstructions/000337.htm';
const fracNum = t => { const d = String(t).trim().match(/^\d*\.\d+/); if (d) return +d[0]; const m = String(t).trim().match(/^(\d+)?\s*([½⅓¼¾⅔⅛])?/); if (!m || !(m[1] || m[2])) return null;
  return (+(m[1] || 0)) + ({ '½': .5, '⅓': 1 / 3, '¼': .25, '¾': .75, '⅔': 2 / 3, '⅛': .125 }[m[2]] || 0); };
function picHint(f, p) {
  const nm = (f.srcName || f.name || '').toLowerCase(), t = (p.name || '').toLowerCase(), n = fracNum(t), near = (a, b) => n != null && Math.abs(n - b) < 0.01 && a;
  if (n == null || /size of|thumb|fist|ball|deck|palm|round/.test(t)) return '';
  const liquid = /beverage|milk|juice|drink|soup|broth|coffee|tea\b|smoothie|latte|\bwater\b|syrup|sauce|gravy|oil\b|dressing/.test(nm) && !/cheese|chocolate, milk|powder|canned|melon|applesauce/.test(nm);
  const cheese = /cheese|cheddar|brie|camembert|gouda|mozzarella|swiss|havarti|feta|parmesan|colby|monterey|provolone|edam|gruyere/.test(nm) && !/cottage|cream cheese|cheese, cream|spread|sauce|ricotta|cake|pizza|macaroni|sandwich/.test(nm);
  const meat = /^(beef|pork|lamb|veal|chicken|turkey|fish|salmon|tuna|ham|game meat)\b/.test(nm) || /\b(chicken|beef|pork|turkey|fish|salmon|meat)\b/.test(nm) && !/soup|broth|noodle|pie|sandwich/.test(nm);
  // C1 (2026-12-15): weights show in grams now, so the pictures go by grams (28 g is the old 1 oz, 85 g the old 3 oz)
  const gw = t.match(/^(\d+(?:\.\d+)?) g\b/);
  if (gw) { const g = +gw[1], ng = (a, b) => Math.abs(g - b) <= Math.max(3, b * 0.06) && a;
    if (cheese) return ng('a piece the size of your thumb', 28) || ng('about 1½ thumb-size pieces', 42) || ng('2 thumb-size pieces', 57) || ng('half your thumb', 14) || '';
    if (meat) return ng('the size of your palm, or a deck of cards', 85) || ng('about half your palm', 42) || ng('a palm and a half', 113) || '';
    return ''; }
  if (/\bcups?\b/.test(t) && !liquid) return near('a baseball, or your fist', 1) || near('half a fist', 0.5) || near('a golf ball', 0.25) || near('about a third of a fist', 1 / 3) || near('a fist and a half', 1.5) || near('2 fists', 2) || near('three quarters of a fist', 0.75) || '';
  if (/\btbsp\b/.test(t) && !liquid) return near('a ping-pong ball', 2) || near('half a ping-pong ball', 1) || '';
  return ''; }
/* C1 (A, 2026-12-15): no ounces on screen. A asked for "whatever is most usable in Canada". Canadian Nutrition Facts tables give a kitchen measure first
   and the metric amount in brackets, like "1 cup (250 mL)" (CFIA, Nutrition facts table: serving size). So ounces become grams, fluid ounces become mL,
   and a whole amount in fluid ounces becomes cups when it's close to a cup measure. Amounts that are already pictures (a thumb-size piece) lead with the picture. */
const OZ_G = 28.35, FLOZ_ML = 29.57;
const ozNum = v => { v = String(v).trim(); const fr = v.match(/^(\d+)\/(\d+)$/); return fr ? +fr[1] / +fr[2] : fracNum(v); };
const mlOf = n => n % 8 === 0 ? n / 8 * 240 : n * FLOZ_ML < 100 ? Math.round(n * FLOZ_ML) : Math.round(n * FLOZ_ML / 5) * 5; // a US cup is 240 mL on labels
const CUPW = [[0.25, '¼ cup'], [1 / 3, '⅓ cup'], [0.5, '½ cup'], [2 / 3, '⅔ cup'], [0.75, '¾ cup'], [1, '1 cup'], [1.25, '1¼ cups'], [1.5, '1½ cups'], [2, '2 cups'], [2.5, '2½ cups'], [3, '3 cups'], [4, '4 cups']];
const OZ_PICS = [[/^1 oz \(a (piece )?(about )?the size of your thumb\)$|^1 oz \(a piece (about )?the size of your thumb\)$/i, '1 thumb-size piece (28 g)'], [/^3 oz \(a palm-size piece\)$|^3 oz \(a palm, or a deck of cards\)$|^3 oz \(a piece about the size of your palm\)$/i, '1 palm-size piece (85 g)'],
  [/^3 oz \(a palm-size amount\)$/i, 'a palm-size amount (85 g)'], [/^1 oz \(a small handful\)$/i, 'a small handful (28 g)']];
function ozFix(t) {
  if (!t || typeof t !== 'string' || !/\boz\b|cubic inch/i.test(t)) return t;
  for (const [re, v] of OZ_PICS) if (re.test(t)) return v;
  let s = t;
  const whole = s.match(/^([\d.\/½¼¾⅓⅔]+)\s*fl\.? ?oz$/i);
  if (whole) { const n = ozNum(whole[1]); if (n) { const w = CUPW.find(([v]) => Math.abs(v - n / 8) / v < 0.04); return w ? `${w[1]} (${mlOf(n)} mL)` : `${mlOf(n)} mL`; } }
  s = s.replace(/(\d+\/\d+|\d*\.\d+|\d+|[½¼¾⅓⅔])\s*fl\.? ?oz\b/gi, (m, n) => { const v = ozNum(n); return v ? `${mlOf(v)} mL` : m; });
  s = s.replace(/(\d+\/\d+|\d*\.\d+|\d+|[½¼¾⅓⅔])\s*oz\b/gi, (m, n) => { const v = ozNum(n); return v ? `${Math.round(v * OZ_G)} g` : m; });
  s = s.replace(/\b1 cubic inch\b/i, '1 cube, 2.5 cm a side');
  return s.replace(/^(\d+ g) \(\d+ ?g\)$/, '$1').replace(/^(\d+ mL) \(\d+ ?ml\)$/i, '$1').replace(/, \(/g, ' (').replace(/\( +/g, '(').replace(/ +\)/g, ')');
}
// foods and diary entries saved before 2026-12-15 still say oz; the amounts stay the same, only the words change
{ let ch = false; const fx = (o, k) => { if (o && typeof o[k] === 'string') { const v = ozFix(o[k]); if (v !== o[k]) { o[k] = v; ch = true; } } };
  const fxParts = L => (L || []).forEach(p => fx(p, 'portion'));
  S.foods.forEach(f => { fx(f, 'usual'); (f.portions || []).forEach(p => fx(p, 'name')); (f.brands || []).forEach(b => { fx(b, 'usual'); (b.portions || []).forEach(p => fx(p, 'name')); }); if (f.batchOf) fxParts(f.batchOf.parts); fxParts(f.parts); });
  S.log.forEach(e => { fx(e, 'portion'); fxParts(e.parts); });
  [S.smoothie, ...Object.values(S.builders || {})].forEach(b => b && fxParts(b.last)); if (S.bDraft) fxParts(S.bDraft.parts);
  if (ch) save(); }
const entriesOn = date => S.log.map((e, i) => [e, i]).filter(x => x[0].date === date).sort((a, b) => (tk(a[0].time) < tk(b[0].time) ? 1 : tk(a[0].time) > tk(b[0].time) ? -1 : b[1] - a[1])).map(x => x[0]);
const allParts = e => [e, ...(e.parts || [])];
const sumOf = (e, k) => allParts(e).reduce((a, p) => a + (p[k] || 0), 0);
const entryEst = e => allParts(e).some(p => p.est);
const totals = list => list.reduce((a, e) => { allParts(e).forEach(p => { a.cal += p.cal; a.pro += p.pro; a.fat += p.fat || 0; a.sod += p.sod || 0; a.pot += p.pot || 0; a.mg += p.mg || 0; if (p.mg != null) a.mgN++; else if (!p.other) a.noMg++; ['fat', 'sod', 'pot'].forEach(k => { if (p[k] == null && !p.other && !(p.drink && k === 'fat')) a['no' + k] = (a['no' + k] || 0) + 1; }); a.hasMore = a.hasMore || p.fat != null || p.sod != null || p.pot != null; }); return a; }, { cal: 0, pro: 0, fat: 0, sod: 0, pot: 0, mg: 0, mgN: 0, noMg: 0, hasMore: false });
function makeEntry(f, mult, portionName, date, time, notes, est) {
  const e = { id: uid(), date, time, foodId: f.id, name: f.brands && f.brand ? `${f.name} (${f.brand})` : f.name, portion: portionName, mult, cal: f.cal * mult, pro: f.pro * mult, est: !!(f.est || est), notes: notes || [] };
  if (f.fat != null) e.fat = f.fat * mult; if (f.sod != null) e.sod = f.sod * mult; if (f.pot != null) e.pot = f.pot * mult; if (f.mg != null) e.mg = f.mg * mult;
  return e;
}

/* ---------- state of the screen ---------- */
let day = todayStr(), query = '', tab = 'today', weekEnd = null, viewDay = null;

/* ---------- drawing ---------- */
const icon = {
  scan: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true" style="vertical-align:-4px;margin-right:6px"><path d="M3 7V4h3M21 7V4h-3M3 17v3h3M21 17v3h-3M7 8v8M10 8v8M13 8v8M16.5 8v8"/></svg>',
  back: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>',
  fwd: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>',
  gear: '<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path stroke-linejoin="round" d="M10.3 2.5h3.4l.5 2.6a7.5 7.5 0 0 1 1.9 1.1l2.5-.9 1.7 2.9-2 1.8a7.5 7.5 0 0 1 0 2.2l2 1.8-1.7 2.9-2.5-.9a7.5 7.5 0 0 1-1.9 1.1l-.5 2.6h-3.4l-.5-2.6a7.5 7.5 0 0 1-1.9-1.1l-2.5.9-1.7-2.9 2-1.8a7.5 7.5 0 0 1 0-2.2l-2-1.8 1.7-2.9 2.5.9a7.5 7.5 0 0 1 1.9-1.1z"/><circle cx="12" cy="12" r="3"/></svg>',
  pat: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M3 20h18"/><path d="M4 16l5-5 4 3 7-7"/><circle cx="20" cy="7" r="1.2"/></svg>',
  day: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 11h16M5 11a7 7 0 0 0 14 0"/><path d="M9 5c0 2 2 2 2 4M14 4c0 2 2 2 2 4"/></svg>',
  week: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>',
  out: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 20V10M10 20V6M16 20v-8M21 20H3"/></svg>',
  srch: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="M15 15l6 6"/></svg>'
};
// W1 (2026-12-09): what the app is, at the top of Settings and on the welcome card
const ABOUT = '<div class="about"><b>Every bite counts.</b><p>For anyone who needs to eat more, not less: through treatment, after surgery, with an ostomy, or while building back strength. Log what you eat and drink, and watch each bite add up toward your own daily targets. Everything stays on your phone.</p></div>';
// a second step to confirm anything that hides, clears or removes (A, 2026-12-09). D1 (A, 2026-12-15): the old red "Sure? Tap again" was too easy to miss,
// so the first tap opens a red box right there, "Remove from today?" with "Yes, remove from today" and "Keep it". It waits until one is picked.
/* K1 (A, 2026-12-16): "Does this look right?" When one thing adds more than about a third of the day's calorie target
   (at least 700 cal), or over 1,000 cal with no target, the add button asks once before adding. Quiet the rest of the time. */
function bigMsg(cal, date = day) { const t = targetFor(date), thr = t && t.cal > 0 ? Math.max(t.cal * 0.35, 700) : 1000; if (!(cal > thr)) return null;
  const sh = t && t.cal > 0 ? cal / t.cal : null;
  return `${fmt(cal)} cal. ${sh == null ? 'That\'s more than most full meals.' : sh >= 1 ? `That's more than your whole day's target of ${fmt(t.cal)}.` : sh >= 0.6 ? `That's most of your day's ${fmt(t.cal)}.` : `That's about ${Math.round(sh * 100)}% of your day's ${fmt(t.cal)}.`}`; }
function bigCheck(sh, btn, calFn, what = '', yes = 'It\'s right, add it') { if (!btn) return; const orig = btn.onclick;
  btn.onclick = ev => { if (btn.dataset.bigok) { delete btn.dataset.bigok; return orig.call(btn, ev); }
    const m = bigMsg(calFn()); if (!m) return orig.call(btn, ev);
    sh.querySelectorAll('.bigbox').forEach(b => b.remove());
    const box = document.createElement('div'); box.className = 'bigbox'; box.setAttribute('role', 'alert');
    box.innerHTML = `<b>Does this look right?</b><span>${esc(m)} ${esc(what)}</span><span class="sbb"><button type="button" class="bby">${esc(yes)}</button><button type="button" class="bbn">Let me fix it</button></span>`;
    const host = btn.closest('.stick') || btn; host.before(box); box.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    box.querySelector('.bby').onclick = () => { box.remove(); btn.dataset.bigok = '1'; btn.click(); };
    box.querySelector('.bbn').onclick = () => { box.remove(); sh.scrollTo({ top: 0, behavior: 'smooth' }); }; }; }
const bigNote = (cal, date) => { const m = bigMsg(cal, date); return m ? ` That's ${m.replace(/^That's /, '').replace(/^([\d,]+ cal)\. That's/, '$1,')} Tap Change if that's not right.` : ''; };
function armSure(btn) {
  if (btn.dataset.armed) { delete btn.dataset.armed; return true; }
  document.querySelectorAll('.surebox').forEach(b => b._keep && b._keep());
  const lab = (btn.getAttribute('aria-label') || btn.textContent).replace(/[×✕]/g, '').replace(/\s+/g, ' ').trim() || 'Remove';
  const box = document.createElement('div'); box.className = 'surebox'; box.setAttribute('role', 'group'); box.setAttribute('aria-label', lab + '?');
  box.innerHTML = `<b>${esc(lab)}?</b><span class="sbb"><button type="button" class="sby">${esc(btn.dataset.yes || (lab.length <= 22 ? 'Yes, ' + lab[0].toLowerCase() + lab.slice(1) : 'Yes'))}</button><button type="button" class="sbn">Keep it</button></span>`;
  const par = btn.parentElement, host = btn.closest('.row') || (par && !par.classList.contains('foot') && !par.classList.contains('center') && /flex/.test(getComputedStyle(par).display) ? par : null);
  (host || btn).after(box); btn.hidden = true;
  box._keep = () => { box.remove(); btn.hidden = false; };
  box.querySelector('.sbn').onclick = ev => { ev.stopPropagation(); box._keep(); btn.focus({ preventScroll: true }); };
  box.querySelector('.sby').onclick = ev => { ev.stopPropagation(); box.remove(); btn.hidden = false; btn.dataset.armed = '1'; btn.click(); };
  box.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); setTimeout(() => box.querySelector('.sbn').focus({ preventScroll: true }), 30);
  return false;
}
const sureFn = (btn, fn) => ev => { if (armSure(btn)) fn(ev); };
const SURE = new Set(['installHide', 'clearSample', 'hideTip', 'outNo', 'outputOff']);
// where each food ends on a bar, so the fill shows one small step per food (D1, 2026-12-09)
function steps(L, key, tot) {
  const out = []; let run = 0;
  (L || []).slice().reverse().forEach(e => { const v = allParts(e).reduce((a, p) => a + (p[key] || 0), 0); if (v > 0) { run += v; out.push(run); } });
  return out.filter(x => x < tot - 0.5);
}
function bars(t, tg, L) {
  return [{ n: 'Calories', v: t.cal, t: tg.cal, u: '', col: 'var(--cal)' }, { n: 'Protein', v: t.pro, t: tg.pro, u: ' g', col: 'var(--pro)' }].map(m => {
    const mx = Math.max(m.v, m.t) || 1, a = Math.min(m.v, m.t) / mx * 100, b = m.v > m.t ? (m.v - m.t) / mx * 100 : 0;
    const st = []; steps(L, m.n === 'Calories' ? 'cal' : 'pro', m.v).forEach(x => { const p = Math.min(x, m.t) / mx * 100; if (p < a - 1 && (!st.length || p - st[st.length - 1] >= 1.5)) st.push(p); });
    // judged on the rounded numbers shown, so "80 of 80 g" never says "0 g still to go"
    const note = reached(m.v, m.t) ? `<div class="gn bn">Target reached${Math.round(m.v - m.t) > 0 ? `, +${fmt(m.v - m.t)}${m.u} bonus` : ""}</div>` : `<div class="gn">${fmt(m.t - m.v)}${m.u} still to go</div>`;
    return `<div class="gb" data-src="${m.n === 'Calories' ? 'cal' : 'pro'}" role="button" tabindex="0" aria-label="${m.n}: where it came from"><div class="gl"><b>${m.n}</b><span>${fmt(m.v)} of ${fmt(m.t)}${m.u}</span></div><div class="tr" role="img" aria-label="${m.n}: ${fmt(m.v)} of ${fmt(m.t)}${m.u}"><i style="width:${a}%;background:${m.col}"></i>${st.map(p => `<s style="left:${p.toFixed(2)}%"></s>`).join('')}${b ? `<u style="left:${a}%;width:${b}%"></u>` : ''}</div>${note}</div>`;
  }).join('');
}
// A, 2026-12-15: a gentle flag when something logged today counts 0 calories, usually because it was added without its numbers.
// Food: the whole entry adds up to 0. Drinks: a drink with no calorie number (plain "Other" drinks are left out, as in Where it came from).
const uncounted = date => entriesOn(date).filter(e => !e.other && !sumOf(e, 'cal')).map(e => ({ n: e.name, a: `data-entry="${e.id}"` }))
  .concat(drinksOn(date).filter(d => d.cal == null && (d.type || d.kind) !== 'other').map(d => ({ n: drinkName(d), a: 'data-src="cal"' })));
const uncountedLine = date => { const L = uncounted(date); if (!L.length) return '';
  return `<div class="ucn"><b>${L.length === 1 ? 'This counts' : 'These count'} 0 calories.</b> If that's not right, tap to add the numbers: ${L.slice(0, 4).map(x => `<button class="lk" ${x.a}>${esc(x.n)} ›</button>`).join(' ')}${L.length > 4 ? ` and ${L.length - 4} more` : ''}</div>`; };
const tileNums = f => { if (isBuild(f.kind)) return 'build it your way'; const k = isLeft(f) ? leftOf(f) : 1; return `${fmt(f.cal * k)} cal · ${fmt1(f.pro * k)} g`; };

// Home Screen note: the buttons change with phone and browser updates, so the app names no buttons itself.
// It says what to do in one line and links to the phone or browser maker's own help page, which they keep up to date.
// Pages opened and checked on 2026-12-07.
let editMenu = false;
const INSTALL_HELP = {
  apple: { who: 'Apple', title: 'Bookmark a website in Safari on iPhone', url: 'https://support.apple.com/guide/iphone/bookmark-favorite-webpages-iph42ab2f3a7/ios' },
  gios: { who: 'Google', title: 'Use web apps (iPhone & iPad)', url: 'https://support.google.com/chrome/answer/9658361?hl=en&co=GENIE.Platform%3DiOS' },
  gand: { who: 'Google', title: 'Use web apps (Android phone & tablet)', url: 'https://support.google.com/chrome/answer/9658361?hl=en&co=GENIE.Platform%3DAndroid' }
};
const INSTALL_KINDS = ['ios', 'ioschrome', 'iosother', 'android', 'androidother', 'desktop'];
// which phone and browser this is: '' when opened from the Home Screen icon, or on a test copy (add ?showinstall=ios, ioschrome, iosother, android, androidother or desktop to test)
function installKind() {
  const ua = navigator.userAgent, ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1), android = /Android/i.test(ua);
  const home = navigator.standalone === true || (window.matchMedia && matchMedia('(display-mode: standalone)').matches);
  const test = window.PREVIEW_INSTALL || (location.search.match(/showinstall=?(\w*)/) || [])[1];
  if (test !== undefined) return INSTALL_KINDS.includes(test) ? test : 'ios';
  if (home || !/(github\.io|someoneshould\.com)$/.test(location.hostname)) return '';
  const inApp = /FBAN|FBAV|Instagram|Line\/|Snapchat|GSA\//.test(ua);
  if (ios) return /CriOS/.test(ua) ? 'ioschrome' : (inApp || /FxiOS|EdgiOS|OPiOS|DuckDuckGo/.test(ua)) ? 'iosother' : 'ios';
  if (android) return /Chrome\//.test(ua) && !inApp && !/SamsungBrowser|EdgA|OPR|Firefox|; wv\)/.test(ua) ? 'android' : 'androidother';
  return 'desktop';
}
const helpLink = h => `<a href="${h.url}" target="_blank" rel="noopener">${esc(h.title)}</a>`;
// the words of the note, for the banner on Today and the page in Settings
function installText(k) {
  const again = '<span class="inst-alt">Not working? Open this page in Safari (iPhone) or Chrome (Android).</span>';
  const then = ' Then open the app from the new icon.';
  if (k === 'desktop') return `<b>This app is made for your phone.</b> Open <b>${esc(location.host + location.pathname.replace(/index\.html$/, ''))}</b> on your phone, and it will show you how to put it on your Home Screen. A diary on this computer is kept separate from the one on your phone.`;
  const lead = '<b>Put this on your Home Screen</b> so it opens like an app and keeps your diary safely on your phone. ';
  if (k === 'iosother' || k === 'androidother') {
    const h = k === 'iosother' ? INSTALL_HELP.apple : INSTALL_HELP.gand;
    return lead + `This browser may not offer it. Open this page in ${k === 'iosother' ? 'Safari' : 'Chrome'}, then follow ${h.who}'s own steps: ${helpLink(h)}.` + then;
  }
  const h = k === 'ioschrome' ? INSTALL_HELP.gios : k === 'android' ? INSTALL_HELP.gand : INSTALL_HELP.apple;
  return lead + `The buttons change with phone updates, so follow ${h.who}'s own up-to-date steps: ${helpLink(h)}.` + then + again;
}
const needsInstall = () => !!installKind();
// one question or reminder a day, so they don't pile up: Home Screen note, then ostomy, then weight, then backup
const backupDue = () => D.show.backupReminder && canSave && S.log.length >= 5 && S.log.some(e => e.date <= addDays(todayStr(), -3)) && (!S.lastBackup || (Date.now() - S.lastBackup) > 7 * 864e5);
function askNow() {
  const td = todayStr(); if (!targetFor(td)) return backupDue() ? 'backup' : null; // with targets skipped, the weekly backup reminder still shows
  const el = { install: needsInstall() && !S.installHide, ostomy: !trackOn('output') && !S.outputAsked, weight: !trackOn('weight') && !S.weightAsked, backup: backupDue() };
  if (S.ask && S.ask.d === td) return el[S.ask.k] ? S.ask.k : null;
  const k = Object.keys(el).find(x => el[x]); if (k) { S.ask = { d: td, k }; save(); }
  return k || null;
}
/* C1 (A, 2026-12-16): folding cards on Today (Drinks, Meds, activities and more, menu sections) stay open while you use them,
   so you can tick several in a row, and fold again on their own when you leave Today or come back to the app later. */
let renderedTab = null;
function foldToday() { if (!S.drinksOpen && !S.medsOpen && !(S.openGroups || []).length) return; S.drinksOpen = false; S.medsOpen = false; S.openGroups = []; save(); }
function render() {
  if (tab === 'output' && !trackOn('output')) tab = 'today';
  if (renderedTab === 'today' && tab !== 'today') foldToday(); renderedTab = tab;
  if (tab === 'patterns') { patView === 'summary' ? renderSummary() : renderPatterns(); return; }
  if (tab === 'output') { renderOutput(); return; }
  if (tab === 'week') { viewDay ? renderDay() : renderWeek(); return; }
  const isToday = day === todayStr(), tg = targetFor(day), list = entriesOn(day), t = dayTotals(day);
  let h = `<header class="top"><button class="ic" data-a="prev" aria-label="Previous day">${icon.back}</button>
    <h1>${isToday ? 'Today' : esc(parseD(day).toLocaleDateString('en-CA', { weekday: 'long' }))}<span class="d">${esc(longDate(day))}</span></h1>
    <button class="ic" data-a="next" aria-label="Next day" ${day >= realToday() ? 'disabled' : ''}>${icon.fwd}</button>
    <button class="ic" data-a="settings" aria-label="Settings">${icon.gear}</button></header>`;
  h += dayBanner('add');
  if (!canSave) h += `<div class="banner"><span>This preview can't save. Entries disappear when you close it. The real app on your phone keeps them.</span></div>`;
  const ask = askNow();
  if (ask === 'install' || (needsInstall() && !S.installHide && !tg)) h += `<div class="banner inst"><span>${installText(installKind())}</span><button data-a="installHide" aria-label="Hide this note">Hide</button></div>`;
  if (S.sample) h += `<div class="banner"><span>Sample foods with made-up numbers.</span><button data-a="clearSample">Clear them</button></div>`;
  if (ask === 'backup')
    h += `<div class="banner"><span>${S.lastBackup ? `Your last backup was on ${esc(new Date(S.lastBackup).toLocaleDateString('en-CA', { month: 'long', day: 'numeric' }))}. Save a new one to Files?` : 'You haven\'t saved a backup yet. Save one to Files, so your diary is safe.'}</span><button data-a="backup">Save to Files</button></div>`;

  if (PRESET && !S.presetAdded) h += `<section class="card" style="background:color-mix(in srgb,var(--pro) 12%,var(--surf))"><b style="font-size:calc(var(--u)*17)">Your ${PRESET.foods.length} foods are ready</b><p class="note" style="margin:6px 0 4px">Claude worked out calories and protein for the foods you listed. Most are estimates, marked as such. You can change any of them later.</p><button class="go" data-a="addPreset">Add my ${PRESET.foods.length} foods to my menu</button><p class="note" id="pmsg2" role="status"></p></section>`;
  h += '<section class="zone z1" aria-label="Targets">';
  if (!tg && S.tSkip) h += `<section class="card"><div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap"><span><b>No targets yet</b><small class="note" style="display:block;margin:0">${list.length || drinksOn(day).length ? `${fmt(t.cal)} cal · ${fmt1(t.pro)} g protein so far` : 'Tap any food below to add it.'}</small></span><button class="go alt" data-a="tUnskip" style="width:auto;margin:0;padding:0 16px;min-height:44px">Set my targets</button></div></section>`;
  else if (!tg) {
    h += `<section class="card">${ABOUT}<div class="newhere"><b>New here?</b><p class="note" style="margin:4px 0 8px">Tap foods on your menu and watch the bars fill. Want drinks, meds or output too? Choose what you track.</p><div class="two"><button class="go alt" data-a="help" style="margin:0">What you can do</button><button class="go alt" data-a="chooseTrack" style="margin:0">Choose what I track</button></div></div><b style="font-size:calc(var(--u)*17)">Set your targets to start</b><p class="note" style="margin:6px 0 4px">Use the daily numbers from your dietitian if you have them. They count as a minimum to reach. You can change them any time.</p>
      <div class="two"><div><label class="f" for="t-cal">Calories a day</label><input class="in" id="t-cal" inputmode="numeric" placeholder="e.g. 2000"></div>
      <div><label class="f" for="t-pro">Protein a day (g)</label><input class="in" id="t-pro" inputmode="decimal" placeholder="e.g. 90"></div></div><p class="err" id="t-err" role="alert"></p>
      <button class="go" data-a="setTargets">Save my targets</button><p class="note" style="margin:8px 0 0">Everything you enter stays on this phone. Nothing is sent anywhere.</p><button class="lk" data-a="tHelp" style="display:block;margin:4px auto 0">Don't know your numbers? Help me work them out</button><button class="lk" data-a="tSkip" style="display:block;margin:2px auto 0">No numbers yet? Skip this and start adding food</button><p class="note" style="margin:0;text-align:center">You can set targets later, here or in Settings.</p>${S.log.length ? '' : `<button class="go alt" data-a="haveBackup" style="margin-top:14px">I have a backup: load my diary</button><p class="note" id="bkw" role="status" style="margin:6px 2px 0"></p>`}</section>`;
  } else h += `<section class="card">${bars(t, tg, list)}${uncountedLine(day)}${list.length || drinksOn(day).length ? `<p class="note srcl">What gave you the most: <button class="lk" data-src="cal">calories ›</button><button class="lk" data-src="pro">protein ›</button></p>` : ''}${mgLine(t)}${lastFoodLine()}${list.length || drinksOn(day).length ? `<button class="lk fdl" data-a="dayPage">See the full day<span aria-hidden="true"> ›</span><small>every number, drinks and notes</small></button>` : ''}</section>`;
  if (tg) h = `<div class="pin" id="pin" aria-hidden="true">${[['Calories', t.cal, tg.cal, '', 'var(--cal)'], ['Protein', t.pro, tg.pro, ' g', 'var(--pro)']].map(([n, v, g, u, c]) => `<div><span><b>${n}</b> ${fmt(v)} of ${fmt(g)}${u}</span>${miniBar(v, g, c)}</div>`).join('')}</div>` + h;
  h += '</section>';
  if (trackOn('drinks')) h += `<section class="zone z2" aria-label="Drinks">${drinksCard(day)}</section>`;
  if (trackOn('meds') || trackOn('weight')) h += `<section class="zone z2" aria-label="${trackOn('meds') ? 'Meds, activities and more' : 'Weight'}">${tookCard()}</section>`;
  { const br = D.show.quickBoost && !S.boostOff && isToday ? boostRow(tg, t) : ''; if (br) h += `<section class="zone z3" aria-label="Quick boost">${br}</section>`; }
  if (ask === 'ostomy' && isToday) h += `<section class="card ask"><b>Do you have an ostomy?</b><p class="note" style="margin:4px 0 8px">The app can also log each emptying, with the time and its consistency, next to your food and drinks. Looking back over your days can help you and your dietitian spot what makes a difference.</p><div class="two"><button class="go" data-a="outOn" style="margin:0">Turn on Output</button><button class="go alt" data-a="outNo" style="margin:0">No thanks</button></div><p class="note" style="margin:8px 0 0">You can change this any time in Settings, under What I track.</p></section>`;
  h += '<section class="zone z2" aria-label="My menu">';
  if (S.sectMoves && S.sectMoves.length && !S.sectSeen) h += `<section class="card sectnew"><b>Your menu has clearer sections</b><p class="note" style="margin:4px 0 6px">Quick protein is for smoothies, protein pancakes and bars. Meat, fish and eggs is for things that go on a plate. To make something from ingredients, use <b>Build it</b>. ${S.sectMoves.length === 1 ? '1 food' : S.sectMoves.length + ' foods'} moved to a better spot. Their numbers and your past days didn't change.</p>
    <details><summary>See what moved</summary><ul>${S.sectMoves.map(m => `<li>${esc(m.name)}: ${esc(m.from)} to <b>${esc(m.to)}</b></li>`).join('')}</ul><p class="note" style="margin:0">Want one somewhere else? Tap Edit next to My menu, then the food.</p></details>
    <button class="go alt" data-a="sectSeen" style="margin-top:8px">Got it</button></section>`;
  h += `<div class="mh mhe" style="margin-top:2px"><span role="heading" aria-level="2">My menu</span><button class="lk edb" data-a="editMenu" aria-pressed="${editMenu}">${editMenu ? 'Done' : 'Edit'}</button><small>${editMenu ? 'Tap a food to rename it, move it to another section, change its numbers or take it off your menu.' : 'Open a section, then tap a food to add it to today.'}</small></div>`;
  h += logAt() ? `<div class="banner" style="margin-bottom:6px"><span>Foods you add now go at <b>${time12(logAt())}</b>.</span><button data-a="whenNow">Back to now</button></div>`
    : `<button class="lk" data-a="when" style="font-size:calc(var(--u)*13.5);min-height:36px;padding:0 2px;color:var(--mut)">Adding something from earlier? Set the time first</button>`;
  // A, 2026-12-09: browsing comes first, then searching, then adding something new
  h += `<div class="mn bfirst b3"><button class="tile add bf" data-a="browse">Browse foods<small>Everyday foods, tick and add</small></button><button class="tile add bf" data-a="buildIt">Build it<small>Smoothies, sandwiches, bowls or plates, from ingredients</small></button><button class="tile add bf" data-a="newFood">+ Something new<small>A label, a batch you cooked, takeout</small></button></div>`;
  h += `<div class="srch">${icon.srch}<input id="q" type="search" placeholder="Or search all foods" value="${esc(query)}" autocomplete="off" aria-label="Search your foods and the full food list"></div><div id="results">${results()}</div>`;

  const menu = menuFoods();
  if (!menu.some(f => !f.kind) && !S.log.length && !S.starterDone && !PRESET && LISTERR) h += `<section class="card"><b style="font-size:calc(var(--u)*17)">Start your menu</b><p class="note" style="margin:6px 0 8px">Your menu holds the foods you have often, so logging them is one tap. Pick a way to begin. You can add, change or remove foods any time.</p>
    <button class="go" data-a="starter">Start with ${STARTER.length} everyday foods</button><p class="note" style="margin:2px 0 8px">Eggs, Greek yogurt, cheddar, milk, peanut butter, banana, apple, applesauce, cooked carrots and squash, toast, oats, rice, chicken, tuna, pretzel crackers and more, with numbers from the USDA food list.</p>
    <button class="go alt" data-a="pickMenu">Load a menu someone shared</button><input type="file" id="ldm" accept=".json,application/json" hidden tabindex="-1" aria-hidden="true">
    <button class="go alt" data-a="starterSkip">Start with an empty menu</button><p class="note" id="stmsg" role="status"></p></section>`;
  const uc = useCounts(), usedB = new Set(S.log.map(e => e.kind).filter(Boolean));
  const shown = f => !isBuild(f.kind) || usedB.has(f.kind) || f.bshow || editMenu;
  { const u14 = useCounts(14), often = menu.filter(f => u14[f.id]).sort((a, b) => u14[b.id] - u14[a.id] || a.name.localeCompare(b.name)).slice(0, 6);
    if (often.length >= 3) h += S.oftenHide ? `<button class="gh" data-a="oftenShow" aria-expanded="false"><span>Often <small>${often.length}</small></span><span class="chev">Open<span aria-hidden="true"> ⌄</span></span></button>`
      : `<div class="often"><div class="oh"><span role="heading" aria-level="2">Often</span><small>your top 6, last 2 weeks</small><button class="lk" data-a="oftenHide" aria-expanded="true" style="margin-left:auto;font-size:calc(var(--u)*13);min-height:36px">Close<span aria-hidden="true"> ⌃</span></button></div><div class="mn">${often.map(f => `<button class="tile${gotCls(f.id)}" data-tap="${f.id}"><b>${esc(f.name)}</b><span>${esc(f.batchLeft ? batchTileSub(f) : f.usual || '')}</span></button>`).join('')}</div></div>`; }
  h += GROUPS.map(g => { const L = menu.filter(f => groupOf(f) === g && shown(f)).sort((a, b) => (uc[b.id] || 0) - (uc[a.id] || 0) || a.name.localeCompare(b.name)); if (!L.length) return '';
    const showHead = true, open = !showHead || (S.openGroups || []).includes(g);
    const tiles = `<div class="mn">${L.map(f => `<button class="tile${editMenu ? ' ed' : ''}${gotCls(f.id)}" data-tap="${f.id}"><b>${esc(f.name)}</b><span>${f.batchLeft ? esc(batchTileSub(f)) : f.until ? `leftovers, until ${esc(shortDate(f.until))}` : (f.brands && f.brand ? esc(f.brand) + ' · ' : '') + esc(f.usual || '')}</span></button>`).join('')}${g !== 'Build a meal' && showHead ? `<button class="tile add" data-addin="${esc(g)}">+ Add to ${esc(g)}<small>For today, your menu or both</small></button>` : ''}</div>`;
    if (!showHead) return tiles;
    if (!open) return `<button class="gh" data-grp="${esc(g)}" aria-expanded="false"${GROUP_TIPS[g] ? ` title="${esc(GROUP_TIPS[g])}"` : ''}><span>${esc(g)} <small>${L.length}</small></span><span class="chev" aria-hidden="true">Open<span aria-hidden="true"> ⌄</span></span></button>`;
    return `<div class="grp"><button class="gh" data-grp="${esc(g)}" aria-expanded="true"${GROUP_TIPS[g] ? ` title="${esc(GROUP_TIPS[g])}"` : ''}><span>${esc(g)} <small>${L.length}</small></span><span class="chev">Close<span aria-hidden="true"> ⌃</span></span></button>${GROUP_TIPS[g] ? `<p class="note gtip">${esc(GROUP_TIPS[g][0].toUpperCase() + GROUP_TIPS[g].slice(1))}.</p>` : ''}${tiles}${L.length > 4 ? `<button class="gclose" data-grp="${esc(g)}">Close ${esc(g)}<span aria-hidden="true"> ⌃</span></button>` : ''}</div>`; }).join('');
  h += '</section>';

  if (D.show.todaySoFar) {
    h += '<section class="zone z4" aria-label="Today so far">';
    h += `<div class="mh" style="margin-top:2px;align-items:center"><span role="heading" aria-level="2">${isToday ? 'Today so far' : 'What you had'}</span></div>`;
    h += dayListShort(day);
    h += `<button class="go alt" data-a="addToday" style="margin-top:8px">+ Add to ${isToday ? 'today' : esc(shortDate(day))}</button>`;
    if (!list.length && entriesOn(addDays(day, -1)).length) h += `<div class="center"><button class="lk" data-a="again" style="font-size:calc(var(--u)*14)">Same as yesterday</button></div>`;
    if (list.length) h += `<div class="center" style="gap:14px;display:flex;justify-content:center;flex-wrap:wrap"><button class="lk" data-a="dayPage" style="font-size:calc(var(--u)*14)">See the full day</button>${entriesOn(addDays(day, -1)).length ? '<button class="lk" data-a="again" style="font-size:calc(var(--u)*14)">Same as yesterday</button>' : ''}<button class="lk" data-a="clearDay" style="color:var(--mut);font-size:calc(var(--u)*14)">Clear ${isToday ? "today's" : "this day's"} list</button></div>`;
    h += '</section>';
  }
  paint(h + tabBar());
}
function tabBar() {
  return `<nav class="tabs" aria-label="Sections"><button data-tab="today" aria-current="${tab === 'today' ? 'page' : 'false'}">${icon.day}Today</button><button data-tab="week" aria-current="${tab === 'week' ? 'page' : 'false'}">${icon.week}Week</button>${trackOn('output') ? `<button data-tab="output" aria-current="${tab === 'output' ? 'page' : 'false'}">${icon.out}Output</button>` : ''}<button data-tab="patterns" aria-current="${tab === 'patterns' ? 'page' : 'false'}">${icon.pat}${PAT_NAME}</button></nav>`;
}

/* ---------- rows for logged food: short on Today, full on the day page ---------- */
const shortRow = e => { const x = (e.parts || []).length, sm = isBuild(e.kind);
  return `<button class="row cmp" data-entry="${e.id}"><span class="t">${time12(e.time)}</span><span class="nm">${esc(e.name)}${x && !sm ? ` <small>+ ${x} more</small>` : ''}</span><span class="n">${fmt(sumOf(e, 'cal'))} cal · ${fmt1(sumOf(e, 'pro'))} g</span></button>`; };
const drinkRow = d => `<button class="row cmp" data-drink="${d.id}"><span class="t">${time12(d.time)}</span><span class="nm">${esc(drinkName(d))} <small class="dtag">Drink</small></span><span class="n">${d.cal ? `${fmt(d.cal)} cal${d.pro ? ' · ' + fmt1(d.pro) + ' g' : ''}` : mlText(d.ml)}</span></button>`;
// A1 (A, 2026-12-11), as refined the same day: Today lists what you had and took (food, drinks, meds) by time; the day's page shows everything, by time or by kind (S.dayView).
const dayMode = () => S.dayView === 'kind' ? 'kind' : 'time';
const viewSeg = () => `<div class="seg sm" role="group" aria-label="Show the day"><button data-a="dayView" data-v="time" aria-pressed="${dayMode() === 'time'}">By time</button><button data-a="dayView" data-v="kind" aria-pressed="${dayMode() === 'kind'}">By kind</button></div>`;
const outShort = o => `<button class="row cmp" data-out="${o.id}"><span class="t">${time12(o.time)}</span><span class="nm">${esc(consOf(o.score))} <small class="dtag dto">Output</small></span><span class="n">${o.ml ? o.ml + ' ml' : ''}</span></button>`;
const medShort = m => { const k = entryKind(m); return `<button class="row cmp" data-med="${m.id}"><span class="t">${time12(m.time)}</span><span class="nm">${esc(m.name)} <small class="dtag dtm">${kindWord(k)}</small></span><span class="n">${esc(k === 'act' ? actMins(m) || 'done' : medAmt(m))}</span></button>`; };
const planShort = (d, { t, tm }) => { const sk = planSkipped(d, t, tm); return `<div class="row cmp"><span class="t">${time12(tm)}</span><span class="nm">${esc(t.name)} <small class="dtag dtm">${kindWord(kindOf(t))}</small></span><span class="n" style="color:var(--mut)">${sk ? 'skipped' : isAct(t) ? 'daily, done' : 'daily, counted'}</span></div>`; };
function dayListShort(d) {
  const isT = d === todayStr(), L = entriesOn(d), dk = trackOn('drinks') ? drinksOn(d) : [], os = []; // A (2026-12-11): Today is for what you have and take; output stays on its own tab and on the day's page
  const ms = trackOn('meds') ? medsOn(d) : [], ps = trackOn('meds') ? planOpen(d).filter(x => planSkipped(d, x.t, x.tm) || planDone(d, x.t, x.tm)) : [];
  if (!L.length && !dk.length && !os.length && !ms.length && !ps.length) return `<div class="ls"><p class="empty">${isT ? 'Nothing yet today. Every bite counts.' : 'Nothing logged on this day.'}</p></div>`;
  const food = L.map(e => [e.time, shortRow(e)]), drink = dk.map(x => [x.time, drinkRow(x)]), med = ms.map(m => [m.time, medShort(m)]).concat(ps.map(x => [x.tm, planShort(d, x)])), out = os.map(o => [o.time, outShort(o)]);
  const newest = A => A.slice().sort((a, b) => tk(a[0]) < tk(b[0]) ? 1 : tk(a[0]) > tk(b[0]) ? -1 : 0).map(x => x[1]).join('');
  return `<p class="note" style="margin:0 2px 6px">Food, drinks, meds and activities, newest first. Tap one for details, or See the full day for everything by time or by kind.</p><div class="ls">${newest([...food, ...drink, ...med, ...out])}</div>`;
}
const fullRow = e => `<button class="row" data-entry="${e.id}"><span><span class="t">${time12(e.time)}</span>${esc(e.name)}${!isBuild(e.kind) && (e.parts || []).length ? ' <b style="font-weight:500;color:var(--mut)">+ ' + esc(e.parts.map(p => p.name).join(', ')) + '</b>' : ''}${entryEst(e) ? '<em class="e">estimate</em>' : ''}<small>${isBuild(e.kind) ? esc(e.parts.map(p => (p.portion ? p.portion + ' ' : '') + p.name).join(' · ')) : esc(e.portion) + (e.parts || []).map(p => ' · ' + esc(p.portion) + ' ' + esc(p.name)).join('')}</small>${e.notes.map(n => `<span class="tg">${esc(n)}</span>`).join('')}</span><span class="n">${fmt(sumOf(e, 'cal'))} cal<br>${fmt1(sumOf(e, 'pro'))} g</span></button>`;

/* ---------- Patterns tab (part 1): worked out on the phone each time it opens, from the saved diary. Nothing is sent anywhere. ----------
   Rules from docs/patterns-page-design.md: output is read only on days with at least one emptying logged; days marked skip/odd are left out;
   trend needs 4 output days in each of the last two weeks and a difference of 1 point or more; days are ranked only with 2 or more emptyings. */
let dayFrom = null, patView = null;
const PAT_NAME = 'Patterns';
// the first day anything was logged; counts never reach back before it
const firstUsed = () => [...S.log, ...(S.drinks || []), ...(S.outputs || [])].reduce((m, x) => x.date && x.date < m ? x.date : m, todayStr());
function patDays(n) {
  const f0 = firstUsed(); const out = []; for (let i = n - 1; i >= 0; i--) { const d = addDays(todayStr(), -i); if (dayMarkOf(d) || d < f0) continue;
    const os = (S.outputs || []).filter(o => o.date === d && o.score), L = entriesOn(d), t = dayTotals(d), ml = drinksOn(d).reduce((s, x) => s + (x.ml || 0), 0);
    const om = outMl(d); out.push({ d, n: os.length, avg: os.length ? os.reduce((s, o) => s + o.score, 0) / os.length : null, food: L.length, cal: t.cal, pro: t.pro, tg: targetFor(d), ml, oml: om.n ? om.ml : 0, omlAll: om.n && om.n === om.all }); }
  return out; }
/* ---------- A3, B1 (A, 2026-12-13): Patterns gets colour and a small picture beside each line. The words stay and carry the meaning;
   pictures are hidden from screen readers. Each section has a soft tint and an icon; inside, one colour means thicker (--thk),
   one thinner (--thn), one target reached (--ok). Both can be switched off in the design panel (?dev). ---------- */
const PIC = () => D.show.patternPictures !== false;
const SEC_IC = { wk: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4M9 15.5l2 2 4-4"/>', tip: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/>',
  out: '<path d="M3 17l5-6 4 4 4-7 5 5"/>', mat: '<circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5"/>', days: '<circle cx="8.5" cy="8.5" r="3"/><path d="M8.5 2.5v1.2M2.5 8.5h1.2M4.3 4.3l.9.9M12.7 4.3l-.9.9"/><path d="M8 20h9a3.5 3.5 0 0 0 0-7 5 5 0 0 0-9.4 1.6A2.8 2.8 0 0 0 8 20z"/>' };
const secHead = (k, title, small) => `<div class="mh"><span role="heading" aria-level="2"><i class="pic" aria-hidden="true"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${SEC_IC[k]}</svg></i>${title}</span>${small ? `<small>${small}</small>` : ''}</div>`;
const secOpen = (k, hue) => `<div class="pz pz-${k}" style="--h:var(${hue})">`;
const svgA = (w, h, body, cls) => `<svg class="pvz${cls ? ' ' + cls : ''}" aria-hidden="true" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`;
// one dot per day, oldest first, 7 to a row: filled when it counts. Past a month, a bar instead.
function picDots(flags, col) {
  if (!PIC() || !flags.length) return ''; const n = flags.length;
  if (n > 35) return picBar(flags.filter(Boolean).length / n, col);
  const st = 11, r = 4, rows = Math.ceil(n / 7), W = Math.min(n, 7) * st, H = rows * st;
  return svgA(W, H, flags.map((f, i) => { const cx = (i % 7) * st + st / 2, cy = Math.floor(i / 7) * st + st / 2;
    return f ? `<circle cx="${cx}" cy="${cy}" r="${r}" style="fill:var(${col})"/>` : `<circle cx="${cx}" cy="${cy}" r="${r - .75}" fill="none" stroke-width="1.5" style="stroke:var(--mut);opacity:.45"/>`; }).join('')); }
function picBar(frac, col, w = 84) { if (!PIC()) return ''; const f = Math.max(0, Math.min(1, frac));
  return svgA(w, 10, `<rect x="0" y="1" width="${w}" height="8" rx="4" style="fill:var(--line)"/><rect x="0" y="1" width="${Math.max(f ? 8 : 0, w * f).toFixed(1)}" height="8" rx="4" style="fill:var(${col})"/>`); }
function picRing(frac, col) { if (!PIC()) return ''; const f = Math.max(0, Math.min(1, frac)), R = 13, C = 2 * Math.PI * R;
  return svgA(34, 34, `<circle cx="17" cy="17" r="${R}" fill="none" stroke-width="5" style="stroke:var(--line)"/><circle cx="17" cy="17" r="${R}" fill="none" stroke-width="5" stroke-linecap="round" stroke-dasharray="${(C * f).toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 17 17)" style="stroke:var(${col})"/>`); }
// small columns, one per day, for amounts (drinks, measured output)
function picCols(vals, col) { if (!PIC() || vals.length < 2) return ''; const W = 84, H = 24, mx = Math.max(...vals) || 1, w = W / vals.length;
  return svgA(W, H, vals.map((v, i) => `<rect x="${(i * w + w * .15).toFixed(1)}" y="${(H - Math.max(2, H * v / mx)).toFixed(1)}" width="${(w * .7).toFixed(1)}" height="${Math.max(2, H * v / mx).toFixed(1)}" rx="${Math.min(2, w * .3).toFixed(1)}" style="fill:var(${col})"/>`).join('')); }
function picLine(vals, col) { if (!PIC() || vals.length < 2) return ''; const W = 84, H = 24, lo = Math.min(...vals), hi = Math.max(...vals), sp = hi - lo || 1;
  const pt = (v, i) => [(3 + (W - 6) * i / (vals.length - 1)).toFixed(1), (H - 4 - (H - 8) * (v - lo) / sp).toFixed(1)];
  return svgA(W, H, `<path d="${vals.map((v, i) => (i ? 'L' : 'M') + pt(v, i).join(',')).join('')}" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="stroke:var(${col})"/>${(() => { const [x, y] = pt(vals[vals.length - 1], vals.length - 1); return `<circle cx="${x}" cy="${y}" r="3" style="fill:var(${col})"/>`; })()}`); }
// where an average sits on the 1 (watery) to 10 (formed) scale, with a tick for your overall average
function picScale(v, ref, col) { if (!PIC() || v == null) return ''; const W = 150, x = s => 5 + (W - 10) * (Math.max(1, Math.min(10, s)) - 1) / 9;
  return svgA(W, 14, `<rect x="0" y="4.5" width="${W}" height="5" rx="2.5" style="fill:var(--line)"/>${ref != null ? `<rect x="${(x(ref) - 1).toFixed(1)}" y="1" width="2" height="12" rx="1" style="fill:var(--mut)"/>` : ''}<circle cx="${x(v).toFixed(1)}" cy="7" r="5" stroke-width="2" style="fill:var(${col});stroke:var(--surf)"/>`, 'pscale'); }
// two amounts side by side (this one, the other one), each labelled
function picPair(a, b, la, lb, col) { if (!PIC()) return ''; const mx = Math.max(a, b) || 1, W = 84;
  const bar = (v, y, c, l) => `<rect x="0" y="${y}" width="${Math.max(4, W * v / mx).toFixed(1)}" height="7" rx="3.5" style="fill:var(${c})"/><text x="0" y="${y - 2}" font-size="8.5" style="fill:var(--mut)">${l}</text>`;
  return svgA(W, 34, bar(a, 10, col, la) + bar(b, 27, '--mut', lb)); }
function picIcon(path, col) { if (!PIC()) return ''; return `<i class="pti" aria-hidden="true" style="color:var(${col})"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${path}</svg></i>`; }
const IC_STAR = '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>';
// colour for a consistency: thinner side blue, thicker side warm, middle in between
const consCol = v => `color-mix(in srgb,var(--thk) ${Math.round(Math.max(0, Math.min(1, (v - 1) / 9)) * 100)}%,var(--thn))`;
const dirIcon = k => !PIC() ? '' : `<i class="pdir-i ${k}" aria-hidden="true"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">${k === 'same' ? '<path d="M5 12h14"/>' : k === 'thk' ? '<path d="M12 19V5M6 11l6-6 6 6"/>' : '<path d="M12 5v14M6 13l6 6 6-6"/>'}</svg></i>`;
const kindHead = (k, words, first) => `<p class="pkind ${k}" style="margin:${first ? 0 : 12}px 0 4px">${dirIcon(k)}${words}</p>`;
function patChart(days) {
  const pts = days.filter(x => x.avg != null); if (pts.length < 2) return '';
  const W = 340, H = 150, l = 30, r = 8, tp = 10, bt = 22, x = i => l + (W - l - r) * (days.length === 1 ? 0.5 : i / (days.length - 1)), y = v => tp + (H - tp - bt) * (1 - (v - 1) / 9);
  const idx = new Map(days.map((dd, i) => [dd.d, i]));
  const roll = pts.map(p => { const from = addDays(p.d, -6), w = pts.filter(q => q.d >= from && q.d <= p.d); return [p.d, w.reduce((s, q) => s + q.avg, 0) / w.length]; });
  const line = roll.map(([d, v], i) => `${i ? 'L' : 'M'}${x(idx.get(d)).toFixed(1)},${y(v).toFixed(1)}`).join('');
  const grid = [[2, 'Watery'], [4, 'Loose'], [7, 'Thick'], [9, 'Formed']].map(([v, w]) => `<line x1="${l}" x2="${W - r}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)" stroke-width="1"/><text x="${l - 4}" y="${y(v) + 3.5}" text-anchor="end" font-size="10" fill="var(--mut)">${w}</text>`).join('');
  const lab = [days[0], days[days.length - 1]].map((dd, k) => `<text x="${k ? W - r : l}" y="${H - 6}" text-anchor="${k ? 'end' : 'start'}" font-size="10" fill="var(--mut)">${esc(shortDate(dd.d))}</text>`).join('');
  const dots = pts.map(p => `<circle cx="${x(idx.get(p.d)).toFixed(1)}" cy="${y(p.avg).toFixed(1)}" r="4.5" stroke="var(--surf)" stroke-width="2" style="fill:${consCol(p.avg)}"><title>${esc(shortDate(p.d))}: ${esc(consOf(Math.round(p.avg)))}, average ${fmt1(p.avg)}, ${p.n} ${p.n === 1 ? 'emptying' : 'emptyings'}</title></circle>`).join('');
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Consistency each day, with a 7-day average line" style="display:block;overflow:visible;margin:6px 0 2px">${grid}${lab}<path d="${line}" fill="none" stroke="var(--pro)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>${dots}</svg>
    <p class="note" style="margin:0">Dots: each day's average, bluer when thinner and warmer when thicker. Line: the 7-day average. Higher is thicker.</p>`; }
// part 2: foods and drinks worth a look, and things to ask about. Hospital lists are quoted, never turned into instructions.
const UCLH = 'https://www.uclh.nhs.uk/patients-and-visitors/patient-information-pages/dietary-advice-patients-ileostomy';
const ACS_SAFE = 'https://www.canada.ca/en/health-canada/services/food-nutrition/food-safety/safe-food-handling-tips/food-safety-resources/weakened-immune-system.html'; // Health Canada (was the American Cancer Society until 2026-12-09)
const SOUTHLAKE = 'https://uhn.ca/PrincessMargaret/Networks/Documents/Southlake/Managing_High_Output_Ostomy_SL.pdf';
// Canadian sources first (four-eyes review, 2026-12-09): each tip names the first of these that lists every food in it; UCLH (UK) only for foods neither lists
const NSH_BOWEL = 'https://www.nshealth.ca/sites/default/files/documents/1415-2026.03.05.pdf', AHS_ILEO = 'https://www.albertahealthservices.ca/assets/info/nutrition/if-nfs-eating-well-after-ileostomy-surgery.pdf';
const TIP_SRC = { thick: [[NSH_BOWEL, 'Nova Scotia Health', 'Nova Scotia Health, nutrition guidelines after bowel surgery (2026)', ['potatoes', 'white pasta or noodles', 'white rice', 'bananas', 'porridge', 'smooth peanut butter', 'mild cheese', 'applesauce', 'tapioca pudding']],
  [AHS_ILEO, 'Alberta Health Services', 'Alberta Health Services, eating well after ileostomy surgery', ['white bread or toast', 'white pasta or noodles', 'bananas', 'porridge', 'smooth peanut butter', 'mild cheese', 'applesauce', 'tapioca pudding', 'marshmallows']]],
  loose: [[AHS_ILEO, 'Alberta Health Services', 'Alberta Health Services, eating well after ileostomy surgery', ['caffeine', 'alcohol', 'spicy food']]] };
const tipSrc = (kind, labs) => (TIP_SRC[kind].find(x => labs.every(l => x[3].includes(l))) || [UCLH, 'UCLH', 'UCLH, dietary advice for patients with an ileostomy']);
const THICKEN = [[/potato(?!.*skin)(?!.*chip)/, 'potatoes'], [/white bread|toast|bagel|white roll|english muffin/, 'white bread or toast'], [/pasta|noodle|macaroni|spaghetti/, 'white pasta or noodles'], [/\brice\b(?!.*brown)/, 'white rice'], [/banana/, 'bananas'], [/porridge|oatmeal|\boats?\b|cream of wheat/, 'porridge'], [/potato chips|crisps|lay's/, 'crisps (potato chips)'], [/peanut butter/, 'smooth peanut butter'], [/cheddar|mozzarella|babybel|laughing cow|cheese string|mild cheese|cottage cheese|brie/, 'mild cheese'], [/applesauce|apple sauce/, 'applesauce'], [/tapioca/, 'tapioca pudding'], [/marshmallow/, 'marshmallows']];
const LOOSEN = [[/coffee|espresso|\btea\b|cola|energy drink/, 'caffeine'], [/beer|wine|alcohol|vodka|rum|whisk/, 'alcohol'], [/chocolate|cocoa/, 'large amounts of chocolate'], [/orange|grapefruit|lemon|lime|citrus|clementine|mandarin/, 'citrus'], [/spicy|chili|chilli|curry|sriracha|hot sauce|jalape/, 'spicy food'], [/salad|lettuce|raw/, 'raw vegetables'], [/grape/, 'grapes or grape juice'], [/prune/, 'prunes'], [/green bean|beans, snap/, 'green beans'], [/spinach/, 'spinach'], [/lentil|chickpea|kidney bean|black bean|baked bean|pulses/, 'pulses (beans and lentils)']];
const listHit = (L, nm) => { const n = nm.toLowerCase(); const m = L.find(([r]) => r.test(n)); return m ? m[1] : null; };
const atMs = (d, t) => new Date(`${d}T${t || '12:00'}`).getTime() + (t && t < LATE ? 864e5 : 0);
// B1 (A, 2026-12-11): one list of what might matter for output: foods, drinks and meds together, sorted into thicker after and thinner after.
// Same rule for all: had on 4 or more days (meds: taken 4 or more times), 3 or more emptyings in the window after, and 1.5 points or more from your average.
// Window: 2 to 8 hours after food or a drink, 2 to 12 hours after a med. Daily meds that count on their own are included at their set time.
function patMatter(days) {
  const keep = new Set(days.map(x => x.d)), outs = (S.outputs || []).filter(o => keep.has(o.date) && o.score), H = 3600e3;
  let h = secHead('mat', 'What might matter', 'output in the hours after');
  if (outs.length < 8) return { h: h + `<div class="ls"><p class="empty">Shows once you have more output logged next to your food, drinks and meds. Keep going as you are.</p></div>`, rows: [], near: null };
  const overall = outs.reduce((s, o) => s + o.score, 0) / outs.length, om = outs.map(o => [atMs(o.date, o.time), o]);
  const per = new Map();
  const eat = (key, name, kind, d, t, extra) => { if (!per.has(key)) per.set(key, { name, kind, days: new Set(), eats: [] }); const r = per.get(key); r.days.add(d); r.eats.push([d, t, extra]); };
  S.log.filter(e => keep.has(e.date)).forEach(e => allParts(e).forEach(p => { const f = p.foodId ? food(p.foodId) : null; if (f && isBuild(f.kind)) return; if (isBuild(p.kind)) return; eat('f:' + (p.foodId || p.name.toLowerCase()), f ? f.name : p.name, 'food', e.date, e.time); }));
  (S.drinks || []).filter(x => keep.has(x.date)).forEach(x => eat('d:' + x.type, drinkName(x), 'drink', x.date, x.time));
  (S.meds || []).filter(m => keep.has(m.date)).forEach(m => eat('m:' + (m.typeId || m.name), (medTypes().find(t => t.id === m.typeId) || m).name, 'med', m.date, m.time, medAmt(m)));
  days.forEach(x => planOpen(x.d).filter(p => planDone(x.d, p.t, p.tm)).forEach(p => eat('m:' + p.t.id, p.t.name, 'med', x.d, p.tm, medAmt(p.t.sched))));
  const rows = [], meds = [];
  per.forEach((r, key) => { const win = r.kind === 'med' ? 12 : 8, seen = new Map(), byDay = new Map();
    r.eats.forEach(([d, t]) => { const t0 = atMs(d, t); om.forEach(([ms, o]) => { if (ms >= t0 + 2 * H && ms <= t0 + win * H) { seen.set(o.id, o); if (!byDay.has(d)) byDay.set(d, new Map()); byDay.get(d).set(o.id, o); } }); });
    const os = [...seen.values()], avg = os.length ? os.reduce((s, o) => s + o.score, 0) / os.length : null, n = r.kind === 'med' ? r.eats.length : r.days.size;
    const x = { key, name: r.name, kind: r.kind, sub: r.kind === 'med' ? kindOf(medTypes().find(t => 'm:' + t.id === key)) : null, n, avg, byDay, seen: os.length, win };
    if (r.kind === 'med') meds.push(x);
    if (n < 4 || os.length < 3) return;
    if (Math.abs(avg - overall) >= 1.5) rows.push(x); });
  const thick = rows.filter(x => x.avg > overall).sort((p, q) => q.avg - p.avg).slice(0, 4), thin = rows.filter(x => x.avg < overall).sort((p, q) => p.avg - q.avg).slice(0, 4);
  const tag = x => x.kind === 'med' ? `<small class="dtag dtm">${kindWord(x.sub)}</small>` : x.kind === 'drink' ? '<small class="dtag">Drink</small>' : '';
  const unit = x => x.kind === 'med' ? `${x.n} ${x.n === 1 ? 'time' : 'times'}` : `${x.n} days`;
  const row = x => `<details class="pfood ${x.avg > overall ? 'thk' : 'thn'}"><summary><b>${esc(x.name)}</b> ${tag(x)} <span class="note">(${unit(x)}, ${x.n >= 7 ? 'steadier hint' : 'early hint'})</span><br><span>Output ${x.win === 12 ? '2 to 12' : '2 to 8'} hours after averaged ${fmt1(x.avg)} (${esc(consOf(Math.round(x.avg)).toLowerCase())}). Your overall average: ${fmt1(overall)}.</span>${picScale(x.avg, overall, x.avg > overall ? '--thk' : '--thn')}</summary>
    <ul>${[...x.byDay.entries()].sort((p, q) => p[0] < q[0] ? 1 : -1).map(([d, m]) => { const v = [...m.values()]; return `<li><button class="lk" data-a="patDay" data-d="${d}" style="min-height:36px;padding:0">${esc(shortDate(d))}</button>: ${v.length} after, averaging ${fmt1(v.reduce((s, o) => s + o.score, 0) / v.length)}</li>`; }).join('')}</ul></details>`;
  h += `<section class="card">${thick.length ? `${kindHead('thk', 'Thicker after', true)}${thick.map(row).join('')}` : ''}${thin.length ? `${kindHead('thn', 'Thinner after', !thick.length)}${thin.map(row).join('')}` : ''}
    ${!thick.length && !thin.length ? '<p style="margin:0">Nothing stands out yet.</p>' : ''}`;
  // every med, even when it doesn't stand out, so nothing you take goes missing from this page
  const quiet = meds.filter(x => !rows.includes(x));
  if (quiet.length) h += `<p class="note" style="margin:12px 0 4px">${rows.some(x => x.kind === 'med') ? 'Other meds, supplements and activities' : 'Meds, supplements and activities'}</p>${quiet.map(x => `<p style="margin:4px 0 0"><b>${esc(x.name)}</b> <span class="note">(${unit(x)})</span><br><span>${x.avg == null ? 'No output logged in the 12 hours after yet.' : `Output 2 to 12 hours after averaged ${fmt1(x.avg)}, close to your overall ${fmt1(overall)}.`}</span>${picScale(x.avg, overall, '--mut')}</p>`).join('')}`;
  h += schedCompare(days);
  // drinks near meals (30 minutes, from the Southlake leaflet)
  let near = null; const meals = S.log.filter(e => keep.has(e.date));
  if ((S.drinks || []).length) { const dayAvg = new Map(); days.filter(x => x.n && x.d !== todayStr()).forEach(x => dayAvg.set(x.d, x.avg));
    const nearDays = new Set((S.drinks || []).filter(x => keep.has(x.date) && meals.some(e => e.date === x.date && Math.abs(atMs(e.date, e.time) - atMs(x.date, x.time)) <= 30 * 60e3)).map(x => x.date));
    const A = [...dayAvg].filter(([d]) => nearDays.has(d)).map(x => x[1]), B = [...dayAvg].filter(([d]) => !nearDays.has(d)).map(x => x[1]);
    if (A.length >= 3 && B.length >= 3) { near = { a: A.reduce((s, v) => s + v, 0) / A.length, b: B.reduce((s, v) => s + v, 0) / B.length }; h += `<div class="pvrow" style="margin-top:12px"><p style="margin:0">Days with a drink within 30 minutes of a meal: output averaged ${fmt1(near.a)}. Other days: ${fmt1(near.b)}.</p>${picPair(near.a, near.b, 'Drink near a meal', 'Other days', near.a < near.b ? '--thn' : '--thk')}</div>`; } }
  h += `<p class="note" style="margin:12px 0 0">Things to look into, not proof. A food, drink or med shows here once you've had it on 4 or more days and the output after it differs from your average by 1.5 points or more. Foods eaten together, amounts, timing and how you're feeling all play a part.</p></section>`;
  return { h, rows, near };
}
function patTips(rows, ranked, near, days) {
  const tips = [], hid = S.hideTips || {};
  if (ranked.length >= 4) { const best = ranked.slice(0, 3), names = best.map(x => new Set(entriesOn(x.d).flatMap(e => allParts(e).map(p => { const f = p.foodId ? food(p.foodId) : null; return (f ? f.name : p.name) || ''; }))));
    const worst = ranked.slice(-3).map(x => new Set(entriesOn(x.d).flatMap(e => allParts(e).map(p => { const f = p.foodId ? food(p.foodId) : null; return (f ? f.name : p.name) || ''; }))));
    // only foods that set the best days apart: on all of them, and not on most of the hardest days
    const common = [...names[0]].filter(n => names.every(s => s.has(n)) && worst.filter(s => s.has(n)).length < 2).map(n => [n, listHit(THICKEN, n)]).filter(x => x[1]);
    if (common.length) { const lab = [...new Set(common.map(x => x[1]))].slice(0, 2); const ts = tipSrc('thick', lab); tips.push({ v: picRing(1, '--thk'), k: 'best-' + lab.join(), t: `Hmm, interesting: your ${best.length} best days all had ${lab.join(' and ')}.`, s: `${ts[1]} lists ${lab.length > 1 ? 'both' : 'it'} among foods that may thicken output.`, src: ts[0], sn: ts[2] }); } }
  const thinRow = rows.filter(x => listHit(LOOSEN, x.name)).sort((p, q) => p.avg - q.avg)[0];
  if (thinRow && thinRow.avg < (S.outputs || []).reduce((s, o) => s + o.score, 0) / Math.max(1, (S.outputs || []).length)) { const l = listHit(LOOSEN, thinRow.name); const ts = tipSrc('loose', [l]); tips.push({ v: dirIcon('thn'), k: 'loose-' + thinRow.key, t: `Hmm: output after ${thinRow.name.toLowerCase()} tends to be thinner for you (averaging ${fmt1(thinRow.avg)}).`, s: `${ts[1]} lists ${l} among things that may ${ts[0] === UCLH ? 'loosen' : 'increase'} output.`, src: ts[0], sn: ts[2] }); }
  if (near && near.b - near.a >= 1) tips.push({ v: picPair(near.a, near.b, 'Drink near a meal', 'Other days', '--thn'), k: 'drinks-near', t: `Interesting: on days you had a drink within 30 minutes of a meal, output averaged ${fmt1(near.a)}, compared with ${fmt1(near.b)} on other days.`, s: 'A Southlake leaflet suggests waiting 30 minutes before and after meals to drink.', src: SOUTHLAKE, sn: 'Southlake Regional Health Centre, managing a high output ostomy' });
  // measured output (only days where every emptying had an amount): this week against last, and next to drinks
  if (trackOn('output')) { const M = days.filter(x => x.omlAll && x.d !== todayStr()), avgOf = L => L.reduce((a, x) => a + x.oml, 0) / L.length;
    const wA = M.filter(x => x.d >= addDays(todayStr(), -7)), wB = M.filter(x => x.d < addDays(todayStr(), -7) && x.d >= addDays(todayStr(), -14));
    if (wA.length >= 3 && wB.length >= 3 && Math.abs(avgOf(wA) - avgOf(wB)) >= 250) { const up = avgOf(wA) > avgOf(wB);
      tips.push({ v: picPair(avgOf(wA), avgOf(wB), 'This week', 'Week before', '--pro'), k: 'oml-wk-' + (up ? 'up' : 'down') + '-' + wA[0].d, t: `Hmm: your measured output is ${up ? 'up' : 'down'} this week, about ${mlText(avgOf(wA))} a day, ${up ? 'from' : 'down from'} ${mlText(avgOf(wB))} the week before.`, s: `From ${wA.length + wB.length} days where you measured every emptying.` }); }
    const MD = M.filter(x => x.ml);
    if (MD.length >= 3) tips.push({ v: picPair(avgOf(MD), MD.reduce((a, x) => a + x.ml, 0) / MD.length, 'Output', 'Drinks', '--pro'), k: 'oml-dk-' + MD.length, t: `On the ${MD.length} days you measured every emptying, output was about ${mlText(avgOf(MD))} a day and your drinks were about ${mlText(MD.reduce((a, x) => a + x.ml, 0) / MD.length)}.`, s: 'Drinks count what you logged under Drinks. Food has water in it too, so this is a rough side-by-side.' }); }
  tips.push(...foodTips(days));
  const show = tips.filter(x => !hid[x.k]).slice(0, 4);
  let h = secOpen('tip', '--bon') + secHead('tip', 'Worth noticing', 'little things from your own diary');
  h += show.length ? show.map(x => `<section class="card ptip"><div class="pvrow"><div><p style="margin:0;font-weight:600">${esc(x.t)}</p>${x.s ? `<p class="note" style="margin:4px 0 0">${esc(x.s)}</p>` : ''}</div>${x.v || ''}</div><div style="display:flex;gap:14px;flex-wrap:wrap;margin-top:6px">${x.src ? `<a class="lk" href="${x.src}" target="_blank" rel="noopener" style="padding:8px 0;min-height:auto">Source: ${esc(x.sn)}</a>` : ''}<button class="lk" data-a="hideTip" data-k="${esc(x.k)}" style="color:var(--mut);padding:8px 0;min-height:auto">Hide this note</button></div></section>`).join('')
    : `<div class="ls"><p class="empty">Nothing stands out yet. Notes show up here as your diary grows, usually after a week or so.</p></div>`;
  return h + `<p class="note" style="margin:8px 2px 14px">Casual notes, not proof. They count what you logged, so they're only as complete as your diary.</p></div>`;
}
// notes from food and drinks alone, so this page helps even without Output
function foodTips(days) {
  const tips = [], past = days.filter(x => x.food && x.tg && x.d !== todayStr());
  const namesOn = d => new Set(entriesOn(d).map(e => { const f = e.foodId ? food(e.foodId) : null; return (f ? f.name : e.name) || ''; }).filter(Boolean));
  const split = (k, word) => { const hit = past.filter(x => reached(x[k], x.tg[k])), miss = past.filter(x => x[k] < x.tg[k]); if (hit.length < 3 || miss.length < 3) return null;
    const H = hit.map(x => namesOn(x.d)), M = miss.map(x => namesOn(x.d)), all = new Set(H.flatMap(x => [...x]));
    const best = [...all].map(n => [n, H.filter(x => x.has(n)).length, M.filter(x => x.has(n)).length]).filter(([, a, b]) => a / H.length >= 0.6 && b / M.length <= 0.34).sort((p, q) => (q[1] / H.length - q[2] / M.length) - (p[1] / H.length - p[2] / M.length))[0];
    return best ? { v: picRing(best[1] / H.length, '--ok'), k: `${k}-${best[0]}`, t: `Hmm, interesting: on ${best[1]} of the ${H.length} days you reached your ${word} target, you had ${best[0]}. It was on ${best[2]} of the ${M.length} other days.`, s: '' } : null; };
  const a = split('pro', 'protein'); if (a) tips.push(a);
  const b = split('cal', 'calorie'); if (b && (!a || b.k.slice(4) !== a.k.slice(4))) tips.push(b);
  // the food doing the most for protein
  const per = new Map(); days.filter(x => x.food).forEach(x => entriesOn(x.d).forEach(e => { const f = e.foodId ? food(e.foodId) : null, n = (f ? f.name : e.name) || ''; const r = per.get(n) || { g: 0, days: new Set() }; r.g += sumOf(e, 'pro'); r.days.add(x.d); per.set(n, r); }));
  const top = [...per].filter(([, r]) => r.days.size >= 3).sort((p, q) => q[1].g - p[1].g)[0];
  if (top) tips.push({ v: picIcon(IC_STAR, '--pro'), k: 'top-pro-' + top[0], t: `Your protein hero lately: ${top[0]}, with about ${fmt(top[1].g)} g over ${top[1].days.size} days.`, s: '' });
  // when the calories come in
  const late = days.filter(x => x.food >= 3 && x.cal > 0 && x.d !== todayStr()).map(x => entriesOn(x.d).filter(e => e.time >= '18:00' || (e.time && e.time < LATE)).reduce((s, e) => s + sumOf(e, 'cal'), 0) / x.cal);
  if (late.length >= 5) { const avg = late.reduce((s, v) => s + v, 0) / late.length; if (avg >= 0.5) tips.push({ v: picRing(avg, '--bon'), k: 'late', t: `About ${fmt(avg * 100)}% of your calories tend to come after 6 pm.`, s: '' }); else if (avg <= 0.2) tips.push({ v: picRing(1 - avg, '--bon'), k: 'early', t: `Most of your calories come before 6 pm. Evenings are on the light side.`, s: '' }); }
  return tips;
}
function renderPatterns() {
  const span = S.patSpan || 14, days = patDays(span), od = days.filter(x => x.n);
  const outOn = trackOn('output');
  let h = `<header class="top"><h1>${PAT_NAME}<span class="d">Worked out on this phone from your diary</span></h1><button class="ic" data-a="settings" aria-label="Settings">${icon.gear}</button></header>
    <div class="seg" style="margin-bottom:10px">${[[14, '2 weeks'], [28, '4 weeks'], [90, '3 months']].map(([n, w]) => `<button data-a="patSpan" data-n="${n}" aria-pressed="${span === n}">${w}</button>`).join('')}</div>`;
  // early on, one friendly line instead of a page of empty sections
  const pastUsed = days.filter(x => x.d !== todayStr() && (x.food || x.n || x.ml)).length;
  if (pastUsed < 3) {
    h += `<section class="card"><b>Patterns fill in as you go</b><p style="margin:6px 0 0">After a few days of logging, this page shows how often you reach your targets, foods worth noticing${outOn ? ', and how output is going' : ''}. Today joins once it's over.</p><p class="note" style="margin:8px 0 0">${pastUsed ? `${pastUsed} ${pastUsed === 1 ? 'day' : 'days'} so far. It starts at 3.` : 'Nothing to count yet.'}</p></section>`;
    if (trackOn('weight')) { const last = weightsSorted().pop(); h += `<div class="mh" role="heading" aria-level="2">Weight</div><section class="card"><p style="margin:0">${last ? `Latest: ${wShow(last.kg)} on ${esc(shortDate(last.date))}. A trend shows after 2 weigh-ins a week or more apart.` : 'No weigh-ins yet. Log one from the Week tab.'}</p></section>`; }
    paint(h + tabBar()); return;
  }
  // B1 (A, 2026-12-11): how the weeks went (targets, drinks, output, weight) in one card at the top; then worth noticing; then output;
  // then one "What might matter" list of foods, drinks and meds together; then better and harder days. Today joins once it's over (F1).
  const od0 = od.filter(x => x.d !== todayStr());
  const ranked = od0.filter(x => x.n >= 2).sort((p, q) => Math.abs(p.avg - q.avg) > 0.5 ? q.avg - p.avg : p.n - q.n);
  const pf = outOn ? patMatter(days) : { h: '', rows: [], near: null };
  h += `<button class="go alt" data-a="summary" style="margin:0 0 14px">My last 2 weeks: a summary to show or share</button>`;
  const fd = days.filter(x => x.food && x.d !== todayStr()), wt = fd.filter(x => x.tg), dk = days.filter(x => x.ml && x.d !== todayStr());
  const omd = days.filter(x => x.omlAll && x.d !== todayStr()), omp = days.filter(x => x.oml && !x.omlAll && x.d !== todayStr()).length;
  const past = days.filter(x => x.d !== todayStr());
  const cnt = [wt.length ? [`Protein target reached on ${wt.filter(x => reached(x.pro, x.tg.pro)).length} of ${wt.length} days.`, picDots(wt.map(x => reached(x.pro, x.tg.pro)), '--ok')] : '', wt.length ? [`Calorie target reached on ${wt.filter(x => reached(x.cal, x.tg.cal)).length} of ${wt.length} days.`, picDots(wt.map(x => reached(x.cal, x.tg.cal)), '--ok')] : '',
    dk.length ? [`Drinks: about ${mlText(dk.reduce((s, x) => s + x.ml, 0) / dk.length)} a day, on days you logged them.`, picCols(dk.map(x => x.ml), '--cal')] : '',
    outOn && past.length ? [`Output logged on ${od0.length} of ${past.length} days.`, picDots(past.map(x => !!x.n), '--ink')] : '',
    outOn && omd.length ? [`Measured output: about ${mlText(omd.reduce((s, x) => s + x.oml, 0) / omd.length)} a day, on ${omd.length} fully measured ${omd.length === 1 ? 'day' : 'days'}.`, picCols(omd.map(x => x.oml), '--mut')] : ''].filter(Boolean);
  if (trackOn('weight')) { const tr = weightTrend(Math.max(span, 28)), last = weightsSorted().pop();
    const wv = weightsSorted().filter(w => w.date >= addDays(todayStr(), -Math.max(span, 28))).map(w => w.kg);
    cnt.push(last ? [`Weight: ${wShow(last.kg)} on ${shortDate(last.date)}. ${tr ? trendWords(tr) : 'A trend shows after 2 weigh-ins a week or more apart.'}`, picLine(wv, '--pro')] : ['Weight: no weigh-ins yet. Log one from the Week tab.', '']); }
  h += secOpen('wk', '--ok') + secHead('wk', `How the ${span === 90 ? '3 months' : span / 7 + ' weeks'} went`) + `<section class="card"><ul class="pcnt pv">${cnt.map(c => `<li><span>${esc(c[0])}</span>${c[1]}</li>`).join('')}</ul><p class="note" style="margin:6px 0 0">Today joins once it's over. Days marked as not tracked or unusual are left out.${trackOn('weight') ? ' Weight is a straight line through your weigh-ins from at least the last 4 weeks, so one heavy or light morning doesn\'t swing it.' : ''}</p></section></div>`;
  h += patTips(pf.rows, outOn ? ranked : [], pf.near, days);
  // how output is going
  const wk = (a0, a1) => { const w = patDays(14).filter(x => x.n && x.d >= addDays(todayStr(), -a1) && x.d <= addDays(todayStr(), -a0)); return w.length >= 4 ? w.reduce((s, x) => s + x.avg, 0) / w.length : null; };
  const now = wk(0, 6), before = wk(7, 13);
  const dk2 = now == null || before == null ? '' : now - before >= 1 ? 'thk' : before - now >= 1 ? 'thn' : 'same';
  const say = now == null || before == null ? 'Not enough days yet. Log output on 4 days in each of the last two weeks to see a trend.'
    : now - before >= 1 ? `Thicker this week than last week (average ${fmt1(now)}, up from ${fmt1(before)}).`
    : before - now >= 1 ? `A bit thinner this week (average ${fmt1(now)}, down from ${fmt1(before)}).` : `About the same as last week (average ${fmt1(now)}).`;
  const perDay = od.length ? od.reduce((s, x) => s + x.n, 0) / od.length : 0;
  if (outOn) h += secOpen('out', '--pro') + secHead('out', 'Output') + `<section class="card"><b>How it's going</b><p class="pdir" style="margin:6px 0 0">${dk2 ? dirIcon(dk2) : ''}<span>${esc(say)}</span></p>${patChart(days)}
    ${od.length ? `<div class="pvrow" style="margin-top:8px"><p class="note" style="margin:0">About ${fmt1(perDay)} emptyings a day, on the ${od.length} ${od.length === 1 ? 'day' : 'days'} you logged output.</p>${PIC() ? svgA(Math.min(10, Math.round(perDay)) * 12, 14, Array.from({ length: Math.min(10, Math.round(perDay)) }, (_, i) => `<rect x="${i * 12 + 1}" y="1" width="9" height="12" rx="4.5" style="fill:var(--pro);opacity:.75"/>`).join('')) : ''}</div>` : ''}
    ${omd.length ? `<p class="note" style="margin:4px 0 0">Measured output: about ${mlText(omd.reduce((a, x) => a + x.oml, 0) / omd.length)} a day, on the ${omd.length} ${omd.length === 1 ? 'day' : 'days'} you measured every time${omp ? ` (${omp} other ${omp === 1 ? 'day was' : 'days were'} only partly measured, so ${omp === 1 ? "it's" : "they're"} left out)` : ''}.</p>` : ''}
    ${od.length ? `<details class="more"><summary>See the numbers</summary><table class="ptab"><thead><tr><th>Day</th><th>Consistency</th><th>Emptyings</th>${od.some(x => x.oml) ? '<th>Measured</th>' : ''}</tr></thead><tbody>${od.slice().reverse().map(x => `<tr><td>${esc(shortDate(x.d))}</td><td>${esc(consOf(Math.round(x.avg)))} (${fmt1(x.avg)})</td><td>${x.n}</td>${od.some(y => y.oml) ? `<td>${x.oml ? mlText(x.oml) + (x.omlAll ? '' : ' (part)') : ''}</td>` : ''}</tr>`).join('')}</tbody></table></details>` : ''}</section></div>`;
  if (pf.h) h += secOpen('mat', '--cal') + pf.h + '</div>';
  // better and harder days
  const drow = (x, k) => `<button class="row ${k}" data-a="patDay" data-d="${x.d}"><span><b>${esc(parseD(x.d).toLocaleDateString('en-CA', { weekday: 'long', month: 'short', day: 'numeric' }))}</b><small>${esc(consOf(Math.round(x.avg)))} (${fmt1(x.avg)}) · ${x.n} emptyings${x.food ? ` · ${fmt(x.cal)} cal, ${fmt1(x.pro)} g protein` : ''}${x.ml ? ` · ${mlText(x.ml)} drinks` : ''}${dayMedWords(x.d) ? ' · ' + esc(dayMedWords(x.d)) : ''}</small>${picScale(x.avg, null, k === 'thk' ? '--thk' : '--thn')}</span><span class="n">›</span></button>`;
  if (outOn) { h += secOpen('days', '--rose') + secHead('days', 'Better days and harder days', 'tap one to see the day in order');
    if (ranked.length >= 4) { const k = Math.min(3, Math.floor(ranked.length / 2));
      h += `<div class="ls"><div style="padding-top:8px">${kindHead('thk', 'Thickest output', true)}</div>${ranked.slice(0, k).map(x => drow(x, 'thk')).join('')}</div><div class="ls" style="margin-top:8px"><div style="padding-top:8px">${kindHead('thn', 'Thinnest output', true)}</div>${ranked.slice(-k).reverse().map(x => drow(x, 'thn')).join('')}</div>`; }
    else h += `<div class="ls"><p class="empty">Shows once you have 4 past days with at least 2 emptyings logged. You have ${ranked.length} so far.</p></div>`; h += '</div>'; }
  paint(`<div class="pat${D.show.patternColour !== false ? ' pcol' : ''}">${h}</div>` + tabBar());
}
/* ---------- R1: weight, once a week. Optional (Settings > What I track). Kept in kg; shown in kg or lb. ---------- */
const wUnit = () => S.wUnit === 'lb' ? 'lb' : 'kg';
const wShow = kg => wUnit() === 'lb' ? `${fmt1(kg * 2.20462)} lb` : `${fmt1(kg)} kg`;
const weightsSorted = () => (S.weights || []).slice().sort((a, b) => a.date < b.date ? -1 : 1);
// the trend: a straight line fitted through the weigh-ins in the span, so one heavy or light morning doesn't swing it
function weightTrend(spanDays, end) {
  const to = end || todayStr(), from = addDays(to, -spanDays), W = weightsSorted().filter(w => w.date >= from && w.date <= to);
  if (W.length < 2) return null;
  const xs = W.map(w => (parseD(w.date) - parseD(W[0].date)) / 864e5), n = W.length, mx = xs.reduce((a, b) => a + b, 0) / n, my = W.reduce((a, w) => a + w.kg, 0) / n;
  const den = xs.reduce((a, x) => a + (x - mx) ** 2, 0); if (den === 0 || xs[n - 1] < 6) return null;
  const slope = xs.reduce((a, x, i) => a + (x - mx) * (W[i].kg - my), 0) / den, days = xs[n - 1];
  return { change: slope * days, days, n, first: W[0], last: W[n - 1] };
}
const trendWords = tr => { const c = tr.change, wk = Math.round(tr.days / 7); const span = wk >= 2 ? `${wk} weeks` : `${Math.round(tr.days)} days`;
  const amt = wUnit() === 'lb' ? `${fmt1(Math.abs(c) * 2.20462)} lb` : `${fmt1(Math.abs(c))} kg`;
  const pct = tr.first && tr.first.kg ? Math.abs(c) / tr.first.kg * 100 : 0, ps = pct >= 0.95 ? ` (${fmt(pct)}%)` : pct >= 0.05 ? ` (${fmt1(pct)}%)` : '';
  return Math.abs(c) < 0.2 ? `Steady over ${span} (within ${wUnit() === 'lb' ? 'half a pound' : '0.2 kg'}).` : `${c > 0 ? 'Up' : 'Down'} about ${amt}${ps} over ${span}.`; };
function weightCard() {
  const W = weightsSorted(), last = W[W.length - 1], tr = weightTrend(28);
  const due = !last || last.date <= addDays(todayStr(), -7);
  return `<section class="card wtc"><div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap"><span><b>Weight</b><small class="note" style="display:block;margin:0">${last ? `${wShow(last.kg)} on ${esc(shortDate(last.date))}${last.time ? ` at ${time12(last.time)}` : ''}${tr ? '. ' + esc(trendWords(tr)) : ''}` : 'Once a week is plenty. Same time of day, same scale.'}</small></span>
    <button class="go ${due ? '' : 'alt'}" data-a="weight" style="width:auto;margin:0;padding:0 16px;min-height:44px">${due ? 'Log my weight' : 'Add or change'}</button></div></section>`;
}
// K1 (A, 2026-12-09): one weight a day, with the time it was taken; a new one that day replaces the earlier one
function weightSheet(date) {
  const W = weightsSorted().reverse(), d0 = date || todayStr(), w0 = (S.weights || []).find(w => w.date === d0), isT = d0 === todayStr();
  openSheet(`<h2>Log my weight</h2><p class="sub">Once a week is plenty, and one a day at most. The same time of day gives the fairest trend, like first thing in the morning; the time is saved too, so it's clear when it wasn't. It stays on this phone.</p>
    ${w0 ? `<p class="note" role="status" style="margin:0 0 6px;color:var(--ink)">Already logged for ${isT ? 'today' : esc(shortDate(d0))}: ${wShow(w0.kg)}${w0.time ? ` at ${time12(w0.time)}` : ''}. Saving replaces it.</p>` : ''}
    <div class="two"><div><label class="f" for="wv">Weight</label><input class="in" id="wv" inputmode="decimal" placeholder="${wUnit() === 'lb' ? 'e.g. 150' : 'e.g. 68.5'}"></div><div><label class="f">Unit</label><div class="seg" id="wu"><button data-u="kg" aria-pressed="${wUnit() === 'kg'}">kg</button><button data-u="lb" aria-pressed="${wUnit() === 'lb'}">lb</button></div></div></div>
    <div class="two"><div><label class="f" for="wd">Date</label><input class="in" id="wd" type="date" value="${d0}" max="${todayStr()}"></div><div><label class="f" for="wt">Time</label><input class="in" id="wt" type="time" value="${w0 && w0.time ? w0.time : isT ? nowTime() : ''}"></div></div>
    <p class="err" id="werr" role="alert"></p><button class="go" id="wok">Save</button>
    ${W.length ? `<label class="f" style="margin-top:18px">Earlier</label><div class="ls">${W.slice(0, 12).map(w => `<div class="row"><span>${esc(shortDate(w.date))}${w.time ? `<small>${time12(w.time)}</small>` : ''}</span><span class="n" style="display:flex;align-items:center;gap:6px">${wShow(w.kg)}<button class="ic" data-wx="${w.id}" aria-label="Remove ${esc(shortDate(w.date))}">×</button></span></div>`).join('')}</div>` : ''}`, sh => {
    $('#wu', sh).onclick = ev => { const b = ev.target.closest('[data-u]'); if (!b) return; S.wUnit = b.dataset.u; save(); sh.querySelectorAll('[data-u]').forEach(x => x.setAttribute('aria-pressed', x === b)); $('#wv', sh).placeholder = wUnit() === 'lb' ? 'e.g. 150' : 'e.g. 68.5'; };
    $('#wok', sh).onclick = () => { const v = num($('#wv', sh).value), d = $('#wd', sh).value || todayStr(), kg = wUnit() === 'lb' ? v / 2.20462 : v;
      if (!(kg > 20 && kg < 400)) { $('#werr', sh).textContent = `Type your weight in ${wUnit()}, like ${wUnit() === 'lb' ? '150' : '68.5'}.`; return; }
      const tm = $('#wt', sh).value || null, had = (S.weights || []).some(w => w.date === d);
      S.weights = (S.weights || []).filter(w => w.date !== d); S.weights.push({ id: uid(), date: d, kg: Math.round(kg * 100) / 100, ...(tm ? { time: tm } : {}) }); save(); closeSheet(); render(); toast(`Saved ${wShow(kg)}${tm ? ` at ${time12(tm)}` : ''}${had ? ', in place of the earlier one' : ''}`, null, () => weightSheet(d), 'Change'); };
    sh.querySelectorAll('[data-wx]').forEach(b => b.onclick = sureFn(b, () => { S.weights = S.weights.filter(w => w.id !== b.dataset.wx); save(); render(); weightSheet(); }));
  });
}

/* ---------- R5: when the last food was, a quiet line under the bars ---------- */
function lastFoodLine() {
  if (day !== todayStr()) return '';
  const L = entriesOn(day).filter(e => tk(e.time) <= tk(nowTime())); if (!L.length) return '';
  const t = L[0].time, [h, m] = tk(t).split(':').map(Number), now = new Date(), mins = (now.getHours() + (isLate() ? 24 : 0)) * 60 + now.getMinutes() - (h * 60 + m);
  const ago = mins < 45 ? 'just now' : mins < 90 ? 'about an hour ago' : `about ${Math.round(mins / 60)} hours ago`;
  return `<p class="note lastf">Last food at ${time12(t)}, ${ago}.</p>`;
}

/* ---------- R4: have the same again ---------- */
const MEALS = [['Breakfast', '00:00', '10:59'], ['Lunch', '11:00', '14:29'], ['Afternoon', '14:30', '16:59'], ['Supper', '17:00', '19:59'], ['Evening', '20:00', '23:59']];
const mealOf = t => (MEALS.find(m => t >= m[1] && t <= m[2]) || MEALS[0])[0];
function copyEntry(e, toDay, time) { const c = JSON.parse(JSON.stringify(e)); c.id = uid(); c.date = toDay; c.time = time; c.notes = []; return c; }
function againSheet() {
  const y = addDays(day, -1), L = entriesOn(y).slice().reverse();
  if (!L.length) { openSheet(`<h2>Same as yesterday</h2><p class="sub">Nothing was logged on ${esc(shortDate(y))}.</p><button class="go" id="ok">OK</button>`, sh => { $('#ok', sh).onclick = closeSheet; }); return; }
  const pick = new Set();
  const groups = MEALS.map(m => [m[0], L.filter(e => mealOf(e.time) === m[0])]).filter(g => g[1].length);
  openSheet(`<h2>Same as yesterday</h2>${whenBar('agtm', defTime())}<p class="sub">Tick what you're having again, with the same amounts.</p>
    ${groups.map(([g, es]) => `<div class="mh" style="margin:10px 2px 4px" role="heading" aria-level="3">${g}<button class="lk" data-ga="${g}" style="margin-left:auto;font-size:calc(var(--u)*13);min-height:36px">Tick all</button></div><div class="ls">${es.map(e => `<button class="row bz" data-ag="${e.id}" aria-pressed="false"><span>${esc(e.name)}<small>${time12(e.time)} · ${esc(isBuild(e.kind) ? 'as you built it' : e.portion)}${(e.parts || []).length && !isBuild(e.kind) ? ' + ' + e.parts.length + ' more' : ''}</small></span><span class="n">${fmt(sumOf(e, 'cal'))} cal<br>${fmt1(sumOf(e, 'pro'))} g</span></button>`).join('')}</div>`).join('')}
    <div class="stick"><button class="go" id="agok" disabled>Tick foods to add</button></div>`, sh => {
    const btn = $('#agok', sh), upd = () => { btn.disabled = !pick.size; btn.textContent = pick.size ? `Add ${pick.size} to ${day === todayStr() ? 'today' : shortDate(day)}` : 'Tick foods to add'; };
    sh.querySelectorAll('[data-ag]').forEach(b => b.onclick = () => { const id = b.dataset.ag; pick.has(id) ? pick.delete(id) : pick.add(id); b.setAttribute('aria-pressed', pick.has(id)); upd(); });
    sh.querySelectorAll('[data-ga]').forEach(b => b.onclick = () => { L.filter(e => mealOf(e.time) === b.dataset.ga).forEach(e => { pick.add(e.id); sh.querySelector(`[data-ag="${e.id}"]`).setAttribute('aria-pressed', 'true'); }); upd(); });
    btn.onclick = () => { const t = $('#agtm', sh).value || defTime(), added = L.filter(e => pick.has(e.id)).map(e => copyEntry(e, day, t)); S.log.push(...added); save(); closeSheet(); render();
      toast(`Added ${added.length === 1 ? added[0].name : added.length + ' foods'}`, () => { const ids = new Set(added.map(x => x.id)); S.log = S.log.filter(x => !ids.has(x.id)); save(); render(); }, added.length === 1 ? () => changeEntry(added[0].id) : null, 'Change'); };
  });
}

/* ---------- R3: my last 2 weeks, one screen to show or screenshot ---------- */
function summaryData(n) {
  const all = [...Array(n)].map((_, i) => addDays(todayStr(), -i - 1)).reverse();
  const D = all.filter(d => !dayMarkOf(d) && entriesOn(d).length), T = D.map(d => ({ d, t: dayTotals(d), tg: targetFor(d), ml: drinksOn(d).reduce((a, x) => a + (x.ml || 0), 0) }));
  const avg = f => T.length ? T.reduce((a, x) => a + f(x), 0) / T.length : 0, wt = T.filter(x => x.tg);
  const dk = T.filter(x => x.ml);
  const od = all.map(d => (S.outputs || []).filter(o => o.date === d && o.score)).filter(L => L.length && !dayMarkOf(L[0].date));
  return { from: all[0], to: all[n - 1], days: T.length, of: n, cal: avg(x => x.t.cal), pro: avg(x => x.t.pro), ml: dk.length ? dk.reduce((a, x) => a + x.ml, 0) / dk.length : 0, mlDays: dk.length,
    calHit: wt.filter(x => reached(x.t.cal, x.tg.cal)).length, proHit: wt.filter(x => reached(x.t.pro, x.tg.pro)).length, wtN: wt.length, mg: trackOn('mg') && T.some(x => x.t.mgN) ? avg(x => x.t.mg) : null,
    weight: trackOn('weight') ? weightTrend(n, all[n - 1]) : null, lastW: trackOn('weight') ? weightsSorted().filter(w => w.date <= all[n - 1]).pop() : null,
    // four-eyes review (2026-12-09): what a dietitian asks for at an appointment
    tgNow: (wt[wt.length - 1] || {}).tg || null, tgChanged: new Set(wt.map(x => x.tg.cal + '/' + x.tg.pro)).size > 1,
    low: T.length > 1 ? T.reduce((a, x) => x.t.cal < a.t.cal ? x : a) : null, high: T.length > 1 ? T.reduce((a, x) => x.t.cal > a.t.cal ? x : a) : null,
    sod: T.some(x => x.t.sod) ? avg(x => x.t.sod) : null, sodSome: T.some(x => x.t.nosod),
    io: (() => { const B = T.filter(x => x.ml).map(x => ({ ml: x.ml, o: outMl(x.d) })).filter(x => x.o.n && x.o.n === x.o.all); return trackOn('output') && B.length ? { in: B.reduce((a, x) => a + x.ml, 0) / B.length, out: B.reduce((a, x) => a + x.o.ml, 0) / B.length, days: B.length } : null; })(),
    tags: (() => { const m = {}; D.forEach(d => entriesOn(d).forEach(e => allParts(e).forEach((p, i) => (i === 0 ? e.notes || [] : p.notes || []).forEach(nt => { const k = String(nt).trim(); if (!k) return; const nm = (p.foodId && food(p.foodId) ? food(p.foodId).name : p.name) || ''; (m[k] = m[k] || {})[nm] = (m[k][nm] || 0) + 1; })))); return m; })(),
    oml: (() => { const M = all.filter(d => !dayMarkOf(d)).map(outMl).filter(m => m.n && m.n === m.all); return trackOn('output') && M.length ? { ml: M.reduce((a, m) => a + m.ml, 0) / M.length, days: M.length } : null; })(),
    out: trackOn('output') && od.length ? { days: od.length, avg: od.flat().reduce((a, o) => a + o.score, 0) / od.flat().length, perDay: od.flat().length / od.length } : null };
}
// B1: what you took in the period, by name: "Imodium: 6 times on 4 days"
const medSummary = n => { const from = addDays(todayStr(), -n), M = (S.meds || []).filter(m => m.date >= from && m.date < todayStr() && !dayMarkOf(m.date));
  for (let d = from; d < todayStr(); d = addDays(d, 1)) if (!dayMarkOf(d)) planOpen(d).filter(x => planDone(d, x.t, x.tm)).forEach(x => M.push({ typeId: x.t.id, name: x.t.name, date: d }));
  if (!M.length) return [];
  const by = new Map(); M.forEach(m => { const k = (medTypes().find(t => t.id === m.typeId) || m).name; if (!by.has(k)) by.set(k, []); by.get(k).push(m); });
  const sk = Object.keys(S.medSkip || {}).map(k => k.split('|')).filter(([d]) => d >= from && d < todayStr() && !dayMarkOf(d));
  return [['Meds, supplements and activities', [...by.entries()].map(([k, L]) => { const t = medTypes().find(x => x.name === k), ns = t ? sk.filter(x => x[1] === t.id).length : 0; return `${k}: ${L.length} ${L.length === 1 ? 'time' : 'times'} on ${new Set(L.map(m => m.date)).size} ${new Set(L.map(m => m.date)).size === 1 ? 'day' : 'days'}${ns ? `, skipped ${ns}` : ''}`; }).join('; ')]]; };
function renderSummary() {
  const s = summaryData(14), notes = foodTips(patDays(14)).filter(x => !(S.hideTips || {})[x.k]).slice(0, 3);
  const lines = [
    ['Days tracked', `${s.days} of ${s.of}`],
    ['Calories', s.days ? `${fmt(s.cal)} a day on average` : 'nothing logged'],
    ['Protein', s.days ? `${fmt1(s.pro)} g a day on average` : 'nothing logged'],
    ...(s.tgNow ? [['Targets', `${fmt(s.tgNow.cal)} calories and ${fmt(s.tgNow.pro)} g protein a day${s.tgChanged ? ' (changed during these 2 weeks; this is the latest)' : ''}`]] : []),
    ...(s.wtN ? [['Calorie target reached', `${s.calHit} of ${s.wtN} days`], ['Protein target reached', `${s.proHit} of ${s.wtN} days`]] : []),
    ...(s.low ? [['Lowest day', `${shortDate(s.low.d)}: ${fmt(s.low.t.cal)} cal, ${fmt1(s.low.t.pro)} g protein`], ['Highest day', `${shortDate(s.high.d)}: ${fmt(s.high.t.cal)} cal, ${fmt1(s.high.t.pro)} g protein`]] : []),
    ...(s.sod != null && s.days ? [['Sodium', `${s.sodSome ? 'at least ' : 'about '}${fmt(s.sod)} mg a day${s.sodSome ? ' (some foods have no sodium number)' : ''}`]] : []),
    ...(s.mlDays ? [['Drinks', `about ${mlText(s.ml)} a day`]] : []),
    ...(s.mg != null && s.days ? [['Magnesium', `at least ${fmt(s.mg)} mg a day (only foods with a number)`]] : []),
    ...(s.lastW ? [['Weight', `${wShow(s.lastW.kg)} on ${shortDate(s.lastW.date)}${s.weight ? '. ' + trendWords(s.weight) : ''}`]] : []),
    ...(s.out ? [['Output', `${consOf(Math.round(s.out.avg))} on average (${fmt1(s.out.avg)} of 10), about ${fmt1(s.out.perDay)} emptyings a day, ${s.out.days} days logged`]] : []),
    ...(s.oml ? [['Output measured', `about ${mlText(s.oml.ml)} a day, on ${s.oml.days} fully measured ${s.oml.days === 1 ? 'day' : 'days'}`]] : []),
    ...(s.io ? [['Drinks and output', `about ${mlText(s.io.in)} in and ${mlText(s.io.out)} out a day, on the ${s.io.days} ${s.io.days === 1 ? 'day' : 'days'} with both logged (food has water too)`]] : []),
    ...medSummary(14),
    ...Object.entries(s.tags).map(([k, m]) => [`Noted "${k}"`, Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([nm, c]) => `${nm}${c > 1 ? ` (${c} times)` : ''}`).join(', ')])];
  const text = `My last 2 weeks: ${shortDate(s.from)} to ${shortDate(s.to)}\n` + lines.map(([a, b]) => `${a}: ${b}`).join('\n') + (notes.length ? '\nWorth noticing:\n' + notes.map(x => '- ' + x.t).join('\n') : '') + '\nFrom my food diary app. Estimates are approximate.';
  let h = `<header class="top"><button class="ic" data-a="sumBack" aria-label="Back to Patterns">${icon.back}</button><h1>My last 2 weeks<span class="d">${esc(shortDate(s.from))} to ${esc(shortDate(s.to))}</span></h1></header>
    <section class="card sumc"><dl>${lines.map(([a, b]) => `<dt>${esc(a)}</dt><dd>${esc(b)}</dd>`).join('')}</dl></section>
    ${notes.length ? `<div class="mh" role="heading" aria-level="2">Worth noticing</div><section class="card"><ul class="pcnt">${notes.map(x => `<li>${esc(x.t)}</li>`).join('')}</ul></section>` : ''}
    <p class="note" style="margin:8px 2px">Today isn't included until it's over. Days marked as not tracked or unusual are left out. Numbers marked as estimates in your diary are counted as they are.</p>
    <button class="go" data-a="sumCopy">Copy as text</button><p class="note center" id="sumMsg" role="status">Or take a screenshot to keep or show.</p>`;
  paint(h + tabBar());
  $('[data-a=sumCopy]').onclick = async () => { const m = $('#sumMsg'); try { await navigator.clipboard.writeText(text); m.textContent = 'Copied. Paste it into a note, text or email.'; } catch (_) { m.textContent = 'Copying is blocked here. Take a screenshot instead.'; } };
}

/* ---------- X1: "+ Something new" names the situation you're in, then a short path for each ---------- */
// B1 (A, 2026-12-15): every builder opens from the Build it button at the top of My menu. Ones you use most come first.
function buildChooser() {
  const uc = {}; S.log.forEach(e => { if (isBuild(e.kind)) uc[e.kind] = (uc[e.kind] || 0) + 1; });
  const L = BTILE_ORDER.filter(b => BUILDERS[b]).sort((a, b) => (uc[b] || 0) - (uc[a] || 0));
  openSheet(`<h2>Build it</h2><p class="sub">For something you put together from ingredients, like a smoothie, sandwich, bowl or plate. Tick what went in and the app adds it up. Made it before? Give it a name when you add it, and it goes on your menu in the section you pick, so next time it's one tap.</p>
    <div class="mn">${L.map(b => `<button class="tile" data-bpick="${b}"><b>${esc(BUILDERS[b].name)}</b>${uc[b] ? `<span>made ${uc[b] === 1 ? 'once' : uc[b] + ' times'}</span>` : ''}</button>`).join('')}</div>`, sh => {
    sh.querySelectorAll('[data-bpick]').forEach(x => x.onclick = () => { const b = x.dataset.bpick; builderFood(b); buildSheet(b); });
  });
}
function newChooser(name = '', group) {
  openSheet(`<h2>Something new</h2><p class="sub">Which is it most like? Pick the closest. You can change anything later.</p>
    <div class="doors">
      <button class="door" id="nd-store"><b>It came with a label</b><small>Store-bought, like a Costco meal, mini pizzas or a new yogurt. Scan the barcode or copy the Nutrition Facts.</small></button>
      <button class="door" id="nd-home"><b>I cooked a batch</b><small>Homemade and shared out over servings, like a casserole, soup or muffins. Add up the ingredients once, then it's one tap.</small></button>
      <button class="door" id="nd-guess"><b>Someone else made it</b><small>Takeout, a restaurant, or a dish a friend dropped off. No label or recipe: pick the closest match and a size.</small></button>
    </div>
    <p class="note" style="margin:10px 2px 0">Putting something together from ingredients, like a smoothie or a sandwich? <button class="lk" id="nd-build" style="min-height:32px;padding:0 2px;font-size:inherit">Use Build it</button></p>
    <div class="foot"><button class="lk" id="nd-num">I only know the calories</button><button class="lk" id="nd-full">Fill in every detail</button></div>`, sh => {
    $('#nd-store', sh).onclick = () => labelSheet({ name, group, ask: true });
    $('#nd-home', sh).onclick = () => recipeSheet(name);
    $('#nd-guess', sh).onclick = () => guessSheet(name, group);
    $('#nd-build', sh).onclick = buildChooser;
    $('#nd-num', sh).onclick = () => quickNumbers(name);
    $('#nd-full', sh).onclick = () => foodSheet(null, name, group);
  });
}

// Y1 step 1: copy the label, in the same order as the Canadian Nutrition Facts table
function labelSheet(d) {
  d = Object.assign({ name: '', serving: '', cal: '', fat: '', sod: '', pot: '', pro: '', mg: '', per: '' }, d);
  const inp = (id, label, k, ph, mode = 'decimal') => `<div><label class="f" for="${id}">${label}</label><input class="in" id="${id}" inputmode="${mode}" value="${esc(d[k] ?? '')}" placeholder="${ph}"></div>`;
  openSheet(`<h2>Copy the label</h2><p class="sub">Find the Nutrition Facts box on the package. Calories and protein are the ones that count most. Copy the rest only if they're listed.</p>
    ${d.ask && !d.code ? `<button class="go alt" id="lscan" style="margin:0 0 10px">${icon.scan}Scan the barcode instead</button>` : ''}
    ${d.off ? `<p class="note offn" style="margin:0 0 6px">Filled in from <a href="https://world.openfoodfacts.org/product/${esc(d.code || '')}" target="_blank" rel="noopener">Open Food Facts</a>, a free list of packaged foods anyone can add to. Check the numbers against your label, since recipes change.</p>` : ''}
    ${d.note ? `<p class="note" role="status" style="margin:0 0 6px;color:var(--ink)">${esc(d.note)}</p>` : ''}
    <label class="f" for="ln">${d.off ? 'What do you call it?' : 'What is it?'}</label><input class="in" id="ln" value="${esc(d.name)}" placeholder="e.g. Kirkland butter chicken with rice">${d.off ? '<p class="note" style="margin:4px 0 0">This is the name you\'ll search for later. The barcode gave the name above, sometimes in French. Change it to your own words if you like, such as "Greek yogurt".</p>' : ''}
    <label class="f" for="ls">Serving size (the first line of the label)</label><input class="in" id="ls" value="${esc(d.serving)}" placeholder="e.g. 1 cup (250 g), 1 pizza (90 g)">
    <div class="two">${inp('lc', 'Calories', 'cal', 'e.g. 350')}${inp('lp', 'Protein (g)', 'pro', 'e.g. 18')}</div>
    <p class="note" style="margin:12px 0 0"><b>If listed</b> (leave empty if not)</p>
    <div class="two">${inp('lf', 'Fat (g)', 'fat', 'e.g. 12')}${inp('lso', 'Sodium (mg)', 'sod', 'e.g. 640')}</div>
    <div class="two">${inp('lpo', 'Potassium (mg)', 'pot', 'e.g. 300')}${trackOn('mg') ? inp('lm', 'Magnesium (mg)', 'mg', 'often not listed') : '<div></div>'}</div>
    <label class="f" for="lper">Servings in the whole package (optional)</label><input class="in" id="lper" inputmode="decimal" value="${esc(d.per)}" placeholder="e.g. 4, from &quot;about 4 servings per container&quot;" style="max-width:none">
    <p class="err" id="lerr" role="alert"></p><button class="go" id="lnext">Next: how much did you have?</button>`, sh => {
    const lsc = $('#lscan', sh); if (lsc) lsc.onclick = () => scanSheet({ group: d.group });
    $('#lnext', sh).onclick = () => {
      const v = id => $(id, sh) ? $(id, sh).value.trim() : '', n = id => { const x = num(v(id)); return x >= 0 ? x : null; }, er = $('#lerr', sh);
      const x = { name: v('#ln').slice(0, 80), serving: v('#ls').slice(0, 60), cal: n('#lc'), fat: n('#lf'), sod: n('#lso'), pot: n('#lpo'), pro: n('#lp'), mg: n('#lm'), per: n('#lper'), off: d.off, code: d.code, group: d.group };
      if (!x.name) return er.textContent = 'Give it a name, like the one on the box.';
      if (!x.serving) return er.textContent = 'Add the serving size from the top of the label.';
      if (x.cal == null) return er.textContent = 'Add the calories.';
      if (x.pro == null) return er.textContent = 'Add the protein. Use 0 if the label says 0.';
      howMuchSheet(x);
    };
  });
}
// Y1 step 2 (shared): how much did you have, and keep it how long
function howMuchSheet(x) {
  const AM = [['½', 0.5], ['1', 1], ['1½', 1.5], ['2', 2]].map(([l, m]) => [`${l} ${m <= 1 ? 'serving' : 'servings'}`, m]);
  const whole = x.recipe ? 'batch' : 'package'; if (x.per > 1) AM.push([`¼ of the ${whole}`, x.per / 4], [`½ of the ${whole}`, x.per / 2], [`The whole ${whole}`, x.per]);
  const st = { mult: 1, label: AM[1][0], keep: 'menu', group: x.group || guessGroup({ name: x.name }) };
  const isToday = day === todayStr();
  const sumH = () => `<b>${fmt(x.cal * st.mult)} cal · ${fmt1(x.pro * st.mult)} g protein</b><span>${esc(st.label)}${x.recipe ? '' : st.mult !== 1 ? ` (${fmt1(st.mult)} × ${esc(x.serving)})` : ` (${esc(x.serving)})`}</span>`;
  openSheet(`<h2>${esc(x.name)}</h2>${whenBar('htm', defTime(), { ask: 'When did you have it?' })}<p class="sub">How much did you have? ${x.recipe ? `The whole batch makes ${fmt1(x.per)} servings, so one serving is ${esc(oneOf(x.per))}.` : `One serving is ${esc(x.serving)}.`}</p>
    <div class="sum big" id="hsum">${sumH()}</div>
    <div class="chips" id="ham">${AM.map(([l, m], i) => `<button class="chip" data-hm="${i}" aria-pressed="${i === 1}">${esc(l)}</button>`).join('')}<button class="chip add" data-hm="own">My own amount</button></div>
    <div id="hown" hidden><div class="two"><div><label class="f" for="hon">Call it</label><input class="in" id="hon" placeholder="e.g. a bowl, a slice"></div><div><label class="f" for="hox">How many servings is that?</label><input class="in" id="hox" inputmode="decimal" placeholder="e.g. 1.5"></div></div><p class="note" style="margin:4px 2px 0">Saved with the food, so next time it's one tap.</p></div>
    <label class="f">Keep it</label><div class="seg" id="hkeep"><button data-k="once" aria-pressed="false">Just this once</button><button data-k="few" aria-pressed="false">For a few days</button><button data-k="menu" aria-pressed="true">Keep on my menu</button></div>
    <p class="note" id="hkn" style="margin:4px 2px 0"></p>
    <div id="hgrp"></div>
    <div class="stick"><button class="go" id="hok">${esc(addKeep(isToday ? 'today' : shortDate(day)))}</button></div>
    <button class="go alt" id="hsave">Just keep it on my menu<small style="display:block;font-weight:400;font-size:calc(var(--u)*12.5);color:var(--mut)">Not added to ${isToday ? 'today' : 'this day'}. Handy for things you keep on hand, like protein powder.</small></button>
    <div class="foot"><button class="lk" id="hback">Back to the ${x.recipe ? 'recipe' : 'label'}</button></div>`, sh => {
    const kn = () => { const ok = $('#hok', sh), dw = isToday ? 'today' : shortDate(day); ok.textContent = st.keep === 'once' ? `Add to ${dw}` : st.keep === 'few' ? `${addKeep(dw)} for 5 days` : addKeep(dw); $('#hsave', sh).style.display = st.keep === 'once' ? 'none' : '';
      $('#hkn', sh).textContent = st.keep === 'once' ? 'Counted today, then kept in your history and search, not on your menu.' : st.keep === 'few' ? 'On your menu for 5 days, for leftovers. Then it leaves on its own, but stays in your history.' : 'Stays on your menu, so next time it\'s one tap.';
      $('#hgrp', sh).innerHTML = st.keep === 'once' ? '' : `<p class="note" style="margin:6px 2px 0">Menu section: <b>${esc(st.group)}</b> <button class="lk" id="hgc" style="min-height:32px;padding:0 4px;font-size:inherit">change</button></p><div class="chips" id="hgl" style="display:none">${GROUPS.filter(g => g !== 'Build a meal').map(g => `<button class="chip" data-hg="${esc(g)}" aria-pressed="${g === st.group}">${esc(g)}</button>`).join('')}</div>`;
      const c = $('#hgc', sh); if (c) c.onclick = () => { $('#hgl', sh).style.display = ''; c.hidden = true; };
      sh.querySelectorAll('[data-hg]').forEach(b => b.onclick = () => { st.group = b.dataset.hg; kn(); }); };
    kn();
    $('#hkeep', sh).onclick = ev => { const b = ev.target.closest('[data-k]'); if (!b) return; st.keep = b.dataset.k; sh.querySelectorAll('#hkeep [data-k]').forEach(y => y.setAttribute('aria-pressed', y === b)); kn(); };
    const upd = () => { $('#hsum', sh).innerHTML = sumH(); };
    $('#ham', sh).onclick = ev => { const b = ev.target.closest('[data-hm]'); if (!b) return; sh.querySelectorAll('[data-hm]').forEach(y => y.setAttribute('aria-pressed', y === b));
      if (b.dataset.hm === 'own') { $('#hown', sh).hidden = false; $('#hon', sh).focus(); return; } $('#hown', sh).hidden = true; [st.label, st.mult] = AM[+b.dataset.hm]; upd(); };
    const own = () => { const m = num($('#hox', sh).value), nm = $('#hon', sh).value.trim(); if (m > 0) { st.mult = m; st.label = nm || `${fmt1(m)} servings`; st.own = nm ? { name: nm, mult: m } : null; upd(); } };
    $('#hon', sh).oninput = own; $('#hox', sh).oninput = own;
    const make = () => { const f = { id: uid(), name: x.name, usual: x.serving, cal: x.cal, pro: x.pro, est: !!x.est, src: x.recipe ? 'recipe' : x.off ? 'off' : 'label', group: st.group,
        source: x.source ? x.source : x.off ? `Open Food Facts${x.code ? ', barcode ' + x.code : ''} (open data, ODbL), checked against the label ${longDate(todayStr())}` : `Your label, entered ${longDate(todayStr())}`,
        portions: AM.filter(a => a[1] !== 1).map(([name, mult]) => ({ name, mult })).concat(st.own ? [st.own] : []) };
      if (x.code) f.code = x.code; if (x.recipe) { f.recipe = x.recipe; recipeDraft = null; }
      ['fat', 'sod', 'pot', 'mg'].forEach(k => { if (x[k] != null) f[k] = x[k]; });
      if (st.keep === 'once') f.once = true; if (st.keep === 'few') f.until = addDays(todayStr(), 5);
      S.foods.push(f); return f; };
    $('#hok', sh).onclick = () => { const f = make(), e = makeEntry(f, st.mult, st.mult === 1 ? f.usual : st.label, day, $('#htm', sh).value || defTime()); S.log.push(e); save(); query = ''; closeSheet(); render();
    bigCheck(sh, $('#hok', sh), () => x.cal * st.mult, x.recipe ? 'Check how many servings the batch makes, or how much you had.' : 'Check the amount.');
      toast(`Added ${f.name}${st.keep === 'once' ? '' : st.keep === 'few' ? '. On your menu for 5 days' : `. On your menu in ${st.group}`}`, () => { S.log = S.log.filter(y => y.id !== e.id); S.foods = S.foods.filter(y => y.id !== f.id); save(); render(); }, () => entrySheet(e.id), 'Change'); };
    $('#hsave', sh).onclick = () => { if (st.keep === 'once') st.keep = 'menu'; const f = make(); save(); query = ''; closeSheet(); render(); toast(`${f.name} is on your menu in ${st.group}.`, () => { S.foods = S.foods.filter(y => y.id !== f.id); save(); render(); }); };
    $('#hback', sh).onclick = () => x.recipe ? recipeSheet() : labelSheet({ name: x.name, serving: x.serving, cal: x.cal, fat: x.fat ?? '', sod: x.sod ?? '', pot: x.pot ?? '', pro: x.pro, mg: x.mg ?? '', per: x.per ?? '', off: x.off, code: x.code, group: x.group });
  });
}

// someone made it, or takeout: the closest match from food ideas, takeout and the food list, then a size
function guessSheet(name = '', group) {
  openSheet(`<h2>Pick the closest match</h2><p class="sub">Type what it was, like lasagna or pad thai. Pick the nearest one, then the size. It's marked as an estimate.</p>
    <div class="srch">${icon.srch}<input id="gq" type="search" placeholder="e.g. lasagna, chicken curry" autocomplete="off" aria-label="What was it?" value="${esc(name)}"></div><div id="gres"></div>
    <div class="foot"><button class="lk" id="gnum">Know roughly the numbers? Just the numbers</button></div>`, sh => {
    const draw = () => { const v = $('#gq', sh).value.trim().toLowerCase(); if (!v) { $('#gres', sh).innerHTML = ''; return; }
      const { full, close } = LIST ? ideaSearch(v) : { full: [], close: [] }, lh = LIST ? searchList(v, 8) : [], own = searchOwn(v).filter(f => !f.kind).slice(0, 4);
      const row = x => `<button class="row" data-gi="${x.k}"><span>${esc(x.name)}<small>${esc(x.label)}${x.est ? ' · estimate' : ''}</small></span><span class="n">${x.est ? '~' : ''}${fmt(x.cal)} cal<br>${fmt1(x.pro)} g</span></button>`;
      $('#gres', sh).innerHTML = `<div class="res">${own.map(f => `<button class="row" data-go="${f.id}"><span>${esc(f.name)}<small>Yours · ${esc(f.usual || '')}</small></span><span class="n">${tileNums(f)}</span></button>`).join('')}${full.concat(close.slice(0, 4)).map(row).join('')}${LIST ? lh.map(i => `<button class="row" data-gl="${i}"><span>${esc(LISTP[i])}<small>Food list · ${esc(listUsual(i))}</small></span><span class="n">${listNums(i)}</span></button>`).join('') : '<p class="note">Loading the food list...</p>'}</div>`;
      sh.querySelectorAll('[data-go]').forEach(b => b.onclick = () => logSheet(b.dataset.go, { group }));
      sh.querySelectorAll('[data-gi]').forEach(b => b.onclick = () => { const x = ideaItems().find(y => y.k === +b.dataset.gi); if (!x) return; const was = !!x.own; addIdea(x); const f = S.foods.find(z => z.name.toLowerCase() === x.name.toLowerCase()); if (!f) return; if (!was) f.once = true; save(); logSheet(f.id, { group }); });
      sh.querySelectorAll('[data-gl]').forEach(b => b.onclick = () => { const f = ensureListFood(+b.dataset.gl); logSheet(f.id, { group }); }); };
    $('#gq', sh).oninput = draw; if (!LIST) loadList().then(draw); draw();
    $('#gnum', sh).onclick = () => quickNumbers($('#gq', sh).value.trim());
  });
}

// R7: just the numbers, for when you only know roughly what something was
function quickNumbers(name = '') {
  openSheet(`<h2>Just the numbers</h2>${whenBar('qt', defTime(), { ask: 'When did you have it?' })}<p class="sub">For when you only know roughly, like a restaurant meal that showed its calories. It's counted today and marked as an estimate. It isn't added to your menu.</p>
    <label class="f" for="qn">What was it? (optional)</label><input class="in" id="qn" value="${esc(name)}" placeholder="e.g. Restaurant pasta">
    <div class="two"><div><label class="f" for="qc">Calories</label><input class="in" id="qc" inputmode="decimal" placeholder="e.g. 400"></div><div><label class="f" for="qp">Protein (g)</label><input class="in" id="qp" inputmode="decimal" placeholder="e.g. 15"></div></div>
    <p class="err" id="qerr" role="alert"></p><div class="stick"><button class="go" id="qok">Add to ${day === todayStr() ? 'today' : esc(shortDate(day))}</button></div>`, sh => {
    $('#qok', sh).onclick = () => { const c = num($('#qc', sh).value), p = num($('#qp', sh).value);
      if (!(c >= 0)) return $('#qerr', sh).textContent = 'Add the calories, your best guess is fine.';
      const nm = $('#qn', sh).value.trim().slice(0, 80) || 'Quick add';
      const e = { id: uid(), date: day, time: $('#qt', sh).value || defTime(), foodId: null, name: nm, portion: 'just the numbers', mult: 1, cal: c, pro: p >= 0 ? p : 0, est: true, notes: [], quick: true };
      S.log.push(e); save(); query = ''; closeSheet(); render(); toast(`Added ${nm}`, () => { S.log = S.log.filter(y => y.id !== e.id); save(); render(); }, () => changeEntry(e.id), 'Change'); };
    bigCheck(sh, $('#qok', sh), () => num($('#qc', sh).value) || 0, 'Check the calories.');
  });
}

/* ---------- R8: where a number came from: today's top foods for it ---------- */
const NUTR = { cal: ['calories', '', 0], pro: ['protein', ' g', 1], fat: ['fat', ' g', 1], sod: ['sodium', ' mg', 0], pot: ['potassium', ' mg', 0], mg: ['magnesium', ' mg', 0] };
function sourcesSheet(k, date = day) {
  const [word, unit, dp] = NUTR[k], f = v => dp ? fmt1(v) : fmt(v), isT = date === todayStr();
  // every food and drink that day: [name, amount, some part unknown, what tapping it opens]
  const rows = entriesOn(date).map(e => [e.name, sumOf(e, k), allParts(e).some(p => p[k] == null), { e: e.id }])
    .concat(drinksOn(date).map(d => [drinkName(d), d[k] || 0, d[k] == null && (d.type || d.kind) !== 'other', { d: d.type || d.kind }]));
  const tot = rows.reduce((a, r) => a + r[1], 0), top = rows.filter(r => r[1] > 0).sort((a, b) => b[1] - a[1]);
  // things with no number at all: shown by name so it's clear what isn't counted, with a way to add the number
  const miss = rows.filter(r => r[2] && !r[1]), seen = new Set(), missU = miss.filter(r => { const key = r[3].d ? 'd' + r[3].d : 'e' + r[0]; if (seen.has(key)) return false; seen.add(key); return true; });
  const part = rows.filter(r => r[2] && r[1] > 0).length;
  openSheet(`<h2>Where ${isT ? "today's" : 'the'} ${word} came from</h2><p class="sub">${top.length ? `${f(tot)}${unit} in all${isT ? ' so far' : ''}, from food and drinks. Biggest first.` : `Nothing with a ${word} number logged ${isT ? 'yet today' : 'on this day'}.`}</p>
    ${top.length ? `<div class="ls">${top.slice(0, 10).map(r => `<div class="row"><span>${esc(r[0])}${r[3].d ? ' <small style="display:inline">drink</small>' : ''}<i class="srcb" style="width:${Math.max(3, r[1] / top[0][1] * 100)}%"></i></span><span class="n">${f(r[1])}${unit}<br><small>${fmt(r[1] / tot * 100)}%</small></span></div>`).join('')}</div>` : ''}
    ${part ? `<p class="note">${part === 1 ? 'One item has' : part + ' items have'} a part with no ${word} number, so ${part === 1 ? 'its' : 'their'} real amount may be a little higher.</p>` : ''}
    ${missU.length ? `<h3 style="margin:16px 0 4px;font-size:calc(var(--u)*15)">Not counted: no ${word} number yet</h3><p class="note" style="margin:0 0 6px">Tap one to add it from the label${k === 'mg' ? ' (look for Magnesium, often near the bottom)' : ''}. It then counts here and next time.</p>
      <div class="ls">${missU.map((r, i) => `<button class="row" data-mi="${i}"><span>${esc(r[0])}${r[3].d ? ' <small style="display:inline">drink</small>' : ''}</span><span class="n">Add ›</span></button>`).join('')}</div>` : ''}
    <button class="go" id="sok">Done</button>`, sh => { $('#sok', sh).onclick = closeSheet;
    sh.querySelectorAll('[data-mi]').forEach(b => b.onclick = () => { const r = missU[+b.dataset.mi][3];
      if (r.d) { const t = drinkTypes().find(x => x.id === r.d); if (t) { const back = () => { render(); sourcesSheet(k, date); }; back.label = 'Save'; return drinkTypeSheet(t.id, back); } return; }
      const e = S.log.find(x => x.id === r.e), fd = e && food(e.foodId);
      if (fd && !fd.kind && fd.src !== 'usda') return foodSheet(fd.id);
      if (e) entrySheet(e.id); });
  });
}
// a food that gains a magnesium number: entries logged without one pick it up (other numbers stay as logged)
function fillFoodMg(f) { if (!f || f.mg == null) return; S.log.forEach(e => allParts(e).forEach(p => { if (p.foodId === f.id && p.mg == null && p.mult != null) p.mg = f.mg * p.mult; })); }

/* ---------- M1: magnesium, simple to turn on, never tied to Output ---------- */
const MG_WHY = 'People with a high output ileostomy often run low on magnesium, usually without noticing (BAPEN, a UK nutrition group). Tracking it shows which foods bring it in. A low level is checked with a blood test, so ask your care team before changing anything.';
const MG_SRC = 'https://www.bapen.org.uk/pdfs/bifa/bifa-top-tips-series-1-updated.pdf';
function mgSheet(fromSet) {
  openSheet(`<h2>Magnesium</h2><p class="sub">${esc(MG_WHY)}</p>
    <label class="sw"><span>Track magnesium<small class="note" style="display:block;margin:0">Shows a line under your bars and on each day's page</small></span><input type="checkbox" id="mgon" ${trackOn('mg') ? 'checked' : ''}></label>
    <label class="f" for="mga">Aim for at least (optional, mg a day)</label><input class="in" id="mga" inputmode="numeric" value="${S.mgAim || ''}" placeholder="from your care team" style="max-width:200px">
    <p class="note" style="margin:6px 2px 0">For reference only: the general daily amount for adults over 30 is 320 mg for women and 420 mg for men (MedlinePlus). Your care team may set a different number.</p>
    <p class="note" style="margin:6px 2px 0">Foods from the built-in food list come with magnesium. Most store labels don't list it, so foods you add from a label show it as unknown, not 0.</p>
    <div class="foot"><a class="lk" href="${MG_SRC}" target="_blank" rel="noopener">Source: BAPEN</a><a class="lk" href="https://albertahealthservices.ca/assets/info/nutrition/if-nfs-magnesium-and-your-diet.pdf" target="_blank" rel="noopener">Foods with magnesium: Alberta Health Services</a><a class="lk" href="https://www.canada.ca/en/health-canada/services/food-nutrition/healthy-eating/dietary-reference-intakes/tables/reference-values-elements.html" target="_blank" rel="noopener">Daily amounts: Health Canada</a></div>
    <button class="go" id="mgok">Done</button>`, sh => {
    $('#mgok', sh).onclick = () => { const was = trackOn('mg'); S.track = S.track || {}; S.track.mg = $('#mgon', sh).checked; const a = num($('#mga', sh).value); S.mgAim = a > 0 ? Math.round(a) : null; save(); render(); if (fromSet) settingsSheet(); else closeSheet(); if (was !== S.track.mg) toast(S.track.mg ? 'Magnesium is on.' : 'Magnesium is off.'); };
  }, fromSet ? settingsSheet : undefined);
}
function mgLine(t) {
  if (!trackOn('mg')) return '';
  const val = t.mgN ? `${t.noMg ? 'at least ' : ''}${fmt(t.mg)} mg` : 'no foods with a number yet';
  return `<button class="mgl" data-src="mg"><span><b>Magnesium</b> ${val}${S.mgAim && t.mgN ? ` of ${fmt(S.mgAim)}` : ''}</span><span class="chev">where from ›</span></button>`;
}

/* ---------- R6: barcodes. A scanner built into the app (iPhone's browser has none), and Open Food Facts for the numbers.
   Scanner: ZXing (MIT licence), zxing.min.js, loaded only when the camera opens. Open Food Facts data is open (ODbL) and credited on screen. ---------- */
function loadZXing() { if (window.ZXing) return Promise.resolve(); if (loadZXing.p) return loadZXing.p;
  return loadZXing.p = new Promise((ok, no) => { const sc = document.createElement('script'); sc.src = 'zxing.min.js'; sc.onload = ok; sc.onerror = () => { loadZXing.p = null; no(); }; document.head.appendChild(sc); }); }
let scanStop = null;
function stopScan() { try { scanStop && scanStop(); } catch (_) {} scanStop = null; }
function scanSheet(after) {
  openSheet(`<h2>Scan a barcode</h2><p class="sub">Point the camera at the barcode on the package and hold still. The first time, your phone asks to use the camera.</p>
    <div class="scanbox"><video id="scv" playsinline muted autoplay></video><div class="scanline" aria-hidden="true"></div></div>
    <p class="note" id="scmsg" role="status">Starting the camera...</p>
    <label class="f" for="scc">Or type the numbers under the barcode</label><div class="two" style="grid-template-columns:1fr auto"><input class="in" id="scc" inputmode="numeric" placeholder="e.g. 0055577102176"><button class="go alt" id="scgo" style="margin:0;width:auto;padding:0 16px">Look up</button></div>
    <div class="foot"><button class="lk" id="sclabel">No barcode? Copy the label</button></div>`, async sh => {
    const msg = $('#scmsg', sh), v = $('#scv', sh);
    const found = code => { stopScan(); lookupCode(String(code).replace(/\D/g, ''), after); };
    $('#scgo', sh).onclick = () => { const c = $('#scc', sh).value.replace(/\D/g, ''); if (c.length >= 6) found(c); else msg.textContent = 'Type all the numbers under the barcode.'; };
    $('#sclabel', sh).onclick = () => { stopScan(); if (after && after.brandFor) brandSheet(after.brandFor, after.eid); else labelSheet(after || {}); };
    // stop the camera whenever this window goes away
    const obs = new MutationObserver(() => { if (!document.body.contains(v)) { stopScan(); obs.disconnect(); } }); obs.observe($('#layer'), { childList: true });
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { $('.scanbox', sh).hidden = true; msg.textContent = "The camera isn't available here. Type the numbers under the barcode instead."; return; }
    try {
      if ('BarcodeDetector' in window) {
        const det = new BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e'] }), stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
        v.srcObject = stream; await v.play(); msg.textContent = 'Looking for a barcode...'; let on = true;
        scanStop = () => { on = false; stream.getTracks().forEach(t => t.stop()); };
        const tick = async () => { if (!on) return; try { const r = await det.detect(v); if (r[0]) return found(r[0].rawValue); } catch (_) {} setTimeout(tick, 200); }; tick();
      } else {
        await loadZXing();
        const hints = new Map([[ZXing.DecodeHintType.POSSIBLE_FORMATS, [ZXing.BarcodeFormat.EAN_13, ZXing.BarcodeFormat.EAN_8, ZXing.BarcodeFormat.UPC_A, ZXing.BarcodeFormat.UPC_E]]]);
        const reader = new ZXing.BrowserMultiFormatReader(hints, 300);
        scanStop = () => reader.reset();
        await reader.decodeFromConstraints({ video: { facingMode: 'environment' } }, v, (res) => { if (res) found(res.getText()); });
        msg.textContent = 'Looking for a barcode...';
      }
    } catch (e) { stopScan(); $('.scanbox', sh).hidden = true; msg.textContent = e && e.name === 'NotAllowedError' ? "The camera wasn't allowed. Type the numbers under the barcode instead." : "The camera didn't start. Type the numbers under the barcode instead."; }
  });
}
// a barcode: your own saved food first (works offline), then Open Food Facts
async function lookupCode(code, after = {}) {
  const bf = after.brandFor ? food(after.brandFor) : null;
  const mine = S.foods.find(f => f.code === code && !f.kind);
  const other = !mine && S.foods.find(f => !f.kind && (f.brands || []).some(v => v.code === code));
  // C1: scanning for another brand fills in the brand form
  if (bf) { const m = mine || other; if (m && m.id === bf.id) return brandSheet(bf.id, after.eid, { note: 'That barcode is already one of the brands here. Pick it above.' });
    if (m) { const v = mine ? m : m.brands.find(x => x.code === code); return brandSheet(bf.id, after.eid, { brand: v.brand || m.name, usual: v.usual, cal: v.cal, pro: v.pro, fat: v.fat, sod: v.sod, pot: v.pot, mg: v.mg, code, from: `your saved ${m.name}`, fromId: mine && m.id !== bf.id && !m.once && !m.removed ? m.id : null }); } }
  else if (mine) { if (mine.removed) delete mine.removed; save(); return logSheet(mine.id); }
  else if (other) { useBrand(other, other.brands.find(v => v.code === code).id); save(); return logSheet(other.id); }
  openSheet(`<h2>Looking it up</h2><p class="sub">Barcode ${esc(code)}. Asking Open Food Facts, a free, open list of packaged foods...</p>`);
  let p = null;
  try { const r = await fetch(`https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json?fields=product_name,product_name_en,brands,serving_size,serving_quantity,nutriments`);
    const j = r.ok ? await r.json() : null; p = j && j.status === 1 && j.product ? j.product : null; }
  catch (_) { if (bf) return brandSheet(bf.id, after.eid, { code, note: "Couldn't reach Open Food Facts (no internet, or it's busy). Type the label in below." });
    return labelSheet({ ...after, code, note: "Couldn't reach Open Food Facts (no internet, or it's busy). Copy the label instead. Next time, scanning this barcode finds your version." }); }
  if (!p && bf) return brandSheet(bf.id, after.eid, { code, note: "This one isn't in Open Food Facts yet. Type the label in below. Next time, scanning it picks this brand." });
  if (!p) return labelSheet({ ...after, code, note: "This one isn't in Open Food Facts yet. Copy the label below. Next time, scanning this barcode finds your version." });
  const n = p.nutriments || {}, g = k => (n[k] != null && n[k] !== '' && isFinite(+n[k])) ? +n[k] : null;
  const sq = +p.serving_quantity > 0 ? +p.serving_quantity : null, hasServ = g('energy-kcal_serving') != null;
  // per serving when the label gives it; otherwise worked out from the per-100 g numbers
  const val = (k, scale = 1) => { const s = g(k + '_serving'), h = g(k + '_100g'); const v = s != null && hasServ ? s : h == null ? null : sq ? h * sq / 100 : hasServ ? null : h; return v == null ? '' : Math.round(v * scale * 10) / 10; };
  const name = [p.brands ? String(p.brands).split(',')[0].trim() : '', (p.product_name_en || p.product_name || '').trim()].filter(Boolean).join(' ');
  if (bf) return brandSheet(bf.id, after.eid, { brand: (p.brands ? String(p.brands).split(',')[0].trim() : name).slice(0, 40), usual: hasServ || sq ? ozFix(p.serving_size || `${sq} g`) : '100 g', code,
    cal: val('energy-kcal'), fat: val('fat'), sod: val('sodium', 1000), pot: val('potassium', 1000), pro: val('proteins'), mg: val('magnesium', 1000), from: 'Open Food Facts', src: 'label',
    note: (hasServ || sq) ? '' : 'Open Food Facts only had numbers per 100 g. Change the serving to match your package if you can.' });
  labelSheet({ ...after, code, off: true, name: name.slice(0, 80), serving: hasServ || sq ? ozFix(p.serving_size || `${sq} g`) : '100 g',
    cal: val('energy-kcal'), fat: val('fat'), sod: val('sodium', 1000), pot: val('potassium', 1000), pro: val('proteins'), mg: val('magnesium', 1000),
    note: (hasServ || sq) ? '' : "Open Food Facts only had numbers per 100 g. Change the serving to match your label if you can." });
}

/* ---------- Week tab: 7 days at a glance, tap one for its full page ---------- */
// a day can be marked 'skip' (didn't track it all) or 'odd' (fasting or an unusual day): it stays in the diary but is left out of counts and patterns
const dayMarkOf = d => (S.dayMark || {})[d] || null;
const MARKS = [['', 'Count it'], ['skip', "I didn't track it all"], ['odd', 'Fasting or an unusual day']];
function miniBar(v, t, col) { const mx = Math.max(v, t) || 1; return `<span class="mb"><i style="width:${Math.min(v, t) / mx * 100}%;background:${col}"></i>${v > t ? `<u style="left:${t / mx * 100}%;width:${(v - t) / mx * 100}%"></u>` : ''}</span>`; }
// F1 (A, 2026-12-11): Week says how output went, in words, and which meds were taken
const wkOut = d => { const L = (S.outputs || []).filter(o => o.date === d && o.score); if (!L.length) return ''; const avg = L.reduce((a, o) => a + o.score, 0) / L.length, m = outMl(d);
  return `output mostly ${consOf(Math.round(avg)).toLowerCase().replace(/^like /, '')}, ${L.length} ${L.length === 1 ? 'time' : 'times'}${m.n ? `, ${mlText(m.ml)}` : ''}`; };
// took Imodium · did Walk (logged ones only)
const dayMedWords = d => { const L = medsOn(d), tk = [...new Set(L.filter(m => entryKind(m) !== 'act').map(m => m.name))], dn = [...new Set(L.filter(m => entryKind(m) === 'act').map(m => m.name))]; return [tk.length ? 'took ' + tk.join(', ') : '', dn.length ? 'did ' + dn.join(', ') : ''].filter(Boolean).join(' · '); };
const wkMeds = d => { if (!trackOn('meds')) return ''; const L = medsOn(d).map(m => [m.name, entryKind(m) === 'act']).concat(planFor(d).filter(x => planDone(d, x.t, x.tm)).map(x => [x.t.name, isAct(x.t)]));
  const tk = [...new Set(L.filter(x => !x[1]).map(x => x[0]))], dn = [...new Set(L.filter(x => x[1]).map(x => x[0]))]; return [tk.length ? 'took ' + tk.join(', ') : '', dn.length ? 'did ' + dn.join(', ') : ''].filter(Boolean).join(' · '); };
function renderWeek() {
  if (!weekEnd) weekEnd = todayStr();
  const days = [...Array(7)].map((_, i) => addDays(weekEnd, -i));
  const atNow = weekEnd >= todayStr();
  let h = `<header class="top"><button class="ic" data-a="wkPrev" aria-label="Earlier week">${icon.back}</button>
    <h1>Week<span class="d">${esc(shortDate(days[6]))} to ${esc(shortDate(days[0]))}</span></h1>
    <button class="ic" data-a="wkNext" aria-label="Later week" ${atNow ? 'disabled' : ''}>${icon.fwd}</button>
    <button class="ic" data-a="settings" aria-label="Settings">${icon.gear}</button></header>`;
  const tracked = days.filter(d => entriesOn(d).length && !dayMarkOf(d)), past = tracked.filter(d => d !== todayStr());
  // today isn't over yet, so it joins the counts tomorrow (unless it's the only day so far)
  const counted = past;
  if (!counted.length && tracked.length) h += `<section class="card"><p style="margin:0">Your week's counts start tomorrow, once today is over.</p></section>`;
  if (counted.length) {
    const tt = counted.map(d => dayTotals(d)), avg = k => tt.reduce((a, t) => a + t[k], 0) / tt.length;
    const withT = counted.filter(d => targetFor(d)), hit = k => withT.filter(d => reached(dayTotals(d)[k], targetFor(d)[k])).length;
    const score = d => { const t = dayTotals(d), tg = targetFor(d); return Math.min(t.cal / tg.cal, 1) + Math.min(t.pro / tg.pro, 1) + t.pro / tg.pro / 100; };
    const best = withT.length >= 2 ? withT.slice().sort((x, y) => score(y) - score(x))[0] : null;
    const nd = n => `${n} of ${withT.length} ${withT.length === 1 ? 'day' : 'days'}`;
    h += `<section class="card"><div class="wk3"><div><b>${fmt(avg('cal'))}</b><span>calories a day, on average</span></div><div><b>${fmt1(avg('pro'))} g</b><span>protein a day, on average</span></div></div>
      ${withT.length ? `<div class="wk3" style="margin-top:10px"><div><b>${nd(hit('cal'))}</b><span>reached calories</span></div><div><b>${nd(hit('pro'))}</b><span>reached protein</span></div></div>` : ''}
      ${best ? `<p style="margin:10px 0 0">Best day: <b>${esc(best === todayStr() ? 'today' : parseD(best).toLocaleDateString('en-CA', { weekday: 'long' }))}</b>, ${fmt(dayTotals(best).cal)} cal and ${fmt1(dayTotals(best).pro)} g protein</p>` : ''}
      <p class="note" style="margin:8px 0 0">Counts only days you tracked${tracked.length > past.length ? ', not today until it\'s over' : ''}. Days with nothing logged, or marked as not tracked or unusual, are left out.</p></section>`;
  }
  if (trackOn('weight')) h += weightCard();
  else if (askNow() === 'weight') h += `<section class="card ask"><b>Track your weight once a week?</b><p class="note" style="margin:4px 0 8px">Gaining or keeping weight? A weekly weigh-in shows the trend over time, next to your food. It's optional, and stays on this phone.</p><div class="two"><button class="go" data-a="weightOn" style="margin:0">Yes, add it</button><button class="go alt" data-a="weightNo" style="margin:0">No thanks</button></div><p class="note" style="margin:8px 0 0">You can change this any time in Settings, under What I track.</p></section>`;
  h += `<div class="mh"><span role="heading" aria-level="2">Each day</span><small>tap a day to look back at it</small></div><div class="ls">`;
  h += days.map(d => { const L = entriesOn(d), t = dayTotals(d), tg = targetFor(d), oc = (S.outputs || []).filter(o => o.date === d).length, nt = (S.dayNotes || {})[d], dml = drinksOn(d).reduce((a, x) => a + x.ml, 0);
    return `<button class="row wkd" data-dayp="${d}"><span class="wl"><b>${esc(d === todayStr() ? 'Today' : parseD(d).toLocaleDateString('en-CA', { weekday: 'long' }))}</b><small>${esc(parseD(d).toLocaleDateString('en-CA', { month: 'short', day: 'numeric' }))}</small></span>
      <span class="wb">${L.length ? `${tg ? miniBar(t.cal, tg.cal, 'var(--cal)') + miniBar(t.pro, tg.pro, 'var(--pro)') : ''}<small>${fmt(t.cal)} cal · ${fmt1(t.pro)} g protein</small>` : `<small>${d === todayStr() ? 'Nothing logged yet' : 'Not tracked'}</small>`}${dayMarkOf(d) && L.length ? `<small>${dayMarkOf(d) === 'odd' ? 'Unusual day' : 'Marked not tracked'}, left out of counts</small>` : ''}
      ${oc || nt || dml ? `<small>${[dml ? `${mlText(dml)} drinks` : '', oc ? wkOut(d) : '', nt ? 'has a note' : ''].filter(Boolean).map(esc).join(' · ')}</small>` : ''}</span></button>`; }).join('');
  h += `</div>`;
  paint(h + tabBar());
}
function renderDay() {
  const d = viewDay, L = entriesOn(d), t = dayTotals(d), tg = targetFor(d), outs = (S.outputs || []).filter(o => o.date === d).sort((a, b) => tk(a.time) < tk(b.time) ? -1 : 1);
  let h = `<header class="top"><button class="ic" data-a="dayBack" aria-label="Back to the week">${icon.back}</button>
    <h1>${esc(d === todayStr() ? 'Today' : parseD(d).toLocaleDateString('en-CA', { weekday: 'long' }))}<span class="d">${esc(parseD(d).toLocaleDateString('en-CA', { month: 'long', day: 'numeric', year: 'numeric' }))}</span></h1>
    <button class="ic" data-a="settings" aria-label="Settings">${icon.gear}</button></header>`;
  if (tg) h += `<section class="card">${bars(t, tg, L)}</section>`;
  { const w = (S.weights || []).find(x => x.date === d);
    if (trackOn('weight') || w) h += `<section class="card wtc"><div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap"><span><b>Weight</b><small class="note" style="display:block;margin:0">${w ? `${wShow(w.kg)}${w.time ? ` at ${time12(w.time)}` : ''}` : 'Not logged this day. Optional.'}</small></span><button class="go alt" data-a="weightDay" data-d="${d}" style="width:auto;margin:0;padding:0 16px;min-height:44px">${w ? 'Change' : 'Log my weight'}</button></div></section>`; }
  const dks = drinksOn(d).slice().reverse();
  const drow = x => `<button class="row" data-drink="${x.id}"><span><span class="t">${time12(x.time)}</span>${esc(drinkName(x))}</span><span class="n">${mlText(x.ml)}</span></button>`;
  const orow = o => `<button class="row" data-out="${o.id}"><span><span class="t">${time12(o.time)}</span>${esc(consOf(o.score))}<small>${outBits(o)}${o.note ? ' · ' + esc(o.note) : ''}</small></span><span class="n">${o.score}/10</span></button>`;
  const moreHtml = `<details class="more"><summary>Fat, sodium${trackOn('mg') ? ', potassium and magnesium' : ' and potassium'}</summary><div class="ls"><button class="row" data-src="fat"><span>Fat</span><span class="n">${t.nofat ? 'at least ' : ''}${fmt1(t.fat)} g ›</span></button><button class="row" data-src="sod"><span>Sodium</span><span class="n">${t.nosod ? 'at least ' : ''}${fmt(t.sod)} mg ›</span></button><button class="row" data-src="pot"><span>Potassium</span><span class="n">${t.nopot ? 'at least ' : ''}${fmt(t.pot)} mg ›</span></button>${trackOn('mg') ? `<button class="row" data-src="mg"><span>Magnesium${t.noMg ? `<small>${t.mgN ? `${t.noMg} ${t.noMg === 1 ? 'food or drink has' : 'foods or drinks have'} no magnesium number, so the real total is higher. Tap to see which` : 'None of these foods has a magnesium number yet. Foods from the food list have one; for your own, add it in Change this food.'}</small>` : ''}</span><span class="n">${t.mgN ? `${t.noMg ? 'at least ' : ''}${fmt(t.mg)} mg` : 'no number'}${S.mgAim && t.mgN ? ` of ${fmt(S.mgAim)}` : ''} ›</span></button>` : ''}</div><p class="note">Counts only foods where these numbers are known, so "at least" means some foods had no number. Tap one to see where it came from.${trackOn('mg') ? '' : ' <button class="lk" data-a="mgSet" style="min-height:auto;padding:0;font-size:inherit">Track magnesium too?</button>'}</p></details>`;
  const mds = medsOn(d), pls = planOpen(d);
  const showTl = dayMode() === 'time' && (dks.length || outs.length || mds.length || pls.length);
  if (dks.length || outs.length || mds.length || pls.length) h += `<div class="mh" style="align-items:center;margin-bottom:0"><span class="note" style="margin:0">Show the day</span>${viewSeg()}</div>`;
  if (showTl) {
    const items = [...L.map(e => ({ t: e.time, k: 'food', h: fullRow(e) })), ...dks.map(x => ({ t: x.time, k: 'drink', h: drow(x) })), ...outs.map(o => ({ t: o.time, k: 'out', h: orow(o) })), ...mds.map(m => ({ t: m.time, k: 'med', kw: kindWord(entryKind(m)), h: medRow(m) })), ...pls.map(x => ({ t: x.tm, k: 'plan', kw: kindWord(kindOf(x.t)), h: planRow(d, x) }))].sort((x, y) => tk(x.t) < tk(y.t) ? -1 : tk(x.t) > tk(y.t) ? 1 : 0);
    h += `<div class="mh"><span role="heading" aria-level="2">The day in order</span><small>earliest first · tap one to change it</small></div><div class="ls tl">${items.map(x => `<div class="tli tl-${x.k}"><span class="tlk">${x.k === 'food' ? 'Food' : x.k === 'drink' ? 'Drink' : x.k === 'med' || x.k === 'plan' ? x.kw : 'Output'}</span>${x.h}</div>`).join('')}</div>`;
    h += `<button class="go alt" data-a="dayEdit" style="margin-top:8px">Add or change food on this day</button>`;
    if (D.show.moreNumbers && L.length && t.hasMore) h += moreHtml;
  } else {
    h += `<div class="mh"><span role="heading" aria-level="2">What you had</span><small>${L.length} ${L.length === 1 ? 'food' : 'foods'} · tap one to change it</small></div>`;
    h += L.length ? `<div class="ls">${L.slice().reverse().map(fullRow).join('')}</div>` : `<div class="ls"><p class="empty">Nothing logged on this day.</p></div>`;
    h += `<button class="go alt" data-a="dayEdit" style="margin-top:8px">Add or change food on this day</button>`;
    if (D.show.moreNumbers && L.length && t.hasMore) h += moreHtml;
    if (trackOn('drinks') || dks.length) { h += `<div class="mh"><span role="heading" aria-level="2">Drinks</span><small>${dks.length ? mlText(dks.reduce((a, x) => a + x.ml, 0)) + ' · tap one to change it' : ''}</small></div>`;
      h += dks.length ? `<div class="ls">${dks.map(x => `<button class="row" data-drink="${x.id}"><span><span class="t">${time12(x.time)}</span>${esc(drinkName(x))}</span><span class="n">${mlText(x.ml)}</span></button>`).join('')}</div>` : `<div class="ls"><p class="empty">No drinks logged on this day.</p></div>`; }
    if (mds.length || pls.length) h += `<div class="mh"><span role="heading" aria-level="2">Meds, supplements and activities</span><small>${mds.length ? 'tap one to change it' : ''}</small></div><div class="ls">${[...mds.map(m => [m.time, medRow(m)]), ...pls.map(x => [x.tm, planRow(d, x)])].sort((a, b) => tk(a[0]) < tk(b[0]) ? -1 : 1).map(x => x[1]).join('')}</div>`;
    if (trackOn('output') || outs.length) { h += `<div class="mh"><span role="heading" aria-level="2">Output</span><small>${outs.length ? (outMl(d).n ? outMlText(outMl(d)) + ' · ' : '') + 'tap one to change it' : ''}</small></div>`;
    h += outs.length ? `<div class="ls">${outs.map(o => `<button class="row" data-out="${o.id}"><span><span class="t">${time12(o.time)}</span>${esc(consOf(o.score))}<small>${outBits(o)}${o.note ? ' · ' + esc(o.note) : ''}</small></span></button>`).join('')}</div>` : `<div class="ls"><p class="empty">No output entries on this day.</p></div>`; }
  }
  h += `<div class="mh"><span role="heading" aria-level="2">Count this day?</span><small>for your week and patterns</small></div><div class="chips" style="margin-bottom:6px">${MARKS.map(([k, w]) => `<button class="chip" data-a="dayMark" data-m="${k}" aria-pressed="${(dayMarkOf(d) || '') === k}">${w}</button>`).join('')}</div><p class="note" style="margin:0 0 4px">A day left out stays in your diary. It just doesn't count toward averages or patterns, because a missed or unusual day doesn't mean you didn't eat.</p>`;
  h += `<div class="mh"><span role="heading" aria-level="2">How the day went</span><small>just for you, optional</small></div><textarea class="in" id="dnote" rows="3" placeholder="Energy, mood, appetite, anything you noticed">${esc((S.dayNotes || {})[d] || '')}</textarea><p class="note" id="dsaved" role="status"></p>`;
  paint(h + tabBar());
  let tm; $('#dnote').oninput = ev => { clearTimeout(tm); tm = setTimeout(() => { S.dayNotes = S.dayNotes || {}; const v = ev.target.value.trim(); if (v) S.dayNotes[d] = v; else delete S.dayNotes[d]; save(); $('#dsaved').textContent = 'Saved'; }, 400); };
}

/* ---------- drinks: quick buttons with a cup size; the time matters for output ---------- */
// each drink button: poured drinks give numbers per "base" ml; sachets give numbers per sachet (mixed into water)
// plain starter buttons for someone new. People who already have buttons keep theirs (A's own list, with brand drinks, is BRAND_DRINKS below)
// numbers from the USDA food list (Standard Reference 28): brewed coffee or black tea, 250 ml; "with milk" adds 2 tbsp (30 ml) of 2% milk
const DRINK_TYPES = () => [
  { id: 'water', name: 'Water', unit: 'pour', base: 250, ml: 250, cal: 0, pro: 0, sod: 10, pot: 0, mg: 2.5, source: 'USDA food list, tap water.' },
  { id: 'coffee', name: 'Coffee', unit: 'pour', base: 250, ml: 250, cal: 2.5, pro: 0.3, sod: 5, pot: 122, mg: 7.5, source: 'USDA food list, brewed coffee, black.' },
  { id: 'coffeemilk', name: 'Coffee with milk', short: 'Coffee + milk', unit: 'pour', base: 250, ml: 250, cal: 17.5, pro: 1.3, sod: 19, pot: 164, mg: 10.8, source: 'USDA food list: 1 cup brewed coffee with 2 tbsp of 2% milk.' },
  { id: 'tea', name: 'Tea', unit: 'pour', base: 250, ml: 250, cal: 2.5, pro: 0, sod: 8, pot: 92, mg: 7.5, source: 'USDA food list, black tea, plain.' },
  { id: 'teamilk', name: 'Tea with milk', short: 'Tea + milk', unit: 'pour', base: 250, ml: 250, cal: 17.5, pro: 1.0, sod: 22, pot: 134, mg: 10.8, source: 'USDA food list: 1 cup black tea with 2 tbsp of 2% milk.' },
  { id: 'milk', name: 'Milk', unit: 'pour', base: 250, ml: 250, cal: 125, pro: 8.3, sod: 118, pot: 350, mg: 27.5, source: 'USDA food list, 2% milk.' },
  { id: 'juice', name: 'Small fruit juice', short: 'Juice', unit: 'pour', base: 200, ml: 200, cal: 98, pro: 1.4, sod: 4, pot: 356, mg: 20, source: 'USDA food list, orange juice from concentrate, 200 ml.' },
  { id: 'electro', name: 'Electrolyte drink', short: 'Electrolytes', unit: 'sachet', ml: 500, cal: null, pro: null, sod: null, pot: null, source: 'Brands differ a lot. Add the numbers from your box.' },
  { id: 'other', name: 'Other', unit: 'pour', base: 250, ml: 250, cal: 0, pro: 0, sod: null, pot: null, ask: true }];
const BRAND_DRINKS = () => [
  { id: 'water', name: 'Water', unit: 'pour', base: 250, ml: 250, cal: 0, pro: 0, sod: 10, pot: 0, mg: 2.5, source: 'USDA food list, tap water' },
  { id: 'coffee', name: 'Coffee', unit: 'pour', base: 250, ml: 250, cal: 2.5, pro: 0.3, sod: 5, pot: 122, mg: 7.5, source: 'USDA food list, brewed coffee, black' },
  { id: 'decaf', name: 'Decaf coffee', short: 'Decaf', unit: 'pour', base: 250, ml: 250, cal: 0, pro: 0.3, sod: 5, pot: 135, mg: 12.5, source: 'USDA food list, brewed decaf, black' },
  { id: 'tea', name: 'Tea', unit: 'pour', base: 250, ml: 250, cal: 2.5, pro: 0, sod: 8, pot: 92, mg: 7.5, source: 'USDA food list, black tea, plain' },
  { id: 'liquidiv', name: 'Liquid IV', unit: 'sachet', ml: 500, cal: 50, pro: 0, sod: 560, pot: 370, mg: 0, est: true, source: 'Liquid I.V. Hydration Multiplier, Lemon Lime, US label: 1 stick in about 500 mL of water. No magnesium on the label. Check your box; flavours differ.' },
  { id: 'lmnt', name: 'LMNT', unit: 'sachet', ml: 500, cal: 10, pro: 0, sod: 1000, pot: 200, mg: 60, est: true, source: 'LMNT website: 1,000 mg sodium, 200 mg potassium and 60 mg magnesium per stick. Calories are an estimate; check your box.' },
  { id: 'organika', name: 'Organika electrolytes', short: 'Organika', unit: 'sachet', ml: 500, cal: 0, pro: 0, sod: 30, pot: 150, est: true, source: 'Organika Electrolytes, Canadian label as listed by Fullscript: 30 mg sodium, 150 mg potassium per 3.5 g sachet or scoop, mixed in 500 ml water. 0 g sugar; calories are an estimate.' },
  { id: 'juice', name: 'Small fruit juice', short: 'Juice', unit: 'pour', base: 200, ml: 200, cal: 98, pro: 1.4, sod: 4, pot: 356, mg: 20, source: 'USDA food list, orange juice from concentrate, 200 ml' },
  { id: 'other', name: 'Other', unit: 'pour', base: 250, ml: 250, cal: 0, pro: 0, sod: null, pot: null, ask: true }];
const drinkTypes = () => { if (!S.drinkTypes) { S.drinkTypes = DRINK_TYPES(); S.milkAdded = 1; }
  if (!S.milkAdded) { S.milkAdded = 1; if (!S.drinkTypes.some(x => x.id === 'coffeemilk')) { const k = S.drinkTypes.findIndex(x => x.id === 'coffee'); S.drinkTypes.splice(k + 1, 0, DRINK_TYPES().find(x => x.id === 'coffeemilk')); } save(); } const o = S.drinkTypes.find(x => x.id === 'organika'); if (o && o.sod == null && o.pot == null) { Object.assign(o, BRAND_DRINKS().find(x => x.id === 'organika')); save(); }
  // r3-58: built-in drink buttons gained magnesium; fill it in where it was never set, then on drinks already logged
  if (!S.mgDrinks) { S.mgDrinks = 1; const defs = DRINK_TYPES().concat(BRAND_DRINKS()); S.drinkTypes.forEach(t => { const d = defs.find(x => x.id === t.id && x.mg != null); if (d && t.mg == null && t.source !== 'Your own numbers') { t.mg = d.mg; t.source = d.source; } }); S.drinkTypes.forEach(t => fillDrinkMg(t)); save(); }
  return S.drinkTypes; };
// a drink logged before its button had a magnesium number gets one now (only where it was unknown; other numbers stay as logged)
function fillDrinkMg(t) { if (!t || t.mg == null) return 0; let n = 0; (S.drinks || []).forEach(d => { if ((d.type || d.kind) === t.id && d.mg == null && d.ml > 0) { d.mg = drinkNums(t, d).mg; n++; } }); return n; }
const LEGACY = { water: 'Water', tea: 'Tea', coffee: 'Coffee', electrolyte: 'Electrolyte drink', other: 'Other drink' };
const drinkName0 = d => d.name || (drinkTypes().find(x => x.id === (d.type || d.kind)) || {}).name || LEGACY[d.kind] || 'Drink';
const drinkName = d => drinkName0(d) + (d.extras && d.extras.length ? ' with ' + listWords(d.extras.map(x => x.name.toLowerCase())) : '');
const listWords = L => L.length < 2 ? L.join('') : L.slice(0, -1).join(', ') + ' and ' + L[L.length - 1];
const shortName = t => t.short || t.name;
const POUR = [['½ cup', 125], ['Small glass or box', 200], ['1 cup', 250], ['1½ cups', 375], ['2 cups', 500]];
const mlText = ml => ml >= 1000 ? `${fmt1(ml / 1000)} L` : `${fmt(ml)} ml`;
const drinksOn = date => (S.drinks || []).filter(d => d.date === date).sort((a, b) => tk(a.time) < tk(b.time) ? 1 : -1);
// drinks with calories, protein or electrolytes count toward the day alongside food
const dayTotals = date => totals(entriesOn(date).concat(drinksOn(date).filter(d => d.cal != null || d.mg != null || d.sod != null || d.pot != null).map(d => ({ cal: d.cal || 0, pro: d.pro || 0, fat: d.fat ?? undefined, sod: d.sod ?? undefined, pot: d.pot ?? undefined, mg: d.mg ?? undefined, drink: true, other: (d.type || d.kind) === 'other' }))));
function drinksCard(date) {
  const L = drinksOn(date), ml = L.reduce((a, d) => a + (d.ml || 0), 0), open = !!S.drinksOpen;
  // rehydration drinks (sachets and powders like Liquid IV, LMNT, Organika) are shown apart, as high output leaflets count them separately
  const rh = L.filter(d => (drinkTypes().find(t => t.id === d.type) || {}).unit === 'sachet').reduce((a, d) => a + (d.ml || 0), 0);
  const sum = L.length ? `<b class="dkt">${mlText(ml)} ${date === todayStr() ? 'today' : 'that day'}</b>${rh ? ` · ${mlText(rh)} of it rehydration` : ''} · last at ${time12(L[0].time)}` : 'none yet today';
  const lastD = (S.drinks || []).slice().sort((a, b) => (a.date + a.time) < (b.date + b.time) ? 1 : -1)[0], lt = lastD && drinkTypes().find(t => t.id === lastD.type && (!t.hidden || t.fromList));
  const again = lt ? `<button class="dkag" data-a="drinkAgain">+ Same again<small>${esc(drinkName(lastD))}, ${lt.unit === 'sachet' && lastD.count !== 1 ? `${multWords(lastD.count || 1)} sachets, ` : ''}${mlText(lastD.ml)}</small></button>` : '';
  if (!open) return `<section class="card dk dkf"><button class="dkh" data-a="drinksOpen" aria-expanded="false"><span><b>Drinks</b><small>${sum}</small></span><span class="chev">Open<span aria-hidden="true"> ⌄</span></span></button>${again}</section>`;
  return `<section class="card dk"><button class="dkh" data-a="drinksClose" aria-expanded="true"><span><b>Drinks</b><small>${sum}</small></span><span class="chev">Close<span aria-hidden="true"> ⌃</span></span></button>
    <div class="dkb">${drinkTypes().filter(t => !t.hidden).map(t => `<button data-a="drink" data-k="${esc(t.id)}">${esc(shortName(t))}</button>`).join('')}</div>
    <button class="dknew dkfind" data-a="drinkFind">${icon.srch}<span>Search drinks<small>pop, juice, milk and more, from the food list</small></span></button>
    <button class="dknew" data-a="newDrink">+ New drink<small>a drink you just bought, from its label</small></button>
    ${again}
    <p class="note" style="margin:6px 2px 0">Drinks you add show in Today so far. To stop tracking drinks, go to Settings, under What I track.</p></section>`;
}
function drinkNums(t, d) { const k = t.unit === 'sachet' ? (d.count || 1) : d.ml / (t.base || 250); const v = x => x == null ? null : x * k;
  const o = { cal: v(t.cal), pro: v(t.pro), sod: v(t.sod), pot: v(t.pot), mg: v(t.mg), est: !!t.est }; if (t.fat != null) o.fat = v(t.fat); return o; }
/* ---------- X1 (A, 2026-12-16): extras in a drink (sweetener, oat milk, egg nog...). Each person keeps their own list (S.drinkExtras);
   nothing is filled in for anyone. A logged drink keeps a copy of its extras with the numbers it was logged with. ---------- */
const takesExtras = t => t && t.unit === 'pour' && /coffee|decaf|\btea\b|latte|chai|cocoa|hot chocolate|matcha|espresso|americano|cappuccino/i.test(`${t.id} ${t.name}`);
const EX_AMTS = { tbsp: [['1 tbsp', 1], ['2 tbsp', 2], ['3 tbsp', 3], ['¼ cup', 4], ['½ cup', 8]], tsp: [['½ tsp', .5], ['1 tsp', 1], ['2 tsp', 2], ['3 tsp', 3]],
  packet: [['1 packet', 1], ['2 packets', 2], ['3 packets', 3]], serving: [['½', .5], ['1', 1], ['2', 2]] };
const exAmtWord = (x, n) => { const L = EX_AMTS[x.unit] || EX_AMTS.serving, hit = L.find(a => Math.abs(a[1] - n) < .01);
  return x.unit === 'serving' ? (n === 1 ? x.amt : `${hit ? hit[0] : fmt1(n)} × ${x.amt}`) : hit ? hit[0] : `${fmt1(n)} ${x.unit}`; };
const EX_KEYS = ['cal', 'pro', 'fat', 'sod', 'pot', 'mg'];
function extraPart(x, n) { if (!x) return null; const p = { id: x.id, name: x.name, n, amt: exAmtWord(x, n) }; EX_KEYS.forEach(k => { if (x[k] != null) p[k] = x[k] * n; }); if (x.est) p.est = true; return p; }
function drinkAll(t, d) { const o = drinkNums(t, d); (d.extras || []).forEach(p => { EX_KEYS.forEach(k => { if (p[k] != null) o[k] = (o[k] || 0) + p[k]; }); if (p.est) o.est = true; }); return o; }
function extrasBox(d) { const L = S.drinkExtras || [];
  const on = L.map(x => { const p = d.extras.find(y => y.id === x.id); return `<button class="chip" data-ex="${esc(x.id)}" aria-pressed="${!!p}">${p ? '✓ ' : ''}${esc(x.name)}${p ? `<small> · ${esc(p.amt)}</small>` : ''}</button>`; }).join('');
  const amts = d.extras.map(p => { const x = L.find(y => y.id === p.id) || { unit: 'serving', amt: p.amt }; return `<div class="exr" data-exid="${esc(p.id)}"><span>${esc(p.name)}</span><span class="chips">${(EX_AMTS[x.unit] || EX_AMTS.serving).map(([l, n]) => `<button class="chip" data-exn="${n}" aria-pressed="${Math.abs(n - p.n) < .01}">${x.unit === 'serving' ? esc(l + '×') : esc(l)}</button>`).join('')}</span></div>`; }).join('');
  return `<label class="f">Anything in it?</label><div class="chips">${on}<button class="chip add" id="dexadd">${L.length ? '+ Add or edit' : '+ Add milk, sweetener and more'}</button></div>
    ${amts ? `<div class="exl">${amts}</div>` : L.length ? '<p class="note" style="margin:4px 2px 0">Nothing ticked: just the drink.</p>' : '<p class="note" style="margin:4px 2px 0">Set up what you usually add once. Then it\'s a tick.</p>'}`; }
// common extras, numbers per unit from the USDA food list (Standard Reference, Release 28) unless marked an estimate
const EXTRA_IDEAS = [
  { id: 'x-sugar', name: 'Sugar', unit: 'tsp', n: 1, cal: 16.3, pro: 0, sod: 0, pot: 0.1, source: 'USDA food list, sugars, granulated: 1 tsp is 4.2 g.' },
  { id: 'x-sweet', name: 'Sweetener', unit: 'packet', n: 1, cal: 3.4, pro: 0, sod: 0, pot: 0, source: 'USDA food list, sucralose tabletop sweetener (like Splenda): 1 packet is 1 g.' },
  { id: 'x-honey', name: 'Honey', unit: 'tsp', n: 1, cal: 21.3, pro: 0, sod: 0.3, pot: 3.6, source: 'USDA food list, honey: 1 tsp is 7 g.' },
  { id: 'x-maple', name: 'Maple syrup', unit: 'tsp', n: 1, cal: 17.3, pro: 0, sod: 0.8, pot: 14.1, source: 'USDA food list, maple syrup: 1 tsp is 6.7 g.' },
  { id: 'x-milk2', name: 'Milk (2%)', unit: 'tbsp', n: 2, cal: 7.6, pro: 0.5, fat: 0.3, sod: 7.2, pot: 21.4, source: 'USDA food list, 2% milk: 1 tbsp is 15 g.' },
  { id: 'x-milk3', name: 'Whole milk', unit: 'tbsp', n: 2, cal: 9.2, pro: 0.5, fat: 0.5, sod: 6.5, pot: 19.8, source: 'USDA food list, whole milk: 1 tbsp is 15 g.' },
  { id: 'x-cream10', name: 'Cream (10%)', unit: 'tbsp', n: 1, cal: 18.5, pro: 0.5, fat: 1.6, sod: 9.2, pot: 19.8, source: 'USDA food list, half and half (about 10% fat, sold as 10% cream in Canada): 1 tbsp is 15 g.' },
  { id: 'x-cream18', name: 'Cream (18%)', unit: 'tbsp', n: 1, cal: 28.7, pro: 0.4, fat: 2.9, sod: 10.8, pot: 20.4, source: 'USDA food list, light or coffee cream (about 19% fat, sold as 18% cream in Canada): 1 tbsp is 15 g.' },
  { id: 'x-oat', name: 'Oat milk', unit: 'tbsp', n: 2, cal: 7.5, pro: 0.2, est: true, source: "Estimate: original oat drinks are about 120 cal and 3 g protein a cup. Brands differ. To use your carton's numbers, add it under Something else instead." },
  { id: 'x-almond', name: 'Almond milk', unit: 'tbsp', n: 2, cal: 0.9, pro: 0, fat: 0.1, sod: 4.4, pot: 4.2, source: 'USDA food list, almond milk, unsweetened: 1 tbsp is 15 g.' },
  { id: 'x-nog', name: 'Egg nog', unit: 'tbsp', n: 2, cal: 14, pro: 0.7, fat: 0.7, sod: 8.6, pot: 26.2, source: 'USDA food list, eggnog: 1 tbsp is 16 g.' }];
function extrasSheet(back) {
  const mine = () => S.drinkExtras || [], has = id => mine().some(x => x.id === id);
  const myFoods = S.foods.filter(f => !f.removed && !f.kind && !f.batchLeft && !isLeft(f) && !f.once && !has('f-' + f.id)).sort((a, b) => (isAddon(b) ? 1 : 0) - (isAddon(a) ? 1 : 0) || a.name.localeCompare(b.name));
  openSheet(`<h2>What you add to drinks</h2><p class="sub">Your own list, for coffee, tea and other hot drinks. Tick them in a drink, and the calories and protein count.</p>
    ${mine().length ? `<div class="slh">Your list</div><div class="ls">${mine().map(x => `<div class="row"><span>${esc(x.name)}<small>${esc(exAmtWord(x, 1))}: ${fmt(x.cal || 0)} cal · ${fmt1(x.pro || 0)} g protein${x.est ? ' · estimate' : ''}</small></span><button class="ic" data-xr="${esc(x.id)}" aria-label="Take ${esc(x.name)} off your list">×</button></div>`).join('')}</div>` : ''}
    <div class="slh">Add one</div><div class="chips">${EXTRA_IDEAS.filter(x => !has(x.id)).map(x => `<button class="chip" data-xi="${x.id}">${esc(x.name)}<span>${esc(exAmtWord(x, 1))}: ${fmt(x.cal)} cal${x.est ? ', estimate' : ''}</span></button>`).join('')}</div>
    ${myFoods.length ? (() => { const ch = L => `<div class="chips">${L.map(f => `<button class="chip" data-xf="${esc(f.id)}">${esc(f.name)}<span>${esc(f.usual || 'usual amount')}</span></button>`).join('')}</div>`, ad = myFoods.filter(isAddon), rest = myFoods.filter(f => !isAddon(f));
      return `<div class="slh">From my foods</div>${ad.length ? ch(ad) : ''}${rest.length ? `<details class="more" style="margin-top:6px"><summary>${ad.length ? 'More of my foods' : 'Show my foods'}</summary>${ch(rest)}</details>` : ''}`; })() : ''}
    <details class="more" style="margin-top:12px"><summary>Something else? Type it in</summary>
      <label class="f" for="xn">What is it?</label><input class="in" id="xn" maxlength="30" placeholder="e.g. Coffee-mate, caramel syrup">
      <label class="f">Numbers are for</label><div class="seg" id="xu"><button data-u="tbsp" aria-pressed="true">1 tbsp</button><button data-u="tsp" aria-pressed="false">1 tsp</button><button data-u="packet" aria-pressed="false">1 packet</button></div>
      <div class="two"><div><label class="f" for="xc">Calories</label><input class="in" id="xc" inputmode="decimal"></div><div><label class="f" for="xp">Protein (g)</label><input class="in" id="xp" inputmode="decimal" placeholder="0"></div></div>
      <p class="err" id="xerr" role="alert"></p><button class="go alt" id="xadd">Add to my list</button></details>
    <button class="go" id="xdone" style="margin-top:14px">Done</button>`, sh => {
    const again = () => extrasSheet(back), add = x => { S.drinkExtras = [...mine(), x]; save(); again(); };
    sh.querySelectorAll('[data-xi]').forEach(b => b.onclick = () => add({ ...EXTRA_IDEAS.find(x => x.id === b.dataset.xi) }));
    sh.querySelectorAll('[data-xf]').forEach(b => b.onclick = () => { const f = food(b.dataset.xf); const x = { id: 'f-' + f.id, name: f.name, unit: 'serving', amt: f.usual || 'usual amount', n: 1, source: f.source || 'Your own food' };
      EX_KEYS.forEach(k => { if (f[k] != null) x[k] = f[k]; }); if (f.est) x.est = true; add(x); });
    sh.querySelectorAll('[data-xr]').forEach(b => b.onclick = sureFn(b, () => { S.drinkExtras = mine().filter(x => x.id !== b.dataset.xr); save(); again(); }));
    let u = 'tbsp'; $('#xu', sh).onclick = ev => { const b = ev.target.closest('[data-u]'); if (!b) return; u = b.dataset.u; sh.querySelectorAll('#xu [data-u]').forEach(x => x.setAttribute('aria-pressed', x === b)); };
    $('#xadd', sh).onclick = () => { const n = $('#xn', sh).value.trim(), c = num($('#xc', sh).value), p = num($('#xp', sh).value) || 0;
      if (!n || !(c >= 0) || $('#xc', sh).value.trim() === '') { $('#xerr', sh).textContent = 'Add a name and the calories (from the label).'; return; }
      add({ id: 'x-' + uid(), name: n.slice(0, 30), unit: u, n: 1, cal: c, pro: p, source: 'Your own numbers' }); };
    $('#xdone', sh).onclick = () => back ? back() : closeSheet();
  });
}
function drinkSheet(typeId, id, draft) {
  const d0 = id ? (S.drinks || []).find(x => x.id === id) : null;
  const t = drinkTypes().find(x => x.id === (d0 ? (d0.type || d0.kind) : typeId)) || drinkTypes().find(x => x.id === 'other');
  const d = draft || (d0 ? { count: 1, ...JSON.parse(JSON.stringify(d0)) } : { type: t.id, ml: (S.lastMl || {})[t.id] || t.ml, count: 1, time: defTime(), name: t.ask ? '' : undefined });
  // X1 (A, 2026-12-16): hot drinks ask "Anything in it?", starting with your last mix for that drink
  const exOn = takesExtras(t); if (exOn && !draft && !d0) { const mix = (S.drinkMix || {})[t.id] || []; d.extras = mix.map(m => extraPart((S.drinkExtras || []).find(x => x.id === m.id), m.n)).filter(Boolean); }
  if (!d.extras) d.extras = [];
  const sachet = t.unit === 'sachet', sizes = sachet ? [['250 ml', 250], ['500 ml', 500], ['750 ml', 750], ['1 L', 1000]] : t.size && !POUR.some(x => x[1] === t.size[1]) ? [t.size, ...POUR] : POUR;
  const custom = !sizes.some(x => x[1] === d.ml);
  const nums = () => { const n = drinkAll(t, d); return n.cal == null ? '' : `${fmt(n.cal)} cal${n.pro ? ' · ' + fmt1(n.pro) + ' g protein' : ''}${n.fat ? ' · ' + fmt1(n.fat) + ' g fat' : ''}${n.mg != null && trackOn('mg') ? ' · ' + fmt(n.mg) + ' mg magnesium' : ''}${n.sod != null ? ' · ' + fmt(n.sod) + ' mg sodium' : ''}${n.pot != null ? ' · ' + fmt(n.pot) + ' mg potassium' : ''}${n.est ? ' <em class="e">estimate</em>' : ''}`; };
  openSheet(`${d0 ? `<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px"><h2>${esc(drinkName(d))}</h2><button class="lk red" id="ddel" style="flex:none;padding-top:2px">Remove</button></div>` : `<h2>${esc(t.name)}</h2>`}${whenBar('dtm', d.time, { date: d.date || day, ask: 'When did you have it?' })}
    <p class="sub">${sachet ? 'How many sachets or scoops, and how much water?' : 'How much? A regular mug is about 1 cup (250 ml).'}</p>
    ${t.ask ? `<label class="f" for="dn">What was it?</label><input class="in" id="dn" value="${esc(d.name || '')}" placeholder="e.g. sparkling water, broth"><p class="note" style="margin:4px 2px 0">Pop, juice or milk? <button class="lk" id="dfind" style="display:inline;min-height:0;padding:0">Search drinks</button> instead, so the calories count.</p>` : ''}
    ${sachet ? `<label class="f">Sachets or scoops</label><div class="chips" id="dct">${[['½', 0.5], ['1', 1], ['2', 2]].map(([l, c]) => `<button class="chip" data-c="${c}" aria-pressed="${d.count === c}">${l}</button>`).join('')}</div>` : ''}
    <label class="f">${sachet ? 'Water' : 'How much'}</label><div class="chips" id="dsz">${sizes.map(([l, ml]) => `<button class="chip" data-ml="${ml}" aria-pressed="${d.ml === ml}">${l}${l.includes('ml') || l.includes(' L') ? '' : `<span>${ml} ml</span>`}</button>`).join('')}<button class="chip" data-ml="x" aria-pressed="${custom}">Other<span>type ml</span></button></div>
    <div id="dcx" style="display:${custom ? 'block' : 'none'}"><label class="f" for="dml">Millilitres</label><input class="in" id="dml" inputmode="numeric" value="${custom ? d.ml : ''}"></div>
    ${exOn ? `<div id="dex">${extrasBox(d)}</div>` : ''}
    <div class="sum" id="dnum" style="display:${nums() ? 'block' : 'none'}">${nums()}</div>
    <p class="err" id="derr" role="alert"></p>
    ${!d0 && t.fromList && t.hidden ? `<label class="sw" style="border:0"><span>Keep it as a button in Drinks<small style="display:block;color:var(--mut);font-weight:400">One tap next time</small></span><input type="checkbox" id="dkeep"></label>` : ''}
    <div class="stick"><button class="go" id="dok">${d0 ? 'Save changes' : 'Add drink'}</button></div>${d0 ? dayLinks() : ''}
    ${t.source ? `<p class="note">Numbers: ${esc(t.source.trim().replace(/([^.!?])$/, '$1.'))} You can change them in Settings, under "My drink buttons".</p>` : ''}`, sh => {
    const upd = () => { const el = $('#dnum', sh), h = nums(); el.innerHTML = h; el.style.display = h ? 'block' : 'none'; };
    $('#dsz', sh).onclick = ev => { const b = ev.target.closest('[data-ml]'); if (!b) return; sh.querySelectorAll('[data-ml]').forEach(x => x.setAttribute('aria-pressed', x === b));
      if (b.dataset.ml === 'x') { $('#dcx', sh).style.display = 'block'; $('#dml', sh).focus(); d.ml = null; } else { $('#dcx', sh).style.display = 'none'; d.ml = +b.dataset.ml; upd(); } };
    const dml = $('#dml', sh); dml.oninput = () => { const v = Math.round(num(dml.value)); if (v > 0) { d.ml = v; upd(); } };
    const dct = $('#dct', sh); if (dct) dct.onclick = ev => { const b = ev.target.closest('[data-c]'); if (!b) return; dct.querySelectorAll('[data-c]').forEach(x => x.setAttribute('aria-pressed', x === b)); d.count = +b.dataset.c; upd(); };
    $('#dok', sh).onclick = () => {
      if (!d.ml) d.ml = Math.round(num($('#dml', sh).value));
      if (!(d.ml > 0 && d.ml < 5000)) { $('#derr', sh).textContent = 'Pick a size, or type the millilitres.'; return; }
      d.time = $('#dtm', sh).value || d.time; if (t.ask) d.name = ($('#dn', sh).value || '').trim().slice(0, 40) || 'Other drink';
      if (!d.extras.length) delete d.extras; Object.assign(d, drinkAll(t, d)); d.type = t.id;
      if (exOn) { S.drinkMix = S.drinkMix || {}; S.drinkMix[t.id] = (d.extras || []).map(x => ({ id: x.id, n: x.n })); }
      S.lastMl = S.lastMl || {}; S.lastMl[t.id] = d.ml; const dk = $('#dkeep', sh); if (dk && dk.checked) t.hidden = false;
      if (d0) { if (!d.extras) delete d0.extras; Object.assign(d0, d); save(); closeSheet(); render(); toast('Saved'); return; }
      const nd = { id: uid(), date: day, ...d }; S.drinks.push(nd); save(); closeSheet(); render();
      toast(`Added ${drinkName(nd)}, ${mlText(nd.ml)}`, () => { S.drinks = S.drinks.filter(x => x.id !== nd.id); save(); render(); }, () => drinkSheet(null, nd.id), 'Change');
    };
    if (d0) whenSaves(sh, 'dtm', v => { d0.time = v; d.time = v; });
    const df = $('#dfind', sh); if (df) df.onclick = () => drinkFindSheet(($('#dn', sh).value || '').trim());
    const dx = $('#dex', sh); if (dx) dx.onclick = ev => {
      const keepDraft = () => { d.time = $('#dtm', sh).value || d.time; if (t.ask) d.name = ($('#dn', sh).value || '').trim(); return d; };
      const tick = ev.target.closest('[data-ex]'), amt = ev.target.closest('[data-exn]');
      if (tick) { const x = (S.drinkExtras || []).find(y => y.id === tick.dataset.ex); if (!x) return; const i = d.extras.findIndex(y => y.id === x.id);
        if (i >= 0) d.extras.splice(i, 1); else d.extras.push(extraPart(x, x.n || 1)); }
      else if (amt) { const p = d.extras.find(y => y.id === amt.closest('[data-exid]').dataset.exid); if (!p) return; const x = (S.drinkExtras || []).find(y => y.id === p.id) || p;
        const k = extraPart(x, +amt.dataset.exn); Object.assign(p, k); if (S.drinkExtras) { const sx = S.drinkExtras.find(y => y.id === p.id); if (sx) sx.n = +amt.dataset.exn; } }
      else if (ev.target.closest('#dexadd')) return extrasSheet(() => drinkSheet(typeId, id, keepDraft()));
      else return;
      dx.innerHTML = extrasBox(d); upd(); };
    if (d0) bindDayLinks(sh, { rec: d0, name: drinkName(d0), list: () => S.drinks, back: () => drinkSheet(null, d0.id) });
    const dd = $('#ddel', sh); if (dd) dd.onclick = sureFn(dd, () => { const i = S.drinks.indexOf(d0); S.drinks.splice(i, 1); save(); closeSheet(); render(); toast('Removed', () => { S.drinks.splice(i, 0, d0); save(); render(); }); });
  });
}
/* ---------- A (2026-12-15): search drinks like pop or juice. A drink picked from the food list is logged as a drink, so it counts toward
   how much you drank and toward calories. It's kept as a hidden drink button (one per food list item) that can be shown in Drinks. ---------- */
const DRINKY = /^beverages|carbonated|\bsoda\b|soft drink|juice|lemonade|limeade|smoothie|energy drink|sports drink|^milk|, milk\b|milk, |\bdrinks?\b|nectar|kefir|eggnog|milkshake|\bshake\b|chocolate milk|cocoa, .*prepared|^coffee|^tea, |\bwine\b|\bbeer\b/i;
const NOT_DRINK = /^candies|^milk chocolate|baking chocolate|powder|dry mix|mix, dry|undiluted|\bdry\b|condensed|evaporated|ice cream|cereal|bar\b|cookie|candy|\bbread\b|cheese|pudding|frozen novelt|popsicle|ice pop|bean|instant, (?!prepared)|leaves|grounds|crystals/i;
const isDrinkItem = i => { const n = LIST.foods[i][0]; return DRINKY.test(n) && !NOT_DRINK.test(n); };
function listDrinkType(i) {
  const x = LIST.foods[i], ms = listMeasures(i);
  let t = drinkTypes().find(y => y.srcName === x[0]); if (t) return t;
  // grams per mL from a measure that gives mL, or from a cup (about 240 mL)
  const ml1 = ms.map(([l, g]) => { const v = l.match(/([\d.]+) mL/); return v ? [g / +v[1], +v[1], l] : /^1 cup\b/.test(l) ? [g / 240, 240, l] : null; }).filter(Boolean);
  const gpm = ml1.length ? ml1[0][0] : 1.04, first = ml1.find(a => a[1] >= 100 && a[1] <= 1000 && !/^1 cup\b/.test(a[2]));
  const g = 250 * gpm, v = k => x[k] == null ? null : x[k] * g / 100;
  t = { id: uid(), name: LISTP[i], srcName: x[0], unit: 'pour', base: 250, ml: first ? first[1] : 250, cal: v(1), pro: v(2), fat: v(3), sod: v(4), pot: v(5), mg: v(6), hidden: true, fromList: true,
    source: `USDA food list (Standard Reference, Release 28), listed there as "${x[0]}". Numbers are for 250 ml`, ...(first ? { size: [first[2].replace(/\s*\([^)]*mL\)/, '').replace(/, or bottle/, '') || first[2], first[1]] } : {}) };
  const L = drinkTypes(); L.splice(L.length - 1, 0, t); save(); return t;
}
function drinkFindSheet(q0 = '') {
  openSheet(`<h2>Search drinks</h2><p class="sub">Your drink buttons first, then drinks from the full food list. What you pick counts toward your drinks and your calories.</p>
    <div class="srch">${icon.srch}<input id="dq" type="search" placeholder="Like pop, juice or chocolate milk" autocomplete="off" aria-label="Search drinks" value="${esc(q0)}"></div><div id="dres"></div>`, sh => {
    const draw = () => { const q = $('#dq', sh).value.trim(), w = fold(q).split(/\s+/).filter(Boolean), el = $('#dres', sh); if (!q) { el.innerHTML = ''; return; }
      const own = drinkTypes().filter(t => !t.ask && w.every(x => fold(t.name).includes(x) || (t.srcName && fold(t.srcName).includes(x)) || (synOf(q.toLowerCase()) || '').split(' ').some(s => s && fold(t.srcName || '').includes(s))));
      const nums = t => t.cal == null ? 'no numbers' : t.size ? `${fmt(t.cal * t.size[1] / (t.base || 250))} cal per ${esc(t.size[0])}` : `${fmt(t.cal)} cal per ${t.base || 250} ml`;
      const lh = LIST ? searchList(q, 60).filter(isDrinkItem).filter(i => !own.some(t => t.srcName === LIST.foods[i][0])).map((i, k) => [/^(lemon|lime) juice|concentrate|babyfood/i.test(LIST.foods[i][0]) ? k + 100 : k, i]).sort((a, b) => a[0] - b[0]).map(a => a[1]).slice(0, 12) : [];
      el.innerHTML = srcHead('Your drinks', own.length ? 'buttons and drinks you had before' : `none match "${esc(q)}"`) + own.map(t => `<button class="row" data-dto="${esc(t.id)}"><span>${esc(t.name)}<small>${t.unit === 'sachet' ? 'sachet' : nums(t)}</small></span><span class="n">›</span></button>`).join('')
        + (LIST ? (lh.length ? srcHead('Full food list', 'USDA, numbers per 1 cup (250 ml)') + lh.map(i => { const x = LIST.foods[i], g = 250 * 1.04; return `<button class="row" data-dtl="${i}"><span>${esc(LISTP[i])}<small>about ${fmt(x[1] * g / 100)} cal · ${fmt1(x[2] * g / 100)} g protein per cup</small></span><span class="n">›</span></button>`; }).join('') : srcHead('Full food list', `no drinks for "${esc(q)}"`)) : '<p class="note">Loading the food list...</p>')
        + `<div class="nf cf"><b>Can't find it?</b><p class="note" style="margin:2px 0 6px">Try another word, like "cola" or "orange". Or:</p><button class="go alt" id="dnew">+ New drink: copy the numbers from its label</button></div>`;
      el.querySelectorAll('[data-dto]').forEach(b => b.onclick = () => drinkSheet(b.dataset.dto));
      el.querySelectorAll('[data-dtl]').forEach(b => b.onclick = () => drinkSheet(listDrinkType(+b.dataset.dtl).id));
      $('#dnew', sh).onclick = () => drinkTypeSheet(null, id => drinkSheet(id)); };
    $('#dq', sh).oninput = draw; if (!LIST) loadList().then(draw); draw(); setTimeout(() => $('#dq', sh).focus(), 50);
  });
}
// Settings: edit the drink buttons
function drinkTypesSheet() {
  const row = t => `<button class="row" data-dt="${esc(t.id)}"><span>${esc(t.name)}${t.hidden ? ' <small style="display:inline">(hidden)</small>' : ''}<small>${t.unit === 'sachet' ? 'per sachet' : 'per ' + (t.base || 250) + ' ml'}: ${t.cal == null ? 'no numbers' : fmt(t.cal) + ' cal' + (t.sod != null ? ' · ' + fmt(t.sod) + ' mg sodium' : '') + (t.pot != null ? ' · ' + fmt(t.pot) + ' mg potassium' : '') + (trackOn('mg') ? (t.mg != null ? ' · ' + fmt(t.mg) + ' mg magnesium' : ' · magnesium not known') : '')}</small></span><span class="n">›</span></button>`;
  openSheet(`<h2>My drink buttons</h2><p class="sub">Tap one to rename it, change its numbers or hide it. Each one is a button in the Drinks card on Today. Drinks already logged keep their numbers.</p><div class="ls">${drinkTypes().map(row).join('')}</div>
    <button class="go alt" id="dtadd" style="margin-top:8px">+ Add one</button><button class="go" id="dtdone">Done</button>`, sh => {
    sh.querySelectorAll('[data-dt]').forEach(b => b.onclick = () => drinkTypeSheet(b.dataset.dt));
    $('#dtadd', sh).onclick = () => drinkTypeSheet(null); $('#dtdone', sh).onclick = () => { closeSheet(); render(); };
  }, settingsSheet);
}
function drinkTypeSheet(id, after) {
  const t0 = id ? drinkTypes().find(x => x.id === id) : null, t = t0 ? { ...t0 } : { name: '', unit: 'pour', base: 250, ml: 250, cal: '', pro: '', sod: '', pot: '' };
  const v = x => x == null ? '' : x;
  openSheet(`<h2>${t0 ? esc(t0.name) : 'New drink'}</h2>${t0 ? '' : '<p class="sub">It becomes a button in Drinks, so next time it\'s one tap. Copy the numbers from the Nutrition Facts on the package.</p>'}
    <label class="f" for="tn">Name</label><input class="in" id="tn" value="${esc(t.name)}" placeholder="e.g. Pedialyte, chocolate milk">
    <label class="f">What kind?</label><div class="seg" id="tu"><button data-u="pour" aria-pressed="${t.unit !== 'sachet'}">Ready to drink</button><button data-u="sachet" aria-pressed="${t.unit === 'sachet'}">Powder or sachet</button></div>
    <p class="note" id="tbn">${t.unit === 'sachet' ? 'Numbers below are for 1 sachet or scoop.' : 'Numbers below are for 250 ml (1 cup). If the label is for a different amount, like a 355 ml can, use the numbers for 250 ml or your best guess.'}</p>
    <div class="two"><div><label class="f" for="tc">Calories</label><input class="in" id="tc" inputmode="decimal" value="${v(t.cal)}"></div><div><label class="f" for="tp">Protein (g)</label><input class="in" id="tp" inputmode="decimal" value="${v(t.pro)}"></div></div>
    <p class="note" style="margin:12px 0 0"><b>If listed on the label</b> (leave empty if not)</p>
    <div class="two"><div><label class="f" for="tf">Fat (g)</label><input class="in" id="tf" inputmode="decimal" value="${v(t.fat)}"></div><div><label class="f" for="ts">Sodium (mg)</label><input class="in" id="ts" inputmode="decimal" value="${v(t.sod)}"></div></div>
    <div class="two"><div><label class="f" for="tk">Potassium (mg)</label><input class="in" id="tk" inputmode="decimal" value="${v(t.pot)}"></div>${trackOn('mg') ? `<div><label class="f" for="tmg">Magnesium (mg)</label><input class="in" id="tmg" inputmode="decimal" value="${v(t.mg)}"></div>` : '<div></div>'}</div>
    ${trackOn('mg') ? '' : '<p class="note" style="margin:4px 0 0">Magnesium shows here once it\'s on in Settings, under What I track.</p>'}
    <label class="sw" style="border:0"><span>Show this button</span><input type="checkbox" id="tsh" ${t.hidden ? '' : 'checked'}></label>
    <p class="err" id="terr" role="alert"></p><button class="go" id="tok">${after ? (after.label || 'Save and add one now') : 'Save'}</button><div class="center"><button class="lk" id="tback">${after ? 'Cancel' : 'Back'}</button>${t0 && !DRINK_TYPES().some(x => x.id === t0.id) ? ' <button class="lk red" id="tdel">Delete</button>' : ''}</div>`, sh => {
    $('#tu', sh).onclick = ev => { const b = ev.target.closest('[data-u]'); if (!b) return; t.unit = b.dataset.u; sh.querySelectorAll('[data-u]').forEach(x => x.setAttribute('aria-pressed', x === b)); $('#tbn', sh).textContent = t.unit === 'sachet' ? 'Numbers below are for 1 sachet or scoop.' : 'Numbers below are for 250 ml (1 cup). If the label is for a different amount, like a 355 ml can, use the numbers for 250 ml or your best guess.'; };
    const n = sel => { const x = $(sel, sh).value.trim(); return x === '' ? null : num(x); };
    $('#tok', sh).onclick = () => { const name = $('#tn', sh).value.trim(), er = $('#terr', sh); if (!name) { er.textContent = 'Give it a name.'; return; }
      if (n('#tc') == null || !(n('#tc') >= 0)) { er.textContent = 'Add the calories. Use 0 if the label says 0.'; return; }
      if (n('#tp') == null || !(n('#tp') >= 0)) { er.textContent = 'Add the protein. Use 0 if the label says 0.'; return; }
      Object.assign(t, { name: name.slice(0, 30), cal: n('#tc'), pro: n('#tp'), fat: n('#tf'), sod: n('#ts'), pot: n('#tk'), mg: $('#tmg', sh) ? n('#tmg') : t.mg, hidden: !$('#tsh', sh).checked });
      if (t.unit === 'sachet') t.ml = t.ml || 500; else if (!t0 || t0.unit === 'sachet') { t.base = 250; t.ml = 250; }
      if (t0) { if (['cal', 'pro', 'fat', 'sod', 'pot', 'mg'].some(k => (t0[k] ?? null) !== (t[k] ?? null))) { t.source = 'Your own numbers'; t.est = false; } Object.assign(t0, t); fillDrinkMg(t0); } else { t.id = uid(); drinkTypes().splice(drinkTypes().length - 1, 0, { source: 'Your own numbers', ...t }); }
      save(); if (after) { render(); after(t0 ? t0.id : t.id); } else drinkTypesSheet(); };
    $('#tback', sh).onclick = () => after ? closeSheet() : drinkTypesSheet();
    const td = $('#tdel', sh); if (td) td.onclick = sureFn(td, () => { S.drinkTypes = drinkTypes().filter(x => x.id !== t0.id); save(); drinkTypesSheet(); });
  }, after ? null : drinkTypesSheet);
}

/* ---------- a clean start for a new person: 15 everyday foods from the USDA list ---------- */
const STARTER = [['Egg, whole, cooked, hard-boiled', 'Protein', '1 large', 50], ['Chicken, broilers or fryers, breast, meat only, cooked, roasted', 'Protein', '1 palm-size piece (85 g)', 85], ['Fish, tuna, light, canned in water, drained solids', 'Protein', '85 g drained (about ⅔ of a 170 g can)', 85],
  ['Yogurt, Greek, plain, whole milk', 'Cheese and dairy', '¾ cup', 170], ['Cheese, cheddar', 'Cheese and dairy', '1 thumb-size piece (28 g)', 28], ['Milk, reduced fat, fluid, 2% milkfat, with added vitamin A and vitamin D', 'Cheese and dairy', '1 cup', 244], ['Cheese, cottage, creamed, large or small curd', 'Cheese and dairy', '½ cup', 113],
  ['Peanut butter, smooth style, with salt', 'Add-ons', '1 tbsp', 16], ['Butter, salted', 'Add-ons', '1 tsp', 4.7], ['Honey', 'Add-ons', '1 tbsp', 21],
  ['Bananas, raw', 'Fruit and vegetables', '1 medium', 118], ['Apples, raw, with skin', 'Fruit and vegetables', '1 medium', 182],
  // gentle cooked vegetables for an ileostomy: soft, peeled, low fibre (UCLH leaflet); amounts are USDA household measures
  ['Applesauce, canned, unsweetened, without added ascorbic acid (includes USDA commodity)', 'Fruit and vegetables', '½ cup', 122], ['Carrots, cooked, boiled, drained, without salt', 'Fruit and vegetables', '½ cup, cooked', 78],
  ['Squash, winter, butternut, cooked, baked, without salt', 'Fruit and vegetables', '½ cup, cooked', 103], ['Squash, summer, zucchini, includes skin, cooked, boiled, drained, without salt', 'Fruit and vegetables', '½ cup, cooked (peel it if skins bother you)', 90],
  ['Potatoes, boiled, cooked without skin, flesh, without salt', 'Sides and staples', '½ cup, no skin', 78],
  ['Bread, whole-wheat, commercially prepared, toasted', 'Breads and baking', '1 slice', 25], ['Oats', 'Breads and baking', '½ cup dry', 40],
  ['Rice, white, long-grain, regular, cooked, enriched, with salt', 'Sides and staples', '1 cup', 158], ['KEEBLER, TOWN HOUSE, FLIPSIDES, Pretzel Crackers, Original', 'Snacks', '10 crackers', 30]];
// set a starter food's usual amount to an everyday size, keeping the list's other measures as extra amounts
function setUsual(f, i, label, g) {
  label = ozFix(label); const x = LIST.foods[i]; f.usual = label; f.g = g; f.cal = x[1] * g / 100; f.pro = x[2] * g / 100;
  if (x[3] != null) f.fat = x[3] * g / 100; if (x[4] != null) f.sod = x[4] * g / 100; if (x[5] != null) f.pot = x[5] * g / 100; if (x[6] != null) f.mg = x[6] * g / 100;
  f.portions = listMeasures(i).filter(m => m[0] !== label).map(m => ({ name: m[0], mult: m[1] / g }));
}
async function addStarter(first) {
  const msg = $('#stmsg'); if (msg) msg.textContent = 'Adding...';
  await loadList(); if (!LIST) { if (msg) msg.textContent = 'The food list could not load. Try again, or start with an empty menu.'; return; }
  let n = 0; STARTER.forEach(([nm, g, label, gr]) => { const i = LIST.foods.findIndex(x => x[0] === nm); if (i < 0) return; const f = ensureListFood(i); f.once = false; delete f.removed; f.group = g; setUsual(f, i, label, gr); n++; });
  const cnt = {}; menuFoods().filter(f => !f.kind).forEach(f => { const g = groupOf(f); cnt[g] = (cnt[g] || 0) + 1; }); const big = Object.keys(cnt).sort((x, y) => cnt[y] - cnt[x])[0];
  S.starterDone = true; S.openGroups = big ? [big] : []; save(); closeSheet(); render(); toast(first ? `${n} everyday foods are on your menu to start. Tap one to add it to today, or tap Edit to take any off.` : `${n} everyday foods are on your menu.`);
}

// more ideas for Browse: everyday meals, snacks and toppings. Plain arrays are USDA list foods.
// {u, name} = a USDA food under a plainer name (so the same food can sit in two places, like Greek yogurt as a topping).
// {name, cal, pro, est} = an estimate built from USDA parts, labelled as an estimate on screen.
const B85 = 'Beef, ground, 85% lean meat / 15% fat, crumbles, cooked, pan-browned';
// A's own list, 2026-12-09: their usual foods, each with an amount you can picture. Plain USDA numbers unless marked estimate.
const A_LIST = [
  { u: 'Croissants, butter', name: 'Mini croissant', g: 'Breads and baking', label: '1 mini croissant', gr: 28 },
  { name: 'Mango fruit cup', g: 'Fruit and vegetables', label: '1 cup (113 g)', cal: 80, pro: 0.5, fat: 0, sod: 10, est: true, tags: 'mango cup fruit snack', source: 'Estimate from typical mango fruit cups in juice or light syrup (about 70 to 90 cal a 113 g cup, almost no protein). Check your cup.' },
  { u: 'Egg, whole, cooked, scrambled', name: 'Scrambled eggs', g: 'Protein', label: '2 eggs, scrambled', gr: 122, tags: 'egg breakfast' },
  { u: 'Egg, whole, cooked, fried', name: 'Fried egg', g: 'Protein', label: '1 large egg', gr: 46, tags: 'egg breakfast' },
  { u: 'Cheese, colby', name: 'Marble cheese', g: 'Cheese and dairy', label: '1 thumb-size piece (28 g)', gr: 28.4, est: true, tags: 'cheddar colby', source: 'USDA colby cheese, the closest match to marble (a mix of colby and cheddar)' },
  { u: 'Cheese product, pasteurized process, American, vitamin D fortified', name: 'Cheese slice', g: 'Cheese and dairy', label: '1 slice (like Kraft Singles)', gr: 21, tags: 'singles processed' },
  { u: 'Salami, dry or hard, pork, beef', name: 'Salami', g: 'Protein', label: '3 thin slices', gr: 29.4, tags: 'deli' },
  { u: 'Kielbasa, fully cooked, grilled', name: 'Kielbasa', g: 'Protein', label: '1 palm-size piece (85 g)', gr: 85, tags: 'sausage polish' },
  { u: 'Pepperoni, beef and pork, sliced', name: 'Pepperoni slices', g: 'Protein', label: '10 slices (like on a pizza)', gr: 20, tags: 'deli' },
  { name: 'Pepperellos', g: 'Snacks', label: '1 stick (25 g)', cal: 70, pro: 5, fat: 6, sod: 260, est: true, tags: 'pepperoni stick president\'s choice pepperettes', source: 'President\'s Choice Pepperellos Original, label values as listed on MyFoodDiary: 70 cal and 5 g protein per 25 g stick. Check your package.' },
  { u: 'Turkey breast, sliced, prepackaged', name: 'Deli turkey', g: 'Protein', label: '3 slices', gr: 45, tags: 'sliced turkey breast sandwich' },
  { u: 'Pork, cured, bacon, pre-sliced, cooked, pan-fried', name: 'Bacon', g: 'Protein', label: '2 slices, cooked', gr: 23, tags: 'breakfast' },
  { u: 'Turkey, all classes, light meat, cooked, roasted', name: 'Turkey, roasted (white meat)', g: 'Protein', label: '1 palm-size piece (85 g)', gr: 85 },
  { u: 'Pork, fresh, ground, cooked', name: 'Ground pork, cooked', g: 'Protein', label: 'a palm-size amount (85 g)', gr: 85 },
  { u: 'Beef, top sirloin, steak, separable lean and fat, trimmed to 1/8" fat, all grades, cooked, broiled', name: 'Steak (sirloin), cooked', g: 'Protein', label: '1 palm-size piece (85 g)', gr: 85, tags: 'beef' },
  { u: 'Pork, fresh, loin, center loin (chops), bone-in, separable lean and fat, cooked, broiled', name: 'Pork chop, cooked', g: 'Protein', label: '1 chop', gr: 157 },
  { u: 'Tomatoes, red, ripe, raw, year round average', name: 'Tomatoes', g: 'Fruit and vegetables', label: '½ cup cherry tomatoes (about 5)', gr: 75, tags: 'tomato' },
  { u: 'Cucumber, with peel, raw', name: 'Cucumber', g: 'Fruit and vegetables', label: '½ cup slices (peel it if skins bother you)', gr: 52, tags: 'cucumbers' },
  { u: 'Carrots, raw', name: 'Carrots, raw', g: 'Fruit and vegetables', label: '½ cup sticks', gr: 64, tags: 'carrot' },
  { u: 'Avocados, raw, all commercial varieties', name: 'Avocado', g: 'Fruit and vegetables', label: '¼ avocado', gr: 50 },
  { u: 'Sweet potato, cooked, baked in skin, flesh, without salt', name: 'Sweet potato, baked', g: 'Sides and staples', label: '1 medium (flesh only)', gr: 114, tags: 'sweet potatoes yam' },
  { u: 'Potatoes, baked, flesh and skin, without salt', name: 'Baked potato', g: 'Sides and staples', label: '1 medium (about the size of a computer mouse)', gr: 173, tags: 'potatoes' },
  { u: 'Broccoli, cooked, boiled, drained, without salt', name: 'Broccoli, cooked', g: 'Fruit and vegetables', label: '½ cup, cooked', gr: 78 },
  { u: 'Cauliflower, cooked, boiled, drained, without salt', name: 'Cauliflower, cooked', g: 'Fruit and vegetables', label: '½ cup, cooked', gr: 62 },
  { u: 'Peas, green, frozen, cooked, boiled, drained, without salt', name: 'Peas, cooked', g: 'Fruit and vegetables', label: '½ cup, cooked', gr: 80 },
  { u: 'Spinach, cooked, boiled, drained, without salt', name: 'Spinach, cooked', g: 'Fruit and vegetables', label: '½ cup, cooked', gr: 90 },
  { u: 'Mushrooms, white, cooked, boiled, drained, without salt', name: 'Mushrooms, cooked', g: 'Fruit and vegetables', label: '½ cup, cooked', gr: 78, tags: 'mushroom' },
  { u: 'Cabbage, kimchi', name: 'Kimchi', g: 'Add-ons', label: '¼ cup', gr: 38 },
  { u: 'Salad dressing, caesar dressing, regular', name: 'Caesar dressing', g: 'Add-ons', label: '1 tbsp', gr: 14.7, tags: 'ceasar salad' },
  { name: 'Renée\'s cucumber and dill dressing', g: 'Add-ons', label: '2 tbsp', cal: 160, pro: 0.4, fat: 18, sod: 160, est: true, tags: 'renee renees dip dressing cucumber dill', source: 'Renée\'s Gourmet Cucumber & Dill, label values as listed on MyFoodDiary: 80 cal, 9 g fat and 80 mg sodium per 1 tbsp. Check your bottle.' },
  { u: 'Soup, ramen noodle, any flavor, dry', name: 'Ramen (instant noodles)', g: 'Meals', label: '1 package, made with water', gr: 87, est: true, tags: 'noodles mr noodles', source: 'USDA dry ramen noodles with the flavour packet (81 g block plus 6 g packet)' },
  { u: 'Macaroni and cheese, dry mix, prepared with 2% milk and 80% stick margarine from dry mix', name: 'Kraft Dinner', g: 'Meals', label: '1 cup, made as the box says', gr: 198, est: true, tags: 'kd mac macaroni cheese', source: 'USDA boxed macaroni and cheese made with 2% milk and margarine. Kraft Canada\'s own page lists 310 cal and 11 g protein per ¾ cup of dry mix (85 g) before milk and butter.' },
  { u: 'Rice, white, long-grain, regular, enriched, cooked', name: 'Basmati rice, cooked', g: 'Sides and staples', label: '1 cup (a baseball)', gr: 158, est: true, tags: 'rice', source: 'USDA cooked long-grain white rice, the closest match to basmati' },
  { u: 'Quinoa, cooked', name: 'Quinoa, cooked', g: 'Sides and staples', label: '½ cup (half a fist)', gr: 92.5 }];
// search words for list foods whose USDA names don't use everyday words
const XTAGS = { 'Candies, marshmallows': 'marshmallow guimauve thicken', 'Tortillas, ready-to-bake or -fry, flour, refrigerated': 'wrap wraps', 'Bread, white, commercially prepared, toasted': 'toast', 'Bread, whole-wheat, commercially prepared, toasted': 'toast brown', 'Egg, whole, cooked, hard-boiled': 'boiled egg eggs', 'Fish, tuna, light, canned in water, drained solids': 'canned tuna', 'Mangos, raw': 'mango', 'Melons, cantaloupe, raw': 'melon', 'Ground turkey, cooked': 'turkey' };
const STARTER_MORE = [
  { name: 'Shepherd\'s pie', g: 'Meals', label: '1 serving (about 1 cup)', cal: 313, pro: 20.1, fat: 14, sod: 561, pot: 703, est: true, source: 'Estimate built from USDA parts: 57 g cooked lean ground beef, ½ cup mashed potato, ¼ cup mixed vegetables. Homemade versions vary.' },
  { name: 'Spaghetti and meatballs', g: 'Meals', label: '1 bowl (1 cup pasta, 4 meatballs, sauce)', cal: 475, pro: 19.8, fat: 20, sod: 1239, pot: 699, est: true, source: 'Estimate built from USDA parts: 1 cup cooked pasta, 4 frozen Italian meatballs, ½ cup marinara sauce.' },
  { name: 'Ground beef and pasta', g: 'Meals', label: '1 bowl (1 cup pasta, 85 g beef, sauce)', cal: 445, pro: 31.7, fat: 15, sod: 527, pot: 612, est: true, source: 'Estimate built from USDA parts: 1 cup cooked pasta, 85 g cooked lean ground beef, ¼ cup marinara sauce.' },
  { name: 'Ground beef and rice', g: 'Meals', label: '1 bowl (1 cup rice, 85 g beef)', cal: 423, pro: 27.8, fat: 13, sod: 679, pot: 401, est: true, source: 'Estimate built from USDA parts: 1 cup cooked white rice, 85 g cooked lean ground beef.' },
  ['Fast Food, Pizza Chain, 14" pizza, cheese topping, regular crust', 'Meals', '1 slice', 107], ['Fast Food, Pizza Chain, 14" pizza, pepperoni topping, regular crust', 'Meals', '1 slice', 111],
  ['Lasagna with meat sauce, frozen, prepared', 'Meals', '1 piece', 123], ['Macaroni and cheese, dry mix, prepared with 2% milk and 80% stick margarine from dry mix', 'Meals', '1 cup', 198],
  ['Chili con carne with beans, canned entree', 'Meals', '1 cup', 242], ['Fast foods, burrito, with beans and beef', 'Meals', '1 burrito', 241], ['Fast foods, quesadilla, with chicken', 'Meals', '1 quesadilla', 180],
  ['Fish, tuna salad', 'Meals', '½ cup', 103], ['Beef stew, canned entree', 'Meals', '1 cup', 196], ['Restaurant, Chinese, fried rice, without meat', 'Meals', '1 cup', 137], ['Soup, chicken noodle, canned, prepared with equal volume water', 'Meals', '1 cup', 248],
  ['Pasta, cooked, enriched, with added salt', 'Sides and staples', '1 cup', 124], ['Potatoes, mashed, home-prepared, whole milk and margarine added', 'Sides and staples', '½ cup', 105], ['Potato salad, home-prepared', 'Sides and staples', '½ cup', 125],
  [B85, 'Protein', 'a palm-size amount (85 g)', 85], ['Ground turkey, cooked', 'Protein', 'a palm-size amount (85 g)', 85], ['Meatballs, frozen, Italian style', 'Protein', '3 meatballs', 56], ['Chicken, broilers or fryers, thigh, meat only, cooked, roasted', 'Protein', '1 thigh', 116],
  { name: 'Farm Girl cereal', g: 'Breads and baking', label: '1 bowl (28 g, about ⅔ cup)', cal: 118, pro: 9, fat: 2, sod: 105, est: true, tags: 'cereal breakfast', source: 'Farm Girl Rainbow Hoops label as listed on Eat This Much: 118 cal and 9 g protein in 28 g. Flavours differ (Costco Canada lists 12 to 13 g protein a serving for some), so check your box and tap Change for my brand.' },
  ['Bagels, plain, enriched, with calcium propionate (includes onion, poppy, sesame)', 'Breads and baking', '1 bagel', 99], ['English muffins, plain, enriched, with ca prop (includes sourdough)', 'Breads and baking', '1 muffin', 57], ['Tortillas, ready-to-bake or -fry, flour, refrigerated', 'Breads and baking', '1 tortilla', 48],
  ['Snacks, granola bars, soft, uncoated, plain', 'Snacks', '1 bar', 28], ['Snacks, trail mix, regular', 'Snacks', '¼ cup', 37.5], ['Nuts, mixed nuts, dry roasted, with peanuts, without salt added', 'Snacks', 'a small handful (28 g)', 28.4],
  ['Snacks, popcorn, oil-popped, microwave, regular flavor, no trans fat', 'Snacks', '3 cups popped', 33], ['Crackers, wheat, regular', 'Snacks', '8 crackers', 17], ['Ice creams, vanilla', 'Snacks', '½ cup', 66], ['Puddings, chocolate, ready-to-eat', 'Snacks', '1 snack cup (113 g, about ½ cup)', 108],
  ['Cheese, mozzarella, whole milk', 'Cheese and dairy', '28 g', 28.4],
  { u: 'Yogurt, Greek, plain, whole milk', name: 'Greek yogurt (as a topping)', g: 'Add-ons', label: '2 tbsp (like sour cream)', gr: 28 },
  { u: 'Cheese, cheddar', name: 'Shredded cheese', g: 'Add-ons', label: '¼ cup', gr: 28 },
  ['Sauce, salsa, ready-to-serve', 'Add-ons', '2 tbsp', 36],
  { name: 'Oat milk, unsweetened', g: 'Other', label: '1 cup (250 mL)', cal: 110, pro: 3, fat: 5, sod: 100, pot: 350, est: true, tags: 'oatmilk dairy-free milk', source: 'Estimate from typical unsweetened oat milk labels in Canada (about 90 to 130 cal and 2 to 4 g protein a cup). The USDA list has no oat milk. Check your carton and change the numbers if they differ.' },
{ name: 'Turmeric latte (golden milk)', g: 'Other', label: '1 mug, made with 2% milk and 1 tsp honey', cal: 150, pro: 8, fat: 5, sod: 105, pot: 400, est: true, source: 'Estimate from USDA 2% milk (1 cup), honey (1 tsp) and ground turmeric and spices (about 1 tsp). Made with unsweetened almond milk it is closer to 60 cal and 1 g protein.' },
{ name: 'Guacamole', g: 'Add-ons', label: '2 tbsp', cal: 48, pro: 0.6, fat: 4, sod: 2, pot: 146, est: true, source: 'Estimate from USDA avocado (about 30 g of avocado). Store-bought guacamole often has added salt.' },
  ['Cream, sour, cultured', 'Add-ons', '2 tbsp', 24], ['Cheese, cream', 'Add-ons', '1 tbsp', 14.5], ['Hummus, commercial', 'Add-ons', '2 tbsp', 30], ['Cheese, parmesan, grated', 'Add-ons', '1 tbsp', 5],
  ['Catsup', 'Add-ons', '1 tbsp', 17], ['Salad dressing, mayonnaise, regular', 'Add-ons', '1 tbsp', 13.8],
  {"name": "Premier Protein pancakes", "g": "Breads and baking", "label": "3 pancakes (½ cup of mix)", "cal": 240, "pro": 15, "fat": 2, "sod": 720, "est": true, "source": "Premier Protein's own page for the Original mix: ½ cup of dry mix (65 g) is 240 cal and 15 g protein, made with water. How many pancakes that makes is a guess. Check your box"},
  {"name": "RXBAR", "g": "Protein", "label": "1 bar (52 g)", "cal": 210, "pro": 12, "est": true, "source": "Typical label values, Claude's estimate. Check against your package. Most flavours are within 10 cal"},
  {"name": "Babybel", "g": "Cheese and dairy", "label": "1 cheese", "cal": 70, "pro": 5, "est": true, "source": "Typical label values, Claude's estimate. Check against your package"},
  {"name": "Laughing Cow", "g": "Cheese and dairy", "label": "1 wedge", "cal": 45, "pro": 2, "est": true, "source": "Typical label values, Claude's estimate. Check against your package"},
  {"name": "Deli ham", "g": "Protein", "label": "3 slices (55 g)", "cal": 60, "pro": 9, "est": true, "source": "Typical label values, Claude's estimate. Check against your package"},
  {"name": "Smoked salmon", "g": "Protein", "label": "55 g", "cal": 65, "pro": 10, "est": true, "source": "Typical label values, Claude's estimate. Check against your package"},
  {"name": "Annie's mac and cheese", "g": "Meals", "label": "1 cup, made as the box says", "cal": 330, "pro": 11, "est": true, "source": "Typical label values, Claude's estimate. Check against your package"},
  {"name": "Banana oatmeal muffin", "g": "Breads and baking", "label": "1, homemade", "cal": 220, "pro": 5, "est": true, "source": "Typical recipe, Claude's estimate. Send Claude your recipe to make it exact"},
  {"name": "Greek yogurt blueberry muffin", "g": "Breads and baking", "label": "1 small, homemade", "cal": 200, "pro": 6, "est": true, "source": "Typical recipe, Claude's estimate. Send Claude your recipe to make it exact"},
  {"name": "Tea biscuit", "g": "Breads and baking", "label": "1 biscuit", "cal": 210, "pro": 4, "est": true, "source": "Typical recipe, Claude's estimate. Send Claude your recipe to make it exact"},
  {"name": "Soda crackers", "g": "Snacks", "label": "8 crackers", "cal": 120, "pro": 2.5, "est": true, "source": "Typical label values, Claude's estimate. Check against your package"},
  {"name": "Pretzel crackers (Costco)", "g": "Snacks", "label": "about 11 crackers (28 g)", "cal": 110, "pro": 3, "est": true, "source": "Typical label values, Claude's estimate. Check against your package. Assumed a pretzel-cracker crisp; tell Claude the brand"},
  {"name": "Good Protein vanilla", "g": "Protein", "label": "1 scoop (44 g)", "cal": 170, "pro": 21, "est": true, "source": "Good Protein vanilla label (44 g rounded scoop), via Voila and Open Food Facts", "fat": 5, "sod": 290, "pot": 50},
  {"name": "Energy ball", "g": "Snacks", "label": "1 ball", "cal": 110, "pro": 3, "est": true, "source": "Typical recipe, Claude's estimate. Edit it to match your recipe. Assumed oats, peanut butter, honey and chocolate chips"},
  {"name": "Lay's plain chips", "g": "Snacks", "label": "1 handful (about 15 chips, 28 g)", "cal": 160, "pro": 2, "est": true, "source": "Typical label values, Claude's estimate. Check against your package"},
  {"name": "Cedar Valley pita chips", "g": "Snacks", "label": "about 10 chips (28 g)", "cal": 130, "pro": 3, "est": true, "source": "Typical label values, Claude's estimate. Check against your package"},
  ['Mangos, raw', 'Fruit and vegetables', '1 cup frozen mango pieces', 165], ['Strawberries, frozen, unsweetened', 'Fruit and vegetables', '1 cup frozen', 149],
  { name: 'Frozen mixed fruit', g: 'Fruit and vegetables', label: '1 cup frozen', cal: 70, pro: 1, est: true, source: 'Estimate from USDA strawberries, mango and peaches, unsweetened. Check your bag.' },
  ['Melons, cantaloupe, raw', 'Fruit and vegetables', '1 cup cubes', 160],
  ['Cinnamon buns, frosted (includes honey buns)', 'Breads and baking', '1 bun', 65], ['Croissants, butter', 'Breads and baking', '1 medium croissant', 57], ['Bread, white, commercially prepared, toasted', 'Breads and baking', '1 slice', 25],
  ['Snacks, rice cakes, brown rice, plain, unsalted', 'Snacks', '1 rice cake (like Quaker plain)', 9],
  // marshmallows: ostomy diet sheets list them among foods that can thicken output (Alberta Health Services). USDA: 1 regular marshmallow is about 7.2 g
  ['Candies, marshmallows', 'Snacks', '4 large marshmallows', 28.8]];

// takeout and restaurant dishes: plain names, a regular portion, and search words (tags) so close matches are found
const TAKEOUT = [
  {"g": "Takeout", "est": true, "name": "General Tso's chicken", "label": "half an order (about 1½ cups)", "cal": 788, "pro": 34.4, "fat": 44, "sod": 1161, "pot": 537, "tags": "chinese chicken", "source": "USDA food list (\"Restaurant, Chinese, general tso's chicken\"), scaled to this portion. Restaurants vary."},
  {"g": "Takeout", "est": true, "name": "Sweet and sour chicken", "label": "half an order", "cal": 882, "pro": 35.7, "fat": 45, "sod": 868, "pot": 558, "tags": "chinese chicken balls", "source": "USDA food list (\"Restaurant, Chinese, sweet and sour chicken\"), scaled to this portion. Restaurants vary."},
  {"g": "Takeout", "est": true, "name": "Orange chicken", "label": "half an order", "cal": 849, "pro": 46.9, "fat": 41, "sod": 1792, "pot": 677, "tags": "chinese chicken", "source": "USDA food list (\"Restaurant, Chinese, orange chicken\"), scaled to this portion. Restaurants vary."},
  {"g": "Takeout", "est": true, "name": "Sesame chicken", "label": "half an order", "cal": 803, "pro": 39.3, "fat": 39, "sod": 1321, "pot": 559, "tags": "chinese chicken", "source": "USDA food list (\"Restaurant, Chinese, sesame chicken\"), scaled to this portion. Restaurants vary."},
  {"g": "Takeout", "est": true, "name": "Lemon chicken", "label": "half an order", "cal": 786, "pro": 37.0, "fat": 42, "sod": 786, "pot": 502, "tags": "chinese chicken", "source": "USDA food list (\"Restaurant, Chinese, lemon chicken\"), scaled to this portion. Restaurants vary."},
  {"g": "Takeout", "est": true, "name": "Kung pao chicken", "label": "half an order", "cal": 390, "pro": 29.5, "fat": 21, "sod": 1214, "pot": 658, "tags": "chinese chicken peanut", "source": "USDA food list (\"Restaurant, Chinese, kung pao chicken\"), scaled to this portion. Restaurants vary."},
  {"g": "Takeout", "est": true, "name": "Beef and broccoli", "label": "half an order", "cal": 301, "pro": 20.3, "fat": 15, "sod": 1174, "pot": 585, "tags": "chinese beef vegetables", "source": "USDA food list (\"Restaurant, Chinese, beef and vegetables\"), scaled to this portion. Restaurants vary."},
  {"g": "Takeout", "est": true, "name": "Chicken chow mein", "label": "half an order", "cal": 257, "pro": 20.4, "fat": 8, "sod": 939, "pot": 374, "tags": "chinese noodles noodle", "source": "USDA food list (\"Restaurant, Chinese, chicken chow mein\"), scaled to this portion. Restaurants vary."},
  {"g": "Takeout", "est": true, "name": "Vegetable lo mein", "label": "2 cups", "cal": 329, "pro": 13.0, "fat": 6, "sod": 1170, "pot": 286, "tags": "chinese noodles noodle", "source": "USDA food list (\"Restaurant, Chinese, vegetable lo mein, without meat\"), scaled to this portion. Restaurants vary."},
  {"g": "Takeout", "est": true, "name": "Egg roll", "label": "1 roll", "cal": 222, "pro": 7.4, "fat": 11, "sod": 417, "pot": 147, "tags": "chinese spring roll", "source": "USDA food list (\"Restaurant, Chinese, egg rolls, assorted\"), scaled to this portion. Restaurants vary."},
  {"g": "Takeout", "est": true, "name": "Chicken fried rice", "label": "2 cups", "cal": 571, "pro": 28.8, "fat": 10, "sod": 1102, "pot": 354, "tags": "chinese rice", "source": "Estimate built from USDA parts: 2 cups restaurant fried rice plus 57 g chicken. Restaurants vary."},
  {"g": "Takeout", "est": true, "name": "Chicken balls with sweet and sour sauce", "label": "6 balls with sauce", "cal": 520, "pro": 18, "tags": "chinese chicken sweet sour", "source": "Claude's estimate for a typical takeout portion, from usual recipes (no single source). Restaurants vary a lot."},
  {"g": "Takeout", "est": true, "name": "Honey garlic spare ribs", "label": "1 order (about 8 small ribs)", "cal": 700, "pro": 35, "tags": "chinese pork ribs", "source": "Claude's estimate for a typical takeout portion, from usual recipes (no single source). Restaurants vary a lot."},
  {"g": "Takeout", "est": true, "name": "Wonton soup", "label": "1 large bowl", "cal": 300, "pro": 18, "tags": "chinese soup dumpling", "source": "Claude's estimate for a typical takeout portion, from usual recipes (no single source). Restaurants vary a lot."},
  {"g": "Takeout", "est": true, "name": "Pad thai with chicken", "label": "1 takeout container (about 2½ cups)", "cal": 900, "pro": 40, "tags": "thai noodles noodle rice", "source": "Claude's estimate for a typical takeout portion, from usual recipes (no single source). Restaurants vary a lot."},
  {"g": "Takeout", "est": true, "name": "Pad thai with beef", "label": "1 takeout container (about 2½ cups)", "cal": 950, "pro": 42, "tags": "thai noodles noodle rice", "source": "Claude's estimate for a typical takeout portion, from usual recipes (no single source). Restaurants vary a lot."},
  {"g": "Takeout", "est": true, "name": "Pad thai with shrimp", "label": "1 takeout container (about 2½ cups)", "cal": 850, "pro": 35, "tags": "thai noodles noodle rice", "source": "Claude's estimate for a typical takeout portion, from usual recipes (no single source). Restaurants vary a lot."},
  {"g": "Takeout", "est": true, "name": "Pad thai with tofu", "label": "1 takeout container (about 2½ cups)", "cal": 850, "pro": 28, "tags": "thai noodles noodle rice vegetarian", "source": "Claude's estimate for a typical takeout portion, from usual recipes (no single source). Restaurants vary a lot."},
  {"g": "Takeout", "est": true, "name": "Drunken noodles with beef", "label": "1 takeout container", "cal": 900, "pro": 40, "tags": "thai noodles noodle pad kee mao", "source": "Claude's estimate for a typical takeout portion, from usual recipes (no single source). Restaurants vary a lot."},
  {"g": "Takeout", "est": true, "name": "Thai curry with chicken and rice", "label": "1 container curry and 1 cup rice", "cal": 850, "pro": 36, "tags": "thai red green curry", "source": "Claude's estimate for a typical takeout portion, from usual recipes (no single source). Restaurants vary a lot."},
  {"g": "Takeout", "est": true, "name": "Thai basil chicken with rice", "label": "1 plate", "cal": 700, "pro": 38, "tags": "thai", "source": "Claude's estimate for a typical takeout portion, from usual recipes (no single source). Restaurants vary a lot."},
  {"g": "Takeout", "est": true, "name": "Pho with beef", "label": "1 large bowl", "cal": 550, "pro": 35, "tags": "vietnamese noodle noodles soup", "source": "Claude's estimate for a typical takeout portion, from usual recipes (no single source). Restaurants vary a lot."},
  {"g": "Takeout", "est": true, "name": "Ramen with pork", "label": "1 restaurant bowl", "cal": 900, "pro": 35, "tags": "japanese noodle noodles soup", "source": "Claude's estimate for a typical takeout portion, from usual recipes (no single source). Restaurants vary a lot."},
  {"g": "Takeout", "est": true, "name": "Teriyaki chicken with rice", "label": "1 plate", "cal": 750, "pro": 42, "tags": "japanese rice bowl", "source": "Claude's estimate for a typical takeout portion, from usual recipes (no single source). Restaurants vary a lot."},
  {"g": "Takeout", "est": true, "name": "Bibimbap", "label": "1 bowl", "cal": 700, "pro": 30, "tags": "korean rice bowl beef egg", "source": "Claude's estimate for a typical takeout portion, from usual recipes (no single source). Restaurants vary a lot."},
  {"g": "Takeout", "est": true, "name": "Sushi, California roll", "label": "8 pieces", "cal": 290, "pro": 9, "tags": "japanese crab", "source": "Claude's estimate for a typical takeout portion, from usual recipes (no single source). Restaurants vary a lot."},
  {"g": "Takeout", "est": true, "name": "Sushi, spicy salmon roll", "label": "8 pieces", "cal": 380, "pro": 18, "tags": "japanese fish", "source": "Claude's estimate for a typical takeout portion, from usual recipes (no single source). Restaurants vary a lot."},
  {"g": "Takeout", "est": true, "name": "Sushi, shrimp tempura roll", "label": "8 pieces", "cal": 500, "pro": 14, "tags": "japanese", "source": "Claude's estimate for a typical takeout portion, from usual recipes (no single source). Restaurants vary a lot."},
  {"g": "Takeout", "est": true, "name": "Butter chicken with rice", "label": "1 container and 1 cup rice", "cal": 800, "pro": 36, "tags": "indian curry", "source": "Claude's estimate for a typical takeout portion, from usual recipes (no single source). Restaurants vary a lot."},
  {"g": "Takeout", "est": true, "name": "Chicken tikka masala with rice", "label": "1 container and 1 cup rice", "cal": 820, "pro": 40, "tags": "indian curry", "source": "Claude's estimate for a typical takeout portion, from usual recipes (no single source). Restaurants vary a lot."},
  {"g": "Takeout", "est": true, "name": "Chana masala with rice", "label": "1 container and 1 cup rice", "cal": 600, "pro": 18, "tags": "indian curry chickpea vegetarian", "source": "Claude's estimate for a typical takeout portion, from usual recipes (no single source). Restaurants vary a lot."},
  {"g": "Takeout", "est": true, "name": "Naan", "label": "1 piece", "cal": 260, "pro": 9, "tags": "indian bread", "source": "Claude's estimate for a typical takeout portion, from usual recipes (no single source). Restaurants vary a lot."},
  {"g": "Takeout", "est": true, "name": "Samosa", "label": "1 samosa", "cal": 250, "pro": 5, "tags": "indian", "source": "Claude's estimate for a typical takeout portion, from usual recipes (no single source). Restaurants vary a lot."},
  {"g": "Takeout", "est": true, "name": "Chicken shawarma wrap", "label": "1 wrap", "cal": 650, "pro": 38, "tags": "middle eastern pita garlic", "source": "Claude's estimate for a typical takeout portion, from usual recipes (no single source). Restaurants vary a lot."},
  {"g": "Takeout", "est": true, "name": "Chicken shawarma plate", "label": "1 plate (rice, salad, garlic sauce)", "cal": 900, "pro": 52, "tags": "middle eastern", "source": "Claude's estimate for a typical takeout portion, from usual recipes (no single source). Restaurants vary a lot."},
  {"g": "Takeout", "est": true, "name": "Falafel wrap", "label": "1 wrap", "cal": 600, "pro": 18, "tags": "middle eastern vegetarian pita", "source": "Claude's estimate for a typical takeout portion, from usual recipes (no single source). Restaurants vary a lot."},
  {"g": "Takeout", "est": true, "name": "Chicken souvlaki plate", "label": "1 plate (rice, potatoes, salad)", "cal": 950, "pro": 55, "tags": "greek", "source": "Claude's estimate for a typical takeout portion, from usual recipes (no single source). Restaurants vary a lot."},
  {"g": "Takeout", "est": true, "name": "Greek salad", "label": "1 side salad", "cal": 300, "pro": 7, "tags": "greek feta", "source": "Claude's estimate for a typical takeout portion, from usual recipes (no single source). Restaurants vary a lot."},
  {"g": "Takeout", "est": true, "name": "Donair (Halifax style)", "label": "1 medium donair", "cal": 750, "pro": 36, "tags": "nova scotia doner kebab gyro beef", "source": "Claude's estimate for a typical takeout portion, from usual recipes (no single source). Restaurants vary a lot."},
  {"g": "Takeout", "est": true, "name": "Donair sauce", "label": "2 tbsp", "cal": 110, "pro": 2, "tags": "nova scotia sweet garlic", "source": "Claude's estimate for a typical takeout portion, from usual recipes (no single source). Restaurants vary a lot."},
  {"g": "Takeout", "est": true, "name": "Garlic fingers", "label": "half of a 12-inch order", "cal": 650, "pro": 25, "tags": "nova scotia garlic bread cheesy pizza", "source": "Claude's estimate for a typical takeout portion, from usual recipes (no single source). Restaurants vary a lot."},
  {"g": "Takeout", "est": true, "name": "Pizza, donair", "label": "1 large slice", "cal": 330, "pro": 15, "tags": "nova scotia", "source": "Claude's estimate for a typical takeout portion, from usual recipes (no single source). Restaurants vary a lot."},
  {"g": "Takeout", "est": true, "name": "Poutine", "label": "1 regular", "cal": 740, "pro": 22, "tags": "fries gravy cheese curds canadian", "source": "Claude's estimate for a typical takeout portion, from usual recipes (no single source). Restaurants vary a lot."},
  {"g": "Takeout", "est": true, "name": "Fish and chips", "label": "1 piece of fish and fries", "cal": 986, "pro": 36.4, "fat": 48, "sod": 1875, "pot": 1493, "tags": "fish haddock fries", "source": "Estimate built from USDA parts: 1 battered fish fillet and a regular order of fries. Restaurants vary."},
  {"g": "Takeout", "est": true, "name": "Seafood chowder", "label": "1 bowl", "cal": 420, "pro": 22, "tags": "soup fish nova scotia", "source": "Claude's estimate for a typical takeout portion, from usual recipes (no single source). Restaurants vary a lot."},
  {"g": "Takeout", "est": true, "name": "Lobster roll", "label": "1 roll", "cal": 450, "pro": 26, "tags": "nova scotia seafood sandwich", "source": "Claude's estimate for a typical takeout portion, from usual recipes (no single source). Restaurants vary a lot."},
  {"g": "Takeout", "est": true, "name": "Chicken fingers and fries", "label": "3 fingers and fries", "cal": 899, "pro": 31.4, "fat": 46, "sod": 1687, "pot": 1363, "tags": "chicken tenders strips", "source": "Estimate built from USDA parts: 3 restaurant chicken tenders and a regular order of fries. Restaurants vary."},
  {"g": "Takeout", "est": true, "name": "French fries", "label": "1 regular order", "cal": 491, "pro": 5.9, "fat": 24, "sod": 607, "pot": 926, "tags": "chips fries", "source": "USDA food list (\"Restaurant, family style, french fries\"), scaled to this portion. Restaurants vary."},
  {"g": "Takeout", "est": true, "name": "Cheeseburger", "label": "1 single burger", "cal": 343, "pro": 17.1, "fat": 16, "sod": 798, "pot": 234, "tags": "burger hamburger", "source": "USDA food list (\"Fast foods, cheeseburger; single, regular patty, with condiments\"), scaled to this portion. Restaurants vary."},
  {"g": "Takeout", "est": true, "name": "Crispy chicken burger", "label": "1 burger", "cal": 550, "pro": 25, "tags": "chicken sandwich", "source": "Claude's estimate for a typical takeout portion, from usual recipes (no single source). Restaurants vary a lot."},
  {"g": "Takeout", "est": true, "name": "Chicken wings", "label": "10 wings with sauce", "cal": 950, "pro": 80, "tags": "wings pub", "source": "Claude's estimate for a typical takeout portion, from usual recipes (no single source). Restaurants vary a lot."},
  {"g": "Takeout", "est": true, "name": "Mozzarella sticks", "label": "4 sticks", "cal": 403, "pro": 18.3, "fat": 23, "sod": 1068, "pot": 134, "tags": "cheese pub", "source": "USDA food list (\"Restaurant, family style, fried mozzarella sticks\"), scaled to this portion. Restaurants vary."},
  {"g": "Takeout", "est": true, "name": "Breakfast sandwich", "label": "1 (egg, cheese and sausage)", "cal": 470, "pro": 21, "tags": "egg muffin breakfast", "source": "Claude's estimate for a typical takeout portion, from usual recipes (no single source). Restaurants vary a lot."},
  {"g": "Takeout", "est": true, "name": "Bagel with cream cheese", "label": "1 bagel", "cal": 390, "pro": 12, "tags": "breakfast", "source": "Claude's estimate for a typical takeout portion, from usual recipes (no single source). Restaurants vary a lot."},
  {"g": "Takeout", "est": true, "name": "Chicken caesar wrap", "label": "1 wrap", "cal": 600, "pro": 33, "tags": "chicken caesar salad", "source": "Claude's estimate for a typical takeout portion, from usual recipes (no single source). Restaurants vary a lot."},
  {"g": "Takeout", "est": true, "name": "Chicken caesar salad", "label": "1 meal-size salad", "cal": 500, "pro": 35, "tags": "salad", "source": "Claude's estimate for a typical takeout portion, from usual recipes (no single source). Restaurants vary a lot."},
  {"g": "Takeout", "est": true, "name": "Burrito bowl with chicken", "label": "1 bowl", "cal": 700, "pro": 45, "tags": "mexican rice beans", "source": "Claude's estimate for a typical takeout portion, from usual recipes (no single source). Restaurants vary a lot."},
  {"g": "Takeout", "est": true, "name": "Sub, turkey (6 inch)", "label": "6-inch sub", "cal": 270, "pro": 16.8, "fat": 4, "sod": 583, "pot": 466, "tags": "sandwich", "source": "USDA food list (\"Fast foods, submarine sandwich, turkey breast on white bread with lettuce and tomato\"), scaled to this portion. Restaurants vary."},
  {"g": "Takeout", "est": true, "name": "Sub, meatball (6 inch)", "label": "6-inch sub", "cal": 458, "pro": 20.4, "fat": 18, "sod": 913, "pot": 575, "tags": "sandwich", "source": "USDA food list (\"Fast foods, submarine sandwich, meatball marinara on white bread\"), scaled to this portion. Restaurants vary."},
  {"g": "Takeout", "est": true, "name": "Sub, steak and cheese (6 inch)", "label": "6-inch sub", "cal": 368, "pro": 24.7, "fat": 11, "sod": 892, "pot": 368, "tags": "sandwich philly", "source": "USDA food list (\"Fast foods, submarine sandwich, steak and cheese on white bread with cheese, lettuce and tomato\"), scaled to this portion. Restaurants vary."},
  {"g": "Takeout", "est": true, "name": "Spaghetti with meat sauce (restaurant)", "label": "1 restaurant plate", "cal": 670, "pro": 32.1, "fat": 20, "sod": 1274, "pot": 953, "tags": "pasta italian bolognese", "source": "USDA food list (\"Restaurant, Italian, spaghetti with meat sauce\"), scaled to this portion. Restaurants vary."},
  {"g": "Takeout", "est": true, "name": "Lasagna (restaurant)", "label": "1 restaurant piece", "cal": 845, "pro": 49.5, "fat": 49, "sod": 2130, "pot": 1165, "tags": "pasta italian", "source": "USDA food list (\"Restaurant, Italian, lasagna with meat\"), scaled to this portion. Restaurants vary."},
  {"g": "Takeout", "est": true, "name": "Chicken parmesan (no pasta)", "label": "1 piece", "cal": 614, "pro": 48.7, "fat": 32, "sod": 1613, "pot": 882, "tags": "italian chicken parm", "source": "USDA food list (\"Restaurant, Italian, chicken parmesan without pasta\"), scaled to this portion. Restaurants vary."},
  {"g": "Takeout", "est": true, "name": "Fettuccine alfredo (restaurant)", "label": "1 restaurant plate", "cal": 1200, "pro": 30, "tags": "pasta italian cream", "source": "Claude's estimate for a typical takeout portion, from usual recipes (no single source). Restaurants vary a lot."}];
// A1: the built-in lists use today's sections (Protein split in two, Other sorted, protein pancakes to Quick protein)
const sectLit = (g, name) => g === 'Breads and baking' && /protein/i.test(name) ? 'Quick protein' : sect(g, name);
[STARTER, STARTER_MORE, A_LIST, TAKEOUT].forEach(L => L.forEach(e => { if (Array.isArray(e)) e[1] = sectLit(e[1], e[0]); else e.g = sectLit(e.g, e.name || e.u); }));
Object.keys(GUESS).forEach(k => { GUESS[k] = sectLit(GUESS[k], k); });
const TAKE_SIZES = [{ name: 'a smaller portion (about ⅔)', mult: 0.67 }, { name: 'a bigger portion (about 1½×)', mult: 1.5 }];

// one tidy shape for every idea, whatever kind it is
function ideaItems() {
  return STARTER.concat(STARTER_MORE, A_LIST, TAKEOUT).map((e, k) => {
    if (Array.isArray(e)) { const [nm, g, label, gr] = e, i = LIST.foods.findIndex(x => x[0] === nm); if (i < 0) return null; const x = LIST.foods[i];
      return { k, kind: 'list', i, g, label, gr, name: LISTP[i], tags: XTAGS[nm] || '', cal: x[1] * gr / 100, pro: x[2] * gr / 100, own: S.foods.find(f => f.src === 'usda' && f.srcName === nm && !f.once && !f.removed) }; }
    let o = { k, kind: 'own', g: e.g, label: e.label, name: e.name, est: !!e.est, tags: e.tags || '', portions: e.g === 'Takeout' ? TAKE_SIZES : [] };
    if (e.u) { const i = LIST.foods.findIndex(x => x[0] === e.u); if (i < 0) return null; const x = LIST.foods[i];
      Object.assign(o, { cal: x[1] * e.gr / 100, pro: x[2] * e.gr / 100, source: e.source ? `${e.source}, listed there as "${e.u}"` : `USDA food list, listed there as "${e.u}"` });
      ['fat', 'sod', 'pot', 'mg'].forEach((n, j) => { if (x[3 + j] != null) o[n] = x[3 + j] * e.gr / 100; }); }
    else Object.assign(o, { cal: e.cal, pro: e.pro, fat: e.fat, sod: e.sod, pot: e.pot, source: e.source });
    o.own = S.foods.find(f => !f.sample && f.name.toLowerCase() === o.name.toLowerCase() && !f.once && !f.removed);
    return o; }).filter(Boolean).map(x => Object.assign(x, { bang: x.pro >= 12 || x.cal >= 150 }));
}
function addIdea(x) {
  if (x.kind === 'list') { const f = ensureListFood(x.i); f.once = false; f.removed = false; f.group = x.g; setUsual(f, x.i, x.label, x.gr); return f; }
  const clean = { group: x.g, name: x.name, usual: x.label, cal: x.cal, pro: x.pro, est: x.est, source: x.source || '', portions: (x.portions || []).map(p => ({ ...p })) };
  ['fat', 'sod', 'pot', 'mg'].forEach(n => { if (x[n] != null) clean[n] = x[n]; });
  const same = S.foods.find(f => !f.sample && f.name.toLowerCase() === x.name.toLowerCase());
  if (same) { Object.assign(same, clean); delete same.removed; delete same.once; return same; } const nf = { id: uid(), ...clean }; S.foods.push(nf); return nf;
}

// browse the food ideas any time, tick the ones you want, add them to the menu
async function browseSheet() {
  if (!LIST) { openSheet('<h2>Food ideas</h2><p class="sub">Getting the list ready...</p>'); await loadList(); if (!LIST) { openSheet('<h2>Food ideas</h2><p class="sub">The food list could not load. Try again later.</p>'); return; } }
  const items = ideaItems();
  const pick = new Set();
  let showTake = false;
  const BORDER = GROUPS.filter(g => g !== 'Takeout').concat('Takeout'), gName = g => g === 'Add-ons' ? 'Add-ons and toppings' : g;
  const jump = () => `<div class="chips bzj">${BORDER.filter(g => items.some(x => x.g === g)).map(g => `<button class="chip" data-jump="${esc(g)}">${esc(gName(g))}</button>`).join('')}</div>`;
  let bq = '';
  const qw = () => bq.toLowerCase().split(/[\s,]+/).filter(x => x && !STOP.has(x)).map(stem).filter(Boolean);
  const hits = x => { const w = qw(); if (!w.length) return true; const hay = (x.name + ' ' + (x.tags || '') + ' ' + x.g).toLowerCase().split(/[^a-z']+/).map(stem); return w.every(t => hay.some(h => h === t || (t.length > 2 && h.startsWith(t)))); };
  const bzRow = x => `<button class="row bz" data-bi="${x.k}" ${x.own ? 'disabled' : ''} aria-pressed="${!!x.own || pick.has(x.k)}"><span>${x.bang ? '<span class="bolt" title="Big boost for calories or protein">⚡</span> ' : ''}${esc(x.name)}<small>${esc(x.label)}${x.est ? ' · estimate' : ''}${x.own ? ' · on your menu' : ''}</small></span><span class="n">${x.est ? '~' : ''}${fmt(x.cal)} cal<br>${fmt1(x.pro)} g</span></button>`;
  // G1 (A, 2026-12-11): this box searches everything too, with a heading over each group
  const drawQ = () => { const L = items.filter(hits), own = searchOwn(bq.trim().toLowerCase()).filter(f => !f.kind).slice(0, 6);
    return (own.length ? srcHead('Your foods', 'tap one to add it') + own.map(f => `<button class="row" data-bo="${f.id}"><span>${esc(f.name)}<small>${f.once || f.removed ? 'Had before' : 'On my menu'} · ${esc(f.usual || '')}</small></span><span class="n">${tileNums(f)}</span></button>`).join('') : '')
      + srcHead('Everyday foods', L.length ? `${L.length} ${L.length === 1 ? 'match' : 'matches'} · tick to add` : `none for "${esc(bq.trim())}"`) + L.map(bzRow).join('')
      + listSection(bq.trim(), i => `<button class="row" data-bl="${i}"><span>${esc(LISTP[i])}<small>${esc(listUsual(i))}</small></span><span class="n">${listNums(i)}</span></button>`, 8)
      + cantFind(bq); };
  const draw = () => bq.trim() ? drawQ() : BORDER.filter(g => items.some(x => x.g === g)).map(g => (g === 'Takeout' && !showTake)
    ? `<div class="mh" role="heading" aria-level="2" id="bz-${g.replace(/\W/g, '')}" style="margin:16px 2px 4px">Takeout<small>for when you order in</small></div><button class="go alt" data-showtake="1">Show ${items.filter(x => x.g === g).length} takeout dishes</button>`
    : `<div class="mh" role="heading" aria-level="2" id="bz-${g.replace(/\W/g, '')}" style="margin:12px 2px 4px">${esc(gName(g))}</div>` + items.filter(x => x.g === g).map(bzRow).join('')).join('')
    + `<div class="nf"><b>Not in the list?</b><button class="go alt" data-bzall="1">Search the full food list</button><button class="go alt" data-bznew="1">+ Something new</button></div>`;
  openSheet(`<h2>Browse foods</h2><p class="sub">Tick foods, then add them to today and your menu, or just your menu. ⚡ marks the biggest boosts for calories or protein. Ones marked "estimate" are close guesses: tap "+ Another brand" later to match your package.</p>
    <div class="srch">${icon.srch}<input id="bzq" type="search" placeholder="Search all foods, like eggs or McDonald's" autocomplete="off" aria-label="Search your foods, everyday foods and the full food list"></div>
    ${STARTER.some(([nm]) => !menuFoods().some(f => f.srcName === nm)) ? `<button class="go alt" id="bzst" style="margin:0 0 8px">Add the ${STARTER.length} everyday foods</button>` : ''}<div id="bzj">${jump()}</div><div id="bzl">${draw()}</div><div class="stick"><button class="go" id="bzt" disabled>Tick foods to add</button><button class="go alt" id="bzok" hidden style="margin-top:8px">Just keep them on my menu</button></div>`, sh => {
    const bst = $('#bzst', sh); if (bst) bst.onclick = () => addStarter();
    // A, 2026-12-08: adding to the menu from here can add to today at the same time
    const btn = $('#bzok', sh), bt = $('#bzt', sh), dw = day === todayStr() ? 'today' : shortDate(day);
    const upd = () => { bt.disabled = !pick.size; bt.textContent = pick.size ? `Add ${pick.size === 1 ? 'it' : pick.size} and keep on my menu` : 'Tick foods to add'; btn.hidden = !pick.size; btn.textContent = pick.size === 1 ? 'Just keep it on my menu' : `Just keep ${pick.size} on my menu`; };
    sh.querySelectorAll('[data-jump]').forEach(j => j.onclick = () => { if (j.dataset.jump === 'Takeout' && !showTake) { showTake = true; $('#bzl', sh).innerHTML = draw(); } const t = $('#bz-' + j.dataset.jump.replace(/\W/g, ''), sh); if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
    $('#bzq', sh).oninput = ev => { bq = ev.target.value; $('#bzj', sh).hidden = !!bq.trim(); const st0 = $('#bzst', sh); if (st0) st0.hidden = !!bq.trim(); $('#bzl', sh).innerHTML = draw(); };
    $('#bzl', sh).onclick = ev => { if (ev.target.closest('[data-showtake]')) { showTake = true; $('#bzl', sh).innerHTML = draw(); return; }
      if (ev.target.closest('[data-bzall]')) { closeSheet(true); tab = 'today'; query = bq.trim(); render(); const q = $('#q'); if (q) { q.scrollIntoView({ block: 'start' }); q.focus({ preventScroll: true }); } return; }
      if (ev.target.closest('[data-bznew]')) return newChooser(bq.trim());
      const bo = ev.target.closest('[data-bo]'); if (bo) return logSheet(bo.dataset.bo);
      const bl = ev.target.closest('[data-bl]'); if (bl) { const f = ensureListFood(+bl.dataset.bl); return logSheet(f.id); }
      const b = ev.target.closest('[data-bi]'); if (!b || b.disabled) return; const k = +b.dataset.bi; pick.has(k) ? pick.delete(k) : pick.add(k); b.setAttribute('aria-pressed', pick.has(k)); upd(); };
    btn.onclick = () => { items.filter(x => pick.has(x.k)).forEach(addIdea);
      S.starterDone = true; save(); closeSheet(); render(); toast(`${pick.size} foods added to your menu`); };
    // one food: pick how much next. Several: each goes on at its usual amount, changeable from the list
    bt.onclick = () => { const fs = items.filter(x => pick.has(x.k)).map(addIdea).filter(Boolean); S.starterDone = true; save();
      if (fs.length === 1) { closeSheet(true); render(); return logSheet(fs[0].id); }
      const t = defTime(), es = fs.map(f => makeEntry(f, 1, f.usual || 'usual amount', day, t)); S.log.push(...es); save(); closeSheet(); render();
      toast(`Added ${fs.length} to ${dw} and your menu. Tap one under ${day === todayStr() ? 'Today so far' : 'What you had'} to change how much.`, () => { const ids = new Set(es.map(e => e.id)); S.log = S.log.filter(e => !ids.has(e.id)); save(); render(); }); };
  });
}
async function shareMenu(msg) {
  const foods = menuFoods().filter(f => !f.kind && !f.sample).map(f => { const o = { name: f.name, group: groupOf(f), usual: f.usual, cal: Math.round(f.cal * 10) / 10, pro: Math.round(f.pro * 10) / 10, est: !!f.est, source: f.source || '', portions: f.portions || [] };
    ['fat', 'sod', 'pot', 'mg'].forEach(k => { if (f[k] != null) o[k] = Math.round(f[k] * 10) / 10; }); return o; });
  const data = JSON.stringify({ app: 'food-diary-foods', kind: 'shared-menu', saved: new Date().toISOString(), note: 'A menu of foods only. No diary entries.', foods }, null, 1);
  const name = `food-diary-menu-${todayStr()}.json`, file = new File([data], name, { type: 'application/json' });
  try { if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: 'My Every Bite menu' }); msg.textContent = `Shared ${foods.length} foods.`; return; } }
  catch (e) { if (e && e.name === 'AbortError') { msg.textContent = 'Not shared.'; return; } }
  try { const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; document.body.appendChild(a); a.click(); a.remove(); msg.textContent = `Saved a file with ${foods.length} foods. Send it to your friend by text or email.`; }
  catch (_) { msg.textContent = 'Saving a file is blocked here. It works in the real app on your phone.'; }
}

/* ---------- Output tab: each emptying, consistency in words (stored as 1 watery to 10 formed). Separate from the diary. ---------- */
const FULL = ['¼ full', '½ full', '¾ full', 'Full'], FEEL = ['Good', 'Okay', 'Not great'];
// consistency in plain words; each word also stands for a spot on the 1 to 10 scale, so older entries and patterns still line up
// O2 (A, 2026-12-09): keep these words. A1 (A, 2026-12-10): two more steps in the loose range, since for high output thick applesauce is a win.
// The old "Loose, like apple sauce" was saved as 4, which is still "loose applesauce". Only a fine-tuned 3 reads differently now (thin soup).
const CONS = [['Watery', 2], ['Runny, like thin soup', 3], ['Like loose applesauce', 4], ['Like thick applesauce', 5], ['Thick, like toothpaste', 7], ['Formed', 9]];
const consOf = s => !s ? '' : s <= 2 ? 'Watery' : s <= 3 ? 'Runny, like thin soup' : s <= 4 ? 'Like loose applesauce' : s <= 6 ? 'Like thick applesauce' : s <= 8 ? 'Thick, like toothpaste' : 'Formed';
// a win: thicker than your average over the last 7 days (needs 3 earlier emptyings), or thick applesauce or thicker when there's no history yet
const outWin = o => { const t0 = atMs(o.date, o.time), wk = 7 * 864e5, R = (S.outputs || []).filter(x => x.id !== o.id && x.score && atMs(x.date, x.time) < t0 && atMs(x.date, x.time) >= t0 - wk);
  if (o.score < 4) return null; if (R.length < 3) return o.score >= 5 ? 'new' : null; const avg = R.reduce((a, x) => a + x.score, 0) / R.length; return o.score >= avg + 1 ? 'up' : null; };
const outSaved = o => { const w = outWin(o), c = consOf(o.score).toLowerCase(); return w === 'up' ? `Saved: ${c}. Thicker than your past week. That's a win! 🎉` : w === 'new' ? `Saved: ${c}. That's a win! 🎉` : `Saved: ${c}`; };
const WHY = ['It was full or needed to', 'Just convenient'];
// the day's measured output: total mL from the emptyings that have an amount, and how many of the day's emptyings that covers
const outMl = d => { const L = (S.outputs || []).filter(o => o.date === d), M = L.filter(o => o.ml > 0); return { ml: M.reduce((a, o) => a + o.ml, 0), n: M.length, all: L.length }; };
const outMlText = m => !m.n ? '' : `${mlText(m.ml)} measured${m.n < m.all ? ` (${m.n} of ${m.all} times)` : ''}`;
const outBits = o => [o.why, o.full, o.ml ? o.ml + ' mL' : '', o.feel].filter(Boolean).map(esc).join(' · ');
function outputForm(o, p = '', timeFirst = false) {
  // O1/R1 (A, 2026-12-11): when logging, the time comes first and is quick to nudge, for catching up at the end of a day
  const tmFirst = whenBar(p + 'otm', o.time, { date: o.date || day });
  return `${tmFirst}<label class="f">Consistency (required)</label>
    <div class="chips" id="${p}cw">${CONS.map(([w, n]) => `<button class="chip" data-cw="${n}" aria-pressed="${consOf(o.score) === w}">${w}</button>`).join('')}</div>
    <details class="more" ${o.score && !CONS.some(c => c[1] === o.score) ? 'open' : ''}><summary>Fine-tune on a 1 to 10 scale (optional)</summary>
      <div class="scale" id="${p}sc">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(n => `<button class="chip" data-s="${n}" aria-pressed="${o.score === n}" aria-label="${n}${n === 1 ? ', watery' : n === 10 ? ', formed' : ''}">${n}</button>`).join('')}</div>
      <div class="ends"><span>1 watery</span><span>10 formed</span></div></details>
    <label class="f">Why you emptied (optional)</label><div class="chips" id="${p}owy">${WHY.map(x => `<button class="chip" data-wy="${x}" aria-pressed="${o.why === x}">${x}</button>`).join('')}</div>
    <details class="more" ${o.full || o.feel || o.note || o.ml ? 'open' : ''}><summary>More details (optional)</summary>
      <label class="f">How full was the bag</label><div class="chips" id="${p}ofl">${FULL.map(x => `<button class="chip" data-fl="${x}" aria-pressed="${o.full === x}">${x}</button>`).join('')}</div><p class="note" style="margin:4px 2px 0">Stoma nurses usually suggest emptying at about half full, to prevent leaks (<a href="https://chelwest.nhs.uk/your-visit/patient-leaflets/medicine-services/discharge-information-for-ileostomy-patients" target="_blank" rel="noopener">Chelsea and Westminster NHS</a>).</p>
      <label class="f" for="${p}oml">Amount in mL, if you measure</label><input class="in" id="${p}oml" inputmode="numeric" value="${o.ml || ''}" placeholder="Leave empty if you don't">
      <label class="f">How you felt</label><div class="chips" id="${p}ofe">${FEEL.map(x => `<button class="chip" data-fe="${x}" aria-pressed="${o.feel === x}">${x}</button>`).join('')}</div>
      <label class="f" for="${p}ont">Note</label><input class="in" id="${p}ont" value="${esc(o.note || '')}" placeholder="Anything worth remembering">
    </details>
    <p class="err" id="${p}oerr" role="alert"></p>`;
}
function bindOutputForm(root, o, p = '') {
  const sync = () => { root.querySelectorAll('[data-s]').forEach(x => x.setAttribute('aria-pressed', o.score === +x.dataset.s)); root.querySelectorAll('[data-cw]').forEach(x => x.setAttribute('aria-pressed', !!o.score && consOf(o.score) === consOf(+x.dataset.cw))); const er = $('#' + p + 'oerr', root); if (er) er.textContent = ''; };
  root.querySelectorAll('[data-s]').forEach(b => b.onclick = () => { o.score = +b.dataset.s; sync(); });
  root.querySelectorAll('[data-cw]').forEach(b => b.onclick = () => { o.score = +b.dataset.cw; sync(); });
  const tog = (attr, key) => root.querySelectorAll(`[data-${attr}]`).forEach(b => b.onclick = () => { o[key] = o[key] === b.dataset[attr] ? null : b.dataset[attr]; root.querySelectorAll(`[data-${attr}]`).forEach(x => x.setAttribute('aria-pressed', o[key] === x.dataset[attr])); });
  tog('fl', 'full'); tog('fe', 'feel'); tog('wy', 'why');
  root.querySelectorAll('[data-tn]').forEach(b => b.onclick = () => { const i = $('#' + p + 'otm', root); if (b.dataset.tn === 'now') i.value = nowTime();
    else { const [h, m] = (i.value || nowTime()).split(':').map(Number), t = (h * 60 + m + +b.dataset.tn + 1440) % 1440; i.value = `${pad(Math.floor(t / 60))}:${pad(t % 60)}`; } i.dispatchEvent(new Event('change', { bubbles: true })); });
  return () => { o.time = $('#' + p + 'otm', root).value || o.time; o.note = $('#' + p + 'ont', root).value.trim(); const ml = num($('#' + p + 'oml', root).value); o.ml = ml > 0 ? Math.round(ml) : null;
    if (!o.score) { $('#' + p + 'oerr', root).textContent = 'Pick a consistency.'; return false; } return true; };
}
let draftOut = null, lastOut = null, lastQuick = null, justAdded = null;
const agoText = t => { const m = Math.floor((Date.now() - t) / 60000); return m < 1 ? 'just now' : m === 1 ? 'a minute ago' : `${m} minutes ago`; };
// the tile you just tapped shows a tick for a few seconds, so it's clear the tap counted
function markAdded(id) { justAdded = { id, until: Date.now() + 6000 }; setTimeout(() => { if (justAdded && justAdded.until <= Date.now()) { justAdded = null; document.querySelectorAll('.tile.got').forEach(t => t.classList.remove('got')); } }, 6100); }
const gotCls = id => !editMenu && justAdded && justAdded.id === id && justAdded.until > Date.now() ? ' got' : '';
function renderOutput() {
  const isToday = day === todayStr();
  if (!draftOut || draftOut.date !== day) draftOut = { date: day, time: isToday ? nowTime() : '12:00', score: null, why: null, full: null, ml: null, feel: null, note: '' };
  // A (2026-12-11): Output is only for what comes out; meds live on Today and the day's page
  const days = [...new Set((S.outputs || []).map(o => o.date))].sort().reverse().slice(0, 14);
  let h = `<header class="top"><button class="ic" data-a="prev" aria-label="Previous day">${icon.back}</button>
    <h1>Output<span class="d">${esc(isToday ? 'Today, ' + longDate(day) : longDate(day))}</span></h1>
    <button class="ic" data-a="next" aria-label="Next day" ${day >= realToday() ? 'disabled' : ''}>${icon.fwd}</button>
    <button class="ic" data-a="settings" aria-label="Settings">${icon.gear}</button></header>
    ${dayBanner('log')}
    <section class="card" id="oform"><b style="font-size:calc(var(--u)*17)">Log an emptying</b><p class="note" style="margin:4px 0 8px">Tap the closest. You'll check the time and save it on the next screen. Catching up? You can add several, one after another.</p>
      <div class="chips">${CONS.map(([w, n]) => `<button class="chip" data-ocw="${n}">${w}</button>`).join('')}</div></section>`;
  h += `<div class="mh"><span role="heading" aria-level="2">Logged</span><small>tap one to change or remove it</small></div>`;
  h += days.length ? days.map(d => { const L = (S.outputs || []).filter(o => o.date === d).sort((a, b) => tk(a.time) < tk(b.time) ? 1 : -1);
    const rows = L.map(o => ({ t: o.time, o }));
    return `<div class="mh" style="margin-top:10px;font-size:calc(var(--u)*13.5);color:var(--mut)"><span role="heading" aria-level="2">${esc(d === todayStr() ? 'Today' : shortDate(d))}</span><small>${L.length} ${L.length === 1 ? 'time' : 'times'}${outMl(d).n ? ` · <b class="omt">${outMlText(outMl(d))}</b>` : ''}</small></div><div class="ls">${rows.map(({ o, m }) => m ? medRow(m) : `<button class="row" data-out="${o.id}"><span><span class="t">${time12(o.time)}</span>${esc(consOf(o.score))}${outBits(o) || o.note ? `<small>${[outBits(o), esc(o.note || '')].filter(Boolean).join(' · ')}</small>` : ''}</span><span class="score" aria-label="${o.score} on the 1 to 10 scale">${o.score}<small>/10</small></span></button>`).join('')}</div>`; }).join('')
    : `<div class="ls"><p class="empty">Nothing logged yet.</p></div>`;
  h += `<section class="card" style="margin-top:16px"><b>Look for patterns</b><p class="note" style="margin:6px 0 8px">The ${PAT_NAME} tab works this out on your phone: how output is changing, your better and harder days, and foods worth a look.</p><button class="go alt" data-tab="patterns">Open ${PAT_NAME}</button></section><div class="center"><button class="lk" data-a="outputOff" style="color:var(--mut);font-size:calc(var(--u)*14)">Stop tracking output</button></div>`;
  paint(h + tabBar());
  $('#oform').querySelectorAll('[data-ocw]').forEach(b => b.onclick = () => outAddSheet({ score: +b.dataset.ocw }));
}
/* O1 (A, 2026-12-11): tapping a consistency opens this form with the time filled in; nothing saves until Save.
   R1: after Save it stays open, says what was saved, and is ready for the next one, keeping the last time so it's quick to nudge. */
// B1 (A, 2026-12-15): after Save the form folds into one clear "Saved" screen with one big Done. "Log another" sits under it for day's-end catch-up (R1).
function outAddSheet(start = {}, done = [], savedView = false) {
  const d = day, isT = d === todayStr();
  const last = done[done.length - 1];
  if (savedView && last) {
    openSheet(`<h2>Saved</h2><p class="sub">${esc(isT ? 'Today, ' + longDate(d) : longDate(d) + ' (a past day)')}</p>
      <div class="osv osd" role="status"><span class="ock" aria-hidden="true">✓</span><span>${done.map(x => `<span class="osl">${esc(time12(x.time))}, ${esc(consOf(x.score).toLowerCase())}${outWin(x) ? '. That\'s a win! 🎉' : ''}</span>`).join('')}</span></div>
      <button class="go" id="odone">Done</button>
      <button class="go alt" id="omore">Log another emptying</button>
      <div class="center"><button class="lk" id="ochg">Change the last one</button><button class="lk" id="oundo">Undo the last one</button></div>`, sh => {
      $('#odone', sh).onclick = () => { closeSheet(); toast(done.length === 1 ? outSaved(last) : `Saved ${done.length} emptyings`, null, () => outputSheet(last.id), done.length === 1 ? 'Change' : 'Change the last one'); };
      $('#ochg', sh).onclick = () => { closeSheet(); outputSheet(last.id); };
      $('#omore', sh).onclick = () => outAddSheet({ time: last.time }, done);
      $('#oundo', sh).onclick = () => { S.outputs = (S.outputs || []).filter(x => x.id !== last.id); save(); render(); outAddSheet({ time: last.time, score: last.score }, done.slice(0, -1)); toast('Taken back'); };
      { const x = $('#layer .shx:not(.shb)'); if (x) x.hidden = true; }
      setTimeout(() => { const b = $('#odone', sh); b && b.focus({ preventScroll: true }); }, 50);
    });
    return;
  }
  // today starts at now; a past day starts at the last time used for it (or noon)
  const o = { date: d, time: start.time || (isT ? nowTime() : draftOut && draftOut.date === d ? draftOut.time : '12:00'), score: start.score || null, why: null, full: null, ml: null, feel: null, note: '' };
  openSheet(`<h2>${last ? 'Log another emptying' : 'Log an emptying'}</h2><p class="sub">${esc(isT ? 'Today, ' + longDate(d) : longDate(d) + ' (a past day)')}${last ? ` · ${done.length} saved so far` : ''}</p>
    ${outputForm(o, 'a-', true)}<div class="stick"><button class="go" id="oadd" style="margin-top:0">Save</button></div>
    <div class="center"><button class="lk" id="odone">${done.length ? 'Don\'t add this one' : 'Cancel'}</button></div>`, sh => {
    const get = bindOutputForm(sh, o, 'a-');
    let sure = false; const tmIn = $('#a-otm', sh);
    tmIn.addEventListener('change', () => { sure = false; $('#oadd', sh).textContent = 'Save'; });
    $('#oadd', sh).onclick = () => { if (!get()) return;
      // one already logged within 5 minutes of this time looks like a slip: ask once
      const near = (S.outputs || []).find(x => x.date === d && Math.abs(atMs(d, x.time) - atMs(d, o.time)) < 5 * 60000);
      if (near && !sure) { sure = true; $('#a-oerr', sh).textContent = `You already logged one at ${time12(near.time)}. Tap Save again to add this one too, or change the time.`; $('#oadd', sh).textContent = 'Save this one too'; return; }
      const x = { id: uid(), ...o }; S.outputs = S.outputs || []; S.outputs.push(x); save(); draftOut = { date: d, time: o.time }; lastOut = { id: x.id, at: Date.now() }; render();
      outAddSheet({}, done.concat(x), true); $('#layer .sh').scrollTop = 0; };
    $('#odone', sh).onclick = () => { if (done.length) outAddSheet({}, done, true); else closeSheet(); };
  });
}
function outputSheet(id) {
  const o0 = S.outputs.find(x => x.id === id); if (!o0) return;
  const o = { ...o0 };
  openSheet(`<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px"><h2>Emptying</h2><button class="lk red" id="odel" style="flex:none;padding-top:2px">Remove</button></div><p class="sub">${esc(longDate(o.date))}</p>${outputForm(o, 's-')}<div class="stick"><button class="go" id="ook">Save changes</button></div>${dayLinks(false)}`, sh => {
    const get = bindOutputForm(sh, o, 's-'); whenSaves(sh, 's-otm', v => { o0.time = v; o.time = v; });
    bindDayLinks(sh, { rec: o0, name: 'this emptying', list: () => S.outputs, back: () => outputSheet(o0.id), tab: 'output' });
    $('#ook', sh).onclick = () => { if (!get()) return; Object.assign(o0, o); save(); closeSheet(); render(); toast('Saved'); };
    { const od = $('#odel', sh); od.onclick = sureFn(od, () => { const i = S.outputs.indexOf(o0); S.outputs.splice(i, 1); save(); closeSheet(); render(); toast('Removed', () => { S.outputs.splice(i, 0, o0); save(); render(); }); }); }
  });
}
/* ---------- B1 (A, 2026-12-10): "Took something". A med or thickener (Imodium, psyllium...) named once, then tapped with an amount.
   Only for spotting patterns: the app never lists, suggests or doses anything. S.medTypes = [{id, name, amt, unit}], S.meds = [{id, date, time, typeId, name, amt, unit, note}] ---------- */
// A (2026-12-10): the amount is a typed number, and the unit is picked from a list (or typed under Other)
const MED_UNITS = ['tablet', 'capsule', 'mg', 'mL', 'drop', 'gummy', 'tsp', 'tbsp', 'sachet', 'scoop', 'puff', 'dose'];
const medNum = n => String(Math.round(n * 1000) / 1000);
const medUnitWord = (u, n) => n === 1 || !MED_UNITS.includes(u) || /^(mg|mL|tsp|tbsp)$/.test(u) ? u : u === 'gummy' ? 'gummies' : u + 's';
const medAmt = m => { const n = m.amt || 1, u = m.unit || 'dose'; return `${medNum(n)} ${medUnitWord(u, n)}`; };
// the amount and unit fields, shared by "Took" and the schedule; read them back with medAmtRead
const medAmtFields = (p, amt, unit) => { const oth = unit && !MED_UNITS.includes(unit);
  return `<label class="f" for="${p}n">How much</label><input class="in" id="${p}n" inputmode="decimal" value="${amt > 0 ? medNum(amt) : ''}" placeholder="A number, like 2 or 0.5" style="max-width:200px">
    <label class="f">Of what</label><div class="chips" id="${p}u">${MED_UNITS.map(u => `<button class="chip" data-u="${u}" aria-pressed="${unit === u}">${u}</button>`).join('')}<button class="chip" data-u="" aria-pressed="${oth}">Other</button></div>
    <input class="in" id="${p}o" maxlength="20" placeholder="Type the unit, like patch or spray" value="${oth ? esc(unit) : ''}" ${oth ? '' : 'hidden'} style="margin-top:6px">`; };
function medAmtBind(sh, p) {
  $('#' + p + 'u', sh).onclick = ev => { const b = ev.target.closest('[data-u]'); if (!b) return; sh.querySelectorAll(`#${p}u [data-u]`).forEach(x => x.setAttribute('aria-pressed', x === b)); const o = $('#' + p + 'o', sh); o.hidden = b.dataset.u !== ''; if (!o.hidden) o.focus(); };
}
const medAmtRead = (sh, p) => { const b = sh.querySelector(`#${p}u [aria-pressed=true]`), o = $('#' + p + 'o', sh); return { amt: num($('#' + p + 'n', sh).value), unit: b ? (b.dataset.u || o.value.trim()) : '' }; };
const medTypes = () => S.medTypes || [];
const medsOn = d => (S.meds || []).filter(m => m.date === d).sort((a, b) => tk(a.time) < tk(b.time) ? -1 : 1);
// A (2026-12-15, A1 and B1): each thing on the list is a med, a supplement or an activity (like a walk or physio).
// t.kind = 'med' | 'supp' | 'act'. Lists from before this are sorted once by name (S.kind83), with a note on Today saying where each went.
// Logged entries are never changed: an entry's kind comes from its item on the list.
const KINDS = [['med', 'Meds', 'Med'], ['supp', 'Supplements', 'Supplement'], ['act', 'Activities', 'Activity']];
const kindWord = k => (KINDS.find(x => x[0] === k) || KINDS[0])[2];
const ACT_RE = /\b(walk|walks|walking|run|running|jog|physio|stretch|stretches|stretching|yoga|strength|weights|exercise|exercises|workout|gym|swim|swimming|bike|biking|cycling|pilates|tai chi|dance|dancing|hike|nap|meditat\w*|breathing)\b/i;
const SUPP_RE = /\b(vitamin\w*|vit|b12|b-12|d3|magnesium|zinc|iron|calcium|fish oil|omega\w*|probiotic\w*|cbd|psyllium|metamucil|fibre|fiber|turmeric|collagen|melatonin|biotin|folic|supplement\w*|electrolyte\w*|multi\w*)\b/i;
const guessKind = n => ACT_RE.test(n || '') ? 'act' : SUPP_RE.test(n || '') ? 'supp' : 'med';
const kindOf = t => t ? (t.kind || guessKind(t.name)) : 'med';
const isAct = t => kindOf(t) === 'act';
const entryKind = m => { const t = medTypes().find(x => x.id === m.typeId); return t ? kindOf(t) : m.unit === 'min' ? 'act' : guessKind(m.name); };
if (!S.kind83) { S.kindMoves = medTypes().filter(t => !t.kind).map(t => { t.kind = guessKind(t.name); return { id: t.id, name: t.name, kind: t.kind }; }); S.kind83 = 1; if (!S.kindMoves.length) S.kindSeen = 1; try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (_) {} }
// activities keep minutes (unit 'min'), and the minutes are optional
const actMins = m => m && m.unit === 'min' && m.amt > 0 ? `${medNum(m.amt)} min` : '';
const doneAmt = (m, act) => act ? actMins(m) : medAmt(m);
const minsField = (id, v) => `<label class="f" for="${id}">How long, in minutes (optional)</label><input class="in" id="${id}" inputmode="numeric" value="${v > 0 ? medNum(v) : ''}" placeholder="e.g. 20" style="max-width:200px">`;
const minsRead = el => { const v = num(el.value); return v > 0 ? Math.round(v) : null; };
const medRow = m => { const act = entryKind(m) === 'act', am = doneAmt(m, act);
  return `<button class="row" data-med="${m.id}"><span><span class="t">${time12(m.time)}</span>${act ? '' : 'Took '}${esc(m.name)}<small>${act ? `done${am ? ' · ' + esc(am) : ''}` : esc(am)}${m.note ? ' · ' + esc(m.note) : ''}</small></span></button>`; };
// M1 (A, 2026-12-10): a regular schedule, set once (t.sched = {times: ['08:00', '20:00'], amt, unit, from}). Each day shows it as planned:
// tap Taken (logs it, with plan = the planned time) or Skip today (S.medSkip['date|typeId|time']). A record only: no reminders.
const planKey = (d, t, tm) => `${d}|${t.id}|${tm}`;
const planFor = d => d > todayStr() ? [] : medTypes().filter(t => t.sched && (t.sched.times || []).length && t.sched.from <= d).flatMap(t => t.sched.times.map(tm => ({ t, tm })));
const planTaken = (d, t, tm) => (S.meds || []).find(m => m.date === d && m.typeId === t.id && m.plan === tm);
const planSkipped = (d, t, tm) => !!(S.medSkip || {})[planKey(d, t, tm)];
// F1 (A, 2026-12-10): a daily dose counts as taken on its own once its time has come, unless it's marked skipped
// A (2026-12-10): or, if the person chooses (S.medConfirm), a dose only counts once they tap Taken, as a check on foggy days
// 2026-12-15: an activity always waits for Done, since a walk can't be assumed
const planDone = (d, t, tm) => !planSkipped(d, t, tm) && (!!planTaken(d, t, tm) || (!S.medConfirm && !isAct(t) && (d < todayStr() || (d === todayStr() && tk(tm) <= tk(nowTime())))));
const waitsForTap = t => S.medConfirm || isAct(t);
// the day's scheduled doses not logged by hand (older "Taken" taps show as ordinary "Took" rows)
const planOpen = d => planFor(d).filter(x => !planTaken(d, x.t, x.tm)).sort((a, b) => tk(a.tm) < tk(b.tm) ? -1 : 1);
const planRow = (d, { t, tm }) => { const k = esc(planKey(d, t, tm)), sk = planSkipped(d, t, tm), done = planDone(d, t, tm), act = isAct(t), am = doneAmt(t.sched, act), due = d < todayStr() || tk(tm) <= tk(nowTime()), w = waitsForTap(t);
  const st = sk ? 'skipped this day' : [am ? esc(am) : '', w ? (due ? 'daily, not marked yet' : 'daily, later today') : done ? 'daily, counted' : 'daily, later today'].filter(Boolean).join(' · ');
  const btn = sk ? `<button class="chip" data-plan="${k}" data-pa="unskip">Undo skip</button>` : `${w ? `<button class="chip" data-plan="${k}" data-pa="take">${act ? 'Done' : 'Taken'}</button>` : ''}<button class="chip" data-plan="${k}" data-pa="skip">Skip</button>`;
  return `<div class="row mprow"><span><span class="t">${time12(tm)}</span>${sk ? 'Skipped ' : ''}${esc(t.name)}<small>${st}</small></span><span class="pbt">${btn}</span></div>`; };
function planAct(key, act) {
  const [d, tid, tm] = key.split('|'), t = medTypes().find(x => x.id === tid); if (!t || !t.sched) return;
  const a = isAct(t);
  S.medSkip = S.medSkip || {};
  if (act === 'skip') { S.medSkip[key] = 1; save(); render(); return toast(`Skipped ${t.name} at ${time12(tm)}`, () => { delete S.medSkip[key]; save(); render(); }); }
  if (act === 'unskip') { delete S.medSkip[key]; save(); render(); return toast(waitsForTap(t) ? `${t.name} at ${time12(tm)} is back to not marked yet` : `${t.name} at ${time12(tm)} counts as taken again`); }
  delete S.medSkip[key]; S.meds = S.meds || [];
  const m = a ? { id: uid(), date: d, time: tm, typeId: t.id, name: t.name, amt: t.sched.unit === 'min' && t.sched.amt > 0 ? t.sched.amt : null, unit: 'min', note: '', plan: tm }
    : { id: uid(), date: d, time: tm, typeId: t.id, name: t.name, amt: t.sched.amt || 1, unit: t.sched.unit || 'dose', note: '', plan: tm };
  S.meds.push(m); save(); render(); toast(a ? `Done: ${t.name}${actMins(m) ? ', ' + actMins(m) : ''}` : `Took ${t.name}, ${medAmt(m)}`, () => { S.meds = S.meds.filter(x => x.id !== m.id); save(); render(); }, () => medSheet(m.id), 'Change');
}
// Meds and supplements (A, 2026-12-10): its own card on Today, switched on in Settings > What I track.
// E1: folded to one line like Drinks. G1: the list and times are set up in Settings; this card only logs.
// A (2026-12-15): "Meds, activities and more". A1: one card with Meds, Supplements and Activities inside. C1: the day's weight joins it.
function tookCard() {
  const mOn = trackOn('meds'), wOn = trackOn('weight'), T = mOn ? medTypes() : [], took = mOn ? medsOn(day).filter(m => !m.plan) : [], plan = mOn ? planFor(day).sort((a, b) => tk(a.tm) < tk(b.tm) ? -1 : 1) : [], dw = day === todayStr() ? 'today' : 'that day', open = !!S.medsOpen;
  const done = plan.filter(x => planDone(day, x.t, x.tm)).length, sk = plan.filter(x => planSkipped(day, x.t, x.tm)).length, w = wOn ? (S.weights || []).find(x => x.date === day) : null;
  const sum = [plan.length ? `daily: ${done} of ${plan.length} ${dw}` : '', sk ? `${sk} skipped` : '', took.length ? `${took.length} other` : '', w ? wShow(w.kg) : ''].filter(Boolean).join(' · ') || `none yet ${dw}`;
  const title = mOn ? 'Meds, activities and more' : 'Weight';
  const head = `<button class="dkh" data-a="${open ? 'medsClose' : 'medsOpen'}" aria-expanded="${open}"><span><b>${title}</b><small>${esc(sum)}</small></span><span class="chev">${open ? 'Close' : 'Open'}<span aria-hidden="true"> ${open ? '⌃' : '⌄'}</span></span></button>`;
  if (!open) return `<section class="card dk dkf" id="tookc">${head}</section>`;
  const chip = t => `<button class="chip" data-medt="${t.id}">+ ${esc(t.name)}${t.sched ? ' (extra)' : ''}</button>`;
  const pm = plan.filter(x => !isAct(x.t)), pa = plan.filter(x => isAct(x.t));
  const how = [pm.length ? (S.medConfirm ? 'Tap Taken when you take a daily one, or Skip if you won\'t.' : 'Daily meds and supplements count as taken on their own. Tap Skip if you didn\'t take one.') : '', pa.length ? 'Tap Done once you\'ve done an activity, or Skip.' : ''].filter(Boolean).join(' ');
  const secs = KINDS.map(([k, label]) => { const P = plan.filter(x => kindOf(x.t) === k), O = took.filter(m => entryKind(m) === k), C = T.filter(t => kindOf(t) === k);
    if (!P.length && !O.length && !C.length) return '';
    return `<div class="slh" style="margin-top:10px">${label}</div>
      ${P.length ? `<div class="ls">${P.map(x => { const m = planTaken(day, x.t, x.tm); return m ? medRow(m) : planRow(day, x); }).join('')}</div>` : ''}
      ${O.length ? `<div class="ls">${O.slice().reverse().map(medRow).join('')}</div>` : ''}
      ${C.length ? `<div class="chips" style="margin-top:6px">${C.filter(t => !t.sched).concat(C.filter(t => t.sched)).map(chip).join('')}</div>` : ''}`; }).join('');
  const wl = !wOn ? '' : `${mOn ? '<div class="slh" style="margin-top:10px">Weight</div>' : ''}<div class="ls" style="margin-top:8px"><div class="row mprow"><span>${w ? `${esc(wShow(w.kg))}<small>${w.time ? 'at ' + time12(w.time) : 'logged ' + dw}</small>` : `Not logged ${dw}<small>Optional. Once a week is plenty.</small>`}</span><span class="pbt"><button class="chip" data-a="weightDay" data-d="${day}">${w ? 'Change' : 'Weigh in'}</button></span></div></div>`;
  const moved = mOn && S.kindMoves && S.kindMoves.length && !S.kindSeen ? `<div class="card sectnew" style="margin:8px 0 0;box-shadow:none"><b>Your list is now sorted</b><p class="note" style="margin:4px 0 6px">Meds, supplements and activities each have their own heading. Nothing you logged has changed.</p><ul style="margin:0 0 6px;padding-left:20px">${S.kindMoves.map(x => `<li>${esc(x.name)}: <b>${kindWord(x.kind)}</b></li>`).join('')}</ul><p class="note" style="margin:0 0 6px">One in the wrong place? Tap My list, below, then the one to move.</p><button class="chip" data-a="kindSeen">Got it</button></div>` : '';
  return `<section class="card dk" id="tookc">${head}${moved}
    ${mOn && !T.length ? `<p class="note" style="margin:8px 2px">Took something, or went for a walk? Tap + Something else. Something you take or do every day at set times, like a supplement or physio? Add it to My list, below, and it shows here each day. It stays on this phone and sends no reminders.</p>` : ''}
    ${how ? `<p class="note" style="margin:8px 2px 0">${how}</p>` : ''}
    ${secs}
    ${mOn ? `<div class="chips" style="margin-top:10px"><button class="chip add" data-a="medQuick">+ Something else</button></div>
    <button class="lk" data-a="medList" style="display:block;margin:8px 2px 0;font-size:calc(var(--u)*14.5)">My list ›<small style="display:block;color:var(--mut);font-weight:400">meds, supplements, activities and daily times</small></button>` : ''}
    ${wl}</section>`;
}
function medSheet(id, typeId) {
  S.meds = S.meds || [];
  const e0 = id ? S.meds.find(m => m.id === id) : null, t = medTypes().find(x => x.id === (e0 ? e0.typeId : typeId));
  if (!e0 && !t) return;
  const act = e0 ? entryKind(e0) === 'act' : isAct(t);
  const m = e0 ? { ...e0 } : act ? { typeId: t.id, name: t.name, amt: t.unit === 'min' && t.amt > 0 ? t.amt : null, unit: 'min', date: day, time: defTime(), note: '' } : { typeId: t.id, name: t.name, amt: t.amt || 1, unit: t.unit || 'tablet', date: day, time: defTime(), note: '' };
  openSheet(`<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px"><h2>${act ? esc(m.name) : 'Took ' + esc(m.name)}</h2>${e0 ? (e0.plan ? '<button class="lk" id="mdun" style="flex:none;padding-top:2px">Undo</button>' : '<button class="lk red" id="mddel" style="flex:none;padding-top:2px">Remove</button>') : ''}</div>${whenBar('mdt', m.time, { date: m.date })}
    ${act ? minsField('mdmin', m.unit === 'min' ? m.amt : null) : medAmtFields('md', m.amt, m.unit)}
    <label class="f" for="mdn">Note (optional)</label><input class="in" id="mdn" value="${esc(m.note || '')}" placeholder="Anything worth remembering">
    <p class="err" id="mderr" role="alert"></p><div class="stick"><button class="go" id="mdok">${e0 ? 'Save changes' : act ? 'Done' : 'Save'}</button></div>${e0 && !e0.plan ? dayLinks() : ''}`, sh => {
    if (!act) medAmtBind(sh, 'md');
    if (e0) whenSaves(sh, 'mdt', v => { e0.time = v; m.time = v; });
    if (e0 && !e0.plan) bindDayLinks(sh, { rec: e0, name: e0.name, list: () => S.meds, back: () => medSheet(e0.id) });
    $('#mdok', sh).onclick = () => {
      if (act) { const mn = minsRead($('#mdmin', sh)); if (mn != null || !e0 || e0.unit === 'min') { m.amt = mn; m.unit = 'min'; } }
      else {
        Object.assign(m, medAmtRead(sh, 'md'));
        if (!(m.amt > 0)) { $('#mderr', sh).textContent = 'Type how much, as a number.'; return; }
        if (!m.unit) { $('#mderr', sh).textContent = 'Pick what it\'s measured in, or type it under Other.'; return; }
      }
      m.time = $('#mdt', sh).value || m.time; m.note = $('#mdn', sh).value.trim().slice(0, 120);
      const ty = medTypes().find(x => x.id === m.typeId); if (ty && m.unit && (!act || m.amt > 0)) { ty.amt = m.amt; ty.unit = m.unit; } // next time starts with this amount
      if (e0) { Object.assign(e0, m); save(); closeSheet(); render(); toast('Saved'); return; }
      const ne = { id: uid(), ...m }; S.meds.push(ne); save(); closeSheet(); render();
      toast(act ? `Done: ${ne.name}${actMins(ne) ? ', ' + actMins(ne) : ''}` : `Saved: took ${ne.name}, ${medAmt(ne)}`, () => { S.meds = S.meds.filter(x => x.id !== ne.id); save(); render(); }, () => medSheet(ne.id), 'Change');
    };
    // A, 2026-12-15: a daily dose tapped as Taken by mistake says Undo, which puts it back as planned. "Remove" sounded like taking it off the list.
    const un = $('#mdun', sh); if (un) un.onclick = () => { const i = S.meds.indexOf(e0), ty = medTypes().find(x => x.id === e0.typeId); S.meds.splice(i, 1); save(); closeSheet(); render(); toast(ty && waitsForTap(ty) ? `${e0.name} at ${time12(e0.plan)} is back to not marked yet` : `${e0.name} at ${time12(e0.plan)} is back as planned`, () => { S.meds.splice(i, 0, e0); save(); render(); }); };
    const dl = $('#mddel', sh); if (dl) dl.onclick = sureFn(dl, () => { const i = S.meds.indexOf(e0); S.meds.splice(i, 1); save(); closeSheet(); render(); toast('Removed', () => { S.meds.splice(i, 0, e0); save(); render(); }); });
  });
}
const kindSeg = (id, k) => `<div class="seg" id="${id}">${KINDS.map(([v, , w]) => `<button data-k="${v}" aria-pressed="${k === v}">${w}</button>`).join('')}</div>`;
function medTypeSheet(id, back, kind0) {
  const t = id ? medTypes().find(x => x.id === id) : null;
  const sc = { kind: t ? kindOf(t) : kind0 || 'med', on: !!(t && t.sched), times: t && t.sched ? t.sched.times.slice() : ['08:00'], amt: t && t.sched ? t.sched.amt : 1, unit: t && t.sched ? t.sched.unit : 'dose' };
  if (sc.kind === 'act' && sc.unit !== 'min') { sc.amt = null; sc.unit = 'min'; }
  const A = () => sc.kind === 'act';
  const bodyHtml = () => `<label class="f">${A() ? 'Do you do it at set times?' : 'Do you take it at set times?'}</label><div class="seg" id="mtsc"><button data-sc="0" aria-pressed="${!sc.on}">${A() ? 'When I do it' : 'When I need it'}</button><button data-sc="1" aria-pressed="${sc.on}">Every day, set times</button></div>
    ${!sc.on ? '' : `<div class="slh">Times each day</div>${sc.times.map((tm, i) => `<div style="display:flex;gap:8px;align-items:center;margin-bottom:6px"><input class="in" type="time" data-ti="${i}" value="${esc(tm)}" aria-label="Time ${i + 1}">${sc.times.length > 1 ? `<button class="lk red" data-tx="${i}" style="flex:none">Take off</button>` : ''}</div>`).join('')}
    <button class="chip add" id="mtadd">+ Add a time</button>
    <div class="slh" style="margin-top:12px">Each time</div>${A() ? minsField('msmin', sc.amt) : medAmtFields('ms', sc.amt, sc.unit)}
    <p class="note" style="margin:6px 2px 0">${A() ? 'From today on, it shows on each day. Tap Done once you\'ve done it, or Skip.' : 'From today on, it shows on each day and counts as taken unless you tap Skip.'} This app can't send reminders, so use your phone's Clock or Reminders app for an alarm.</p>`}`;
  const ph = { med: ['A med, like Imodium. Use any name that makes sense to you.', 'e.g. Imodium'], supp: ['A supplement or thickener, like psyllium, CBD or B12.', 'e.g. CBD'], act: ['Something you do, like a walk, physio, strength or yoga.', 'e.g. Walk'] };
  openSheet(`<h2>${t ? esc(t.name) : 'Add to my list'}</h2><p class="sub" id="mtsub">${t ? 'Times you already logged keep their old name.' : ph[sc.kind][0]}</p>
    <label class="f">What is it?</label>${kindSeg('mtk', sc.kind)}
    <label class="f" for="mtn">Name</label><input class="in" id="mtn" maxlength="40" value="${esc(t ? t.name : '')}" placeholder="${ph[sc.kind][1]}">
    <div id="mtsb">${bodyHtml()}</div>
    <p class="err" id="mterr" role="alert"></p><button class="go" id="mtok">Save</button>
    ${t ? `<div class="center"><button class="lk red" id="mtdel">Take it off my list</button></div><p class="note center" style="margin:0">Times you already logged stay in your diary.</p>` : ''}`, sh => {
    const n = $('#mtn', sh); if (!t) setTimeout(() => n.focus(), 50);
    const bind = () => { if (sc.on && !A()) medAmtBind(sh, 'ms'); };
    const grab = () => { sh.querySelectorAll('[data-ti]').forEach(x => { sc.times[+x.dataset.ti] = x.value || sc.times[+x.dataset.ti]; });
      if ($('#msmin', sh)) { sc.amt = minsRead($('#msmin', sh)); sc.unit = 'min'; } else if ($('#msu', sh)) { const r = medAmtRead(sh, 'ms'); sc.amt = r.amt; sc.unit = r.unit; } };
    const redraw = () => { $('#mtsb', sh).innerHTML = bodyHtml(); bind(); };
    bind();
    $('#mtk', sh).onclick = ev => { const b = ev.target.closest('[data-k]'); if (!b) return; grab(); const was = A(); sc.kind = b.dataset.k; sh.querySelectorAll('#mtk [data-k]').forEach(x => x.setAttribute('aria-pressed', x === b));
      if (A() && !was) { sc.amt = null; sc.unit = 'min'; } else if (!A() && was) { sc.amt = 1; sc.unit = 'dose'; }
      if (!t) { $('#mtsub', sh).textContent = ph[sc.kind][0]; n.placeholder = ph[sc.kind][1]; } redraw(); };
    $('#mtsb', sh).onclick = ev => { const b = ev.target.closest('[data-sc]'); grab();
      if (b) { sc.on = b.dataset.sc === '1'; return redraw(); }
      if (ev.target.closest('#mtadd')) { sc.times.push(sc.times.length === 1 ? '20:00' : '12:00'); return redraw(); }
      const x = ev.target.closest('[data-tx]'); if (x) { sc.times.splice(+x.dataset.tx, 1); return redraw(); } };
    $('#mtok', sh).onclick = () => { grab(); const v = n.value.trim(); if (!v) { $('#mterr', sh).textContent = 'Type a name.'; return; }
      if (medTypes().some(x => x !== t && x.name.toLowerCase() === v.toLowerCase())) { $('#mterr', sh).textContent = 'That name is already on your list.'; return; }
      if (sc.on && !A() && !(sc.amt > 0)) { $('#mterr', sh).textContent = 'Type how much each time, as a number.'; return; }
      if (sc.on && !A() && !sc.unit) { $('#mterr', sh).textContent = 'Pick what it\'s measured in, or type it under Other.'; return; }
      const times = [...new Set(sc.times.filter(Boolean))].sort();
      const sched = sc.on && times.length ? { times, amt: sc.amt, unit: A() ? 'min' : sc.unit, from: t && t.sched ? t.sched.from : todayStr() } : null;
      S.medTypes = medTypes();
      if (t) { const moved = kindOf(t) !== sc.kind; t.name = v; t.kind = sc.kind; if (moved) { if (A()) { t.amt = null; t.unit = 'min'; } else if (t.unit === 'min') { t.amt = 1; t.unit = 'tablet'; } } if (sched) t.sched = sched; else delete t.sched; save(); render(); if (back) back(); else closeSheet(); toast(moved ? `Saved. ${v} is now under ${KINDS.find(x => x[0] === sc.kind)[1]}.` : 'Saved'); return; }
      const nt = { id: uid(), name: v, kind: sc.kind, amt: A() ? (sched ? sched.amt : null) : sched ? sched.amt : 1, unit: A() ? 'min' : sched ? sched.unit : 'tablet' }; if (sched) nt.sched = sched; S.medTypes.push(nt); save(); render();
      if (back) back(); else closeSheet(); toast(sched ? (A() ? `Saved. ${v} shows on each day. Tap Done once you've done it.` : `Saved. ${v} shows on each day and counts as taken unless you skip it.`) : `Saved. ${v} has a button on the Meds, activities and more card on Today.`); };
    const dl = $('#mtdel', sh); if (dl) dl.onclick = sureFn(dl, () => { const i = S.medTypes.indexOf(t); S.medTypes.splice(i, 1); save(); closeSheet(); render(); toast(`${t.name} is off your list`, () => { S.medTypes.splice(i, 0, t); save(); render(); }); });
  }, back);
}
// A (2026-12-10): log a one-off straight from Today, like Imodium or an occasional B12. It joins the list as an as-needed item, so next time it's one tap.
// 2026-12-15: it can be a med, a supplement or an activity
function medQuickSheet() {
  const st = { kind: 'med' };
  const amtHtml = () => st.kind === 'act' ? minsField('mqmin', null) : medAmtFields('mq', 1, 'tablet');
  openSheet(`<h2>Something else</h2>${whenBar('mqt', defTime())}<p class="sub">It's added to your list as an as-needed item, so next time it's one tap.</p>
    <label class="f">What is it?</label>${kindSeg('mqk', st.kind)}
    <label class="f" for="mqname" id="mqnl">What did you take?</label><input class="in" id="mqname" maxlength="40" placeholder="e.g. Imodium, B12">
    <div id="mqa">${amtHtml()}</div>
    <p class="err" id="mqerr" role="alert"></p><div class="stick"><button class="go" id="mqok">Save</button></div>`, sh => {
    const n = $('#mqname', sh); setTimeout(() => n.focus(), 50); medAmtBind(sh, 'mq');
    $('#mqk', sh).onclick = ev => { const b = ev.target.closest('[data-k]'); if (!b) return; st.kind = b.dataset.k; sh.querySelectorAll('#mqk [data-k]').forEach(x => x.setAttribute('aria-pressed', x === b));
      $('#mqnl', sh).textContent = st.kind === 'act' ? 'What did you do?' : 'What did you take?'; n.placeholder = st.kind === 'act' ? 'e.g. Walk, physio' : st.kind === 'supp' ? 'e.g. B12, psyllium' : 'e.g. Imodium';
      $('#mqa', sh).innerHTML = amtHtml(); if (st.kind !== 'act') medAmtBind(sh, 'mq'); };
    $('#mqok', sh).onclick = () => { const v = n.value.trim(), act = st.kind === 'act', r = act ? { amt: minsRead($('#mqmin', sh)), unit: 'min' } : medAmtRead(sh, 'mq'), err = $('#mqerr', sh);
      if (!v) return err.textContent = act ? 'Type what you did.' : 'Type what you took.';
      if (!act && !(r.amt > 0)) return err.textContent = 'Type how much, as a number.';
      if (!act && !r.unit) return err.textContent = 'Pick what it\'s measured in, or type it under Other.';
      S.medTypes = medTypes(); let t = S.medTypes.find(x => x.name.toLowerCase() === v.toLowerCase()), isNew = !t;
      if (!t) { t = { id: uid(), name: v, kind: st.kind }; S.medTypes.push(t); } if (!act || r.amt > 0) { t.amt = r.amt; t.unit = r.unit; } else if (isNew) { t.amt = null; t.unit = 'min'; }
      S.meds = S.meds || []; const m = { id: uid(), date: day, time: $('#mqt', sh).value || defTime(), typeId: t.id, name: t.name, amt: r.amt, unit: r.unit, note: '' };
      S.meds.push(m); save(); closeSheet(); render();
      toast(act ? `Done: ${t.name}${actMins(m) ? ', ' + actMins(m) : ''}` : `Saved: took ${t.name}, ${medAmt(m)}`, () => { S.meds = S.meds.filter(x => x.id !== m.id); if (isNew) S.medTypes = S.medTypes.filter(x => x !== t); save(); render(); }, () => medSheet(m.id), 'Change'); };
  });
}
function medListSheet(back) {
  const me = () => medListSheet(back);
  const row = t => { const a = isAct(t); return `<button class="row" data-mtl="${t.id}"><span>${esc(t.name)}<small>${t.sched ? `daily at ${t.sched.times.map(time12).join(', ')}${doneAmt(t.sched, a) ? ', ' + esc(doneAmt(t.sched, a)) : ''}` : a ? 'when I do it' : 'as needed'}</small></span><span class="n">›</span></button>`; };
  const L = medTypes();
  openSheet(`<h2>My meds, supplements and activities</h2><p class="sub">Tap one to rename it, move it to another heading, change its times or take it off your list. Each one is a button on the Meds, activities and more card on Today; daily ones also show on each day.</p>
    ${L.length ? KINDS.map(([k, label]) => { const R = L.filter(t => kindOf(t) === k); return R.length ? `<label class="f" style="margin-top:10px">${label}</label><div class="ls">${R.map(row).join('')}</div>` : ''; }).join('') : '<div class="ls"><p class="empty">Nothing on your list yet.</p></div>'}
    <label class="f" style="margin-top:14px">Daily meds and supplements</label><div class="seg" id="mlcf"><button data-cf="0" aria-pressed="${!S.medConfirm}">Count them for me</button><button data-cf="1" aria-pressed="${!!S.medConfirm}">I'll tap Taken</button></div>
    <p class="note" style="margin:4px 2px 0" id="mlcfn">${S.medConfirm ? 'Each dose waits for you to tap Taken, as a check on foggy days. Skip is there too.' : 'Each dose counts as taken once its time comes. Tap Skip on a day you didn\'t take one.'} Activities always wait for you to tap Done.</p>
    <button class="go alt" id="mladd" style="margin-top:12px">+ Add one</button><button class="go" id="mldone">Done</button>`, sh => {
    $('#mlcf', sh).onclick = ev => { const b = ev.target.closest('[data-cf]'); if (!b) return; S.medConfirm = b.dataset.cf === '1'; save(); render(); sh.querySelectorAll('[data-cf]').forEach(x => x.setAttribute('aria-pressed', x === b));
      $('#mlcfn', sh).textContent = (S.medConfirm ? 'Each dose waits for you to tap Taken, as a check on foggy days. Skip is there too.' : 'Each dose counts as taken once its time comes. Tap Skip on a day you didn\'t take one.') + ' Activities always wait for you to tap Done.'; };
    $('#mldone', sh).onclick = () => { closeSheet(); render(); };
    sh.querySelectorAll('[data-mtl]').forEach(b => b.onclick = () => medTypeSheet(b.dataset.mtl, me));
    $('#mladd', sh).onclick = () => medTypeSheet(null, me); }, back);
}
// M1/F1: for a daily one, days with every dose (not skipped) next to days you skipped one
function schedCompare(days) {
  return medTypes().filter(t => t.sched).map(t => { const took = [], skip = [];
    days.filter(x => x.d < todayStr() && x.n).forEach(x => { const P = planFor(x.d).filter(p => p.t === t); if (!P.length) return;
      if (P.some(p => planSkipped(x.d, t, p.tm))) skip.push(x); else if (P.every(p => planDone(x.d, t, p.tm))) took.push(x); });
    const av = L => L.reduce((a, x) => a + x.avg, 0) / L.length, part = (L, w) => L.length ? `${w}: output averaged ${fmt1(av(L))} (${esc(consOf(Math.round(av(L))).toLowerCase())}), ${L.length} ${L.length === 1 ? 'day' : 'days'}` : '';
    const txt = [part(took, isAct(t) ? 'Days you did it every time' : 'Days you took every dose'), part(skip, isAct(t) ? 'Days you skipped it' : 'Days you skipped one')].filter(Boolean).join('. ');
    return `<p style="margin:10px 0 0"><b>${esc(t.name)}, on a schedule</b><br><span>${txt ? txt + '.' : 'Shows once you have days with output logged since you set it up.'}</span></p>`; }).join('');
}
async function exportForAnalysis(msg) {
  const days = S.log.map(e => e.date).concat((S.outputs || []).map(o => o.date)).sort();
  const data = {
    app: 'food-diary', kind: 'analysis-export', saved: new Date().toISOString(), timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    covers: days.length ? { from: days[0], to: days[days.length - 1] } : null,
    readMe: 'Food diary export for pattern-finding. Times before 04:00 are after midnight, the late night at the end of that date (the next calendar day). diary.log: each food eaten (date, time, name, portion, cal, pro in g, fat in g, sod and pot in mg, est = estimate, notes, parts = things added to it). diary.outputs: each ileostomy emptying (date, time, score 1 watery to 10 formed, shown in the app as words: 1-2 Watery, 3 Runny like thin soup, 4 Like loose applesauce, 5-6 Like thick applesauce, 7-8 Thick like toothpaste, 9-10 Formed; before 2026-12-10 the app showed 3-5 as Loose like apple sauce; why = full or needed, or just convenient; full; ml when measured; feel; note). diary.dayMark: days the person marked skip (did not track it all) or odd (fasting or unusual day); leave these days out of patterns and averages. diary.targets: daily calorie and protein minimums from the dietitian, each from a date. diary.drinks: each drink (date, time, type, name, ml, count of sachets, and cal, pro, sod, pot when known, including anything added to it; extras lists those additions, like milk or sweetener, with their amounts and numbers). diary.drinkExtras: each person\'s own list of things they add to drinks. diary.drinkTypes: the drink buttons and where their numbers came from. Drinks with calories, like milk or juice, are logged as foods instead. diary.meds: meds, supplements and activities the person took or did (date, time, name, amt, unit, note; unit min means minutes of an activity, and amt may be empty); diary.medTypes: the names they set up, with kind (med, supp or act) and sched (times each day, amount, from date) when taken on a schedule; diary.medSkip: planned doses marked skipped, as date|typeId|time; meds with plan were marked taken from the schedule. diary.dayNotes: a short personal note about how each day went, by date. Numbers are estimates unless marked otherwise; foods carry a source note.',
    diary: S
  };
  const name = `food-diary-for-analysis-${todayStr()}.json`, file = new File([JSON.stringify(data, null, 1)], name, { type: 'application/json' });
  try { if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: 'Every Bite diary for analysis' }); msg.textContent = 'Saved. Send this file to Claude when you want a check.'; return; } }
  catch (e) { if (e && e.name === 'AbortError') { msg.textContent = 'Not saved.'; return; } }
  try { const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; document.body.appendChild(a); a.click(); a.remove(); msg.textContent = 'Saved to your downloads. Send this file to Claude when you want a check.'; }
  catch (_) { msg.textContent = 'Saving a file is blocked here. It works in the real app on your phone.'; }
}

function results() {
  const q = query.trim().toLowerCase();
  if (!q) return '';
  const hit = searchOwn(q);
  const lh = brandOf(q) ? [0] : searchList(q, 12);
  const { full, close } = LIST ? ideaSearch(q) : { full: [], close: [] };
  const row = x => `<button class="row" data-idea="${x.k}"><span>${esc(x.name)}<small>${esc(x.label)}${x.est ? ' · estimate' : ''}</small></span><span class="n">${x.est ? '~' : ''}${fmt(x.cal)} cal<br>${fmt1(x.pro)} g</span></button>`;
  return `<div class="res">${ownHead(hit, query.trim())}${hit.map(f => `<button class="row" data-tap="${f.id}"><span>${esc(f.name)}<small>${f.once || f.removed ? 'Had before' : 'On my menu'} · ${esc(f.usual || '')}</small></span><span class="n">${tileNums(f)}</span></button>`).join('')}
    ${full.length ? `<div class="mh" style="margin:10px 2px 0"><span role="heading" aria-level="2">Everyday foods and takeout</span><small>from Browse, some estimates</small></div>${full.map(row).join('')}` : ''}
    ${listSection(query.trim(), i => `<button class="row" data-list="${i}"><span>${esc(LISTP[i])}<small>${esc(listUsual(i))}</small></span><span class="n">${listNums(i)}</span></button>`)}
    ${close.length ? `<div class="mh" style="margin:10px 2px 0"><span role="heading" aria-level="2">${lh.length ? 'Other ideas' : 'Close matches'}</span><small>pick the nearest one</small></div>${close.slice(0, lh.length ? 2 : 4).map(row).join('')}` : ''}
    ${cantFind(query.trim())}
    <div class="center"><button class="lk" data-a="clearQ" style="font-size:calc(var(--u)*14)">Clear the search and show my menu</button></div></div>`;
}
// food ideas and takeout: every word found is a full match; otherwise the ones sharing the most words are close matches
const STOP = new Set(['with', 'and', 'the', 'a', 'of', 'in', 'my', 'some', 'on']);
const stem = w => w.replace(/'s$/, '').replace(/(es|s)$/, '');
function ideaSearch(q) {
  const w = q.toLowerCase().split(/[\s,]+/).filter(x => x && !STOP.has(x)).map(stem).filter(Boolean); if (!w.length) return { full: [], close: [] };
  const sc = ideaItems().filter(x => x.kind === 'own' && !S.foods.some(f => f.name.toLowerCase() === x.name.toLowerCase())).map(x => {
    const hay = (x.name + ' ' + (x.tags || '')).toLowerCase().split(/[^a-z']+/).map(stem);
    const n = w.filter(t => hay.some(h => h === t || (t.length > 3 && h.startsWith(t)))).length; return [n, x]; }).filter(a => a[0] > 0).sort((a, b) => b[0] - a[0]);
  const full = sc.filter(a => a[0] === w.length).map(a => a[1]).slice(0, 8);
  const close = full.length ? [] : sc.filter(a => a[0] < w.length && a[0] >= Math.max(1, Math.ceil(w.length / 2))).map(a => a[1]).slice(0, 6);
  return { full, close };
}
// Canadian labels are often in French first (a barcode can bring back "grec" for Greek), so your foods match either language, with or without accents
const FR_EN = { grec: 'greek', grecque: 'greek', yogourt: 'yogurt', yaourt: 'yogurt', fromage: 'cheese', lait: 'milk', pain: 'bread', beurre: 'butter', poulet: 'chicken', boeuf: 'beef', jambon: 'ham', dinde: 'turkey', porc: 'pork', oeuf: 'egg', oeufs: 'eggs', saumon: 'salmon', thon: 'tuna',
  pomme: 'apple', pommes: 'apples', fraise: 'strawberry', fraises: 'strawberries', bleuet: 'blueberry', bleuets: 'blueberries', framboise: 'raspberry', framboises: 'raspberries', banane: 'banana', peche: 'peach', peches: 'peaches', poire: 'pear', citron: 'lemon', ananas: 'pineapple', mangue: 'mango',
  chocolat: 'chocolate', vanille: 'vanilla', nature: 'plain', erable: 'maple', miel: 'honey', sucre: 'sugar', creme: 'cream', glacee: 'ice cream', soupe: 'soup', riz: 'rice', pates: 'pasta', cereales: 'cereal', craquelins: 'crackers', biscuits: 'cookies', gruau: 'oatmeal', avoine: 'oats',
  arachide: 'peanut', arachides: 'peanuts', amande: 'almond', amandes: 'almonds', jus: 'juice', boisson: 'drink', proteine: 'protein', proteines: 'protein', legumes: 'vegetables', carotte: 'carrot', carottes: 'carrots', pois: 'peas', mais: 'corn', tomate: 'tomato', tomates: 'tomatoes', guimauve: 'marshmallow', guimauves: 'marshmallows' };
const fold = t => String(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const findText = f => { const b = fold(f.name + ' ' + (f.aka || '')); return b + ' ' + b.split(/[^a-z']+/).map(x => FR_EN[x]).filter(Boolean).join(' '); };
// search results come in two plain groups, so it's clear where each one comes from
const srcHead = (t, n) => `<div class="mh" style="margin:10px 2px 2px"><span role="heading" aria-level="3">${t}</span><small>${n}</small></div>`;
const ownHead = (own, q) => own.length ? srcHead('Your foods', 'saved on this phone') : srcHead('Your foods', `none match "${esc(q)}". Try another word or the brand.`);
const listHead = n => n ? srcHead('Full food list', 'USDA, plain foods') : '';
function searchOwn(q) {
  const w = fold(q).split(/\s+/).filter(Boolean);
  return S.foods.filter(f => !f.sample || S.sample).filter(f => { const hay = findText(f); return w.every(x => hay.includes(x)); })
    .map(f => [rank(fold(f.name), w) + (f.once || f.removed ? 20 : 0), f]).sort((a, b) => a[0] - b[0]).slice(0, 12).map(x => x[1]);
}
// lower is better: starts with the word, whole-word matches, plain everyday forms, shorter names
function rank(nm, w) {
  let sc = nm.length;
  if (nm.startsWith(w[0])) sc -= 40;
  w.forEach(x => { const r = x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); if (new RegExp('(^|[ ,(])' + r).test(nm)) sc -= 15; if (new RegExp('(^|[ ,(])' + r + 's?($|[ ,)])').test(nm)) sc -= 12; });
  if (/\b(raw|fresh|plain)\b/.test(nm)) sc -= 8;
  if (/\b(dried|dehydrated|powder|powdered|frozen|canned|babyfood|imitation|substitute)\b/.test(nm)) sc += 14;
  return sc;
}


/* ---------- quick boost: the app picks 3 grab-and-go foods with the most calories and protein ---------- */
const BOOST_GROUPS = ['Snacks', 'Cheese and dairy', 'Quick protein', 'Meat, fish and eggs', 'Breads and baking', 'Fruit and vegetables'];
// how far along the day should be, 0 at 7 am to 1 at 9 pm
const dayShare = () => { const d = new Date(), m = (d.getHours() + (isLate() ? 24 : 0)) * 60 + d.getMinutes(); return Math.max(0, Math.min(1, (m - 420) / 840)); };
function behindBy(tg, t) {
  if (!tg) return null;
  const s = dayShare(); if (s < 0.15) return null;
  const c = t.cal / (tg.cal * s), p = t.pro / (tg.pro * s);
  if (c >= 0.85 && p >= 0.85) return null;
  return { cal: Math.max(0, 1 - c), pro: Math.max(0, 1 - p), which: c < 0.85 && p < 0.85 ? 'calories and protein' : c < 0.85 ? 'calories' : 'protein' };
}
function boostPicks(tg, t) {
  const b = behindBy(tg, t), wc = b ? 0.5 + b.cal : 1, wp = b ? 0.5 + b.pro : 1;
  const tc = tg ? tg.cal : 2000, tp = tg ? tg.pro : 75;
  const menu = menuFoods().filter(f => !f.noBoost);
  const onHand = f => f.boostUntil && f.boostUntil >= todayStr();
  const pinned = menu.filter(f => f.boost || onHand(f));
  const auto = menu.filter(f => !f.boost && !onHand(f) && BOOST_GROUPS.includes(groupOf(f)) && !/pancake|waffle|soup|frozen/i.test(f.name))
    .map(f => [(f.cal / tc) * wc + (f.pro / tp) * wp, f]).sort((a, b) => b[0] - a[0]).map(x => x[1]);
  const out = [...pinned], first = f => f.name.toLowerCase().split(/\s+/)[0];
  for (const f of auto) { if (out.length >= 3) break; if (!out.some(o => first(o) === first(f))) out.push(f); }
  return out.slice(0, 3);
}
/* C1: quick boost is small real snacks, each worked out for a normal snack size from the USDA food list (Standard Reference, Release 28).
   Picked to be gentle with an ileostomy and during chemo: low in fibre, soft, mild, no whole nuts, seeds or skins (UCLH ileostomy diet leaflet).
   Numbers were added up once from the USDA list by Claude; the "src" of each part is the USDA name. */
const SNACKS = [{"id":"yog","name":"Greek yogurt with protein powder","how":"Stir ¼ scoop protein powder into ½ cup Greek yogurt.","parts":[{"name":"Greek yogurt, plain 2%","portion":"½ cup","cal":82.5,"pro":11.2,"fat":2.2,"sod":38.4,"pot":159.3,"mg":12.4,"src":"Yogurt, Greek, plain, lowfat"},{"name":"Protein powder (whey)","portion":"¼ scoop","cal":28.2,"pro":6.3,"fat":0.1,"sod":12.5,"pot":40.0,"mg":15.6,"src":"Beverages, Protein powder whey based"}]},{"id":"tuna","name":"Tuna and mayo on crackers","how":"Mix ½ can tuna with 1 tbsp mayo. Spread on 6 soda crackers.","parts":[{"name":"Tuna, canned in water","portion":"½ can (57 g)","cal":49.0,"pro":11.1,"fat":0.5,"sod":140.8,"pot":102.0,"mg":13.1,"src":"Fish, tuna, light, canned in water, drained solids"},{"name":"Mayonnaise","portion":"1 tbsp","cal":93.8,"pro":0.1,"fat":10.3,"sod":87.6,"pot":2.8,"mg":0.1,"src":"Salad dressing, mayonnaise, regular"},{"name":"Soda crackers","portion":"6 crackers","cal":74.8,"pro":1.7,"fat":1.5,"sod":168.4,"pot":27.2,"mg":4.1,"src":"Crackers, saltines (includes oyster, soda, soup)"}]},{"id":"crk","name":"Soda crackers and cheddar","how":"6 soda crackers with a thumb-size piece of cheddar (28 g).","parts":[{"name":"Soda crackers","portion":"6 crackers","cal":74.8,"pro":1.7,"fat":1.5,"sod":168.4,"pot":27.2,"mg":4.1,"src":"Crackers, saltines (includes oyster, soda, soup)"},{"name":"Cheddar","portion":"1 thumb-size piece (28 g)","cal":113.1,"pro":6.4,"fat":9.3,"sod":182.8,"pot":21.3,"mg":7.6,"src":"Cheese, cheddar"}]},{"id":"cot","name":"Cottage cheese and peaches","how":"½ cup cottage cheese with ½ cup canned peaches.","parts":[{"name":"Cottage cheese","portion":"½ cup","cal":102.9,"pro":11.7,"fat":4.5,"sod":382.2,"pot":109.2,"mg":8.4,"src":"Cheese, cottage, creamed, large or small curd"},{"name":"Canned peaches","portion":"½ cup","cal":67.5,"pro":0.6,"fat":0.0,"sod":6.2,"pot":121.2,"mg":6.2,"src":"Peaches, canned, light syrup pack, solids and liquids"}]},{"id":"pbt","name":"Toast with peanut butter","how":"1 slice white toast with 1 tbsp smooth peanut butter.","parts":[{"name":"White toast","portion":"1 slice","cal":72.5,"pro":2.2,"fat":1.0,"sod":134.2,"pot":32.8,"mg":6.5,"src":"Bread, white, commercially prepared, toasted"},{"name":"Smooth peanut butter","portion":"1 tbsp","cal":95.7,"pro":3.6,"fat":8.2,"sod":68.2,"pot":89.3,"mg":26.9,"src":"Peanut butter, smooth style, with salt"}]},{"id":"pbb","name":"Banana with peanut butter","how":"1 small banana with 1 tbsp smooth peanut butter.","parts":[{"name":"Banana","portion":"1 small","cal":89.9,"pro":1.1,"fat":0.3,"sod":1.0,"pot":361.6,"mg":27.3,"src":"Bananas, raw"},{"name":"Smooth peanut butter","portion":"1 tbsp","cal":95.7,"pro":3.6,"fat":8.2,"sod":68.2,"pot":89.3,"mg":26.9,"src":"Peanut butter, smooth style, with salt"}]},{"id":"egg","name":"Egg and buttered toast","how":"1 hard-boiled egg and 1 slice white toast with 1 tsp butter.","parts":[{"name":"Hard-boiled egg","portion":"1 large","cal":77.5,"pro":6.3,"fat":5.3,"sod":62.0,"pot":63.0,"mg":5.0,"src":"Egg, whole, cooked, hard-boiled"},{"name":"White toast","portion":"1 slice","cal":72.5,"pro":2.2,"fat":1.0,"sod":134.2,"pot":32.8,"mg":6.5,"src":"Bread, white, commercially prepared, toasted"},{"name":"Butter","portion":"1 tsp","cal":33.7,"pro":0.0,"fat":3.8,"sod":30.2,"pot":1.1,"mg":0.1,"src":"Butter, salted"}]},{"id":"cmk","name":"Glass of chocolate milk","how":"1 cup (250 ml) of chocolate milk.","parts":[{"name":"Chocolate milk, 2%","portion":"1 cup","cal":190.0,"pro":7.5,"fat":4.8,"sod":165.0,"pot":422.5,"mg":35.0,"src":"Milk, chocolate, fluid, commercial, reduced fat, with added vitamin A and vitamin D"}]},{"id":"bag","name":"Half a bagel with cream cheese","how":"½ plain bagel, toasted, with 1 tbsp cream cheese.","parts":[{"name":"Plain bagel, toasted","portion":"½ bagel","cal":143.5,"pro":5.6,"fat":0.7,"sod":228.5,"pot":58.0,"mg":12.0,"src":"Bagels, plain, enriched, with calcium propionate (includes onion, poppy, sesame), toasted"},{"name":"Cream cheese","portion":"1 tbsp","cal":50.8,"pro":0.9,"fat":5.0,"sod":45.5,"pot":19.1,"mg":1.3,"src":"Cheese, cream"}]},{"id":"qsd","name":"Warm cheese quesadilla","how":"Sprinkle ¼ cup grated cheddar (28 g) on half a small flour tortilla, fold, and microwave about 30 seconds until the cheese melts.","parts":[{"name":"Flour tortilla","portion":"1 small (6 inch)","cal":145.5,"pro":3.9,"fat":3.7,"sod":363.6,"pot":65.2,"mg":10.3,"src":"Tortillas, ready-to-bake or -fry, flour, shelf stable"},{"name":"Cheddar","portion":"1 thumb-size piece (28 g)","cal":113.1,"pro":6.4,"fat":9.3,"sod":182.8,"pot":21.3,"mg":7.6,"src":"Cheese, cheddar"}]},{"id":"shk","name":"Protein shake with milk","how":"Shake 1 scoop protein powder into 1 cup of 2% milk.","parts":[{"name":"Protein powder (whey)","portion":"1 scoop","cal":112.6,"pro":25.0,"fat":0.5,"sod":49.9,"pot":160.0,"mg":62.4,"src":"Beverages, Protein powder whey based"},{"name":"Milk, 2%","portion":"1 cup","cal":122.0,"pro":8.1,"fat":4.8,"sod":114.7,"pot":341.6,"mg":26.8,"src":"Milk, reduced fat, fluid, 2% milkfat, with added vitamin A and vitamin D"}]}];
function snackList() {
  const L = SNACKS.map(x => ({ ...x, cal: x.parts.reduce((a, p) => a + p.cal, 0), pro: x.parts.reduce((a, p) => a + p.pro, 0), fat: x.parts.reduce((a, p) => a + (p.fat || 0), 0), sod: x.parts.reduce((a, p) => a + (p.sod || 0), 0), pot: x.parts.reduce((a, p) => a + (p.pot || 0), 0), mg: x.parts.reduce((a, p) => a + (p.mg || 0), 0) }));
  // energy balls only when the person has their own on the menu, using their numbers
  const eb = menuFoods().find(f => /energy (ball|bite)/i.test(f.name) && !f.kind);
  if (eb) L.push({ id: 'ebl', name: `2 ${eb.name.toLowerCase().replace(/s$/, '')}s`, how: `2 of your ${eb.name.toLowerCase().replace(/s$/, '')}s, from your menu.`, parts: [], cal: eb.cal * 2, pro: eb.pro * 2, fat: eb.fat != null ? eb.fat * 2 : undefined, est: !!eb.est });
  return L.filter(x => !(S.snackOff || {})[x.id]);
}
let snackShift = 0;
function snackPicks(tg, t) {
  const b = behindBy(tg, t), wc = b ? 0.5 + b.cal : 1, wp = b ? 0.5 + b.pro : 1, tc = tg ? tg.cal : 2000, tp = tg ? tg.pro : 75;
  const had = new Set(entriesOn(todayStr()).map(e => e.foodId));
  const L = snackList().map(x => [(x.cal / tc) * wc + (x.pro / tp) * wp - (had.has('snack:' + x.id) ? 1 : 0), x]).sort((p, q) => q[0] - p[0]).map(x => x[1]);
  if (!L.length) return [];
  const k = (snackShift * 3) % L.length; return L.slice(k).concat(L.slice(0, k)).slice(0, 3);
}
function logSnack(id, again) {
  const x = snackList().find(y => y.id === id); if (!x) return;
  if (again !== true && lastQuick && lastQuick.id === 'snack:' + id && Date.now() - lastQuick.at < 3 * 60000 && S.log.some(y => y.id === lastQuick.eid && y.date === day)) {
    const was = lastQuick.eid; return toast(`${x.name} is already on ${day === todayStr() ? 'today' : 'this day'}. You added it ${agoText(lastQuick.at)}. Add another?`, null, () => logSnack(id, true), 'Add another', [['Change it', () => entrySheet(was)]]); }
  const e = { id: uid(), date: day, time: defTime(), foodId: 'snack:' + x.id, name: x.name, portion: x.parts.length ? x.parts.map(p => `${p.portion} ${p.name.toLowerCase()}`).join(' + ') : '2', mult: 1, cal: x.cal, pro: x.pro, est: !!x.est, notes: [] };
  if (x.fat != null) e.fat = x.fat; if (x.parts.length) { e.sod = x.sod; e.pot = x.pot; if (x.parts.every(p => p.mg != null)) e.mg = x.mg; }
  S.log.push(e); save(); lastQuick = { id: 'snack:' + id, eid: e.id, at: Date.now() }; render();
  toast(`Added ${x.name} at ${time12(e.time)}.${bigNote(e.cal, e.date)}`, () => { S.log = S.log.filter(y => y.id !== e.id); save(); render(); }, () => entrySheet(e.id), 'Change');
}
const snackCard = x => `<button data-snack="${x.id}"><b>${esc(x.name)}</b><small>${esc(x.how)}</small><span><em class="ec">${x.est ? '~' : ''}${fmt(x.cal)} cal</em> · <em class="ep">${fmt(x.pro)} g protein</em></span></button>`;
function boostRow(tg, t) {
  const none = !entriesOn(todayStr()).length; // nothing logged yet: still offered, since that's the day it's for
  const picks = snackPicks(tg, t); if (!picks.length) return '';
  const b = behindBy(tg, t), man = S.boostManual && S.boostManual.day === todayStr() ? S.boostManual.open : null;
  const open = man ?? !!b;
  if (!open) return `<div class="bst"><div class="bh"><span role="heading" aria-level="2">Need a quick boost?</span><button data-a="boostShow" aria-expanded="false">Open<span aria-hidden="true"> ⌄</span></button></div></div>`;
  return `<div class="bst"><div class="bh"><span role="heading" aria-level="2">Need a quick boost?</span><button data-a="boostHide" aria-expanded="true">Close<span aria-hidden="true"> ⌃</span></button></div>
    <p class="note" style="margin:2px 0 0">${b && none ? 'Nothing yet today. Something small counts. ' : b ? `You're a bit behind on ${b.which} for this time of day. ` : ''}Quick snacks, a normal snack size. Tap one to add it.</p>
    <div class="bc snk">${picks.map(snackCard).join('')}</div>
    <div class="center" style="display:flex;justify-content:center;gap:18px;flex-wrap:wrap"><button class="lk" data-a="snackMore" style="font-size:calc(var(--u)*14)">Show 3 others</button><button class="lk" data-a="snackAll" style="font-size:calc(var(--u)*14)">All snack ideas</button></div></div>`;
}
function snackSheet() {
  const all = SNACKS.map(x => x.id).concat(menuFoods().some(f => /energy (ball|bite)/i.test(f.name)) ? ['ebl'] : []);
  const off = () => S.snackOff || {};
  const draw = () => { const L = snackList(), hid = all.filter(id => off()[id]);
    return L.map(x => `<div class="snr">${snackCard(x)}<button class="lk" data-soff="${x.id}" style="font-size:calc(var(--u)*13);color:var(--mut)">Don't suggest</button></div>`).join('')
      + (hid.length ? `<p class="note" style="margin:14px 2px 4px">Not suggested: ${hid.map(id => { const x = SNACKS.find(y => y.id === id); return `<button class="lk" data-son="${id}" style="font-size:calc(var(--u)*13);min-height:36px;padding:0 4px">${esc(x ? x.name : 'Energy balls')}</button>`; }).join('')}</p>` : ''); };
  openSheet(`<h2>Snack ideas</h2><p class="sub">Each one is worked out for a normal snack size, from the USDA food list. They're picked to be gentle: low in fibre, soft and mild, with no whole nuts, seeds or skins. Tap one to add it to today.</p><div id="snl" class="bc snk">${draw()}</div>
    <p class="note">Why these foods: <a class="lk" href="${NSH_BOWEL}" target="_blank" rel="noopener" style="padding:0;min-height:auto;font-size:inherit">Nova Scotia Health, nutrition after bowel surgery</a>. No deli meats, raw or runny eggs, or soft cheeses, following <a class="lk" href="${ACS_SAFE}" target="_blank" rel="noopener" style="padding:0;min-height:auto;font-size:inherit">Health Canada's food safety advice for a weakened immune system</a>.</p><div class="stick"><button class="go" id="snd">Done</button></div>`, sh => {
    $('#snl', sh).onclick = ev => { const o = ev.target.closest('[data-soff]'), n = ev.target.closest('[data-son]'), k = ev.target.closest('[data-snack]');
      if (o || n) { S.snackOff = S.snackOff || {}; if (o) S.snackOff[o.dataset.soff] = 1; else delete S.snackOff[n.dataset.son]; save(); $('#snl', sh).innerHTML = draw(); render(); return; }
      if (k) { closeSheet(); logSnack(k.dataset.snack); } };
    $('#snd', sh).onclick = closeSheet;
  });
}
function boostSheet() {
  const menu = menuFoods().filter(f => !f.kind && (f.boost || BOOST_GROUPS.includes(groupOf(f)))).sort((a, b) => GROUPS.indexOf(groupOf(a)) - GROUPS.indexOf(groupOf(b)) || a.name.localeCompare(b.name));
  const st = f => f.boost ? 'pin' : f.boostUntil && f.boostUntil >= todayStr() ? 'week' : f.noBoost ? 'no' : 'auto';
  const draw = () => menu.map(f => `<div class="bsr"><span>${esc(f.name)}<small>${tileNums(f)}${st(f) === 'week' ? ` · until ${esc(shortDate(f.boostUntil))}` : ''}</small></span><div class="seg sm" data-id="${f.id}">${[['auto', 'App picks'], ['week', 'This week'], ['pin', 'Always'], ['no', 'Never']].map(([v, l]) => `<button data-v="${v}" aria-pressed="${st(f) === v}">${l}</button>`).join('')}</div></div>`).join('');
  openSheet(`<h2>Quick boost foods</h2><p class="sub">Quick boost suggests 3 foods that need no cooking. It isn't random: it picks the ones that give the most calories and protein, leaning toward whichever you're behind on. Meals and add-ons are left out.</p><p class="note" style="margin:0 0 8px"><b>App picks:</b> it may or may not show up. <b>This week:</b> for something you have on hand right now, like energy balls. It's always one of the 3 for 7 days, then goes back to App picks. <b>Always:</b> always one of the 3. <b>Never:</b> never suggested.</p><div id="bsl">${draw()}</div><div class="stick"><button class="go" id="bsd">Done</button></div>`, sh => {
    sh.querySelector('#bsl').onclick = e => { const btn = e.target.closest('[data-v]'); if (!btn) return; const f = food(btn.parentElement.dataset.id), v = btn.dataset.v;
      const keeps = x => x.boost || (x.boostUntil && x.boostUntil >= todayStr());
      if ((v === 'pin' || v === 'week') && !keeps(f) && S.foods.filter(x => keeps(x) && !x.once && !x.removed).length >= 3) { toast('Up to 3 foods can be on Always or This week. Set one back to App picks first.'); return; }
      f.boost = v === 'pin'; f.noBoost = v === 'no'; if (v === 'week') f.boostUntil = addDays(todayStr(), 7); else delete f.boostUntil; save(); sh.querySelector('#bsl').innerHTML = draw(); render(); };
    sh.querySelector('#bsd').onclick = closeSheet;
  });
}

/* ---------- plainer names for the food list (the full USDA name stays as the source) ---------- */
const NICE = {'Applesauce, canned, unsweetened, without added ascorbic acid (includes USDA commodity)': 'Applesauce, unsweetened', 'Squash, winter, butternut, cooked, baked, without salt': 'Butternut squash, cooked', 'Squash, summer, zucchini, includes skin, cooked, boiled, drained, without salt': 'Zucchini, cooked', 'Potatoes, boiled, cooked without skin, flesh, without salt': 'Potato, boiled, no skin', 'KEEBLER, TOWN HOUSE, FLIPSIDES, Pretzel Crackers, Original': 'Pretzel crackers', 
  "Chickpeas (garbanzo beans, bengal gram), mature seeds, canned, drained, rinsed in tap water": "Chickpeas, canned",
  "Salad dressing, ranch dressing, regular": "Ranch dressing",
  "Salad dressing, italian dressing, commercial, regular": "Italian dressing",
  "Oil, olive, salad or cooking": "Olive oil",
  "Croutons, plain": "Croutons",
  "Cheese, parmesan, grated": "Parmesan, grated",
  "Seeds, sunflower seed kernels, dry roasted, with salt added": "Sunflower seeds",
  "Sausage, turkey, breakfast links, mild": "Breakfast sausage",
  "Potatoes, hash brown, frozen, plain, prepared, pan fried in canola oil": "Hash browns",
  "Mushrooms, white, cooked, boiled, drained, without salt": "Mushrooms, cooked",
  "Bread, whole-wheat, commercially prepared, toasted": "Whole wheat toast",
  "Bread, white, commercially prepared, toasted": "White toast",
  "Beverages, Protein powder whey based": "Whey protein powder",
  "Beverages, Protein powder soy based": "Soy protein powder",
  "Lettuce, cos or romaine, raw": "Romaine lettuce",
  "Cheese, brie": "Brie",
  "Pepperoni, beef and pork, sliced": "Pepperoni",
  "Pork, cured, bacon, cooked, baked": "Bacon",
  "Onions, raw": "Onion",
  "Olives, ripe, canned (small-extra large)": "Black olives",
  "Cheese, mozzarella, low moisture, part-skim, shredded": "Mozzarella, shredded",
  "Pizza, cheese topping, regular crust, frozen, cooked": "Pizza, cheese (frozen)",
  "Yogurt, vanilla, low fat, 11 grams protein per 8 ounce": "Vanilla yogurt",
  "Blueberries, raw": "Blueberries",
  "Raspberries, raw": "Raspberries",
  "Cereals ready-to-eat, granola, homemade": "Granola",
  "Seeds, chia seeds, dried": "Chia seeds",
  "Yogurt, Greek, plain, whole milk": "Greek yogurt, plain",
  "Sauce, pasta, spaghetti/marinara, ready-to-serve": "Marinara sauce",
  "Sauce, pesto, ready-to-serve, refrigerated": "Pesto",
  "Sauce, cheese, ready-to-serve": "Cheese sauce",
  "Rice, brown, long-grain, cooked": "Brown rice, cooked",
  "Fish, salmon, Atlantic, farmed, cooked, dry heat": "Salmon, cooked",
  "Tofu, firm, prepared with calcium sulfate and magnesium chloride (nigari)": "Tofu, firm",
  "Edamame, frozen, prepared": "Edamame",
  "Corn, sweet, yellow, frozen, kernels cut off cob, boiled, drained, without salt": "Corn",
  "Soy sauce made from soy and wheat (shoyu)": "Soy sauce",
  "Sauce, teriyaki, ready-to-serve": "Teriyaki sauce",
  "Avocados, raw, all commercial varieties": "Avocado",
  "Bread, white, commercially prepared (includes soft bread crumbs)": "White bread",
  "Ham, sliced, regular (approximately 11% fat)": "Ham, sliced",
  "Turkey breast, sliced, prepackaged": "Turkey, sliced",
  "Cheese, cheddar, sharp, sliced": "Cheddar slice",
  "Lettuce, iceberg (includes crisphead types), raw": "Lettuce",
  "Tomatoes, red, ripe, raw, year round average": "Tomato",
  "Cucumber, with peel, raw": "Cucumber",
  "Mustard, prepared, yellow": "Mustard",
  "Taco shells, baked": "Taco shells, hard",
  "Refried beans, canned, traditional style (includes USDA commodity)": "Refried beans",
  "Pork, fresh, loin, center loin (chops), bone-in, separable lean only, cooked, broiled": "Pork chop",
  "Beef, top sirloin, steak, separable lean and fat, trimmed to 1/8\" fat, choice, cooked, broiled": "Steak, sirloin",
  "Beef, ground, 85% lean meat / 15% fat, patty, cooked, broiled": "Hamburger patty",
  "Potatoes, baked, flesh and skin, without salt": "Baked potato",
  "Rolls, hamburger or hotdog, plain": "Bun or roll",
  "Broccoli, cooked, boiled, drained, without salt": "Broccoli",
  "Carrots, cooked, boiled, drained, without salt": "Carrots, cooked",
  "Peas, green, frozen, cooked, boiled, drained, without salt": "Peas",
  "Beans, snap, green, cooked, boiled, drained, without salt": "Green beans",
  "Gravy, meat or poultry, low sodium, prepared": "Gravy",
  "Sauce, barbecue": "BBQ sauce",
  "Cereals, oats, regular and quick, not fortified, dry": "Oats, dry",
  "Oil, olive, salad or cooking": "Olive oil",
  "Peppers, sweet, red, raw": "Red pepper",
  "Mushrooms, white, raw": "Mushrooms",
  "Mangos, raw": "Mango", "Strawberries, frozen, unsweetened": "Strawberries, frozen", "Melons, cantaloupe, raw": "Cantaloupe", "Cinnamon buns, frosted (includes honey buns)": "Cinnamon roll, frosted", "Croissants, butter": "Croissant", "Bread, white, commercially prepared, toasted": "Toast, white", "Snacks, rice cakes, brown rice, plain, unsalted": "Rice cake, plain",
  "Fast Food, Pizza Chain, 14\" pizza, cheese topping, regular crust": "Pizza, cheese (takeout)",
  "Fast Food, Pizza Chain, 14\" pizza, pepperoni topping, regular crust": "Pizza, pepperoni (takeout)",
  "Lasagna with meat sauce, frozen, prepared": "Lasagna with meat sauce",
  "Macaroni and cheese, dry mix, prepared with 2% milk and 80% stick margarine from dry mix": "Mac and cheese (boxed, made up)",
  "Chili con carne with beans, canned entree": "Chili with beans",
  "Fast foods, burrito, with beans and beef": "Burrito, beef and bean",
  "Fast foods, quesadilla, with chicken": "Chicken quesadilla",
  "Fish, tuna salad": "Tuna salad",
  "Beef stew, canned entree": "Beef stew",
  "Restaurant, Chinese, fried rice, without meat": "Fried rice (takeout, no meat)",
  "Soup, chicken noodle, canned, prepared with equal volume water": "Chicken noodle soup (canned)",
  "Pasta, cooked, enriched, with added salt": "Pasta, cooked",
  "Potatoes, mashed, home-prepared, whole milk and margarine added": "Mashed potatoes",
  "Potato salad, home-prepared": "Potato salad",
  "Beef, ground, 85% lean meat / 15% fat, crumbles, cooked, pan-browned": "Ground beef, lean, cooked",
  "Ground turkey, cooked": "Ground turkey, cooked",
  "Meatballs, frozen, Italian style": "Meatballs (frozen, Italian)",
  "Chicken, broilers or fryers, thigh, meat only, cooked, roasted": "Chicken thigh, roasted",
  "Bagels, plain, enriched, with calcium propionate (includes onion, poppy, sesame)": "Bagel, plain",
  "English muffins, plain, enriched, with ca prop (includes sourdough)": "English muffin",
  "Tortillas, ready-to-bake or -fry, flour, refrigerated": "Flour tortilla",
  "Snacks, granola bars, soft, uncoated, plain": "Granola bar, soft",
  "Snacks, trail mix, regular": "Trail mix",
  "Nuts, mixed nuts, dry roasted, with peanuts, without salt added": "Mixed nuts",
  "Snacks, popcorn, oil-popped, microwave, regular flavor, no trans fat": "Microwave popcorn",
  "Crackers, wheat, regular": "Wheat crackers",
  "Ice creams, vanilla": "Ice cream, vanilla",
  "Puddings, chocolate, ready-to-eat": "Chocolate pudding cup",
  "Chicken, broilers or fryers, meat only, roasted": "Chicken, cooked (white and dark meat)",
  "Cheese, mozzarella, whole milk": "Mozzarella",
  "Sauce, salsa, ready-to-serve": "Salsa",
  "Cream, sour, cultured": "Sour cream",
  "Cheese, cream": "Cream cheese",
  "Hummus, commercial": "Hummus",
  "Cheese, parmesan, grated": "Parmesan, grated",
  "Catsup": "Ketchup",
  "Salad dressing, mayonnaise, regular": "Mayonnaise",
  'Egg, whole, raw, fresh': 'Egg, whole', 'Egg, yolk, raw, fresh': 'Egg yolk', 'Egg, white, raw, fresh': 'Egg white',
  'Egg, whole, cooked, hard-boiled': 'Egg, hard-boiled', 'Egg, whole, cooked, fried': 'Egg, fried', 'Egg, whole, cooked, scrambled': 'Egg, scrambled',
  'Egg, whole, cooked, poached': 'Egg, poached', 'Egg, whole, cooked, omelet': 'Omelette (egg only)',
  'Bananas, raw': 'Banana', 'Apples, raw, with skin': 'Apple', 'Apples, raw, without skin': 'Apple, peeled', 'Oranges, raw, all commercial varieties': 'Orange',
  'Pears, raw': 'Pear', 'Peaches, yellow, raw': 'Peach', 'Blueberries, raw': 'Blueberries', 'Strawberries, raw': 'Strawberries', 'Raspberries, raw': 'Raspberries',
  'Blueberries, frozen, unsweetened': 'Blueberries, frozen', 'Strawberries, frozen, unsweetened': 'Strawberries, frozen', 'Raspberries, frozen, unsweetened': 'Raspberries, frozen',
  'Avocados, raw, all commercial varieties': 'Avocado', 'Grapes, red or green (European type, such as Thompson seedless), raw': 'Grapes',
  'Kiwifruit, green, raw': 'Kiwi', 'Mangos, raw': 'Mango', 'Pineapple, raw, all varieties': 'Pineapple', 'Watermelon, raw': 'Watermelon',
  'Spinach, raw': 'Spinach', 'Carrots, raw': 'Carrots', 'Carrots, baby, raw': 'Baby carrots', 'Broccoli, raw': 'Broccoli', 'Cucumber, with peel, raw': 'Cucumber',
  'Milk, whole, 3.25% milkfat, with added vitamin D': 'Milk, whole (3.25%)', 'Milk, reduced fat, fluid, 2% milkfat, with added vitamin A and vitamin D': 'Milk, 2%',
  'Milk, lowfat, fluid, 1% milkfat, with added vitamin A and vitamin D': 'Milk, 1%', 'Milk, nonfat, fluid, with added vitamin A and vitamin D (fat free or skim)': 'Milk, skim',
  'Butter, salted': 'Butter', 'Butter, without salt': 'Butter, unsalted', 'Cheese, cheddar': 'Cheddar cheese', 'Cheese, cream': 'Cream cheese', 'Cheese, feta': 'Feta cheese',
  'Cheese, mozzarella, whole milk': 'Mozzarella cheese', 'Cheese, parmesan, grated': 'Parmesan, grated', 'Cheese, swiss': 'Swiss cheese',
  'Cheese, cottage, creamed, large or small curd': 'Cottage cheese', 'Cheese, cottage, lowfat, 2% milkfat': 'Cottage cheese, 2%', 'Cheese, cottage, lowfat, 1% milkfat': 'Cottage cheese, 1%',
  'Cream, sour, cultured': 'Sour cream', 'Cream, fluid, half and half': 'Half and half cream', 'Cream, fluid, heavy whipping': 'Whipping cream',
  'Yogurt, Greek, plain, nonfat': 'Greek yogurt, plain, 0%', 'Yogurt, Greek, plain, lowfat': 'Greek yogurt, plain, low fat', 'Yogurt, Greek, plain, whole milk': 'Greek yogurt, plain, whole milk',
  'Peanut butter, smooth style, with salt': 'Peanut butter, smooth', 'Peanut butter, chunk style, with salt': 'Peanut butter, crunchy',
  'Nuts, almond butter, plain, with salt added': 'Almond butter', 'Nuts, almonds': 'Almonds', 'Nuts, walnuts, english': 'Walnuts', 'Nuts, cashew nuts, raw': 'Cashews',
  'Syrups, maple': 'Maple syrup', 'Honey': 'Honey', 'Sugars, granulated': 'Sugar, white', 'Sugars, brown': 'Sugar, brown', 'Oil, olive, salad or cooking': 'Olive oil',
  'Oats': 'Oats, dry', 'Rice, white, long-grain, regular, cooked, enriched, with salt': 'White rice, cooked', 'Rice, brown, long-grain, cooked': 'Brown rice, cooked',
  'Bread, white, commercially prepared (includes soft bread crumbs)': 'Bread, white', 'Bread, whole-wheat, commercially prepared': 'Bread, whole wheat',
  'Bread, white, commercially prepared, toasted': 'Toast, white', 'Bread, whole-wheat, commercially prepared, toasted': 'Toast, whole wheat',
  'Potatoes, baked, flesh and skin, with salt': 'Baked potato', 'Sweet potato, cooked, baked in skin, flesh, with salt': 'Sweet potato, baked',
  'Chicken, broilers or fryers, breast, meat only, cooked, roasted': 'Chicken breast, roasted', 'Fish, tuna, light, canned in water, drained solids': 'Tuna, canned in water',
  'Fish, salmon, Atlantic, farmed, cooked, dry heat': 'Salmon, cooked', 'Hummus, commercial': 'Hummus', 'Tofu, firm, prepared with calcium sulfate and magnesium chloride (nigari)': 'Tofu, firm',
  'Chickpeas (garbanzo beans, bengal gram), mature seeds, canned, drained solids': 'Chickpeas, canned',
  'Beverages, water, tap, drinking': 'Water', 'Beverages, almond milk, unsweetened, shelf stable': 'Almond milk, unsweetened', 'Orange juice, chilled, includes from concentrate': 'Orange juice',
  'Seeds, chia seeds, dried': 'Chia seeds', 'Seeds, hemp seed, hulled': 'Hemp hearts', 'Seeds, flaxseed': 'Flaxseed', 'Kale, raw': 'Kale'
};
const DROP = /^(fresh|without salt|enriched|unenriched|all commercial varieties|all varieties|regular|commercial|commercially prepared|unprepared|mature seeds|fluid|NFS|includes USDA commodity|ready-to-eat|with added vitamin A and vitamin D|with added vitamin D)$/i;
const MEATY = /^(beef|pork|lamb|veal|chicken|turkey|duck|goose|game meat|fish|crustaceans|mollusks|bacon|sausage|ham)\b/i;
const KEEPCAPS = /^(USDA|US|USA|BBQ|KFC|VPP|NFS|II)$/;
const caps = w => w === w.toUpperCase() && w.replace(/[^A-Z]/g, '').length >= 3 && !KEEPCAPS.test(w.replace(/[^A-Z]/g, '')) ? w.charAt(0) + w.slice(1).toLowerCase() : w;
function plainName(n) {
  if (NICE[n]) return NICE[n];
  let parts = n.split(', ').map(x => x.trim()).filter(Boolean);
  const meaty = MEATY.test(n);
  if (parts.length > 1 && /^(Beverages|Candies|Snacks|Nuts|Fish|Cereals ready-to-eat|Cereals|Leavening agents|Spices|Sweeteners)$/i.test(parts[0])) parts.shift();
  // A (2026-12-15): soft drinks read the way people in Canada say it: "Pop, cola" rather than "Carbonated, cola"
  if (parts.length > 1 && /^carbonated( beverage)?$/i.test(parts[0])) parts[0] = 'Pop';
  // "Fast foods, egg, scrambled" reads as "Egg, scrambled (fast food)"
  let tail = ''; if (parts.length > 1 && /^(Fast foods|Restaurant)$/i.test(parts[0])) { tail = parts[0].toLowerCase() === 'restaurant' ? ' (restaurant)' : ' (fast food)'; parts.shift(); }
  parts = parts.filter((x, i) => i === 0 || !(DROP.test(x) || (!meaty && /^raw$/i.test(x))));
  let out = parts.join(', ').split(' ').map(caps).join(' ') + tail;
  return out.charAt(0).toUpperCase() + out.slice(1);
}

// older list foods kept the long USDA name: give them the plain one, in the menu and in logged entries
(() => { let ch = false; const fix = (e, nm, old) => { if (e.name === old) { e.name = nm; ch = true; } };
  S.foods.filter(f => f.src === 'usda' && (f.name === f.srcName || f.name === 'Egg, whole (raw)')).forEach(f => { const nm = plainName(f.srcName), old = f.name; if (nm === old) return;
    f.name = nm; f.source = `USDA food list (Standard Reference, Release 28), listed there as "${f.srcName}"`; ch = true;
    S.log.forEach(e => { if (e.foodId === f.id) fix(e, nm, old); (e.parts || []).forEach(p => p.foodId === f.id && fix(p, nm, old)); }); });
  if (ch) save(); })();

/* ---------- meal builders: rows of choices, last time's choices already ticked ---------- */
// a default is 'own:Name' (one of your own foods; a trailing * matches the start of the name),
// or [USDA name, everyday amount, grams], or a plain USDA name (uses the list's first amount)
const BUILDERS = {
  smoothie: { name: 'Smoothie', what: 'smoothie', slots: [['fruit', 'Fruit or veg'], ['liquid', 'Liquid'], ['protein', 'Protein powder'], ['extras', 'Extras']], defaults: {
    fruit: ['own:Banana', ['Blueberries, frozen, unsweetened', '1 cup frozen', 155], ['Strawberries, frozen, unsweetened', '1 cup frozen', 149], ['Mangos, raw', '1 cup frozen pieces', 165], 'Spinach, raw'],
    liquid: ['Milk, reduced fat, fluid, 2% milkfat, with added vitamin A and vitamin D', { b: 'oat' }, 'Beverages, almond milk, unsweetened, shelf stable', 'Orange juice, chilled, includes from concentrate', 'Beverages, water, tap, drinking'],
    protein: ['own:Good Protein*', { b: 'gp' }, ['Beverages, Protein powder whey based', '1 scoop (⅓ cup)', 32], ['Beverages, Protein powder soy based', '1 scoop', 45]],
    extras: ['own:PC lactose-free Greek yogurt', ['Yogurt, Greek, plain, lowfat', '⅓ cup', 76], 'own:Kirkland almond butter', 'own:Maple syrup', ['Syrups, maple', '1 tbsp', 20], ['Cereals, oats, regular and quick, not fortified, dry', '¼ cup dry oats', 20], ['Peanut butter, smooth style, with salt', '1 tbsp', 16]] } },
  pasta: { name: 'Pasta bowl', what: 'bowl', slots: [['base', 'Pasta'], ['protein', 'Protein'], ['sauce', 'Sauce'], ['veg', 'Veg'], ['extras', 'On top']], defaults: {
    base: [['Pasta, cooked, enriched, with added salt', '1 cup cooked', 124]],
    protein: [['Beef, ground, 85% lean meat / 15% fat, crumbles, cooked, pan-browned', '85 g', 85], ['Meatballs, frozen, Italian style', '3 meatballs', 56], ['Chicken, broilers or fryers, breast, meat only, cooked, roasted', '85 g', 85], ['Ground turkey, cooked', '85 g', 85]],
    sauce: [['Sauce, pasta, spaghetti/marinara, ready-to-serve', '½ cup', 132], ['Sauce, pesto, ready-to-serve, refrigerated', '2 tbsp', 32], ['Sauce, cheese, ready-to-serve', '¼ cup', 63]],
    veg: [['Spinach, raw', '1 cup', 30], ['Broccoli, cooked, boiled, drained, without salt', '½ cup', 78], ['Mushrooms, white, raw', '½ cup', 35], ['Peppers, sweet, red, raw', '½ cup', 75]],
    extras: [['Cheese, parmesan, grated', '1 tbsp', 5], 'own:Shredded cheese', ['Oil, olive, salad or cooking', '1 tsp', 4.5]] } },
  rice: { name: 'Rice bowl', what: 'bowl', slots: [['base', 'Rice'], ['protein', 'Protein'], ['veg', 'Veg'], ['extras', 'Sauce and toppings']], defaults: {
    base: [['Rice, white, long-grain, regular, cooked, enriched, with salt', '1 cup', 158], ['Rice, brown, long-grain, cooked', '1 cup', 202]],
    protein: [['Chicken, broilers or fryers, breast, meat only, cooked, roasted', '85 g', 85], ['Beef, ground, 85% lean meat / 15% fat, crumbles, cooked, pan-browned', '85 g', 85], ['Fish, salmon, Atlantic, farmed, cooked, dry heat', '85 g', 85], ['Tofu, firm, prepared with calcium sulfate and magnesium chloride (nigari)', '½ cup', 126], ['Egg, whole, cooked, scrambled', '1 egg', 61]],
    veg: [['Broccoli, cooked, boiled, drained, without salt', '½ cup', 78], ['Peppers, sweet, red, raw', '½ cup', 75], ['Edamame, frozen, prepared', '½ cup', 78], ['Corn, sweet, yellow, frozen, kernels cut off cob, boiled, drained, without salt', '½ cup', 82]],
    extras: [['Soy sauce made from soy and wheat (shoyu)', '1 tbsp', 16], ['Sauce, teriyaki, ready-to-serve', '1 tbsp', 18], ['Sauce, salsa, ready-to-serve', '2 tbsp', 36], ['Avocados, raw, all commercial varieties', '¼ avocado', 50], 'own:Shredded cheese'] } },
  sandwich: { name: 'Sandwich or wrap', what: 'sandwich', slots: [['base', 'Bread'], ['protein', 'Filling'], ['veg', 'Veg'], ['extras', 'Spreads']], defaults: {
    base: [['Bread, whole-wheat, commercially prepared, toasted', '2 slices', 50], ['Bread, white, commercially prepared (includes soft bread crumbs)', '2 slices', 58], ['Tortillas, ready-to-bake or -fry, flour, refrigerated', '1 tortilla', 48], ['Bagels, plain, enriched, with calcium propionate (includes onion, poppy, sesame)', '1 bagel', 99]],
    protein: ['own:Deli ham', ['Ham, sliced, regular (approximately 11% fat)', '2 slices', 56], ['Turkey breast, sliced, prepackaged', '3 slices', 45], ['Fish, tuna salad', '½ cup', 103], ['Chicken, broilers or fryers, breast, meat only, cooked, roasted', '85 g', 85], ['Cheese, cheddar, sharp, sliced', '1 slice', 21], ['Egg, whole, cooked, hard-boiled', '1 egg', 50]],
    veg: [['Lettuce, iceberg (includes crisphead types), raw', '½ cup shredded', 36], ['Tomatoes, red, ripe, raw, year round average', '2 slices', 40], ['Cucumber, with peel, raw', '¼ cup slices', 26]],
    extras: ['own:Hellmann*', ['Salad dressing, mayonnaise, regular', '1 tbsp', 13.8], ['Butter, salted', '1 tsp', 4.7], 'own:Becel*', ['Mustard, prepared, yellow', '1 tsp', 5]] } },
  tacos: { name: 'Tacos', what: 'taco meal', slots: [['base', 'Shells'], ['protein', 'Filling'], ['extras', 'Toppings']], defaults: {
    base: [['Taco shells, baked', '2 hard shells', 26], ['Tortillas, ready-to-bake or -fry, flour, refrigerated', '2 soft tortillas', 96]],
    protein: [['Beef, ground, 85% lean meat / 15% fat, crumbles, cooked, pan-browned', '85 g', 85], ['Chicken, broilers or fryers, breast, meat only, cooked, roasted', '85 g', 85], ['Refried beans, canned, traditional style (includes USDA commodity)', '½ cup', 119]],
    extras: ['own:Shredded cheese', ['Sauce, salsa, ready-to-serve', '2 tbsp', 36], ['Cream, sour, cultured', '2 tbsp', 24], 'own:Greek yogurt (as a topping)', 'own:Guacamole', ['Lettuce, iceberg (includes crisphead types), raw', '½ cup shredded', 36], ['Tomatoes, red, ripe, raw, year round average', '¼ cup chopped', 45]] } },
  plate: { name: 'Plate', what: 'plate', hint: 'A main, a side and a veg, like chicken, mashed potatoes and broccoli.', slots: [['protein', 'Main'], ['base', 'Side'], ['veg', 'Veg'], ['extras', 'Extras']], defaults: {
    protein: [['Chicken, broilers or fryers, breast, meat only, cooked, roasted', '1 piece (113 g)', 113], ['Pork, fresh, loin, center loin (chops), bone-in, separable lean only, cooked, broiled', '1 chop', 146], ['Fish, salmon, Atlantic, farmed, cooked, dry heat', '1 fillet piece (113 g)', 113], ['Beef, top sirloin, steak, separable lean and fat, trimmed to 1/8" fat, choice, cooked, broiled', '113 g', 113], ['Beef, ground, 85% lean meat / 15% fat, patty, cooked, broiled', '1 patty', 77]],
    base: [['Potatoes, mashed, home-prepared, whole milk and margarine added', '½ cup', 105], ['Potatoes, baked, flesh and skin, without salt', '1 medium', 173], ['Rice, white, long-grain, regular, cooked, enriched, with salt', '½ cup', 79], ['Pasta, cooked, enriched, with added salt', '½ cup', 62], ['Rolls, hamburger or hotdog, plain', '1 roll', 44]],
    veg: [['Broccoli, cooked, boiled, drained, without salt', '½ cup', 78], ['Carrots, cooked, boiled, drained, without salt', '½ cup', 78], ['Peas, green, frozen, cooked, boiled, drained, without salt', '½ cup', 80], ['Corn, sweet, yellow, frozen, kernels cut off cob, boiled, drained, without salt', '½ cup', 82], ['Beans, snap, green, cooked, boiled, drained, without salt', '½ cup', 62]],
    extras: [['Gravy, meat or poultry, low sodium, prepared', '¼ cup', 59], ['Butter, salted', '1 tsp', 4.7], 'own:Becel*', ['Sauce, barbecue', '1 tbsp', 17]] } },
  pizza: { name: 'Pizza', what: 'pizza', hint: 'Pick the slices, then what was on them.', slots: [['base', 'Pizza'], ['extras', 'Toppings (for all your slices)']], defaults: {
    base: [['Fast Food, Pizza Chain, 14" pizza, cheese topping, regular crust', '1 slice', 107], ['Pizza, cheese topping, regular crust, frozen, cooked', '1 slice (frozen pizza)', 81]],
    extras: [['Pepperoni, beef and pork, sliced', '6 slices', 12], ['Pork, cured, bacon, cooked, baked', '1 strip, crumbled', 8.1], ['Mushrooms, white, raw', '¼ cup', 18], ['Ham, sliced, regular (approximately 11% fat)', '1 slice, chopped', 28], ['Peppers, sweet, red, raw', '¼ cup', 37], ['Onions, raw', '2 tbsp', 20], ['Olives, ripe, canned (small-extra large)', '1 tbsp', 8.4], ['Cheese, mozzarella, low moisture, part-skim, shredded', 'extra ¼ cup cheese', 22]] } },
  parfait: { name: 'Yogurt parfait', what: 'parfait', slots: [['base', 'Yogurt'], ['fruit', 'Fruit'], ['extras', 'Crunch and extras']], defaults: {
    base: ['own:PC lactose-free Greek yogurt', ['Yogurt, Greek, plain, whole milk', '¾ cup', 170], ['Yogurt, vanilla, low fat, 11 grams protein per 8 ounce', '¾ cup', 170]],
    fruit: [['Blueberries, raw', '½ cup', 74], ['Strawberries, frozen, unsweetened', '½ cup', 75], ['Raspberries, raw', '½ cup', 62], 'own:Banana'],
    extras: [['Cereals ready-to-eat, granola, homemade', '¼ cup granola', 30], ['Honey', '1 tsp', 7], 'own:Maple syrup', ['Seeds, chia seeds, dried', '1 tbsp', 12], 'own:Kirkland almond butter', 'own:Good Protein*'] } },
  salad: { name: 'Salad', what: 'salad', hint: 'Greens, something for protein, veg, then dressing and toppings.', slots: [['base', 'Greens'], ['protein', 'Protein'], ['veg', 'Veg'], ['extras', 'Dressing and toppings']], defaults: {
    base: [['Lettuce, cos or romaine, raw', '2 cups', 94], ['Spinach, raw', '2 cups', 60]],
    protein: [['Chicken, broilers or fryers, breast, meat only, cooked, roasted', '85 g', 85], ['Egg, whole, cooked, hard-boiled', '1 egg', 50], ['Fish, tuna, light, canned in water, drained solids', '85 g drained (about ⅔ of a can)', 85], ['Chickpeas (garbanzo beans, bengal gram), mature seeds, canned, drained, rinsed in tap water', '½ cup', 76], ['Cheese, feta', '28 g', 28.4]],
    veg: [['Tomatoes, red, ripe, raw, year round average', '½ cup cherry tomatoes', 75], ['Cucumber, with peel, raw', '½ cup slices', 52], ['Peppers, sweet, red, raw', '¼ cup', 37], ['Avocados, raw, all commercial varieties', '¼ avocado', 50]],
    extras: [['Salad dressing, ranch dressing, regular', '2 tbsp', 30], ['Salad dressing, italian dressing, commercial, regular', '2 tbsp', 29.4], ['Oil, olive, salad or cooking', '1 tbsp', 13.5], ['Croutons, plain', '½ cup', 15], ['Cheese, parmesan, grated', '1 tbsp', 5], ['Seeds, sunflower seed kernels, dry roasted, with salt added', '1 tbsp', 8]] } },
  eggs: { name: 'Eggs', what: 'plate', hint: 'How the eggs were cooked, then anything with them.', slots: [['base', 'Eggs'], ['protein', 'On the side'], ['veg', 'Veg'], ['extras', 'Toast and extras']], defaults: {
    base: [['Egg, whole, cooked, scrambled', '2 eggs, scrambled', 122], ['Egg, whole, cooked, fried', '2 eggs, fried', 92], ['Egg, whole, cooked, hard-boiled', '2 eggs, boiled', 100], ['Egg, whole, cooked, poached', '2 eggs, poached', 100], ['Egg, whole, cooked, omelet', '2-egg omelette', 122]],
    protein: [['Pork, cured, bacon, cooked, baked', '2 strips', 16.2], ['Ham, sliced, regular (approximately 11% fat)', '1 slice', 28], ['Sausage, turkey, breakfast links, mild', '2 links', 56], ['Potatoes, hash brown, frozen, plain, prepared, pan fried in canola oil', '½ cup hash browns', 75]],
    veg: [['Spinach, raw', '1 cup', 30], ['Mushrooms, white, cooked, boiled, drained, without salt', '¼ cup', 39], ['Tomatoes, red, ripe, raw, year round average', '½ cup', 90], ['Peppers, sweet, red, raw', '¼ cup', 37], ['Onions, raw', '2 tbsp', 20]],
    extras: [['Bread, whole-wheat, commercially prepared, toasted', '1 slice toast', 25], ['Bread, white, commercially prepared, toasted', '1 slice toast', 25], ['Butter, salted', '1 tsp', 4.7], 'own:Becel*', ['Cheese, cheddar', '¼ cup shredded', 28], ['Catsup', '1 tbsp', 17]] } },
  bowl: { name: 'Oatmeal or cereal', what: 'bowl', slots: [['base', 'Base'], ['liquid', 'Milk or liquid'], ['extras', 'Toppings']], defaults: {
    base: [['Cereals, oats, regular and quick, not fortified, dry', '½ cup dry oats', 40], 'own:Farm Girl cereal'],
    liquid: [['Milk, reduced fat, fluid, 2% milkfat, with added vitamin A and vitamin D', '½ cup', 122], ['Beverages, almond milk, unsweetened, shelf stable', '½ cup', 120]],
    extras: ['own:Banana', ['Blueberries, frozen, unsweetened', '½ cup', 78], ['Peanut butter, smooth style, with salt', '1 tbsp', 16], 'own:Kirkland almond butter', 'own:Maple syrup', ['Honey', '1 tsp', 7], 'own:Good Protein*', 'own:PC lactose-free Greek yogurt'] } }
};
const SLOTS = BUILDERS.smoothie.slots; // kept for older code paths
const isBuild = k => !!(k && BUILDERS[k]);
const BTILE_ORDER = ['smoothie', 'pasta', 'rice', 'sandwich', 'tacos', 'plate', 'bowl', 'pizza', 'parfait', 'salad', 'eggs'];
function builderFood(bid) {
  let f = S.foods.find(x => x.kind === bid);
  if (!f) { f = { id: bid, kind: bid, name: BUILDERS[bid].name, group: 'Build a meal', usual: 'build it your way', cal: 0, pro: 0, portions: [] }; S.foods.push(f); save(); }
  return f;
}
const smoothieFood = () => builderFood('smoothie');
function bState(bid) {
  if (bid === 'smoothie') return S.smoothie = S.smoothie || { last: null, seen: {} };
  S.builders = S.builders || {}; return S.builders[bid] = S.builders[bid] || { last: null, seen: {} };
}
const DEF_AMT = {};
// built-in builder choices that aren't in the USDA list, from labels. Used only when you don't already have your own version
const BUILT = {
  gp: { name: 'Good Protein all-in-one, vanilla', match: /^good protein/i, usual: '1 scoop (44 g)', cal: 170, pro: 21, fat: 5, sod: 290, pot: 50, group: 'Protein', source: 'Good Protein vanilla label (44 g rounded scoop), via Voilà and Open Food Facts. Other flavours differ a little: use Change for my brand.' },
  oat: { name: 'Oat milk, unsweetened', match: /\boat\s*(milk|beverage|drink)\b/i, usual: '1 cup (250 ml)', cal: 40, pro: 1, fat: 2, sod: 90, pot: 200, group: 'Cheese and dairy', source: "Earth's Own Zero Sugar Oat, Original, label as listed on Voilà (1 cup, 250 ml). Brands differ: use Change for my brand." } };
const builtOwn = k => S.foods.find(f => !f.removed && !f.kind && (f.builtin === k || BUILT[k].match.test(f.name)));
// the foods offered in a row: ones used there before, then the starting suggestions
// your own menu foods that fit a smoothie row, so a protein powder you saved shows up under Protein powder
const SLOT_OWN = { smoothie: { protein: f => /protein|whey|collagen/i.test(f.name) && !/bar|pancake|cookie|muffin|ball|bite/i.test(f.name),
  liquid: f => /\bmilk\b|juice|kefir|coconut water/i.test(f.name) && !/chocolate|powder/i.test(f.name), fruit: f => groupOf(f) === 'Fruit and vegetables' && !/carrot|squash|zucchini|potato/i.test(f.name) } };
function slotFoods(bid, slot) {
  const sm = bState(bid), pin = (sm.pin || {})[slot] || [], hide = new Set((sm.hide || {})[slot] || []);
  // A, 2026-12-19: your own usual choices for a row come first and stay put (like almond butter in a smoothie's Extras)
  const ids = [...pin, ...(sm.seen[slot] || [])].filter(k => k.startsWith('L') || food(k)).filter((k, i, a) => a.indexOf(k) === i);
  const fit = (SLOT_OWN[bid] || {})[slot]; if (fit) menuFoods().filter(f => !f.kind && fit(f)).forEach(f => { if (!ids.includes(f.id)) ids.push(f.id); });
  for (const d0 of BUILDERS[bid].defaults[slot] || []) {
    let fs = [];
    if (d0 && d0.b) { const o = builtOwn(d0.b); fs = [o || { bkey: d0.b }]; }
    else if (typeof d0 === 'string' && d0.startsWith('own:')) { const nm = d0.slice(4).toLowerCase(), pre = nm.endsWith('*'); // also matches a food renamed with its brand kept apart (Kirkland + Almond butter)
      const nms = f => [f.name.toLowerCase(), ((f.brand ? f.brand + ' ' : '') + f.name).toLowerCase()];
      fs = S.foods.filter(f => !f.removed && !f.kind && nms(f).some(n => pre ? n.startsWith(nm.slice(0, -1)) : n === nm)); }
    else if (LIST) { const d = Array.isArray(d0) ? d0[0] : d0, i = LIST.foods.findIndex(x => x[0] === d);
      if (i >= 0) { if (Array.isArray(d0)) DEF_AMT[i] = [d0[1], d0[2]]; const own = S.foods.find(x => x.src === 'usda' && x.srcName === d);
        // skip a list item when you already have your own food by the same name (your "Maple syrup" over the list's)
        const twin = !own && LISTP && menuFoods().some(x => !x.kind && x.name.toLowerCase() === LISTP[i].toLowerCase());
        fs = twin ? [] : [own || { listIndex: i }]; } }
    fs.forEach(f => { const key = f.id || (f.bkey ? 'B' + f.bkey : 'L' + f.listIndex); if (!ids.includes(key)) ids.push(key); });
  }
  return ids.filter(k => !hide.has(k) && !(hide.size && own0(k) && hide.has(own0(k))));
}
// a list suggestion you already turned into your own food is hidden by your food's id
const own0 = key => { if (!key.startsWith('L') || !LIST) return null; const f = S.foods.find(x => x.src === 'usda' && x.srcName === LIST.foods[+key.slice(1)][0]); return f ? f.id : null; };
const pinSlot = (bid, slot, id) => { const sm = bState(bid); sm.pin = sm.pin || {}; sm.hide = sm.hide || {}; const P = sm.pin[slot] = (sm.pin[slot] || []).filter(k => k !== id); P.unshift(id); sm.hide[slot] = (sm.hide[slot] || []).filter(k => k !== id); };
const unpinSlot = (bid, slot, key) => { const sm = bState(bid); sm.pin = sm.pin || {}; sm.hide = sm.hide || {}; sm.pin[slot] = (sm.pin[slot] || []).filter(k => k !== key); sm.seen[slot] = (sm.seen[slot] || []).filter(k => k !== key); const H = sm.hide[slot] = sm.hide[slot] || []; if (!H.includes(key)) H.push(key); };
// A (2026-12-19): change the usual choices a builder row offers. Add your own, take off ones you never use. Nothing logged changes.
function slotEditSheet(bid, slot, back) {
  const B = BUILDERS[bid], label = B.slots.find(x => x[0] === slot)[1], keys = slotFoods(bid, slot), pins = new Set((bState(bid).pin || {})[slot] || []);
  openSheet(`<h2>Your usual ${esc(label.toLowerCase())}</h2><p class="sub">These show under ${esc(label)} every time you make a ${esc(B.what)}, so you can tap instead of searching. × takes one off this list only.</p>
    <div class="ls">${keys.length ? keys.map(k => `<div class="row"><span>${esc(slotLabel(k))}${pins.has(k) ? '<small>Added by you</small>' : ''}</span><button class="ic" data-sx="${esc(k)}" aria-label="Take ${esc(slotLabel(k))} off this list">×</button></div>`).join('') : '<p class="note">None yet.</p>'}</div>
    <div class="srch" style="margin-top:12px">${icon.srch}<input id="seq" type="search" placeholder="+ Add one, like almond butter" autocomplete="off" aria-label="Search for something to add to ${esc(label)}"></div><div id="seres"></div>
    <button class="go" id="sedone">Done</button>`, sh => {
    sh.querySelectorAll('[data-sx]').forEach(b => b.onclick = () => { const k = b.dataset.sx, nm = slotLabel(k); unpinSlot(bid, slot, k); save(); slotEditSheet(bid, slot, back); toast(`${nm} is off ${label}`, () => { pinSlot(bid, slot, k); save(); slotEditSheet(bid, slot, back); }); });
    const add = f => { if (!f) return; pinSlot(bid, slot, f.id); save(); slotEditSheet(bid, slot, back); toast(`${f.name} is in ${label} now`); };
    const draw = () => { const v = $('#seq', sh).value.trim().toLowerCase(), el = $('#seres', sh); if (!v) { el.innerHTML = ''; return; }
      const have = new Set(keys), own = searchOwn(v).filter(f => !f.kind && !f.batchLeft && !have.has(f.id)), lh = LIST ? searchList(v, 10).filter(i => !have.has('L' + i)) : [];
      el.innerHTML = `<div class="res">${ownHead(own, v)}${own.map(f => `<button class="row" data-sk="${f.id}"><span>${esc(f.name)}<small>${esc(f.usual || '')}</small></span><span class="n">${tileNums(f)}</span></button>`).join('')}${LIST ? listHead(lh.length) + lh.map(i => `<button class="row" data-skl="${i}"><span>${esc(LISTP[i])}<small>${esc(listUsual(i))}</small></span><span class="n">${listNums(i)}</span></button>`).join('') : '<p class="note">Loading the food list...</p>'}</div>`;
      el.querySelectorAll('[data-sk]').forEach(b => b.onclick = () => add(food(b.dataset.sk)));
      el.querySelectorAll('[data-skl]').forEach(b => b.onclick = () => add(ensureListFood(+b.dataset.skl))); };
    $('#seq', sh).oninput = draw;
    $('#sedone', sh).onclick = () => back();
  }, () => back());
}
// a list food picked for the first time starts at the everyday amount for that row
const slotResolve = key => { if (key.startsWith('B') && BUILT[key.slice(1)]) { const k = key.slice(1); let f = builtOwn(k); if (!f) { const x = BUILT[k]; f = { id: uid(), builtin: k, name: x.name, usual: x.usual, cal: x.cal, pro: x.pro, fat: x.fat, sod: x.sod, pot: x.pot, group: x.group, src: 'label', source: x.source, portions: [], once: true }; S.foods.push(f); save(); } return f; }
  if (!(key.startsWith('L') && LIST)) return food(key); const i = +key.slice(1), had = S.foods.some(x => x.src === 'usda' && x.srcName === LIST.foods[i][0]);
  const f = ensureListFood(i); if (!had && DEF_AMT[i]) { setUsual(f, i, DEF_AMT[i][0], DEF_AMT[i][1]); save(); } return f; };
const slotLabel = key => key.startsWith('B') && BUILT[key.slice(1)] ? BUILT[key.slice(1)].name : key.startsWith('L') ? (LISTP ? LISTP[+key.slice(1)] : '') : (food(key) || {}).name || '';
const ingPart = (f, mult, portion, slot) => { const p = { foodId: f.id, slot, name: f.name, portion, mult, cal: f.cal * mult, pro: f.pro * mult, est: !!f.est }; if (f.fat != null) p.fat = f.fat * mult; if (f.sod != null) p.sod = f.sod * mult; if (f.pot != null) p.pot = f.pot * mult; if (f.mg != null) p.mg = f.mg * mult; return p; };
const shortAmt = p => p.portion;
const smoothieSheet = (eid, draft) => buildSheet('smoothie', eid, draft);

function buildSheet(bid, eid, draft) {
  const B = BUILDERS[bid];
  if (!LIST && !LISTERR) { openSheet(`<h2>${esc(B.name)}</h2><p class="sub">Getting your choices ready...</p>`); loadList().then(() => buildSheet(bid, eid, draft)); return; }
  builderFood(bid);
  const e = eid ? S.log.find(x => x.id === eid) : null;
  const sm = bState(bid);
  // each new build starts empty, so a second sandwich is its own meal; last time's picks are one tap away.
  // every builder starts clean (A, 2026-12-07), so nothing looks like editing a past meal
  const lastParts = () => (sm.last || []).map(p => { const f = food(p.foodId); return f ? ingPart(f, p.mult, p.portion, p.slot) : null; }).filter(Boolean);
  const keepLast = false;
  // an unfinished build, kept when the window was closed, picks up where it left off
  const kept = !draft && !e && S.bDraft && S.bDraft.bid === bid && (S.bDraft.parts || []).length ? S.bDraft : null;
  if (kept) draft = kept;
  const parts = draft ? draft.parts : e ? e.parts.map(p => ({ ...p })) : keepLast ? lastParts() : [];
  const time = draft ? draft.time : e ? e.time : defTime();
  const st = { parts, time, name: draft ? draft.name : '', batch: !!(draft && draft.batch), share: draft && draft.share != null ? draft.share : 0.5, keepDays: draft && draft.keepDays != null ? draft.keepDays : bid === 'smoothie' ? 1 : 3, regular: !!(draft && draft.regular), cups: draft && draft.cups != null ? draft.cups : null, nowCups: draft && draft.nowCups != null ? draft.nowCups : 1, askGlass: false, group: draft && GROUPS.includes(draft.group) ? draft.group : buildGroup(bid), pickG: false };
  // A1 (A, 2026-12-15): a smoothie batch is measured in cups. The app guesses how many cups it made from what went in; you check it against your jug
  const inCups = bid === 'smoothie', batchCups = () => st.cups != null ? st.cups : estCups(st.parts);
  const nowShare = () => st.nowCups === 'all' ? 1 : Math.min(1, (+st.nowCups || 0) / (batchCups() || 1));
  if (inCups && st.batch) st.share = nowShare();
  const nowLbl = () => st.nowCups === 'all' ? 'all of it' : cupsWord(+st.nowCups);
  // B1: a batch made once and shared out over a day or two. You have a share now; the rest waits on the menu as leftovers
  const SHARES = [['None yet', 0], ['¼', .25], ['⅓', 1 / 3], ['½', .5], ['¾', .75], ['All of it', 1]], shareLbl = () => inCups ? nowLbl() : (SHARES.find(x => Math.abs(x[1] - st.share) < .01) || SHARES[3])[0];
  const CUPS_NOW = [['None yet', 0], ['¼ cup', .25], ['½ cup', .5], ['¾ cup', .75], ['1 cup', 1], ['1½ cups', 1.5], ['2 cups', 2]];
  // C1: how long the rest stays on the menu
  const KEEPS = [[0, 'Today only'], [1, 'Until tomorrow'], [2, '2 days'], [3, '3 days']];
  const inList = () => st.parts.length ? `<div class="slh">In it, tap an amount to change it</div><div class="inl">${st.parts.map((p, i) => `<div class="inr"><span>${esc(p.name)}</span><button class="chip amt" data-amt="${i}" aria-label="Change the amount of ${esc(p.name)}, now ${esc(shortAmt(p))}">${esc(shortAmt(p))} <span aria-hidden="true" style="display:inline;margin-left:4px">✎</span></button></div>`).join('')}</div>` : '';
  const draw = () => B.slots.map(([slot, label]) => {
    const keys = slotFoods(bid, slot), inSlot = st.parts.filter(p => p.slot === slot);
    inSlot.forEach(p => { if (!keys.includes(p.foodId)) keys.unshift(p.foodId); });
    return `<div class="slh">${label}<button class="lk slx" type="button" data-sedit="${slot}" aria-label="Change the usual ${esc(label.toLowerCase())} choices">Edit list</button></div><div class="chips sm-chips">${keys.map(k => { const p = inSlot.find(x => x.foodId === k);
      return `<button class="chip" data-k="${esc(k)}" data-slot="${slot}" aria-pressed="${!!p}">${esc(slotLabel(k))}${p ? `<small> · ${esc(shortAmt(p))}</small>` : ''}</button>`; }).join('')}
      <button class="chip add" data-other="${slot}">+ Other</button></div>`; }).join('');
  const total = () => { const c = st.parts.reduce((a, p) => a + p.cal, 0), g = st.parts.reduce((a, p) => a + p.pro, 0), es = st.parts.some(p => p.est) ? ' <em class="e">estimate</em>' : '';
    return st.batch && !e ? `Whole batch: ${inCups ? `about ${cupsWord(batchCups())} · ` : ''}${fmt(c)} cal · ${fmt1(g)} g protein${es}<br>${st.share === 0 ? 'Nothing added to today yet. It all goes on your menu.' : `You're having ${shareLbl() === 'All of it' ? 'all of it' : inCups ? nowLbl() : shareLbl() + ' of it'}: <b>${fmt(c * st.share)} cal · ${fmt1(g * st.share)} g protein</b>`}` : `This ${B.what}: <b>${fmt(c)} cal · ${fmt1(g)} g protein</b>${es}`; };
  const okLabel = () => e ? 'Save changes' : st.batch && st.share === 0 ? 'Put the batch on my menu' : st.batch && st.share < 1 ? `Add ${shareLbl()} to ${day === todayStr() ? 'today' : esc(shortDate(day))}, keep the rest` : 'Add to ' + (day === todayStr() ? 'today' : esc(shortDate(day)));
  const cupsBox = () => `<label class="f">How much it made</label><div class="cupset"><button class="chip" data-cu="-1" aria-label="A quarter cup less">−</button><b>about ${cupsWord(batchCups())}</b><button class="chip" data-cu="1" aria-label="A quarter cup more">+</button></div>
    <p class="note" style="margin:4px 2px 0">${st.cups == null ? (st.parts.length ? 'My guess from what went in. Check the marks on your blender jug, and use − or + to match.' : 'Tick what went in, then check the marks on your jug.') : 'Set from your jug.'}</p>`;
  const nowBox = () => { const g = S.myGlass, L = CUPS_NOW.filter(([, v]) => !v || v < batchCups() - 0.01);
    return `<div class="chips" id="smsh">${L.map(([l, v]) => `<button class="chip" data-nc="${v}" aria-pressed="${st.nowCups !== 'all' && Math.abs(v - st.nowCups) < .01}">${l}${g && Math.abs(g - v) < .01 ? ' <small>my glass</small>' : ''}</button>`).join('')}${g && !CUPS_NOW.some(([, v]) => Math.abs(v - g) < .01) && g < batchCups() ? `<button class="chip" data-nc="${g}" aria-pressed="${Math.abs(g - st.nowCups) < .01}">My glass <small>${cupsWord(g)}</small></button>` : ''}<button class="chip" data-nc="all" aria-pressed="${st.nowCups === 'all'}">All of it</button></div>
    ${glassSetter(st.askGlass)}`; };
  // B1 (A, 2026-12-15): you pick which section of your menu a build you keep goes in
  const grpLine = () => `<p class="note" style="margin:6px 2px 0">${st.batch ? 'On my menu, it goes in' : 'If you keep it, it goes in'} <b>${esc(st.group)}</b> <button class="lk" id="smgc" style="min-height:32px;padding:0 4px;font-size:inherit" aria-expanded="${st.pickG}">change</button></p>${st.pickG ? `<div class="chips" id="smgp">${GROUPS.filter(g => g !== 'Takeout').map(g => `<button class="chip" data-gp="${esc(g)}" aria-pressed="${st.group === g}">${esc(g)}</button>`).join('')}</div>` : ''}`;
  const batchBox = () => e ? '' : `<label class="f">Who's it for?</label><div class="seg" id="smbt"><button data-bt="0" aria-pressed="${!st.batch}">Just me, now</button><button data-bt="1" aria-pressed="${st.batch}">A batch</button></div>
    ${st.batch ? `<p class="note" style="margin:4px 2px 0">Add the amounts for the whole batch below.</p>${inCups ? cupsBox() : ''}<label class="f">How much are you having now?</label>${inCups ? nowBox() : `<div class="chips" id="smsh">${SHARES.map(([l, v]) => `<button class="chip" data-sh="${v}" aria-pressed="${Math.abs(v - st.share) < .01}">${l}</button>`).join('')}</div>`}
    ${st.share < 1 ? `<label class="f">Keep the rest on my menu</label><div class="chips" id="smkp">${KEEPS.map(([v, l]) => `<button class="chip" data-kp="${v}" aria-pressed="${st.keepDays === v}">${l}</button>`).join('')}</div><p class="note" style="margin:4px 2px 0">Tap it on your menu when you have more. It leaves on its own after that.</p>` : ''}
    <button class="chip" id="smreg" aria-pressed="${st.regular}" style="margin-top:10px">${st.regular ? '✓ ' : ''}I make this often: keep the recipe on my menu</button>` : ''}`;
  openSheet(`<h2>${esc(B.name)}</h2>${whenBar('tm', st.time, { date: e ? e.date : day, ask: e ? 'When did you have it?' : 'When are you having it?' })}<p class="sub">${B.hint ? esc(B.hint) + ' ' : ''}Tap to add or take out. Tap a ticked one to change how much. ${e ? '' : keepLast && sm.last ? 'It starts with what you had last time.' : ''}</p>
    ${kept ? `<div class="banner" style="margin:0 0 8px"><span>Your unfinished ${esc(B.what)}, kept from before.</span><button id="smfresh">Start over</button></div>` : ''}
    ${!e && !draft && !keepLast && lastParts().length ? `<button class="dkag" id="smlast" style="margin:0 0 8px">Shortcut: tick what I had last time<small>${esc(lastParts().map(p => p.name).join(', '))}. This adds a new ${esc(B.what)}. The earlier one stays as it is.</small></button>` : ''}
    <div id="smbx">${batchBox()}</div><div id="smb">${draw()}</div><div id="smin">${inList()}</div><div class="sum" id="smt">${total()}</div>
    <p class="err" id="smerr" role="alert"></p>
    <div class="stick"><button class="go" id="ok">${okLabel()}</button></div>
    <label class="f" for="smname">${st.batch ? 'Give the batch a name (optional)' : 'Keep it on my menu? Give it a name (optional)'}</label><input class="in" id="smname" placeholder="${bid === 'smoothie' ? 'e.g. Berry smoothie' : 'e.g. Bagel sandwich'}" maxlength="60" value="${esc(st.name || '')}">
    <div id="smgrp">${grpLine()}</div>
    <button class="go alt" id="savecombo" ${st.batch && !e ? 'hidden' : ''}>${e ? 'Save and keep on my menu' : 'Add and keep on my menu'}</button>
    ${e ? `<div class="center"><button class="lk red" id="del">Remove from ${e.date === todayStr() ? 'today' : 'this day'}</button></div>${dayLinks()}` : ''}`, sh => {
    const keepDraft = () => { if (e) return; S.bDraft = { bid, parts: st.parts, time: st.time, name: st.name, batch: st.batch, share: st.share, keepDays: st.keepDays, regular: st.regular, cups: st.cups, nowCups: st.nowCups, group: st.group }; save(); }; keepDraft();
    $('#smgrp', sh).onclick = ev => { if (ev.target.closest('#smgc')) { st.pickG = !st.pickG; } const b = ev.target.closest('[data-gp]'); if (b) { st.group = b.dataset.gp; st.pickG = false; } $('#smgrp', sh).innerHTML = grpLine(); keepDraft(); };
    const redraw = () => { if (inCups && st.batch) st.share = nowShare(); $('#smb', sh).innerHTML = draw(); $('#smin', sh).innerHTML = inList(); $('#smbx', sh).innerHTML = batchBox(); $('#smt', sh).innerHTML = total(); $('#ok', sh).textContent = okLabel(); const sc = $('#savecombo', sh); if (sc) sc.hidden = st.batch && !e; keepDraft(); };
    $('#smin', sh).onclick = ev => { const b = ev.target.closest('[data-amt]'); if (!b) return; st.time = $('#tm', sh).value || st.time; buildAmount(bid, eid, st, st.parts[+b.dataset.amt]); };
    $('#smbx', sh).onclick = ev => { const t = ev.target.closest('[data-bt]'), h = ev.target.closest('[data-sh]'), kp = ev.target.closest('[data-kp]'); const cu = ev.target.closest('[data-cu]'), nc = ev.target.closest('[data-nc]');
      if (cu) { st.cups = Math.max(0.5, Math.round((batchCups() + 0.25 * +cu.dataset.cu) * 4) / 4); if (inCups) st.share = nowShare(); redraw(); return; }
      if (nc) { st.nowCups = nc.dataset.nc === 'all' ? 'all' : +nc.dataset.nc; st.share = nowShare(); redraw(); return; }
      if (glassClick(ev, () => { st.askGlass = !st.askGlass; redraw(); }, v => { st.askGlass = false; st.nowCups = v; st.share = nowShare(); redraw(); })) return;
      if (t) { st.batch = t.dataset.bt === '1'; if (inCups && st.batch) st.share = nowShare(); redraw(); } if (h) { st.share = +h.dataset.sh; redraw(); } if (kp) { st.keepDays = +kp.dataset.kp; redraw(); } if (ev.target.closest('#smreg')) { st.regular = !st.regular; redraw(); } };
    if (e) bindDayLinks(sh, { rec: e, name: e.name, list: () => S.log, back: () => buildSheet(bid, e.id) });
    const fr = $('#smfresh', sh); if (fr) fr.onclick = sureFn(fr, () => { S.bDraft = null; save(); buildSheet(bid, eid); });
    $('#smname', sh).oninput = ev => { st.name = ev.target.value; keepDraft(); };
    const sl = $('#smlast', sh); if (sl) sl.onclick = () => { st.parts = lastParts(); sl.remove(); redraw(); };
    $('#tm', sh).onchange = ev => st.time = ev.target.value || st.time; if (e) whenSaves(sh, 'tm', v => { e.time = v; });
    $('#smb', sh).onclick = ev => {
      const o = ev.target.closest('[data-other]'); if (o) { st.time = $('#tm', sh).value || st.time; return buildPick(bid, eid, st, o.dataset.other); }
      const se = ev.target.closest('[data-sedit]'); if (se) { st.time = $('#tm', sh).value || st.time; return slotEditSheet(bid, se.dataset.sedit, () => buildSheet(bid, eid, st)); }
      const b = ev.target.closest('[data-k]'); if (!b) return;
      const slot = b.dataset.slot, has = st.parts.find(p => p.foodId === b.dataset.k && p.slot === slot);
      if (has) { st.time = $('#tm', sh).value || st.time; return buildAmount(bid, eid, st, has); }
      const f = slotResolve(b.dataset.k); if (!f) return;
      st.parts.push(startPart(bid, f, slot)); redraw();
    };
    $('#ok', sh).onclick = () => {
      if (!st.parts.length) { $('#smerr', sh).textContent = 'Tick at least one thing.'; return; }
      const t = $('#tm', sh).value || st.time, sf = builderFood(bid);
      st.parts.forEach(p => { const L = sm.seen[p.slot] = sm.seen[p.slot] || []; const i = L.indexOf(p.foodId); if (i >= 0) L.splice(i, 1); L.unshift(p.foodId); });
      sm.last = st.parts.map(p => ({ foodId: p.foodId, mult: p.mult, portion: p.portion, slot: p.slot })); if (!e) S.bDraft = null;
      if (e) { e.parts = st.parts; e.time = t; save(); closeSheet(); render(); if (st.combo) saveBuildCombo(e, st.combo, st.group); else toast('Saved'); return; }
      // C1: a batch you make often keeps its recipe on the menu; tapping it opens this screen with the same amounts, set to A batch
      const reg = st.batch && st.regular ? saveBatchRecipe(bid, st) : null;
      if (st.batch) {
        // B1 (A, 2026-12-15): the batch goes on the menu as one food holding the whole batch. Each glass is logged against it, so what's left
        // is worked out from the glasses, and changing a glass later changes what's left. Nothing is assumed: tapping it asks how much.
        const k = st.share, T = n => st.parts.reduce((a, p) => a + (p[n] || 0), 0), until = addDays(todayStr(), st.keepDays), cups = inCups ? batchCups() : 0;
        const nm = (st.name.trim() || B.name).slice(0, 60);
        const lf = { id: uid(), batchLeft: true, bid, name: nm, group: st.group, usual: cups ? `${cupsWord(cups)} in the batch` : 'the whole batch', cal: T('cal'), pro: T('pro'), est: st.parts.some(p => p.est), until, made: day,
          cups: cups || undefined, cupsSure: st.cups != null, parts: JSON.parse(JSON.stringify(st.parts)), portions: [],
          source: `Your batch on ${longDate(day)}: ${st.parts.map(p => p.portion + ' ' + p.name).join(', ')}.${cups ? ` It made about ${cupsWord(cups)}${st.cups != null ? ', from your jug' : ', a guess from what went in'}.` : ''} Numbers are for the whole batch.` };
        ['fat', 'sod', 'pot', 'mg'].forEach(n => { if (st.parts.some(p => p[n] != null)) lf[n] = T(n); });
        S.foods.push(lf);
        let ne = null;
        if (k > 0) { ne = makeEntry(lf, k, inCups ? (st.nowCups === 'all' ? `all of it (${cupsWord(cups)})` : cupsWord(+st.nowCups)) : k >= 1 ? 'all of the batch' : `${shareLbl()} of the batch`, day, t); if (inCups) { ne.cups = st.nowCups === 'all' ? cups : +st.nowCups; if (st.nowCups !== 'all') S.lastGlass = +st.nowCups; } S.log.push(ne); }
        save(); closeSheet(); render();
        const left = until === todayStr() ? 'for today' : `until ${shortDate(until)}`, all = k >= 0.999;
        toast(`${k > 0 ? `Added ${inCups ? nowLbl() : shareLbl() + ' of the batch'}.` : ''}${all ? '' : ` ${k > 0 ? 'The rest is' : 'The batch is'} on your menu ${left}${cups ? `, ${cupsWord(cups * (1 - k))} left` : ''}.`}${reg ? ` The recipe is saved as ${reg.name}.` : ''}`.trim(), () => { if (ne) S.log = S.log.filter(x => x.id !== ne.id); S.foods = S.foods.filter(x => x.id !== lf.id); if (reg && reg.isNew) S.foods = S.foods.filter(x => x.id !== reg.id); save(); render(); }, ne ? () => glassSheet(lf.id, ne.id) : null, 'Change');
        return;
      }
      const ne = { id: uid(), date: day, time: t, foodId: sf.id, kind: bid, name: st.batch && st.name.trim() ? st.name.trim() : B.name, portion: st.batch ? 'all of the batch' : '1 ' + B.what, mult: 1, cal: 0, pro: 0, est: false, notes: [], parts: st.parts };
      S.log.push(ne); save(); closeSheet(); render(); if (st.combo) saveBuildCombo(ne, st.combo, st.group); else toast(`${ne.name} added${reg ? `. The recipe is saved as ${reg.name}.` : ''}`, () => { S.log = S.log.filter(x => x.id !== ne.id); if (reg && reg.isNew) S.foods = S.foods.filter(x => x.id !== reg.id); save(); render(); }, () => changeEntry(ne.id), 'Change');
    };
    bigCheck(sh, $('#ok', sh), () => st.parts.reduce((a, p) => a + (p.cal || 0), 0) * (st.batch && !e ? st.share : 1), st.batch && !e ? 'Check how much you\'re having now, and the amounts for the whole batch.' : 'Check the amounts.', e ? 'It\'s right, save it' : undefined);
    $('#savecombo', sh).onclick = () => { st.combo = ($('#smname', sh).value || '').trim() || true; $('#ok', sh).onclick(); st.combo = false; };
    const d = $('#del', sh); if (d) d.onclick = sureFn(d, () => { const i = S.log.indexOf(e), copy = e; S.log.splice(i, 1); save(); closeSheet(); render(); toast('Removed', () => { S.log.splice(i, 0, copy); save(); render(); }); });
  });
}
// a built meal you have often becomes one menu button with the added-up numbers
// C1: keep a batch recipe on the menu (in Meals). Same name again updates it.
function saveBatchRecipe(bid, st) {
  const B = BUILDERS[bid], name = (st.name.trim() || `${B.name} batch`).slice(0, 60), T = n => st.parts.reduce((a, p) => a + (p[n] || 0), 0);
  let f = S.foods.find(x => x.batchOf && !x.removed && x.name.toLowerCase() === name.toLowerCase()), isNew = !f;
  if (!f) { f = { id: uid(), group: st.group || buildGroup(bid), name }; S.foods.push(f); }
  Object.assign(f, { usual: 'a batch: pick how much now', cal: T('cal'), pro: T('pro'), est: st.parts.some(p => p.est), portions: [], batchOf: { bid, cups: st.cups, nowCups: st.nowCups, parts: JSON.parse(JSON.stringify(st.parts)), share: st.share, keepDays: st.keepDays },
    source: `Your batch recipe: ${st.parts.map(p => p.portion + ' ' + p.name).join(', ')}. Numbers are for the whole batch.` });
  ['fat', 'sod', 'pot', 'mg'].forEach(n => { if (st.parts.some(p => p[n] != null)) f[n] = T(n); else delete f[n]; });
  return { id: f.id, name, isNew };
}
// where a build goes on the menu unless you pick: smoothies are Quick protein, the rest Meals
function buildGroup(bid) { return bid === 'smoothie' ? 'Quick protein' : 'Meals'; }
function saveBuildCombo(e, given, group) {
  const B = BUILDERS[e.kind] || { name: e.name }, nm = e.parts.map(p => p.name.split(',')[0].split(' (')[0]);
  const name = typeof given === 'string' && given ? given.slice(0, 60) : `${B.name}: ${nm.length > 1 ? nm.slice(0, -1).join(', ') + ' and ' + nm[nm.length - 1] : nm[0] || ''}`.slice(0, 80);
  const g = GROUPS.includes(group) ? group : buildGroup(e.kind), nf = { id: uid(), group: g, name, usual: 'as I make it', cal: sumOf(e, 'cal'), pro: sumOf(e, 'pro'), est: entryEst(e), portions: [], source: `Added up from: ${e.parts.map(p => p.portion + ' ' + p.name).join(', ')}` };
  ['fat', 'sod', 'pot', 'mg'].forEach(k => { if (e.parts.some(p => p[k] != null)) nf[k] = sumOf(e, k); });
  S.foods.push(nf); save(); render(); toast(`${name} is on your menu, in ${g}.${typeof given === 'string' && given ? '' : ' To rename it, tap Edit next to My menu.'}`);
}
// plain kitchen amounts, worked out from the food's usual amount ("¾ cup", "1 scoop (44 g)", "my small bowl (¾ cup)")
const KITCHEN = { cup: [['¼ cup', .25], ['⅓ cup', 1 / 3], ['½ cup', .5], ['¾ cup', .75], ['1 cup', 1], ['1½ cups', 1.5], ['2 cups', 2], ['3 cups', 3], ['4 cups', 4]],
  tbsp: [['1 tsp', 1 / 3], ['½ tbsp', .5], ['1 tbsp', 1], ['1½ tbsp', 1.5], ['2 tbsp', 2], ['3 tbsp', 3], ['4 tbsp', 4]], tsp: [['½ tsp', .5], ['1 tsp', 1], ['2 tsp', 2], ['1 tbsp', 3]],
  scoop: [['¼ scoop', .25], ['⅓ scoop', 1 / 3], ['½ scoop', .5], ['1 scoop', 1], ['1½ scoops', 1.5], ['2 scoops', 2], ['3 scoops', 3], ['4 scoops', 4]] };
function unitOf(usual) {
  const m = String(usual || '').match(/(\d+\s*\/\s*\d+|\d+(?:\.\d+)?\s*[½⅓⅔¼¾]?|[½⅓⅔¼¾])\s*(cups?|tbsp|tablespoons?|tsp|teaspoons?|scoops?)\b/i); if (!m) return null;
  let t = m[1].replace(/\s/g, ''), q = 0; const fr = t.match(/[½⅓⅔¼¾]$/); if (fr) { q += FRAC[fr[0]]; t = t.slice(0, -1); }
  if (t.includes('/')) { const [x, y] = t.split('/').map(Number); q += x / y; } else if (t) q += +t;
  const u = m[2].toLowerCase(), unit = /^c/.test(u) ? 'cup' : /^(tbsp|tablespoon)/.test(u) ? 'tbsp' : /^(tsp|teaspoon)/.test(u) ? 'tsp' : 'scoop';
  return q > 0 ? { q, unit } : null;
}
// a smoothie-sized start: about ⅓ cup of yogurt, not a whole bowl
function startPart(bid, f, slot) {
  const u = unitOf(f.usual);
  if (bid === 'smoothie' && u && u.unit === 'cup' && /yogh?urt|kefir|cottage/i.test(f.name)) return ingPart(f, (1 / 3) / u.q, '⅓ cup', slot);
  return ingPart(f, 1, f.usual || 'usual amount', slot);
}
function buildAmount(bid, eid, st, p) {
  const f = food(p.foodId) || { ...p, cal: p.cal / p.mult, pro: p.pro / p.mult, portions: [] }, a = { mult: p.mult, portion: p.portion };
  const u = unitOf(f.usual), K = u ? KITCHEN[u.unit] : null, same = (x, y) => Math.abs(x - y) < 0.01;
  const kc = () => K.map(([l, v], i) => `<button class="chip" data-kq="${i}" aria-pressed="${same(a.mult, v / u.q)}">${l}</button>`).join('');
  openSheet(`<h2>${esc(f.name)}</h2><p class="sub">How much went in?</p>
    ${K ? `<div class="sum big" id="kas"></div><div class="chips" id="kam">${kc()}</div><details class="more"><summary>Another amount</summary>${amountPicker(f, a.mult, a.portion)}</details>` : amountPicker(f, a.mult, a.portion)}
    <button class="go" id="ok">Done</button><button class="go alt" id="out">Take it out</button>`, sh => {
    bindAmount(sh, f, a);
    if (K) { const sum = () => { $('#kas', sh).innerHTML = `<b>${fmt(f.cal * a.mult)} cal · ${fmt1(f.pro * a.mult)} g protein</b><span>${esc(a.portion)}</span>`; }; sum();
      $('#kam', sh).onclick = ev => { const b = ev.target.closest('[data-kq]'); if (!b) return; const [l, v] = K[+b.dataset.kq]; a.mult = v / u.q; a.portion = l; a.est = false; $('#kam', sh).innerHTML = kc(); sum(); };
      sh.addEventListener('click', ev => { if (ev.target.closest('.more')) setTimeout(() => { $('#kam', sh).innerHTML = kc(); sum(); }, 0); }); }
    $('#ok', sh).onclick = () => { Object.assign(p, ingPart(f, a.mult, a.portion, p.slot)); if (a.est) p.est = true; buildSheet(bid, eid, st); };
    { const sb = $('#out', sh); sb.onclick = sureFn(sb, () => { st.parts.splice(st.parts.indexOf(p), 1); buildSheet(bid, eid, st); }); }
  }, () => buildSheet(bid, eid, st));
}
function buildPick(bid, eid, st, slot) {
  const B = BUILDERS[bid], label = B.slots.find(x => x[0] === slot)[1];
  let keepIt = true;
  openSheet(`<h2>Add to the ${esc(B.what)}</h2><p class="sub">${label}. Looks in your own foods first, then the full food list.</p>
    <div class="srch">${icon.srch}<input id="sq" type="search" placeholder="Search" autocomplete="off" aria-label="Search for something to add"></div>
    <button class="chip" id="bpkeep" type="button" aria-pressed="true" style="margin:8px 0">✓ Keep it in ${esc(label)} for next time</button>
    <div id="sres"></div><div class="center"><button class="lk" id="back">Back to the ${esc(B.what)}</button></div>`, sh => {
    const draw = () => { const q = $('#sq', sh).value.trim().toLowerCase(); if (!q) { $('#sres', sh).innerHTML = ''; return; }
      const own = searchOwn(q).filter(f => !f.kind), lh = searchList(q, 10);
      $('#sres', sh).innerHTML = ownHead(own, q) + own.map(f => `<button class="row" data-po="${f.id}"><span>${esc(f.name)}<small>${esc(f.usual || '')}</small></span><span class="n">${tileNums(f)}</span></button>`).join('')
        + (LIST ? listHead(lh.length) + lh.map(i => `<button class="row" data-pl="${i}"><span>${esc(LISTP[i])}<small>${esc(listUsual(i))}</small></span><span class="n">${listNums(i)}</span></button>`).join('') : ''); };
    $('#sq', sh).oninput = draw;
    $('#bpkeep', sh).onclick = ev => { keepIt = !keepIt; ev.currentTarget.setAttribute('aria-pressed', keepIt); ev.currentTarget.textContent = `${keepIt ? '✓ ' : ''}Keep it in ${label} for next time`; };
    $('#sres', sh).onclick = ev => { const b = ev.target.closest('[data-po],[data-pl]'); if (!b) return;
      const f = b.dataset.po ? food(b.dataset.po) : ensureListFood(+b.dataset.pl);
      const sm = bState(bid); const L = sm.seen[slot] = sm.seen[slot] || []; if (!L.includes(f.id)) L.unshift(f.id); if (keepIt) pinSlot(bid, slot, f.id); save();
      const p = startPart(bid, f, slot); st.parts.push(p); buildAmount(bid, eid, st, p); };
    $('#back', sh).onclick = () => buildSheet(bid, eid, st);
    setTimeout(() => $('#sq', sh).focus(), 50);
  }, () => buildSheet(bid, eid, st));
}
// every builder gets a hidden food once (it opens from Build it); removing one from the menu keeps it removed
(() => { S.builderTiles = S.builderTiles || {}; let ch = false; if (!S.builderTiles.moved) { const sf = S.foods.find(x => x.kind === 'smoothie'); if (sf && sf.group === 'Meals') sf.group = 'Build a meal'; S.builderTiles.moved = 1; ch = true; } BTILE_ORDER.forEach(b => { if (!S.builderTiles[b]) { builderFood(b); S.builderTiles[b] = 1; ch = true; } }); if (ch) save(); })();

// A1 (2026-12-15): saved foods move once into the new sections. Numbers, names and logged days stay as they are.
// The moves are kept in S.sectMoves so Today can say what moved.
(() => { if (S.sect81) return; const moves = [], OLD = ['Build a meal', 'Meals', 'Takeout', 'Sides and staples', 'Breads and baking', 'Snacks', 'Cheese and dairy', 'Protein', 'Fruit', 'Fruit and vegetables', 'Add-ons'];
  S.foods.forEach(f => { if (f.kind || f.sample) return; const from = f.group || ''; let to = from;
    if (from === 'Breads and baking' && /protein/i.test(f.name)) to = 'Quick protein';
    else if (from === 'Meals' && (/smoothie|\bshake/i.test(f.name) || (f.batchOf && f.batchOf.bid === 'smoothie') || f.bid === 'smoothie')) to = 'Quick protein';
    else if (!GROUPS.includes(from)) to = sect(from, f.name);
    if (to !== from) { f.group = to; if (!f.removed && !f.once) moves.push({ name: f.name, from: OLD.includes(from) ? (from === 'Fruit' ? 'Fruit and vegetables' : from) : 'Other', to }); } });
  S.openGroups = [...new Set((S.openGroups || []).flatMap(g => g === 'Protein' ? ['Quick protein', 'Meat, fish and eggs'] : [g]))].filter(g => GROUPS.includes(g));
  S.sect81 = 1; if (moves.length) S.sectMoves = moves; save(); })();

/* ---------- the built-in food list (USDA Standard Reference, Release 28, values per 100 g) ---------- */
// foods picked from the list before magnesium was added get it now (only where the usual amount's grams are known)
function backfillMg() { let n = 0; const ix = new Map(LIST.foods.map((x, i) => [x[0], i]));
  S.foods.forEach(f => { if (f.src !== 'usda' || f.mg != null || !f.g || !ix.has(f.srcName)) return; const x = LIST.foods[ix.get(f.srcName)]; if (x[6] != null) { f.mg = x[6] * f.g / 100; n++; } }); if (n) save(); }
let LIST = null, LISTERR = false, LISTL = null, LISTP = null, LISTZ = null, BRANDS = [];
function loadList() {
  if (LIST || loadList.p) return loadList.p;
  loadList.p = fetch('usda-sr28.json').then(r => { if (!r.ok) throw 0; return r.json(); }).then(d => { LIST = d; LISTP = d.foods.map(f => plainName(f[0])); backfillMg(); LISTL = d.foods.map((f, i) => (LISTP[i] + ' | ' + f[0]).toLowerCase().replace(/['’.]/g, '')); LISTZ = LISTL.map(x => squash(x.split(' | ')[1] || x)); makeBrands(); if (query) { const el = $('#results'); if (el) el.innerHTML = results(); } })
    .catch(() => { LISTERR = true; loadList.p = null; const el = $('#results'); if (el && query) el.innerHTML = results(); });
  return loadList.p;
}

// everyday words people type, mapped to how the food list names things
const SYN = [[/^baking powder$/, 'baking powder double-acting sodium aluminum'], [/\bbaking soda\b/, 'leavening baking soda'], [/\b(white|all-purpose|all purpose|plain) flour\b|^flour$/, 'wheat flour white all-purpose'], [/^(cocoa|cocoa powder|unsweetened cocoa)$/, 'cocoa dry powder unsweetened'], [/\bcoconut milk\b/, 'coconut milk canned'], [/\bspring rolls?\b/, 'egg roll'], [/\bdiet (pop|soda|coke|pepsi|cola)\b|\b(coke|pepsi) zero\b/, 'carbonated low calorie'], [/\b(coke|pepsi|coca cola|coca-cola)\b/, 'carbonated cola'], [/\b(sprite|7 ?up|lemon lime)\b/, 'carbonated lemon-lime'], [/\b(pop|soda|soft drinks?|fizzy drinks?)\b/, 'carbonated'], [/\bkd\b|\bkraft dinner\b|\bmac (and|n|&) cheese\b/, 'macaroni and cheese'], [/\bfries\b/, 'french fried'],
  [/\bchips\b/, 'potato chips'], [/\bketchup\b/, 'catsup'], [/\bpb\b/, 'peanut butter'], [/\boj\b/, 'orange juice'], [/\byoghurt\b/, 'yogurt'], [/\bhot dog\b/, 'frankfurter'], [/\bjello\b|\bjell-o\b/, 'gelatin dessert'],
  [/\bsub\b/, 'submarine sandwich'], [/\bpotato salad\b/, 'potato salad'], [/\bmashed potato(es)?\b/, 'mashed'], [/\bpasta salad\b/, 'pasta salad'], [/\bgranola bar\b/, 'granola bar'], [/\bhash ?browns?\b/, 'hash brown'], [/\bscrambled eggs?\b/, 'egg scrambled'], [/\bboiled eggs?\b/, 'egg hard-boiled']];
const synOf = q => { for (const [r, v] of SYN) if (r.test(q)) return v; return null; };

/* ---------- G1, H1, I1 (A, 2026-12-11): one search everywhere, restaurants and brands, and what to do when it isn't there ---------- */
const squash = t => String(t).toLowerCase().replace(/[^a-z0-9]/g, '');
// brands and restaurants in the food list: names like "McDONALD'S, Chicken McNUGGETS". A brand needs 4 or more items.
function makeBrands() {
  const m = new Map(); LIST.foods.forEach((f, i) => { const p = f[0].split(',')[0].trim(); if (!/[A-Z]{2,}/.test(p) && !/'S\b/i.test(p)) return; const k = squash(p); if (k.length < 3) return; if (!m.has(k)) m.set(k, { name: p, idx: [] }); m.get(k).idx.push(i); });
  BRANDS = [...m.values()].filter(b => b.idx.length >= 4);
  // shown as "McDonald's, Chicken McNuggets" rather than the list's capitals; matching still uses the list's own name
  BRANDS.forEach(b => { const nb = niceBrand(b.name); b.idx.forEach(i => { LISTP[i] = LISTP[i].replace(b.name, nb).split(' ').map(capsWord).join(' '); }); });
}
const RESTAURANTS = /^(mcdonalds|burgerking|kfc|wendys|subway|tacobell|popeyes|dennys|applebees|crackerbarrel|olivegarden|tgifridays|pizzahut|carrabbas|ontheborder|dominos|papajohns|littlecaesars|chickfila|arbys|sonic|dairyqueen)/;
const NICE_BRAND = { mcdonalds: "McDonald's", kfc: 'KFC', wendys: "Wendy's", dennys: "Denny's", applebees: "Applebee's", tgifridays: "TGI Friday's", carrabbasitaliangrill: "Carrabba's Italian Grill", kelloggs: "Kellogg's", campbells: "Campbell's", mothers: "Mother's", udis: "Udi's" };
const capsWord = w => { const m = w.match(/^(Mc)?([A-Z][A-Z'&.-]{3,})$/); return m ? (m[1] || '') + m[2][0] + m[2].slice(1).toLowerCase() : w; };
const niceBrand = n => NICE_BRAND[squash(n)] || n.split(' ').map(capsWord).join(' ');
// a search that is only a brand or restaurant name ("mcdonalds", "kfc") gets every item from it, so nothing is hidden past the first few
function brandOf(q) {
  const qz = squash(q); if (!LIST || qz.length < 3) return null;
  // A (2026-12-15): "pop" found only Popeyes. An everyday word with its own meaning (pop, soda, chips) is never read as the start of a brand,
  // and 3 letters only count when they are the whole brand name (kfc)
  if (synOf(q.toLowerCase())) return null;
  const hits = BRANDS.filter(b => squash(b.name) === qz || (qz.length >= 4 && squash(b.name).startsWith(qz))); if (!hits.length) return null;
  // the words typed must all be part of the brand name; "mcdonalds nuggets" is a normal search
  if (q.trim().split(/\s+/).length > 1 && !squash(hits[0].name).startsWith(qz)) return null;
  const idx = [...new Set(hits.flatMap(b => b.idx))].sort((a, b) => LISTP[a].localeCompare(LISTP[b]));
  const name = hits.map(b => b.name).sort((a, b) => a.length - b.length)[0];
  return { name: niceBrand(name), idx, rest: RESTAURANTS.test(squash(name)) };
}
// the full food list part of any search, with the row each window needs
function listSection(q, mkRow, n = 12) {
  if (!LIST) return `<p class="note">${LISTERR ? 'The food list could not load. Your own foods still work.' : 'Loading the food list...'}</p>`;
  const br = brandOf(q);
  if (br) return srcHead(`${esc(br.name)}: all ${br.idx.length} items`, 'full food list, US values') + `<p class="note" style="margin:0 2px 4px">Add a word to narrow it, like "${esc(q.trim())} ${br.rest ? 'nuggets' : 'soup'}".</p>`
    + br.idx.slice(0, 12).map(mkRow).join('') + (br.idx.length > 12 ? `<details class="more"><summary>Show all ${br.idx.length}</summary>${br.idx.slice(12).map(mkRow).join('')}</details>` : '');
  const lh = searchList(q.toLowerCase(), n); return lh.length ? srcHead('Full food list', 'USDA, plain foods and some brands') + lh.map(mkRow).join('') : srcHead('Full food list', `nothing for "${esc(q.trim())}"`);
}
// I1: under every search
const cantFind = q => { const v = esc(q.trim()), w = q.trim().split(/\s+/);
  return `<div class="nf cf"><b>Can't find it?</b><p class="note" style="margin:2px 0 6px">${w.length > 1 ? `Try fewer words, like just "${esc(w[w.length - 1])}", or another spelling.` : 'Try another word or spelling, or the brand.'} Or:</p>
    <button class="go alt" data-cf="guess" data-q="${v}">Pick the closest match and a size</button>
    <button class="go alt" data-cf="label" data-q="${v}">Copy the numbers from a label or the restaurant's website</button>
    <button class="go alt" data-cf="num" data-q="${v}">I only know the calories</button>
    <button class="go alt" data-cf="new" data-q="${v}">+ Something new: "${v}"</button></div>`; };
document.addEventListener('click', ev => { const b = ev.target.closest('[data-cf]'); if (!b) return; const q = b.dataset.q || '';
  ({ guess: () => guessSheet(q), label: () => labelSheet({ name: q, ask: true }), num: () => quickNumbers(q), new: () => newChooser(q) })[b.dataset.cf](); });
// after a restaurant item: add a side and a drink to the same entry
const sideRank = t => /fries/i.test(t) ? 3 : /hash brown|side salad|shake|drink/i.test(t) ? 2 : /sauce|dressing/i.test(t) ? 1 : 0;
const mealMore = e => { const f = e && e.foodId ? food(e.foodId) : null; if (!f) return []; const br = f.src === 'usda' && f.srcName ? brandOf(f.srcName.split(',')[0]) : null;
  if ((br && br.rest) || groupOf(f) === 'Takeout') return [['+ Make it a meal', () => addToSheet(e.id, br ? squash(br.name) : 'fries')]]; return []; };
function searchList(q, n) {
  const sy = synOf(q.toLowerCase()); if (sy && sy !== q.toLowerCase()) { const a = searchList0(q, n), b = searchList0(sy, n * 2).filter(i => !/non-carbonated/i.test(LISTL[i])); return [...new Set([...b, ...a])].slice(0, n); }
  return searchList0(q, n);
}
function searchList0(q, n) {
  if (!LIST) { loadList(); return []; }
  // H1 (A, 2026-12-11): forgiving spelling: apostrophes and dots don't matter, and the words can run together ("mc donalds", "mcdonalds", "McDonald's")
  const q2 = q.toLowerCase().replace(/['’.]/g, ''), w = q2.split(/\s+/).filter(Boolean).map(x => x.replace(/s$/, '')), qz = squash(q2);
  const out = [];
  for (let i = 0; i < LISTL.length; i++) {
    const nm = LISTL[i];
    if (!w.every(x => nm.includes(x)) && !(qz.length >= 4 && LISTZ[i].includes(qz))) continue;
    out.push([rank(LISTP[i].toLowerCase(), w), i]);
  }
  return out.sort((a, b) => a[0] - b[0]).slice(0, n).map(x => x[1]);
}
// the list's measures, with the most everyday one first: small measures for dense foods (cheese, nuts, spreads), never a huge one
// household measures read the way people say them: ".5 cup" becomes "½ cup", "1 tablespoon" becomes "1 tbsp"
const VULG = { '.125': '⅛', '.25': '¼', '.33': '⅓', '.333': '⅓', '.5': '½', '.67': '⅔', '.667': '⅔', '.75': '¾', '1.5': '1½', '2.5': '2½' };
const niceM = t => t.replace(/\bNLEA serving\b/i, 'label serving').replace(/^(\d*\.\d+)(?= )/, v => VULG[v.replace(/^0/, '')] || v).replace(/\btablespoons?\b/, 'tbsp').replace(/\bteaspoons?\b/, 'tsp');
// cooked cuts of meat, poultry and fish start at 3 oz (a palm-size piece), not 1 oz or a cup of chopped meat
const MEAT_PC = /^(beef|pork|lamb|veal|chicken|turkey|fish|game meat)\b/i, MEAT_NOT = /sausage|bacon|frank|bologna|salami|pepperoni|jerky|separable fat|giblets|liver|skin only|canned|sliced|patty|link|nuggets?|breaded|fried|patties|deli|luncheon|spread/i;
const listMeasures0 = i => { const x = LIST.foods[i], m = (x[7] || []).filter(a => a[1] > 0).map(a => [niceM(a[0]), a[1]]); if (!m.length) return [['100 g', 100]];
  if (MEAT_PC.test(x[0]) && /cooked|roasted|broiled|braised|grilled|baked|stewed|simmered/i.test(x[0]) && !MEAT_NOT.test(x[0])) { const t = m.find(a => /^3 oz/.test(a[0])); return t ? [t, ...m.filter(a => a !== t)] : [['3 oz', 85], ...m]; }
  const nm = x[0], firstOf = re => m.find(a => re.test(a[0])), lead = t => [t, ...m.filter(a => a !== t)];
  const eatOut = /fast food|restaurant/i.test(nm) || /^[A-Z'&. ]{4,},/.test(nm);
  const head = nm.split(',')[0];
  if (/^(salad dressing|dressing|mayonnaise|sauce|syrups?|gravy|dips?|salsa|catsup|ketchup|mustard$|honey$|jams?|jell(y|ies)$|preserves|marmalades?|.*\bspreads?$|oil|butter$|butter, (salted|without)|margarine|cream cheese|sour cream|hummus|pesto|relish|frostings?|.*topping|shortening|lard$|miso$|cream$)/i.test(head) && !eatOut) {
    const t = firstOf(/^1 (tbsp|tablespoon)/) || firstOf(/^2 (tbsp|tablespoon)/); if (t) return lead(t);
    if (!firstOf(/^1 (tsp|tbsp|packet|pat|serving|portion)/)) return [/^gravy/i.test(head) ? ['¼ cup (estimate)', 60] : ['1 tbsp (estimate)', /^oil|^lard|shortening/i.test(head) ? 13.6 : 15], ...m]; }
  if (/^beverages|carbonated|soda|soft drink|juice|lemonade|\bwine\b|beer|cocktail|smoothie|energy drink|sports drink|^milk|milk, |drink/i.test(nm) && !/powder|dry mix|concentrate, frozen, undiluted|mix, dry/i.test(nm)) {
    const fl = m.find(a => a[1] < 100 && /fl oz/.test(a[0]));
    // A (2026-12-15): pop starts at a 355 mL can, the usual can in Canada
    if (/carbonated/i.test(nm)) { const fo = m.find(a => /fl oz/.test(a[0])); const gpm = fo ? fo[1] / (parseFloat(fo[0].replace(/^[^\d]*/, '').match(/([\d.]+) fl oz/)?.[1] || 8) * 29.57) : 1.04;
      const c12 = m.find(a => /12 fl oz/.test(a[0])); return [c12 || ['1 can (12 fl oz)', Math.round(355 * gpm)], ...m.filter(a => a !== c12)]; }
    if (fl || m[0][1] < 100) { const t = firstOf(/^(1 cup|8 fl oz|1 can|12 fl oz|1 bottle|1 glass|5 fl oz)/); if (t) return lead(t); if (/fl oz/.test(m[0][0])) return [['1 cup (8 fl oz)', 240], ...m]; } }
  // A (2026-12-11): restaurant and fast food items start at a real serving: one whole item, or a usual piece count (closest to 6, like 6 nuggets). 1 oz and other sizes stay as options.
  if (eatOut || RESTAURANTS.test(squash(head))) {
    const pcs = m.filter(a => /^\d+ pieces?\b/.test(a[0])).sort((a, b) => Math.abs(parseInt(a[0]) - 6) - Math.abs(parseInt(b[0]) - 6))[0];
    const whole = pcs || m.find(a => !/^[\d.½¼¾⅓⅔]+ (oz|g|fl oz)\b/.test(a[0]) && !/removed/.test(a[0]));
    if (whole) return lead(whole); }
  const dense = x[1] >= 250, aim = dense ? 30 : 140, bad = a => /melted|diced|chopped|shredded|crumbled|cubed|pureed|ground|yield|package|pie|loaf|container, ?\(|lb\b/i.test(a[0]) ? 1 : 0;
  const best = m.slice().sort((a, b) => bad(a) - bad(b) || Math.abs(Math.log(a[1] / aim)) - Math.abs(Math.log(b[1] / aim)))[0];
  const keepFirst = !bad(m[0]) && Math.abs(Math.log(m[0][1] / aim)) <= Math.abs(Math.log(best[1] / aim)) + 0.7;
  let top = keepFirst ? m[0] : best; if (dense && top[1] > 60 && !m.some(a => /^1 oz/.test(a[0]))) { top = ['1 oz', 28.4]; return [top, ...m]; }
  if (dense && top[1] > 60) top = m.find(a => /^1 oz/.test(a[0]));
  if (top[1] > 400 && !eatOut) { const t = m.filter(a => a[1] <= 400 && !bad(a)).sort((a, b) => Math.abs(Math.log(a[1] / aim)) - Math.abs(Math.log(b[1] / aim)))[0]; if (t) top = t; else return [['3 oz', 85], ...m]; }
  return [top, ...m.filter(a => a !== top)]; };
// C1 (2026-12-15): what people see. Ounces become grams or mL, "1 cup, melted" goes, and hard cheeses start at a thumb-size piece with slices and shredded
// beside it (slice: USDA sharp cheddar, sliced, 21 g; ¼ cup shredded: USDA shredded cheddar, 1 cup 113 g; both rough for other cheeses)
const HARD_CHEESE = /^cheese, (cheddar|colby|monterey|swiss|gouda|havarti|edam|provolone|mozzarella|muenster|gruyere|fontina|tilsit|caraway|brick|american)/i;
const listMeasures = i => { const nm = LIST.foods[i][0]; let m = listMeasures0(i).map(([t, g]) => [ozFix(t), g]);
  m = m.map(([t, g]) => [t.replace(/, \(/g, ' (').replace(/^(\d+) g$/, (x, n) => { if (HARD_CHEESE.test(nm)) return x; const c = m.find(a => /^1 cup\b/.test(a[0])); const r = c && +n / c[1], w = r && [[.25, '¼'], [1 / 3, '⅓'], [.5, '½'], [2 / 3, '⅔'], [.75, '¾']].find(([v]) => Math.abs(v - r) < 0.03); return w ? `${w[1]} cup (${n} g)` : x; }), g]);
  if (m.length > 1) m = m.filter((a, k) => k === 0 || !/melted|yield from|\blb\b|^30 mL$/i.test(a[0]));
  if (HARD_CHEESE.test(nm) && !/spread|sauce|food|product|substitute|low/i.test(nm)) {
    const rest = m.filter(a => !/^28 g$/.test(a[0]) && !/^1 cup, diced|melted/i.test(a[0])), hasSlice = rest.some(a => /^1 slice/i.test(a[0])), hasShred = rest.some(a => /shredded/i.test(a[0]) && a[1] < 40);
    m = [['1 thumb-size piece (28 g)', 28.4], ...(hasSlice ? [] : [['1 slice (21 g)', 21], ['2 slices (42 g)', 42]]), ...(hasShred ? [] : [['¼ cup shredded (28 g)', 28]]), ...rest]; }
  const seen = new Set(); return m.filter(a => !seen.has(a[0]) && seen.add(a[0])); };
const listUsual = i => { const m = listMeasures(i)[0]; return /^\d+ g$/.test(m[0]) ? m[0] : `${m[0]} (${fmt(m[1])} g)`; };
const listNums = i => { const f = LIST.foods[i], g = listMeasures(i)[0][1]; return `${fmt(f[1] * g / 100)} cal · ${fmt1(f[2] * g / 100)} g`; };
// a food picked from the list becomes one of your own foods ("had before"), so it's quicker next time
function ensureListFood(i) {
  const f = LIST.foods[i], ms = listMeasures(i), g = ms[0][1];
  let own = S.foods.find(x => x.src === 'usda' && x.srcName === f[0]);
  if (own) return own;
  own = { id: uid(), name: LISTP[i], srcName: f[0], src: 'usda', source: `USDA food list (Standard Reference, Release 28), listed there as "${f[0]}"`, once: true, usual: ms[0][0], g,
    cal: f[1] * g / 100, pro: f[2] * g / 100, portions: ms.slice(1).map(m => ({ name: m[0], mult: m[1] / g })) };
  if (f[3] != null) own.fat = f[3] * g / 100; if (f[4] != null) own.sod = f[4] * g / 100; if (f[5] != null) own.pot = f[5] * g / 100; if (f[6] != null) own.mg = f[6] * g / 100;
  S.foods.push(own); save(); return own;
}

/* ---------- logging ---------- */
let toastTimer;
function toast(msg, undo, addTo, addLabel = '+ Add to it', more = []) {
  if (!D.show.undoMessage && undo && !addTo) { return; }
  clearTimeout(toastTimer); const old = $('.toast'); old && old.remove();
  const el = document.createElement('div'); el.className = 'toast'; el.setAttribute('role', 'status');
  el.innerHTML = `<span>${esc(msg)}</span><span style="display:flex">${more.map((m, i) => `<button data-t="m${i}">${esc(m[0])}</button>`).join('')}${addTo ? `<button data-t="add">${esc(addLabel)}</button>` : ''}${undo && D.show.undoMessage ? '<button data-t="undo">Undo</button>' : ''}</span>`;
  const u = el.querySelector('[data-t=undo]'); if (u) u.onclick = () => { undo(); el.remove(); };
  const a = el.querySelector('[data-t=add]'); if (a) a.onclick = () => { el.remove(); addTo(); };
  more.forEach((m, i) => { el.querySelector(`[data-t=m${i}]`).onclick = () => { el.remove(); m[1](); }; });
  document.body.appendChild(el); toastTimer = setTimeout(() => el.remove(), addTo ? 12000 : 10000);
}
function quickLog(id, again) {
  const f = food(id); if (!f) return;
  if (isBuild(f.kind)) return buildSheet(f.kind);
  if (f.batchOf && BUILDERS[f.batchOf.bid]) { const b = f.batchOf; return buildSheet(b.bid, null, { parts: JSON.parse(JSON.stringify(b.parts)), time: defTime(), name: f.name, batch: true, share: b.share, keepDays: b.keepDays, regular: false, cups: b.cups != null ? b.cups : null, nowCups: b.nowCups != null ? b.nowCups : null }); }
  if (isLeft(f)) return glassSheet(f.id);
  // the same food tapped again within 3 minutes: ask first, since a second tap is usually a slip
  if (again !== true && lastQuick && lastQuick.id === id && Date.now() - lastQuick.at < 3 * 60000 && S.log.some(x => x.id === lastQuick.eid && x.date === day)) {
    const was = lastQuick.eid; markAdded(id); document.querySelectorAll(`.tile[data-tap="${CSS.escape(id)}"]`).forEach(t => t.classList.add('got'));
    return toast(`${f.name} is already on ${day === todayStr() ? 'today' : 'this day'}. You added it ${agoText(lastQuick.at)}. Add another?`, null, () => quickLog(id, true), 'Add another', [['Change it', () => entrySheet(was)]]); }
  const mu = myUsual(f), e = makeEntry(f, mu ? mu.mult : 1, mu ? mu.name : f.usual || 'usual amount', day, defTime());
  S.log.push(e); save(); query = ''; lastQuick = { id, eid: e.id, at: Date.now() }; markAdded(id); render();
  toast(`Added ${e.name} at ${time12(e.time)}.${bigNote(e.cal, e.date)}`, () => { S.log = S.log.filter(x => x.id !== e.id); save(); render(); }, () => entrySheet(e.id), 'Change', mealMore(e));
}

/* ---------- keep the keyboard and VoiceOver in place when the page redraws ---------- */
const focusKey = el => { if (!el || el === document.body || !el.closest) return null; const ats = [...el.attributes].filter(x => x.name.startsWith('data-') || x.name === 'id');
  if (!ats.length) return null; return el.tagName.toLowerCase() + ats.map(x => `[${x.name}="${CSS.escape(x.value)}"]`).join(''); };
const pinCheck = () => { const pin = $('#pin'), z = $('.z1'); if (pin && z) pin.classList.toggle('on', z.getBoundingClientRect().bottom < 4); };
addEventListener('scroll', pinCheck, { passive: true });
function paint(html) { const app = $('#app'), ae = document.activeElement, inApp = ae && app.contains(ae) && ae !== app, k = inApp ? focusKey(ae) : null;
  app.innerHTML = html; document.body.classList.toggle('srching', tab === 'today' && !!query.trim()); pinCheck(); if (k) { const el = app.querySelector(k); if (el) el.focus({ preventScroll: true }); } }
/* ---------- sheets ---------- */
// iPhone keyboard: keep an open window above the keyboard, so search results aren't hidden behind it
function fitSheet() { const sh = document.querySelector('#layer .sh'), vv = window.visualViewport; if (!sh || !vv) return;
  const kb = Math.max(0, innerHeight - (vv.offsetTop + vv.height));
  const tall = sh.classList.contains('tall'); sh.classList.toggle('kbo', kb > 80);
  if (kb > 80) { const h = Math.max(240, vv.height - 12) + 'px'; sh.style.bottom = kb + 'px'; sh.style.maxHeight = h; sh.style.height = tall ? h : ''; } else { sh.style.bottom = ''; sh.style.maxHeight = ''; sh.style.height = ''; } }
if (window.visualViewport) { visualViewport.addEventListener('resize', fitSheet); visualViewport.addEventListener('scroll', fitSheet); }
// tapping into a search box in a window lifts it to the top, so the results below it have room
document.addEventListener('focusin', ev => { const t = ev.target; if (!t.matches || !t.matches('.sh input[type=search]')) return;
  setTimeout(() => { fitSheet(); const sh = t.closest('.sh'); if (!sh) return; const d = t.getBoundingClientRect().top - sh.getBoundingClientRect().top - 52; if (d > 0) sh.scrollTop += d; }, 320); });
let sheetOpener = null;
/* Steps (A, 2026-12-11): a window opened from inside another window is a step. Back, tapping outside, pulling the top bar
   down or Escape all go back one step, with the earlier window as it was (search words and scroll kept), and never close the whole thing.
   Only the first window has Close. sheetStack holds how to reopen each earlier step; sheetCur is the step on screen. */
let sheetStack = [], sheetCur = null, sheetNext = null, sheetRestoring = false, sheetKeep = null;
const sheetWrap = (name, f) => { const W = function (...a) { sheetNext = { fn: name, reopen: () => W(...a) }; return f.apply(this, a); }; return W; };
// what to bring back when returning to a step: words typed in its search boxes, and how far it was scrolled
const sheetSnap = sh => ({ q: [...sh.querySelectorAll('input[type=search][id]')].map(i => [i.id, i.value]).filter(x => x[1]), top: sh.scrollTop });
// the page behind a window stays still, so scrolling a window on the iPhone never moves the page under it
let lockY = 0;
const lockPage = on => { const B = document.body; if (on === B.classList.contains('shlock')) return;
  if (on) { lockY = scrollY; B.style.top = -lockY + 'px'; B.classList.add('shlock'); } else { B.classList.remove('shlock'); B.style.top = ''; scrollTo(0, lockY); } };
// back: for a step inside another window that needs its own way back (with its choices so far). Its Close becomes Back
function openSheet(html, bind, back) {
  const ae = document.activeElement, L = $('#layer'), live = L.querySelector('.sh.on'), me = sheetNext || { fn: '?', reopen: null };
  if (!L.contains(ae)) sheetOpener = focusKey(ae);
  if (sheetRestoring) sheetRestoring = false;
  else if (!live || !sheetCur) sheetStack = back ? [{ fn: '?', reopen: back }] : [];
  else if (me.fn !== sheetCur.fn) { // a new step, or a return to an earlier one
    const i = sheetStack.findIndex(x => x.fn === me.fn);
    if (i >= 0) sheetStack = sheetStack.slice(0, i);
    else sheetStack.push({ fn: sheetCur.fn, reopen: back || sheetCur.reopen, keep: sheetSnap(live) });
  }
  sheetCur = me;
  const keep = sheetKeep; sheetKeep = null;
  L.innerHTML = ''; const tt = $('.toast'); tt && tt.remove();
  const isBack = sheetStack.length > 0;
  L.innerHTML = `<div class="dim"></div><div class="sh" role="dialog" aria-modal="true"><div class="shtop" title="${isBack ? 'Drag down to go back' : 'Drag down to close'}">${isBack ? `<button class="shx shb" aria-label="Back one step"><span aria-hidden="true">‹ </span>Back</button>` : ''}<div class="grab" aria-hidden="true"></div>${isBack ? '' : '<button class="shx">Close</button>'}</div>${html}</div>`;
  const dim = L.querySelector('.dim'), sh = L.querySelector('.sh');
  if (sh.querySelector('input[type=search]')) sh.classList.add('tall'); // windows with a search keep one height, so they don't jump as results change
  lockPage(true);
  dim.onclick = () => dismissSheet();
  sh.querySelector('.shx').onclick = () => dismissSheet();
  // only something typed counts as a change worth asking about before leaving (taps on choices are quick to redo)
  const mark = ev => { const t = ev.target; if (t && t.matches && t.matches('textarea, input:not([type=search]):not([type=file]):not([type=checkbox])')) sh.dataset.dirty = '1'; };
  sh.addEventListener('input', mark);
  // drag the top bar down to go back or close, like a card on the phone. Only the bar: swiping the list always scrolls it
  const top = sh.querySelector('.shtop');
  let y0 = null, dy = 0;
  const end = () => { if (y0 == null) return; y0 = null; sh.style.transition = ''; sh.style.transform = ''; if (dy > 80) dismissSheet(); };
  top.addEventListener('pointerdown', ev => { if (ev.target.closest('.shx')) return; top.setPointerCapture(ev.pointerId); y0 = ev.clientY; dy = 0; sh.style.transition = 'none'; });
  top.addEventListener('pointermove', ev => { if (y0 == null) return; dy = Math.max(0, ev.clientY - y0); sh.style.transform = dy ? `translateY(${dy}px)` : ''; });
  top.addEventListener('pointerup', end); top.addEventListener('pointercancel', end);
  if (live || keep) { dim.classList.add('on'); sh.classList.add('on'); } // a step inside a window swaps in place, without sliding up again
  else requestAnimationFrame(() => { dim.classList.add('on'); sh.classList.add('on'); });
  bind && bind(sh);
  if (keep) { keep.q.forEach(([id, v]) => { const i = sh.querySelector('#' + CSS.escape(id)); if (i && !i.value) { i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); } });
    sh.scrollTop = keep.top; requestAnimationFrame(() => { sh.scrollTop = keep.top; }); }
  fitSheet();
  const first = sh.querySelector('h2');
  if (first) { first.id = first.id || 'sh-title'; sh.setAttribute('aria-labelledby', first.id); first.setAttribute('tabindex', '-1'); first.focus({ preventScroll: true }); }
  else sh.setAttribute('aria-label', 'Window');
}
// Back, Close, tapping outside, pulling down or Escape: ask first if something typed would be lost
function dismissSheet() {
  const sh = $('#layer .sh'); if (!sh) return;
  const leave = () => { if (!sheetStack.length) return closeSheet();
    const b = sheetStack.pop(); sheetRestoring = true; sheetKeep = b.keep || null; const r = b.reopen && b.reopen();
    if (sheetRestoring) { // the earlier step couldn't open again (it was removed): close instead
      if (r && r.then) return r.then(() => { if (sheetRestoring) { sheetRestoring = false; sheetKeep = null; closeSheet(); } });
      sheetRestoring = false; sheetKeep = null; closeSheet(); } };
  // a second tap while the question shows means leave
  if (!sh.dataset.dirty || sh.querySelector('.lv')) return leave();
  const bar = document.createElement('div'); bar.className = 'lv'; bar.setAttribute('role', 'alertdialog'); bar.setAttribute('aria-label', 'Leave without saving?');
  bar.innerHTML = `<span>${sheetStack.length ? 'Go back without saving your changes?' : 'Leave without saving your changes?'}</span><button type="button" class="lvk">Keep editing</button><button type="button" class="lvq">${sheetStack.length ? 'Go back' : 'Leave'}</button>`;
  sh.querySelector('.shtop').after(bar); sh.scrollTop = 0;
  bar.querySelector('.lvk').onclick = () => { bar.remove(); };
  bar.querySelector('.lvq').onclick = leave;
  bar.querySelector('.lvk').focus({ preventScroll: true });
}
function closeSheet(now) {
  sheetStack = []; sheetCur = null; sheetRestoring = false; sheetKeep = null;
  const L = $('#layer'); if (!L.innerHTML) return;
  lockPage(false);
  if (now) { L.innerHTML = ''; return; }
  L.querySelector('.dim').classList.remove('on'); L.querySelector('.sh').classList.remove('on');
  setTimeout(() => { if (!L.querySelector('.sh.on')) L.innerHTML = ''; }, 220);
  // put focus back on the button that opened the window (after any redraw)
  const k = sheetOpener; sheetOpener = null;
  setTimeout(() => { if ($('#layer .sh.on')) return; const el = k && $('#app').querySelector(k); if (el) el.focus({ preventScroll: true }); }, 0);
}
document.addEventListener('keydown', e => { if (e.key === 'Escape') dismissSheet(); });
// every function that opens a window goes through sheetWrap, so a window knows which step it is
addInSheet = sheetWrap('addInSheet', addInSheet); extrasSheet = sheetWrap('extrasSheet', extrasSheet); ownAmountSheet = sheetWrap('ownAmountSheet', ownAmountSheet); addToSheet = sheetWrap('addToSheet', addToSheet); addonsSheet = sheetWrap('addonsSheet', addonsSheet); againSheet = sheetWrap('againSheet', againSheet); boostSheet = sheetWrap('boostSheet', boostSheet); brandSheet = sheetWrap('brandSheet', brandSheet); browseSheet = sheetWrap('browseSheet', browseSheet); buildAmount = sheetWrap('buildAmount', buildAmount); buildChooser = sheetWrap('buildChooser', buildChooser); buildPick = sheetWrap('buildPick', buildPick); buildSheet = sheetWrap('buildSheet', buildSheet); clearSample = sheetWrap('clearSample', clearSample); drinkSheet = sheetWrap('drinkSheet', drinkSheet); drinkFindSheet = sheetWrap('drinkFindSheet', drinkFindSheet); drinkTypeSheet = sheetWrap('drinkTypeSheet', drinkTypeSheet); drinkTypesSheet = sheetWrap('drinkTypesSheet', drinkTypesSheet); editTile = sheetWrap('editTile', editTile); entrySheet = sheetWrap('entrySheet', entrySheet); foodSheet = sheetWrap('foodSheet', foodSheet); guessSheet = sheetWrap('guessSheet', guessSheet); helpSheet = sheetWrap('helpSheet', helpSheet); howMuchSheet = sheetWrap('howMuchSheet', howMuchSheet); installSheet = sheetWrap('installSheet', installSheet); labelSheet = sheetWrap('labelSheet', labelSheet); logSheet = sheetWrap('logSheet', logSheet); lookupCode = sheetWrap('lookupCode', lookupCode); medListSheet = sheetWrap('medListSheet', medListSheet); medQuickSheet = sheetWrap('medQuickSheet', medQuickSheet); medSheet = sheetWrap('medSheet', medSheet); medTypeSheet = sheetWrap('medTypeSheet', medTypeSheet); mgSheet = sheetWrap('mgSheet', mgSheet); newChooser = sheetWrap('newChooser', newChooser); outputSheet = sheetWrap('outputSheet', outputSheet); outAddSheet = sheetWrap('outAddSheet', outAddSheet); partAmount = sheetWrap('partAmount', partAmount); partSheet = sheetWrap('partSheet', partSheet); pasteCheck = sheetWrap('pasteCheck', pasteCheck); pasteSheet = sheetWrap('pasteSheet', pasteSheet); quickNumbers = sheetWrap('quickNumbers', quickNumbers); recipeAmount = sheetWrap('recipeAmount', recipeAmount); recipeSheet = sheetWrap('recipeSheet', recipeSheet); remindSheet = sheetWrap('remindSheet', remindSheet); scanSheet = sheetWrap('scanSheet', scanSheet); settingsSheet = sheetWrap('settingsSheet', settingsSheet); snackSheet = sheetWrap('snackSheet', snackSheet); sourcesSheet = sheetWrap('sourcesSheet', sourcesSheet); targetHelper = sheetWrap('targetHelper', targetHelper); weightSheet = sheetWrap('weightSheet', weightSheet); whenSheet = sheetWrap('whenSheet', whenSheet);

const QTY = [['A few bites', 0.25, 1], ['¼', 0.25], ['½', 0.5], ['¾', 0.75], ['1', 1], ['1½', 1.5], ['2', 2]];
// work out which size and how-many chips match an amount that was saved earlier (like "½ × 1 oz")
function findPick(ps, mult, name) {
  for (let i = 0; i < ps.length; i++) { const p = ps[i], n = p.name;
    if (name === n || name === 'a few bites of ' + n || (name || '').endsWith(' × ' + n)) { const q = mult / p.mult, few = name === 'a few bites of ' + n;
      const qi = QTY.findIndex(x => Math.abs(x[1] - q) < 1e-6 && !!x[2] === few); return { pi: i, q, qi }; } }
  return null;
}
// the amount: the result first, then sizes (only when there are several), then how much. Rarer amounts sit behind "More amounts".
const QMAIN = [2, 4, 5, 6], QMORE = [0, 1, 3];
function amountPicker(f, mult, portionName) {
  const ps = portionsOf(f), fp = findPick(ps, mult, portionName), pi = fp ? fp.pi : -1, known = pi >= 0;
  const one = ps.length === 1, moreOpen = known && (fp.qi < 0 || QMORE.includes(fp.qi));
  const pc = pieceOf(f), pm = pc && String(portionName || '').match(/^(\d+(?:\.\d+)?) (.+)$/), pcN = pm && (pm[2] === pc.many || pm[2] === pc.one) ? +pm[1] : null, pcPick = pcN == null ? null : PCOUNT.includes(pcN) ? pcN : 'x';
  const qb = i => `<button class="chip" data-q="${i}" aria-pressed="${known && fp.qi === i}" style="min-width:52px;text-align:center">${QTY[i][0]}</button>`;
  return `<div class="sum big" id="sum" role="status"></div>
    ${one ? '' : `<label class="f">Size</label><div class="chips" id="pc">${ps.map((p, i) => { const pic = picHint(f, p); return `<button class="chip" data-p="${i}" aria-pressed="${known ? i === pi : i === 0}">${esc(p.name)}${pic ? `<small class="pic">${esc(pic)}</small>` : ''}<span>${fmt(f.cal * p.mult)} cal · ${fmt1(f.pro * p.mult)} g</span></button>`; }).join('')}</div>`}
    ${pc ? `<label class="f">Or count the ${esc(pc.many)}</label><div class="chips" id="pcc">${PCOUNT.map(n => `<button class="chip" data-pn="${n}" aria-pressed="${pcPick === n}" style="min-width:44px;text-align:center">${n}</button>`).join('')}<button class="chip" data-pn="x" aria-pressed="${pcPick === 'x'}">Other</button></div><div id="pcx" ${pcPick === 'x' ? '' : 'hidden'}><label class="f" for="pcn">How many ${esc(pc.many)}</label><input class="in" id="pcn" inputmode="decimal" style="max-width:140px" value="${pcPick === 'x' ? pcN : ''}"></div>` : ''}
    <label class="f">How much</label><div class="chips" id="qc">${QMAIN.map(qb).join('')}<button class="chip add" id="qmore" aria-expanded="${moreOpen}" ${moreOpen ? 'hidden' : ''}>More amounts</button>
    <span id="qmr" style="display:${moreOpen ? 'contents' : 'none'}">${QMORE.map(qb).join('')}<button class="chip" data-q="other" aria-pressed="${known && fp.qi < 0}">Type a number</button></span></div>
    <div id="otherBox" ${known && fp.qi < 0 ? '' : 'hidden'}><div class="two"><div><label class="f" for="om">How many</label><input class="in" id="om" inputmode="decimal" placeholder="e.g. 0.3" value="${known && fp.qi < 0 ? +fp.q.toFixed(2) : ''}"></div>${f.g ? `<div><label class="f" for="og">Or grams</label><input class="in" id="og" inputmode="decimal"></div>` : ''}</div></div>`;
}
function bindAmount(sh, f, state, onChange) {
  const ps = portionsOf(f);
  const fp0 = findPick(ps, state.mult, state.portion);
  let pi = fp0 ? fp0.pi : 0, qty = fp0 ? fp0.q : 1;
  const label = (q, few) => few ? `a few bites of ${ps[pi].name}` : q === 1 ? ps[pi].name : `${multWords(q)} × ${ps[pi].name}`;
  const show = () => { const pn = ps[pi].name, n0 = fracNum(pn), pic = state.cnt || (state.est && !ps[pi].est) ? '' : picHint(f, { name: qty === 1 ? pn : n0 != null ? n0 * qty + pn.replace(/^[\d½⅓¼¾⅔⅛.]+/, '') : '' }), rnd = /round/.test(ps[pi].name);
    $('#sum', sh).innerHTML = `<b>${fmt(f.cal * state.mult)} cal · ${fmt1(f.pro * state.mult)} g protein</b>${f.est || state.est ? ' <em class="e">estimate</em>' : ''}<span>${esc(state.portion)}${f.g && !/\d g\)?$/.test(state.portion) ? ` (about ${fmt(f.g * state.mult)} g)` : ''}</span>${pic ? `<small class="pic">Picture it: about ${esc(pic)}. A rough guide, not a measurement.</small>` : rnd ? '<small class="pic">Guessed for a round of about 225 g. Check the weight on the box: a smaller round means a smaller slice.</small>' : ''}`; onChange && onChange(); };
  const qm = $('#qmore', sh); if (qm) qm.onclick = () => { qm.hidden = true; $('#qmr', sh).style.display = 'contents'; const b = sh.querySelector('#qmr [data-q]'); b && b.focus(); };
  const set = (q, few) => { state.cnt = false; qty = q; state.mult = ps[pi].mult * q; state.portion = label(q, few); state.est = !!few || !!ps[pi].est; show(); };
  sh.querySelectorAll('[data-p]').forEach(b => b.onclick = () => { sh.querySelectorAll('[data-p]').forEach(x => x.setAttribute('aria-pressed', x === b)); pi = +b.dataset.p; set(qty, state.est); });
  sh.querySelectorAll('[data-q]').forEach(b => b.onclick = () => {
    if (b.getAttribute('aria-pressed') === 'true' && b.dataset.q !== '4') {
      // tapping a chosen amount again undoes it, back to 1
      const one = sh.querySelector('[data-q="4"]'); sh.querySelectorAll('[data-q]').forEach(x => x.setAttribute('aria-pressed', x === one));
      $('#otherBox', sh).hidden = true; set(1, false); return;
    }
    sh.querySelectorAll('[data-q]').forEach(x => x.setAttribute('aria-pressed', x === b));
    if (b.dataset.q === 'other') { $('#otherBox', sh).hidden = false; $('#om', sh).focus(); return; }
    $('#otherBox', sh).hidden = true; const q = QTY[+b.dataset.q]; set(q[1], !!q[2]);
  });
  $('#om', sh).oninput = e => { const m = num(e.target.value); if (m > 0) set(m, false); };
  // counting pieces sets the amount directly; picking a size or how much clears the count, and the other way round
  const pc = pieceOf(f), pcc = $('#pcc', sh);
  const setCount = n => { qty = 1; state.mult = pc.per * n; state.portion = `${fmt1(n)} ${n === 1 ? pc.one : pc.many}`; state.est = false; state.cnt = true; sh.querySelectorAll('[data-q]').forEach(x => x.setAttribute('aria-pressed', 'false')); show(); };
  if (pcc) { pcc.onclick = ev => { const b = ev.target.closest('[data-pn]'); if (!b) return; pcc.querySelectorAll('[data-pn]').forEach(x => x.setAttribute('aria-pressed', x === b));
      if (b.dataset.pn === 'x') { $('#pcx', sh).hidden = false; $('#pcn', sh).focus(); return; } $('#pcx', sh).hidden = true; setCount(+b.dataset.pn); };
    $('#pcn', sh).oninput = e => { const n = num(e.target.value); if (n > 0) setCount(n); };
    const clearCount = () => { pcc.querySelectorAll('[data-pn]').forEach(x => x.setAttribute('aria-pressed', 'false')); $('#pcx', sh).hidden = true; };
    sh.querySelectorAll('[data-q],[data-p]').forEach(b => b.addEventListener('click', clearCount)); }
  if (pc && new RegExp(`^[\\d.]+ (${pc.one}|${pc.many})$`).test(state.portion || '')) state.cnt = true;
  const og = $('#og', sh); if (og) og.oninput = e => { const g = num(e.target.value); if (g > 0) { qty = 1; state.mult = g / f.g; state.portion = `${fmt(g)} g`; state.est = false; show(); } };
  show();
}
function notesPicker(notes) {
  return `<label class="f">Notes (optional, you can add them later too)</label><div class="chips" id="nc">${[...new Set([...QUICK_NOTES, ...notes])].map(n => `<button class="chip" data-n="${esc(n)}" aria-pressed="${notes.includes(n)}">${esc(n)}</button>`).join('')}</div>
    <div class="two" style="grid-template-columns:1fr auto"><input class="in" id="nn" placeholder="Your own note" aria-label="Your own note"><button class="go alt" id="na" style="margin:0;width:auto;padding:0 16px">Add</button></div>`;
}
function bindNotes(sh, notes) {
  const wire = () => sh.querySelectorAll('[data-n]').forEach(b => b.onclick = () => { const n = b.dataset.n, i = notes.indexOf(n); i < 0 ? notes.push(n) : notes.splice(i, 1); b.setAttribute('aria-pressed', i < 0); });
  wire();
  $('#na', sh).onclick = () => { const v = $('#nn', sh).value.trim(); if (!v) return; if (!notes.includes(v)) notes.push(v); const b = document.createElement('button'); b.className = 'chip'; b.dataset.n = v; b.textContent = v; b.setAttribute('aria-pressed', 'true'); $('#nc', sh).appendChild(b); $('#nn', sh).value = ''; wire(); };
}

// change how much of something added to a logged food (like the Brie on bread)
function partSheet(eid, i) {
  const e = S.log.find(x => x.id === eid); if (!e || !e.parts || !e.parts[i]) return;
  const p = e.parts[i], base = food(p.foodId);
  const f = { ...(base || { usual: p.portion, portions: [] }), name: p.name, cal: p.cal / p.mult, pro: p.pro / p.mult, est: p.est, fat: p.fat != null ? p.fat / p.mult : undefined, sod: p.sod != null ? p.sod / p.mult : undefined, pot: p.pot != null ? p.pot / p.mult : undefined, mg: p.mg != null ? p.mg / p.mult : undefined };
  const a = { mult: p.mult, portion: p.portion };
  openSheet(`<h2>${esc(p.name)}</h2><p class="sub">On your ${esc(e.name)}. How much?</p>${amountPicker(f, a.mult, a.portion)}
    <button class="go" id="ok">Done</button><button class="go alt" id="out">Take it off</button>`, sh => {
    bindAmount(sh, f, a);
    $('#ok', sh).onclick = () => { Object.assign(p, { mult: a.mult, portion: a.portion, cal: f.cal * a.mult, pro: f.pro * a.mult, est: !!(f.est || a.est) }); ['fat', 'sod', 'pot', 'mg'].forEach(k => { if (f[k] != null) p[k] = f[k] * a.mult; }); save(); render(); entrySheet(eid); };
    { const sb = $('#out', sh); sb.onclick = sureFn(sb, () => { e.parts.splice(i, 1); save(); render(); entrySheet(eid); }); }
  }, () => entrySheet(eid));
}

// best guess at a menu section from a food's name, for "Add and keep on my menu"
function guessGroup(f) {
  if (f.group && GROUPS.includes(f.group)) return f.group;
  const n = (f.srcName || f.name || '').toLowerCase();
  if (QUICK_RE.test(n) && !PLATE_RE.test(n)) return 'Quick protein'; if (PLANT_MILK_RE.test(n)) return 'Add-ons';
  const R = [[/butter chicken|lasagna|casserole|pizza|mac and cheese|macaroni|\bmeal\b|dinner|stew|soup|chowder|curry|chili|burrito|shepherd|pot pie|stir.fry|with rice/, 'Meals'], [/butter\b(?!milk)|syrup|mayo|sauce|dressing|\boil\b|jam|ketchup|salsa|hummus|honey|cream cheese|sour cream|gravy|spread|dip\b/, 'Add-ons'],
    [/cheese|yogurt|yoghurt|milk|kefir|ice cream|pudding/, 'Cheese and dairy'], [/chicken|beef|pork|turkey|tuna|salmon|fish|egg|ham\b|bacon|sausage|shrimp|tofu/, 'Meat, fish and eggs'],
    [/apple|banana|berr|orange|grape|mango|melon|peach|pear|plum|fruit|kiwi|pineapple|cherr|carrot|squash|zucchini|broccoli|cauliflower|spinach|green beans|\bpeas\b|beets?\b|vegetable|veggie/, 'Fruit and vegetables'], [/bread|toast|muffin|bagel|croissant|biscuit|pancake|waffle|bun\b|roll\b|cake|cookie|scone/, 'Breads and baking'],
    [/rice|pasta|noodle|potato|fries|couscous|quinoa/, 'Sides and staples'], [/chip|cracker|pretzel|\bbar\b|nut|almond|popcorn|granola|candy|chocolate/, 'Snacks']];
  const m = R.find(([r]) => r.test(n)); return m ? m[1] : 'Meals';
}
// the small toggles under the amount: what went with it, when, a note. Each opens its own short panel.
function optToggles(ids) {
  return `<div class="opts">${ids.map(([id, label, open]) => `<button class="chip" id="${id}" aria-expanded="${!!open}">${label}</button>`).join('')}</div>`;
}
function wireToggle(sh, btnId, panelId, onOpen) {
  const b = $('#' + btnId, sh), p = $('#' + panelId, sh); if (!b || !p) return;
  b.onclick = () => { const open = p.hidden; p.hidden = !open; b.setAttribute('aria-expanded', open); if (open) { onOpen && onOpen(); const i = p.querySelector('input,button'); i && i.focus({ preventScroll: true }); p.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } };
}
const timeLabel = (t, isNow) => isNow ? 'When: now' : `When: ${time12(t)}`;
/* W1 (A, 2026-12-16): "When" sits as a clear line at the top of every add window, "When: now, 10:26 am · Change",
   so the time can't be missed. Change opens the time box with quick choices. The input keeps its old id, so saving reads it as before.
   date: the day it goes on (defaults to the day on screen). */
const whenText = (t, date = day) => { const today = date === todayStr(), now = today && t === nowTime();
  return `${today && !isLate() ? '' : esc(shortDate(date)) + ', '}${now ? 'now, ' : ''}${t ? time12(t) : 'no time set'}`; };
const weekdayOf = s => parseD(s).toLocaleDateString('en-CA', { weekday: 'long' });
// A3 (A, 2026-12-19): between midnight and 4 a.m. the day on screen is the one that's ending, and the banner says so
function dayBanner(w) { const T = todayStr(), R = realToday();
  if (day === T && isLate()) return `<div class="banner late"><span>It's after midnight. Until 4 a.m., anything you ${w} counts on <b>${esc(weekdayOf(T))}</b>, the day you're finishing.</span><button data-a="aheadDay">Go to ${esc(weekdayOf(R))}</button></div>`;
  if (day > T) return `<div class="banner"><span>You're on ${esc(shortDate(day))}, the day that starts after you sleep. Anything you ${w} here goes on ${esc(shortDate(day))}.</span><button data-a="today">Back to ${esc(weekdayOf(T))}</button></div>`;
  if (day < T) return `<div class="banner"><span>You're looking at a past day. Anything you ${w} goes on ${esc(shortDate(day))}.</span><button data-a="today">Back to today</button></div>`;
  return ''; }
// A3 (A, 2026-12-19): anything logged can move or be copied to another day. It keeps its time.
const dayLinks = (copy = true) => `<div class="foot mvd"><button class="lk" type="button" data-mvd="move">Move to another day</button>${copy ? '<button class="lk" type="button" data-mvd="copy">Copy to another day</button>' : ''}</div>`;
function bindDayLinks(sh, o) { sh.querySelectorAll('[data-mvd]').forEach(b => b.onclick = () => { if (o.before) o.before(); dayMoveSheet(o, b.dataset.mvd); }); }
function dayMoveSheet(o, mode) {
  const rec = o.rec, from = rec.date, T = todayStr(), R = realToday(), mv = mode === 'move';
  const opts = [...new Set([addDays(from, -1), T, addDays(from, 1)])].filter(d => d !== from && d <= R).sort();
  let pick = from === T || from > T ? addDays(from, -1) : T;
  const lbl = d => d === T ? `${shortDate(d)} (today)` : shortDate(d);
  const btn = () => `${mv ? 'Move' : 'Copy'} to ${esc(shortDate(pick))}`;
  openSheet(`<h2>${mv ? 'Move' : 'Copy'} ${esc(o.name)}</h2><p class="sub">Now on ${esc(shortDate(from))}${rec.time ? ` at ${time12(rec.time)}` : ''}. ${mv ? 'It moves with its time and everything in it.' : 'The copy gets the same time and amounts. The one on ' + esc(shortDate(from)) + ' stays as it is.'}</p>
    <label class="f">Which day?</label><div class="chips" id="mvc">${opts.map(d => `<button class="chip" type="button" data-d="${d}" aria-pressed="${d === pick}">${esc(lbl(d))}</button>`).join('')}</div>
    <label class="f" for="mvdt">Or pick a date</label><input class="in" id="mvdt" type="date" value="${pick}" max="${R}" style="max-width:220px">
    <p class="err" id="mverr" role="alert"></p>
    <div class="stick"><button class="go" id="mvok">${btn()}</button></div>
    <div class="center"><button class="lk" id="mvback">Back</button></div>`, sh => {
    const set = d => { pick = d; $('#mvdt', sh).value = d; sh.querySelectorAll('#mvc [data-d]').forEach(b => b.setAttribute('aria-pressed', b.dataset.d === d)); $('#mvok', sh).textContent = btn(); $('#mverr', sh).textContent = ''; };
    $('#mvc', sh).onclick = ev => { const b = ev.target.closest('[data-d]'); if (b) set(b.dataset.d); };
    $('#mvdt', sh).onchange = ev => { if (ev.target.value) set(ev.target.value); };
    $('#mvback', sh).onclick = () => o.back();
    const show = () => { tab = o.tab || 'today'; viewDay = null; day = pick; render(); window.scrollTo(0, 0); };
    $('#mvok', sh).onclick = () => {
      if (!pick || pick > R) { $('#mverr', sh).textContent = 'Pick a day up to today.'; return; }
      if (mv && pick === from) { $('#mverr', sh).textContent = `It's already on ${shortDate(from)}. Pick another day.`; return; }
      const to = pick;
      if (mv) { rec.date = to; save(); closeSheet(); render(); toast(`Moved ${o.name} to ${shortDate(to)}`, () => { rec.date = from; save(); render(); }, show, 'Show that day'); return; }
      const c = JSON.parse(JSON.stringify(rec)); c.id = uid(); c.date = to; if (Array.isArray(c.notes)) c.notes = []; delete c.plan;
      o.list().push(c); save(); closeSheet(); render(); toast(`Copied ${o.name} to ${shortDate(to)}`, () => { const L = o.list(), i = L.indexOf(c); if (i >= 0) L.splice(i, 1); save(); render(); }, show, 'Show that day');
    };
  }, () => o.back());
}
function whenBar(id, t, o = {}) {
  const date = o.date || day;
  return `<div class="whenbar" data-wbd="${date}"><span class="wbt"><span class="wbi" aria-hidden="true">🕒</span><b>${o.label || 'When'}:</b> <span class="wbv">${whenText(t, date)}</span></span><button type="button" class="lk wbc" aria-expanded="false" aria-controls="${id}-p">Change</button>
    <div class="wbp" id="${id}-p" hidden><label class="f" for="${id}">${o.ask || 'What time?'}</label><div class="otm"><input class="in" id="${id}" type="time" value="${esc(t || '')}"><span class="chips"><button class="chip" type="button" data-wn="-30">30 min earlier</button><button class="chip" type="button" data-wn="-60">1 hour earlier</button><button class="chip" type="button" data-wn="now">Now</button></span></div></div></div>`;
}
document.addEventListener('click', ev => { const b = ev.target.closest && ev.target.closest('.whenbar .wbc, .whenbar [data-wn]'); if (!b) return;
  const w = b.closest('.whenbar'), p = w.querySelector('.wbp'), i = w.querySelector('input[type=time]');
  if (b.classList.contains('wbc')) { const open = p.hidden; p.hidden = !open; b.setAttribute('aria-expanded', open); b.textContent = open ? 'Done' : 'Change'; if (open) i.focus({ preventScroll: true }); return; }
  if (b.dataset.wn === 'now') i.value = nowTime();
  else { const [h, m] = (i.value || nowTime()).split(':').map(Number), t = (h * 60 + m + +b.dataset.wn + 1440) % 1440; i.value = `${pad(Math.floor(t / 60))}:${pad(t % 60)}`; }
  i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); });
const whenSync = ev => { const i = ev.target; if (!i.matches || !i.matches('.whenbar input[type=time]')) return; const w = i.closest('.whenbar');
  w.querySelector('.wbv').innerHTML = whenText(i.value, w.dataset.wbd); };
document.addEventListener('input', whenSync); document.addEventListener('change', whenSync);
// A, 2026-12-16: in a window for something already logged, a new time is saved as soon as it's picked, so closing the window can't lose it
function whenSaves(sh, id, apply) { const i = $('#' + id, sh); if (!i) return;
  i.addEventListener('change', () => { if (!i.value) return; apply(i.value); save(); render();
    setTimeout(() => { const w = i.closest('.whenbar'); if (w) w.querySelector('.wbv').innerHTML = whenText(i.value, w.dataset.wbd) + ' <span class="wbs">· saved</span>'; }, 0); }); }

// B1: one "my usual" version of a food. When the brand changes, copy the new label in here.
// D1 (A, 2026-12-10): one food can hold several brands. f.brands = [{id, brand, usual, cal, pro, ...}], f.brandId = the one in use.
// The food's own numbers are always the brand in use, so one tap logs the last brand you had.
const BRAND_KEYS = ['brand', 'usual', 'cal', 'pro', 'est', 'fat', 'sod', 'pot', 'mg', 'src', 'source', 'portions', 'g', 'code'];
const brandSnap = f => { const o = {}; BRAND_KEYS.forEach(k => { if (f[k] !== undefined) o[k] = k === 'portions' ? JSON.parse(JSON.stringify(f[k])) : f[k]; }); return o; };
function ensureBrands(f) { if (f.brands && f.brands.length) return; const v = { id: uid(), ...brandSnap(f) }; if (!v.brand) v.brand = 'My usual'; f.brand = v.brand; f.brands = [v]; f.brandId = v.id; }
function useBrand(f, bid) {
  const cur = (f.brands || []).find(x => x.id === f.brandId), to = (f.brands || []).find(x => x.id === bid); if (!to) return;
  if (cur) Object.assign(cur, brandSnap(f)); // edits made to the food since last time stay with that brand
  const { id: vid, ...v } = JSON.parse(JSON.stringify(to)); BRAND_KEYS.forEach(k => { delete f[k]; }); Object.assign(f, v); f.brandId = vid;
}
function brandSheet(id, eid, pre) {
  const f = food(id); if (!f) return; pre = pre || {};
  const e = eid ? S.log.find(x => x.id === eid) : null, B = f.brands || [];
  const pv = k => pre[k] == null || pre[k] === '' ? '' : esc(String(typeof pre[k] === 'number' ? Math.round(pre[k] * 10) / 10 : pre[k]));
  const applyToEntry = () => { if (!e) return; const m = e.mult; Object.assign(e, { name: f.brands && f.brand ? `${f.name} (${f.brand})` : f.name, portion: m === 1 ? f.usual : `${multWords(m)} × ${f.usual}`, cal: f.cal * m, pro: f.pro * m, est: !!f.est });
    ['fat', 'sod', 'pot', 'mg'].forEach(k => { if (f[k] != null) e[k] = f[k] * m; else delete e[k]; }); };
  openSheet(`<h2>${B.length > 1 ? 'Which brand?' : 'Another brand'}</h2><p class="sub">${esc(f.name)}${B.length > 1 ? `: pick the brand you ${e ? 'had' : 'have now'}, or add a new one below.` : `: bought a different brand? Scan its barcode, search for it, or type it in from the package. It's kept next to ${f.brand ? esc(f.brand) : 'the one you have now'}, so you can pick either when you add it.`} Days already logged keep their numbers${e ? ', except the one you just opened' : ''}.</p>
    ${B.length > 1 ? `<div class="chips" id="bpick">${B.map(v => `<button class="chip" data-bv="${v.id}" aria-pressed="${v.id === f.brandId}">${esc(v.brand)}<small> · ${fmt(v.cal)} cal, ${fmt1(v.pro)} g</small></button>`).join('')}</div><div class="slh" style="margin-top:14px">Add a new brand</div>` : ''}
    <div class="bways"><button class="go alt" id="bscan">${icon.scan || ''}Scan the barcode</button><button class="go alt" id="bfind" aria-expanded="false">Search for it</button></div>
    <div id="bsr" hidden><div class="srch">${icon.srch}<input id="bq" type="search" placeholder="Like Covered Bridge, or chips" autocomplete="off" aria-label="Search your foods and the food list for this brand"></div><div id="bres"></div></div>
    <p class="note" style="margin:8px 2px 0">${pre.note ? esc(pre.note) : pre.from ? `Filled in from ${esc(pre.from)}. Check it against your package.` : 'Or type it in from the package:'}</p>
    ${B.length ? '' : `<label class="f" for="bb0">Brand of the one you have now (optional)</label><input class="in" id="bb0" value="${esc(f.brand || '')}" placeholder="e.g. Lay's, Oikos, or My usual">
    <label class="f" for="bnm">Name on your menu</label><input class="in" id="bnm" value="${esc(f.name)}"><p class="note" style="margin:4px 2px 0">Tip: leave the brand out of the name, like "Plain chips", since the brand now shows under it.</p>`}
    <label class="f" for="bb">New brand</label><input class="in" id="bb" placeholder="e.g. Covered Bridge, Liberté" value="${pv('brand')}">
    <label class="f" for="bu">Serving on the label</label><input class="in" id="bu" placeholder="e.g. 175 g, ¾ cup, 1 bar" value="${pv('usual')}">
    <div class="two"><div><label class="f" for="bc">Calories</label><input class="in" id="bc" inputmode="decimal" value="${pv('cal')}"></div><div><label class="f" for="bp">Protein (g)</label><input class="in" id="bp" inputmode="decimal" value="${pv('pro')}"></div></div>
    <p class="note" style="margin:12px 0 0"><b>If listed on the label</b> (leave empty if not)</p>
    <div class="two"><div><label class="f" for="bf">Fat (g)</label><input class="in" id="bf" inputmode="decimal" value="${pv('fat')}"></div><div><label class="f" for="bs">Sodium (mg)</label><input class="in" id="bs" inputmode="decimal" value="${pv('sod')}"></div></div>
    <div class="two"><div><label class="f" for="bk">Potassium (mg)</label><input class="in" id="bk" inputmode="decimal" value="${pv('pot')}"></div>${trackOn('mg') ? `<div><label class="f" for="bm">Magnesium (mg)</label><input class="in" id="bm" inputmode="decimal" value="${pv('mg')}"></div>` : '<div></div>'}</div>
    ${pre.fromId && food(pre.fromId) ? `<label class="sw" style="border:0"><span>Take "${esc(food(pre.fromId).name)}" off my menu<small style="display:block;color:var(--mut);font-weight:400">It's a brand of this food now. Days you already logged keep it.</small></span><input type="checkbox" id="bfold" checked></label>` : ''}
    <p class="err" id="berr" role="alert"></p><button class="go" id="bok">Save the new brand</button>
    <p class="note" style="margin-top:10px">Now: ${f.brand ? esc(f.brand) + ', ' : ''}${esc(f.usual || 'usual amount')}, ${fmt(f.cal)} cal, ${fmt1(f.pro)} g protein${f.est ? ', an estimate' : ''}${f.source ? `. From: ${esc(f.source)}` : ''}.</p>
    ${B.length > 1 ? `<div class="center"><button class="lk red" id="bdel">Take ${esc(f.brand)} off this food</button></div>` : ''}`, sh => {
    $('#bscan', sh).onclick = () => scanSheet({ brandFor: f.id, eid });
    const fill = q => { const own = searchOwn(q.toLowerCase()).filter(x => !x.kind && x.id !== f.id).slice(0, 6), li = LIST ? searchList(q, 8) : [];
      return (own.length ? srcHead('Your foods', 'tap one to use its numbers') + own.map(x => `<button class="row" data-bown="${x.id}"><span>${esc(x.name)}<small>${esc(x.usual || '')}</small></span><span class="n">${tileNums(x)}</span></button>`).join('') : '')
        + (li.length ? srcHead('Full food list', 'USDA, plain foods and some brands') + li.map(i => `<button class="row" data-blst="${i}"><span>${esc(LISTP[i])}<small>${esc(listUsual(i))}</small></span><span class="n">${listNums(i)}</span></button>`).join('') : '')
        + (!own.length && !li.length ? `<p class="note" style="margin:6px 2px">Nothing found for "${esc(q)}". Scan the barcode, or type it in below.</p>` : ''); };
    $('#bfind', sh).onclick = () => { const r = $('#bsr', sh); r.hidden = !r.hidden; $('#bfind', sh).setAttribute('aria-expanded', !r.hidden); if (!r.hidden) { loadList(); $('#bq', sh).focus(); } };
    const showB = () => { const q = $('#bq', sh).value.trim(); $('#bres', sh).innerHTML = q.length > 1 ? fill(q) : ''; };
    $('#bq', sh).oninput = () => { showB(); if (!LIST) loadList().then(() => { if (document.body.contains(sh)) showB(); }); };
    $('#bres', sh).onclick = ev => { const o = ev.target.closest('[data-bown]'), l = ev.target.closest('[data-blst]'); if (!o && !l) return;
      if (o) { const x = food(o.dataset.bown); return brandSheet(f.id, eid, { brand: x.brand || x.name, usual: x.usual, cal: x.cal, pro: x.pro, fat: x.fat, sod: x.sod, pot: x.pot, mg: x.mg, code: x.code, from: `your saved ${x.name}`, fromId: !x.once && !x.removed ? x.id : null, src: x.src, source: x.source, est: x.est }); }
      const i = +l.dataset.blst, m = listMeasures(i)[0], X = LIST.foods[i], per = k => X[k] == null ? null : X[k] * m[1] / 100;
      brandSheet(f.id, eid, { brand: LISTP[i].slice(0, 40), usual: listUsual(i), cal: per(1), pro: per(2), fat: per(3), sod: per(4), pot: per(5), mg: per(6), from: 'the USDA food list', src: 'label', est: true, source: `USDA food list, listed there as "${LIST.foods[i][0]}"`, g: m[1] }); };
    const pk = $('#bpick', sh); if (pk) pk.onclick = ev => { const b = ev.target.closest('[data-bv]'); if (!b) return; useBrand(f, b.dataset.bv); applyToEntry(); save(); closeSheet(); render(); toast(e ? `Changed to ${f.brand}.` : `${f.name} now adds ${f.brand}.`); };
    const del = $('#bdel', sh); if (del) del.onclick = sureFn(del, () => { const gone = f.brandId, other = f.brands.find(x => x.id !== gone); useBrand(f, other.id); f.brands = f.brands.filter(x => x.id !== gone); if (f.brands.length < 2) { delete f.brands; delete f.brandId; } save(); closeSheet(); render(); toast(`Taken off. ${f.name} now adds ${f.brand || 'your usual'}.`); });
    $('#bok', sh).onclick = () => {
      const c = num($('#bc', sh).value), p = num($('#bp', sh).value), fat = num($('#bf', sh).value), usual = $('#bu', sh).value.trim(), brand = $('#bb', sh).value.trim().slice(0, 40), err = $('#berr', sh);
      if (!brand) return err.textContent = 'Add the brand name, so you can tell them apart.';
      if ((f.brands || []).some(v => v.brand.toLowerCase() === brand.toLowerCase())) return err.textContent = 'That brand is already here. Pick it above.';
      if (!usual) return err.textContent = 'Add the serving size from the label, like "175 g".';
      if (!(c >= 0)) return err.textContent = 'Add the calories from the label.';
      if (!(p >= 0)) return err.textContent = 'Add the protein from the label. Use 0 if there is none.';
      const b0 = $('#bb0', sh); if (b0 && b0.value.trim()) f.brand = b0.value.trim().slice(0, 40);
      const bn = $('#bnm', sh); if (bn && bn.value.trim()) f.name = bn.value.trim().slice(0, 80);
      ensureBrands(f);
      const v = { id: uid(), brand, usual, cal: c, pro: p, est: !!pre.est, src: pre.src || (f.src === 'usda' ? 'label' : f.src), source: pre.source || (pre.from === 'Open Food Facts' ? `Open Food Facts, barcode ${pre.code}, checked ${longDate(todayStr())}` : `Your label, ${brand}, entered ${longDate(todayStr())}`), portions: usual === f.usual ? JSON.parse(JSON.stringify(f.portions || [])) : [] };
      if (pre.code) v.code = pre.code; if (pre.g && usual !== f.usual) v.g = pre.g;
      const fold = $('#bfold', sh); if (fold && fold.checked) { const o = food(pre.fromId); if (o) { o.removed = true; if (o.code === pre.code) delete o.code; } }
      if (usual === f.usual && f.g) v.g = f.g;
      if (fat >= 0) v.fat = fat; { const bm = $('#bm', sh), m = bm ? num(bm.value) : NaN; if (m >= 0) v.mg = m; const so = num($('#bs', sh).value), po = num($('#bk', sh).value); if (so >= 0) v.sod = so; if (po >= 0) v.pot = po; }
      f.brands.push(v); useBrand(f, v.id); applyToEntry();
      save(); closeSheet(); render(); toast(`Saved. ${f.name} now adds ${brand}. Pick a brand on its amount screen.`);
    };
  });
}

function logSheet(id, opts = {}) {
  const f = food(id); if (!f) return;
  if (isLeft(f)) return glassSheet(f.id);
  if (isBuild(f.kind)) return buildSheet(f.kind);
  const mu = myUsual(f), pk = opts.pick && (f.portions || []).find(p => p.name === opts.pick);
  const st = pk ? { mult: pk.mult, portion: pk.name } : mu ? { mult: mu.mult, portion: mu.name } : { mult: 1, portion: f.usual || 'usual amount' }, notes = [], extras = [];
  const ucx = useCounts(), onMenu = !f.once && !f.removed, dayWord = day === todayStr() ? 'today' : esc(shortDate(day));
  const xOn = groupOf(f) === 'Add-ons' ? [] : addonFoods().filter(a => a.id !== f.id).sort((a, b) => (ucx[b.id] || 0) - (ucx[a.id] || 0) || a.name.localeCompare(b.name));
  const t0 = opts.time || defTime(), isNow = day === todayStr() && !logAt();
  const grp = opts.group || guessGroup(f);
  // C1 (A, 2026-12-15): the brand row always shows, so another brand is easy to find. The last one used is picked.
  const brRow = `<div class="chips brow" id="lbr" aria-label="Brand"><span class="bl">Brand</span>${f.brands && f.brands.length > 1 ? f.brands.map(v => `<button class="chip" data-bv="${v.id}" aria-pressed="${v.id === f.brandId}">${esc(v.brand)}</button>`).join('') : f.brand ? `<button class="chip" aria-pressed="true" disabled>${esc(f.brand)}</button>` : ''}<button class="chip add" id="lbadd">+ Another brand</button></div>`;
  openSheet(`<h2>${esc(f.name)}</h2>${whenBar('tm', t0, { ask: 'When did you have it?' })}${brRow}${amountPicker(f, st.mult, st.portion)}${f.batchLeft || isLeft(f) ? '' : `<button class="lk myamt" id="myamt">+ My own amount, like my bowl</button>`}
    ${optToggles([...(groupOf(f) !== 'Add-ons' ? [['tgx', '+ On it or with it']] : []), ['tgn', '+ Note']])}
    <div class="optp" id="px" hidden><div class="chips" id="xon">${xOn.map(a => `<button class="chip" data-x="${a.id}" aria-pressed="false">${esc(a.name)}</button>`).join('')}<button class="chip add" id="xmore">+ Something else</button><button class="chip add" id="xedit">Edit my add-ons</button></div><div id="xamt"></div></div>
    <div class="optp" id="pn" hidden>${notesPicker(notes)}</div>
    ${onMenu ? `<div class="stick"><button class="go" id="ok">Add to ${dayWord}</button></div>`
      : `<div class="stick"><button class="go" id="okm">${addKeep(dayWord)}</button><button class="go alt" id="ok" style="margin-top:8px">Just this once</button></div><p class="note" style="margin:6px 2px 0">"Keep on my menu" puts it in ${esc(grp)} for one tap next time. "Just this once" is for one-offs, like a pat of butter.</p>`}
    <div class="foot">${opts.menuOnly || !onMenu ? `<button class="lk" id="mo">Just keep it on my menu</button>` : ''}${f.recipe || f.src === 'recipe' ? `<button class="lk" id="edr">Change the ingredients</button>` : ''}${f.src === 'usda' ? '' : `<button class="lk" id="ed">Change this food</button>`}</div>
    ${f.src === 'usda' ? `<p class="note center" style="margin:0">Numbers from the USDA food list${f.srcName && f.srcName !== f.name ? `, where it's called "${esc(f.srcName)}"` : ''}.</p>` : ''}`, sh => {
    bindAmount(sh, f, st); bindNotes(sh, notes);
    wireToggle(sh, 'tgx', 'px'); wireToggle(sh, 'tgn', 'pn');
    const XM = [['½', 0.5], ['1', 1], ['2', 2], ['3', 3]];
    const xPortion = x => x.mult === 1 ? (x.f.usual || 'usual amount') : `${XM.find(m => m[1] === x.mult)[0]} × ${x.f.usual || 'usual amount'}`;
    const drawX = () => { const el = $('#xamt', sh); if (!el) return;
      el.innerHTML = extras.length ? extras.map(x => `<div class="xr"><span>${esc(x.f.name)}<small>${fmt(x.f.cal * x.mult)} cal · ${fmt1(x.f.pro * x.mult)} g</small></span><div class="seg sm" data-xid="${x.f.id}">${XM.map(([l, m]) => `<button data-xm="${m}" aria-pressed="${x.mult === m}">${l}</button>`).join('')}</div></div>`).join('')
        + `<p class="note" style="margin:4px 2px 0">Amounts are times your usual. Together: <b>${fmt(f.cal * st.mult + extras.reduce((a, x) => a + x.f.cal * x.mult, 0))} cal · ${fmt1(f.pro * st.mult + extras.reduce((a, x) => a + x.f.pro * x.mult, 0))} g protein</b></p>` : '';
      const tg = $('#tgx', sh); if (tg) tg.textContent = extras.length ? `With ${extras.length === 1 ? extras[0].f.name : extras.length + ' things'}` : '+ On it or with it'; };
    const xon = $('#xon', sh);
    if (xon) xon.onclick = ev => { const b = ev.target.closest('[data-x]'); if (!b) return; const i = extras.findIndex(x => x.f.id === b.dataset.x);
      if (i >= 0) extras.splice(i, 1); else extras.push({ f: food(b.dataset.x), mult: 1 }); b.setAttribute('aria-pressed', i < 0); drawX(); };
    const xa = $('#xamt', sh); if (xa) xa.onclick = ev => { const b = ev.target.closest('[data-xm]'); if (!b) return; const x = extras.find(y => y.f.id === b.parentElement.dataset.xid); x.mult = +b.dataset.xm; drawX(); };
    const logIt = () => { const e = makeEntry(f, st.mult, st.portion, day, $('#tm', sh).value || nowTime(), notes, st.est);
      if (extras.length) e.parts = extras.map(x => { const p = ingPart(x.f, x.mult, xPortion(x)); delete p.slot; return p; });
      S.log.push(e); save(); query = ''; return e; };
    const done = (e, extra = '') => { closeSheet(); render(); toast(`Added ${e.name}${extras.length ? ' with ' + extras.map(x => x.f.name).join(', ') : ''} at ${time12(e.time)}${extra}`, () => { S.log = S.log.filter(x => x.id !== e.id); save(); render(); }, () => entrySheet(e.id), 'Change', extras.length ? [] : mealMore(e)); };
    $('#ok', sh).onclick = () => done(logIt());
    const okm = $('#okm', sh); if (okm) okm.onclick = () => { f.once = false; delete f.removed; f.group = grp; const e = logIt(); done(e, `. It's on your menu in ${grp}`); };
    const mo = $('#mo', sh); if (mo) mo.onclick = () => { f.once = false; delete f.removed; f.group = grp; save(); closeSheet(); render(); toast(`${f.name} is on your menu in ${grp}.`, () => { f.once = true; save(); render(); }, () => foodSheet(f.id), 'Change'); };
    const xm = $('#xmore', sh); if (xm) xm.onclick = () => { const e = logIt(); render(); addToSheet(e.id); };
    const xe = $('#xedit', sh); if (xe) xe.onclick = () => addonsSheet(() => logSheet(f.id, opts));
    const br = $('#brand', sh); if (br) br.onclick = () => brandSheet(f.id);
    const lbr = $('#lbr', sh); if (lbr) lbr.onclick = ev => { if (ev.target.closest('#lbadd')) return brandSheet(f.id); const b = ev.target.closest('[data-bv]'); if (!b || b.dataset.bv === f.brandId) return; useBrand(f, b.dataset.bv); save(); logSheet(f.id, opts); };
    const ed = $('#ed', sh); if (ed) ed.onclick = () => foodSheet(f.id);
    const edr = $('#edr', sh); if (edr) edr.onclick = () => editRecipe(f.id);
    const xCal = () => f.cal * st.mult + extras.reduce((a, x) => a + x.f.cal * x.mult, 0);
    bigCheck(sh, $('#ok', sh), xCal, 'Check the amount, or whether the numbers are for one serving.'); bigCheck(sh, $('#okm', sh), xCal, 'Check the amount, or whether the numbers are for one serving.');
    const ma = $('#myamt', sh); if (ma) ma.onclick = () => { const tm = $('#tm', sh).value; ownAmountSheet(f.id, name => logSheet(f.id, { ...opts, pick: name, time: tm })); };
  });
}

/* ---------- "My bowl" (A, 2026-12-16): measure a usual bowl, glass or handful once, and it's one tap after that.
   It's saved as one of the food's own amounts (everyday portion words, decided 2026-11-30). Three ways to measure:
   count the pieces, compare it with the serving on the label (the food's usual amount), or weigh it. ---------- */
const myUsual = f => f && f.myUsual && (f.portions || []).find(p => p.name === f.myUsual) || null;
function ownAmountSheet(fid, back) {
  const f = food(fid); if (!f) return;
  const pc = pieceOf(f), canG = f.g > 0, st = { name: 'My bowl', how: pc ? 'count' : 'label', mult: null, usual: false };
  const NAMES = ['My bowl', 'My small bowl', 'My big bowl', 'My handful', 'My plate', 'My glass', 'My mug'];
  const CMP = [['½', .5], ['1', 1], ['1½', 1.5], ['2', 2], ['2½', 2.5], ['3', 3], ['4', 4]];
  const sum = () => st.mult > 0 ? `<b>${fmt(f.cal * st.mult)} cal · ${fmt1(f.pro * st.mult)} g protein</b>${f.est ? ' <em class="e">estimate</em>' : ''}<span>${esc(st.name)}${f.g ? `, about ${fmt(f.g * st.mult)} g` : ''}${pc ? `, about ${fmt(st.mult / pc.per)} ${esc(pc.many)}` : ''}</span>` : '<span>Measure it one of the ways above to see the numbers.</span>';
  const how = () => st.how === 'count' ? `<label class="f" for="oac">How many ${esc(pc.many)} fill it?</label><input class="in" id="oac" inputmode="numeric" placeholder="Count once, then you never have to again" style="max-width:280px">
      <p class="note" style="margin:4px 2px 0">Worked out from ${esc(f.usual || 'the usual amount')}.${f.est ? ' That one is an estimate, so your bag\'s label may say a little different.' : ''}</p>`
    : st.how === 'label' ? `<label class="f">Compared with ${esc(f.usual || 'the usual amount')}, it's about</label><div class="chips" id="oal">${CMP.map(([l, m]) => `<button class="chip" data-m="${m}" aria-pressed="${st.mult === m}" style="min-width:52px;text-align:center">${l}×</button>`).join('')}</div>
      <p class="note" style="margin:4px 2px 0">Tip: pour the label's serving into your bowl once (a kitchen scale helps), and see how much more fills it. A bag lists a serving in grams, and often about how many pieces that is.</p>`
    : `<label class="f" for="oag">How many grams? (fill it and weigh it once)</label><input class="in" id="oag" inputmode="numeric" placeholder="e.g. 60" style="max-width:200px">`;
  openSheet(`<h2>My own amount</h2><p class="sub">${esc(f.name)}. Measure your usual bowl, glass or handful once. After that it's one tap, and the app does the math.</p>
    <label class="f">Call it</label><div class="chips" id="oan">${NAMES.map(n => `<button class="chip" data-n="${esc(n)}" aria-pressed="${st.name === n}">${esc(n)}</button>`).join('')}</div>
    <input class="in" id="oant" maxlength="30" placeholder="Or type a name, like cereal bowl" style="margin-top:6px">
    <label class="f">How do you want to measure it?</label><div class="seg" id="oah">${pc ? `<button data-h="count" aria-pressed="${st.how === 'count'}">Count the ${esc(pc.many)}</button>` : ''}<button data-h="label" aria-pressed="${st.how === 'label'}">Compare with the label</button>${canG ? `<button data-h="g" aria-pressed="${st.how === 'g'}">Weigh it</button>` : ''}</div>
    <div id="oab">${how()}</div>
    <div class="sum big" id="oas" style="margin-top:10px">${sum()}</div>
    <label class="sw" style="border:0"><span>Make it my usual amount<small style="display:block;color:var(--mut);font-weight:400">Tapping ${esc(f.name)} on my menu adds this amount</small></span><input type="checkbox" id="oau"></label>
    <p class="err" id="oae" role="alert"></p>
    <button class="go" id="oaok">Save my amount</button>`, sh => {
    const upd = () => { $('#oas', sh).innerHTML = sum(); };
    const bindHow = () => {
      const c = $('#oac', sh); if (c) c.oninput = () => { const n = num(c.value); st.mult = n > 0 ? n * pc.per : null; upd(); };
      const g = $('#oag', sh); if (g) g.oninput = () => { const n = num(g.value); st.mult = n > 0 ? n / f.g : null; upd(); };
      const l = $('#oal', sh); if (l) l.onclick = ev => { const b = ev.target.closest('[data-m]'); if (!b) return; st.mult = +b.dataset.m; l.querySelectorAll('[data-m]').forEach(x => x.setAttribute('aria-pressed', x === b)); upd(); }; };
    bindHow();
    $('#oan', sh).onclick = ev => { const b = ev.target.closest('[data-n]'); if (!b) return; st.name = b.dataset.n; $('#oant', sh).value = ''; sh.querySelectorAll('[data-n]').forEach(x => x.setAttribute('aria-pressed', x === b)); upd(); };
    $('#oant', sh).oninput = ev => { const v = ev.target.value.trim(); if (v) { st.name = v; sh.querySelectorAll('[data-n]').forEach(x => x.setAttribute('aria-pressed', 'false')); } upd(); };
    $('#oah', sh).onclick = ev => { const b = ev.target.closest('[data-h]'); if (!b) return; st.how = b.dataset.h; st.mult = null; sh.querySelectorAll('[data-h]').forEach(x => x.setAttribute('aria-pressed', x === b)); $('#oab', sh).innerHTML = how(); bindHow(); upd(); };
    $('#oaok', sh).onclick = () => {
      if (!(st.mult > 0)) { $('#oae', sh).textContent = 'Measure it first: count, compare or weigh.'; return; }
      const nm = st.name.trim().slice(0, 30) || 'My bowl';
      f.portions = (f.portions || []).filter(p => p.name.toLowerCase() !== nm.toLowerCase()); f.portions.push({ name: nm, mult: Math.round(st.mult * 1000) / 1000 });
      if ($('#oau', sh).checked) f.myUsual = nm;
      save(); render(); toast(`Saved "${nm}" for ${f.name}.${$('#oau', sh).checked ? ' Tapping it on your menu now adds this amount.' : ''}`);
      if (back) back(nm); else closeSheet(); };
  });
}

/* ---------- B1 (A, 2026-12-15): a glass (or bowl) from a batch ---------- */
const cupsWord = v => { const q = Math.round((+v || 0) * 4) / 4, w = Math.floor(q), fr = { 0: '', 0.25: '¼', 0.5: '½', 0.75: '¾' }[q - w], n = (w ? String(w) : '') + fr; return `${n || '0'} ${q > 0 && q <= 1 ? 'cup' : 'cups'}`; };
// about how many cups a blended batch makes. A rough guess, so the person checks it against the jug: frozen fruit has air between the pieces,
// leaves pack down, and a scoop of powder adds only a little. Liquids, yogurt and nut butters count as measured.
function partCups(p) {
  const f = food(p.foodId) || {}, nm = `${f.srcName || ''} ${f.name || p.name || ''}`.toLowerCase(); let t = String(p.portion || '').toLowerCase(), k = 1;
  const x = t.match(/^([\d.½¼¾⅓⅔]+) × (.+)$/); if (x) { k = fracNum(x[1]) || 1; t = x[2]; }
  let c = null; const u = unitOf(t);
  if (u) c = u.unit === 'cup' ? u.q : u.unit === 'tbsp' ? u.q / 16 : u.unit === 'tsp' ? u.q / 48 : u.q * 0.15;
  else { const ml = t.match(/(\d+)\s*ml\b/); if (ml) c = +ml[1] / 240; }
  if (c == null && /banana/.test(nm)) c = (fracNum(t) || 1) * (/small/.test(t) ? 0.4 : /large/.test(t) ? 0.6 : 0.5);
  if (c == null && /powder|whey|scoop/.test(nm + t)) c = 0.15 * (fracNum(t) || 1);
  if (c == null && f.g > 0 && p.mult) c = f.g * p.mult / 240;
  if (c == null) return 0;
  if (/frozen/.test(nm + ' ' + t)) c *= 0.65;
  if (/spinach|kale|lettuce|greens/.test(nm)) c *= 0.25;
  return c * k;
}
const estCups = parts => { const v = parts.reduce((a, p) => a + partCups(p), 0); return v > 0 ? Math.max(0.5, Math.round(v * 4) / 4) : 0; };
const batchTileSub = f => { const r = leftOf(f), until = f.until ? `, until ${shortDate(f.until)}` : '';
  return f.cups ? `${cupsWord(r * f.cups)} left${until}` : r > 0.99 ? `the whole batch${until}` : `about ${Math.round(r * 100)}% left${until}`; };
// "my glass": set once, then it's one of the amounts (portion words decided 2026-11-30)
const glassSetter = open => `<button class="lk" data-glass="ask" style="min-height:36px;font-size:calc(var(--u)*13.5);padding:0 2px">${S.myGlass ? `My glass holds ${cupsWord(S.myGlass)}. Change` : 'How much does your usual glass hold?'}</button>
  ${open ? `<div class="chips" style="margin-top:2px">${[0.75, 1, 1.25, 1.5, 2, 2.5].map(v => `<button class="chip" data-glass="${v}" aria-pressed="${S.myGlass === v}">${cupsWord(v)}</button>`).join('')}</div><p class="note" style="margin:2px 2px 0">Pour water into it once and tip it into a measuring cup. Saved for next time.</p>` : ''}`;
const glassClick = (ev, toggle, pick) => { const b = ev.target.closest('[data-glass]'); if (!b) return false; if (b.dataset.glass === 'ask') toggle(); else { S.myGlass = +b.dataset.glass; save(); pick(S.myGlass); } return true; };
function glassSheet(fid, eid) {
  const f = food(fid); if (!f) return; const e = eid ? S.log.find(x => x.id === eid) : null;
  const avail = () => leftOf(f) + (e ? e.mult : 0), cups = f.cups || 0, isToday = (e ? e.date : day) === todayStr();
  const st = { mult: e ? e.mult : 0, cupsHad: e && e.cups != null ? e.cups : null, ask: false, time: e ? e.time : defTime() }, notes = e ? [...(e.notes || [])] : [];
  const opts = () => { const A = avail();
    if (cups) { const L = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2], g = S.myGlass, o = L.filter(c => c / cups < A - 0.01).map(c => [cupsWord(c) + (g && Math.abs(g - c) < .01 ? ' · my glass' : ''), c / cups, c]);
      if (g && !L.some(c => Math.abs(g - c) < .01) && g / cups < A - 0.01) o.push([`My glass · ${cupsWord(g)}`, g / cups, g]);
      return [...o.sort((a, b) => a[1] - b[1]), [`All that's left · ${cupsWord(A * cups)}`, A, A * cups, 1]]; }
    const old = !f.batchLeft, base = old ? 1 : 1; // older leftovers count from what was left when they were made
    const o = old ? [['Half of what\'s left', A / 2], ...(f.portions || []).filter(p => !/what's left/.test(p.name) && p.mult < A - 0.01).map(p => [p.name, p.mult])]
      : [['¼ of the batch', .25 * base], ['⅓ of the batch', base / 3], ['½ of the batch', .5 * base]].filter(x => x[1] < A - 0.01);
    return [...o, ['All that\'s left', A, null, 1]]; };
  // start on what this glass was, or your usual glass, or 1 cup
  if (!e) { const O = opts(), want = cups ? (S.lastGlass || S.myGlass || 1) : null, hit = want ? O.find(o => o[2] != null && !o[3] && Math.abs(o[2] - want) < .01) : null;
    const pick = hit || (cups ? O.find(o => !o[3] && Math.abs(o[2] - 1) < .01) : null) || O[0]; /* never assume the whole rest (A, 2026-12-15) */ st.mult = pick[1]; st.cupsHad = pick[2] != null ? pick[2] : null; st.lbl = pick[0]; }
  const sumH = () => { const rest = Math.max(0, avail() - st.mult);
    return `<b>${fmt(f.cal * st.mult)} cal · ${fmt1(f.pro * st.mult)} g protein</b>${f.est ? ' <em class="e">estimate</em>' : ''}<span>${cups && st.cupsHad != null ? cupsWord(st.cupsHad) : esc(st.lbl || '')}. Left after this: ${cups ? cupsWord(rest * cups) : rest < 0.02 ? 'none' : `about ${Math.round(rest * 100)}% of the batch`}</span>`; };
  const chips = () => opts().map(([l, m, c, all], i) => `<button class="chip" data-gm="${i}" aria-pressed="${Math.abs(m - st.mult) < .005}">${esc(l)}</button>`).join('');
  const made = f.made ? (f.made === todayStr() ? 'today' : shortDate(f.made)) : '';
  openSheet(`<h2>${esc(f.name)}</h2>${whenBar('tm', st.time, { date: e ? e.date : day, ask: 'When did you have it?' })}<p class="sub">How much did you have?${made ? ` From the batch made ${esc(made)}${cups ? `, about ${cupsWord(cups)} in all` : ''}.` : ''}</p>
    <div class="sum big" id="gsum">${sumH()}</div>
    <div class="chips" id="gch">${chips()}</div>
    ${cups ? `<div id="gset">${glassSetter(false)}</div>` : ''}
    ${optToggles([['tgn', notes.length ? `Notes (${notes.length})` : '+ Note', notes.length]])}
    <div class="optp" id="pn" ${notes.length ? '' : 'hidden'}>${notesPicker(notes)}</div>
    <div class="stick"><button class="go" id="gok">${e ? 'Save changes' : `Add to ${isToday ? 'today' : esc(shortDate(day))}`}</button></div>
    ${cups ? `<details class="more" style="margin-top:10px"><summary>The batch made a different amount?</summary><p class="note" style="margin:6px 2px">${f.cupsSure ? 'Set from your jug.' : 'This was a guess from what went in.'} Fix it here and every glass from this batch is worked out again.</p><div class="cupset"><button class="chip" data-bc="-1" aria-label="A quarter cup less">−</button><b id="gbc">${cupsWord(cups)}</b><button class="chip" data-bc="1" aria-label="A quarter cup more">+</button></div></details>` : ''}
    <div class="foot">${e ? `<button class="lk red" id="gdel">Remove from ${isToday ? 'today' : 'this day'}</button>` : `<button class="lk" id="gend">Take it off my menu</button>`}</div>${e ? dayLinks() : ''}
    <p class="note center" style="margin:6px 0 0">${esc(f.source || '')}</p>`, sh => {
    bindNotes(sh, notes); wireToggle(sh, 'tgn', 'pn');
    const draw = () => { $('#gch', sh).innerHTML = chips(); $('#gsum', sh).innerHTML = sumH(); };
    $('#gch', sh).onclick = ev => { const b = ev.target.closest('[data-gm]'); if (!b) return; const o = opts()[+b.dataset.gm]; st.mult = o[1]; st.cupsHad = o[2] != null ? o[2] : null; st.lbl = o[0]; draw(); };
    const gs = $('#gset', sh); if (gs) gs.onclick = ev => glassClick(ev, () => { st.ask = !st.ask; gs.innerHTML = glassSetter(st.ask); }, v => { st.ask = false; gs.innerHTML = glassSetter(false); if (v / cups <= avail() + 0.001) { st.mult = Math.min(avail(), v / cups); st.cupsHad = st.mult * cups; st.lbl = cupsWord(st.cupsHad); } draw(); });
    sh.querySelectorAll('[data-bc]').forEach(b => b.onclick = () => { f.cups = Math.max(0.5, Math.round((f.cups + 0.25 * +b.dataset.bc) * 4) / 4); f.cupsSure = true; rescaleBatch(f); save(); render(); glassSheet(fid, eid); });
    $('#gok', sh).onclick = () => {
      if (!(st.mult > 0)) return;
      const lbl = cups && st.cupsHad != null ? (Math.abs(st.mult - avail()) < .005 ? `all that's left (${cupsWord(st.cupsHad)})` : cupsWord(st.cupsHad)) : (st.lbl || '').toLowerCase().replace(/ · .*$/, '');
      const t = $('#tm', sh).value || st.time, n = makeEntry(f, st.mult, lbl, e ? e.date : day, t, notes);
      if (cups && st.cupsHad != null) { n.cups = st.cupsHad; if (!/all that/.test(lbl)) S.lastGlass = st.cupsHad; }
      if (e) { const keep = { id: e.id, date: e.date }; Object.keys(e).forEach(k => delete e[k]); Object.assign(e, n, keep); save(); closeSheet(); render(); toast(`Saved. ${batchTileSub(f).replace(/, until.*$/, '')}.`); return; }
      S.log.push(n); save(); query = ''; closeSheet(); markAdded(f.id); render();
      toast(`Added ${cups && st.cupsHad != null ? cupsWord(st.cupsHad) + ' of ' : ''}${f.name}. ${leftOf(f) < 0.02 ? 'That finishes the batch.' : batchTileSub(f).replace(/, until.*$/, '') + '.'}`, () => { S.log = S.log.filter(x => x.id !== n.id); save(); render(); }, () => glassSheet(f.id, n.id), 'Change');
    };
    bigCheck(sh, $('#gok', sh), () => f.cal * st.mult, 'Check how much you had.', e ? 'It\'s right, save it' : undefined);
    if (e) whenSaves(sh, 'tm', v => { e.time = v; st.time = v; });
    if (e) bindDayLinks(sh, { rec: e, name: e.name, list: () => S.log, back: () => glassSheet(fid, e.id) });
    const dl = $('#gdel', sh); if (dl) dl.onclick = sureFn(dl, () => { const i = S.log.indexOf(e); S.log.splice(i, 1); save(); closeSheet(); render(); toast(`Removed ${e.name}`, () => { S.log.splice(i, 0, e); save(); render(); }); });
    const en = $('#gend', sh); if (en) en.onclick = sureFn(en, () => { const was = f.until; f.until = addDays(todayStr(), -1); save(); closeSheet(); render(); toast(`${f.name} is off your menu. Glasses you logged stay in your diary.`, () => { f.until = was; save(); render(); }); });
  });
}
// the jug says the batch made a different amount: each glass keeps its cups, so its share of the batch (and its numbers) is worked out again
function rescaleBatch(f) {
  f.usual = `${cupsWord(f.cups)} in the batch`; f.source = (f.source || '').replace(/ It made about [^.]*\./, ` It made about ${cupsWord(f.cups)}, from your jug.`);
  S.log.filter(e => e.foodId === f.id && e.cups != null).forEach(e => { const m = Math.min(1, e.cups / f.cups), n = makeEntry(f, m, e.portion, e.date, e.time, e.notes); Object.assign(e, { mult: m, cal: n.cal, pro: n.pro }); ['fat', 'sod', 'pot', 'mg'].forEach(k => { if (n[k] != null) e[k] = n[k]; }); });
}
// Change after any add (A, 2026-12-16): opens the same window as tapping the entry in Today
function changeEntry(eid) { const le = S.log.find(x => x.id === eid); if (!le) return; return isBuild(le.kind) ? buildSheet(le.kind, le.id) : entrySheet(eid); }
function entrySheet(eid) {
  const e = S.log.find(x => x.id === eid); if (!e) return;
  if (!e.parts?.length && isLeft(food(e.foodId))) return glassSheet(e.foodId, e.id);
  const base = food(e.foodId) || { usual: e.portion, portions: [] };
  // work from the numbers this entry was logged with, so editing it never pulls in later changes to the food
  const f = { ...base, id: e.foodId, name: e.name, cal: e.cal / e.mult, pro: e.pro / e.mult, est: e.est, fat: e.fat != null ? e.fat / e.mult : undefined, sod: e.sod != null ? e.sod / e.mult : undefined, pot: e.pot != null ? e.pot / e.mult : undefined, mg: e.mg != null ? e.mg / e.mult : undefined };
  const st = { mult: e.mult, portion: e.portion }, notes = [...e.notes], parts = e.parts || [];
  openSheet(`<h2>${esc(e.name)}</h2>${whenBar('tm', e.time, { date: e.date, ask: 'When did you have it?' })}${amountPicker(f, e.mult, e.portion)}${food(e.foodId) && !food(e.foodId).kind && !food(e.foodId).batchLeft && !isLeft(food(e.foodId)) && !parts.length ? `<button class="lk myamt" id="myamt">+ My own amount, like my bowl</button>` : ''}
    ${parts.length ? `<label class="f">With it</label><div class="ls">${parts.map((p, i) => `<div class="row"><button class="prt" data-ep="${i}"><span>${esc(p.name)}<small>${esc(p.portion)} · ${fmt(p.cal)} cal · ${fmt1(p.pro)} g · <b>change</b></small></span></button><button class="ic" data-rp="${i}" aria-label="Take off ${esc(p.name)}">×</button></div>`).join('')}</div>` : ''}
    ${optToggles([['addto', '+ On it or with it'], ['tgn', notes.length ? `Notes (${notes.length})` : '+ Note', notes.length]])}
    <div class="optp" id="pn" ${notes.length ? '' : 'hidden'}>${notesPicker(notes)}</div>
    <div class="stick"><button class="go" id="ok">Save changes</button></div>
    <div class="foot">${food(e.foodId) && !food(e.foodId).kind ? '<button class="lk" id="brand">Different brand?</button>' : ''}${parts.length ? '<button class="lk" id="savemenu">Keep this combination on my menu</button>' : ''}${e.date !== todayStr() ? '<button class="lk" id="again1">Have it again today</button>' : ''}<button class="lk red" id="del">Remove from ${e.date === todayStr() ? 'today' : 'this day'}</button></div>${dayLinks()}`, sh => {
    const ag = $('#again1', sh); if (ag) ag.onclick = () => { const c = copyEntry(e, todayStr(), nowTime()); S.log.push(c); save(); closeSheet(); render(); toast(`Added ${e.name} to today`, () => { S.log = S.log.filter(x => x.id !== c.id); save(); render(); }, () => changeEntry(c.id), 'Change'); };
    bindAmount(sh, f, st); bindNotes(sh, notes);
    wireToggle(sh, 'tgn', 'pn');
    const ma = $('#myamt', sh); if (ma) ma.onclick = () => { keep(); save(); ownAmountSheet(e.foodId, () => entrySheet(e.id)); };
    whenSaves(sh, 'tm', v => { e.time = v; });
    const keep = () => { Object.assign(e, { mult: st.mult, portion: st.portion, cal: f.cal * st.mult, pro: f.pro * st.mult, time: $('#tm', sh).value || e.time, notes, est: !!(f.est || st.est) }); if (f.fat != null) e.fat = f.fat * st.mult; if (f.sod != null) e.sod = f.sod * st.mult; if (f.pot != null) e.pot = f.pot * st.mult; if (f.mg != null) e.mg = f.mg * st.mult; save(); };
    $('#addto', sh).onclick = () => { keep(); addToSheet(e.id); };
    bindDayLinks(sh, { rec: e, name: e.name, list: () => S.log, back: () => entrySheet(e.id), before: keep });
    sh.querySelectorAll('[data-rp]').forEach(b => b.onclick = () => { keep(); e.parts.splice(+b.dataset.rp, 1); save(); render(); entrySheet(e.id); });
    sh.querySelectorAll('[data-ep]').forEach(b => b.onclick = () => { keep(); partSheet(e.id, +b.dataset.ep); });
    const sm = $('#savemenu', sh); if (sm) sm.onclick = () => { keep(); saveCombo(e); };
    const br = $('#brand', sh); if (br) br.onclick = () => { keep(); brandSheet(e.foodId, e.id); };
    $('#ok', sh).onclick = () => { keep(); closeSheet(); render(); toast('Saved'); };
    bigCheck(sh, $('#ok', sh), () => f.cal * st.mult + parts.reduce((a, p) => a + (p.cal || 0), 0), 'Check the amount.', 'It\'s right, save it');
    { const dl = $('#del', sh); dl.onclick = sureFn(dl, () => { const i = S.log.indexOf(e); S.log.splice(i, 1); save(); closeSheet(); render(); toast(`Removed ${e.name}`, () => { S.log.splice(i, 0, e); save(); render(); }); }); }
  });
}

/* ---------- "add to it": extras on a logged food, one line, one total ---------- */
function addToSheet(eid, q) {
  const e = S.log.find(x => x.id === eid); if (!e) return;
  e.parts = e.parts || [];
  let allAdd = false; // your 12 most used add-ons show first; the rest fold behind "Show all"
  const total = () => `${fmt(sumOf(e, 'cal'))} cal · ${fmt1(sumOf(e, 'pro'))} g protein`;
  openSheet(`<h2>Add to ${esc(e.name)}</h2><p class="sub">Toppings, extras, anything that went with it.</p>
    <div class="sum" style="display:block"><div style="font-weight:700">${esc(e.name)}</div>${e.parts.map(p => `<div style="font-weight:400;font-size:calc(var(--u)*14)">+ ${esc(p.name)}, ${esc(p.portion)}</div>`).join('')}<div style="margin-top:6px">Together: ${total()}${entryEst(e) ? ' <em class="e">estimate</em>' : ''}</div></div>
    <div class="srch">${icon.srch}<input id="aq" type="search" placeholder="Search, like maple syrup or banana" autocomplete="off" aria-label="Search for something to add" value="${esc(q || '')}"></div>
    <div id="ares"></div>
    <div class="stick"><button class="go" id="done">Done</button></div>
    ${e.parts.length ? '<div class="center"><button class="lk" id="savemenu">Keep this combination on my menu</button></div>' : ''}`, sh => {
    const draw = () => {
      const v = $('#aq', sh).value.trim().toLowerCase();
      const uc = useCounts();
      const own = v ? searchOwn(v).sort((a, b) => isAddon(b) - isAddon(a))
        : addonFoods().sort((a, b) => (uc[b.id] || 0) - (uc[a.id] || 0) || a.name.localeCompare(b.name));
      const br = v ? brandOf(v) : null, lh = v ? (br ? br.idx.slice().sort((a, b) => sideRank(LISTP[b]) - sideRank(LISTP[a])) : searchList(v, 10)) : [];
      $('#ares', sh).innerHTML = !v && !own.length ? `<p class="note" style="margin:6px 2px">Search above for anything that went with it. Tick "Keep as one of my add-ons" and it shows here next time.</p>` : !v && own.length ? `<div class="mh" style="margin:6px 2px"><span role="heading" aria-level="2">Your add-ons</span><button class="lk" id="aedit" style="min-height:36px;font-size:calc(var(--u)*14)">Edit my add-ons</button></div><div class="chips">${(!v && own.length > 12 && !allAdd ? own.slice(0, 12) : own).map(f => `<button class="chip" data-pick="${f.id}">${esc(f.name)}<span>${esc(f.usual || '')}</span></button>`).join('')}${!v && own.length > 12 && !allAdd ? `<button class="chip" id="addall">Show all ${own.length}</button>` : ''}</div>` : v ? `<div class="res">${ownHead(own, v)}${own.map(f => `<button class="row" data-pick="${f.id}"><span>${esc(f.name)}<small>${esc(f.usual || '')}</small></span><span class="n">${tileNums(f)}</span></button>`).join('')}
        ${LIST ? (br ? srcHead(`${esc(br.name)}: all ${lh.length} items`, 'sides first') : listHead(lh.length)) + lh.map(i => `<button class="row" data-pickl="${i}"><span>${esc(LISTP[i])}<small>${esc(listUsual(i))}</small></span><span class="n">${listNums(i)}</span></button>`).join('') : '<p class="note">Loading the food list...</p>'}</div>` : '';
      const aa = $('#addall', sh); if (aa) aa.onclick = () => { allAdd = true; draw(); };
      const ae = $('#aedit', sh); if (ae) ae.onclick = () => addonsSheet(() => addToSheet(e.id));
      sh.querySelectorAll('[data-pick]').forEach(b => b.onclick = () => partAmount(e, food(b.dataset.pick), v));
      sh.querySelectorAll('[data-pickl]').forEach(b => b.onclick = () => partAmount(e, ensureListFood(+b.dataset.pickl), v));
    };
    $('#aq', sh).oninput = draw;
    if (!LIST) loadList().then(draw);
    draw();
    $('#done', sh).onclick = () => { save(); closeSheet(); render(); };
    const sm = $('#savemenu', sh); if (sm) sm.onclick = () => saveCombo(e);
  }, () => entrySheet(eid));
}
// C1: one place to see and change your add-ons: tap one to change its amount or name, × takes it off the list (the food itself stays), + Add one searches
function addonsSheet(back) {
  if (back) addonsSheet.back = back;
  const L = addonFoods().sort((a, b) => a.name.localeCompare(b.name));
  openSheet(`<h2>My add-ons</h2><p class="sub">Toppings and extras you put on or with other foods. Tap one to change its usual amount or name. × takes it off this list only.</p>
    <div class="ls">${L.length ? L.map(f => `<div class="row"><button class="prt" data-ao="${f.id}"><span>${esc(f.name)}<small>${esc(f.usual || '')} · ${tileNums(f)}${groupOf(f) !== 'Add-ons' && !f.once ? ` · also in ${esc(groupOf(f))}` : ''}</small></span></button><button class="ic" data-ax="${f.id}" data-yes="Yes, take it off" aria-label="Take ${esc(f.name)} off my add-ons">×</button></div>`).join('') : '<p class="note">None yet.</p>'}</div>
    <div class="srch" style="margin-top:12px">${icon.srch}<input id="aoq" type="search" placeholder="+ Add one, like brie or maple syrup" autocomplete="off" aria-label="Search for an add-on to keep"></div><div id="aores"></div>
    <button class="go" id="aodone">Done</button>`, sh => {
    sh.querySelectorAll('[data-ao]').forEach(b => b.onclick = () => foodSheet(b.dataset.ao));
    sh.querySelectorAll('[data-ax]').forEach(b => b.onclick = sureFn(b, () => { const f = food(b.dataset.ax); delete f.addon; f.notAddon = true; save(); render(); addonsSheet(); toast(`${f.name} is off your add-ons`, () => { delete f.notAddon; f.addon = true; save(); render(); addonsSheet(); }); }));
    const keep = f => { f.addon = true; delete f.notAddon; save(); render(); addonsSheet(); toast(`${f.name} is one of your add-ons`); };
    const draw = () => { const v = $('#aoq', sh).value.trim().toLowerCase(), el = $('#aores', sh); if (!v) { el.innerHTML = ''; return; }
      const own = searchOwn(v).filter(f => !f.kind && !isAddon(f)), lh = LIST ? searchList(v, 10) : [];
      el.innerHTML = `<div class="res">${ownHead(own, v)}${own.map(f => `<button class="row" data-ak="${f.id}"><span>${esc(f.name)}<small>${esc(f.usual || '')}</small></span><span class="n">${tileNums(f)}</span></button>`).join('')}${LIST ? listHead(lh.length) + lh.map(i => `<button class="row" data-akl="${i}"><span>${esc(LISTP[i])}<small>${esc(listUsual(i))}</small></span><span class="n">${listNums(i)}</span></button>`).join('') : '<p class="note">Loading the food list...</p>'}</div>`;
      el.querySelectorAll('[data-ak]').forEach(b => b.onclick = () => keep(food(b.dataset.ak)));
      el.querySelectorAll('[data-akl]').forEach(b => b.onclick = () => keep(ensureListFood(+b.dataset.akl))); };
    $('#aoq', sh).oninput = draw; if (!LIST) loadList().then(draw);
    $('#aodone', sh).onclick = () => { const b = addonsSheet.back; addonsSheet.back = null; if (b) b(); else closeSheet(); };
  });
}
function partAmount(e, f, q) {
  if (!f) return;
  const st = { mult: 1, portion: f.usual || 'usual amount' };
  openSheet(`<h2>${esc(f.name)}</h2><p class="sub">How much went with ${esc(e.name)}?</p>${amountPicker(f, 1, st.portion)}
    ${isAddon(f) ? '' : `<label class="sw" style="border:0"><span>Keep as one of my add-ons<small style="display:block;color:var(--mut);font-weight:400">It shows with your add-ons next time${groupOf(f) !== 'Add-ons' && !f.once ? `, and stays in ${esc(groupOf(f))} too` : ''}.</small></span><input type="checkbox" id="pkeep"></label>`}
    <button class="go" id="ok">Add it</button><div class="center"><button class="lk" id="back">Back</button></div>`, sh => {
    bindAmount(sh, f, st);
    $('#ok', sh).onclick = () => {
      const p = { foodId: f.id, name: f.name, portion: st.portion, mult: st.mult, cal: f.cal * st.mult, pro: f.pro * st.mult, est: !!(f.est || st.est) };
      if (f.fat != null) p.fat = f.fat * st.mult; if (f.sod != null) p.sod = f.sod * st.mult; if (f.pot != null) p.pot = f.pot * st.mult; if (f.mg != null) p.mg = f.mg * st.mult;
      const pk = $('#pkeep', sh); if (pk && pk.checked) { f.addon = true; delete f.notAddon; }
      e.parts = e.parts || []; e.parts.push(p); save(); render(); addToSheet(e.id);
    };
    $('#back', sh).onclick = () => addToSheet(e.id, q);
  });
}
let recipeDraft = null;
// open a saved homemade food's ingredients to change them (add a forgotten one, fix an amount)
function editRecipe(id) { const f = food(id); if (!f) return; const rc = f.recipe || {};
  recipeDraft = { name: f.name, servings: String(rc.servings || ''), items: JSON.parse(JSON.stringify(rc.items || [])), editId: f.id }; recipeSheet(); }
// L1 (A, 2026-12-16): one serving in kitchen words, like "⅛ of the whole dish"
const oneOf = n => { const F = { 1: 'the whole dish', 2: '½ of the dish', 3: '⅓ of the dish', 4: '¼ of the dish', 5: '⅕ of the dish', 6: '⅙ of the dish', 8: '⅛ of the dish' };
  return Number.isInteger(n) ? (F[n] || `1/${n} of the dish`) : `1 of about ${fmt1(n)} servings`; };
const servLine = (cal, pro, n) => n > 0 ? `One serving is ${oneOf(n)}: ${fmt(cal / n)} cal · ${fmt1(pro / n)} g protein` : '';
function recipeSheet(name) {
  if (name !== undefined && recipeDraft && recipeDraft.editId) recipeDraft = null;
  const r = recipeDraft = recipeDraft || { name: name || '', servings: '', items: [] }, ed = r.editId && food(r.editId);
  const tot = k => r.items.reduce((s, p) => s + (p[k] || 0), 0), sv = num(r.servings) || 0;
  openSheet(`<h2>${ed ? 'Change the recipe' : 'Make a recipe'}</h2><p class="sub">${ed ? 'Add a forgotten ingredient below, or tap × to take one out. Days already logged keep their numbers.' : 'Add each ingredient for the whole batch, or paste the list from a recipe. Then say how many servings it makes, and the app works out one serving.'}</p>
    <label class="f" for="rn">Name</label><input class="in" id="rn" value="${esc(r.name)}" placeholder="e.g. Mom's chicken soup">
    <label class="f" for="rs">How many servings does it make?</label><input class="in" id="rs" inputmode="decimal" value="${esc(r.servings)}" placeholder="e.g. 6" style="max-width:140px">
    <label class="f">Ingredients</label>
    <div class="sum" style="display:block">${r.items.length ? r.items.map((p, i) => `<div style="display:flex;justify-content:space-between;gap:8px;align-items:center;font-weight:400"><span>${esc(p.name)}, ${esc(p.portion)}</span><button class="lk red xb" data-rx="${i}" aria-label="Take out ${esc(p.name)}">×</button></div>`).join('')
      + `<div style="margin-top:6px">Whole batch: ${fmt(tot('cal'))} cal · ${fmt1(tot('pro'))} g protein</div><div id="rsv">${esc(servLine(tot('cal'), tot('pro'), sv))}</div>` : `<span style="font-weight:400">${ed ? 'This food was saved without its ingredients. Search below to add them, and the numbers will be worked out from them.' : 'Nothing yet. Search below to add the first ingredient.'}</span>`}</div>
    ${(r.todo || []).length ? `<div class="sum todo" style="display:block;border:1.5px dashed var(--cal)"><b>Still to add</b><span class="note" style="display:block;margin:2px 0 4px">Not in the total yet.</span>${r.todo.map((x, i) => `<div style="display:flex;justify-content:space-between;gap:8px;align-items:center;font-weight:400"><span>${esc(x.line)}</span><span style="display:flex;gap:4px;flex:none"><button class="lk" data-tfind="${i}" style="min-height:44px;padding:0 8px">Find it</button><button class="lk red xb" data-tx="${i}" aria-label="Take ${esc(x.line)} off the list">×</button></span></div>`).join('')}</div>` : ''}
    <div class="srch">${icon.srch}<input id="rq" type="search" placeholder="Search an ingredient, like chicken or carrots" autocomplete="off" aria-label="Search for an ingredient"></div>
    <div id="rres"></div>
    <div class="center"><button class="lk" id="rpaste">Or paste the whole ingredient list</button></div>
    <button class="go" id="rsave">${ed ? 'Save the recipe' : 'Next: how much did you have?'}</button><p class="err" id="rerr" role="alert"></p>
    ${ed ? '<div class="center"><button class="lk" id="rcancel" style="color:var(--mut)">Leave it as it was</button></div>' : r.items.length ? '<div class="center"><button class="lk" id="rclear" style="color:var(--mut)">Start over</button></div>' : ''}`, sh => {
    const keep = () => { r.name = $('#rn', sh).value; r.servings = $('#rs', sh).value; };
    const draw = () => { const v = $('#rq', sh).value.trim().toLowerCase(); if (!v) { $('#rres', sh).innerHTML = ''; return; }
      const own = searchOwn(v).filter(f => !f.kind).slice(0, 5), lh = LIST ? searchList(v, 10) : [], ids = ideaSearch(v).full.slice(0, 3);
      $('#rres', sh).innerHTML = `<div class="res">${ownHead(own, v)}${own.map(f => `<button class="row" data-rp="${f.id}"><span>${esc(f.name)}<small>${esc(f.usual || '')}</small></span><span class="n">${tileNums(f)}</span></button>`).join('')}${ids.map(x => `<button class="row" data-ri="${x.k}"><span>${esc(x.name)}<small>${esc(x.label)}${x.est ? ' · estimate' : ''}</small></span><span class="n">${x.est ? '~' : ''}${fmt(x.cal)} cal<br>${fmt1(x.pro)} g</span></button>`).join('')}
        ${LIST ? listHead(lh.length) + lh.map(i => `<button class="row" data-rpl="${i}"><span>${esc(LISTP[i])}<small>${esc(listUsual(i))}</small></span><span class="n">${listNums(i)}</span></button>`).join('') : '<p class="note">Loading the food list...</p>'}</div>`;
      sh.querySelectorAll('[data-rp]').forEach(b => b.onclick = () => { keep(); recipeAmount(food(b.dataset.rp)); });
      sh.querySelectorAll('[data-ri]').forEach(b => b.onclick = () => { keep(); const x = ideaItems().find(y => y.k === +b.dataset.ri); if (!x) return; addIdea(x); const f = S.foods.find(z => z.name.toLowerCase() === x.name.toLowerCase()); if (f) { f.once = true; save(); recipeAmount(f); } });
      sh.querySelectorAll('[data-rpl]').forEach(b => b.onclick = () => { keep(); recipeAmount(ensureListFood(+b.dataset.rpl, true)); }); };
    $('#rq', sh).oninput = draw; if (!LIST) loadList().then(draw);
    sh.querySelectorAll('[data-rx]').forEach(b => b.onclick = () => { keep(); r.items.splice(+b.dataset.rx, 1); recipeSheet(); });
    sh.querySelectorAll('[data-tx]').forEach(b => b.onclick = () => { keep(); r.todo.splice(+b.dataset.tx, 1); r.todoAt = null; save(); recipeSheet(); });
    sh.querySelectorAll('[data-tfind]').forEach(b => b.onclick = () => { const i = +b.dataset.tfind; r.todoAt = i; const q = $('#rq', sh); q.value = r.todo[i].name; draw(); q.focus(); });
    $('#rn', sh).oninput = keep;
    $('#rs', sh).oninput = () => { keep(); const n = num(r.servings), el = $('#rsv', sh); if (el) el.textContent = r.items.length ? servLine(tot('cal'), tot('pro'), n) : ''; r.servOk = false; const bb = $('#rbig', sh); if (bb) bb.remove(); };
    const rc = $('#rclear', sh); if (rc) rc.onclick = () => { recipeDraft = null; recipeSheet(); };
    const rcn = $('#rcancel', sh); if (rcn) rcn.onclick = () => { recipeDraft = null; closeSheet(); };
    $('#rsave', sh).onclick = () => { keep(); const n = num(r.servings), er = $('#rerr', sh);
      if (!r.name.trim()) return er.textContent = 'Give it a name.';
      if (!r.items.length) return er.textContent = 'Add at least one ingredient.';
      if (!(n > 0)) return er.textContent = 'Say how many servings it makes, like 4.';
      // L1: a whole dish entered as 1 or 2 servings, or one serving bigger than a big dinner, gets one gentle check
      const per = tot('cal') / n;
      if (!r.servOk && ((n <= 2 && tot('cal') > 1500) || per > 1200)) { const old = $('#rbig', sh); if (old) old.remove();
        const box = document.createElement('div'); box.className = 'bigbox'; box.id = 'rbig'; box.setAttribute('role', 'alert');
        box.innerHTML = `<b>Does this look right?</b><span>The whole batch is ${fmt(tot('cal'))} cal, so one serving (${esc(oneOf(n))}) would be ${fmt(per)} cal. A casserole or a 9×13 pan is often cut into 8 to 12 pieces (a rough guide). How many servings would you get from it?</span><span class="sbb"><button type="button" class="bby">It's right, go on</button><button type="button" class="bbn">Change the servings</button></span>`;
        $('#rsave', sh).before(box); box.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        box.querySelector('.bby').onclick = () => { r.servOk = true; box.remove(); $('#rsave', sh).click(); };
        box.querySelector('.bbn').onclick = () => { box.remove(); const i = $('#rs', sh); i.scrollIntoView({ block: 'center', behavior: 'smooth' }); i.focus({ preventScroll: true }); i.select(); };
        return; }
      if ((r.todo || []).length && !r.todoWarned) { r.todoWarned = true; return er.textContent = `Still to add: ${r.todo.map(x => x.line).join(', ')}. It's not in the total. Tap Next again to save without it.`; }
      const x = { name: r.name.trim().slice(0, 80), serving: '1 serving', cal: tot('cal') / n, pro: tot('pro') / n, per: n, group: 'Meals', est: r.items.some(p => p.est), recipe: { servings: n, items: r.items },
        source: `Recipe added up from: ${r.items.map(p => p.portion + ' ' + p.name).join(', ')}. Makes ${n} servings.` };
      ['fat', 'sod', 'pot', 'mg'].forEach(k => { x[k] = r.items.some(p => p[k] != null) ? tot(k) / n : null; });
      if (ed) { // update the saved food in place; amounts like "¼ of the batch" follow the new number of servings
        Object.assign(ed, { name: x.name, cal: x.cal, pro: x.pro, est: x.est, recipe: x.recipe, source: x.source, src: 'recipe' });
        ['fat', 'sod', 'pot', 'mg'].forEach(k => { if (x[k] != null) ed[k] = x[k]; else delete ed[k]; });
        ed.portions = (ed.portions || []).filter(q => !/ of the batch$|^the whole batch$/i.test(q.name));
        if (n > 1) ed.portions.push({ name: '¼ of the batch', mult: n / 4 }, { name: '½ of the batch', mult: n / 2 }, { name: 'The whole batch', mult: n });
        recipeDraft = null; save(); closeSheet(); render(); toast(`Saved ${ed.name}. One serving is now ${fmt(ed.cal)} cal · ${fmt1(ed.pro)} g protein.`); return; }
      howMuchSheet(x); };
    $('#rpaste', sh).onclick = () => { keep(); pasteSheet(); };
  });
}
/* ---------- Z2: paste a recipe. Each line becomes an ingredient, matched to your foods or the food list, for you to check ---------- */
const FRAC = { '½': .5, '⅓': 1 / 3, '⅔': 2 / 3, '¼': .25, '¾': .75, '⅛': .125 };
const UNITS = [[/^(cups?|c)$/, 'cup'], [/^(tablespoons?|tbsps?|tbs|tb|T)$/, 'tbsp'], [/^(teaspoons?|tsps?|t)$/, 'tsp'], [/^(grams?|g|gr)$/, 'g'], [/^(kilograms?|kgs?)$/, 'kg'], [/^(ounces?|oz)$/, 'oz'], [/^(pounds?|lbs?)$/, 'lb'],
  [/^(millilit(er|re)s?|ml|mL)$/, 'ml'], [/^(lit(er|re)s?|l|L)$/, 'l'], [/^(cans?|tins?)$/, 'can'], [/^(cloves?)$/, 'clove'], [/^(slices?)$/, 'slice'], [/^(pinch|dash|sprinkle)$/, 'pinch'], [/^(scoops?)$/, 'scoop']];
const GRAMS = { g: 1, kg: 1000, oz: 28.35, lb: 453.6, ml: 1, l: 1000 };
function parseLine(line) {
  const cz = line.match(/(\d+(?:[.,]\d+)?)\s*(ml|mL|g|oz|fl oz)\b[^)]*\)?\s*(cans?|tins?|jars?)/i) || line.match(/\(\s*(\d+(?:[.,]\d+)?)\s*(ml|mL|g|oz)\b/i);
  let t = line.replace(/^[\s•\-*–·▢□]+/, '').replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
  if (!t || /^(ingredients|directions|method|instructions|for the|step \d)/i.test(t) || t.length > 120) return null;
  t = t.replace(/(\d)\s*([½⅓⅔¼¾⅛])/g, (m, a, b) => `${a} ${b}`);
  let q = 0, m;
  while ((m = t.match(/^(\d+\/\d+|\d+(?:[.,]\d+)?|[½⅓⅔¼¾⅛])(?:\s*(?:-|to)\s*(?:\d+(?:[.,]\d+)?)\b)?\s*/))) {
    const v = m[1]; q += v in FRAC ? FRAC[v] : v.includes('/') ? (+v.split('/')[0] / +v.split('/')[1]) : +v.replace(',', '.'); t = t.slice(m[0].length);
    if (!/^(\d+\/\d+|[½⅓⅔¼¾⅛])/.test(t)) break; }
  let unit = '', w = t.split(' ');
  const u = UNITS.find(([r]) => r.test((w[0] || '').replace(/\.$/, ''))); if (u && q) { unit = u[1]; w.shift(); if (w[0] === 'of') w.shift(); }
  const name = w.join(' ').split(',')[0].replace(/\b(chopped|diced|minced|sliced|fresh|finely|roughly|thinly|grated|shredded|peeled|softened|melted|divided|packed|heaping|level|to taste|optional|or more|plus more|room temperature|at room temperature|ripe|overripe|very ripe|mashed|cold|warm|hot|drained|rinsed|beaten|lightly beaten|whisked|cubed|crushed|halved|quartered|trimmed|sifted|cooled|cut into pieces|cut up|separated)\b/gi, ' ').replace(/\s+/g, ' ').replace(/^(of|a|an)\s/i, '').trim();
  const size = (line.match(/\b(small|medium|large|extra large|jumbo)\b/i) || [])[1];
  const nm2 = name.replace(/\b(small|medium|large|extra large|jumbo)\b/gi, ' ').replace(/\s+/g, ' ').trim();
  const canG = cz ? +cz[1].replace(',', '.') * (/oz/i.test(cz[2]) ? 28.35 : 1) : null;
  return nm2 ? { line: line.trim(), q: q || 1, hadQ: !!q, unit, name: nm2, size: size ? size.toLowerCase() : '', canG } : null;
}
// everyday recipe words, pointed at the plain raw ingredient in the food list. Sizes "each" are USDA's household weights (Standard Reference 28).
const RMAP = [[/^(large |medium |small |extra large )?eggs?$|^whole eggs?$/, 'Egg, whole, raw, fresh', { small: 38, medium: 44, large: 50, 'extra large': 56, _: 50 }],
  [/^(yellow |white |sweet |cooking )?onions?$/, 'Onions, raw', { small: 70, medium: 110, large: 150, _: 110 }], [/^garlic( cloves?)?$|^cloves? (of )?garlic$/, 'Garlic, raw', { _: 3 }],
  [/^carrots?$/, 'Carrots, raw', { small: 50, medium: 61, large: 72, _: 61 }], [/^celery( stalks?| ribs?)?$|^stalks? celery$/, 'Celery, raw', { _: 40 }],
  [/^(russet |white |yellow |red )?potato(es)?$/, 'Potatoes, flesh and skin, raw', { small: 170, medium: 213, large: 369, _: 213 }], [/^bananas?$/, 'Bananas, raw', { small: 101, medium: 118, _: 118 }],
  [/^(lean |extra lean |regular )?ground beef$|^minced beef$|^hamburger$/, 'Beef, ground, 80% lean meat / 20% fat, raw'],
  [/^(boneless |skinless |boneless skinless |skinless boneless )*chicken breasts?$/, 'Chicken, broiler or fryers, breast, skinless, boneless, meat only, raw', { _: 272 }],
  [/^(boneless |skinless |boneless skinless |skinless boneless )*chicken thighs?$/, 'Chicken, broilers or fryers, dark meat, thigh, meat only, raw', { _: 149 }],
  [/^(cooked |white |long grain |long-grain )*rice,? cooked$|^cooked (white )?rice$/, 'Rice, white, long-grain, regular, enriched, cooked'], [/^(uncooked |white |long grain |long-grain |dry )*rice$/, 'Rice, white, long-grain, regular, raw, enriched'],
  [/^(canned |crushed |whole |stewed )?tomatoes$/, null, null, 'Tomatoes, red, ripe, canned, packed in tomato juice'], [/^(unsalted )?butter$/, 'Butter, without salt'], [/^salted butter$/, 'Butter, salted'],
  [/^(white |granulated )?sugar$/, 'Sugars, granulated'], [/^(all-purpose |all purpose |white |plain )?flour$/, 'Wheat flour, white, all-purpose, enriched, bleached'], [/^(extra virgin |extra-virgin )?olive oil$/, 'Oil, olive, salad or cooking'],
  [/^(rolled |quick |old-fashioned )?oats$/, 'Cereals, oats, regular and quick, not fortified, dry'], [/^(red |green |yellow )?(bell )?peppers?$/, 'Peppers, sweet, red, raw', { small: 74, medium: 119, large: 164, _: 119 }],
  [/^(low sodium |reduced sodium |low-sodium )?chicken (broth|stock)$/, 'Soup, chicken broth, ready-to-serve'], [/^(low sodium |reduced sodium |low-sodium )?beef (broth|stock)$/, 'Soup, beef broth, less/reduced sodium, ready to serve'], [/^(low sodium |reduced sodium |low-sodium )?vegetable (broth|stock)$/, 'Soup, vegetable broth, ready to serve'],
  [/^(old |medium |mild |sharp )?cheddar( cheese)?$/, 'Cheese, cheddar'], [/^milk$|^2% milk$/, 'Milk, reduced fat, fluid, 2% milkfat, with added vitamin A and vitamin D'],
  // recipes that weigh pasta (or don't say cooked) mean it dry; "2 cups cooked pasta" means cooked
  [/^(dry |uncooked |cooked )?(pasta|spaghetti|penne|macaroni|elbow macaroni|elbows|fusilli|rotini|linguine|fettuccine|rigatoni|egg noodles|noodles)$/, p => { const ck = /\bcooked\b/i.test(p.line) && !/uncooked/i.test(p.line), egg = /noodle/i.test(p.name); return egg ? (ck ? 'Noodles, egg, cooked, enriched, with added salt' : 'Noodles, egg, dry, enriched') : (ck ? 'Pasta, cooked, enriched, with added salt' : 'Pasta, dry, enriched'); }],
  [/^(cooked |shredded |leftover |rotisserie |diced |chopped )+chicken( breasts?| meat)?$/, 'Chicken, broilers or fryers, meat only, roasted'],
  [/^(vegetable|canola|neutral|cooking|sunflower) oil$|^oil$/, 'Oil, canola'],
  [/^(plain )?(greek )?(yogurt|yoghurt)$/, p => /greek/i.test(p.name) ? 'Yogurt, Greek, plain, lowfat' : 'Yogurt, plain, whole milk, 8 grams protein per 8 ounce'],
  // coconut milk from a can and the coconut milk drink in a carton are very different, so this one always asks to be checked
  [/^(canned |full fat |full-fat |light )?coconut milk$/, 'Nuts, coconut milk, canned (liquid expressed from grated meat and water)', null, null, 'check'],
  // no oat milk in the USDA list: use your own oat milk if you have one, otherwise leave it for you to add
  [/^(unsweetened |original |barista )?oat ?milk$/, false],
  [/protein powder|^whey( protein)?$/, 'Beverages, Protein powder whey based', { _: 32 }, null, 'check']];
let RIX = null;
function rmapOf(p) { const r = RMAP.find(([re]) => re.test(p.name.toLowerCase())); if (!r) return null; if (r[1] === false) return { none: true };
  RIX = RIX || new Map(LIST.foods.map((x, i) => [x[0], i])); const nm = p.unit === 'can' && r[3] ? r[3] : typeof r[1] === 'function' ? r[1](p) : (r[1] || r[3]), i = RIX.get(nm);
  return i == null ? null : { i, each: r[2], check: r[4] === 'check' }; }
// grams for one ingredient from the list's own measures, or null when it's a guess we shouldn't make
function listGrams(i, p, each) {
  if (each && !p.unit) return { g: p.q * (each[p.size] || each._), sure: true };
  if (each && p.unit === 'clove' && each._ < 10) return { g: p.q * each._, sure: true };
  if (each && p.unit === 'scoop') return { g: p.q * each._, sure: false };
  if (GRAMS[p.unit]) return { g: p.q * GRAMS[p.unit], sure: p.unit !== 'ml' && p.unit !== 'l' };
  const ms = (LIST.foods[i][7] || []).filter(a => a[1] > 0), by = re => ms.find(a => re.test(a[0]));
  if (['cup', 'tbsp', 'tsp'].includes(p.unit)) { // grams in one cup, from any cup, tablespoon or teaspoon measure the list has
    const inCup = { cup: 1, tbsp: 16, tsp: 48 }, ord = [p.unit, ...['cup', 'tbsp', 'tsp'].filter(u => u !== p.unit)];
    for (const u of ord) { const re = new RegExp('(?:^|, )(\\d+/\\d+|\\d*\\.?\\d+) (' + { cup: 'cups?', tbsp: 'tbsp|tablespoons?', tsp: 'tsp|teaspoons?' }[u] + ')\\b', 'i'), a = ms.find(x => re.test(x[0]) && (!/whipped/i.test(x[0].replace(/\(.*\)/, '')) || /whip/i.test(p.line)));
      if (a) { const v = a[0].match(re)[1], n = v.includes('/') ? +v.split('/')[0] / +v.split('/')[1] : +v; if (n > 0) return { g: p.q * (a[1] / n) * inCup[u] / inCup[p.unit], sure: true }; } }
    return null; }
  if (p.unit === 'pinch') return { g: 0.3 * p.q, sure: true };
  // drained or rinsed: about 60% of a can of beans or vegetables is left after draining (a typical drained weight on Canadian cans, an estimate)
  if (p.unit === 'can') { const dr = /drain|rinse/i.test(p.line), k = dr ? 0.6 : 1; if (p.canG) return { g: p.q * p.canG * k, sure: !dr, drained: dr }; const a = by(/can/); return { g: p.q * (a ? a[1] : 398) * k, sure: false, can: !a, drained: dr }; }
  // a count: "2 eggs", "1 large onion", "3 cloves garlic"
  const size = p.size;
  const a = (size && by(new RegExp('^1 ' + size, 'i'))) || by(/^1 (medium|large|whole|clove|slice|item|piece|fruit|egg|breast|thigh|stalk)/i) || by(/^1 (?!cup|tbsp|tsp|oz|fl|lb|g\b)/i);
  return a ? { g: p.q * a[1], sure: size ? a[0].toLowerCase().includes(size) : /^1 (medium|whole|clove|slice|egg)/i.test(a[0]) } : null;
}
// the list's best match, skipping forms nobody meant (flour, powder, baby, dried...) unless the recipe says so
const ODD = ['flour', 'powder', 'dehydrated', 'baby', 'dried', 'dry', 'juice', 'canned', 'frozen', 'cooked', 'raw', 'mix', 'concentrate', 'sweetened', 'babyfood', 'infant'];
function pickList(p, no) {
  const q = p.name.toLowerCase(), want = w => q.includes(w) || (w === 'canned' && p.unit === 'can');
  const c = [...new Set([...(p.unit === 'can' ? searchList(q + ' canned', 6) : []), ...searchList(q, 12)])].filter(j => !no(j));
  const odd = j => ODD.filter(w => !['raw', 'cooked', 'canned', 'frozen'].includes(w) || w === 'canned').some(w => !want(w) && new RegExp('\\b' + w + '\\b').test(LIST.foods[j][0].toLowerCase()));
  return c.find(j => !odd(j)) ?? c[0];
}
function matchLine(p) {
  const own = searchOwn(p.name.toLowerCase()).filter(f => !f.kind && f.src !== 'usda')[0];
  if (own && !p.unit) { const mult = p.q; return { f: own, mult, sure: true, what: `${multWords(mult)} × ${own.usual || 'your usual amount'}` }; }
  // your own food, measured the same way as its usual amount ("½ cup oat milk" and your oat milk is "1 cup")
  const ou = own && own.usual ? parseLine(own.usual + ' x') : null;
  if (own && ou && ou.unit && ou.unit === p.unit && ou.hadQ) { const mult = p.q / ou.q; return { f: own, mult, sure: true, what: `${multWords(mult)} × ${own.usual}` }; }
  const words = p.name.toLowerCase().split(' '), no = j => words.some(w => new RegExp('\\b(no|without) ' + w.replace(/s$/, '')).test(LIST.foods[j][0].toLowerCase()));
  const rm = LIST ? rmapOf(p) : null; if (rm && rm.none) return own ? { f: own, mult: p.q, sure: false, what: `${multWords(p.q)} × ${own.usual || 'your usual amount'}` } : null;
  const i = rm ? rm.i : LIST ? pickList(p, no) : undefined;
  if (i == null) return own ? { f: own, mult: p.q, sure: false, what: `${multWords(p.q)} × ${own.usual || 'your usual amount'}` } : null;
  const f = ensureListFood(i), gr = listGrams(i, p, rm && rm.each);
  if (!gr) return { f, mult: p.q, sure: false, what: `${multWords(p.q)} × ${f.usual}` };
  return { f, mult: gr.g / f.g, sure: gr.sure && !(rm && rm.check), what: `about ${fmt(gr.g)} g${gr.can ? ', guessing a 398 mL can' : ''}${gr.drained ? ' drained (about 60% of the can)' : ''}` };
}
function pasteSheet(text = '') {
  openSheet(`<h2>Paste the ingredients</h2><p class="sub">Copy the ingredient list from the recipe (a website, a note, a text) and paste it here. One ingredient per line, like "2 cups milk".</p>
    <label class="f" for="ptx">Ingredients</label><textarea class="in" id="ptx" rows="8" style="height:auto;min-height:180px;padding:10px 12px;line-height:1.4" placeholder="2 cups milk&#10;1 lb ground beef&#10;1 large onion, chopped&#10;1 can diced tomatoes">${esc(text)}</textarea>
    <p class="err" id="perr" role="alert"></p><button class="go" id="pgo">Match them up</button>
    <div class="center"><button class="lk" id="pback">Back to the recipe</button></div>`, sh => {
    $('#pback', sh).onclick = () => recipeSheet();
    $('#pgo', sh).onclick = async () => { const tx = $('#ptx', sh).value, lines = tx.split(/\n/).map(parseLine).filter(Boolean);
      if (!lines.length) return $('#perr', sh).textContent = 'Paste at least one ingredient, one per line.';
      $('#pgo', sh).textContent = 'Matching...'; await loadList(); pasteCheck(tx, lines); };
  }, () => recipeSheet());
}
function pasteCheck(text, lines) {
  const rows = lines.map(p => ({ p, m: matchLine(p), on: true }));
  rows.forEach(r => { if (!r.m || !r.m.sure) r.on = false; });
  const draw = () => openSheet(`<h2>Check the matches</h2><p class="sub">Ticked lines used the food list's own weights. "Check this" lines are guesses, so they start unticked: tick one if it looks right, or add it yourself afterwards with search.</p>
    <div class="pmlist">${rows.map((r, i) => r.m ? `<label class="pm"><input type="checkbox" data-pm="${i}" ${r.on ? 'checked' : ''}><span><small>${esc(r.p.line)}</small><b>${esc(r.m.f.name)}</b><span class="note">${esc(r.m.what)} · ${fmt(r.m.f.cal * r.m.mult)} cal · ${fmt1(r.m.f.pro * r.m.mult)} g protein</span></span><em class="${r.m.sure ? 'ok' : 'chk'}">${r.m.sure ? '✓' : 'Check this'}</em></label>`
      : `<div class="pm none"><span><small>${esc(r.p.line)}</small><b>No match</b><span class="note">It stays on the recipe screen under "Still to add" until you find it or take it off.</span></span></div>`).join('')}</div>
    <button class="go" id="padd">Add ${rows.filter(r => r.on).length} to the recipe</button>
    <div class="center"><button class="lk" id="pedit">Back to the pasted list</button></div>`, sh => {
    sh.querySelectorAll('[data-pm]').forEach(c => c.onchange = () => { rows[+c.dataset.pm].on = c.checked; $('#padd', sh).textContent = `Add ${rows.filter(r => r.on).length} to the recipe`; });
    $('#pedit', sh).onclick = () => pasteSheet(text);
    $('#padd', sh).onclick = () => { recipeDraft.todo = (recipeDraft.todo || []).concat(rows.filter(r => !r.on).map(r => ({ line: r.p.line.slice(0, 120), name: r.p.name })));
      rows.filter(r => r.on).forEach(({ p, m }) => { const f = m.f, k = m.mult;
        const it = { foodId: f.id, name: f.name, portion: m.what.slice(0, 60), from: p.line.slice(0, 120), mult: k, cal: f.cal * k, pro: f.pro * k, est: !!(f.est || !m.sure) };
        ['fat', 'sod', 'pot', 'mg'].forEach(n => { if (f[n] != null) it[n] = f[n] * k; }); recipeDraft.items.push(it); });
      save(); recipeSheet(); };
  }, () => pasteSheet(text));
  draw();
}
function recipeAmount(f) {
  if (!f) return;
  const st = { mult: 1, portion: f.usual || 'usual amount' };
  openSheet(`<h2>${esc(f.name)}</h2><p class="sub">How much went into the whole batch?</p>${amountPicker(f, 1, st.portion)}
    <button class="go" id="ok">Add it</button><div class="center"><button class="lk" id="back">Back</button></div>`, sh => {
    bindAmount(sh, f, st);
    $('#ok', sh).onclick = () => { const p = { foodId: f.id, name: f.name, portion: st.portion, mult: st.mult, cal: f.cal * st.mult, pro: f.pro * st.mult, est: !!(f.est || st.est) };
      if (f.fat != null) p.fat = f.fat * st.mult; if (f.sod != null) p.sod = f.sod * st.mult; if (f.pot != null) p.pot = f.pot * st.mult; if (f.mg != null) p.mg = f.mg * st.mult;
      recipeDraft.items.push(p); if (recipeDraft.todoAt != null && recipeDraft.todo) { recipeDraft.todo.splice(recipeDraft.todoAt, 1); recipeDraft.todoAt = null; recipeDraft.todoWarned = false; } recipeSheet(); };
    $('#back', sh).onclick = () => recipeSheet();
  }, () => recipeSheet());
}
function saveCombo(e) {
  const name = `${e.name} with ${e.parts.map(p => p.name.split(',')[0].toLowerCase()).join(' and ')}`.slice(0, 80);
  const base = food(e.foodId), nf = { id: uid(), group: base ? groupOf(base) : 'Meals', name, usual: 'as I make it', cal: sumOf(e, 'cal'), pro: sumOf(e, 'pro'), est: entryEst(e), portions: [], source: `Added up from ${e.portion} ${e.name}${e.parts.map(p => ', ' + p.portion + ' ' + p.name).join('')}` };
  ['fat', 'sod', 'pot', 'mg'].forEach(k => { if (allParts(e).some(p => p[k] != null)) nf[k] = sumOf(e, k); });
  S.foods.push(nf); save(); closeSheet(); render(); toast(`"${name}" is on your menu.`);
  setTimeout(() => foodSheet(nf.id), 400);
}

// A, 2026-12-09: a section's "+ Add to" starts with that section's Browse foods in plain words; the full food list is one tap further
function browseMatch(x, q) { const w = q.toLowerCase().split(/[\s,]+/).filter(t => t && !STOP.has(t)).map(stem).filter(Boolean); if (!w.length) return true;
  const hay = (x.name + ' ' + (x.tags || '') + ' ' + x.g).toLowerCase().split(/[^a-z']+/).map(stem); return w.every(t => hay.some(h => h === t || (t.length > 2 && h.startsWith(t)))); }
async function addInSheet(g, q) {
  if (!LIST) await loadList();
  let full = false;
  // A, 2026-12-09: tick several, like Browse. Keys: "b<k>" for Browse foods, "l<i>" for the full food list
  const pick = new Map(), dw = day === todayStr() ? 'today' : shortDate(day);
  openSheet(`<h2>Add to ${esc(g)}</h2><p class="sub">Tick one or more, then add them to ${esc(dw)} and your menu, or just your menu.</p>
    <div class="srch">${icon.srch}<input id="iq" type="search" placeholder="Search all foods, like ${g === 'Fruit and vegetables' ? 'peas or mango' : g === 'Meat, fish and eggs' ? 'ham or eggs' : g === 'Quick protein' ? 'protein bar or shake' : 'cheese or toast'}" autocomplete="off" aria-label="Find a food to add to ${esc(g)}" value="${esc(q || '')}"></div>
    <div id="ires"></div><div class="stick"><button class="go" id="iok" disabled>Tick foods to add</button><button class="go alt" id="imo" hidden style="margin-top:8px">Just keep them on my menu</button></div>`, sh => {
    const row = x => `<button class="row bz" data-ii="${x.k}" aria-pressed="${pick.has('b' + x.k)}"><span>${esc(x.name)}<small>${esc(x.label)}${x.est ? ' · estimate' : ''}${x.own ? ' · on your menu' : ''}</small></span><span class="n">${x.est ? '~' : ''}${fmt(x.cal)} cal<br>${fmt1(x.pro)} g</span></button>`;
    const lrow = i => `<button class="row bz" data-il="${i}" aria-pressed="${pick.has('l' + i)}"><span>${esc(LISTP[i])}<small>${esc(listUsual(i))}</small></span><span class="n">${listNums(i)}</span></button>`;
    const ok = $('#iok', sh), mo = $('#imo', sh);
    const upd = () => { const n = pick.size; ok.disabled = !n; ok.textContent = n ? `Add ${n === 1 ? 'it' : n} and keep on my menu` : 'Tick foods to add'; mo.hidden = !n; mo.textContent = n === 1 ? 'Just keep it on my menu' : `Just keep ${n} on my menu`; };
    const draw = () => { const v = $('#iq', sh).value.trim(), items = LIST ? ideaItems() : [];
      const here = items.filter(x => x.g === g && browseMatch(x, v)), other = v ? items.filter(x => x.g !== g && x.g !== 'Takeout' && browseMatch(x, v)).slice(0, 6) : [];
      $('#ires', sh).innerHTML = `<div class="res">
        ${here.length ? `<div class="mh" style="margin:6px 2px 0"><span role="heading" aria-level="2">${v ? 'In ' + esc(g) : esc(g) + ' in Browse'}</span><small>plain everyday amounts</small></div>${here.map(row).join('')}` : v ? `<p class="note" style="margin:8px 2px">No "${esc(v)}" in ${esc(g)} yet.</p>` : ''}
        ${other.length ? `<div class="mh" style="margin:10px 2px 0"><span role="heading" aria-level="2">Elsewhere in Browse</span></div>${other.map(row).join('')}` : ''}
        ${v ? listSection(v, lrow, 10) : ''}
        </div>${v ? cantFind(v) : '<div class="nf"><b>Not here?</b><p class="note" style="margin:0">Type above to search everything, or:</p><button class="go alt" data-inew="1">+ Something new</button></div>'}`;
      const ni = sh.querySelector('[data-inew]'); if (ni) ni.onclick = () => newChooser($('#iq', sh).value.trim(), g); };
    $('#ires', sh).onclick = ev => { const b = ev.target.closest('[data-ii],[data-il]'); if (!b) return;
      const key = b.dataset.ii != null ? 'b' + b.dataset.ii : 'l' + b.dataset.il;
      if (pick.has(key)) pick.delete(key); else pick.set(key, b.dataset.ii != null ? { b: +b.dataset.ii } : { l: +b.dataset.il });
      b.setAttribute('aria-pressed', pick.has(key)); upd(); };
    // each pick becomes one of your foods in this section (a food already on your menu stays where it is)
    const foodsOf = () => { const items = ideaItems(); return [...pick.values()].map(v => {
      if (v.b != null) { const x = items.find(y => y.k === v.b); if (!x) return null; if (x.own) return x.own; const f = addIdea(x); if (f) f.group = g; return f; }
      const ex = S.foods.find(y => y.src === 'usda' && y.srcName === LIST.foods[v.l][0] && !y.once && !y.removed); if (ex) return ex; const ms = listMeasures(v.l), f = ensureListFood(v.l); f.once = false; delete f.removed; f.group = g; setUsual(f, v.l, ms[0][0], ms[0][1]); return f; }).filter(Boolean); };
    mo.onclick = () => { const fs = foodsOf(); save(); closeSheet(); render(); toast(`${fs.length === 1 ? fs[0].name + ' is' : fs.length + ' foods are'} on your menu in ${g}.`); };
    ok.onclick = () => { const fs = foodsOf(); save();
      if (fs.length === 1) { closeSheet(true); render(); return logSheet(fs[0].id); }
      const t = defTime(), es = fs.map(f => makeEntry(f, 1, f.usual || 'usual amount', day, t)); S.log.push(...es); save(); closeSheet(); render();
      toast(`Added ${fs.length} to ${dw} and your menu. Tap one under ${day === todayStr() ? 'Today so far' : 'What you had'} to change how much.`, () => { const ids = new Set(es.map(e => e.id)); S.log = S.log.filter(e => !ids.has(e.id)); save(); render(); }); };
    $('#iq', sh).oninput = () => { full = false; draw(); }; draw();
  });
}
function foodSheet(id, presetName, presetGroup) {
  const f = id ? food(id) : null, isNew = !f;
  const v = f ? JSON.parse(JSON.stringify(f)) : { name: presetName || '', usual: '', cal: '', pro: '', portions: [], boost: false, once: false, ...(presetGroup ? { group: presetGroup } : {}) };
  const st = { once: v.once, group: groupOf(v) };
  const prow = (p, i) => `<div class="prow" data-i="${i}"><input class="in" data-k="name" placeholder="e.g. my large bowl" value="${esc(p.name)}" aria-label="Amount name"><input class="in" data-k="mult" inputmode="decimal" placeholder="1.5" value="${p.mult ?? ''}" aria-label="How many of the usual amount"><button class="ic" data-k="x" aria-label="Remove this amount">×</button></div>`;
  openSheet(`<h2>${isNew ? 'Add a food' : 'Change ' + esc(v.name)}</h2><p class="sub">${f && f.source ? 'Where the numbers came from: ' + esc(f.source) + '. ' : ''}${isNew ? 'Numbers from the label, a recipe you\'ve worked out, or your best guess.' : 'Changes apply from now on. Days already logged keep their numbers.'}</p>
    ${isNew ? '<button class="go alt" id="torec" style="margin:0 0 6px">Homemade? Add it up from the ingredients</button>' : f.recipe || f.src === 'recipe' ? '<button class="go alt" id="edrec" style="margin:0 0 6px">Change the ingredients</button>' : ''}
    <label class="f" for="fn">Name</label><input class="in" id="fn" value="${esc(v.name)}" placeholder="e.g. Greek yogurt">
    <label class="f">Menu section</label><div class="chips" id="fg">${GROUPS.map(g => `<button class="chip" data-g="${g}" aria-pressed="${groupOf(v) === g}">${g}</button>`).join('')}</div>
    <label class="f" for="fu">Amount these numbers are for</label><input class="in" id="fu" value="${esc(v.usual)}" placeholder="e.g. 1 bar, 1 cup, my small bowl"><p class="note" style="margin:4px 0 0">From a store? Use the serving on the label, like "1 bar", and copy its calories and protein. This is the amount one tap adds. Add other amounts below, like "½ bar".</p>
    <div class="two"><div><label class="f" for="fc">Calories in that amount</label><input class="in" id="fc" inputmode="decimal" value="${v.cal}"></div><div><label class="f" for="fp">Protein (g)</label><input class="in" id="fp" inputmode="decimal" value="${v.pro}"></div></div>
    <label class="sw" style="border:0;margin-top:6px"><span>This is an estimate<small class="note" style="display:block;margin:0">Marked "estimate" wherever it shows</small></span><input type="checkbox" id="fe" ${v.est ? 'checked' : ''}></label>
    <details class="more"><summary>Fat, sodium${trackOn('mg') ? ', potassium and magnesium' : ' and potassium'} (if listed on the label)</summary><div class="three"><div><label class="f" for="ff">Fat (g)</label><input class="in" id="ff" inputmode="decimal" value="${v.fat ?? ''}"></div><div><label class="f" for="fs">Sodium (mg)</label><input class="in" id="fs" inputmode="decimal" value="${v.sod ?? ''}"></div><div><label class="f" for="fk">Potassium (mg)</label><input class="in" id="fk" inputmode="decimal" value="${v.pot ?? ''}"></div></div>${trackOn('mg') ? `<div style="max-width:33%"><label class="f" for="fm">Magnesium (mg)</label><input class="in" id="fm" inputmode="decimal" value="${v.mg != null ? +(+v.mg).toFixed(1) : ''}"></div>` : ''}</details>
    <label class="f">Other amounts you have (optional). Say how many of your usual amount each one is.</label><div id="pl">${(v.portions || []).map(prow).join('')}</div><button class="lk" id="pa">+ Add another amount</button>
    ${isNew ? `<label class="f">Keep it?</label><div class="seg" id="keep"><button data-v="once" aria-pressed="${st.once}">Just this once</button><button data-v="menu" aria-pressed="${!st.once}">Keep on my menu</button></div><p class="note" id="keepNote"></p>` : ''}

    <p class="err" id="ferr" role="alert"></p>
    ${isNew ? `<button class="go" id="saveLog">Save and add to ${day === todayStr() ? 'today' : esc(shortDate(day))}</button><button class="go alt" id="save">Just save it, without adding to today</button>`
      : `<button class="go" id="save">Save changes</button><div class="center"><button class="lk red" id="rm">${v.once ? 'Forget this food' : 'Take off my menu'}</button></div>`}`, sh => {
    const tr = $('#torec', sh); if (tr) tr.onclick = () => recipeSheet($('#fn', sh).value);
    const er = $('#edrec', sh); if (er) er.onclick = () => editRecipe(f.id);
    sh.querySelectorAll('[data-g]').forEach(b => b.onclick = () => { st.group = b.dataset.g; sh.querySelectorAll('[data-g]').forEach(x => x.setAttribute('aria-pressed', x === b)); });
    const pl = $('#pl', sh);
    const wireP = () => pl.querySelectorAll('[data-k=x]').forEach(b => b.onclick = () => b.closest('.prow').remove());
    wireP();
    $('#pa', sh).onclick = () => { pl.insertAdjacentHTML('beforeend', prow({ name: '', mult: '' }, pl.children.length)); wireP(); pl.lastElementChild.querySelector('input').focus(); };
    const kn = () => { const n = $('#keepNote', sh); if (n) n.textContent = st.once ? 'Kept in your history and search, not on your menu.' : 'Becomes a box on your menu, one tap to log.'; };
    sh.querySelectorAll('#keep [data-v]').forEach(b => b.onclick = () => { st.once = b.dataset.v === 'once'; sh.querySelectorAll('#keep [data-v]').forEach(x => x.setAttribute('aria-pressed', x === b)); kn(); });
    kn();
    const collect = () => {
      const name = $('#fn', sh).value.trim(), cal = num($('#fc', sh).value), pro = num($('#fp', sh).value);
      const err = $('#ferr', sh);
      if (!name) { err.textContent = 'Give it a name.'; $('#fn', sh).focus(); return null; }
      if (!(cal >= 0)) { err.textContent = 'Add the calories, a number like 150.'; $('#fc', sh).focus(); return null; }
      if (!(pro >= 0)) { err.textContent = 'Add the protein in grams, like 15. Use 0 if there is none.'; $('#fp', sh).focus(); return null; }
      const portions = [...pl.querySelectorAll('.prow')].map(r => ({ name: r.querySelector('[data-k=name]').value.trim(), mult: num(r.querySelector('[data-k=mult]').value) })).filter(p => p.name && p.mult > 0);
      const opt = k => { const x = num($(k, sh).value); return x >= 0 ? x : undefined; };
      return { group: st.group, name, usual: $('#fu', sh).value.trim() || 'usual amount', cal, pro, portions, est: $('#fe', sh).checked, boost: !!v.boost, fat: opt('#ff'), sod: opt('#fs'), pot: opt('#fk'), mg: $('#fm', sh) ? opt('#fm') : (v.mg != null ? v.mg : undefined) };
    };
    const commit = x => {
      if (isNew) { const nf = { id: uid(), ...x, once: st.once }; S.foods.push(nf); return nf; }
      // a renamed food (like a barcode name in French) can still be found by its old name
      if (x.name !== f.name && !fold(f.aka || '').includes(fold(f.name))) f.aka = [f.aka, f.name].filter(Boolean).join(' · ').slice(-200);
      Object.assign(f, x); ['fat', 'sod', 'pot', 'mg'].forEach(k => { if (x[k] === undefined) delete f[k]; }); return f;
    };
    $('#save', sh).onclick = () => { const x = collect(); if (!x) return; const nf = commit(x); fillFoodMg(nf); save(); query = ''; closeSheet(); render(); toast(isNew ? `Saved ${nf.name}` : 'Saved'); };
    const sl = $('#saveLog', sh);
    if (sl) sl.onclick = () => { const x = collect(); if (!x) return; const nf = commit(x); const ne = makeEntry(nf, 1, nf.usual, day, day === todayStr() ? nowTime() : '12:00'); S.log.push(ne); save(); query = ''; closeSheet(); render(); toast(`Added ${nf.name}`, () => { S.log = S.log.filter(y => y.id !== ne.id); save(); render(); }, () => changeEntry(ne.id), 'Change'); };
    const rm = $('#rm', sh);
    if (rm) rm.onclick = () => { f.removed = true; save(); closeSheet(); render(); toast(`${f.name} is off your menu. Past days still show it.`, () => { delete f.removed; save(); render(); }); };
  });
}

// Edit mode on the menu: tapping a box opens its editor instead of logging it
function editTile(id) {
  const f = food(id); if (!f) return;
  if (!isBuild(f.kind)) return foodSheet(id);
  openSheet(`<h2>${esc(f.name)}</h2><p class="sub">This one builds a meal from its parts, so there are no numbers to edit.</p>
    <button class="go alt" id="rm">Take off my menu</button><button class="go" id="cl">Done</button>`, sh => {
    { const sb = $('#rm', sh); sb.onclick = sureFn(sb, () => { f.removed = true; save(); closeSheet(); render(); toast(`${f.name} is off your menu.`, () => { delete f.removed; save(); render(); }); }); }
    $('#cl', sh).onclick = closeSheet; });
}
// Tour (A, 2026-12-15, draft): a short list of what you can do, each with Show me, which closes the page and opens that spot.
// The how lives on the screens themselves; anything that needed explaining was made visible instead.
function helpSheet() {
  const L = [
    ['eat', 'Add what you eat', 'Tap a food on <i>My menu</i>. It goes on today with your usual amount. Always have a bowl, glass or handful? Measure it once with <i>+ My own amount</i>, and it\'s one tap after that.'],
    ['find', 'Find anything else', 'Browse or search for foods. Keep it on your menu, or add it just once.'],
    ['build', 'Build it', 'Put something together from ingredients, like a smoothie, sandwich or pasta bowl. Tick what went in. Name it to keep it on your menu. Something you always use, like almond butter? Tap <i>Edit list</i> beside a row to keep it there.'],
    ['new', 'Add something new', 'A batch you cooked, takeout, or a new store-bought item.'],
    ['bars', 'Watch your day fill', 'The bars fill toward your targets. Gold means you reached a target or went past it.'],
    [null, 'Fix anything', 'Right after you add something, tap <i>Change</i> in the note that pops up. Later, tap it in your list to change or remove it.'],
    ['when', 'Had it earlier?', 'Every add window starts with <i>When</i>. Tap <i>Change</i> there. Catching up on several? Set the time first, then add them.'],
    [null, 'Up late?', 'Until 4 a.m., anything you add counts on the day you\'re finishing. On the wrong day? Tap it in your list, then <i>Move to another day</i>. <i>Copy to another day</i> adds the same thing to another day.'],
    // A, 2026-12-15: setting up comes first (once, in Settings), then logging (each time, on Today)
    ['setup', 'Choose what you track', 'In Settings, under <i>What I track</i>, add the drinks, meds, supplements or activities that are part of your day. Have an ostomy? You can track output there too. Over time, Patterns can show how they connect. Change or turn off any of them whenever you like.'],
    // A, 2026-12-15: drinks are logged like food; meds and supplements are other things in your day, often on a schedule
    ...(trackOn('drinks') ? [['drinks', 'Log drinks', 'Tap a drink on the <i>Drinks</i> card on Today, the same way you add food. For coffee or tea, tick what\'s in it, like milk or sweetener, and it counts too.']] : []),
    ...(trackOn('meds') ? [['meds', 'Meds, activities and more', 'Note other things that are part of your day, like meds, supplements or a walk. Set a schedule in Settings. Each day, tap <i>Done</i> once you\'ve done an activity, or <i>Skip</i>. Daily meds and supplements can count on their own, with <i>Skip</i> for a day you don\'t, or wait for you to tap <i>Taken</i>. You choose which way.']] : []),
    // A, 2026-12-15: always shown, so someone with an ostomy learns it's there
    ...(trackOn('output') ? [['output', 'Track output', 'For those with an ileostomy: log each emptying on the <i>Output</i> tab. It shows in your day\'s overview.']] : []),
    ['week', 'Your week', 'An overview of how each day went. It includes all the details you chose to track. It\'s on the <i>Week</i> tab.'],
    ['patterns', PAT_NAME, 'Starts to make sense of what you track and points out what might matter to you. <i>My last 2 weeks</i> puts it all on one page, ready to share with your dietitian.'],
    ['backup', 'Keep it safe', 'Your diary lives only on this phone, so you can only use it here. Save a backup now and then, in case something happens to the app. You can replace the older backup each time. Deleting the app\'s Home Screen icon deletes the diary too. Getting a new phone? Load your backup file there and keep going. (One day we hope to make this a real app, with an easier setup!)']];
  openSheet(`<h2>What you can do here</h2><p class="sub">Tap Show me to go there.</p><div class="ls tourl">${L.map(([k, b, p]) => `<div class="row"><span><b>${b}</b><small>${p}</small></span>${k ? `<button class="chip" data-hs="${k}">Show me</button>` : ''}</div>`).join('')}</div>
    <button class="go" id="cl" style="margin-top:12px">Got it</button>`, sh => { $('#cl', sh).onclick = closeSheet;
      sh.addEventListener('click', ev => { const b = ev.target.closest('[data-hs]'); if (b) showMe(b.dataset.hs); }); }, settingsSheet);
}
function showMe(k) {
  closeSheet(true);
  if (k === 'new') return newChooser('');
  if (k === 'build') return buildChooser();
  if (k === 'when') return whenSheet();
  if (k === 'backup') { settingsSheet(); const t = document.querySelector('#layer #bk'); if (t) t.scrollIntoView({ block: 'center' }); return; }
  viewDay = null; patView = null;
  if (k === 'output' && !trackOn('output')) k = 'setup';
  if (k === 'setup') { settingsSheet(); const t = document.querySelector('#layer #trk'); if (t) t.scrollIntoView({ block: 'start' }); return; }
  if (k === 'output' || k === 'week' || k === 'patterns') { tab = k; if (k === 'week') weekEnd = day; render(); window.scrollTo(0, 0); return; }
  tab = 'today';
  if (k === 'drinks') { S.drinksOpen = true; save(); }
  if (k === 'meds') { S.medsOpen = true; save(); }
  render();
  const el = k === 'eat' ? $('[aria-label="My menu"]') : k === 'find' ? $('#q') : k === 'drinks' ? $('[data-a="drinksClose"]') : k === 'meds' ? $('#tookc') : null;
  if (el) (el.closest('section') || el).scrollIntoView({ behavior: 'smooth', block: k === 'find' ? 'center' : 'start' }); else window.scrollTo({ top: 0, behavior: 'smooth' });
  const hl = el ? (k === 'find' ? el.parentNode : el.closest('section') || el) : $('.gb');
  if (hl) { hl.classList.add('flash'); setTimeout(() => hl.classList.remove('flash'), 1800); }
}

/* ---------- settings ---------- */
// reminders: a home-screen web app can't send its own notifications without a server, so the phone's Clock app does it
function remindSheet() {
  openSheet(`<h2>Reminders to eat</h2><p class="sub">On days you don't feel like eating, a nudge helps. This app can't send notifications by itself: that needs an outside server, and this app keeps everything on your phone. Your iPhone's Clock app can do it instead, in about a minute.</p>
    <div style="margin:8px 0;border:1.5px solid var(--line);border-radius:16px;padding:12px 14px"><b>On your iPhone</b><ol style="margin:6px 0 0;padding-left:20px;line-height:1.5">
      <li>Open the <b>Clock</b> app, tap <b>Alarms</b>, then tap <b>+</b> and set a time, like 10:30 AM.</li>
      <li>Tap <b>Label</b>, type <b>Quick boost?</b>, then tap <b>Done</b>. Do the same for 2:30 PM and 7:30 PM.</li></ol></div>
    <p class="note">When it goes off, open this app. Under your targets, "Need a quick boost?" has snack ideas with the numbers already worked out. It opens by itself when you're behind for the time of day, even if you haven't had anything yet. Tip: a softer alarm sound makes it feel less like a wake-up call. Tap <b>Sound</b> while setting it up.</p>
    <p class="note">Steps from Apple's page <a href="https://support.apple.com/en-us/118444" target="_blank" rel="noopener">How to set and change alarms on your iPhone</a>.</p>
    <div class="center"><button class="lk" id="rmb">Back to settings</button></div>`, sh => { $('#rmb', sh).onclick = settingsSheet; }, settingsSheet);
}
function installSheet() {
  openSheet(`<h2>${installKind() === 'desktop' ? 'Use it on your phone' : 'Put it on your Home Screen'}</h2><p class="inst-sheet">${installText(installKind())}</p>
    ${S.installHide ? '<button class="go alt" id="inu">Show this note on Today again</button>' : ''}
    <div class="center"><button class="lk" id="inb">Back to settings</button></div>`, sh => { $('#inb', sh).onclick = settingsSheet;
      const u = $('#inu', sh); if (u) u.onclick = () => { S.installHide = false; if (S.ask && S.ask.k !== 'install') S.ask = null; save(); closeSheet(); render(); toast('The note is back on Today.'); }; });
}
function settingsSheet() {
  const tg = targetFor(todayStr()) || { cal: '', pro: '' };
  openSheet(`<h2>Settings</h2>${ABOUT}<p class="sub">Your diary is saved only on this phone. Nothing is sent anywhere.</p>
    <button class="go alt" data-a="help" id="hlp" style="margin:0 0 16px">What you can do here</button>
    <div id="trk" style="margin:0 0 22px"><b>What I track</b><p class="note">Food is always on. Everything else is optional: switch on what helps you, any time. Switching one off hides it but keeps anything already logged.</p>
    ${(() => { // A (2026-12-10): every extra is a plain on/off; the ones with a list or details get a "My ..." row under the switch, all alike
      const sw = (id, k, name, note) => `<label class="sw"><span>${name}<small class="note" style="display:block;margin:0">${note}</small></span><input type="checkbox" id="${id}" ${trackOn(k) ? 'checked' : ''}></label>`;
      const sub = (id, k, name, note) => `<button class="row" id="${id}" data-for="${k}" style="border-top:1px solid var(--line);padding-left:16px" ${trackOn(k) ? '' : 'hidden'}><span>${name}<small>${note}</small></span><span class="n">›</span></button>`;
      return sw('trd', 'drinks', 'Drinks', 'Adds a Drinks card on Today: quick buttons for water, tea, coffee and more, with the time')
        + sub('dtb', 'drinks', 'My drink buttons', esc(drinkTypes().filter(t => !t.hidden).map(t => t.name).join(', ')) || 'Nothing yet. Tap to add your drinks.')
        + sw('trm', 'meds', 'Meds, supplements and activities', 'Adds a Meds, activities and more card on Today: meds, supplements and activities like a walk or physio, as needed or at set times each day. A record only, with no reminders')
        + sub('mml', 'meds', 'My meds, supplements and activities', medTypes().length ? esc(medTypes().map(t => t.name).join(', ')) : 'Nothing yet. Tap to set up your list and times.')
        + sw('tro', 'output', 'Output', 'Adds an Output tab at the bottom, to log each emptying: when, why and consistency')
        + sw('trmg', 'mg', 'Magnesium (optional)', 'Adds a line under your bars on Today. Often low with a high output ileostomy')
        + sub('mgs', 'mg', 'Magnesium details', `Why it matters${S.mgAim ? `, and your aim: ${fmt(S.mgAim)} mg a day` : ', and an optional aim from your care team'}`)
        + sw('trw', 'weight', 'Weight', 'Adds a Weigh in line on Today, a Weight card on the Week tab and on each day, and the trend on Patterns'); })()}</div>
    <b>Your targets</b><p class="note">From your dietitian, or worked out with the helper below. A target is a minimum: going past it is a bonus. A change applies from today; past days keep the targets they had.</p>
    <div class="two"><div><label class="f" for="sc">Calories a day</label><input class="in" id="sc" inputmode="numeric" value="${tg.cal}"></div><div><label class="f" for="sp">Protein a day (g)</label><input class="in" id="sp" inputmode="decimal" value="${tg.pro}"></div></div>
    <p class="err" id="serr" role="alert"></p><button class="go" id="st">Save targets</button><button class="lk" id="sth" style="display:block;margin:4px auto 0">Help me work out my targets</button>
    <div style="margin-top:22px"><b>Backup</b><p class="note">A backup file holds your whole diary. Save it to your Files app or iCloud Drive, so a lost or new phone doesn't lose anything. <b style="font-weight:600;color:var(--ink)">Deleting the Every Bite icon from your Home Screen deletes your diary too, so save a backup first.</b> ${S.lastBackup ? 'Last saved ' + esc(new Date(S.lastBackup).toLocaleDateString('en-CA', { month: 'long', day: 'numeric' })) + '.' : 'Not saved yet.'}</p>
    <button class="go alt" id="bk">Save a backup file</button>
    <button class="go alt" id="ldb">Load a backup or menu file</button><input type="file" id="ld" accept=".json,application/json" hidden tabindex="-1" aria-hidden="true"><p class="note" id="bmsg" role="status"></p></div>
    <div style="margin-top:22px"><b>Share my menu</b><p class="note">Saves your menu foods as a file to send to a friend. It holds foods only, never your diary. They load it with "Load a file" below.</p><button class="go alt" id="shm">Share my menu</button><p class="note" id="shmsg" role="status"></p></div>
    <div style="margin-top:14px"><label class="sw"><span>Show "Need a quick boost?"</span><input type="checkbox" id="sb" ${D.show.quickBoost && !S.boostOff ? 'checked' : ''}></label></div>
    ${installKind() ? `<button class="row" id="ins" style="border-top:1px solid var(--line);margin-top:6px"><span>${installKind() === 'desktop' ? 'Use it on your phone' : 'Put this on your Home Screen'}<small>${installKind() === 'desktop' ? 'Where to open it' : "Opens like an app and keeps your diary safe. Links to your phone maker's own steps."}</small></span><span class="n">›</span></button>` : ''}
    <button class="row" id="rmd" style="border-top:1px solid var(--line);${installKind() ? '' : 'margin-top:6px'}"><span>Set up reminders to eat<small>A nudge on your phone at times you choose, like 10:30, 2:30 and 7:30</small></span><span class="n">›</span></button>
    ${S.sample ? '<div class="center"><button class="lk red" id="cs">Clear the sample foods</button></div>' : ''}
    <div style="margin-top:22px"><b>Start fresh</b><p class="note">Erases everything on this phone: your foods, everything logged, output entries and targets. Save a backup first if you might want any of it.</p><button class="go alt" id="wipe" style="color:var(--red)">Erase everything and start fresh</button><div id="wipeask" hidden><p class="note"><b>Are you sure?</b> This can't be undone unless you have a backup file.</p><div class="two"><button class="go alt" id="wipeno">Keep everything</button><button class="go" id="wipeyes" style="background:var(--red)">Yes, erase it all</button></div></div></div>
    <p class="note" style="margin-top:16px">Every Bite, a food diary where every bit counts. Built with Claude; it doesn't use Claude to run. Your diary never leaves this phone. The app goes online only to check for its own updates and to look up barcodes.</p><p class="note" style="margin-top:6px">© 2026 A. All rights reserved.</p>`, sh => { $('#hlp', sh).onclick = helpSheet; $('#rmd', sh).onclick = remindSheet; const ins = $('#ins', sh); if (ins) ins.onclick = installSheet;
    $('#sth', sh).onclick = () => targetHelper(settingsSheet);
    $('#st', sh).onclick = () => { if (setTargets(num($('#sc', sh).value), num($('#sp', sh).value), $('#serr', sh))) { closeSheet(); render(); toast('Targets saved'); } };
    $('#bk', sh).onclick = () => backup($('#bmsg', sh));
    $('#trd', sh).onchange = ev => { S.track = S.track || {}; S.track.drinks = ev.target.checked; $('#dtb', sh).hidden = !ev.target.checked; save(); render(); };
    $('#trmg', sh).onchange = ev => { S.track = S.track || {}; S.track.mg = ev.target.checked; $('#mgs', sh).hidden = !ev.target.checked; save(); render(); };
    $('#trw', sh).onchange = ev => { S.track = S.track || {}; S.track.weight = ev.target.checked; S.weightAsked = true; save(); render(); };
    $('#trm', sh).onchange = ev => { S.track = S.track || {}; S.track.meds = ev.target.checked; $('#mml', sh).hidden = !ev.target.checked; save(); render(); };
    const mml = $('#mml', sh); if (mml) mml.onclick = () => medListSheet(settingsSheet);
    $('#mgs', sh).onclick = () => mgSheet(true);
    $('#tro', sh).onchange = ev => { S.track = S.track || {}; S.track.output = ev.target.checked; S.outputAsked = true; save(); render(); };
    $('#shm', sh).onclick = () => shareMenu($('#shmsg', sh));
    $('#dtb', sh).onclick = drinkTypesSheet;
    $('#ldb', sh).onclick = () => $('#ld', sh).click();
    $('#ld', sh).onchange = e => { if (e.target.files[0]) restore(e.target.files[0], $('#bmsg', sh)); };
    $('#sb', sh).onchange = e => { S.boostOff = !e.target.checked; save(); render(); };
    const cs = $('#cs', sh); if (cs) cs.onclick = sureFn(cs, () => { clearSample(); closeSheet(); });
    $('#wipe', sh).onclick = () => { $('#wipeask', sh).hidden = false; $('#wipe', sh).hidden = true; $('#wipeno', sh).focus(); };
    $('#wipeno', sh).onclick = () => { $('#wipeask', sh).hidden = true; $('#wipe', sh).hidden = false; };
    $('#wipeyes', sh).onclick = () => { S = blank(); save(); day = todayStr(); query = ''; tab = 'today'; draftOut = null; closeSheet(); render(); toast('Erased. Starting fresh.'); };
  });
}
/* ---------- target helper: an estimate for people without a dietitian's numbers ----------
   Calories: Mifflin-St Jeor resting needs (10 x kg + 6.25 x cm - 5 x age, +5 male, -161 female, -78 the average of the two) x activity, plus extra for the goal.
   Recovering adds 300 calories (an estimate: healing and regaining weight use extra energy); the result also shows ESPEN's 25 to 30 calories per kg for people with cancer as a check
   (ESPEN guidance, summarised in https://pmc.ncbi.nlm.nih.gov/articles/PMC10574131/).
   Protein per kg of body weight: 0.8 is the healthy adult minimum (Health Canada / US Dietary Reference Intakes), so Keep my weight uses 1.0, since ESPEN's cancer guideline asks for more than 1 g per kg (four-eyes review, 2026-12-09); 1.2 to 1.5 is common advice when healing (ESPEN); 1.4 to 2.0 for strength training (ISSN). */
const ACT = [[1.2, 'Mostly sitting', ''], [1.375, 'Lightly active', 'walks, light chores'], [1.55, 'Active most days', 'exercise 3 to 5 days a week'], [1.725, 'Very active', 'hard exercise or a physical job']];
const GOALS = [['keep', 'Keep my weight', 0, 1.0, ''], ['gain', 'Gain weight', 400, 1.2, 'about 400 more calories a day'], ['recover', 'Recovering from surgery or illness', 300, 1.3, 'more protein and about 300 more calories for healing'], ['strength', 'Build strength', 200, 1.6, 'more protein, a little more food']];
function targetHelper(after) {
  const x = { unit: 'imp', sex: 'avg', act: 1.2, goal: 'keep', age: '', ft: '', inch: '', lb: '', cm: '', kg: '', ...(S.helper || {}) };
  const chips = (key, list) => list.map(([v, w, sm]) => `<button class="chip" data-hk="${key}" data-hv="${v}" aria-pressed="${String(x[key]) === String(v)}">${w}${sm ? `<small style="display:block;font-weight:400;color:var(--mut)">${sm}</small>` : ''}</button>`).join('');
  const body = () => x.unit === 'imp'
    ? `<div class="two"><div><label class="f" for="hft">Height, feet</label><input class="in" id="hft" inputmode="numeric" value="${esc(x.ft)}"></div><div><label class="f" for="hin">and inches</label><input class="in" id="hin" inputmode="decimal" value="${esc(x.inch)}"></div></div><label class="f" for="hlb">Weight, pounds</label><input class="in" id="hlb" inputmode="decimal" value="${esc(x.lb)}">`
    : `<div class="two"><div><label class="f" for="hcm">Height, cm</label><input class="in" id="hcm" inputmode="decimal" value="${esc(x.cm)}"></div><div><label class="f" for="hkg">Weight, kg</label><input class="in" id="hkg" inputmode="decimal" value="${esc(x.kg)}"></div></div>`;
  openSheet(`<h2>Work out my targets</h2><p class="sub" style="color:var(--ink);font-weight:600">During treatment, use the numbers your care team gives you. This helper is only for when you don't have any yet.</p><p class="note" style="margin:0 0 6px">It gives an estimate from a formula many dietitians start with.</p>
    <label class="f" for="hage">Age</label><input class="in" id="hage" inputmode="numeric" value="${esc(x.age)}" style="max-width:120px">
    <label class="f">Units</label><div class="chips">${chips('unit', [['imp', 'Feet and pounds'], ['met', 'cm and kg']])}</div>
    <div id="hbody">${body()}</div>
    <label class="f">The formula differs a little by body</label><div class="chips">${chips('sex', [['f', 'Female'], ['m', 'Male'], ['avg', 'Use an average']])}</div>
    <label class="f">How active you are</label><div class="chips">${chips('act', ACT)}</div>
    <label class="f">Your goal</label><div class="chips">${chips('goal', GOALS.map(g => [g[0], g[1], g[4]]))}</div>
    <div class="sum" id="hres" role="status"></div>
    <button class="go" id="huse">Use these numbers</button><p class="err" id="herr" role="alert"></p>`, sh => {
    const read = () => { ['age', 'ft', 'inch', 'lb', 'cm', 'kg'].forEach(k => { const el = $('#h' + (k === 'inch' ? 'in' : k), sh); if (el) x[k] = el.value; }); };
    const calc = () => { read(); const age = num(x.age), cm = x.unit === 'imp' ? (num(x.ft) * 12 + (num(x.inch) || 0)) * 2.54 : num(x.cm), kg = x.unit === 'imp' ? num(x.lb) * 0.4536 : num(x.kg);
      if (!(age >= 14 && age <= 110 && cm >= 120 && cm <= 230 && kg >= 30 && kg <= 300)) return null;
      const g = GOALS.find(z => z[0] === x.goal), bmr = 10 * kg + 6.25 * cm - 5 * age + ({ f: -161, m: 5, avg: -78 })[x.sex];
      return { cal: Math.round((bmr * x.act + g[2]) / 50) * 50, pro: Math.round(kg * g[3] / 5) * 5, gpk: g[3], g, kg }; };
    const show = () => { const r = calc(), el = $('#hres', sh);
      el.innerHTML = r ? `About ${fmt(r.cal)} calories and ${fmt(r.pro)} g protein a day <span class="tg">estimate</span><p class="note" style="font-weight:400;margin:6px 0 0">Calories: your body's resting needs (the Mifflin-St Jeor formula) times how active you are${r.g[2] ? `, plus ${r.g[2]} for your goal` : ''}. Protein: ${r.gpk} g for each kg you weigh.${` For people with cancer, ESPEN (European nutrition experts) suggests about ${fmt(Math.round(25 * r.kg / 50) * 50)} to ${fmt(Math.round(30 * r.kg / 50) * 50)} calories a day for your weight, and more than 1 g of protein for each kg. Your care team may suggest different numbers.`} Both count as a minimum to reach.</p>`
        : '<span style="font-weight:400">Fill in your age, height and weight to see your numbers.</span>';
      $('#huse', sh).disabled = !r; };
    sh.addEventListener('click', ev => { const b = ev.target.closest('[data-hk]'); if (!b) return; read(); const k = b.dataset.hk; x[k] = k === 'act' ? +b.dataset.hv : b.dataset.hv;
      sh.querySelectorAll(`[data-hk="${k}"]`).forEach(c => c.setAttribute('aria-pressed', c === b)); if (k === 'unit') $('#hbody', sh).innerHTML = body(); show(); });
    sh.addEventListener('input', show); show();
    $('#huse', sh).onclick = () => { const r = calc(); if (!r) return; if (setTargets(r.cal, r.pro, $('#herr', sh))) { S.helper = x; save(); closeSheet(); render(); toast('Targets saved'); after && setTimeout(after, 260); } };
  }, after || null);
}
function whenSheet() {
  const W = [['08:00', 'Breakfast'], ['12:30', 'Lunch'], ['15:30', 'Afternoon'], ['18:00', 'Supper'], ['20:30', 'Evening']];
  openSheet(`<h2>When did you have it?</h2><p class="sub">The foods and drinks you add next go at this time, until you tap "Back to now". You can still change any one of them after.</p>
    <div class="chips">${W.map(([t, w]) => `<button class="chip" data-wt="${t}">${w}<span>${time12(t)}</span></button>`).join('')}</div>
    <label class="f" for="wtm">Or pick a time</label><input class="in" id="wtm" type="time" value="${logAt() || '12:00'}"><button class="go" id="wok">Use this time</button>`, sh => {
    const use = t => { if (!t) return; S.logAt = { day, time: t }; save(); closeSheet(); render(); toast(`Foods you add now go at ${time12(t)}.`); };
    sh.querySelectorAll('[data-wt]').forEach(b => b.onclick = () => use(b.dataset.wt));
    $('#wok', sh).onclick = () => use($('#wtm', sh).value);
  });
}
function setTargets(cal, pro, err) {
  if (!(cal > 0)) { err.textContent = 'Add your daily calories, a number like 2,600.'; return false; }
  if (!(pro > 0)) { err.textContent = 'Add your daily protein in grams.'; return false; }
  const t = todayStr(); S.targets = S.targets.filter(x => x.from !== t); S.targets.push({ from: S.targets.length ? t : '2000-01-01', cal, pro }); save(); return true;
}
async function backup(msg) {
  const data = JSON.stringify({ app: 'food-diary', saved: new Date().toISOString(), diary: S }, null, 1);
  const name = `food-diary-backup-${todayStr()}.json`, file = new File([data], name, { type: 'application/json' });
  const done = () => { S.lastBackup = Date.now(); save(); msg.textContent = 'Backup saved. Keep it in Files or iCloud Drive.'; };
  try {
    if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: 'Every Bite backup' }); done(); return; }
  } catch (e) { if (e && e.name === 'AbortError') { msg.textContent = 'Backup not saved.'; return; } }
  try { const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; document.body.appendChild(a); a.click(); a.remove(); done(); }
  catch (_) { msg.textContent = 'Saving a file is blocked here. It works in the real app on your phone.'; }
}
function restore(file, msg) {
  if (!file) return;
  const r = new FileReader();
  r.onload = () => {
    try {
      const x = JSON.parse(r.result); if (x && x.app === 'food-diary-foods') { addFoodsFrom(r.result, msg); return; }
      if (!x || x.app !== 'food-diary' || !x.diary || !Array.isArray(x.diary.log)) throw 0;
      msg.innerHTML = `This backup has ${x.diary.log.length} logged foods, saved ${esc(new Date(x.saved).toLocaleDateString('en-CA', { month: 'long', day: 'numeric', year: 'numeric' }))}. Loading it replaces what's on this phone now. <button class="lk red" id="yes">Replace with the backup</button>`;
      $('#yes').onclick = () => { S = Object.assign(blank(), x.diary); S.outputs = S.outputs || []; if (x.saved && !(S.lastBackup > x.saved)) S.lastBackup = x.saved; /* the file just loaded is itself a backup */ save(); closeSheet(); day = todayStr(); render(); toast('Backup loaded'); };
    } catch (_) { msg.textContent = 'That file isn\'t a food diary backup.'; }
  };
  r.readAsText(file);
}

/* ---------- foods worked out by Claude: {"app":"food-diary-foods","foods":[{name,usual,cal,pro,est,fat,sod,pot,portions:[{name,mult}],source}]} ---------- */
function addFoodsFrom(text, msg) {
  let x; try { const t = String(text || ''); x = JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1)); } catch (_) { x = null; }
  if (!x || x.app !== 'food-diary-foods' || !Array.isArray(x.foods)) { msg.textContent = 'That doesn\'t look like a foods list. Copy the whole block, from the first { to the last }.'; return; }
  const ok = x.foods.filter(f => f && typeof f.name === 'string' && f.name.trim() && Number(f.cal) >= 0 && Number(f.pro) >= 0);
  let added = 0, updated = 0;
  ok.forEach(f => {
    const clean = { group: sect(f.group, f.name), name: f.name.trim().slice(0, 80), usual: String(f.usual || 'usual amount').slice(0, 60), cal: Number(f.cal), pro: Number(f.pro), est: !!f.est, boost: !!f.boost, source: String(f.source || '').slice(0, 200),
      portions: Array.isArray(f.portions) ? f.portions.filter(p => p && p.name && Number(p.mult) > 0).map(p => ({ name: String(p.name).slice(0, 60), mult: Number(p.mult) })) : [] };
    ['fat', 'sod', 'pot', 'mg'].forEach(k => { if (Number(f[k]) >= 0 && f[k] !== null && f[k] !== '') clean[k] = Number(f[k]); });
    const same = S.foods.find(g => !g.sample && g.name.toLowerCase() === clean.name.toLowerCase());
    if (same) { Object.assign(same, clean); delete same.removed; delete same.once; updated++; } else { S.foods.push({ id: uid(), ...clean }); added++; }
  });
  save(); render();
  msg.textContent = ok.length ? `Done: ${added} added${updated ? `, ${updated} updated` : ''}. They're on your menu.` : 'No foods found in that list.';
}

/* ---------- sample foods for trying it out: made-up numbers, clearly marked ---------- */
function loadSample() {
  const F = [['Muffin', 'small, homemade', 230, 7], ['Laughing Cow', '1 wedge', 35, 2], ['Greek yogurt', 'my small bowl', 150, 15, 0, [['Half a small bowl', .5], ['My large bowl', 1.7]]], ['Banana', '1 medium', 105, 1],
    ['Smoothie', 'my large glass', 415, 25, 1], ['Crackers and cheddar', '8 crackers', 260, 12], ['Squash soup', '1 cup', 180, 4], ['Pasta bowl', 'my pasta bowl', 650, 32], ['Pancakes', '3, almond butter, syrup', 415, 19, 1], ['Turmeric latte', '1 mug', 160, 10]];
  S.foods.push(...F.map(f => ({ id: uid(), name: f[0], usual: f[1], cal: f[2], pro: f[3], boost: !!f[4], portions: (f[5] || []).map(p => ({ name: p[0], mult: p[1] })), sample: true })));
  S.sample = true; save(); render();
}
function clearSample() { const ids = new Set(S.foods.filter(f => f.sample).map(f => f.id)); S.foods = S.foods.filter(f => !f.sample); S.log = S.log.filter(e => !ids.has(e.foodId)); S.sample = false; save(); render(); }

/* ---------- taps, holds and buttons ---------- */
let hold = null;
const app = $('#app');
app.addEventListener('pointerdown', e => {
  const b = e.target.closest('[data-tap]'); if (!b) return;
  const h = { id: b.dataset.tap, x: e.clientX, y: e.clientY, fired: false }; hold = h;
  h.t = setTimeout(() => { if (h.fired) return; h.fired = true; navigator.vibrate && navigator.vibrate(10); logSheet(h.id); }, 480);
});
app.addEventListener('pointermove', e => { if (hold && Math.hypot(e.clientX - hold.x, e.clientY - hold.y) > 10) { clearTimeout(hold.t); hold.cancel = true; } });
['pointerup', 'pointercancel'].forEach(t => app.addEventListener(t, () => { if (hold) clearTimeout(hold.t); }));
app.addEventListener('change', e => { if (e.target.id === 'ldm' && e.target.files[0]) restore(e.target.files[0], $('#stmsg')); });
app.addEventListener('click', e => {
  const tap = e.target.closest('[data-tap]');
  if (tap) {
    const h = hold; hold = null;
    if (h && h.id === tap.dataset.tap && (h.fired || h.cancel)) return;
    if (editMenu && tap.closest('.grp, .mn') && !tap.closest('.often')) return editTile(tap.dataset.tap);
    if (e.detail === 0 || !h || h.id === tap.dataset.tap) quickLog(tap.dataset.tap);
    return;
  }
  const gp = e.target.closest('[data-grp]'); if (gp) { const g = gp.dataset.grp, was = (S.openGroups || []).includes(g); S.openGroups = was ? [] : [g]; save(); render(); if (!was) { const el = document.querySelector(`.gh[data-grp="${CSS.escape(g)}"]`); el && el.scrollIntoView({ block: 'nearest' }); } return; }
  const tb = e.target.closest('[data-tab]'); if (tb) { tab = tb.dataset.tab; viewDay = null; if (tab === 'today') { day = todayStr(); query = ''; } patView = null; if (tab === 'week') weekEnd = day; render(); window.scrollTo(0, 0); return; }
  const srcb = e.target.closest('[data-src]'); if (srcb) return sourcesSheet(srcb.dataset.src, tab === 'week' && viewDay ? viewDay : day);
  const snk = e.target.closest('[data-snack]'); if (snk) return logSnack(snk.dataset.snack);
  const dkb = e.target.closest('[data-drink]'); if (dkb) return drinkSheet(null, dkb.dataset.drink);
  const dp = e.target.closest('[data-dayp]'); if (dp) { viewDay = dp.dataset.dayp; render(); window.scrollTo(0, 0); return; }
  const ou = e.target.closest('[data-out]'); if (ou) return outputSheet(ou.dataset.out);
  const mdb = e.target.closest('[data-med]'); if (mdb) return medSheet(mdb.dataset.med);
  const mtb = e.target.closest('[data-medt]'); if (mtb) return medSheet(null, mtb.dataset.medt);
  const plb = e.target.closest('[data-plan]'); if (plb) return planAct(plb.dataset.plan, plb.dataset.pa);
  const en = e.target.closest('[data-entry]'); if (en) { const le = S.log.find(x => x.id === en.dataset.entry); return le && isBuild(le.kind) ? buildSheet(le.kind, le.id) : entrySheet(en.dataset.entry); }
  const li = e.target.closest('[data-list]'); if (li) { const f = ensureListFood(+li.dataset.list); return logSheet(f.id); }
  const adi = e.target.closest('[data-addin]'); if (adi) { addInSheet(adi.dataset.addin); return; }
  const idb = e.target.closest('[data-idea]'); if (idb) { const x = ideaItems().find(y => y.k === +idb.dataset.idea); if (!x) return; addIdea(x);
    const f = S.foods.find(g => !g.sample && g.name.toLowerCase() === x.name.toLowerCase()); if (!f) return; f.once = true; save(); return logSheet(f.id); }
  const a = e.target.closest('[data-a]'); if (!a) return;
  const act = a.dataset.a;
  if (SURE.has(act) && !armSure(a)) return;
  if (act === 'prev') { day = addDays(day, -1); render(); }
  else if (act === 'clearQ') { query = ''; render(); const q = $('#q'); if (q) q.scrollIntoView({ block: 'center' }); }
  else if (act === 'addToday') { const q = $('#q'); if (q) { q.scrollIntoView({ behavior: 'smooth', block: 'center' }); setTimeout(() => q.focus({ preventScroll: true }), 250); } }
  else if (act === 'dayPage') { tab = 'week'; weekEnd = day; viewDay = day; render(); window.scrollTo(0, 0); }
  else if (act === 'wkPrev') { weekEnd = addDays(weekEnd, -7); render(); }
  else if (act === 'wkNext') { weekEnd = addDays(weekEnd, 7); if (weekEnd > todayStr()) weekEnd = todayStr(); render(); }
  else if (act === 'dayBack') { viewDay = null; if (dayFrom) { tab = dayFrom; dayFrom = null; } render(); window.scrollTo(0, 0); }
  else if (act === 'hideTip') { S.hideTips = S.hideTips || {}; S.hideTips[a.dataset.k] = 1; save(); render(); toast('Tip hidden', () => { delete S.hideTips[a.dataset.k]; save(); render(); }); }
  else if (act === 'patSpan') { S.patSpan = +a.dataset.n; save(); render(); }
  else if (act === 'patDay') { dayFrom = 'patterns'; tab = 'week'; viewDay = a.dataset.d; render(); window.scrollTo(0, 0); }
  else if (act === 'dayEdit') { day = viewDay; viewDay = null; tab = 'today'; render(); window.scrollTo(0, 0); }
  else if (act === 'next') { day = addDays(day, 1); if (day > realToday()) day = realToday(); render(); }
  else if (act === 'today') { day = todayStr(); render(); }
  else if (act === 'aheadDay') { day = realToday(); render(); }
  else if (act === 'settings') settingsSheet();
  else if (act === 'when') whenSheet();
  else if (act === 'whenNow') { S.logAt = null; save(); render(); }
  else if (act === 'tHelp') targetHelper();
  else if (act === 'newFood') newChooser(a.dataset.name || '');
  else if (act === 'mgSet') mgSheet();
  else if (act === 'drinksOff') { S.track = S.track || {}; S.track.drinks = false; save(); render(); toast('Drinks are off. Turn them back on in Settings, under What I track.', () => { S.track.drinks = true; save(); render(); }); }
  else if (act === 'medsOpen' || act === 'medsClose') { S.medsOpen = act === 'medsOpen'; save(); render(); }
  else if (act === 'kindSeen') { S.kindSeen = 1; save(); render(); }
  else if (act === 'medQuick') medQuickSheet();
  else if (act === 'medNew') medTypeSheet();
  else if (act === 'medList') medListSheet();
  else if (act === 'outputOff') { S.track = S.track || {}; S.track.output = false; S.outputAsked = true; tab = 'today'; save(); render(); toast('Output is off. Anything logged is kept. Turn it back on in Settings, under What I track.', () => { S.track.output = true; tab = 'output'; save(); render(); }); }
  else if (act === 'drinksOpen' || act === 'drinksClose') { S.drinksOpen = act === 'drinksOpen'; save(); render(); }
  else if (act === 'boostHide' || act === 'boostShow') { S.boostManual = { day: todayStr(), open: act === 'boostShow' }; save(); render(); }
  else if (act === 'boostEdit') boostSheet();
  else if (act === 'again') againSheet();
  else if (act === 'weight') weightSheet();
  else if (act === 'weightDay') weightSheet(a.dataset.d);
  else if (act === 'weightOn') { S.track = S.track || {}; S.track.weight = true; save(); render(); weightSheet(); }
  else if (act === 'weightNo') { S.weightAsked = true; save(); render(); }
  else if (act === 'summary') { patView = 'summary'; render(); window.scrollTo(0, 0); }
  else if (act === 'sumBack') { patView = null; render(); window.scrollTo(0, 0); }
  else if (act === 'snackMore') { snackShift++; render(); }
  else if (act === 'snackAll') snackSheet();
  else if (act === 'haveBackup') { const i = document.createElement('input'); i.type = 'file'; i.accept = '.json,application/json'; i.onchange = () => { if (i.files[0]) restore(i.files[0], $('#bkw')); }; i.click(); }
  else if (act === 'tSkip') { S.tSkip = true; save(); render(); toast('Skipped for now. Tap any food on your menu to add it.'); }
  else if (act === 'tUnskip') { S.tSkip = false; save(); render(); }
  else if (act === 'setTargets') { if (setTargets(num($('#t-cal').value), num($('#t-pro').value), $('#t-err'))) render(); }
  else if (act === 'sample') loadSample();
  else if (act === 'starter') addStarter();
  else if (act === 'pickMenu') { const f = $('#ldm'); if (f) f.click(); }
  else if (act === 'browse') browseSheet();
  else if (act === 'buildIt') buildChooser();
  else if (act === 'sectSeen') { S.sectSeen = true; save(); render(); }
  else if (act === 'starterSkip') { S.starterDone = true; save(); render(); toast('Empty menu. Search a food, then "+ Keep on my menu".'); }
  else if (act === 'drink') drinkSheet(a.dataset.k);
  else if (act === 'drinkAgain') { const L = (S.drinks || []).slice().sort((x, y) => (x.date + tk(x.time)) < (y.date + tk(y.time)) ? 1 : -1), ld = L[0], t = ld && drinkTypes().find(x => x.id === ld.type); if (!t) return;
    const nd = { id: uid(), date: day, type: t.id, ml: ld.ml, count: ld.count || 1, time: defTime() }; if (ld.name && t.ask) nd.name = ld.name; if (ld.extras && ld.extras.length) nd.extras = JSON.parse(JSON.stringify(ld.extras)); Object.assign(nd, drinkAll(t, nd));
    S.drinks.push(nd); save(); render(); toast(`Added ${drinkName(nd)}, ${mlText(nd.ml)}`, () => { S.drinks = S.drinks.filter(x => x.id !== nd.id); save(); render(); }, () => drinkSheet(null, nd.id), 'Change'); }
  else if (act === 'newDrink') drinkTypeSheet(null, id => drinkSheet(id));
  else if (act === 'drinkFind') drinkFindSheet();
  else if (act === 'addPreset') { if (S.sample) clearSample(); addFoodsFrom(JSON.stringify(PRESET), { set textContent(v) { toast(v); } }); S.presetAdded = true; save(); render(); }
  else if (act === 'clearSample') clearSample();
  else if (act === 'oftenHide' || act === 'oftenShow') { S.oftenHide = act === 'oftenHide'; save(); render(); }
  else if (act === 'outOn') { S.track.output = true; S.outputAsked = true; save(); render(); toast('Output is on. It has its own tab at the bottom.'); }
  else if (act === 'outNo') { S.outputAsked = true; save(); render(); }
  else if (act === 'dayMark') { S.dayMark = S.dayMark || {}; if (a.dataset.m) S.dayMark[viewDay] = a.dataset.m; else delete S.dayMark[viewDay]; save(); render(); }
  else if (act === 'dayView') { S.dayView = a.dataset.v; save(); render(); }
  else if (act === 'editMenu') { editMenu = !editMenu; render(); }
  else if (act === 'help') helpSheet();
  else if (act === 'chooseTrack') { settingsSheet(); const t = document.querySelector('#layer #trk'); if (t) t.scrollIntoView({ block: 'start' }); }
  else if (act === 'installHide') { S.installHide = true; save(); render(); toast(`Hidden. To see it again, open Settings and tap ${installKind() === 'desktop' ? 'Use it on your phone' : 'Put this on your Home Screen'}.`); }
  else if (act === 'backup') settingsSheet();
  else if (act === 'exportA') exportForAnalysis($('#emsg'));
  else if (act === 'clearDay') {
    const n = S.log.filter(x => x.date === day).length;
    openSheet(`<h2>Clear ${day === todayStr() ? "today's" : esc(shortDate(day)) + "'s"} list?</h2><p class="sub">Removes the ${n} ${n === 1 ? 'food' : 'foods'} logged on this day. Your menu, your foods, your targets and other days stay as they are.</p><button class="go" id="cy" style="background:var(--red)">Clear this day</button><button class="go alt" id="cn">Keep it</button>`, sh => {
      $('#cn', sh).onclick = () => closeSheet();
      $('#cy', sh).onclick = () => { const kept = S.log.filter(x => x.date === day), d0 = day; S.log = S.log.filter(x => x.date !== d0); save(); closeSheet(); render(); toast('Cleared', () => { S.log.push(...kept); save(); render(); }); };
    });
  }
});
// desktop right-click opens the amount sheet, like a hold on the phone
app.addEventListener('contextmenu', e => { const b = e.target.closest('[data-tap]'); if (!b) return; e.preventDefault(); if (hold && hold.fired) return; if (hold) { clearTimeout(hold.t); hold.fired = true; } else hold = { id: b.dataset.tap, fired: true }; logSheet(b.dataset.tap); });
app.addEventListener('focusin', e => { if (e.target.id === 'q') loadList(); });
app.addEventListener('keydown', e => { const b = e.target.closest && e.target.closest('[data-src][role=button]'); if (b && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); sourcesSheet(b.dataset.src, day); } });
app.addEventListener('input', e => {
  if (e.target.id !== 'q') return;
  query = e.target.value; $('#results').innerHTML = results(); document.body.classList.toggle('srching', !!query.trim());
});
// a new day starts while the app is open
let hiddenAt = 0;
document.addEventListener('visibilitychange', () => { if (document.hidden) { hiddenAt = Date.now(); return; }
  // back after 10 minutes or more counts as opening the app again: the folding cards start folded (C1)
  const away = hiddenAt && Date.now() - hiddenAt > 10 * 60000; if (away && !$('#layer').innerHTML) foldToday();
  if (day < todayStr() && !$('#layer').innerHTML) { day = todayStr(); render(); } else if (away && !$('#layer').innerHTML) render(); });

/* ---------- design panel (only with ?dev or #dev) ---------- */
function devPanel() {
  const btn = document.createElement('button'); btn.className = 'dev'; btn.textContent = 'Design'; document.body.appendChild(btn);
  const SZ = [['text', 'Text size', 14, 20, 1, 'px'], ['tileHeight', 'Menu box height', 44, 84, 2, 'px'], ['spacing', 'Space between boxes', 4, 16, 1, 'px'], ['corners', 'Corner roundness', 4, 28, 1, 'px'], ['barThickness', 'Bar thickness', 6, 20, 1, 'px']];
  const CO = [['calLight', 'Calories, light mode'], ['proLight', 'Protein, light mode'], ['bonusLight', 'Bonus, light mode'], ['calDark', 'Calories, dark mode'], ['proDark', 'Protein, dark mode'], ['bonusDark', 'Bonus, dark mode'], ['thickerLight', 'Patterns: thicker, light mode'], ['thinnerLight', 'Patterns: thinner, light mode'], ['reachedLight', 'Patterns: target reached, light mode'], ['thickerDark', 'Patterns: thicker, dark mode'], ['thinnerDark', 'Patterns: thinner, dark mode'], ['reachedDark', 'Patterns: target reached, dark mode']];
  const SH = [['quickBoost', '"Need a quick boost?" row'], ['todaySoFar', '"Today so far" list'], ['moreNumbers', 'Fat, sodium and potassium'], ['undoMessage', '"Added" message with Undo'], ['backupReminder', 'Backup reminder'], ['patternColour', 'Patterns: section colours'], ['patternPictures', 'Patterns: small pictures beside each line']];
  let panel = null;
  const keep = () => { try { localStorage.setItem(DKEY, JSON.stringify(D)); } catch (_) {} applyDesign(); render(); $('#dcopy') && ($('#dout').value = 'Food diary settings:\n' + JSON.stringify(D)); };
  btn.onclick = () => {
    if (panel) { panel.remove(); panel = null; return; }
    panel = document.createElement('section'); panel.className = 'dp'; panel.setAttribute('aria-label', 'Design settings');
    panel.innerHTML = `<h3>Sizes and spacing</h3>${SZ.map(s => `<label>${s[1]}<output id="o-${s[0]}">${D.size[s[0]]}${s[5]}</output><input type="range" min="${s[2]}" max="${s[3]}" step="${s[4]}" value="${D.size[s[0]]}" data-sz="${s[0]}"></label>`).join('')}
      <h3>Colours</h3>${CO.map(c => `<label>${c[1]}<input type="color" value="${D.colours[c[0]]}" data-co="${c[0]}"></label>`).join('')}
      <h3>Show or hide</h3>${SH.map(x => `<label>${x[1]}<input type="checkbox" ${D.show[x[0]] ? 'checked' : ''} data-sh="${x[0]}"></label>`).join('')}
      <h3>Keep these as the defaults</h3><p class="note" style="margin:0 0 6px">Copy this and paste it in our chat.</p><textarea id="dout" readonly></textarea>
      <button class="go" id="dcopy">Copy settings</button><button class="go alt" id="dreset">Back to the defaults</button><p class="note" id="dmsg" role="status"></p>`;
    document.body.appendChild(panel);
    $('#dout').value = 'Food diary settings:\n' + JSON.stringify(D);
    panel.addEventListener('input', e => {
      const t = e.target;
      if (t.dataset.sz) { D.size[t.dataset.sz] = +t.value; $('#o-' + t.dataset.sz).textContent = t.value + 'px'; }
      else if (t.dataset.co) D.colours[t.dataset.co] = t.value;
      else if (t.dataset.sh) D.show[t.dataset.sh] = t.checked;
      keep();
    });
    $('#dcopy').onclick = async () => { try { await navigator.clipboard.writeText($('#dout').value); $('#dmsg').textContent = 'Copied. Paste it in our chat.'; } catch (_) { $('#dout').select(); $('#dmsg').textContent = 'Copy was blocked. The text is selected: copy it by hand.'; } };
    $('#dreset').onclick = () => { D = JSON.parse(JSON.stringify(DESIGN)); try { localStorage.removeItem(DKEY); } catch (_) {} panel.remove(); panel = null; applyDesign(); render(); btn.click(); };
  };
}

/* ---------- start ---------- */
let PRESET = null;
foldToday(); // opening the app: folding cards start folded (C1, 2026-12-16)
render();
// a personal foods list sits beside the app only in the private preview; the public app never has one
fetch('my-foods.json').then(r => r.ok ? r.json() : null).then(x => { if (x && x.app === 'food-diary-foods' && Array.isArray(x.foods)) { PRESET = x; render(); } }).catch(() => {}).finally(autoStarter);
// S1: someone brand new starts with the everyday foods already on their menu (they can take any off), instead of a choice card
function autoStarter() { if (PRESET || S.starterDone || S.log.length || menuFoods().some(f => !f.kind)) return; addStarter(true); }
if (DEV) devPanel();
if ('serviceWorker' in navigator && location.protocol === 'https:') { try { navigator.serviceWorker.register('sw.js').catch(() => {}); } catch (_) {}
  // a new version arrived: reload once so it shows straight away, but never in the middle of something (a window open)
  const hadSW = !!navigator.serviceWorker.controller; let reloaded = false;
  const reloadNow = () => { if (reloaded) return; if ($('#layer').innerHTML) { setTimeout(reloadNow, 3000); return; } reloaded = true; location.reload(); };
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadSW) reloadNow(); }); }
}
