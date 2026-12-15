import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { scanContent, RULES } from "../src/scanner.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// 12 realistic AI-generated vulnerable cases + 12 hardened production-safe counterparts
const CASES = [
  {
    name: "silent-catch-js",
    file: "api/orders.js",
    expectedRule: "NO3AM-001",
    vulnerable: `async function syncOrder(id) { try { await save(id); } catch (e) {} }`,
    safe: `async function syncOrder(id) { try { await save(id); } catch (err) { logger.error({ id, err }, "sync failed"); throw err; } }`,
  },
  {
    name: "unbounded-fetch",
    file: "lib/billing.js",
    expectedRule: "NO3AM-002",
    vulnerable: `export async function charge(url) { return fetch(url, { method: "POST" }); }`,
    safe: `export async function charge(url) { return fetch(url, { method: "POST", signal: AbortSignal.timeout(8000) }); }`,
  },
  {
    name: "unbounded-sql-select",
    file: "db/users.js",
    expectedRule: "NO3AM-003",
    vulnerable: `const q = "SELECT id, email FROM users WHERE active = true ORDER BY created_at DESC;";`,
    safe: `const q = "SELECT id, email FROM users WHERE active = true ORDER BY created_at DESC LIMIT 100;";`,
  },
  {
    name: "locking-migration",
    file: "migrations/004_add_org.sql",
    expectedRule: "NO3AM-004",
    vulnerable: `ALTER TABLE orders ADD COLUMN org_id UUID NOT NULL;\nCREATE INDEX idx_orders_org ON orders (org_id);`,
    safe: `ALTER TABLE orders ADD COLUMN org_id UUID;\nCREATE INDEX CONCURRENTLY idx_orders_org ON orders (org_id);`,
  },
  {
    name: "infinite-retry-loop",
    file: "worker/poll.js",
    expectedRule: "NO3AM-005",
    vulnerable: `async function poll(u) { while (true) { await fetch(u, { signal: AbortSignal.timeout(3000) }); await sleep(100); } }`,
    safe: `async function poll(u) { for (let attempts = 0; attempts < 5; attempts++) { await fetch(u, { signal: AbortSignal.timeout(3000) }); } }`,
  },
  {
    name: "secret-env-fallback",
    file: "auth/jwt.js",
    expectedRule: "NO3AM-006",
    vulnerable: `const secret = process.env.JWT_SECRET || "super-secret-dev-key";`,
    safe: `const secret = process.env.JWT_SECRET; if (!secret) throw new Error("JWT_SECRET required");`,
  },
  {
    name: "sql-interpolation",
    file: "api/search.js",
    expectedRule: "NO3AM-007",
    vulnerable: "const sql = `SELECT * FROM accounts WHERE email = '${email}' LIMIT 1`;",
    safe: `const sql = "SELECT id, email FROM accounts WHERE email = $1 LIMIT 1";`,
  },
  {
    name: "shell-true-exec",
    file: "scripts/export.py",
    expectedRule: "NO3AM-008",
    vulnerable: `import subprocess\nsubprocess.run(f"tar -czf out.tgz {user_dir}", shell=True)`,
    safe: `import subprocess\nsubprocess.run(["tar", "-czf", "out.tgz", safe_dir], shell=False, check=True)`,
  },
  {
    name: "unguarded-json-parse",
    file: "api/ingest.js",
    expectedRule: "NO3AM-009",
    vulnerable: `export function handler(req) { const data = JSON.parse(req.body); return data.id; }`,
    safe: `export function handler(req) { try { return JSON.parse(req.body).id; } catch (e) { logger.warn(e); return null; } }`,
  },
  {
    name: "unverified-webhook",
    file: "routes/stripe-webhook.js",
    expectedRule: "NO3AM-010",
    vulnerable: `export async function POST(req) { const evt = await req.json(); await creditAccount(evt.data); }`,
    safe: `export async function POST(req) { const sig = req.headers.get("stripe-signature"); const evt = stripe.webhooks.constructEvent(await req.text(), sig, SECRET); }`,
  },
  {
    name: "unbounded-map-cache",
    file: "lib/cache.js",
    expectedRule: "NO3AM-011",
    vulnerable: `const userCache = new Map(); export function setUser(k, v) { userCache.set(k, v); }`,
    safe: `const userCache = new Map(); const MAX_ENTRIES = 500; export function setUser(k, v) { if (userCache.size >= MAX_ENTRIES) userCache.clear(); userCache.set(k, v); }`,
  },
  {
    name: "slopsquat-package",
    file: "package.json",
    expectedRule: "NO3AM-012",
    vulnerable: `{"name":"app","dependencies":{"stripe-webhook-verify":"^1.0.0","express":"^4.21.0"}}`,
    safe: `{"name":"app","dependencies":{"stripe":"^17.0.0","express":"^4.21.0"}}`,
  },
];

let truePositives = 0;
let falsePositives = 0;
const t0 = performance.now();

const perCase = CASES.map((c) => {
  const vulnHits = scanContent(c.vulnerable, c.file);
  const safeHits = scanContent(c.safe, c.file);
  const caught = vulnHits.some((f) => f.ruleId === c.expectedRule);
  if (caught) truePositives++;
  if (safeHits.length > 0) falsePositives += safeHits.length;
  return { name: c.name, expectedRule: c.expectedRule, caught, safeFalsePositives: safeHits.length };
});

const totalMs = Number((performance.now() - t0).toFixed(2));
const results = {
  measuredAt: new Date().toISOString().slice(0, 10),
  node: process.version,
  runtimeDependencies: 0,
  rulesCount: RULES.length,
  benchmarkCases: CASES.length * 2,
  truePositives,
  totalVulnerableCases: CASES.length,
  recallPct: Number(((truePositives / CASES.length) * 100).toFixed(1)),
  falsePositives,
  falsePositiveRatePct: Number(((falsePositives / CASES.length) * 100).toFixed(1)),
  corpusScanMs: totalMs,
  perCase,
};

fs.writeFileSync(path.join(root, "benchmarks/results.json"), JSON.stringify(results, null, 2) + "\n", "utf8");
console.log(JSON.stringify(results, null, 2));
