---
title: Extensions — Andesine
description: Install extensions like Andesine Pages, GitHub Sync, and PDF Export, or build your own with panels, element views, actions, and a backend.
---

# Extensions

A workspace that fits you. Install what you need, or build your own with panels, views, and actions.

## Ready to install

Start with the essentials.

- [Andesine Pages](https://andesine.app/pages/index.md): publish any collection as a docs site.
- GitHub Sync: keep content in sync with Markdown in your repo.
- PDF Export: export any entry as a styled PDF.

## Build your own

Everything an extension can add.

- [x] Side panels next to every entry.
- [x] Your own blocks, shown as your site renders them.
- [x] Commands in blocks, menus, and the toolbar.
- [x] Server code and storage for your extension.

## From idea to registry

1. Create: `npx andesine extensions init`
2. Develop: On a local Andesine instance, `npx andesine extensions dev` reloads it as you work.
3. Build: `npx andesine extensions build` checks the manifest and builds it.
4. Publish: Open a pull request to the extension registry. Then any workspace can install it.

## Questions

### What can an extension add?

Custom blocks, block actions, side panels, settings, and a backend that gets webhooks.

### Is an extension safe to install?

Its views run in a sandbox, and admins grant each permission.

### Who can use my extension?

You publish it to the Andesine registry with a pull request. Then any workspace can install it.

### Do extensions cost extra?

No. You can install them on every plan.

## Links

- [Andesine](https://andesine.app/index.md)
- [Use extensions](https://andesine.app/docs/extensions/use-extensions/)
- [Build extensions](https://andesine.app/docs/extensions/build-extensions/)
- [Sign up](https://andesine.app/auth/sign-up)
