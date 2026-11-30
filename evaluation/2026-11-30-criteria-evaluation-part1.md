# Evaluation against written criteria, first half (30 November 2026)

Twenty fixed requests with a written answer key (`criteria-eval-endpoint.js`), each run two ways from the
same place and time: through the app, and as a plain Google search of the person's own words taking Google's
first three results with no checks.

**The run is incomplete.** Requests 1 to 10 ran normally. From request 11 onward Google returned
"too many requests" (the project's daily limit of 200 searches had been used up by the day's testing), so
those results are not valid and are not reported. The remaining ten are to be run after the limit resets.

## Requests 1 to 10 (run once each; evidence is judged by code from the listing text, not by visiting)

| Criterion | The app | Plain Google search |
|---|---|---|
| Understands: cuisine, budget and exclusions read as in the answer key | 9 of 10 (missed the cuisine in "Ethopian", a misspelling; the three places shown were still Ethiopian) | not applicable |
| Available: places shown that were closed, closing within 75 minutes, or out of reach | 0 of 24 by the app's own filter | 3 of 24 (all three results for the late-night dumplings request were closed at 11 pm) |
| Relevant: places shown whose listing has evidence of the cuisine or dish | 17 of 21 | 17 of 18 |
| Honest: says so when nothing matches | Uzbek: "no match" shown. Lebanese: three alternatives shown and labelled as not matches | Uzbek: nothing returned. Lebanese: nothing returned |
| Honest: warns about what it cannot check (budget, seating, step-free access) | 4 of 4 | never |
| Respectful: places shown that break an exclusion | 0 | 0 |
| Fast: time to results | 0.7 to 1.7 seconds | 0.2 to 0.6 seconds |

On these ten, a plain Google search was about as relevant as the app. What the app added was the opening-hours
check, the warnings, and an answer where Google's search of the full sentence returned nothing.
