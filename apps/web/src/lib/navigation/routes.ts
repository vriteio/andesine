import {
  Navigate,
  type Params,
  type SearchParams,
  type RouteDefinition,
  useCurrentMatches,
  useLocation,
  useParams
} from "@solidjs/router";
import { type Accessor, createMemo, lazy } from "solid-js";
import { type ExtensionIconSource } from "#web/components/extensions/extension-icon";
import { findExtensionPage, getExtensionPagePath } from "#web/lib/extensions";
import { useRouteEntityName } from "./route-entity";
import { useRouteExtension } from "./route-extension";
import {
  connectedAppsQuery,
  extensionCatalogQuery,
  extensionsQuery,
  groupAccessQuery,
  historyQuery,
  membershipAccessQuery,
  notificationSettingsQuery,
  passkeysQuery,
  publishingChannelsWithUsageQuery,
  sharingPolicyQuery,
  subscriptionQuery,
  usageQuery,
  webhooksQuery
} from "#web/lib/data";

import CollectionPage from "../../pages/workspace/collection/page";
import SettingsLayout from "../../pages/workspace/settings/layout";
import PersonalSettingsPage from "../../pages/workspace/settings/personal/page";
import WorkspaceSettingsPage from "../../pages/workspace/settings/workspace/page";
import PublishingSettingsPage from "../../pages/workspace/settings/publishing/page";
import { GroupsSection } from "../../pages/workspace/settings/people/groups-section";
import { GuestsSection } from "../../pages/workspace/settings/people/guests-section";
import { MembersSection } from "../../pages/workspace/settings/people/members-section";
import { RolesSection } from "../../pages/workspace/settings/people/roles-section";
import SharingSettingsPage from "../../pages/workspace/settings/sharing/page";
import InviteSettingsPage from "../../pages/workspace/settings/invite/page";
import RoleSettingsPage from "../../pages/workspace/settings/role/page";
import GroupSettingsPage from "../../pages/workspace/settings/group/page";
import GuestSettingsPage from "../../pages/workspace/settings/guest/page";
import MemberSettingsPage from "../../pages/workspace/settings/member/page";
import BillingSettingsPage from "../../pages/workspace/settings/billing/page";
import APISettingsPage from "../../pages/workspace/settings/api/page";
import KeySettingsPage from "../../pages/workspace/settings/key/page";
import WebhookSettingsPage from "../../pages/workspace/settings/webhook/page";
import WebhookEventsPage from "../../pages/workspace/settings/webhook-events/page";
import ExtensionsSettingsPage from "../../pages/workspace/settings/extensions/page";
import ExtensionPage from "../../pages/workspace/settings/extension/page";
import ExtensionSettingsPage from "../../pages/workspace/settings/extension-settings/page";
import ExtensionInstallPage from "../../pages/workspace/settings/extension-install/page";
import ExtensionWebhookEventsPage from "../../pages/workspace/settings/extension-webhook-events/page";

const AuthLayout = lazy(() => import("../../pages/auth/layout"));
const DevicePage = lazy(() => import("../../pages/auth/device/page"));
const ConnectPage = lazy(() => import("../../pages/auth/connect/page"));
const EmailPage = lazy(() => import("../../pages/auth/email/page"));
const SignInPage = lazy(() => import("../../pages/auth/sign-in/page"));
const SignUpPage = lazy(() => import("../../pages/auth/sign-up/page"));
const WelcomePage = lazy(() => import("../../pages/auth/welcome/page"));
const InvitePage = lazy(() => import("../../pages/invite/page"));
const SharePage = lazy(() => import("../../pages/share/page"));
const UnsubscribePage = lazy(() => import("../../pages/unsubscribe/page"));
const NewWorkspacePage = lazy(() => import("../../pages/new-workspace/page"));
const WorkspaceLayout = lazy(() => import("../../pages/workspace/layout"));
const EntryPage = lazy(() => import("../../pages/workspace/entry/page"));
const SchemaPage = lazy(() => import("../../pages/workspace/schema/page"));
const ExtensionPagePage = lazy(() => import("../../pages/workspace/extension/page"));

interface RouteData {
  title: string;
  /** Shown at the top-left of the settings header. */
  extensionIcon?: ExtensionIconSource;
  /** Data the page names, e.g. its extension, loads in the browser; a spinner shows meanwhile. */
  loading?: boolean;
  breadcrumbs: Array<{
    label: string;
    path?: string;
  }>;
}
/** Loaded data that route titles and breadcrumbs name. */
interface RouteContext {
  extension: (ExtensionIconSource & { displayName: string }) | null;
  entityName: string | null;
}

const settingsPage = (title: string, path: string) => (): RouteData => ({
  title,
  breadcrumbs: [{ label: "Settings" }, { label: title, path }]
});
const personPage =
  (kind: "member" | "guest") =>
  (params: Params, _query: SearchParams, { entityName }: RouteContext): RouteData => {
    const kindLabel = kind === "member" ? "Member" : "Guest";
    const label = entityName ?? kindLabel;

    return {
      title: label,
      breadcrumbs: [
        { label: "Settings" },
        { label: `${kindLabel}s`, path: `/settings/${kind}s` },
        { label, path: `/settings/${kind}/${params.membershipID}` }
      ]
    };
  };
const entityPage =
  (kind: "group" | "role") =>
  (params: Params, _query: SearchParams, { entityName }: RouteContext): RouteData => {
    const id = params[`${kind}ID`];
    const label = id ? (entityName ?? `Edit ${kind}`) : `Create ${kind}`;

    return {
      title: label,
      breadcrumbs: [
        { label: "Settings" },
        { label: kind === "group" ? "Groups" : "Roles", path: `/settings/${kind}s` },
        { label, path: `/settings/${kind}/${id || ""}` }
      ]
    };
  };
const routesData: Record<
  string,
  (params: Params, query: SearchParams, context: RouteContext) => RouteData
> = {
  "/:workspaceID/settings/personal": settingsPage("Personal", "/settings/personal"),
  "/:workspaceID/settings/workspace": settingsPage("General", "/settings/workspace"),
  "/:workspaceID/settings/publishing": settingsPage("Publishing", "/settings/publishing"),
  "/:workspaceID/settings/members": settingsPage("Members", "/settings/members"),
  "/:workspaceID/settings/guests": settingsPage("Guests", "/settings/guests"),
  "/:workspaceID/settings/groups": settingsPage("Groups", "/settings/groups"),
  "/:workspaceID/settings/roles": settingsPage("Roles", "/settings/roles"),
  "/:workspaceID/settings/sharing": settingsPage("Sharing", "/settings/sharing"),
  "/:workspaceID/settings/invite": (_params, query) => ({
    title: `Invite ${query.kind === "guest" ? "guest" : "member"}${query.type === "bulk" ? "s" : ""}`,
    breadcrumbs: [
      { label: "Settings" },
      query.kind === "guest"
        ? { label: "Guests", path: "/settings/guests" }
        : { label: "Members", path: "/settings/members" },
      { label: "Invite", path: "/settings/invite" }
    ]
  }),
  "/:workspaceID/settings/role/:roleID?": entityPage("role"),
  "/:workspaceID/settings/member/:membershipID": personPage("member"),
  "/:workspaceID/settings/guest/:membershipID": personPage("guest"),
  "/:workspaceID/settings/group/:groupID?": entityPage("group"),
  "/:workspaceID/settings/billing": settingsPage("Billing", "/settings/billing"),
  "/:workspaceID/settings/api": settingsPage("API", "/settings/api"),
  "/:workspaceID/settings/key/:keyID?": (params, query) => {
    const kind = query.kind === "publishable" ? "publishable" : "secret";
    const label = `${params.keyID ? "Edit" : "Create"} ${kind} key`;

    return {
      title: label,
      breadcrumbs: [
        { label: "Settings" },
        { label: "API", path: "/settings/api" },
        { label, path: `/settings/key/${params.keyID || ""}?kind=${kind}` }
      ]
    };
  },
  "/:workspaceID/settings/webhook/:webhookID?": (params) => ({
    title: params.webhookID ? "Edit webhook" : "Create webhook",
    breadcrumbs: [
      { label: "Settings" },
      { label: "API", path: "/settings/api" },
      {
        label: params.webhookID ? "Edit webhook" : "Create webhook",
        path: `/settings/webhook/${params.webhookID || ""}`
      }
    ]
  }),
  "/:workspaceID/settings/extensions": settingsPage("Extensions", "/settings/extensions"),
  "/:workspaceID/extensions/:extensionID/:pageID": (params, query, { extension }) => {
    const found = findExtensionPage(params.extensionID ?? "", params.pageID ?? "");
    const page = found?.page;
    const parent = page?.parent && found?.extension.pages.find(({ id }) => id === page.parent);
    // Breadcrumb paths are relative to the workspace; the parent gets the same context.
    const parentPath =
      parent &&
      getExtensionPagePath(params.workspaceID ?? "", params.extensionID ?? "", parent, {
        collectionID: query.collectionID as string | undefined,
        entryID: query.entryID as string | undefined
      })?.slice(`/${params.workspaceID}`.length);

    return {
      title: page?.name ?? "Extension",
      extensionIcon: extension ?? undefined,
      loading: !extension,
      breadcrumbs: [
        { label: extension?.displayName ?? "Extension" },
        ...(parent ? [{ label: parent.name, path: parentPath || undefined }] : []),
        { label: page?.name ?? "Page" }
      ]
    };
  },
  "/:workspaceID/settings/extension/:extensionID": (params, _query, { extension }) => ({
    title: extension?.displayName ?? "Extension",
    extensionIcon: extension ?? undefined,
    loading: !extension,
    breadcrumbs: [
      { label: "Settings" },
      { label: "Extensions", path: "/settings/extensions" },
      {
        label: extension?.displayName ?? "Extension",
        path: `/settings/extension/${params.extensionID}`
      }
    ]
  }),
  "/:workspaceID/settings/extension/:extensionID/settings": (params, _query, { extension }) => ({
    title: extension ? `${extension.displayName} settings` : "Extension settings",
    extensionIcon: extension ?? undefined,
    loading: !extension,
    breadcrumbs: [
      { label: "Settings" },
      { label: "Extensions", path: "/settings/extensions" },
      {
        label: extension?.displayName ?? "Extension",
        path: `/settings/extension/${params.extensionID}`
      },
      { label: "Settings", path: `/settings/extension/${params.extensionID}/settings` }
    ]
  }),
  "/:workspaceID/settings/extension/:extensionID/webhook/:webhookID/events": (
    params,
    _query,
    { extension }
  ) => ({
    title: "Webhook events",
    breadcrumbs: [
      { label: "Settings" },
      { label: "Extensions", path: "/settings/extensions" },
      {
        label: extension?.displayName ?? "Extension",
        path: `/settings/extension/${params.extensionID}`
      },
      {
        label: "Webhook events",
        path: `/settings/extension/${params.extensionID}/webhook/${params.webhookID}/events`
      }
    ]
  }),
  "/:workspaceID/settings/extension-install/:scope/:name": (params) => ({
    title: "Install extension",
    breadcrumbs: [
      { label: "Settings" },
      { label: "Extensions", path: "/settings/extensions" },
      {
        label: "Install extension",
        path: `/settings/extension-install/${params.scope}/${params.name}`
      }
    ]
  }),
  "/:workspaceID/settings/webhook/:webhookID/events": (params) => ({
    title: "Webhook events",
    breadcrumbs: [
      { label: "Settings" },
      { label: "API", path: "/settings/api" },
      { label: "Webhook events", path: `/settings/webhook/${params.webhookID}/events` }
    ]
  })
};
const routes: RouteDefinition[] = [
  {
    path: "/auth",
    component: AuthLayout,
    children: [
      { path: "/sign-in", component: SignInPage },
      { path: "/sign-up", component: SignUpPage },
      { path: "/welcome", component: WelcomePage },
      { path: "/email", component: EmailPage },
      { path: "/device", component: DevicePage },
      { path: "/connect", component: ConnectPage }
    ]
  },
  { path: "/invite", component: InvitePage },
  { path: "/share/:code", component: SharePage },
  { path: "/notifications/unsubscribe", component: UnsubscribePage },
  { path: "/new-workspace", component: NewWorkspacePage },
  {
    path: "/:workspaceID",
    component: WorkspaceLayout,
    children: [
      {
        path: "/settings",
        component: SettingsLayout,
        children: [
          {
            path: "/",
            // A component, not a throwing `preload`: the server render fails on a thrown redirect.
            component: () => Navigate({ href: `/${useParams().workspaceID}/settings/personal` })
          },
          {
            path: "/personal",
            component: PersonalSettingsPage,
            preload: () => [passkeysQuery(), connectedAppsQuery()]
          },
          {
            path: "/workspace",
            component: WorkspaceSettingsPage,
            preload: () => notificationSettingsQuery()
          },
          {
            path: "/publishing",
            component: PublishingSettingsPage,
            preload: () => publishingChannelsWithUsageQuery()
          },
          { path: "/members", component: MembersSection },
          { path: "/guests", component: GuestsSection },
          { path: "/groups", component: GroupsSection },
          { path: "/roles", component: RolesSection },
          {
            path: "/sharing",
            component: SharingSettingsPage,
            preload: () => sharingPolicyQuery()
          },
          {
            path: "/invite",
            component: InviteSettingsPage
          },
          {
            path: "/role/:roleID?",
            component: RoleSettingsPage
          },
          {
            path: "/group/:groupID?",
            component: GroupSettingsPage,
            preload: ({ params }) => params.groupID && groupAccessQuery(params.groupID)
          },
          {
            path: "/guest/:membershipID",
            component: GuestSettingsPage,
            preload: ({ params }) => membershipAccessQuery(params.membershipID!)
          },
          {
            path: "/member/:membershipID",
            component: MemberSettingsPage,
            preload: ({ params }) => membershipAccessQuery(params.membershipID!)
          },
          {
            path: "/billing",
            component: BillingSettingsPage,
            preload: () => [subscriptionQuery(), usageQuery(), historyQuery()]
          },
          {
            path: "/api",
            component: APISettingsPage,
            preload: ({ params }) => webhooksQuery(params.workspaceID || "")
          },
          {
            path: "/key/:keyID?",
            component: KeySettingsPage
          },
          {
            path: "/extensions",
            component: ExtensionsSettingsPage,
            preload: ({ params }) => {
              const workspaceID = params.workspaceID || "";

              return [extensionsQuery(workspaceID), extensionCatalogQuery(workspaceID)];
            }
          },
          {
            path: "/extension/:extensionID/webhook/:webhookID/events",
            component: ExtensionWebhookEventsPage
          },
          {
            path: "/extension/:extensionID/settings",
            component: ExtensionSettingsPage
          },
          {
            path: "/extension/:extensionID",
            component: ExtensionPage
          },
          {
            path: "/extension-install/:scope/:name",
            component: ExtensionInstallPage
          },
          {
            path: "/webhook/:webhookID/events",
            component: WebhookEventsPage
          },
          {
            path: "/webhook/:webhookID?",
            component: WebhookSettingsPage
          }
        ]
      },
      { path: "/", component: EntryPage },
      { path: "/extensions/:extensionID/:pageID", component: ExtensionPagePage },
      {
        path: "/:slug",
        matchFilters: { slug: /^ent_/ },
        component: EntryPage
      },
      {
        path: "/:slug",
        matchFilters: { slug: /^coll_/ },
        component: CollectionPage
      },
      {
        path: "/:slug",
        matchFilters: { slug: /^sch_/ },
        component: SchemaPage
      }
    ]
  }
];

/** Data such as an extension's or entity's name fills in after hydration. */
const useRouteData = (): Accessor<RouteData | null> => {
  const params = useParams();
  const location = useLocation();
  const currentMatches = useCurrentMatches();
  const extension = useRouteExtension();
  const entityName = useRouteEntityName();
  const routeData = createMemo(() => {
    const matches = currentMatches();
    const context: RouteContext = { extension: extension(), entityName: entityName() };

    for (const match of matches) {
      const routeData = routesData[match.route.pattern];

      if (routeData) {
        return routeData(params, location.query, context);
      }
    }

    const segments = location.pathname.split("/").filter(Boolean);
    const settingsIndex = segments.indexOf("settings");
    const settingsRoute = segments[settingsIndex + 1];
    const optionalRoutePatterns: Record<string, string> = {
      group: "/:workspaceID/settings/group/:groupID?",
      key: "/:workspaceID/settings/key/:keyID?",
      role: "/:workspaceID/settings/role/:roleID?",
      webhook: "/:workspaceID/settings/webhook/:webhookID?"
    };
    const optionalRouteData = settingsRoute
      ? routesData[optionalRoutePatterns[settingsRoute]]
      : null;

    if (optionalRouteData) return optionalRouteData(params, location.query, context);

    return null;
  });

  return routeData;
};

export { routes, useRouteData };
