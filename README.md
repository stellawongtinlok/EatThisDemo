# Eat This

Say what you are in the mood for and get three places to eat that are open and close by. Built for MIT Sloan 15.071 "The AI Edge", Project 2.

**Status (29 Nov 2026):** live. A hosted open-weight language model reads requests and writes reasons, Google Places supplies live restaurant data, and a shared memory boosts what earlier users picked for similar requests. A sample of 35 restaurants is kept as a fallback.

## How it works

1. **Ask.** The user types a request and sets when, where and how many people.
2. **Read the request** (`lib/llm.js`, with `lib/interpret.js` as the fallback). A hosted open-weight model (`openai/gpt-oss-20b` on Groq by default) turns the request into tags: cuisines, occasion, budget, named dishes. Its output is constrained to a fixed schema. If the model is slow or unavailable, keyword matching does the same job.
3. **Get candidates** (`lib/sources/`). `google.js` asks Google Places API (New) for up to 20 restaurants near the chosen location, with opening hours, price range and one photo each. `sample.js` returns a fixed file in the same shape and is used when Google is unavailable, over its daily quota, or returns nothing.
4. **Filter and rank in code** (`lib/rank.js`). Places that are closed at the requested time, about to close, or more than about 1.25 miles away (roughly a 30 minute walk) are removed. The rest are scored on fit and distance, plus a small capped boost for restaurants that earlier users picked for similar requests (`lib/memory.js`). Two requests count as similar when they share at least two of their cuisines and tags. Picks are counted per person, a person's own earlier picks are ignored, and the boost stops growing after three people. No model is trained: this is retrieval over stored choices.
5. **Write the reasons** (`api/reasons.js`, `lib/llm.js`). This runs as a second request after the cards are on screen, so the slowest step does not delay the results; the facts it uses are signed by the server so they cannot be altered on the way. The model gets only the facts of the three restaurants already chosen and writes one line each. A reason is discarded if it contains any digit (prices, times and distances are put on the card by code, never by the model), and the card then shows the plain description instead.
6. **Show three, in shuffled order**, with "None of these" as an option. Shuffling stops position on screen from biasing which one gets picked.
7. **Record the pick** (`api/choose.js`): the request text, its tags, the general area, the three restaurants shown and their order, and the choice, in one database table. Each browser carries a random code so that picks can be counted per person. No name, email or precise location is stored.

The language model reads requests and writes the one-line reasons. It does not decide which restaurants are shown and it is not the source of any fact on a card.

## Layout

```
public/        the three screens (plain HTML, CSS and JavaScript)
api/           endpoints: recommend, reasons, choose, photo
lib/           hours, distance, request reading, ranking, memory, data sources
data/          the sample restaurants
test/          checks (npm test) and a local preview server
```

## Run it

Needs Node 20 or later. There is nothing to install.

```
npm test                   # checks for hours, ranking and the endpoints
node test/dev-server.js    # then open http://localhost:3000
```

On Vercel, import the repository with the "Other" preset and no build command. Vercel serves `public/` and turns each file in `api/` into an endpoint. Set `GROQ_API_KEY` as an environment variable to switch the language model on; `GROQ_MODEL` optionally picks a different model. Set `GOOGLE_MAPS_API_KEY` (restricted to Places API (New)) switches live data on. `SUPABASE_URL` and `SUPABASE_SECRET_KEY` switch the choice memory on; the table definition is in `data/picks.sql`. Without these settings the app still runs: on keyword matching, the sample restaurants and no memory.

## Sample data

`data/restaurants.json` holds 35 restaurants. Locations come from the Overture Maps places catalogue. Descriptions, hours and prices were read from each restaurant's own website on 28 November 2026 by AI assistants and have not been confirmed by a person, so the app tells users to confirm hours before going. Photos are each site's own preview image, loaded from that site and linked back to it.

## Google data

Google facts are used to answer the current search and are not stored. The only thing kept from Google is the place ID of a restaurant someone picked, alongside that person's own request text. No model is trained or fine-tuned on any of it. We read Google's terms as allowing this use but have not confirmed it with Google; a commercial version would need that confirmation or a licensed data source. Photos are served through `api/photo.js` so the key never reaches the browser, and photographer credits are shown under the results. Daily quotas on the key (200 searches, 600 photos) cap usage.

## Limits

- Opening hours and prices are whatever Google holds, which can be out of date, so the app tells users to check before going.
- Places with no opening hours on Google are left out, since the app cannot confirm they are open.
- Walking time is an estimate from straight-line distance, not a walking route.
- The rule that a place must stay open 75 minutes past the chosen time suits a sit-down dinner and is too strict for coffee or takeaway. Together with dropping places that list no hours, it will sometimes remove a suitable restaurant.
- Prices from Google are a per-person range. Only a range that tops out at $20 or less counts as cheap; missing prices count as unknown, neither cheap nor expensive.
- "Picked by N people" counts distinct browsers, which is close to but not the same as distinct people.
- The ranking weights were set by hand and are frozen for the evaluation.
- The memory adapts suggestions to what earlier users chose. Whether that improves them has not been shown yet.
- No allergy or dietary safety information is given, and none should be inferred.
