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
function wordsToNum(s) {
  const m = s.match(/(\d+(?:\.\d+)?)/);
  if (m) return parseFloat(m[1]);
  for (const [w, v] of Object.entries(NUM_WORDS)) if (s.includes(w)) return v;
  return null;
}
// Parse a spoken sale: "Ramesh took 2 kg atta, 90 rupees, udhaar"
// Returns {type:'sale', customer, item, qty, unit, amount, udhaar} or {type:'unknown'}
function parseSale(text) {
  const t = text.toLowerCase().replace(/[.,]/g, ' ').replace(/\s+/g, ' ').trim();
  // Amount = the number immediately before "rupees/rs" (NOT the first number — that's the qty).
  const amtMatch = t.match(/(\d+(?:\.\d+)?)\s*(?:rupees?|rs|rupay)\b/);
  const amount = amtMatch ? parseFloat(amtMatch[1]) : null;
  // customer = first word (names are spoken first: "Ramesh took ...")
  const nameMatch = t.match(/^([a-z]+)\b/);
  const customer = nameMatch ? nameMatch[1][0].toUpperCase() + nameMatch[1].slice(1) : null;
  const qtyMatch = t.match(/(\d+(?:\.\d+)?)\s*(kg|g|gram|grams|packet|packets|piece|pieces|litre|litres|l|dozen)\b/);
  const udhaar = /\budhaar\b|\bcredit\b|\budhar\b/.test(t);
  const paid = /\bpaid\b|\bcash\b|\bnakad\b/.test(t) && !udhaar;
  // item = words between qty/unit (or "took") and the amount
  let item = null;
  const took = t.match(/(?:took|bought|liya|le)\s+(.+?)\s*(?:\d+\s*(?:rupees?|rs)|$)/);
  if (took) item = took[1].replace(/^\d+\s*(kg|g|packet|piece|litre|l)\s*/i, '').trim();
  if (!customer || amount == null) return { type: 'unknown', raw: text };
  return { type: 'sale', customer, item: item || 'item', qty: qtyMatch ? parseFloat(qtyMatch[1]) : 1, unit: qtyMatch ? qtyMatch[2] : '', amount, udhaar: udhaar || !paid };
}
function parseCommand(text) {
  const t = text.toLowerCase().trim();
  if (/^(cancel|delete|undo)/.test(t)) return { type: 'cancel' };
  if (/paid/.test(t) && /^(.*?)\s+paid/.test(t)) {
    const m = t.match(/^([a-z]+)\s+paid\s+(\d+)/);
    if (m) return { type: 'payment', customer: m[1][0].toUpperCase() + m[1].slice(1), amount: parseFloat(m[2]) };
  }
  if (/how much does|kitna|owe/.test(t)) {
    const m = t.match(/(?:does\s+)?([a-z]+)\s+owe/);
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
    if (parsed.type === 'sale') {
      const entry = { id: db.nextId++, kind: 'sale', ...parsed, at: new Date().toISOString() };
      db.entries.push(entry); save(db);
      const bal = balances(db).find(b => b.customer === entry.customer);
      return send(res, 200, { ok: true, entry, balance: bal ? bal.amount : 0,
        spoken: `Recorded. ${entry.customer}, ${entry.qty} ${entry.unit} ${entry.item}, ${entry.amount} rupees, ${entry.udhaar ? 'udhaar' : 'paid'}. ${entry.customer} now owes ${bal ? bal.amount : 0} rupees.` });
    }
    if (parsed.type === 'payment') {
      const entry = { id: db.nextId++, kind: 'payment', ...parsed, at: new Date().toISOString() };
      db.entries.push(entry); save(db);
      const bal = balances(db).find(b => b.customer === entry.customer);
      return send(res, 200, { ok: true, entry, balance: bal ? bal.amount : 0,
        spoken: `${entry.customer} paid ${entry.amount} rupees. ${entry.customer} now owes ${bal ? bal.amount : 0} rupees.` });
    }
    if (parsed.type === 'cancel') {
      const removed = db.entries.pop(); save(db);
      return send(res, 200, { ok: true, removed: removed || null, spoken: removed ? 'Cancelled the last entry.' : 'Nothing to cancel.' });
    }
    if (parsed.type === 'correct') {
      const last = [...db.entries].reverse().find(e => e.kind === 'sale');
      if (!last) return send(res, 200, { ok: false, spoken: 'No entry to correct.' });
      last.amount = parsed.amount; save(db);
      return send(res, 200, { ok: true, entry: last, spoken: `Corrected. ${last.customer}, ${last.item}, ${last.amount} rupees.` });
    }
    if (parsed.type === 'balance') {
      const bal = balances(db).find(b => b.customer === parsed.customer);
      const amt = bal ? bal.amount : 0;
      return send(res, 200, { ok: true, balance: amt,
        spoken: amt > 0 ? `${parsed.customer} owes ${amt} rupees.` : amt < 0 ? `${parsed.customer} has paid ${-amt} rupees extra.` : `${parsed.customer} owes nothing.` });
    }
    return send(res, 200, { ok: false, parsed, spoken: 'Sorry, I did not understand that. Please say it again.' });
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

if (require.main === module) server.listen(PORT, () => console.log(`Boli Khata running on http://localhost:${PORT}`));
module.exports = { parseCommand, parseSale, balances };
