import { type WorkspaceTemplate } from "@andesine/contracts/entities";
import { createExampleGuide, type ExampleCollection } from "../example-content";
import { createCentralHubTemplate } from "./central-hub";
import { createDocsTemplate } from "./docs";
import { createHeadlessCMSTemplate } from "./headless-cms";
import { createKnowledgeBaseTemplate } from "./knowledge-base";

// Each returns the top-level collections, in order; "guide" is the general guide, for a skip.
const workspaceTemplates: Record<WorkspaceTemplate, (apiURL: string) => ExampleCollection[]> = {
  docs: createDocsTemplate,
  knowledge_base: createKnowledgeBaseTemplate,
  headless_cms: createHeadlessCMSTemplate,
  central_hub: createCentralHubTemplate,
  guide: createExampleGuide
};

export { workspaceTemplates };
