---
title: AI and agents — Andesine
description: Get AI answers with sources, and connect Claude, ChatGPT, Cursor, and other AI apps through MCP, with the same access rules as people.
---

# AI and agents

One source for every agent. Connect Claude, ChatGPT, Cursor, and more. They see only what you allow.

## Ask, and get answers

Search that understands your questions.

- [x] Every answer links to the pages it came from.
- [x] Find any page in a few keystrokes.
- [x] Ask about drafts, or only what's live.

## Bring your own agent

Connect any AI app through MCP.

Claude Code:

```sh
claude mcp add --transport http andesine https://api.andesine.app/mcp
```

Cursor:

```json
{
  "mcpServers": {
    "andesine": { "url": "https://api.andesine.app/mcp" }
  }
}
```

VS Code:

```json
{
  "servers": {
    "andesine": { "type": "http", "url": "https://api.andesine.app/mcp" }
  }
}
```

- Agents search, update entries, or suggest edits for you to approve.
- An agent sees only what its person can see.
- Run the server locally with `andesine mcp`, or install the Claude Code and Cursor plugin.

## Questions

### How do I connect Claude, ChatGPT, or Cursor?

Add the Andesine MCP server and sign in. Any app with MCP support works.

### What can an agent see?

Only what its person can see. Agents use the same roles and restrictions as people.

### Can an agent publish without a review?

Only if its person can publish. Agents can also suggest edits for you to approve.

### Is my content used to train AI models?

No. We exclusively use AI providers that do not train on the API data.

### How is this different from building my own RAG pipeline?

Andesine indexes content as you write and keeps your permissions. Answers come with sources, and you have nothing to sync.

### Do agents need a seat?

No. Their work counts as API calls and AI credits.

## Links

- [Andesine](https://andesine.app/index.md)
- [Connect an AI app](https://andesine.app/docs/ai-agents/connect-an-ai-app/)
- [auth.md](https://andesine.app/auth.md)
- [Sign up](https://andesine.app/auth/sign-up)
