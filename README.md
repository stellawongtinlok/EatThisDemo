# Eat This

Say what you are in the mood for and get three places to eat that are open and close by. Built for MIT Sloan 15.071 "The AI Edge", Project 2.

**Status (28 Nov 2026):** first working version. It runs on a sample of 35 Boston-area restaurants. The language model, live restaurant data and the shared choice memory are not connected yet; the places where they plug in are marked below.

## How it works

1. **Ask.** The user types a request and sets when, where and how many people.
2. **Read the request** (`lib/interpret.js`). The request becomes a few tags: cuisines, occasion, budget. Today this is keyword matching. A hosted open-weight language model will replace it and return the same shape.
3. **Get candidates** (`lib/sources/`). Today: `sample.js`, a fixed file. Planned: a live source that returns the same shape.
4. **Filter and rank in code** (`lib/rank.js`). Places that are closed at the requested time, about to close, or more than about 2 miles away are removed. The rest are scored on fit and distance, plus a small capped boost for restaurants that earlier users picked for similar requests (`lib/memory.js`, not yet connected to storage).
5. **Show three, in shuffled order**, with "None of these" as an option. Shuffling stops position on screen from biasing which one gets picked.
6. **Record the pick** (`api/choose.js`): the request text, its tags, the three restaurants shown and their order, and the choice. No name and no precise location.

The language model reads requests and, later, writes the one-line reasons. It does not decide which restaurants are shown and it is not the source of any fact on a card.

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

On Vercel, import the repository with the "Other" preset and no build command. Vercel serves `public/` and turns each file in `api/` into an endpoint.

## Sample data

`data/restaurants.json` holds 35 restaurants. Locations come from the Overture Maps places catalogue. Descriptions, hours and prices were read from each restaurant's own website on 28 November 2026 by AI assistants and have not been confirmed by a person, so the app tells users to confirm hours before going. Photos are each site's own preview image, loaded from that site and linked back to it.

## Limits

- Suggestions cover only the 35 sample restaurants.
- Hours are a snapshot, not live.
- Walking time is estimated from straight-line distance.
- Nothing is saved yet, so the app does not yet learn from picks.
- No allergy or dietary safety information is given, and none should be inferred.
