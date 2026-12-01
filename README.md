# Eat This

Type what you feel like eating and get up to three restaurants in Boston or Cambridge that are listed as open at the time you chose and within reach, each with a one-line reason. Built by Stella Wong and Nick Whalen for MIT Sloan 15.071 "The AI Edge", Project 2.

Live: https://eatthisdemo.vercel.app

## What it is, and what it is not

A fixed pipeline with an LLM at each end and rule-based code in between. It is not an autonomous agent: the steps always run in the same order and the LLM never chooses a tool or the next step.

| Step | Who | What happens | Code |
|---|---|---|---|
| 1 Read | LLM `gpt-oss-20b` (Groq, temperature 0, JSON schema) | Turns the request into cuisine, budget, exclusions and a short search phrase. Code then checks the output against the person's own words. | `lib/llm.js`, `api/recommend.js` |
| 2 Retrieve | Code, Google Places API (New) Text Search | Sends the phrase and the search area. Gets up to 20 places with location, hours, price range, rating, description and eleven yes/no attributes. Searches once more with the person's own words if a named cuisine has no match. | `lib/sources/google.js` |
| 3 Filter and rank | Code | Drops places closed at the requested time, closing within 75 minutes, or out of reach. Scores the rest with hand-set weights. Keeps three. | `lib/rank.js` |
| 4 Explain | LLM `gpt-oss-120b` | Writes one line per place from the facts of the three already chosen. A line containing any digit is discarded. | `api/reasons.js` |

Picks are saved with an anonymous browser code and give a small ranking lift to places other people chose for similar requests (`lib/memory.js`).

**Why these choices.** Hours, distance and exclusions must be right every time, so they are rules. Free text is what an LLM is good at, so it reads and writes. The smaller model reads requests because it matched the larger one on fifteen requests and was about twice as fast. The LLM is never the source of a fact on a card.

## Evaluation

Twenty fixed requests with a written answer key, each run once through the app and once by sending the same words to the Places API and taking its first three results unchecked. Scoring is by code from each place's listing.

| Criterion | The app | Places API alone |
|---|---|---|
| All three results fit, open and in reach (16 requests) | 13 of 16 | 8 of 16 |
| Places shown that were open and in reach | 54 of 54 | 42 of 49 |
| Places shown with evidence of the cuisine or dish | 41 of 48 | 35 of 43 |
| Requests warned about what cannot be checked | 7 of 7 | never |
| Requests read correctly | 19 of 20 | not applicable |
| Time to three results, middle value | 1.1 s | 0.5 s |

Limits of the test: one run per request; the developer wrote the requests, the answer key and the scoring; "evidence" is a word in a listing, not a menu; the baseline is the raw data feed, not the Google Maps app. No group of real users has tried the app. Method, per-request results and earlier judged reviews are in `evaluation/`.

## Known failure modes

- **Specific dishes.** The Places API returns no menus, so a dish matches only if a listing happens to mention it. "Fried chicken sandwich" scored 0 of 3.
- **Unverifiable wishes.** Noise, a table for six and an exact bill cannot be checked. The page says so.
- **Rate limits.** On Groq's free tier, reasons are written for about six searches a minute; beyond that cards show Google's description. If the Places API quota runs out, the app falls back to a 35-restaurant sample and says so.
- **Shared picks.** The mechanism is tested; its effect on real choices is not measured.
- **Terms.** Whether LLM-written reasons based on Places data fit Google's terms is unresolved. Only place IDs are stored and no Google content trains a model.

## Run it

Node 20 or later, nothing to install.

```
npm test                   # automated checks
node test/dev-server.js    # then open http://localhost:3000
```

Environment variables: `GROQ_API_KEY`, `GOOGLE_MAPS_API_KEY`, `SUPABASE_URL`, `SUPABASE_SECRET_KEY`. Without them the app runs on keyword matching, the sample restaurants and no memory.

More detail on each step, data sources, privacy and limits: `docs/DETAILS.md`. Every change and its reason: `CHANGES.md`.
