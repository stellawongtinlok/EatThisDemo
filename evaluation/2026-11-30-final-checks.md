# Final checks before the classmate study (30 November 2026)

**Change checked:** when a cuisine was asked for and none of the open, in-range places from the first
search has evidence of it, the app searches once more with the person's own words and ranks both lists
together. Version also includes the smaller model reading requests and Google's yes/no place attributes.

**Mock test of the exact failure** (`test/google.js`): six places found, none of the cuisine. The second
search runs with the request as typed and the matching place is shown. If neither search finds the cuisine,
alternatives are shown and labelled. With a match in the first search, or no cuisine asked for, only one
search is made. All pass.

**Six live checks, one run each:**

| # | Request | Second search | Cards ready | Result |
|---|---|---|---|---|
| 1 | Quiet Turkish first date, up to $40, no sports bar | Ran | 1.9 s | Three Turkish places, each with a price range inside the budget. Budget and noise notes shown. |
| 2 | Same request, same settings | Ran | 1.7 s | The same three Turkish places |
| 3 | Lebanese dinner to share, under $30, before drinks | Ran | 1.4 s | Read as Lebanese, not as a bar request. Neither search found a Lebanese place, so three alternatives are shown with "nearest alternatives, not matches". |
| 4 | chinese food | Did not run | 0.7 s | One search. Two Chinese places and one Taiwanese; only the two are marked "Chinese, as asked". |
| 5 | I want ramen | Did not run | 1.0 s | Dish kept. Two places whose listing mentions ramen and one general Japanese place, which is marked "Japanese, as asked" and not as a ramen match. |
| 6 | dinner somewhere with outdoor seating | Did not run | 0.9 s | One search. All three marked "Google says it has outdoor seating". |

All six behave as intended. The second search adds roughly half a second to one second, only in the cases
where it runs. Live Google results vary from run to run, so these describe this run.

The version is frozen from here for the study. Any later change is logged in `CHANGES.md`.
