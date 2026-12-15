import { RULES, scanPath, scanContent, verifyPackagesOnline } from "./scanner.mjs";

const SERVER_INFO = { name: "no-3am", version: "1.0.0" };

export const MCP_TOOLS = [
  {
    name: "no3am_scan",
    description: "Scan a directory or file for the 12 deadliest AI-generated 3 AM production outage hazards.",
    inputSchema: {
      type: "object",
      properties: { target: { type: "string", description: "File or directory path (default '.')" } },
    },
  },
  {
    name: "no3am_check_snippet",
    description: "Check a proposed code snippet before writing it to disk for 3 AM outage hazards.",
    inputSchema: {
      type: "object",
      required: ["content"],
      properties: {
        content: { type: "string" },
        filePath: { type: "string" },
      },
    },
  },
  {
    name: "no3am_rules",
    description: "List all 12 deterministic NO3AM production-readiness rules and fixes.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "no3am_verify_packages",
    description: "Verify dependencies in package.json against live npm registry to catch LLM slopsquatting.",
    inputSchema: {
      type: "object",
      properties: { targetDir: { type: "string" } },
    },
  },
];

export async function handleMcpRequest(msg) {
  const { id, method, params = {} } = msg;
  if (method === "initialize") {
    return { jsonrpc: "2.0", id, result: { protocolVersion: "2024-11-05", capabilities: { tools: {} }, serverInfo: SERVER_INFO } };
  }
  if (method === "notifications/initialized") return null;
  if (method === "ping") return { jsonrpc: "2.0", id, result: {} };
  if (method === "tools/list") return { jsonrpc: "2.0", id, result: { tools: MCP_TOOLS } };
  if (method === "tools/call") {
    const args = params.arguments || {};
    try {
      let data;
      switch (params.name) {
        case "no3am_scan":
          data = scanPath(args.target || ".");
          break;
        case "no3am_check_snippet":
          data = { findings: scanContent(args.content || "", args.filePath || "snippet.js") };
          break;
        case "no3am_rules":
          data = { rules: RULES };
          break;
        case "no3am_verify_packages":
          data = await verifyPackagesOnline(args.targetDir || ".");
          break;
        default:
          return { jsonrpc: "2.0", id, error: { code: -32601, message: `Unknown tool: ${params.name}` } };
      }
      return { jsonrpc: "2.0", id, result: { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] } };
    } catch (err) {
      return { jsonrpc: "2.0", id, result: { isError: true, content: [{ type: "text", text: JSON.stringify({ error: err.message }) }] } };
    }
  }
  return { jsonrpc: "2.0", id, error: { code: -32601, message: `Method not found: ${method}` } };
}

export function startMcpServer() {
  let buf = "";
  process.stdin.setEncoding("utf8");
  process.stdin.on("data", async (chunk) => {
    buf += chunk;
    let idx;
    while ((idx = buf.indexOf("\n")) !== -1) {
      const line = buf.slice(0, idx).trim();
      buf = buf.slice(idx + 1);
      if (!line) continue;
      try {
        const res = await handleMcpRequest(JSON.parse(line));
        if (res) process.stdout.write(JSON.stringify(res) + "\n");
      } catch (err) {
        process.stdout.write(JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32700, message: err.message } }) + "\n");
      }
    }
  });
}
