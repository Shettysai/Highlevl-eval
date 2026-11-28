# Known limits

| Area | Limit | What it means | Next step |
|---|---|---|---|
| **Sample size** | 8 test cases × 3 repeats = 24 pairs | Only large effects (roughly 30+ points) reach a verdict. Smaller ones show "can't tell yet" with an estimate of runs needed. | More test cases, not more repeats: repeats share a test case's quirks. |
| **Statistics** | t-interval on paired 0/1 differences | Approximate at small n and when almost every pair ties. Repeats of the same test case are treated as independent pairs, which overstates confidence slightly. | Bootstrap by task (cluster) or an exact McNemar test. |
| **One use case** | Single-turn lead qualification | Says nothing about multi-turn chat, long tool chains or open-ended test cases. | Add datasets; the platform is dataset-agnostic. |
| **Judge** | Claude Haiku, one rubric, no human calibration yet | Its score is a second opinion. In our runs it gave 5/5 to replies that broke the reply rules, and it scored skill + memory replies lower than baseline (3.19 → 2.76). | Hand-grade ~30 replies and publish agreement. |
| **Code checks** | Exact match on labels; regex for pricing | A correct reply that says "pricing" in another sense fails. Names with odd spellings need aliases in the test case. | Per-task overrides. |
| **Single machine** | In-memory queue, SQLite, concurrency 4 | A restart marks in-flight runs as errors. No multi-user access, no auth. | Persistent queue (BullMQ) and Postgres. |
| **Cost numbers** | Hermes' estimate from its pricing snapshot | Close to, not equal to, the provider bill. Cached tokens are priced by Hermes' rules. | Read usage from the provider. |
| **Hermes coupling** | Uses `AIAgent` from `run_agent.py` at a pinned commit | A Hermes upgrade can change the API or prompts. | Bump the pin deliberately and rerun the baseline. |
| **Isolation** | Separate folders, same OS user | Runs cannot see each other's files through the tools given, but it is not a sandbox. Terminal is off for this reason. | Containers per run if tools widen. |
| **Test cases are files** | New cases can be added in the UI; existing cases are edited in files. | Edit `datasets/` and reload. | Add an existing-case editor. |
| **Video** | Recorded by hand | Not reproducible from the repo. | — |
