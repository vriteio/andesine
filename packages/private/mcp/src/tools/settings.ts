import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import * as z from "zod";
import { runTool, type ToolContext } from "../context";

interface SettingsPage {
  path: string;
  docs: string;
  text: string;
}

const DOCS_URL = "https://andesine.app/docs";
const SETTINGS_PAGES = {
  "api": {
    path: "api",
    docs: "developers/api-overview",
    text: "See, change and remove the existing keys and webhooks."
  },
  "new-api-key": {
    path: "key?kind=secret",
    docs: "developers/api-overview",
    text: "Create a secret key for the API, SDK or CLI."
  },
  "new-publishable-key": {
    path: "key?kind=publishable",
    docs: "developers/api-overview",
    text: "Create a key that a website can show in its code, limited to published content."
  },
  "new-webhook": {
    path: "webhook",
    docs: "developers/webhooks",
    text: "Create a webhook and get its signing secret."
  },
  "members": {
    path: "members",
    docs: "workspace-administration/members-and-invitations",
    text: "Invite people, change their roles and remove them."
  },
  "roles": {
    path: "roles",
    docs: "workspace-administration/roles-and-permissions",
    text: "Create roles and set what they allow."
  },
  "publishing": {
    path: "publishing",
    docs: "publishing/publishing-and-channels",
    text: "Create, rename and remove publishing channels."
  },
  "sharing": {
    path: "sharing",
    docs: "workspace-administration/sharing",
    text: "See all shared entries, and set the rules for links and email shares."
  },
  "connected-apps": {
    path: "personal",
    docs: "ai-agents/connect-an-ai-app",
    text: "See and disconnect the AI apps that use your account."
  }
} satisfies Record<string, SettingsPage>;
const pageNames = Object.keys(SETTINGS_PAGES) as Array<keyof typeof SETTINGS_PAGES>;

const registerGetSettingsPage = (server: McpServer, context: ToolContext) => {
  server.registerTool(
    "get_settings_page",
    {
      title: "Get a settings page",
      description:
        "Returns the address of a workspace settings page and of its docs, for what no tool can do: API keys, webhooks, members, roles, publishing channels, sharing rules and connected apps. Give the person the link, and let them do it there. Never ask for a key or a signing secret in the chat.",
      inputSchema: { page: z.enum(pageNames) },
      annotations: {
        title: "Get a settings page",
        readOnlyHint: true,
        destructiveHint: false,
        openWorldHint: false
      }
    },
    runTool(async ({ page }) => {
      const { path, docs, text } = SETTINGS_PAGES[page];

      return {
        url: `${context.appURL}/${context.workspaceID}/settings/${path}`,
        docs: `${DOCS_URL}/${docs}/`,
        text
      };
    })
  );
};

const settingsTools = { get_settings_page: registerGetSettingsPage };

export { settingsTools };
