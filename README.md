# Eat This

Type what you feel like eating and get up to three restaurants in Boston or Cambridge that are listed as open at the time you chose and within reach, each with a one-line reason. Built by Stella Wong and Nick Whalen for MIT Sloan 15.071 "The AI Edge", Project 2.

Live app: https://eatthisdemo.vercel.app

## How it works

Eat This uses a fixed, tool-using workflow. The LLM interprets requests and explains the shortlist. Code decides when to search again, applies filters and ranks candidates.

| Step | Who | What happens |
|---|---|---|
| 1 Read | LLM `gpt-oss-20b` (Groq, temperature 0, JSON schema) | Turns the request into cuisine, budget, exclusions and a search phrase. Code checks the output against the person's own words. |
| 2 Retrieve | Code, Google Places API (New) Text Search | Google Places returns up to 20 listings per search. The app can search again with the diner's wording when the first search returns too few results or no eligible match for a named cuisine. |
| 3 Filter and rank | Code | Drops places listed as closed at the requested time, closing within 75 minutes, or out of reach. Scores the rest with hand-set weights and keeps three. |
| 4 Explain | LLM `gpt-oss-120b` | Writes one line per place from the listing facts of the three already chosen. |

Hours, distance and exclusions are rules because they must behave the same way every time. The smaller model reads requests because it matched the larger one on fifteen requests and was about twice as fast. The explanation model is prompted to use supplied listing facts. Code rejects some unsupported forms of wording. The evaluation did not verify every generated claim.

If the LLM does not answer, the app falls back to keyword matching and says so. If the Places API does not answer, it falls back to a 35-restaurant sample and says so.

Code: [`api/recommend.js`](api/recommend.js), [`lib/llm.js`](lib/llm.js), [`lib/sources/google.js`](lib/sources/google.js), [`lib/rank.js`](lib/rank.js).

## Evaluation

In one run of 20 developer-written requests, 16 were included in a follow-up shortlist measure. All three results met our listing-based criteria in 13 of 16 Eat This requests versus 8 of 16 using the first three results from the same Google Places adapter, before Eat This's hours, distance and ranking rules. The scoring used different listing fields for the two paths. This test did not measure whether diners would choose a restaurant.

Method, the per-request table and every other check: [`evaluation/2026-11-30-criteria-evaluation.md`](evaluation/2026-11-30-criteria-evaluation.md).

## Main failure mode

Specific dishes. The Places API returns no menus, so a dish matches only if a listing happens to mention it. For "Fried chicken sandwich for a quick solo lunch", none of the three places shown had evidence of the dish, in the app or in the baseline. Other limits (things the app cannot verify, rate limits, the untested effect of shared picks, and an open question on Google's terms) are in [`docs/DETAILS.md`](docs/DETAILS.md).

## Run it

Node 20 or later, nothing to install.

```
npm test                   # automated checks
node test/dev-server.js    # then open http://localhost:3000
```

`npm test` checks the code locally with mocked services. The dated documents in [`evaluation/`](evaluation/) record separate runs against the live app. Settings: `GROQ_API_KEY`, `GOOGLE_MAPS_API_KEY`, `SUPABASE_URL`, `SUPABASE_SECRET_KEY`; without them the app runs on keyword matching and the sample. Change log: [`CHANGES.md`](CHANGES.md).
