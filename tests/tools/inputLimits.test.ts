import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { createPaperlessMcpServer, MAX_TOOL_INPUT_ELEMENTS } from "../../src/mcp/server";
import { createMcpHttpApp } from "../../src/http/app";
import { connectClient, NO_AUTH, RunningApp, startApp } from "../http/harness";

const clients: Client[] = [];
let running: RunningApp | undefined;

afterEach(async () => {
  await Promise.all(clients.map((client) => client.close()));
  clients.length = 0;
  await running?.close();
  running = undefined;
});

describe.each(["in-memory", "http"] as const)("tool input limits over %s", (transport) => {
  it("rejects oversized nested collections before invoking the handler, then accepts valid input", async () => {
    const handler = vi.fn(async () => ({ content: [{ type: "text" as const, text: "ok" }] }));
    const build = () => {
      const server = createPaperlessMcpServer({ name: "limits-test", version: "1.0.0" });
      server.registerTool("test_input", {
        inputSchema: { groups: z.array(z.object({ ids: z.array(z.number()) })), file: z.string() },
      }, handler);
      return server;
    };

    let client: Client;
    if (transport === "http") {
      running = await startApp(createMcpHttpApp({ auth: NO_AUTH, createServer: build }));
      client = await connectClient(running.url, "limits-client");
    } else {
      client = new Client({ name: "limits-client", version: "1.0.0" });
      const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
      await Promise.all([build().connect(serverTransport), client.connect(clientTransport)]);
    }
    clients.push(client);

    const oversized = await client.callTool({
      name: "test_input",
      arguments: { groups: [{ ids: Array(MAX_TOOL_INPUT_ELEMENTS).fill(1) }], file: "" },
    });
    expect(oversized.isError).toBe(true);
    expect(JSON.stringify(oversized)).toContain("maximum of 10000 elements");
    expect(handler).not.toHaveBeenCalled();

    // Two root keys, one group entry and one nested key leave 9,996 IDs.
    // A large string remains valid: the cap must not count upload characters.
    const valid = await client.callTool({
      name: "test_input",
      arguments: { groups: [{ ids: Array(MAX_TOOL_INPUT_ELEMENTS - 4).fill(1) }], file: "x".repeat(200_000) },
    });
    expect(valid.isError).toBeFalsy();
    expect(handler).toHaveBeenCalledOnce();
  });
});
