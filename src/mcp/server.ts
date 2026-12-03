import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

/** Count object keys and array entries before schema validation allocates work. */
export const MAX_TOOL_INPUT_ELEMENTS = 10_000;

/** Shared by HTTP, legacy SSE and stdio so every transport has the same cap. */
export function createPaperlessMcpServer(info: {
  name: string;
  version: string;
}): McpServer {
  return new McpServer(info, {
    maxToolInputElements: MAX_TOOL_INPUT_ELEMENTS,
  });
}
