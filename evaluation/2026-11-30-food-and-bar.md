# A food named together with a bar (30 November 2026)

## What failed

An early user typed "i want a nice steak dinner at a bar with a cocktail" and said none of the three
places served steak (see `2026-11-30-early-user-example.md`). The app treated "bar" as the kind of place
wanted, and a place Google files as a bar satisfied the request on its own. The steak played no part in
which places qualified.

## What changed

When a request names a food and a bar or cafe together, the food is now the requirement and the kind of
place is a preference: a place must show evidence of the food (Google's label, or its name or description),
and a place that is also a bar or cafe ranks higher. If the language model does not name the food, the app
reads it from the person's own words. A request for a bar with no food named is still a bar request.

This does not check a menu. "Steak" is matched against Google's label for the place ("Steak house") or a
mention in its listing. Confirming a dish still needs menu data, which the app does not have.

## Checks on the live site after the change

| Request | Where | Read as | Shown |
|---|---|---|---|
| i want a nice steak dinner at a bar with a cocktail | MIT Sloan, walking | Steakhouse | The Banks Seafood and Steak, STK Steakhouse, Grill 23 & Bar. All three marked by Google as serving cocktails. |
| Same words | Back Bay, walking | Steakhouse | STK Steakhouse, Grill 23 & Bar, Vermilion. All steak houses serving cocktails. |
| Good cocktail bar. not tacky. classy. | Back Bay, driving | Bar or pub | The Wig Shop, 89 Charles, D16. Still a bar search. |
| burgers and a beer at a pub | Central Square, walking | Burgers | Flat Top Johnny's (pool hall with burgers), Tasty Burger, Satellite (a bar serving burgers). All marked as serving beer. |
| a sports bar to watch the game | Back Bay, walking | Bar or pub | Game On!, A.T. O'Keeffe's, SideBar. Still a bar search. |
| Dinner for six with outdoor seating | Kendall Square, walking | no cuisine | Oleana, The Lexington, Glass House. Unchanged in kind. |

The fifteen requests from the independent test of 29 November were run again. None of them names a food
together with a bar, and all fifteen behaved as they did in the checks of 30 November: Uzbek still gives an
honest no-match, the Turkish date still shows three Turkish places with the budget and noise notes, the
Portuguese request still shows three Portuguese places with its call-ahead note, and the fried chicken
sandwich request is still weak (two burger places and a general restaurant).

One mistake in the run is recorded here: the first pass started several batches at once, the language
model's free per-minute limit was hit, and eight requests fell back to the simpler reading, with the notice
shown. Those eight were run again a minute later, one batch at a time, and are the results described above.

The independent reviewer's scores (29 and 30 November) describe the version before this change.

## Later the same day

The preference became a rule of order: places that have the food and are a bar (or cafe) are shown before any place that only has the food, and food-only places fill the list only when fewer than three are both. The live check is recorded below.

| Request | Where | Shown | Why each was shown |
|---|---|---|---|
| i want a nice steak dinner at a bar with a cocktail | MIT Sloan, Friday 7 pm, walking | Grill 23 & Bar, The Capital Grille, The Banks Seafood and Steak | All three: Google lists it as a bar, the listing mentions steak, and Google says it serves cocktails. Seven places had evidence of steak; these three are also bars. |
