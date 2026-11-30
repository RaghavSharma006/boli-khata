// Boli Khata client: mic (Web Speech API) -> /api/entries -> spoken confirmation.
const mic = document.getElementById('mic');
const heard = document.getElementById('heard');
const spokenEl = document.getElementById('spoken');
const card = document.getElementById('card');
const langSel = document.getElementById('lang');
const speakBack = document.getElementById('speakBack');

function pickVoice(lang) {
  // Best available voice for the language: Chrome's Google voice first
  // (Google हिन्दी is the natural one), then any exact-lang voice.
  const vs = speechSynthesis.getVoices();
  return vs.find(v => v.lang === lang && /google/i.test(v.name))
    || vs.find(v => v.lang === lang)
    || vs.find(v => v.lang && v.lang.startsWith(lang.slice(0, 2)))
    || null;
}

function say(text) {
  spokenEl.textContent = '🔊 ' + text;
  if (!speakBack.checked || !('speechSynthesis' in window)) return;
  const u = new SpeechSynthesisUtterance(text);
  u.lang = langSel.value;
  const v = pickVoice(langSel.value);
  if (v) u.voice = v;
  u.rate = 1; u.pitch = 1;
  speechSynthesis.cancel();
  speechSynthesis.speak(u);
}

async function refresh() {
  const r = await fetch('/api/entries');
  const d = await r.json();
  document.getElementById('dues').innerHTML = d.balances.length
    ? d.balances.map(b => `<li>${b.customer} owes <b>₹${b.amount}</b></li>`).join('')
    : '<li>Nobody owes anything. 🎉</li>';
  document.getElementById('entries').innerHTML = d.entries.length
    ? [...d.entries].reverse().slice(0, 10).map(e =>
        `<li>${e.kind === 'sale'
          ? `${e.customer} — ${e.qty} ${e.unit} ${e.item}, ₹${e.amount} ${e.udhaar ? '(udhaar)' : '(paid)'}`
          : `${e.customer} paid ₹${e.amount}`}</li>`).join('')
    : '<li>No entries yet.</li>';
}

async function submitText(text) {
  heard.textContent = '“' + text + '”';
  const r = await fetch('/api/entries', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text }) });
  const d = await r.json();
  say(d.spoken || 'Done.');
  if (d.entry) {
    card.classList.remove('hidden');
    card.textContent = d.entry.kind === 'sale'
      ? `${d.entry.customer} • ${d.entry.qty} ${d.entry.unit} ${d.entry.item} • ₹${d.entry.amount} • ${d.entry.udhaar ? 'udhaar' : 'paid'}`
      : `${d.entry.customer} paid ₹${d.entry.amount}`;
  }
  refresh();
}

mic.addEventListener('click', () => {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { heard.textContent = 'Speech recognition needs Chrome. Type it below instead.'; return; }
  const rec = new SR();
  rec.lang = langSel.value;
  rec.interimResults = false;
  mic.classList.add('listening');
  heard.textContent = 'Listening… speak now.';
  rec.onresult = (e) => submitText(e.results[0][0].transcript);
  rec.onerror = (e) => { heard.textContent = 'Could not hear that (' + e.error + '). Try again or type it.'; };
  rec.onend = () => mic.classList.remove('listening');
  rec.start();
});

document.getElementById('typeForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const v = document.getElementById('typed').value.trim();
  if (v) { submitText(v); document.getElementById('typed').value = ''; }
});
document.getElementById('summaryBtn').addEventListener('click', async () => {
  const d = await (await fetch('/api/summary')).json();
  say(d.spoken);
});
document.getElementById('seedBtn').addEventListener('click', async () => { await fetch('/api/seed', { method: 'POST' }); refresh(); });
document.getElementById('resetBtn').addEventListener('click', async () => {
  if (confirm('Clear all entries?')) { await fetch('/api/reset', { method: 'POST' }); card.classList.add('hidden'); refresh(); }
});
refresh();
