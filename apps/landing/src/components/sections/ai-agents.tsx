import { Checklist, CodeTabs, type CodeTab } from "../shared/content-blocks";
import type { FAQItem } from "./faq";
import { FramedScreenshot, type ScreenshotImage } from "../shared/screenshot";
import { type Component } from "solid-js";

interface AgentAnswersProps {
  screenshot: ScreenshotImage;
}

interface AgentAppsProps {
  code: CodeTab[];
}

const agentsFaq: FAQItem[] = [
  {
    question: "How do I connect Claude, ChatGPT, or Cursor?",
    answer: "Add the Andesine MCP server and sign in. Any app with MCP support works."
  },
  {
    question: "What can an agent see?",
    answer: "Only what its person can see. Agents use the same roles and restrictions as people."
  },
  {
    question: "Can an agent publish without a review?",
    answer: "Only if its person can publish. Agents can also suggest edits for you to approve."
  },
  {
    question: "Is my content used to train AI models?",
    answer: "No. AI features use the OpenAI API, which does not train on API data."
  },
  {
    question: "How is this different from building my own RAG pipeline?",
    answer:
      "Andesine indexes content as you write and keeps your permissions. Answers come with sources, and you have nothing to sync."
  },
  {
    question: "Do agents need a seat?",
    answer: "No. Their work counts as API calls and AI credits."
  }
];
const AgentAnswers: Component<AgentAnswersProps> = (props) => (
  <>
    <h2 id="ai-answers-title">Ask, and get answers.</h2>
    <p>Search that understands your questions.</p>
    <FramedScreenshot image={props.screenshot} label="Workspace search with matching pages" />
    <Checklist
      items={[
        "Every answer links to the pages it came from.",
        "Find any page in a few keystrokes.",
        "Ask about drafts, or only what's live."
      ]}
    />
  </>
);
const AgentApps: Component<AgentAppsProps> = (props) => (
  <>
    <h2 id="ai-apps-title">Bring your own agent.</h2>
    <p>Connect any AI app through MCP.</p>
    <CodeTabs tabs={props.code} />
    <ul>
      <li>Agents search, update entries, or suggest edits for you to approve.</li>
      <li>An agent sees only what its person can see.</li>
      <li>
        Run the server locally with <code>andesine mcp</code>, or install the Claude Code and Cursor
        plugin.
      </li>
    </ul>
  </>
);

export { agentsFaq, AgentAnswers, AgentApps };
