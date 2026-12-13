interface ScreenshotDetail {
  icon: string;
  title: string;
  text: string;
}

// What each screenshot shows, for its enlarged view.
const screenshotDetails = {
  workspace: [
    {
      icon: "i-lucide:files",
      title: "Explorer",
      text: "Collections and entries, in any structure."
    },
    {
      icon: "i-lucide:file-diff",
      title: "Suggested edits",
      text: "Apply or reject changes from your team."
    },
    {
      icon: "i-tabler:message",
      title: "Comments",
      text: "Threads for each change, in the side panel."
    }
  ],
  editor: [
    { icon: "i-lucide:plus", title: "Slash menu", text: "Type `/` to add any block." },
    {
      icon: "i-tabler:pyramid",
      title: "Schema",
      text: "Properties and content areas, the same for each entry."
    },
    {
      icon: "i-material-symbols:publish-rounded",
      title: "Publishing",
      text: "Unpublished changes, shown in the top bar."
    }
  ],
  collaboration: [
    {
      icon: "i-tabler:message",
      title: "Comments",
      text: "Threads on any part of the text."
    },
    {
      icon: "i-lucide:file-diff",
      title: "Suggested edits",
      text: "Edits, marked in place for review."
    },
    { icon: "i-lucide:users", title: "Live editing", text: "See teammates type in real time." }
  ],
  schemas: [
    {
      icon: "i-tabler:pyramid",
      title: "Properties",
      text: "Fields like Group and Tags, with their options."
    },
    {
      icon: "i-lucide:toggle-right",
      title: "Validation",
      text: "Required fields and initial values."
    },
    {
      icon: "i-lucide:history",
      title: "Versions",
      text: "Every schema change, kept in the side panel."
    }
  ],
  aiAnswers: [
    {
      icon: "i-material-symbols:magic-button-outline",
      title: "AI answers",
      text: "Answers from your own pages."
    },
    { icon: "i-lucide:link", title: "Sources", text: "Numbered links to each page used." },
    {
      icon: "i-lucide:eye",
      title: "Drafts or live",
      text: "Ask about drafts, or only what's published."
    }
  ],
  search: [
    { icon: "i-tabler:search", title: "Instant search", text: "Results as you type." },
    { icon: "i-lucide:text-quote", title: "Highlights", text: "The matching text of each page." },
    {
      icon: "i-lucide:command",
      title: "Keyboard first",
      text: "Find any page in a few keystrokes."
    }
  ],
  searchFilters: [
    {
      icon: "i-lucide:list-filter-plus",
      title: "Property filters",
      text: "Filter by any property of your entries."
    },
    {
      icon: "i-lucide:list-checks",
      title: "Property types",
      text: "Text, numbers, checkboxes, and dates."
    },
    {
      icon: "i-material-symbols:magic-button-outline",
      title: "AI answers",
      text: "Ask a question from the same search."
    }
  ],
  githubSync: [
    {
      icon: "i-mdi:github",
      title: "GitHub Sync",
      text: "A collection synced with a repo and branch."
    },
    {
      icon: "i-lucide:refresh-cw",
      title: "Both ways",
      text: "The last sync in each direction, with its commit."
    },
    { icon: "i-lucide:rotate-cw", title: "Control", text: "Sync now, or stop at any time." }
  ],
  pagesDocs: [
    { icon: "i-lucide:files", title: "Navigation", text: "Built from your collections." },
    {
      icon: "i-tabler:search",
      title: "Search and contents",
      text: "Site search and a table of contents on each page."
    },
    {
      icon: "i-lucide:square-code",
      title: "Blocks",
      text: "Steps, code, and more, from the editor."
    }
  ],
  pagesApiReference: [
    { icon: "i-lucide:file-text", title: "API reference", text: "Endpoints from an OpenAPI spec." },
    {
      icon: "i-lucide:code-xml",
      title: "Examples",
      text: "Requests in cURL, JavaScript, and Python."
    },
    { icon: "i-lucide:check", title: "Responses", text: "Each status code, with its schema." }
  ]
} satisfies Record<string, ScreenshotDetail[]>;

export { screenshotDetails, type ScreenshotDetail };
