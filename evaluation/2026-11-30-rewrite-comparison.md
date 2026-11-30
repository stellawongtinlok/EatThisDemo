# Does the model's rewrite help? (30 November 2026)

Ten requests were each searched two ways on the live site, one after the other:

- **A, own words:** the person's request is sent to Google as typed.
- **B, rewrite:** the language model's rewritten search is sent to Google (what the app normally does).

Everything else was identical: same model reading the request (`gpt-oss-120b`), same place, day, time and
travel mode, same filtering and ranking. No backup search was used in either arm. Verdicts are the
developer's reading of the three places shown, not visits or user ratings.

| # | Request | A: own words, shown | B: rewrite sent to Google | B: shown | Verdict |
|---|---|---|---|---|---|
| 1 | Lebanese dinner to share, under $30 each, before drinks, no takeaway counter (long) | Nothing. Google found no places for the full sentence. | "lebanese dinner share three people restaurant" | Three Middle Eastern or Mediterranean places, labelled as alternatives, not matches | Partial help: it gave the person something to choose from, but none of the three met the Lebanese requirement |
| 2 | chinese food | Dumpling Xuan, Five Spices House, Wu Li Xiang | "chinese food" | Same three | No difference |
| 3 | a quiet place for Thai food | 9Zaab, Nud Pob, Pepper Sky's | "quiet thai restaurant" | 9Zaab, Nine Tastes, Pepper Sky's | No meaningful difference |
| 4 | Good cocktail bar. not tacky. classy. | Alibi, OFFSUIT, The Fed | "classy cocktail bar" | 89 Charles, Extra Dirty Cocktail Club, The Wig Shop | No meaningful difference (all bars; "classy" cannot be judged from the listings) |
| 5 | dinner with two classmates, something to share, not too pricey | CAVA, Little Donkey, Oak Bistro | "dinner share moderate price restaurant" | CAVA, Desfina, Little Donkey | No meaningful difference |
| 6 | Portuguese fish, step-free entry, parking, no wait (long) | Baleia, Casa Portugal, J J Restaurant | "portuguese fish restaurant" | Baleia, J J Restaurant, Nos Casa Cafe | No meaningful difference |
| 7 | I want ramen | Three ramen places | "ramen restaurant" | Two ramen places and one general Japanese place | Rewrite slightly worse |
| 8 | Pizza for six people, no chains and no burgers | Three pizza places | "independent italian pizza restaurant" | Two pizza places and one Italian restaurant | Rewrite slightly worse |
| 9 | Meeting two old friends, cosy, talk for hours, share plates, some wine, nothing fancy or loud (long) | Two bars and a pub | "cosy quiet restaurant share plates wine" | Field & Vine, Little Donkey, Oleana (restaurants known for shared plates) | Rewrite helped |
| 10 | brunch with bottomless mimosas | Cafe Bonjour, First Watch, The Friendly Toast | "brunch bottomless mimosas" | Beehive, Buttermilk & Bourbon, The Friendly Toast | No meaningful difference |

**Count:** rewrite helped 2 (one of them only partially), slightly worse 2, no meaningful difference 6.

**How to state it:** in ten requests tested once each, our reviewer judged that rewriting helped two,
slightly hurt two, and made no meaningful difference in six. It sometimes helped conversational requests,
but could lose specific food preferences. A different list of restaurants does not by itself show a better
or worse recommendation.

**Pattern:** the rewrite helped on long, conversational requests, where the full sentence either found
nothing or pulled in the wrong kind of place. It was slightly worse on short requests that name a dish,
where it broadened "ramen" or "pizza" towards the cuisine. On plain requests it changed little.

**Limits:** ten requests, one run each, judged by the developer. Google's own results vary a little from
run to run: request 7 was run again and both arms then showed the same three ramen places.

## The discarded first attempt

A first attempt at this comparison was discarded because the language model did not answer some of its
calls. It is recorded in `evaluation/2026-11-30-reliability.md`.
