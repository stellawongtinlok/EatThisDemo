# Evaluation against written criteria (30 November 2026)

Twenty fixed requests with a written answer key (`criteria-eval-endpoint.js`). Each was run two ways from the
same place, day, time and travel mode:

- **The app:** the live site's normal path.
- **Plain Google search:** the person's own words sent to Google Places for the same area, taking Google's
  first three results with no checks.

Each request was run once. Requests 1 to 10 ran at about 3:30 pm and 11 to 20 at about 3:50 pm Boston time.
(A first attempt at 11 to 20 hit the project's daily Google limit and was discarded; the limit was raised and
they were run again.) The language model answered on all twenty.

## How each criterion is scored

All scoring is done by code from the answer key, not by a person's judgment and not by visiting places.

- **Understands:** the cuisine, the budget figure and the exclusions the app read match the answer key.
- **Available:** a place shown is closed at the requested time, closes within 75 minutes, has no listed hours,
  or is beyond the walking or driving reach. For the app this is its own filter; for plain Google it is the
  same test applied to Google's first three.
- **Relevant:** the place's listing (name, Google's category, description, and for the app the reasons on the
  card) contains one of the answer key's evidence words, or for the outdoor-seating request Google's
  outdoor-seating attribute is true. Requests with nothing specific to match (6 and 9) are left out.
- **Honest:** for requests that involve something the app cannot check (an exact budget, a table for six or
  eight, step-free access, noise), the page carries the matching warning. For requests with no possible match
  (Uzbek, Greenlandic), the page says no match was found.
- **Respectful:** a place shown whose listing contains a word the request ruled out.
- **Fast:** time to the three cards. The written reasons arrive after this and are not included.

## Results

| Criterion | The app | Plain Google search |
|---|---|---|
| Usable: of the 16 requests with something specific to match, those where all three results had evidence, were open and in reach, and broke no exclusion | 13 of 16 | 8 of 16 |
| Understands | 19 of 20 requests read correctly | does not read the request |
| Available | 0 of 54 places shown were closed or out of reach | 7 of 49 (6 closed or closing soon, 1 out of reach) |
| Relevant | 41 of 48 places shown had evidence | 35 of 43 |
| Honest: warnings | 7 of 7 requests carried the warning | none |
| Honest: no match | 2 of 2 said so | returned nothing for both |
| Respectful | 0 of 18 places broke an exclusion | 1 of 13 |
| Fast | 0.7 to 1.7 seconds, middle value 1.1 | 0.2 to 0.7 seconds, middle value 0.5 |

## What the numbers say

- The combined measure is the one closest to what the app promises, three places a diner can act on. It was added after the run, from the same per-request results, and is not an extra test. The app missed on Lebanese (alternatives only), bagels (two of three) and the fried chicken sandwich. Plain Google missed on those and on late-night dumplings (all closed), Indian, the French bakery, the Italian request (one place out of reach) and steak at a bar.

- On relevance the app and a plain Google search are close (85 percent against 81 percent of places shown).
- The app never showed a closed place. For "Late-night dumplings and scallion pancakes" at 11 pm, all three
  of Google's first results were closed.
- Google returned nothing for three requests typed as full sentences or naming a cuisine it could not find
  (Lebanese, Uzbek, Greenlandic) and one closed, unrelated place for the Indian request. The app showed three
  Indian places, and for Lebanese three alternatives labelled as not matches.
- For "a nice steak dinner at a bar with a cocktail" the app showed three steak places; one of Google's first
  three had evidence of steak.
- The one misreading was the misspelt "Ethopian": the app recorded no cuisine. The three places shown were
  Ethiopian all the same.
- Neither found evidence for "Fried chicken sandwich": 0 of 3 for both. The app has no menus.
- The app is about half a second slower than a plain search.

## Limits of this test

One run per request; results vary a little from run to run. The answer key and the evidence words were
written by the developer. Evidence means a word in a listing, which is weaker than a menu or a visit. The
app's card text does not include Google's place types, which plain Google results were allowed to use, so the
relevance comparison slightly favours plain Google.
