# 20-topic test, 17 December 2026

Harness frozen at commit 922972b. Writer: Claude Opus 5.5 through the Claude API. Twenty topics written
by an agent that did not build the harness, unseen until the run. Judged by four agents that did not
build it either, against `worlds-test-rules.md`, which was written before the topics were opened.

**Result: 9 of 20 pass. The bar was 16. The test failed.**

| | Count |
| --- | --- |
| Made without error | 20 of 20 |
| Correct | 17 of 20 |
| Worth looking at | 10 of 20 |
| Both (pass) | 9 of 20 |
| Cost | $5.66 in all, $0.17 to $0.72 each |
| Time | 40 to 257 seconds each |

The facts held up. The pictures did not. The fails, by kind:

- Facts (3): digestion leaves out the pancreas; the web-page trip has the router hand the browser its
  encryption keys; inflation says banks lend on central-bank money, which the Bank of England calls a
  misconception (a borderline call).
- Inside views showing the wrong place (5): DNA in the endoplasmic reticulum, Greek columns in a mouth,
  a desert railway for a container port, bookcases in a kiln, a tunnel for a royal treasury.
- Trips that cannot be followed (5): tangled or same-coloured pipes (immune system, DNS, sourdough),
  a pipe hidden in a floor (music), links that cannot be traced (digestion).
- Overlapping names (1): rocket.

Per-topic verdicts with sources were kept outside the repository, in `harness/out/bench/` on the machine that ran the test. The code is in git history up to commit ddc10f9.
