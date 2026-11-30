# Boli Khata — HackOS × Wispr Flow Round 2

Voice-first bookkeeping for India's small shopkeepers. The shopkeeper speaks a sale
while serving — *"Ramesh took 2 kg atta, 90 rupees, udhaar"* — and the app records it,
speaks the confirmation back, and tracks who owes what.

## Run it (the Round 2 requirement)

```bash
docker compose up
# open http://localhost:3000
```

No extra steps: one command starts the app. Or without Docker: `node server.js`
(Node 20+, zero dependencies — no `npm install` needed).

No API keys or environment variables are needed — PORT is optional and defaults to 3000.

## What works in this prototype (verified 29 Nov 2026)

- One big mic button, Hindi / Punjabi / English (browser Web Speech API).
- Spoken sale → parsed (customer, item, qty, amount, udhaar/paid) → spoken confirmation
  with the running balance: *"Recorded. Ramesh, 2 kg atta, 90 rupees, udhaar.
  Ramesh now owes 90 rupees."*
- Voice commands: *"Ramesh paid 20 rupees"*, *"How much does Ramesh owe?"*,
  *"No, 80 rupees"* (corrects the last entry), *"Cancel that"*.
- Morning dues summary, spoken: *"2 people owe you 320 rupees today…"*
- Typed fallback for when the mic can't be used; entries + balances persist in
  `data/khata.json` (local-first, works offline on the device).
- Verified end-to-end with curl: sale ₹90 parsed correctly, payment, summary ₹320,
  correction, unknown-input handling. (One bug found and fixed in testing: the amount
  was first read as the quantity — now it is the number before "rupees".)

## Honest limits

- Voice recognition in this prototype is the browser's built-in Web Speech API, not
  Wispr Flow itself — Wispr Flow is the named production voice dependency (see deck);
  integrating its API needs a Wispr Flow key, which is not on file.
- Speech recognition in Chrome needs a network connection for the recogniser; the
  bookkeeping itself is fully local. True on-device recognition is a post-hackathon step.
- `docker compose up` was **not** verified on this machine (no Docker binary here);
  the app itself was verified running under `node server.js`, and the Dockerfile is
  a plain `node:20-alpine` image running the same command. Verify compose on a
  Docker machine before submitting.
- Single shop, up to ~50 customers — the Round 1 scope. No accounts, no cloud sync yet.

## Files

- `server.js` — zero-dependency API + static server (parsing lives here and is unit-testable)
- `public/` — single-screen app (mic, big card, dues list)
- `docker-compose.yml`, `Dockerfile`
- `PITCH-DECK.md` — investment-style deck content
- `VIDEO-SCRIPT.md` — 2½-minute walkthrough script
