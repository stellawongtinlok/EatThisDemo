# Does the model's rewrite help? (30 November 2026)

Ten requests were each searched two ways on the live site, one after the other:

- **A, own words:** the person's request is sent to Google as typed.
- **B, rewrite:** the language model's rewritten search is sent to Google (what the app normally does).

Everything else was identical: same model reading the request (`gpt-oss-120b`), same place, day, time and
travel mode, same filtering and ranking. No backup search was used in either arm. Verdicts are the
developer's reading of the three places shown, not visits or user ratings.

| # | Request | A: own words, shown | B: rewrite sent to Google | B: shown | Verdict |
|---|---|---|---|---|---|
| 1 | Lebanese dinner to share, under $30 each, before drinks, no takeaway counter (long) | Nothing. Google found no places for the full sentence. | "lebanese dinner share three people restaurant" | Three Middle Eastern or Mediterranean places, labelled as alternatives, not matches | Rewrite helped |
| 2 | chinese food | Dumpling Xuan, Five Spices House, Wu Li Xiang | "chinese food" | Same three | No difference |
| 3 | a quiet place for Thai food | 9Zaab, Nud Pob, Pepper Sky's | "quiet thai restaurant" | 9Zaab, Nine Tastes, Pepper Sky's | No meaningful difference |
| 4 | Good cocktail bar. not tacky. classy. | Alibi, OFFSUIT, The Fed | "classy cocktail bar" | 89 Charles, Extra Dirty Cocktail Club, The Wig Shop | No meaningful difference (all bars; "classy" cannot be judged from the listings) |
| 5 | dinner with two classmates, something to share, not too pricey | CAVA, Little Donkey, Oak Bistro | "dinner share moderate price restaurant" | CAVA, Desfina, Little Donkey | No meaningful difference |
| 6 | Portuguese fish, step-free entry, parking, no wait (long) | Baleia, Casa Portugal, J J Restaurant | "portuguese fish restaurant" | Baleia, J J Restaurant, Nos Casa Cafe | No meaningful difference |
| 7 | I want ramen | Three ramen places | "ramen restaurant" | Two ramen places and one general Japanese place | Rewrite slightly worse |
| 8 | Pizza for six people, no chains and no burgers | Three pizza places | "independent italian pizza restaurant" | Two pizza places and one Italian restaurant | Rewrite slightly worse |
| 9 | Meeting two old friends, cosy, talk for hours, share plates, some wine, nothing fancy or loud (long) | Two bars and a pub | "cosy quiet restaurant share plates wine" | Field & Vine, Little Donkey, Oleana (restaurants known for shared plates) | Rewrite helped |
| 10 | brunch with bottomless mimosas | Cafe Bonjour, First Watch, The Friendly Toast | "brunch bottomless mimosas" | Beehive, Buttermilk & Bourbon, The Friendly Toast | No meaningful difference |

**Count:** rewrite helped 2, slightly worse 2, no meaningful difference 6.

**Pattern:** the rewrite helped on long, conversational requests, where the full sentence either found
nothing or pulled in the wrong kind of place. It was slightly worse on short requests that name a dish,
where it broadened "ramen" or "pizza" towards the cuisine. On plain requests it changed little.

**Limits:** ten requests, one run each, judged by the developer. Google's own results vary a little from
run to run: request 7 was run again and both arms then showed the same three ramen places.

## A second finding: the model sometimes fails under a burst of searches

A first attempt at this comparison sent both arms at the same moment and ran five requests in quick
succession (about ten model calls in a few seconds). In roughly half of those calls the language model
did not answer, and the app fell back to its keyword reading, which produced generic searches such as
"restaurant" or "Japanese restaurant". That attempt was discarded. Run one after the other, every call
was read by the model. Two later calls sent at the same moment also both succeeded, so the cause is
probably the provider's per-minute limit, but the failure reason was not captured and this is not
confirmed. The page gives no sign when this happens.
