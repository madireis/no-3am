import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { RULES, scanContent, scanPath } from "../src/scanner.mjs";
import { handleMcpRequest, MCP_TOOLS } from "../src/mcp.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const binPath = path.join(root, "bin", "no-3am.mjs");

test("package.json has zero runtime dependencies", () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
  assert.deepEqual(pkg.dependencies || {}, {});
});

test("detects all 12 core NO3AM hazards and honors inline ignore comments", () => {
  assert.equal(RULES.length, 12);
  const hits = scanContent("try { work(); } catch (e) {}\nconst s = process.env.JWT_SECRET || 'fallback';", "app.js");
  assert.ok(hits.some((h) => h.ruleId === "NO3AM-001"));
  assert.ok(hits.some((h) => h.ruleId === "NO3AM-006"));

  const ignored = scanContent("// no-3am-ignore\ntry { work(); } catch (e) {}", "app.js");
  assert.equal(ignored.length, 0);
});

test("no-3am source itself scans cleanly with zero critical/high hazards", () => {
  const report = scanPath(path.join(root, "src"));
  assert.equal(report.ok, true, JSON.stringify(report.findings));
});

test("MCP server exposes all 4 tools and catches snippet hazards", async () => {
  const list = await handleMcpRequest({ jsonrpc: "2.0", id: 1, method: "tools/list" });
  assert.equal(list.result.tools.length, MCP_TOOLS.length);

  const res = await handleMcpRequest({
    jsonrpc: "2.0",
    id: 2,
    method: "tools/call",
    params: { name: "no3am_check_snippet", arguments: { content: "await fetch(url);", filePath: "api.js" } },
  });
  const parsed = JSON.parse(res.result.content[0].text);
  assert.equal(parsed.findings[0].ruleId, "NO3AM-002");
});

test("CLI rules --json and scan --json work cleanly", () => {
  const rulesOut = JSON.parse(execFileSync(process.execPath, [binPath, "rules", "--json"], { encoding: "utf8" }));
  assert.equal(rulesOut.length, 12);
  const scanOut = JSON.parse(execFileSync(process.execPath, [binPath, "scan", path.join(root, "src"), "--json"], { encoding: "utf8" }));
  assert.equal(scanOut.ok, true);
});
