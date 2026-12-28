import { useNavigate, useSearchParams } from "@solidjs/router";
import { useWorkspace } from "#web/context/workspace";
import { withWorkspacePanelParams } from "../../panel-navigation";

const useOpenPage = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { workspaceID } = useWorkspace();

  return (path: string) => {
    navigate(withWorkspacePanelParams(`/${workspaceID()}/${path}`, searchParams));
  };
};

export { useOpenPage };
