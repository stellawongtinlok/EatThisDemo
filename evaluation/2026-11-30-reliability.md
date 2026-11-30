# Reliability: when the language model does not answer (30 November 2026)

## What was seen first

The first attempt at the rewrite comparison sent two searches at the same moment for each of ten
requests, in two quick batches. Several results looked wrong: the "rewrite" sent to Google was a generic
phrase such as "restaurant", "Japanese restaurant", "Italian restaurant" or "cheap eats".

That attempt did not record whether the model had answered, so the count is an inference from the output,
not a logged figure: **at least 5 of the 20 calls** show the signs of the keyword fallback (four rewrite
arms with a generic phrase, and one own-words arm that lost its cuisine and its notes). The developer's
first description of this as "about half" was a rough impression and should not be quoted. The attempt
was excluded from the rewrite comparison because the intended model did not run, and is kept here.

## What was then measured

The app was changed to record, for every search, whether the model answered, the provider's own error
text if not, and the time taken. A temporary endpoint then started K complete searches at the same moment
(reading the request, searching Google, then writing reasons), one batch after another within about a minute.

| Batch | Searches started together | Request read by the model | Fell back to keywords | Reasons written |
|---|---|---|---|---|
| 1 | 1 | 1 | 0 | 1 |
| 2 | 3 | 3 | 0 | 3 |
| 3 | 6 | 1 | 5 | 0 |

Every failure carried the same message from the provider (organisation id removed):

> Rate limit reached for model `openai/gpt-oss-120b` ... service tier `on_demand` on tokens per minute
> (TPM): Limit 8000, Used 7968, Requested 998. Please try again in 7.2s.

## Cause

The account is on the provider's free ("on demand") tier, which allows 8,000 tokens per minute for this
model. Reading one request asks for about 1,000 tokens, and writing the reasons uses the same model and
the same allowance. In this test the first four complete searches in the minute succeeded and the next
six mostly did not. So the app can serve roughly four searches a minute before the model stops answering,
after which it recovers within seconds.

Until 30 November the request was read by a smaller model (`gpt-oss-20b`) with its own separate allowance,
so reading and writing did not compete. Moving the reading to the larger model made this limit easier to hit.

## What the person sees

- Cards still appear, quickly (0.4 to 0.6 seconds in the failed calls), using the keyword reading.
- The page now says: "We used a simpler search this time, so some preferences may be missed."
- When the reasons cannot be written, each card shows Google's own description instead.

## What is recorded from now on

One row per search in the `search_log` table: the model, whether it read the request, the error text,
the time spent, the data source, how many places were shown, and whether the reasons were written.
It holds no request text and no browser code. Rows from the developer's own tests are labelled `test`.

## Not changed

No ranking or matching rule was changed in response. Whether to raise the limit (a paid tier), return the
reading to the smaller model, or accept the limit and avoid everyone testing in the same minute is an
open decision for the project owner.

## Decision and re-test (later on 30 November)

**Side-by-side check of the two models.** Fifteen requests were each read by the smaller model
(`gpt-oss-20b`) and the larger (`gpt-oss-120b`), with the app's own checks applied afterwards, one run
each. Judged on whether a cuisine was lost, a budget invented or an exclusion reversed:

| | Smaller model | Larger model |
|---|---|---|
| Cuisine lost | 0 of 15 | 0 of 15 |
| Exclusion reversed | 0 of 15 | 0 of 15 |
| Stated dollar amount read | all 4 | all 4 |
| Lesser slips | Tagged "up to $40 each" as a high budget; dropped the word "cheap" from one search; added "american" to the bagel search; missed "no all-you-can-eat" | Added "cafe" to the bagel search; left "up to 40 each" in one search; dropped "sushi" as a named dish; missed "no all-you-can-eat" |
| Time to read a request | 0.24 to 0.59 s | 0.50 to 1.14 s |

Neither model made a failure of the three serious kinds. Each made a few lesser slips, of similar weight.
Request reading was returned to the smaller model; the larger one still writes the reasons.

**Burst test repeated with the split** (one search, three together, six straight after):

| Batch | Started together | Request read by the model | Fell back to keywords | Reasons written |
|---|---|---|---|---|
| 1 | 1 | 1 | 0 | 1 |
| 2 | 3 | 3 | 0 | 3 |
| 3 | 6 | 6 | 0 | 2 |

All ten requests were read by the model, so no search fell back and the "simpler search" message did not
appear. Cards were ready in 0.6 to 1.0 seconds. The reasons step still reached the larger model's limit:
four of the last six searches got no written reasons and showed Google's description instead. So the
split fixed the part that changes which restaurants are shown, and not the part that writes the one-line
reason. About six searches a minute now get written reasons; beyond that the cards are complete but plainer.
