import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  generateKpiHero,
  generateBeforeAfter,
  generateLogoLockup,
  generateTermDemo,
  generateSocialCard,
} from "../../launchcraft/src/index.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outDir = path.join(root, "assets");
const bench = JSON.parse(fs.readFileSync(path.join(root, "benchmarks/results.json"), "utf8"));

generateLogoLockup(
  { name: "no-3am", badge: "PAGER GUARD", accent: "#f43f5e", accentSecondary: "#fb923c" },
  { outDir, prefix: "logo" }
);

generateKpiHero(
  {
    name: "no-3am",
    repo: "madireis/no-3am",
    headlinePrimary: "Your agent sleeps through the outage.",
    headlineSecondary: "You carry the 3 AM pager.",
    subtitle: "Deterministic pre-merge guardrail hooks & anti-slopsquatting scanner. 0 runtime deps. Zero telemetry.",
    compatibility: "Native rules & hooks for Claude Code, Codex, Cursor, Windsurf, Cline, Kiro, OpenCode, Gemini CLI & MCP",
    accent: "#f43f5e",
    metrics: [
      { label: "Hazard recall", value: `${bench.recallPct}%`, note: `${bench.truePositives}/${bench.totalVulnerableCases} AI outage traps blocked across 24-case corpus.` },
      { label: "False positives", value: `${bench.falsePositiveRatePct}%`, note: `0 false alarms on hardened production counterparts.` },
      { label: "Corpus scan", value: `${bench.corpusScanMs} ms`, note: "0 runtime npm deps. Runs inside PostToolUse hooks." },
    ],
  },
  { outDir, prefix: "hero", scale: 2 }
);

generateBeforeAfter(
  {
    title: "Shipping AI-Written Code: Vanilla Agent vs. no-3am",
    subtitle: "Same coding agent. Same prompt. Zero 3 AM production wake-up calls.",
    before: {
      badge: "VANILLA AGENT",
      headline: "Passes local tests, breaks at 3 AM",
      metric: "12 silent traps",
      points: [
        "Empty catch (e) {} blocks silently drop failed payment jobs",
        "fetch(url) without timeout hangs every worker thread during upstream blips",
        "ALTER TABLE ADD COLUMN NOT NULL locks live tables during deployment",
        "process.env.JWT_SECRET || 'dev' silently boots prod with a hardcoded key",
      ],
    },
    after: {
      badge: "WITH no-3am HOOKS",
      headline: "Blocked before the PR opens",
      metric: `${bench.recallPct}% caught`,
      points: [
        "PostToolUse hook blocks empty catch / bare except: pass instantaneously",
        "Enforces AbortSignal.timeout(), bounded SQL LIMIT, and capped retry backoff",
        "Catches non-CONCURRENTLY migrations, SQL interpolation & unverified webhooks",
        "Flags slopsquatted packages offline + live npm registry verification",
      ],
    },
  },
  { outDir, prefix: "before-after", scale: 2 }
);

generateTermDemo(
  {
    title: "no-3am — preventive 3 AM pager guardrails for coding agents",
    width: 860,
    lines: [
      { type: "cmd", text: "npx no-3am scan ./api", delay: 0.2 },
      { type: "err", text: "[CRITICAL] NO3AM-001 api/orders.js:14 — Silent error swallowing (catch (e) {})", delay: 0.9 },
      { type: "warn", text: "[HIGH    ] NO3AM-002 api/billing.js:8 — fetch() missing AbortSignal.timeout()", delay: 1.5 },
      { type: "err", text: "[CRITICAL] NO3AM-006 auth/jwt.js:3   — Hardcoded JWT_SECRET env fallback", delay: 2.1 },
      { type: "err", text: "[CRITICAL] NO3AM-012 package.json:9  — Slopsquatted package: stripe-webhook-verify", delay: 2.7 },
      { type: "muted", text: "  -> Agent auto-fixes all 4 findings via no-3am MCP...", delay: 3.7 },
      { type: "cmd", text: "npx no-3am scan ./api", delay: 4.7 },
      { type: "ok", text: `✓ Sleep tight. Zero 3 AM production hazards detected (${bench.corpusScanMs}ms).`, delay: 5.4 },
    ],
  },
  { outPath: path.join(outDir, "terminal-demo.svg") }
);

generateSocialCard(
  {
    name: "no-3am",
    repo: "madireis/no-3am",
    tagline: "Makes your AI agent code like the engineer holding the 3 AM pager.",
    install: "npx no-3am scan .",
    accent: "#f43f5e",
    stats: ["12 Outage Rules", `${bench.recallPct}% Recall`, `${bench.falsePositiveRatePct}% False Positives`, "12+ Agents"],
  },
  { outPath: path.join(outDir, "social-preview.png"), scale: 1 }
);

console.log("Rendered all LaunchCraft visuals for no-3am.");
