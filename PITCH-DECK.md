# Boli Khata — Investment-Style Idea Deck (HackOS Round 2)

*Solo founder: Raghav Sharma. Built for the "India Runs on Voice" track.*

## 1. Problem
India's small kirana and neighbourhood shops run on udhaar — credit given to regulars,
tracked in paper notebooks, loose slips, or memory. Sales spoken while serving are
written down later, if at all. Amounts get misremembered, dues drift for weeks, and
money quietly disappears. Existing bookkeeping apps assume typing in English and
reading long screens — a skill many shopkeepers don't have and don't want while
serving a customer.

## 2. Solution — Boli Khata
One screen, one big mic button, zero typing. The shopkeeper speaks the sale;
the app speaks the confirmation back before saving, shows one big card, and keeps
the running total per customer. Morning spoken summary: *"Three people owe you
1,200 rupees today."* Corrections, payments and balance questions are all voice too.
Languages: Punjabi, Hindi, English — often mixed in one sentence, as people speak.

## 3. Market
Millions of kirana stores across India (the Round 1 impact case); the customer is
every shop that still keeps a paper khata. Beachhead: Punjabi/Hindi-speaking
neighbourhood shops in Punjab, where the founder lives and can test in real shops.
Expansion: other regional languages, then small wholesalers. *(Precise store counts
and TAM to be sourced from IBEF / industry reports before the finale — not invented here.)*

## 4. Product — what the prototype proves
Live now: voice sale capture, spoken read-back, udhaar balances, payments,
corrections, morning summary, typed fallback, local-first storage. One command
(`docker compose up`) starts it. Demoed end-to-end 29 Nov 2026.

## 5. Voice / model / API dependencies
- **Prototype:** browser Web Speech API (speech-to-text + text-to-speech), zero cost,
  Hindi/Punjabi/English. Works, but needs the browser's recogniser connection and
  struggles in noisy shops.
- **Production target: Wispr Flow** — the hackathon partner — for robust mixed-language,
  noisy-environment recognition and a proper voice pipeline. Integration needs a
  Wispr Flow API key (not yet on file).
- **Parsing:** rule-based extraction today (customer/item/qty/amount/udhaar);
  a small on-device intent model is the next step so amounts are never guessed —
  the app always reads back and confirms before saving.
- **Stack:** Node.js, zero-dependency server, JSON store; Android wrapper next
  (on-device recognition where possible for low-connectivity shops).

## 6. Business model
Freemium: free for one shop (up to 50 customers — the prototype scope); paid tier
for multi-shop / wholesaler features (reminders over WhatsApp/SMS, end-of-day tally,
backup). No hardware, no upfront cost to the shopkeeper. Distribution is the moat:
shopkeepers recommend tools to each other.

## 7. Go-to-market
1. Test in 5 real shops in Jalandhar for 2 weeks; measure recorded sales/day,
   recovered dues, and daily retention.
2. Fix the top voice errors found in noisy shops; add the language that shopkeepers
   actually ask for next.
3. Word-of-mouth + local shopkeeper WhatsApp groups; demo video in Punjabi/Hindi.

## 8. Competition
Paper khata (free, trusted, loses data), Khatabook/OkCredit (typing-first, English-first
screens), generic voice assistants (not built for udhaar, no read-back discipline).
Boli Khata's edge: voice-first by design, spoken confirmation before every save,
and built for mixed-language speech.

## 9. Main risk — and the mitigation
Trust. Udhaar is sensitive: one misheard amount and the shopkeeper goes back to
paper. Mitigation is the product's core rule — never guess an amount or a name;
always read back and confirm. Noisy-shop accuracy is the biggest open technical risk,
which is why Wispr Flow integration is the first post-Round-2 milestone.

## 10. Ask / milestones
- Round 2: working prototype + walkthrough + this deck (done, 29–30 Nov 2026).
- Finale (13 Dec): Wispr Flow integration + 5-shop pilot results.
- Then: paid pilot with 20 shops; decide the paid tier from what they actually use.
