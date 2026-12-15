# Contributing to no-3am
Add both a vulnerable test case and a hardened safe counterpart in `benchmarks/run-bench.mjs` for every new rule. Keep zero runtime dependencies and verify `npm test` + `npm run bench` pass with 0% false positives.
