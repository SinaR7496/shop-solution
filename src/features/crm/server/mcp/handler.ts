import "server-only";

import { createMcpHandler } from "mcp-handler";
import { resolveCrmActor } from "../support.auth";
import { SupportError } from "../support.error";
import { supportFailure } from "../support.http";
import { createCrmTools } from "./tools";

export async function crmMcpHandler(request: Request): Promise<Response> {
  try {
    const url = new URL(request.url);
    const expectedOrigin = `${url.protocol}//${request.headers.get("host") ?? url.host}`;
    if (
      request.method !== "GET" &&
      request.headers.get("origin") !== expectedOrigin
    ) {
      throw new SupportError(
        403,
        "FORBIDDEN",
        "The request origin is not allowed.",
      );
    }
    const requestHeaders = new Headers(request.headers);
    await resolveCrmActor(requestHeaders);
    // The SDK's stateless handler is scoped to this request. A concurrent caller
    // cannot reuse these headers through shared module/session state.
    const tools = createCrmTools(requestHeaders);
    const handle = createMcpHandler(
      (server) => {
        for (const [name, tool] of Object.entries(tools)) {
          server.registerTool(
            name,
            {
              description: tool.description,
              inputSchema: tool.schema,
              annotations: {
                readOnlyHint: tool.readOnly,
                destructiveHint: false,
                idempotentHint: tool.readOnly,
                openWorldHint:
                  name === "create_ticket" || name === "get_customer_history",
              },
            },
            (input: unknown) => tool.run(input),
          );
        }
      },
      {
        serverInfo: { name: "shop-crm", version: "0.5.0" },
        maxSubscriptions: 0,
      },
    );
    const response = await handle(request);
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  } catch (error) {
    const { status, ...failure } = supportFailure(error);
    return Response.json(
      { error: failure },
      { status, headers: { "Cache-Control": "private, no-store" } },
    );
  }
}
