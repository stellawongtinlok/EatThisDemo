# Study version log

The app is frozen for the classmate study at the head of the branch `study-v1`, which is not changed once the study starts unless a fix is logged below.
Only blocking bugs may be fixed during the study. Each such change is recorded here with its date,
the reason, and the commit, so that results before and after can be told apart.

| Date | Tag or commit | Change | Reason |
|---|---|---|---|
| 29 Nov 2026 | branch `study-v1` | Frozen version. See `evaluation/2026-11-29-checks.md` for the checks run before the freeze. | Start of the study. |
| 30 Nov 2026 | see commit log | The model that reads requests changed from `gpt-oss-20b` to `gpt-oss-120b`. Nothing else changed. | Owner's decision before any classmate had used the app: the smaller model misread requests too often. The 29 Nov checks were run with the smaller model. |
| 30 Nov 2026 | see commit log | The one feedback question now reads "Would you pick one of these without searching again?" (was "Would you use this instead of searching Google Maps?"). An evaluation-only option was added to send Google either the person's own words or the model's rewrite; normal use is unchanged. | Wording asks about the result in front of the person. Changed before any classmate answered. The option is for the rewrite comparison. |
| 30 Nov 2026 | see commit log | Temporary comparison endpoint added and removed the same day. App behaviour unchanged. | To run the rewrite comparison (`evaluation/2026-11-30-rewrite-comparison.md`). |
| 30 Nov 2026 | see commit log | When the language model does not answer, the page now says a simpler search was used. Each search saves one technical row (model, whether it answered, error, timings; no request text, no browser code). A temporary load-test endpoint was added and removed the same day. Ranking and matching unchanged. | Reviewer's request after the model was found to fail silently under a burst of searches. See `evaluation/2026-11-30-reliability.md`. |
| 30 Nov 2026 | see commit log | Request reading returned to `gpt-oss-20b`; `gpt-oss-120b` still writes the reasons. Temporary check endpoints added and removed. Ranking and matching unchanged. | The larger model's free per-minute limit was being shared by both steps. A fifteen-request check found the smaller model reads requests about as well once the app's checks run. See `evaluation/2026-11-30-reliability.md`. |
| 30 Nov 2026 | see commit log | The app now also asks Google for eleven yes/no attributes per place (live music, good for watching sports, good for groups, good for children, outdoor seating, vegetarian food, brunch, wine, beer, cocktails, reservations) and uses them as evidence for or against a request. Same Google price band. | Owner's decision, before any classmate had used the app: the app's main weakness was thin facts. This changes results, so the 29 and 30 Nov checks describe the version before it. |
