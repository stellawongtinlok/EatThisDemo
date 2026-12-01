# Evaluation against written criteria (30 November 2026)

One run of twenty developer-written requests with a written answer key (`criteria-eval-endpoint.js`). Each
request was run two ways from the same place, day, time and travel mode:

- **The app:** the live site's normal path (`api/recommend`), up to the three cards. The second request that
  writes the LLM reasons was not called, so no LLM-written reason was scored.
- **Baseline:** the person's own words sent through the same Google Places adapter (`lib/sources/google.js`)
  for the same area, taking the first three results before the app's hours, distance, cuisine and ranking
  rules. The adapter itself already drops listings Google marks as not operational and listings without
  coordinates, so "unfiltered" means "before the app's rules", not raw.

Requests 1 to 10 ran at about 3:30 pm and 11 to 20 at about 3:50 pm Boston time. A first attempt at 11 to 20
hit the project's daily Google limit and was discarded; the limit was raised and they were run again. The
language model answered on all twenty.

## How each check is scored

All scoring is by code from the answer key. Nobody judged results by eye and no restaurant was visited.

- **Understands:** the cuisine, the budget figure and the exclusions the app read match the answer key.
- **Available:** a place shown is closed at the requested time, closes within 75 minutes, has no listed hours,
  or is beyond reach. For the baseline this test is applied to Google's first three. For the app it is not an
  independent check: the app's own filter applies the same rule to the same Google hours, so its score here
  shows the filter ran, not that the restaurants were open.
- **Relevant:** the listing text contains one of the answer key's evidence words. The two paths are scored
  from different fields. For the app: name, Google's category, Google's description and the app's own
  rule-generated notes on the card (for example "Listing mentions dumplings"). For the baseline: name,
  category, description and Google's place types. For the outdoor-seating request the app is scored on its
  card note and the baseline on Google's outdoor-seating attribute. These differences can cut either way.
- **Honest:** for requests involving something the app cannot check (an exact budget, a table for six or
  eight, step-free access, noise), the page carries the matching warning. For requests with no possible match
  (Uzbek, Greenlandic), the page says no match was found.
- **Respectful:** a place shown whose listing contains a word the request ruled out.
- **Fast:** time to the three cards, excluding the LLM-written reasons, which arrive afterwards.

What "evidence" does not establish. The evidence words are loose: a listing that says "Spanish" passes the
paella request without mentioning paella, and "vegetarian" passes the vegan request. A stated budget is checked
when the request is read, but no check confirms that a meal at a place shown fits it. Evidence is a word in a
listing, not a menu.

## Results

| Check | The app | Baseline |
|---|---|---|
| Understands | 19 of 20 requests | not applicable |
| Available | 54 of 54 places shown passed (its own filter) | 42 of 49 passed (6 closed or closing soon, 1 out of reach) |
| Relevant | 41 of 48 places shown had evidence | 35 of 43 |
| Honest: warnings | 7 of 7 requests | none shown |
| Honest: no match | 2 of 2 said so | returned nothing for both |
| Respectful | 18 of 18 places kept to the exclusion | 12 of 13 |
| Fast (median time to cards, excluding generated reasons) | 1.1 s (0.7 to 1.7) | 0.5 s (0.2 to 0.7) |

## The shortlist measure, and how it was counted

This measure was put together after the run, from the per-request results above. The committed endpoint
returns the individual checks; it does not compute this figure. A request counts as passed when three places
were shown, all three had evidence, all three passed the hours and distance test, and none broke an
exclusion. Fewer than three results counts as not passed.

Four of the twenty requests are left out: two that name nothing specific to match (6 "Something nice",
9 "Dinner for under $15 per person") and two with no possible match (10 Uzbek, 19 Greenlandic).

| # | Request (short) | The app | Baseline |
|---|---|---|---|
| 1 | Lebanese dinner to share | no: 3 alternatives, none with evidence, labelled as not matches | no: nothing returned |
| 2 | Bagels and eggs | no: 2 of 3 with evidence | no: 2 of 3 with evidence |
| 3 | Dessert place, not ice cream | yes | yes |
| 4 | Late-night dumplings | yes | no: all 3 closed at 11 pm |
| 5 | Ethiopian (misspelt) | yes | yes |
| 7 | Portuguese fish dishes | yes | yes |
| 8 | Pizza for six, no chains or burgers | yes | yes |
| 11 | Indian curry, group of eight | yes | no: 1 result, closed, no evidence |
| 12 | French bakery | yes | no: 2 of 3 with evidence, 1 closed |
| 13 | Spanish paella | yes | yes |
| 14 | Fried chicken sandwich | no: 0 of 3 with evidence | no: 0 of 3 with evidence, 1 closed |
| 15 | Quiet Turkish date, $40, no sports bar | yes | yes |
| 16 | Dinner for six, outdoor seating | yes | yes |
| 17 | Vegan dinner | yes | yes |
| 18 | Sit-down Italian, not a pizza place | yes | no: 1 out of reach, 1 broke the exclusion |
| 20 | Steak dinner at a bar | yes | no: 1 of 3 with evidence |
| | **Passed** | **13 of 16** | **8 of 16** |

The per-request outputs were read from the endpoint's responses during the run and are summarised here. The
full paired outputs were not saved to the repository, and restaurant listings are not reproduced.

A failed baseline call would show as an empty result, and the script does not tell the two apart. The three
empty baseline results (1, 10, 19) each took 0.2 to 0.3 seconds, in line with a real answer; calls that failed
on the quota earlier in the day returned in about 0.015 seconds. That suggests they were real empty answers,
but it is not proof.

## What this test supports, and what it does not

- In this run the app's rules removed closed and out-of-reach places that the baseline showed, and the app
  returned an answer for conversational requests where the baseline returned nothing or little.
- Place by place, relevance was close (41 of 48 against 35 of 43), and the two were scored from different
  fields.
- Neither path found evidence for a specific dish (fried chicken sandwich). The app has no menus.
- One run per request; results vary a little between runs. The developer wrote the requests, the answer key
  and the scoring. The baseline is the Places API through the app's adapter, not the Google Maps app.
- This test did not measure whether diners would choose a restaurant.
