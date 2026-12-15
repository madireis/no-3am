#!/usr/bin/env node
import fs from "node:fs";
import { RULES, scanPath, verifyPackagesOnline } from "../src/scanner.mjs";
import { startMcpServer } from "../src/mcp.mjs";

const VERSION = "1.0.0";

function parseArgs(argv) {
  const pos = [];
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const t = argv[i];
    if (t.startsWith("--")) {
      const k = t.slice(2);
      const next = argv[i + 1];
      if (next && !next.startsWith("--")) {
        flags[k] = next;
        i++;
      } else {
        flags[k] = true;
      }
    } else if (t === "-h") flags.help = true;
    else if (t === "-v") flags.version = true;
    else pos.push(t);
  }
  return { cmd: pos[0] || "help", pos: pos.slice(1), flags };
}

function formatScan(report) {
  const lines = [
    "",
    `no-3am v${VERSION} — Pager Guardrail Scan (${report.filesScanned} files in ${report.ms}ms)`,
    `Critical: ${report.counts.critical} · High: ${report.counts.high} · Medium: ${report.counts.medium}`,
    "─".repeat(72),
  ];
  if (report.findings.length === 0) {
    lines.push("✓ Sleep tight. Zero 3 AM production hazards detected.");
  } else {
    for (const f of report.findings) {
      lines.push(`[${f.severity.toUpperCase().padEnd(8)}] ${f.ruleId} ${f.file}:${f.line} — ${f.title}`);
      lines.push(`           Code: ${f.snippet}`);
      lines.push(`           Fix:  ${f.fix}`);
    }
  }
  lines.push("─".repeat(72));
  return lines.join("\n");
}

const { cmd, pos, flags } = parseArgs(process.argv.slice(2));
const asJson = Boolean(flags.json);

try {
  if (flags.version) {
    console.log(VERSION);
    process.exit(0);
  }
  if (flags.help || cmd === "help") {
    console.log(`no-3am v${VERSION} — Makes your AI agent code like the engineer holding the 3 AM pager

Usage:
  no-3am scan [path] [--json] [--strict]
  no-3am hook                        Claude Code PostToolUse / Stop hook handler (reads stdin JSON)
  no-3am rules [--json]              List all 12 production outage rules
  no-3am verify-packages [dir]       Live npm registry anti-slopsquatting check
  no-3am mcp                         Start stdio MCP server`);
    process.exit(0);
  }

  switch (cmd) {
    case "scan": {
      const report = scanPath(pos[0] || ".");
      if (asJson) console.log(JSON.stringify(report, null, 2));
      else console.log(formatScan(report));
      if (!report.ok || (flags.strict && report.totalFindings > 0)) process.exit(2);
      break;
    }
    case "hook": {
      // Read Claude Code hook JSON payload from stdin if available; scan edited file or cwd
      let target = ".";
      if (!process.stdin.isTTY) {
        try {
          const raw = fs.readFileSync(0, "utf8").trim();
          if (raw) {
            const evt = JSON.parse(raw);
            target = evt?.tool_input?.file_path || evt?.tool_input?.path || evt?.cwd || ".";
          }
        } catch {
          target = ".";
        }
      }
      const report = scanPath(target);
      if (!report.ok) {
        const msg = report.findings
          .filter((f) => f.severity === "critical" || f.severity === "high")
          .map((f) => `${f.ruleId} ${f.file}:${f.line} (${f.title}) -> ${f.fix}`)
          .join("\n");
        console.error(`no-3am BLOCKED this edit — fix these 3 AM outage hazards first:\n${msg}`);
        process.exit(2);
      }
      console.log(JSON.stringify({ decision: "approve", filesScanned: report.filesScanned, findings: report.totalFindings }));
      break;
    }
    case "rules": {
      if (asJson) console.log(JSON.stringify(RULES, null, 2));
      else {
        for (const r of RULES) {
          console.log(`${r.id} [${r.severity.toUpperCase().padEnd(8)}] ${r.title}\n  Why: ${r.why}\n  Fix: ${r.fix}\n`);
        }
      }
      break;
    }
    case "verify-packages": {
      const res = await verifyPackagesOnline(pos[0] || ".");
      console.log(JSON.stringify(res, null, 2));
      if (!res.ok) process.exit(2);
      break;
    }
    case "mcp":
      startMcpServer();
      break;
    default:
      console.error(`Unknown command: ${cmd}`);
      process.exit(1);
  }
} catch (err) {
  console.error(`no-3am error: ${err.message}`);
  process.exit(1);
}
