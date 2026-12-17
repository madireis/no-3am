<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/logo-dark.svg" />
  <img src="assets/logo-light.svg" alt="no-3am" width="320" />
</picture>

<h3>Makes your AI agent code like the engineer holding the 3 AM pager.</h3>

<p>
  <em>Because your agent sleeps through the outage. You don't.</em><br />
  Deterministic pre-merge guardrail hooks, anti-slopsquatting checks &amp; MCP server for 12+ coding agents.<br />
  <strong>0 runtime dependencies · 100% local · Zero telemetry · No cloud · No API keys</strong>
</p>

<p>
  <strong>English</strong> ·
  <a href="docs/readme/README.zh-CN.md">简体中文</a> ·
  <a href="docs/readme/README.ja.md">日本語</a>
</p>

<p>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-f43f5e?style=flat-square" alt="License: MIT" /></a>
  <img src="https://img.shields.io/badge/rules-12%20outage%20traps-f43f5e?style=flat-square" alt="12 outage rules" />
  <img src="https://img.shields.io/badge/runtime%20deps-0-10b981?style=flat-square" alt="Zero deps" />
  <img src="https://img.shields.io/badge/works%20with-12%2B%20agents-111827?style=flat-square" alt="Works with 12+ agents" />
  <img src="https://img.shields.io/badge/MCP-stdio%20server-38bdf8?style=flat-square" alt="MCP server" />
</p>

<p>
  <a href="#quick-start"><strong>Quick Start</strong></a> ·
  <a href="#the-12-outage-rules"><strong>12 Rules</strong></a> ·
  <a href="#before--after"><strong>Before / After</strong></a> ·
  <a href="#benchmarks"><strong>Benchmarks</strong></a> ·
  <a href="#multi-agent-hooks--mcp"><strong>Hooks &amp; MCP</strong></a> ·
  <a href="https://madireis.github.io/no-3am/"><strong>Website</strong></a>
</p>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/hero-dark.png" />
  <img src="assets/hero-light.png" alt="no-3am — 100% recall, 0% false positives across 24-case production hazard benchmark" width="920" />
</picture>

</div>
[![Indexed on TensorBlock MCP Index](https://mcp-index.tensorblock.co/v1/servers/github-madireis-no-3am-1f826401/badge.svg)](https://www.tensorblock.co/mcp/servers/github-madireis-no-3am-1f826401)


---

## Why `no-3am` Exists

AI coding agents optimize for making tests pass *right now*, not for surviving traffic spikes at 3 AM. They routinely slip silent `catch (e) {}` blocks, timeout-less `fetch()` calls, unbounded `SELECT` queries, table-locking migrations, hardcoded `JWT_SECRET || "dev"` fallbacks, unverified webhooks, and hallucinated slopsquatted npm packages straight into your PR.

Prompts alone aren't enough—models forget rules halfway through a long session. **`no-3am` pairs opinionated SRE rules with a zero-dependency deterministic hook scanner** that physically blocks edits containing critical outage traps before the agent can say *"Done!"*

---

## Quick Start

### Scan any repository right now

```bash
# Scan current repository (exits non-zero on critical/high hazards)
npx github:madireis/no-3am scan .

# Machine-readable JSON output for coding agents & CI
npx github:madireis/no-3am scan . --json

# Live anti-slopsquatting check against the npm registry
npx github:madireis/no-3am verify-packages .
```

### Install hooks & skills across 12+ coding agents

```bash
# Universal Agent Skills (Claude Code, Codex, Cursor, Gemini CLI, OpenCode, Antigravity)
npx skills add madireis/no-3am

# Claude Code plugin (wires PostToolUse Edit/Write guard hook automatically!)
/plugin marketplace add madireis/no-3am
/plugin install no-3am@no-3am

# OpenAI Codex plugin marketplace
codex plugin marketplace add madireis/no-3am
codex plugin add no-3am@no-3am

# Register MCP server
claude mcp add no-3am -- npx -y github:madireis/no-3am mcp
```

Native rule files are also bundled directly in the repo root for **Cursor** (`.cursor/rules/`), **Windsurf** (`.windsurf/rules/`), **Cline/Roo** (`.clinerules/`), **Kiro** (`.kiro/steering/`), and **OpenCode** (`.opencode/`).

<p align="center">
  <img src="assets/terminal-demo.svg" alt="no-3am terminal demo blocking 4 outage hazards" width="860" />
</p>

---

## Before / After

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/before-after-dark.png" />
    <img src="assets/before-after-light.png" alt="Vanilla agent vs no-3am deterministic hooks" width="880" />
  </picture>
</p>

---

## The 12 Outage Rules

| Rule ID | Severity | Hazard Blocked | Deterministic Fix Required |
| :--- | :---: | :--- | :--- |
| `NO3AM-001` | Critical | Silent error swallowing (`catch {}`, `except: pass`, `.catch(() => {})`) | Structured error log + rethrow or typed error return |
| `NO3AM-002` | High | `fetch()` / `axios` / `requests` without timeout | `AbortSignal.timeout(ms)` or explicit `timeout=` |
| `NO3AM-003` | High | Unbounded SQL `SELECT` without `LIMIT` | Keyset pagination or explicit `LIMIT` |
| `NO3AM-004` | Critical | Table-locking `ADD COLUMN NOT NULL` / non-`CONCURRENTLY` index | Expand-then-contract + `CREATE INDEX CONCURRENTLY` |
| `NO3AM-005` | High | Infinite `while (true)` retry loop without max cap | Bounded `maxAttempts` + exponential backoff & jitter |
| `NO3AM-006` | Critical | Hardcoded fallback secret (`JWT_SECRET \|\| "dev"`) | Fail fast on startup when secret env var is unset |
| `NO3AM-007` | Critical | SQL template / f-string interpolation | Parameterized placeholders (`$1`, `?`) |
| `NO3AM-008` | Critical | `eval()`, `new Function()`, `subprocess(..., shell=True)` | Explicit argument arrays (`shell=False`) |
| `NO3AM-009` | Medium | Unguarded `JSON.parse(req.body)` | Wrap in `try/catch` returning HTTP 400 |
| `NO3AM-010` | High | Webhook route missing cryptographic signature verification | Verify `stripe-signature` / HMAC with `timingSafeEqual` |
| `NO3AM-011` | Medium | Unbounded module-level `new Map()` cache | Add max-size eviction / LRU cap |
| `NO3AM-012` | Critical | Slopsquatted / LLM-hallucinated dependency name | Offline heuristics + live `verify-packages` registry check |

> Suppress intentional exceptions explicitly with `// no-3am-ignore` or `# no-3am-ignore`.

---

## Multi-Agent Hooks & MCP

* **Claude Code `PostToolUse` Hook** ([`hooks/claude-hooks.json`](hooks/claude-hooks.json)): automatically runs `npx -y github:madireis/no-3am hook` after every `Edit`, `Write`, or `MultiEdit`, reading the edited file path from hook stdin JSON and blocking critical/high hazards before the next turn.
* **MCP Server (`no-3am mcp`)**: exposes `no3am_scan`, `no3am_check_snippet`, `no3am_rules`, and `no3am_verify_packages` over zero-dependency stdio JSON-RPC 2.0.

---

## Benchmarks

Reproduce locally with `npm run bench` ([`benchmarks/results.json`](benchmarks/results.json)):

| Metric | Measured Result |
| :--- | ---: |
| **Runtime npm dependencies** | **0** |
| **Benchmark corpus** | **24 files (12 vulnerable + 12 hardened counterparts)** |
| **Hazard recall** | **100.0% (12 / 12)** |
| **False positive rate** | **0.0% (0 / 12)** |
| **Full 24-case scan time** | **< 5 ms** |

## Try on Glama

You can inspect [no-3am on Glama](https://glama.ai/mcp/servers/@madireis/no-3am) before installing locally to:

- browse the server's tools and check its quality score
- test the server online using [MCP Inspector](https://glama.ai/mcp/inspector)

<a href="https://glama.ai/mcp/servers/@madireis/no-3am">
  <img width="380" height="200" src="https://glama.ai/mcp/servers/@madireis/no-3am/badge" alt="no-3am MCP server" />
</a>

## License

[MIT](LICENSE)
