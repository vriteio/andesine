import { PostHog } from "posthog-node";
import { config } from "#backend/lib/config";
import { getUserAuthorization, type SessionData } from "#backend/lib/policy";

interface CaptureInput {
  userID?: string;
  workspaceID?: string;
  timestamp?: Date;
  properties?: AnalyticsProperties;
  personProperties?: AnalyticsProperties;
  /** Set only when the person has no value yet. */
  personPropertiesOnce?: AnalyticsProperties;
}

interface ModelUsage {
  inputTokens?: number;
  outputTokens?: number;
  cacheReadTokens?: number;
  /** In USD. */
  cost?: number;
}
interface ModelContent {
  input: unknown;
  output: unknown;
  tools?: unknown;
}
interface ModelCall {
  userID?: string;
  workspaceID: string;
  traceID: string;
  sessionID?: string;
  model: string;
  trigger: string;
  usage?: ModelUsage;
  /** Only for the assistant's calls. */
  content?: ModelContent;
  /** In seconds. */
  latency?: number;
  isError?: boolean;
  properties?: AnalyticsProperties;
}

type AnalyticsProperties = Record<string, string | number | boolean | null | undefined>;

const SHUTDOWN_TIMEOUT_MS = 3000;
const DELETE_TIMEOUT_MS = 30_000;
// Events with prompts are large and stay in memory while PostHog is down.
const MAX_QUEUE_SIZE = 500;

const client =
  config.PUBLIC_POSTHOG_KEY && config.POSTHOG_HOST
    ? new PostHog(config.PUBLIC_POSTHOG_KEY, {
        host: config.POSTHOG_HOST,
        maxQueueSize: MAX_QUEUE_SIZE
      })
    : null;

/** Sends an event for a user, or for the workspace alone (e.g. API keys); never sends content. */
const capture = (event: string, input: CaptureInput): void => {
  const distinctID = input.userID ?? input.workspaceID;

  if (!client || !distinctID) return;

  client.capture({
    distinctId: distinctID,
    event,
    timestamp: input.timestamp,
    properties: {
      ...input.properties,
      ...(input.personProperties && { $set: input.personProperties }),
      ...(input.personPropertiesOnce && { $set_once: input.personPropertiesOnce }),
      ...(!input.userID && { $process_person_profile: false })
    },
    ...(input.workspaceID && { groups: { workspace: input.workspaceID } })
  });
};
const captureModelCall = ({ userID, workspaceID, usage, content, ...call }: ModelCall): void => {
  // Takes larger events than `capture`.
  client?.captureAi({
    distinctId: userID ?? workspaceID,
    event: "$ai_generation",
    groups: { workspace: workspaceID },
    properties: {
      ...call.properties,
      trigger: call.trigger,
      $ai_span_name: call.trigger,
      $ai_trace_id: call.traceID,
      $ai_session_id: call.sessionID ?? null,
      $ai_provider:
        new URL(config.AI_BASE_URL).hostname === "openrouter.ai" ? "openrouter" : "openai",
      $ai_base_url: config.AI_BASE_URL,
      $ai_model: call.model,
      $ai_input_tokens: usage?.inputTokens,
      $ai_output_tokens: usage?.outputTokens,
      $ai_cache_read_input_tokens: usage?.cacheReadTokens,
      $ai_latency: call.latency,
      $ai_is_error: call.isError,
      $ai_input: content?.input,
      $ai_output_choices: content?.output,
      $ai_tools: content?.tools,
      ...(usage?.cost !== undefined && {
        $ai_total_cost_usd: usage.cost,
        $ai_cost_passthrough: true
      }),
      ...(!userID && { $process_person_profile: false })
    }
  });
};
const trackEvent = (event: string, auth: SessionData, properties?: AnalyticsProperties): void => {
  if (auth.assistant) return;

  capture(event, {
    userID: getUserAuthorization(auth)?.userID || undefined,
    workspaceID: auth.workspaceID || undefined,
    properties: { ...properties, source: auth.type }
  });
};
const deleteAnalyticsPerson = async (userID: string): Promise<void> => {
  const { POSTHOG_API_HOST, POSTHOG_PERSONAL_API_KEY, POSTHOG_PROJECT_ID } = config;

  if (!client || !POSTHOG_API_HOST || !POSTHOG_PERSONAL_API_KEY || !POSTHOG_PROJECT_ID) return;

  // Only events captured before the request are deleted, so queued ones are sent first.
  await client.flush();

  const url = new URL(`/api/projects/${POSTHOG_PROJECT_ID}/persons/bulk_delete/`, POSTHOG_API_HOST);
  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${POSTHOG_PERSONAL_API_KEY}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ distinct_ids: [userID], delete_events: true, delete_recordings: true }),
    signal: AbortSignal.timeout(DELETE_TIMEOUT_MS)
  });

  if (!response.ok) throw new Error(`PostHog person deletion failed: ${response.status}`);
};
const shutdownAnalytics = async (): Promise<void> => {
  await client?.shutdown(SHUTDOWN_TIMEOUT_MS);
};

const analyticsEnabled = client !== null;

export {
  analyticsEnabled,
  capture,
  captureModelCall,
  deleteAnalyticsPerson,
  shutdownAnalytics,
  trackEvent
};
export type { ModelCall, ModelContent };
