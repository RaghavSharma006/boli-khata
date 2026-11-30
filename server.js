// Boli Khata — voice-first bookkeeping prototype for HackOS Round 2.
// Zero-dependency Node server: serves the single-screen app and a tiny JSON API.
// Data lives in data/khata.json (created on first write). Run: `node server.js`
// or `docker compose up` (see Dockerfile / docker-compose.yml).
const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 3000;
const DATA_FILE = path.join(__dirname, 'data', 'khata.json');
const PUBLIC = path.join(__dirname, 'public');

function load() {
  try { return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')); }
  catch { return { entries: [], nextId: 1 }; }
}
function save(db) {
  fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
  fs.writeFileSync(DATA_FILE, JSON.stringify(db, null, 2));
}

// --- Voice-command parsing (same rules as the browser client) ---
const NUM_WORDS = { ek: 1, do: 2, teen: 3, chaar: 4, paanch: 5, ek: 1, sau: 100, hazar: 1000 };
// --- Hindi (Devanagari) + number-word normalisation ---
// Chrome returns Hindi transcripts in Devanagari, but the parser below only
// reads Latin letters — so every Hindi line came back "unknown". Normalise
// Devanagari digits/keywords to their Latin equivalents first, and widen the
// name match to accept Devanagari names. Also converts number-words
// ("ninety rupees", "नब्बे रुपये") to digits, which speech recognition
// often returns instead of numerals.
const DEVA_DIGITS = { '०': '0', '१': '1', '२': '2', '३': '3', '४': '4', '५': '5', '६': '6', '७': '7', '८': '8', '९': '9' };
const HINDI_WORDS = [
  // Devanagari — phrases first (so "ले लिया" maps before bare "लिया").
  [/रुपये|रुपए|रूपये|रूपए|रुपया/g, 'rupees'],
  [/उधार|उधारी/g, 'udhaar'],
  [/किलो/g, 'kg'],
  [/ग्राम/g, 'g'],
  [/लीटर/g, 'litre'],
  [/पैकेट/g, 'packet'],
  [/पीस/g, 'piece'],
  [/दर्जन/g, 'dozen'],
  [/ले लिया|ले ली|लिए|लिया|ली/g, 'took'],
  [/दे दिए|दे दिया/g, 'paid'],
  [/दिए|दिया/g, 'paid'],
  [/कितना|कितने|बकाया/g, 'owe'],
  [/नहीं|नही/g, 'no'],
  [/रद्द|हटाओ/g, 'cancel'],
  [/एक/g, '1'], [/दो/g, '2'], [/तीन/g, '3'], [/चार/g, '4'], [/पाँच|पांच/g, '5'],
  [/छह/g, '6'], [/सात/g, '7'], [/आठ/g, '8'], [/नौ/g, '9'], [/दस/g, '10'],
  [/बीस/g, '20'], [/तीस/g, '30'], [/चालीस/g, '40'], [/पचास/g, '50'], [/साठ/g, '60'],
  [/सत्तर/g, '70'], [/अस्सी/g, '80'], [/नब्बे/g, '90'], [/सौ/g, '100'], [/हज़ार|हजार/g, '1000'],
  // Roman Hindi (Hinglish) — what Chrome returns when Hindi is spoken with the
  // English recogniser. Word boundaries keep "do" from breaking English.
  [/\brupay|rupaye|rupya\b/g, 'rupees'],
  [/\bkilo|kgs\b/g, 'kg'],
  [/\bliter\b/g, 'litre'],
  [/\bde diye|de diya\b/g, 'paid'],
  [/\bdiye|diya\b/g, 'paid'],
  [/\ble liya|liya|liye\b/g, 'took'],
  [/\bkitna|kitne|bakaya|baki\b/g, 'owe'],
  [/\bnahi|nahin\b/g, 'no'],
  [/\budhar\b/g, 'udhaar'],
  [/\bek\b/g, '1'], [/\bdo\b/g, '2'], [/\bteen\b/g, '3'], [/\bchaar\b/g, '4'], [/\bpaanch|panch\b/g, '5'],
  [/\bchhe|chah\b/g, '6'], [/\bsaat\b/g, '7'], [/\baath\b/g, '8'], [/\bnau\b/g, '9'], [/\bdas\b/g, '10'],
  [/\bgyarah\b/g, '11'], [/\bbarah\b/g, '12'], [/\bterah\b/g, '13'], [/\bchaudah\b/g, '14'], [/\bpandrah\b/g, '15'],
  [/\bsolah\b/g, '16'], [/\bsatrah\b/g, '17'], [/\batharah\b/g, '18'], [/\bunnees\b/g, '19'],
  [/\bbees\b/g, '20'], [/\btees\b/g, '30'], [/\bchalis\b/g, '40'], [/\bpachas\b/g, '50'], [/\bsaath\b/g, '60'],
  [/\bsattar\b/g, '70'], [/\bassi\b/g, '80'], [/\bnabbe\b/g, '90'], [/\bsau\b/g, '100'], [/\bhazaar|hazar\b/g, '1000'],
];
function normalizeHindi(s) {
  let out = s.replace(/[०-९]/g, d => DEVA_DIGITS[d]);
  for (const [re, rep] of HINDI_WORDS) out = out.replace(re, rep);
  return out;
}
const NUM_WORD_VALUES = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
function numberWordsToNum(s) {
  const words = s.trim().split(/\s+/);
  let total = 0, current = 0, seen = false;
  for (const w of words) {
    if (w === 'hundred') { current = (current || 1) * 100; seen = true; }
    else if (w === 'thousand') { total += (current || 1) * 1000; current = 0; seen = true; }
    else if (w in NUM_WORD_VALUES) { current += NUM_WORD_VALUES[w]; seen = true; }
    else return null;
  }
  if (!seen) return null;
  return total + current;
}
function trailingNumberWords(t, before) {
  // Amount spoken as words ("ninety rupees", "twenty five paid"): take the
  // run of number-words right before the marker word and convert it.
  const pre = t.split(before)[0].trim().split(/\s+/);
  const run = [];
  for (let i = pre.length - 1; i >= 0; i--) { const w = pre[i]; if (w in NUM_WORD_VALUES || w === 'hundred' || w === 'thousand') run.unshift(w); else break; }
  return run.length ? numberWordsToNum(run.join(' ')) : null;
}
const NUM_WORD_RE = '(?:zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand)';
function wordsToNum(s) {
  const m = s.match(/(\d+(?:\.\d+)?)/);
  if (m) return parseFloat(m[1]);
  for (const [w, v] of Object.entries(NUM_WORDS)) if (s.includes(w)) return v;
  return null;
}
// Parse a spoken sale: "Ramesh took 2 kg atta, 90 rupees, udhaar"
// Returns {type:'sale', customer, item, qty, unit, amount, udhaar} or {type:'unknown'}
function parseSale(text) {
  const t = normalizeHindi(text.toLowerCase()).replace(/[.,]/g, ' ').replace(/\s+/g, ' ').trim();
  // Amount = the number immediately before "rupees/rs" (NOT the first number — that's the qty).
  const amtMatch = t.match(/(\d+(?:\.\d+)?)\s*(?:rupees?|rs|rupay)\b/);
  let amount = amtMatch ? parseFloat(amtMatch[1]) : null;
  if (amount == null) amount = trailingNumberWords(t, /rupees?|rs|rupay/);
  if (amount == null && /\b(rupees?|rs|rupay|udhaar|paid)\b/.test(t)) {
    // Last number in the line ("Ramesh 2 kilo atta 90 udhaar" — no currency word).
    const nums = t.match(/\d+(?:\.\d+)?/g);
    if (nums) amount = parseFloat(nums[nums.length - 1]);
  }
  // customer = first word (names are spoken first: "Ramesh took ...")
  const nameMatch = t.match(/^([a-z\u0900-\u097F]+)/);
  const customer = nameMatch ? nameMatch[1][0].toUpperCase() + nameMatch[1].slice(1) : null;
  const qtyMatch = t.match(/(\d+(?:\.\d+)?)\s*(kg|g|gram|grams|packet|packets|piece|pieces|litre|litres|l|dozen)\b/);
  const udhaar = /\budhaar\b|\bcredit\b|\budhar\b/.test(t);
  const paid = /\bpaid\b|\bcash\b|\bnakad\b/.test(t) && !udhaar;
  // item = words between qty/unit (or "took") and the amount.
  // Hindi word order puts the item before the verb ("2 kg atta took"), so try that first.
  // If the amount was spoken as words, cut the amount words off first so the
  // item match stops there ("atta ninety rupees" -> item "atta").
  let itemText = t;
  if (!amtMatch) {
    const wm = t.match(new RegExp('(' + NUM_WORD_RE + '(?:\\s+' + NUM_WORD_RE + ')*)\\s*(?:rupees?|rs|rupay)\\b'));
    if (wm) itemText = t.slice(0, wm.index).trim();
  }
  let item = null;
  const hindiItem = itemText.match(/(?:kg|g|litre|packet|piece|dozen|l)\s+(.+?)\s+took\b/);
  if (hindiItem) item = hindiItem[1].trim();
  if (!item) {
    const took = itemText.match(/(?:took|bought|liya|le)\s+(.+?)\s*(?:\d+\s*(?:rupees?|rs|rupay)|$)/);
    if (took) item = took[1].replace(/^\d+\s*(kg|g|packet|piece|litre|l)\s*/i, '').trim();
  }
  if (!item) {
    // Last resort: strip the name, qty/unit, amount, and command words — what's left is the item.
    let rest = t
      .replace(/^([a-z\u0900-\u097F]+)\s+/, '')
      .replace(/\d+(?:\.\d+)?\s*(kg|g|gram|grams|packet|packets|piece|pieces|litre|litres|l|dozen)\b/g, '')
      .replace(/\d+(?:\.\d+)?\s*(?:rupees?|rs|rupay)\b/g, '')
      .replace(new RegExp('(' + NUM_WORD_RE + '(?:\\s+' + NUM_WORD_RE + ')*)\\s*(?:rupees?|rs|rupay)\\b', 'g'), '')
      .replace(/\b(udhaar|paid|took|liya|liye|le|ne|ko|ka|ki|se|par|mein|main)\b/g, '')
      .replace(/(?:^|\s)(?:ने|को|का|की|से|पर|में)(?=\s|$)/g, ' ')
      .replace(/[, ]+/g, ' ').trim();
    if (rest) item = rest;
  }
  if (!customer || amount == null) return { type: 'unknown', raw: text };
  return { type: 'sale', customer, item: item || 'item', qty: qtyMatch ? parseFloat(qtyMatch[1]) : 1, unit: qtyMatch ? qtyMatch[2] : '', amount, udhaar: udhaar || !paid };
}
function parseCommand(text) {
  const t = normalizeHindi(text.toLowerCase()).trim();
  if (/^(cancel|delete|undo)/.test(t)) return { type: 'cancel' };
  if (/paid/.test(t)) {
    // English order ("Ramesh paid 20") and Hindi order ("Ramesh 20 rupees paid").
    const name = (t.match(/^([a-z\u0900-\u097F]+)/) || [])[1];
    if (name) {
      let amount = null;
      const dm = t.match(/(\d+(?:\.\d+)?)\s*(?:rupees?|rs)?\s*paid/) || t.match(/paid\s+(\d+(?:\.\d+)?)/);
      if (dm) amount = parseFloat(dm[1]);
      if (amount == null) amount = trailingNumberWords(t, 'paid');
      if (amount == null) {
        // Amount words after "paid" ("paid twenty rupees").
        const after = (t.split('paid')[1] || '').trim().split(/\s+/);
        const run = [];
        for (const w of after) { if (w in NUM_WORD_VALUES || w === 'hundred' || w === 'thousand') run.push(w); else break; }
        if (run.length) amount = numberWordsToNum(run.join(' '));
      }
      if (amount != null) return { type: 'payment', customer: name[0].toUpperCase() + name.slice(1), amount };
    }
  }
  if (/how much does|kitna|owe/.test(t)) {
    const m = t.match(/(?:does\s+)?([a-z\u0900-\u097F]+)(?:\s+(?:ko|ne|ka|ki|se|को|ने|का|की|से))?\s+owe/);
    if (m) return { type: 'balance', customer: m[1][0].toUpperCase() + m[1].slice(1) };
  }
  if (/^(no|nahi|nahin)[, ]/.test(t) || /^\d+\s*(rupees?|rs)/.test(t)) {
    const amt = wordsToNum(t);
    if (amt != null) return { type: 'correct', amount: amt };
  }
  return parseSale(text);
}
function balances(db) {
  const out = {};
  for (const e of db.entries) {
    if (e.kind === 'sale' && e.udhaar) out[e.customer] = (out[e.customer] || 0) + e.amount;
    if (e.kind === 'payment') out[e.customer] = (out[e.customer] || 0) - e.amount;
  }
  return Object.entries(out).filter(([, v]) => v !== 0)
    .map(([customer, amount]) => ({ customer, amount }));
}

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
function send(res, code, body, type = 'application/json') {
  res.writeHead(code, { 'Content-Type': type });
  res.end(Buffer.isBuffer(body) ? body : typeof body === 'string' ? body : JSON.stringify(body));
}
function readBody(req) {
  return new Promise((resolve) => {
    let b = ''; req.on('data', (c) => b += c); req.on('end', () => { try { resolve(JSON.parse(b || '{}')); } catch { resolve({}); } });
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/api/parse' && req.method === 'POST') {
    const { text } = await readBody(req);
    return send(res, 200, parseCommand(String(text || '')));
  }
  if (url.pathname === '/api/entries' && req.method === 'GET') {
    const db = load();
    return send(res, 200, { entries: db.entries, balances: balances(db) });
  }
  if (url.pathname === '/api/entries' && req.method === 'POST') {
    const body = await readBody(req);
    const db = load();
    const parsed = body.parsed || parseCommand(String(body.text || ''));
    // Speak back in Hindi when the user spoke Hindi (Devanagari input).
    const hi = /[\u0900-\u097F]/.test(String(body.text || ''));
    if (parsed.type === 'sale') {
      const entry = { id: db.nextId++, kind: 'sale', ...parsed, at: new Date().toISOString() };
      db.entries.push(entry); save(db);
      const bal = balances(db).find(b => b.customer === entry.customer);
      return send(res, 200, { ok: true, entry, balance: bal ? bal.amount : 0,
        spoken: hi ? `Record ho gaya. ${entry.customer}, ${entry.qty} ${entry.unit} ${entry.item}, ${entry.amount} रुपये, ${entry.udhaar ? 'उधार' : 'नकद'}। ${entry.customer} अब ${bal ? bal.amount : 0} रुपये देता है।`
          : `Recorded. ${entry.customer}, ${entry.qty} ${entry.unit} ${entry.item}, ${entry.amount} rupees, ${entry.udhaar ? 'udhaar' : 'paid'}. ${entry.customer} now owes ${bal ? bal.amount : 0} rupees.` });
    }
    if (parsed.type === 'payment') {
      const entry = { id: db.nextId++, kind: 'payment', ...parsed, at: new Date().toISOString() };
      db.entries.push(entry); save(db);
      const bal = balances(db).find(b => b.customer === entry.customer);
      return send(res, 200, { ok: true, entry, balance: bal ? bal.amount : 0,
        spoken: hi ? `${entry.customer} ने ${entry.amount} रुपये दिए। ${entry.customer} अब ${bal ? bal.amount : 0} रुपये देता है।`
          : `${entry.customer} paid ${entry.amount} rupees. ${entry.customer} now owes ${bal ? bal.amount : 0} rupees.` });
    }
    if (parsed.type === 'cancel') {
      const removed = db.entries.pop(); save(db);
      return send(res, 200, { ok: true, removed: removed || null, spoken: hi ? (removed ? 'आखिरी एंट्री रद्द कर दी।' : 'रद्द करने के लिए कुछ नहीं है।') : (removed ? 'Cancelled the last entry.' : 'Nothing to cancel.') });
    }
    if (parsed.type === 'correct') {
      const last = [...db.entries].reverse().find(e => e.kind === 'sale');
      if (!last) return send(res, 200, { ok: false, spoken: hi ? 'सही करने के लिए कोई एंट्री नहीं है।' : 'No entry to correct.' });
      last.amount = parsed.amount; save(db);
      return send(res, 200, { ok: true, entry: last, spoken: hi ? `सही कर दिया। ${last.customer}, ${last.item}, ${last.amount} रुपये।` : `Corrected. ${last.customer}, ${last.item}, ${last.amount} rupees.` });
    }
    if (parsed.type === 'balance') {
      const bal = balances(db).find(b => b.customer === parsed.customer);
      const amt = bal ? bal.amount : 0;
      return send(res, 200, { ok: true, balance: amt,
        spoken: hi ? (amt > 0 ? `${parsed.customer} ${amt} रुपये देता है।` : amt < 0 ? `${parsed.customer} ने ${-amt} रुपये ज़्यादा दिए हैं।` : `${parsed.customer} कुछ नहीं देता।`)
          : (amt > 0 ? `${parsed.customer} owes ${amt} rupees.` : amt < 0 ? `${parsed.customer} has paid ${-amt} rupees extra.` : `${parsed.customer} owes nothing.`) });
    }
    return send(res, 200, { ok: false, parsed, spoken: hi ? 'माफ़ कीजिए, समझ नहीं आया। कृपया फिर से बोलिए।' : 'Sorry, I did not understand that. Please say it again.' });
  }
  if (url.pathname === '/api/summary' && req.method === 'GET') {
    const db = load(); const bals = balances(db).filter(b => b.amount > 0);
    const total = bals.reduce((s, b) => s + b.amount, 0);
    const spoken = bals.length === 0 ? 'Nobody owes you anything today.'
      : `${bals.length} people owe you ${total} rupees today. ` + bals.map(b => `${b.customer}, ${b.amount} rupees`).join('. ');
    return send(res, 200, { balances: bals, total, spoken });
  }
  if (url.pathname === '/api/seed' && req.method === 'POST') {
    const db = load();
    if (db.entries.length === 0) {
      db.entries = [
        { id: 1, kind: 'sale', customer: 'Ramesh', item: 'atta', qty: 2, unit: 'kg', amount: 90, udhaar: true, at: '2026-11-29T08:00:00Z' },
        { id: 2, kind: 'sale', customer: 'Ramesh', item: 'sugar', qty: 1, unit: 'kg', amount: 45, udhaar: true, at: '2026-11-28T08:00:00Z' },
        { id: 3, kind: 'sale', customer: 'Sunita', item: 'rice', qty: 5, unit: 'kg', amount: 250, udhaar: true, at: '2026-11-27T08:00:00Z' },
        { id: 4, kind: 'payment', customer: 'Ramesh', amount: 100, at: '2026-11-28T18:00:00Z' },
      ]; db.nextId = 5; save(db);
    }
    return send(res, 200, { ok: true, entries: db.entries });
  }
  if (url.pathname === '/api/reset' && req.method === 'POST') { save({ entries: [], nextId: 1 }); return send(res, 200, { ok: true }); }
  // static files
  let p = url.pathname === '/' ? '/index.html' : url.pathname;
  const file = path.join(PUBLIC, p);
  if (!file.startsWith(PUBLIC) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) return send(res, 404, 'Not found', 'text/plain');
  return send(res, 200, fs.readFileSync(file), MIME[path.extname(file)] || 'text/plain');
});

if (require.main === module) server.listen(PORT, () => console.log(`Boli Khata running on http://localhost:${PORT} (Hindi parser v3 — Devanagari + Roman Hindi + number-words)`));
module.exports = { parseCommand, parseSale, balances };
