import { type WorkspaceTemplate } from "@andesine/contracts/entities";
import { type ExampleEntry } from "./example-content";

const TEMPLATES_PATH = "/.Templates";

// The `.Templates` entries of a new workspace, first entry first; fragments match schema fields by name.
const TEMPLATE_SEEDS: Record<WorkspaceTemplate, ExampleEntry[]> = {
  docs: [
    {
      mdx: `# Guide

<Fragment name="Description">
What this guide helps the reader do.
</Fragment>

<Fragment name="Content">
## Before you start

What the reader needs first.

## Steps

1. The first step.
2. The next step.

## Next steps

Where to go after this guide.
</Fragment>
`
    },
    {
      mdx: `# Reference page

<Fragment name="Description">
What this page describes.
</Fragment>

<Fragment name="Content">
## Overview

A short summary.

## Options

| Option | Description |
| --- | --- |
| \`name\` | What it does. |

## Examples

An example of its use.
</Fragment>
`
    }
  ],
  knowledge_base: [
    {
      mdx: `# Process

<Fragment name="Content">
## Purpose

Why the team does this.

## Steps

1. The first step.
2. The next step.

## Related

Links to related pages.
</Fragment>
`
    },
    {
      mdx: `# Meeting notes

<Fragment name="Content">
## Agenda

- Topic

## Decisions

- Decision

## Action items

- [ ] Task
</Fragment>
`
    }
  ],
  headless_cms: [
    {
      mdx: `# Blog post

<Fragment name="Summary">
One or two sentences for lists and previews.
</Fragment>

<Fragment name="Content">
An opening paragraph.

## First section

The main point.
</Fragment>
`
    },
    {
      mdx: `# Changelog release

<Fragment name="Content">
### New

- A new feature.

### Improved

- A change to an existing feature.

### Fixed

- A fixed bug.
</Fragment>
`
    }
  ],
  central_hub: [
    {
      mdx: `# Fact

<Fragment name="Content">
The fact in one sentence, as an agent should repeat it.

## Details

Limits, exceptions, and when it changes.
</Fragment>
`
    },
    {
      mdx: `# Agent rule

## Rule

What agents must do.

## Why

The reason, so agents can apply it to new cases.

## Examples

- Do: an example.
- Don't: an example.
`
    }
  ],
  guide: []
};

export { TEMPLATE_SEEDS, TEMPLATES_PATH };
