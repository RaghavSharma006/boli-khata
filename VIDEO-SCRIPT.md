# Boli Khata — Walkthrough Video Script (~2½ min, public YouTube)

Record in Chrome on a laptop, mic on, screen shared. Speak in Hinglish — the way a
shopkeeper talks. Keep it one take if possible; no editing needed beyond trimming.

## 0:00–0:20 — The problem (show a paper khata / notebook on screen)
"Kirana shops run on udhaar — credit to regular customers. But it's written in a paper
notebook, or remembered. Sales get forgotten, amounts get misremembered, and money
quietly disappears. And every bookkeeping app wants you to type in English while
you're serving a customer. So — Boli Khata. You just speak."

## 0:20–1:10 — The demo (the app, http://localhost:3000)
1. Tap the mic, say: "Ramesh took 2 kg atta, 90 rupees, udhaar."
   → App speaks back: "Recorded. Ramesh, 2 kg atta, 90 rupees, udhaar. Ramesh now owes 90 rupees."
   Point at the big card and the dues list updating.
2. Say: "Ramesh paid 20 rupees." → Balance drops to 70.
3. Say: "How much does Ramesh owe?" → App answers 70 rupees.
4. Say: "No, 80 rupees" after a second sale — show the correction working.
5. Tap "Morning summary" — app speaks the dues list.

## 1:10–1:50 — How it works (show docker-compose.yml + server.js briefly)
"One command — docker compose up — and it's running. No accounts, no cloud: entries
live on the device, so a shop with bad internet still works. The prototype uses the
browser's speech recognition; the production version plugs into Wispr Flow for noisy
shops and mixed Hindi-Punjabi speech."

## 1:50–2:30 — Why it matters + close
"Nothing is saved without the spoken read-back — because if the app mishears an amount,
the shopkeeper goes back to paper. That's the whole bet: voice in, voice confirmed,
money recovered. Boli Khata — bolo, record ho gaya."

## Checklist before recording
- [ ] `docker compose up` verified on the recording machine (or `node server.js`)
- [ ] Reset data first (`Reset` button) so the demo starts clean
- [ ] Mic permission allowed in Chrome; language set to Hindi
- [ ] Video set to Public on YouTube; link pasted into the HackOS submission
