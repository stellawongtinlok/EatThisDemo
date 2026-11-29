# Eat This

Say what you are in the mood for and get three places to eat that are open and close by. Built for MIT Sloan 15.071 "The AI Edge", Project 2.

**Status (28 Nov 2026):** working on a sample of 35 Boston-area restaurants, with a hosted open-weight language model reading requests and writing reasons, and a shared memory of what earlier users picked. Live restaurant data is not connected yet; the place where it plugs in is marked below.

## How it works

1. **Ask.** The user types a request and sets when, where and how many people.
2. **Read the request** (`lib/llm.js`, with `lib/interpret.js` as the fallback). A hosted open-weight model (`openai/gpt-oss-20b` on Groq by default) turns the request into tags: cuisines, occasion, budget, named dishes. Its output is constrained to a fixed schema. If the model is slow or unavailable, keyword matching does the same job.
3. **Get candidates** (`lib/sources/`). Today: `sample.js`, a fixed file. Planned: a live source that returns the same shape.
4. **Filter and rank in code** (`lib/rank.js`). Places that are closed at the requested time, about to close, or more than about 1.25 miles away (roughly a 30 minute walk) are removed. The rest are scored on fit and distance, plus a small capped boost for restaurants that earlier users picked for similar requests (`lib/memory.js`). Two requests count as similar when they share at least two of their cuisines and tags. Picks are counted per person, a person's own earlier picks are ignored, and the boost stops growing after three people. No model is trained: this is retrieval over stored choices.
5. **Write the reasons** (`lib/llm.js`). The model gets only the facts of the three restaurants already chosen and writes one line each. A reason is discarded if it contains any digit (prices, times and distances are put on the card by code, never by the model), and the card then shows the plain description instead.
6. **Show three, in shuffled order**, with "None of these" as an option. Shuffling stops position on screen from biasing which one gets picked.
7. **Record the pick** (`api/choose.js`): the request text, its tags, the general area, the three restaurants shown and their order, and the choice, in one database table. Each browser carries a random code so that picks can be counted per person. No name, email or precise location is stored.

The language model reads requests and writes the one-line reasons. It does not decide which restaurants are shown and it is not the source of any fact on a card.

## Layout

```
public/        the three screens (plain HTML, CSS and JavaScript)
api/           two endpoints: recommend and choose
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

On Vercel, import the repository with the "Other" preset and no build command. Vercel serves `public/` and turns each file in `api/` into an endpoint. Set `GROQ_API_KEY` as an environment variable to switch the language model on; `GROQ_MODEL` optionally picks a different model. Set `SUPABASE_URL` and `SUPABASE_SECRET_KEY` to switch the choice memory on; the table definition is in `data/picks.sql`. Without these settings the app still runs, on keyword matching and with no memory.

## Sample data

`data/restaurants.json` holds 35 restaurants. Locations come from the Overture Maps places catalogue. Descriptions, hours and prices were read from each restaurant's own website on 28 November 2026 by AI assistants and have not been confirmed by a person, so the app tells users to confirm hours before going. Photos are each site's own preview image, loaded from that site and linked back to it.

## Limits

- Suggestions cover only the 35 sample restaurants.
- Hours are a snapshot, not live.
- Walking time is estimated from straight-line distance.
- The memory adapts suggestions to what earlier users chose. Whether that improves them has not been shown yet.
- No allergy or dietary safety information is given, and none should be inferred.
