import type { FastifyInstance, FastifyPluginAsync, FastifyReply, FastifyRequest } from "fastify";
import { AndesineAPIError, createClient } from "@andesine/sdk";
import { createMCPServer, isToolName, type CheckpointStore } from "@andesine/mcp";
import { db, redis } from "#backend/lib/adapters";
import { analyticsEnabled, capture } from "#backend/lib/analytics";
import { getEntryBuiltIn } from "#backend/lib/content";
import { AGENT_NOTES_PATH } from "#backend/lib/onboarding";
import { createHash, randomUUID } from "node:crypto";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { toUUID } from "@andesine/contracts/primitives";
import { getMCPResource, MCP_SCOPES } from "#backend/lib/auth/oauth";
import { allowWorkspaceChanges } from "#backend/lib/auth/workspace-changes";
import { config } from "#backend/lib/config";
import { ORIGIN_SECRET_HEADER } from "#backend/lib/transport/origin";

interface MCPRouteOptions {
  /** Public URL of this API: the MCP resources and the authorization server. */
  publicURL: string;
  /** Token for the OpenAI plugin directory's domain check, set while a submission is verified. */
  openAIChallenge?: string;
  /** Glama ownership claim token (glama_claim_...), served while the listing is claimed. */
  glamaClaim?: string;
}
interface MCPRouteParams {
  workspaceID?: string;
}
interface ToolCall {
  id: unknown;
  name: string;
  arguments: Record<string, unknown>;
}
interface ToolResponse {
  id?: unknown;
  result?: { isError?: boolean; content?: Array<{ text?: string }> };
}

const CHECKPOINT_TTL_SECONDS = 60 * 60;
const MCP_REQUEST_HEADER = "x-andesine-mcp-request";
// Only in-process requests know it, so external clients can't mark requests as MCP ones.
const MCP_REQUEST_SECRET = randomUUID();

// Requests share no session, so checkpoints are per principal (tokens rotate) and entry, for an hour.
const createCheckpointStore = (workspaceID: string, principal: string): CheckpointStore => {
  const principalHash = createHash("sha256").update(principal).digest("hex");

  const getKey = (entryID: string) => `mcp-checkpoint:${workspaceID}:${principalHash}:${entryID}`;

  return {
    claim: async (entryID) => {
      const options = { NX: true, EX: CHECKPOINT_TTL_SECONDS } as const;

      return (await redis.set(getKey(entryID), "1", options)) !== null;
    },
    release: async (entryID) => {
      await redis.del(getKey(entryID));
    }
  };
};
// Tools call this API in the process, so HTTPS and the listen address don't matter.
const createInjectFetch = (app: FastifyInstance, publicURL: string): typeof fetch => {
  return async (input, init) => {
    const request = new Request(input, init);
    const url = new URL(request.url);
    const body = request.body ? Buffer.from(await request.arrayBuffer()) : undefined;
    const response = await app.inject({
      method: request.method as "GET",
      url: `${url.pathname}${url.search}`,
      headers: {
        ...Object.fromEntries(request.headers),
        host: new URL(publicURL).host,
        [MCP_REQUEST_HEADER]: MCP_REQUEST_SECRET,
        // In-process requests skip the proxy, so they add its origin secret themselves.
        ...(config.ORIGIN_SECRET && { [ORIGIN_SECRET_HEADER]: config.ORIGIN_SECRET })
      },
      ...(body && { payload: body })
    });
    const headers = new Headers();
    const hasBody = ![204, 205, 304].includes(response.statusCode);

    for (const [name, value] of Object.entries(response.headers)) {
      for (const item of [value ?? []].flat()) headers.append(name, String(item));
    }

    return new Response(hasBody ? new Uint8Array(response.rawPayload) : null, {
      status: response.statusCode,
      headers
    });
  };
};
const sendError = (reply: FastifyReply, status: number, message: string) => {
  return reply.status(status).send({ jsonrpc: "2.0", error: { code: -32000, message }, id: null });
};
const getResourceMetadataURL = (publicURL: string, workspaceID?: string): string => {
  return `${publicURL}/.well-known/oauth-protected-resource/mcp${workspaceID ? `/${workspaceID}` : ""}`;
};
const isMCPRequest = (headers?: Headers): boolean => {
  return headers?.get(MCP_REQUEST_HEADER) === MCP_REQUEST_SECRET;
};
/** The calls in a JSON-RPC message or batch, without unknown tools: their names can be any text. */
const getToolCalls = (body: unknown): ToolCall[] => {
  return [body].flat().flatMap((message) => {
    const { id, method, params } = (message ?? {}) as {
      id?: unknown;
      method?: unknown;
      params?: { name?: unknown; arguments?: unknown };
    };
    const args = params?.arguments && typeof params.arguments === "object" ? params.arguments : {};

    return method === "tools/call" && typeof params?.name === "string" && isToolName(params.name)
      ? [{ id, name: params.name, arguments: args as Record<string, unknown> }]
      : [];
  });
};
/** Whether a `fetch` reads an entry in `.Agent`, by path or ID. */
const readsAgentNotes = async (call: ToolCall, workspaceID: string): Promise<boolean> => {
  const target = call.arguments.id;

  if (call.name !== "fetch" || typeof target !== "string") return false;
  if (target.toLowerCase().startsWith(`${AGENT_NOTES_PATH.toLowerCase()}/`)) return true;
  if (!target.startsWith("ent_")) return false;

  try {
    return (await getEntryBuiltIn(db, toUUID(workspaceID), toUUID(target))) === ".Agent";
  } catch {
    return false;
  }
};
/** Only a code, as messages can have content. */
const getToolErrorType = ({ result }: ToolResponse): string | undefined => {
  if (result && !result.isError) return undefined;

  const message = result?.content?.[0]?.text ?? "";

  if (/^MCP error -32602: Tool \w+ not found$/.test(message)) return "permission";
  if (message.startsWith("MCP error -32602:")) return "validation";

  return /^([A-Z][A-Z_]+): /.exec(message)?.[1] ?? "Error";
};
const isSameWorkspace = (first: string, second: string): boolean => {
  try {
    return toUUID(first) === toUUID(second);
  } catch {
    return false;
  }
};

/** Stateless MCP at /mcp and /mcp/{workspaceID}; tools call the public API as the caller. */
const mcpPlugin: FastifyPluginAsync<MCPRouteOptions> = async (app, options) => {
  const injectFetch = createInjectFetch(app, options.publicURL);
  const handlePost = async (
    request: FastifyRequest<{ Params: MCPRouteParams }>,
    reply: FastifyReply
  ) => {
    const token = /^Bearer (\S+)$/i.exec(request.headers.authorization ?? "")?.[1];

    let workspaceID = request.params.workspaceID;

    // The challenge leads OAuth clients to the resource metadata and the authorization server.
    const challenge = () => {
      const metadataURL = getResourceMetadataURL(options.publicURL, workspaceID);

      return reply.header(
        "WWW-Authenticate",
        `Bearer resource_metadata="${metadataURL}", scope="${MCP_SCOPES.join(" ")}"`
      );
    };

    if (!token) return sendError(challenge(), 401, "Sign in with OAuth or use an API key");

    const createAPIClient = (headers?: Record<string, string>) => {
      return createClient({
        baseURL: options.publicURL,
        fetch: injectFetch,
        apiKey: token,
        headers
      });
    };

    let identity: Awaited<ReturnType<ReturnType<typeof createAPIClient>["auth"]["getIdentity"]>>;
    let grantedWorkspaces: Array<{ id: string; name: string }> | undefined;

    try {
      identity = await createAPIClient().auth.getIdentity({});
      grantedWorkspaces = identity.type === "key" ? undefined : identity.workspaces;

      const credentialWorkspaceIDs = identity.workspaceID
        ? [identity.workspaceID]
        : grantedWorkspaces?.map(({ id }) => id);
      const requestedWorkspaceID = workspaceID;
      const otherWorkspace =
        requestedWorkspaceID !== undefined &&
        credentialWorkspaceIDs?.some((id) => isSameWorkspace(id, requestedWorkspaceID)) === false;

      if (otherWorkspace) return sendError(reply, 403, "The credential is for another workspace");

      if (grantedWorkspaces?.length === 0) {
        return sendError(reply, 403, "You can't use any workspace of this connection now");
      }

      // A workspace's URL has only that workspace.
      if (workspaceID) grantedWorkspaces = undefined;

      workspaceID ??= identity.workspaceID;

      if (!workspaceID && !grantedWorkspaces) {
        return sendError(reply, 400, "This credential has no workspace; use /mcp/{workspaceID}");
      }
    } catch (error) {
      const status = error instanceof AndesineAPIError ? error.status : 500;
      const message = error instanceof Error ? error.message : "Unauthorized";

      return sendError(status === 401 ? challenge() : reply, status, message);
    }

    const principal =
      identity.type === "key"
        ? `key:${identity.keyID}`
        : `${identity.client?.id ?? identity.type}:${identity.user.id}`;

    const openWorkspace = (id: string) => ({
      client: createAPIClient({ "x-workspace-id": id }),
      checkpoints: createCheckpointStore(id, principal)
    });
    const allowChanges = async (id: string) => {
      if (identity.type === "key" || !identity.client) return;

      await allowWorkspaceChanges(identity.user.id, identity.client.id, id);
    };

    const server = await createMCPServer({
      identity,
      workspaceID,
      ...(workspaceID ? openWorkspace(workspaceID) : { client: createAPIClient() }),
      ...(grantedWorkspaces && {
        workspaces: { list: grantedWorkspaces, open: openWorkspace, allowChanges }
      })
    });
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true
    });

    // Headers set on the reply (for example CORS) aren't sent after a hijack, so copy them.
    for (const [name, value] of Object.entries(reply.getHeaders())) {
      if (value !== undefined) reply.raw.setHeader(name, value);
    }

    const calls = new Map(getToolCalls(request.body).map((call) => [call.id, call]));
    const startedAt = new Date();
    const sendResponse = transport.send.bind(transport);

    const captureCall = async (call: ToolCall, errorType?: string) => {
      const duration = Date.now() - startedAt.getTime();
      // The input can be any text, so only a workspace of this connection counts.
      const callWorkspaceID =
        workspaceID ?? grantedWorkspaces?.find(({ id }) => id === call.arguments.workspace)?.id;
      const agentNotes = callWorkspaceID ? await readsAgentNotes(call, callWorkspaceID) : false;

      capture("$mcp_tool_call", {
        userID: identity.type === "key" ? undefined : identity.user.id,
        workspaceID: callWorkspaceID,
        timestamp: startedAt,
        properties: {
          $mcp_source: "posthog_mcp_analytics",
          $mcp_server_name: "andesine",
          $mcp_tool_name: call.name,
          $mcp_resource_name: call.name,
          $mcp_is_error: errorType !== undefined,
          $mcp_duration_ms: duration,
          $mcp_client_name: identity.type === "key" ? undefined : identity.client?.name,
          $mcp_client_user_agent: request.headers["user-agent"]?.slice(0, 256),
          $mcp_vendor_client:
            String(request.headers["x-anthropic-client"] ?? "").slice(0, 256) || undefined,
          $session_id: `ses_${randomUUID()}`,
          credential: identity.type,
          $mcp_error_type: errorType,
          ...(agentNotes && { agent_notes: true })
        }
      });
    };

    if (analyticsEnabled) {
      transport.send = (message, sendOptions) => {
        const response = message as ToolResponse;
        const call = calls.get(response.id);

        if (call) {
          calls.delete(call.id);
          void captureCall(call, getToolErrorType(response));
        }

        return sendResponse(message, sendOptions);
      };
    }

    reply.hijack();
    reply.raw.on("close", () => {
      const clientLeft = !reply.raw.writableFinished;

      void transport.close();
      void server.close();

      if (analyticsEnabled && clientLeft) {
        for (const call of calls.values()) void captureCall(call, "disconnected");
      }
    });

    await server.connect(transport);
    await transport.handleRequest(request.raw, reply.raw, request.body);
  };

  app.post<{ Params: MCPRouteParams }>("/mcp", handlePost);
  app.post<{ Params: MCPRouteParams }>("/mcp/:workspaceID", handlePost);
  // Protected resource metadata (RFC 9728) for the fixed MCP URL and each workspace's URL.
  app.get<{ Params: MCPRouteParams }>(
    "/.well-known/oauth-protected-resource/mcp/:workspaceID?",
    (request, reply) => {
      const { workspaceID } = request.params;

      return reply.send({
        resource: getMCPResource(options.publicURL, workspaceID),
        resource_name: "Andesine",
        authorization_servers: [`${options.publicURL}/auth`],
        scopes_supported: MCP_SCOPES,
        bearer_methods_supported: ["header"]
      });
    }
  );
  app.get("/.well-known/openai-apps-challenge", (_request, reply) => {
    if (!options.openAIChallenge) return reply.status(404).send();

    return reply.type("text/plain").send(options.openAIChallenge);
  });
  app.get("/.well-known/glama.json", (_request, reply) => {
    if (!options.glamaClaim) return reply.status(404).send();

    return reply.send({
      $schema: "https://glama.ai/mcp/schemas/connector.json",
      claim: options.glamaClaim
    });
  });
  // Stateless: no server-sent event streams or sessions to end.
  app.route({
    method: ["GET", "DELETE"],
    url: "/mcp/:workspaceID?",
    handler: (_request, reply) => sendError(reply.header("Allow", "POST"), 405, "Use POST")
  });
};

export { createInjectFetch, isMCPRequest, mcpPlugin };
