# Study version log

The app is frozen for the classmate study at the head of the branch `study-v1`, which is not changed once the study starts unless a fix is logged below.
Only blocking bugs may be fixed during the study. Each such change is recorded here with its date,
the reason, and the commit, so that results before and after can be told apart.

| Date | Tag or commit | Change | Reason |
|---|---|---|---|
| 29 Nov 2026 | branch `study-v1` | Frozen version. See `evaluation/2026-11-29-checks.md` for the checks run before the freeze. | Start of the study. |
| 30 Nov 2026 | see commit log | The model that reads requests changed from `gpt-oss-20b` to `gpt-oss-120b`. Nothing else changed. | Owner's decision before any classmate had used the app: the smaller model misread requests too often. The 29 Nov checks were run with the smaller model. |
