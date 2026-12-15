<div align="center">

<a href="https://andesine.app/?utm_source=github&utm_medium=readme">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/assets/logo-dark.png">
    <img alt="Andesine" src=".github/assets/logo.png" height="64">
  </picture>
</a>

### Versatile Content Workspace

Docs, knowledge, and structured content in one open-source workspace. Write with your team and AI
agents, and publish anywhere. Self-host, extend, or use in our cloud.

[![GitHub stars](https://img.shields.io/github/stars/vriteio/andesine?style=flat&color=FF4B1F)](https://github.com/vriteio/andesine/stargazers)
[![License: AGPL-3.0](https://img.shields.io/badge/license-AGPL--3.0-FF4B1F)](LICENSE)

[![Try Andesine Cloud](https://img.shields.io/badge/Try_Andesine_Cloud-FF4B1F?style=for-the-badge)](https://andesine.app/?utm_source=github&utm_medium=readme)
[![Self-host](https://img.shields.io/badge/Self--host_with_Docker-1F2937?style=for-the-badge&logo=docker&logoColor=white)](https://andesine.app/docs/self-hosting/)

**[🌐 Website](https://andesine.app)** &nbsp;&nbsp;
**[📖 Docs](https://andesine.app/docs)** &nbsp;&nbsp;
**[📝 Changelog](https://github.com/vriteio/andesine/releases)** &nbsp;&nbsp;
**[💬 Discussions](https://github.com/vriteio/andesine/discussions)** &nbsp;&nbsp;
**[𝕏](https://x.com/andesineapp)** &nbsp;&nbsp;
**[💼 LinkedIn](https://www.linkedin.com/company/andesineapp)**

<br>

<a href="https://andesine.app/?utm_source=github&utm_medium=readme">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="apps/landing/src/assets/screenshots/workspace-dark.png">
    <img alt="Andesine workspace with the editor, explorer, and comments" src="apps/landing/src/assets/screenshots/workspace.png">
  </picture>
</a>

</div>

## ✨ Features

- ✍️ **Editor**: Markdown shortcuts, a `/` menu, tables, code blocks, images, and your own custom
  blocks.
- 🧱 **Structured content**: schemas add typed fields to every entry, with rich content below.
  Full version history.
- 💬 **Collaboration**: comments, suggested edits, live editing, offline mode, and sharing by link
  or email.
- 🚀 **Publishing**: hosted docs sites, a content API and TypeScript SDK, and two-way sync with
  Markdown in your GitHub repo.
- 🤖 **AI**: answers with sources, and an MCP server for Claude, ChatGPT, Cursor, and more. Agents
  suggest edits for you to approve, and see only what you allow.
- 🧩 **Extensions**: add blocks, panels, and actions, or build your own. They run in a sandbox,
  and admins grant each permission.
- 👥 **Teams**: roles, groups, and restricted collections.

<table>
  <tr>
    <td width="50%">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="apps/landing/src/assets/screenshots/editor-dark.png">
        <img alt="Editor with the block menu" src="apps/landing/src/assets/screenshots/editor.png">
      </picture>
      <p align="center"><b>Editor</b></p>
    </td>
    <td width="50%">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="apps/landing/src/assets/screenshots/schemas-dark.png">
        <img alt="Schema editor with properties" src="apps/landing/src/assets/screenshots/schemas.png">
      </picture>
      <p align="center"><b>Schemas</b></p>
    </td>
  </tr>
  <tr>
    <td width="50%">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="apps/landing/src/assets/screenshots/ai-answers-dark.png">
        <img alt="AI answer with sources" src="apps/landing/src/assets/screenshots/ai-answers.png">
      </picture>
      <p align="center"><b>AI answers</b></p>
    </td>
    <td width="50%">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="apps/landing/src/assets/screenshots/pages-docs-dark.png">
        <img alt="Hosted documentation site" src="apps/landing/src/assets/screenshots/pages-docs.png">
      </picture>
      <p align="center"><b>Docs sites</b></p>
    </td>
  </tr>
</table>

## 🏁 Get started

- ☁️ **Andesine Cloud**: free for small teams. Sign up at
  [andesine.app](https://andesine.app/?utm_source=github&utm_medium=readme).
- 🐳 **Self-hosting**: all Pro features included. Bring your own search and AI services.

```sh
git clone https://github.com/vriteio/andesine.git
cd andesine
cp .env.example .env # Set the required values
docker compose up -d
```

See [Self-hosting](https://andesine.app/docs/self-hosting/) for the settings, storage, and
updates.

## 📦 Packages

| Package                                              | Description                         | Docs                                                                       |
| ---------------------------------------------------- | ----------------------------------- | -------------------------------------------------------------------------- |
| [`andesine`](packages/public/cli)                    | Command-line tools and MCP server   | [CLI](https://andesine.app/docs/developers/cli/)                           |
| [`@andesine/sdk`](packages/public/sdk)               | TypeScript API client               | [SDK](https://andesine.app/docs/developers/sdk/)                           |
| [`@andesine/converters`](packages/public/converters) | Content format converters           | [Converters](https://andesine.app/docs/developers/converters/)             |
| [`@andesine/extensions`](packages/public/extensions) | Authoring tools for extensions      | [Build extensions](https://andesine.app/docs/extensions/build-extensions/) |
| [`@andesine/pages`](packages/public/pages)           | Documentation site framework        | [Pages framework](https://andesine.app/docs/publishing/pages-framework/)   |
| [`@andesine/ui`](packages/public/ui)                 | Headless components for Pages sites | [Pages framework](https://andesine.app/docs/publishing/pages-framework/)   |

## 🙋 Support

- ⭐ If you like Andesine, star the repo. It helps others find it.
- Questions and ideas: [GitHub Discussions](https://github.com/vriteio/andesine/discussions).
- Bugs: [GitHub Issues](https://github.com/vriteio/andesine/issues).
- Security issues and other requests: [support@andesine.app](mailto:support@andesine.app). Do
  not report security issues in public.

## 📄 License

The code is under the [AGPL-3.0](LICENSE) unless a file or folder says otherwise. The public
packages and templates are under the MIT license, and the billing code is under the Elastic
License 2.0. Copyright © Vrite, Inc.
