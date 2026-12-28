import { MAX_BROWSER_ACCOUNTS } from "@andesine/contracts/limits";
import { useNavigate } from "@solidjs/router";
import { useNotify } from "#web/context/notifications";
import { useWorkspace } from "#web/context/workspace";
import { appendRedirectTo } from "#web/lib/navigation";
import { useLogOutMutation } from "../../profile-menu";
import { type Command, confirmWith, onlyIf, withGroup } from "./command";

const useAccountCommands = () => {
  const navigate = useNavigate();
  const notify = useNotify();
  const workspace = useWorkspace();
  const logOutMutation = useLogOutMutation(workspace);
  const otherWorkspaces = () => {
    const current = workspace.currentWorkspace();

    return workspace.workspaces().filter(({ id, userID }) => {
      return id !== current?.id || userID !== current.userID;
    });
  };
  // Two accounts can have the same workspace.
  const getOptionID = (id: string, userID: string) => `${id}:${userID}`;
  const switchWorkspace = async (optionID: string) => {
    const target = otherWorkspaces().find(({ id, userID }) => getOptionID(id, userID) === optionID);

    try {
      if (target) await workspace.switchWorkspace(target.id, target.userID);
    } catch (error) {
      console.error(error);
      notify({ type: "error", text: "Failed to switch the workspace" });
    }
  };

  return (): Command[] => {
    const sessions = workspace.sessions();

    return withGroup("Account", [
      ...onlyIf(otherWorkspaces().length, {
        id: "switch_workspace",
        label: "Switch workspace",
        icon: "i-lucide:hexagon",
        searchable: true,
        input: {
          placeholder: "Choose a workspace",
          options: () => {
            return otherWorkspaces().map(({ id, userID, name, logo }) => ({
              id: getOptionID(id, userID),
              label: name,
              icon: "i-lucide:hexagon",
              image: logo,
              hint:
                sessions.length > 1
                  ? sessions.find(({ user }) => user.id === userID)?.user.email
                  : undefined
            }));
          }
        },
        run: switchWorkspace
      }),
      {
        id: "create_workspace",
        label: "Create workspace",
        icon: "i-tabler:hexagon-plus",
        run: () => navigate("/new-workspace")
      },
      ...onlyIf(sessions.length < MAX_BROWSER_ACCOUNTS, {
        id: "add_account",
        label: "Add account",
        icon: "i-lucide:user-plus",
        run: () => navigate(appendRedirectTo("/auth/sign-in", undefined, true))
      }),
      {
        id: "log_out",
        label: "Log out",
        keywords: "sign out",
        icon: "i-lucide:log-out",
        input: confirmWith("Log out of this account?", "i-lucide:log-out"),
        run: () => logOutMutation.mutate()
      }
    ]);
  };
};

export { useAccountCommands };
