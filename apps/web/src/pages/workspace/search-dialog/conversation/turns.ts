import type { AssistantChange, AssistantMessage } from "@andesine/contracts/entities";

interface Turn {
  id: string;
  request: AssistantMessage;
  answer: AssistantMessage;
}
interface StepNode {
  label: string;
  targets: string[];
  change?: AssistantChange;
}

const HIDDEN_LABEL = "Working";
const PAST_VERBS: Record<string, string> = {
  Commenting: "Commented",
  Creating: "Created",
  Editing: "Edited",
  Looking: "Looked",
  Moving: "Moved",
  Reading: "Read",
  Resolving: "Resolved",
  Searching: "Searched",
  Suggesting: "Suggested",
  Using: "Used",
  Writing: "Wrote"
};
const TARGET_UNITS: Record<string, [string, string]> = {
  Creating: ["item", "items"],
  Editing: ["entry", "entries"],
  Moving: ["item", "items"],
  Reading: ["entry", "entries"],
  Writing: ["entry", "entries"]
};
const CHANGE_LABELS = ["Creating", "Editing", "Writing", "Moving"];

const getTurns = (messages: AssistantMessage[]): Turn[] => {
  return messages.flatMap((answer, index) => {
    const request = messages[index - 1];

    if (answer.role !== "assistant" || request?.role !== "user") return [];

    return [{ id: request.id, request, answer }];
  });
};
const createPendingTurn = (content: string): Turn => {
  const message = {
    id: "pending",
    conversationID: "",
    context: null,
    steps: [],
    title: null,
    changes: [],
    proposal: null,
    createdAt: new Date().toISOString(),
    finishedAt: null
  };

  return {
    id: message.id,
    request: { ...message, role: "user", content, state: "done" },
    answer: { ...message, role: "assistant", content: "", state: "running" }
  };
};
const getStepNodes = (
  { steps, changes }: Pick<AssistantMessage, "steps" | "changes">,
  getName: (id: string) => string | undefined
): StepNode[] => {
  const nodes: StepNode[] = [];

  for (const step of steps) {
    const [label, ...rest] = step.split(": ");
    const target = rest.join(": ");
    const last = nodes.at(-1);
    const change = CHANGE_LABELS.includes(label)
      ? changes.find(({ id }) => id === target || getName(id) === target)
      : undefined;

    if (label === HIDDEN_LABEL) continue;

    if (change) {
      if (!nodes.some((node) => node.change === change)) nodes.push({ label, targets: [], change });
    } else if (last && !last.change && last.label === label) {
      if (target && !last.targets.includes(target)) last.targets.push(target);
    } else {
      nodes.push({ label, targets: target ? [target] : [] });
    }
  }

  const otherChanges = changes.filter((change) => !nodes.some((node) => node.change === change));

  return [...nodes, ...otherChanges.map((change) => ({ label: "", targets: [], change }))];
};
const getCreatedItems = ({ changes }: Pick<AssistantMessage, "changes">): AssistantChange[] => {
  return changes.filter(({ tool, versionID }) => !versionID && tool !== "move");
};
const getStepText = ({ label, targets }: StepNode, isDone: boolean): string => {
  const { length } = targets;
  const [verb, ...rest] = label.split(" ");
  const text = isDone ? [PAST_VERBS[verb] ?? verb, ...rest].join(" ") : label;
  const units = TARGET_UNITS[label];

  return units && length ? `${text} ${length} ${units[length === 1 ? 0 : 1]}` : text;
};

export { createPendingTurn, getCreatedItems, getStepNodes, getStepText, getTurns };
export type { StepNode, Turn };
