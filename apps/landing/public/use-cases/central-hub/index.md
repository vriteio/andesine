---
title: Centralized hub — Andesine
description: Keep facts, guides, and rules in one place, and let your apps and AI agents read them through MCP and the API.
---

# Centralized hub

One source for people and agents. Keep facts, guides, and rules in one place. Your apps and agents read them through MCP and the API.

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

Agents see only what you allow.

## Change it once

Everything that reads it stays current.

- [x] Agents and people get the same answers, with links.
- [x] Your apps read the same content through the API.
- [x] Webhooks tell every system when something changes.

## Questions

### Do people and agents use the same content?

Yes. There is one workspace, so you have nothing to copy or sync.

### Can my other tools get changes?

Yes. Webhooks tell them when content changes, and the API reads and writes it.

### Which AI apps can connect?

Any app with MCP support, such as Claude, ChatGPT, Cursor, VS Code, and Claude Code.

## Links

- [Andesine](https://andesine.app/index.md)
- [AI and agents](https://andesine.app/product/ai-agents/index.md)
- [API & CLI](https://andesine.app/product/developers/index.md)
- [Sign up](https://andesine.app/auth/sign-up)
