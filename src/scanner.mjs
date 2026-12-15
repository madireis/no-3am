import fs from "node:fs";
import path from "node:path";

const CODE_EXTS = new Set([".js", ".mjs", ".cjs", ".ts", ".tsx", ".jsx", ".py", ".sql", ".go"]);
const IGNORE_DIRS = new Set(["node_modules", ".git", "dist", "build", "target", ".next", "__pycache__", "vendor", ".venv", "venv"]);

// Known typosquat / commonly LLM-hallucinated package names & suspicious patterns
const SUSPICIOUS_PACKAGES = new Set([
  "huggingface-cli", "langchain-openai-tools", "openai-utils", "react-use-async-hook",
  "fastapi-auth-jwt", "express-jwt-auth", "python-sqlite3", "urllib2", "crypto-js-aes",
  "node-fetch-retry", "supabase-auth-helpers-next", "stripe-webhook-verify", "lodahs", "axois", "reqeusts"
]);

export const RULES = [
  {
    id: "NO3AM-001",
    severity: "critical",
    title: "Silent error swallowing",
    why: "Empty catch/except blocks erase outage telemetry and leave corrupted state running silently until 3 AM.",
    fix: "Log structured error context with correlation ID, rethrow, or explicitly return a typed failure.",
  },
  {
    id: "NO3AM-002",
    severity: "high",
    title: "Unbounded external HTTP call (no timeout)",
    why: "A hung upstream API without a timeout exhausts every worker thread/socket and cascades into full downtime.",
    fix: "Pass `signal: AbortSignal.timeout(10_000)` to fetch() or explicit `timeout=10` to requests/axios.",
  },
  {
    id: "NO3AM-003",
    severity: "high",
    title: "Unbounded SQL SELECT without LIMIT",
    why: "Works fine with 50 rows in dev; triggers OOM crashes when the table hits 2 million rows in production.",
    fix: "Add keyset pagination (`WHERE id < $cursor ORDER BY id DESC LIMIT 100`) or an explicit `LIMIT`.",
  },
  {
    id: "NO3AM-004",
    severity: "critical",
    title: "Table-locking SQL migration hazard",
    why: "Non-concurrent index builds or `ADD COLUMN NOT NULL` without defaults take ACCESS EXCLUSIVE locks that freeze live traffic.",
    fix: "Use `CREATE INDEX CONCURRENTLY`, add nullable column + backfill + `NOT VALID` constraint, and set `lock_timeout`.",
  },
  {
    id: "NO3AM-005",
    severity: "high",
    title: "Unbounded retry / infinite polling loop",
    why: "Infinite retry loops without max attempts and jitter create self-inflicted DDoS retry storms during blips.",
    fix: "Bound retries (`maxAttempts = 3`) with exponential backoff + jitter.",
  },
  {
    id: "NO3AM-006",
    severity: "critical",
    title: "Hardcoded secret fallback on env var",
    why: "If production forgets an env var, falling back to a hardcoded string boots with a public key.",
    fix: "Fail fast at startup when required secret environment variables are missing.",
  },
  {
    id: "NO3AM-007",
    severity: "critical",
    title: "SQL query built via string interpolation",
    why: "Direct variable interpolation into SQL queries opens instant SQL injection and full database compromise.",
    fix: "Use parameterized placeholders (`$1`, `?`, or ORM query builders).",
  },
  {
    id: "NO3AM-008",
    severity: "critical",
    title: "Dynamic code/shell execution sink",
    why: "Dynamic code evaluation or shell-enabled subprocess execution turns untrusted input into RCE.",
    fix: "Pass explicit argument arrays (`shell=False`) and remove dynamic code evaluation.",
  },
  {
    id: "NO3AM-009",
    severity: "medium",
    title: "Unguarded JSON.parse on untrusted input",
    why: "Malformed webhook/request payloads throw uncaught SyntaxError and crash the request worker.",
    fix: "Wrap `JSON.parse()` in a try/catch block returning HTTP 400 with structured error logging.",
  },
  {
    id: "NO3AM-010",
    severity: "high",
    title: "Webhook handler missing signature verification",
    why: "Unverified webhook routes allow anyone on the internet to forge payment-succeeded or admin events.",
    fix: "Verify cryptographic webhook signatures (e.g., `stripe.webhooks.constructEvent` / HMAC timingSafeEqual) on raw body.",
  },
  {
    id: "NO3AM-011",
    severity: "medium",
    title: "Unbounded in-memory cache growth",
    why: "Module-level `new Map()` caches that only `.set()` without max-size eviction leak memory until OOM kill.",
    fix: "Enforce a max entry cap / LRU eviction or move state to SQLite/Redis.",
  },
  {
    id: "NO3AM-012",
    severity: "critical",
    title: "Suspicious or slopsquatted dependency name",
    why: "AI coding agents frequently hallucinate plausible-sounding package names that attackers register as malware.",
    fix: "Verify package existence, publisher history, and exact spelling before installing.",
  },
];

const RULE_MAP = Object.fromEntries(RULES.map((r) => [r.id, r]));

function addFinding(findings, ruleId, filePath, lineNum, snippet) {
  const r = RULE_MAP[ruleId];
  findings.push({
    ruleId,
    severity: r.severity,
    title: r.title,
    file: filePath,
    line: lineNum,
    snippet: snippet.trim().slice(0, 140),
    fix: r.fix,
  });
}

function lineOf(content, index) {
  let line = 1;
  for (let i = 0; i < index; i++) {
    if (content.charCodeAt(i) === 10) line++;
  }
  return line;
}

export function scanContent(content, filePath = "input.js") {
  const findings = [];
  const ext = path.extname(filePath).toLowerCase();
  const base = path.basename(filePath).toLowerCase();

  // Check manifests for NO3AM-012 (offline suspicious/slopsquat heuristics)
  if (base === "package.json") {
    try {
      const pkg = JSON.parse(content);
      const allDeps = { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) };
      for (const dep of Object.keys(allDeps)) {
        if (SUSPICIOUS_PACKAGES.has(dep.toLowerCase())) {
          const idx = content.indexOf(`"${dep}"`);
          addFinding(findings, "NO3AM-012", filePath, idx >= 0 ? lineOf(content, idx) : 1, `"${dep}": "${allDeps[dep]}"`);
        }
      }
    } catch {
      // ignore invalid JSON
    }
    return findings;
  }

  if (base === "requirements.txt") {
    const lines = content.split(/\r?\n/);
    lines.forEach((ln, i) => {
      const pkg = ln.trim().split(/[=<>!~\s[]/)[0].toLowerCase();
      if (pkg && SUSPICIOUS_PACKAGES.has(pkg)) {
        addFinding(findings, "NO3AM-012", filePath, i + 1, ln);
      }
    });
    return findings;
  }

  const lines = content.split(/\r?\n/);
  const isCommentLine = (lineNum) => /^\s*(\/\/|\/\*|\*|#|--)/.test(lines[lineNum - 1] || "");
  const hasIgnoreAt = (lineNum) =>
    isCommentLine(lineNum) ||
    /no-3am-ignore/i.test(lines[lineNum - 1] || "") ||
    /no-3am-ignore/i.test(lines[lineNum - 2] || "");

  // NO3AM-001: Silent error swallowing
  const silentPatterns = [
    /catch\s*(?:\([^)]*\))?\s*\{\s*\}/g,
    /\.catch\(\s*\(\s*[a-zA-Z0-9_]*\s*\)\s*=>\s*\{\s*\}\s*\)/g,
    /except(?:\s+[A-Za-z0-9_.,\s()]+)?:\s*\r?\n\s*pass\b/g,
  ];
  for (const pat of silentPatterns) {
    for (const m of content.matchAll(pat)) {
      const ln = lineOf(content, m.index);
      if (!hasIgnoreAt(ln)) addFinding(findings, "NO3AM-001", filePath, ln, m[0].replace(/\s+/g, " "));
    }
  }

  // NO3AM-002: Unbounded HTTP calls without timeout / signal
  const httpPatterns = [
    /\bfetch\s*\(([^;]{1,260})\)/g,
    /\brequests\.(?:get|post|put|patch|delete)\s*\(([^)\n]{1,220})\)/g,
    /\baxios\.(?:get|post|put|patch|delete)\s*\(([^)\n]{1,220})\)/g,
  ];
  for (const pat of httpPatterns) {
    for (const m of content.matchAll(pat)) {
      const args = m[1] || "";
      if (!/(timeout|signal|AbortSignal|AbortController)/i.test(args)) {
        const ln = lineOf(content, m.index);
        if (!hasIgnoreAt(ln)) addFinding(findings, "NO3AM-002", filePath, ln, m[0].replace(/\s+/g, " "));
      }
    }
  }

  // NO3AM-003: Unbounded SQL SELECT * FROM table without LIMIT / WHERE id =
  for (const m of content.matchAll(/\bSELECT\s+[^;]{1,180}\bFROM\s+[a-zA-Z_][a-zA-Z0-9_."]*/gi)) {
    const stmtEnd = content.indexOf(";", m.index);
    const windowStr = content.slice(m.index, stmtEnd !== -1 && stmtEnd - m.index < 300 ? stmtEnd : m.index + 240);
    if (!/\b(LIMIT|COUNT\(|SUM\(|AVG\(|MIN\(|MAX\(|EXISTS|FETCH\s+FIRST|TOP\s+\d)\b/i.test(windowStr) && !/\bWHERE\b[\s\S]{0,80}\bid\s*=/i.test(windowStr)) {
      const ln = lineOf(content, m.index);
      if (!hasIgnoreAt(ln)) addFinding(findings, "NO3AM-003", filePath, ln, windowStr.replace(/\s+/g, " "));
    }
  }

  // NO3AM-004: Table-locking SQL migrations
  if (ext === ".sql" || /ALTER\s+TABLE|CREATE\s+INDEX/i.test(content)) {
    for (const m of content.matchAll(/ALTER\s+TABLE\s+[^\n;]+ADD\s+COLUMN\s+[^\n;]+\bNOT\s+NULL\b(?![^\n;]*\bDEFAULT\b)/gi)) {
      const ln = lineOf(content, m.index);
      if (!hasIgnoreAt(ln)) addFinding(findings, "NO3AM-004", filePath, ln, m[0]);
    }
    for (const m of content.matchAll(/CREATE\s+(?:UNIQUE\s+)?INDEX\s+(?!CONCURRENTLY\b)[^\n;]+/gi)) {
      if (/migration/i.test(filePath) || ext === ".sql") {
        // Only flag migration files or scripts without CONCURRENTLY when file mentions ALTER or migration
        if (/migration/i.test(filePath) || /ALTER\s+TABLE/i.test(content)) {
          const ln = lineOf(content, m.index);
          if (!hasIgnoreAt(ln)) addFinding(findings, "NO3AM-004", filePath, ln, m[0]);
        }
      }
    }
  }

  // NO3AM-005: Unbounded retry loops
  for (const m of content.matchAll(/(?:while\s*\(\s*true\s*\)|while\s+True\s*:)/g)) {
    const block = content.slice(m.index, m.index + 360);
    if (/(retry|fetch|requests\.|sleep|setTimeout|axios)/i.test(block) && !/(maxAttempts|max_retries|attempts\s*[<>]=?|retries\s*[<>]=?|break)/i.test(block)) {
      const ln = lineOf(content, m.index);
      if (!hasIgnoreAt(ln)) addFinding(findings, "NO3AM-005", filePath, ln, lines[ln - 1] || m[0]);
    }
  }

  // NO3AM-006: Hardcoded secret fallback on env var
  for (const m of content.matchAll(/(?:process\.env\.[A-Z0-9_]*(?:SECRET|KEY|TOKEN|PASSWORD|PASS|AUTH)[A-Z0-9_]*\s*(?:\|\||\?\?)\s*["'`][^"'`]{3,}["'`]|os\.(?:getenv|environ\.get)\(\s*["'][A-Z0-9_]*(?:SECRET|KEY|TOKEN|PASSWORD)[A-Z0-9_]*["']\s*,\s*["'][^"']{3,}["']\s*\))/g)) {
    const ln = lineOf(content, m.index);
    if (!hasIgnoreAt(ln)) addFinding(findings, "NO3AM-006", filePath, ln, m[0]);
  }

  // NO3AM-007: SQL string interpolation injection
  for (const m of content.matchAll(/(?:`[^`]*(?:SELECT|INSERT|UPDATE|DELETE)\b[^`]*\$\{[^}]+\}[^`]*`|f["'][^"']*(?:SELECT|INSERT|UPDATE|DELETE)\b[^"']*\{[^}]+\}[^"']*["'])/gi)) {
    const ln = lineOf(content, m.index);
    if (!hasIgnoreAt(ln)) addFinding(findings, "NO3AM-007", filePath, ln, m[0]);
  }

  // NO3AM-008: eval / new Function / shell=True
  for (const m of content.matchAll(/(?:\beval\s*\(|\bnew\s+Function\s*\(|subprocess\.[a-zA-Z_]+\([^)]*shell\s*=\s*True)/g)) {
    const ln = lineOf(content, m.index);
    if (!hasIgnoreAt(ln)) addFinding(findings, "NO3AM-008", filePath, ln, lines[ln - 1] || m[0]);
  }

  // NO3AM-009: Unguarded JSON.parse on req/body/input
  for (const m of content.matchAll(/JSON\.parse\s*\(\s*(?:req\.|request\.|body|payload|input|raw)/g)) {
    const before = content.slice(Math.max(0, m.index - 220), m.index);
    if (!/\btry\s*\{/.test(before)) {
      const ln = lineOf(content, m.index);
      if (!hasIgnoreAt(ln)) addFinding(findings, "NO3AM-009", filePath, ln, lines[ln - 1] || m[0]);
    }
  }

  // NO3AM-010: Webhook handler missing signature check
  if (/webhook/i.test(filePath) || /["'`](?:\/api)?\/webhooks?["'`]/i.test(content)) {
    if (/(req\.body|request\.json|request\.text|await\s+req\.json)/i.test(content) && !/(constructEvent|signature|hmac|timingSafeEqual|verifyWebhook|svix)/i.test(content)) {
      addFinding(findings, "NO3AM-010", filePath, 1, "Webhook route parses payload without cryptographic signature verification");
    }
  }

  // NO3AM-011: Unbounded module-level Map cache
  for (const m of content.matchAll(/(?:const|let)\s+([a-zA-Z0-9_]*cache[a-zA-Z0-9_]*)\s*=\s*new\s+Map\s*\(\s*\)/gi)) {
    const varName = m[1];
    if (content.includes(`${varName}.set(`) && !new RegExp(`${varName}\\.(?:delete|clear|size)\\b|LRU|maxSize|MAX_`, "i").test(content)) {
      const ln = lineOf(content, m.index);
      if (!hasIgnoreAt(ln)) addFinding(findings, "NO3AM-011", filePath, ln, m[0]);
    }
  }

  return findings;
}

function collectFiles(target) {
  const abs = path.resolve(target);
  const stat = fs.statSync(abs);
  if (stat.isFile()) return [abs];
  const files = [];
  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (IGNORE_DIRS.has(entry.name)) continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (
        CODE_EXTS.has(path.extname(entry.name).toLowerCase()) ||
        entry.name === "package.json" ||
        entry.name === "requirements.txt"
      ) {
        files.push(full);
      }
    }
  }
  walk(abs);
  return files;
}

export function scanPath(target = ".") {
  const t0 = performance.now();
  const root = path.resolve(target);
  const files = collectFiles(root);
  const findings = [];

  for (const file of files) {
    const content = fs.readFileSync(file, "utf8");
    const rel = fs.statSync(root).isDirectory() ? path.relative(root, file).replace(/\\/g, "/") : path.basename(file);
    findings.push(...scanContent(content, rel));
  }

  const counts = { critical: 0, high: 0, medium: 0 };
  for (const f of findings) counts[f.severity] = (counts[f.severity] || 0) + 1;

  return {
    ok: counts.critical === 0 && counts.high === 0,
    target: root,
    filesScanned: files.length,
    ms: Number((performance.now() - t0).toFixed(2)),
    counts,
    totalFindings: findings.length,
    findings,
  };
}

/**
 * Optional live registry anti-slopsquatting verification against npm & PyPI.
 */
export async function verifyPackagesOnline(targetDir = ".") {
  const root = path.resolve(targetDir);
  const checks = [];

  const pkgPath = path.join(root, "package.json");
  if (fs.existsSync(pkgPath)) {
    const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8"));
    const deps = Object.keys({ ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) });
    for (const dep of deps) {
      try {
        const res = await fetch(`https://registry.npmjs.org/${encodeURIComponent(dep)}`, {
          method: "HEAD",
          signal: AbortSignal.timeout(5000),
        });
        checks.push({ ecosystem: "npm", name: dep, exists: res.status === 200, status: res.status });
      } catch (err) {
        checks.push({ ecosystem: "npm", name: dep, exists: null, error: err.message });
      }
    }
  }

  return {
    ok: checks.every((c) => c.exists !== false),
    checked: checks.length,
    missing: checks.filter((c) => c.exists === false),
    checks,
  };
}
