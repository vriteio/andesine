import { type ContentSchemaIssue } from "@andesine/contracts/schema";
import { commonErrors } from "@andesine/contracts/api/errors";
import { validateORPCError } from "@orpc/contract";
import { withErrorHints } from "#backend/lib/transport/error";
import { generateOpenAPI } from "@andesine/contracts/openapi";
import { config } from "#backend/lib/config";
import { consumeRateLimit, RATE_LIMITS } from "#backend/lib/security";
import { getClientIP } from "#backend/lib/transport/origin";
import { Auth } from "#backend/services/auth";
import { OpenAPIHandler } from "@orpc/openapi/fastify";
import { onError, ORPCError, ValidationError } from "@orpc/server";
import { RPCHandler } from "@orpc/server/fastify";
import { RequestHeadersPlugin, ResponseHeadersPlugin } from "@orpc/server/plugins";
import type { StandardHandleResult } from "@orpc/server/standard";
import { experimental_ZodSmartCoercionPlugin } from "@orpc/zod/zod4";
import { toStandardBody } from "@orpc/standard-server-node";
import { type FastifyPluginAsync, type FastifyReply, type FastifyRequest } from "fastify";
import type { IncomingMessage } from "node:http";
import { Readable } from "node:stream";
import { router } from "./routes";
import { apiContract } from "./implement";

/** Stops proxies from buffering streams. */
const withStreamHeaders = async (options: {
  next(): Promise<StandardHandleResult>;
}): Promise<StandardHandleResult> => {
  const result = await options.next();
  const body = result.matched ? result.response.body : undefined;
  const isStream = typeof body === "object" && body !== null && Symbol.asyncIterator in body;

  if (!result.matched || !isStream) return result;

  return {
    ...result,
    response: {
      ...result.response,
      headers: {
        ...result.response.headers,
        "cache-control": "private, no-store, no-transform",
        "x-accel-buffering": "no"
      }
    }
  };
};

const routerPlugin: FastifyPluginAsync = async (app) => {
  const method = ["GET", "HEAD", "PUT", "POST", "DELETE", "PATCH"];
  const limitInviteAcceptance = async (req: FastifyRequest, reply: FastifyReply) => {
    const pathname = req.url.split("?")[0];
    const isInvite =
      pathname === "/memberships/accept" || pathname === "/rpc/memberships/acceptInvite";

    // For the share join limit; on every path, as routing ignores a trailing slash.
    req.headers["x-client-ip"] = getClientIP(req);

    if (!isInvite) return;

    const limit = await consumeRateLimit({
      scope: "invite-acceptance",
      key: getClientIP(req),
      limit: RATE_LIMITS.inviteAcceptance
    });

    if (!limit.allowed) {
      return reply
        .status(429)
        .header("Retry-After", limit.retryAfter)
        .send({ error: "Too many invite attempts. Please try again later." });
    }
  };
  // Never log values: request options hold credentials and validation errors hold the input.
  const logORPCError = (error: unknown, pathname: string) => {
    const group = /^\/(?:rpc\/)?(webhooks|extensions)(?:\/|$)/.exec(pathname)?.[1];
    const code = error instanceof ORPCError ? error.code : "INTERNAL_SERVER_ERROR";

    // Webhook and extension inputs can contain credentials, session tokens, or secrets.
    if (group) {
      console.error(`${group === "webhooks" ? "Webhook" : "Extension"} request failed`, { code });
      return;
    }

    if (!(error instanceof ORPCError)) {
      console.error(error, { pathname });
      return;
    }

    const cause = (error as { cause?: unknown }).cause;

    if (cause instanceof ValidationError) {
      const issues = cause.issues.map(({ path, message }) => ({ path, message }));

      console.error(error.message, { pathname, code, issues });
      return;
    }

    if (code === "CONTENT_SCHEMA_INVALID") {
      // The messages have field names.
      const issues = (error.data as { issues: ContentSchemaIssue[] }).issues.map((issue) => ({
        code: issue.code,
        path: issue.path
      }));

      console.error(error.message, { pathname, code, issues });

      return;
    }

    console.error(error.message, { pathname, code, cause });
  };
  const openAPIHandler = new OpenAPIHandler(router, {
    plugins: [
      new RequestHeadersPlugin(),
      new ResponseHeadersPlugin(),
      new experimental_ZodSmartCoercionPlugin()
    ],
    interceptors: [
      withStreamHeaders,
      onError((error, options) => {
        logORPCError(error, options.request.url.pathname);
        throw withErrorHints(error);
      })
    ]
  });
  const rpcHandler = new RPCHandler(router, {
    plugins: [new RequestHeadersPlugin(), new ResponseHeadersPlugin()],
    interceptors: [
      withStreamHeaders,
      onError((error, options) => {
        logORPCError(error, options.request.url.pathname);
      })
    ]
  });
  const openAPIDocument = await generateOpenAPI(apiContract, config.PUBLIC_API_URL);

  app.removeAllContentTypeParsers();
  // Authenticate multipart requests before Fastify buffers files. ORPC checks entry access later.
  app.addHook("onRequest", async (request, reply) => {
    const contentType = request.headers["content-type"]?.split(";", 1)[0].trim().toLowerCase();
    const headers = new Headers();

    if (contentType !== "multipart/form-data") return;

    for (const [name, value] of Object.entries(request.headers)) {
      if (value !== undefined) {
        headers.set(name, Array.isArray(value) ? value.join(", ") : value);
      }
    }
    reply.header("Cache-Control", "private, no-store");

    try {
      const auth = await Auth.getSessionData({ headers });

      // Visitors can't upload, so they don't use up the workspace's limit.
      if (auth.type === "visitor") throw new ORPCError("FORBIDDEN");

      const limit = await consumeRateLimit({
        scope: "asset-upload",
        key: auth.workspaceID,
        limit: { max: 30, window: 60 }
      });

      if (!limit.allowed) {
        reply.header("Retry-After", limit.retryAfter);

        throw new ORPCError("TOO_MANY_REQUESTS", {
          data: {
            limit: "rate",
            retryAfterSeconds: limit.retryAfter,
            hints: ["Wait at least retryAfterSeconds before trying again."]
          },
          message: "Too many image uploads; try again shortly"
        });
      }
    } catch (error) {
      if (!(error instanceof ORPCError)) throw error;

      const apiError = await validateORPCError(commonErrors, withErrorHints(error) as typeof error);

      return reply.status(apiError.status).send(apiError.toJSON());
    }
  });
  app.addContentTypeParser(
    "multipart/form-data",
    // Allow multipart headers and fields in addition to the file's separate schema limit.
    { parseAs: "buffer", bodyLimit: config.ASSET_MAX_UPLOAD_BYTES + 64 * 1024 },
    async (request: FastifyRequest, body: Buffer) => {
      const response = new Response(new Uint8Array(body), {
        headers: { "Content-Type": request.headers["content-type"]! }
      });

      try {
        return await response.formData();
      } catch {
        throw Object.assign(new Error("Invalid multipart body"), { statusCode: 400 });
      }
    }
  );
  // Buffer the body with a limit; oRPC reads raw streams without one.
  // shortcut: one cap for every API route; bulk writes (100 items) and 5 MiB extension artifacts
  // exceed the 1 MiB server default, so give large routes their own limit if this is too loose.
  app.addContentTypeParser(
    "*",
    { parseAs: "buffer", bodyLimit: 16 * 1024 * 1024 },
    async (request: FastifyRequest, body: Buffer) => {
      const stream = Object.assign(Readable.from([body]), { headers: request.headers });

      return toStandardBody(stream as unknown as IncomingMessage);
    }
  );
  app.get("/openapi.json", async (_request, reply) => {
    return reply.send(openAPIDocument);
  });
  app.route({
    url: "/rpc/*",
    method,
    preHandler: limitInviteAcceptance,
    handler: async (req, reply) => {
      const { matched } = await rpcHandler.handle(req, reply, {
        prefix: "/rpc",
        context: {} // Provide initial context if needed
      });

      if (!matched) {
        reply.status(404).send("Not found");
      }
    }
  });
  app.route({
    url: "/*",
    method,
    preHandler: limitInviteAcceptance,
    handler: async (req, reply) => {
      const { matched } = await openAPIHandler.handle(req, reply, {
        prefix: "/",
        context: {} // Provide initial context if needed
      });

      if (!matched) {
        reply.status(404).send("Not found");
      }
    }
  });
};

export { router, routerPlugin };
