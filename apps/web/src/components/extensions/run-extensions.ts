import {
  type ExtensionConfigurationState,
  type ExtensionRuntime
} from "@andesine/contracts/extensions";
import {
  loadExtensionArtifact,
  setExtensionsLoading,
  startExtension,
  stopExtension
} from "#web/lib/extensions";
import { type Accessor, createEffect, onCleanup } from "solid-js";

type Configurations = Record<string, ExtensionConfigurationState["values"]>;

// A new version, generation, or grant restarts the frontend; configuration updates do not.
const getRuntimeKey = (extension: ExtensionRuntime): string => {
  return JSON.stringify([extension.version, extension.generation, extension.grant]);
};

/** Visitors pass the configuration values, and get no API or storage. */
const runExtensions = (
  runtime: Accessor<ExtensionRuntime[] | undefined>,
  visitorConfigurations?: Accessor<Configurations | undefined>
) => {
  // Runtime key by extension ID.
  const started = new Map<string, string>();
  // Each extension's latest load; loads of one extension run in order, so starts never overlap.
  const loads = new Map<string, Promise<void>>();
  const isCurrent = (extension: ExtensionRuntime, key: string): boolean => {
    return started.get(extension.id) === key;
  };
  const load = async (extension: ExtensionRuntime, key: string): Promise<void> => {
    const { frontend, styles, icons } = extension.artifacts;

    if (!isCurrent(extension, key)) return;

    const [code, styleSheet, iconStyles] = await Promise.all([
      loadExtensionArtifact(frontend),
      styles ? loadExtensionArtifact(styles) : undefined,
      icons ? loadExtensionArtifact(icons) : undefined
    ]);

    if (!isCurrent(extension, key)) return;

    await startExtension({
      extensionID: extension.id,
      name: extension.name,
      displayName: extension.displayName,
      icon: extension.icon,
      code,
      styles: styleSheet,
      iconStyles,
      connectSources: extension.grant.requests,
      visitor: Boolean(visitorConfigurations),
      configuration: visitorConfigurations?.()?.[extension.id],
      backend: extension.grant.backendURL ?? undefined,
      grant: extension.grant.permissions,
      elementViews: extension.elementViews,
      // Visitors get views only; page conditions read storage, which they can't.
      ...(!visitorConfigurations && {
        blockActions: extension.blockActions,
        panels: extension.panels,
        pages: extension.pages
      })
    });

    // Removed while it was starting.
    if (!started.has(extension.id)) stopExtension(extension.id);
  };

  createEffect(() => {
    const extensions = runtime();

    if (!extensions) return;

    for (const id of [...started.keys()]) {
      if (extensions.some((extension) => extension.id === id)) continue;

      started.delete(id);
      stopExtension(id);
    }

    for (const extension of extensions) {
      const key = getRuntimeKey(extension);

      if (isCurrent(extension, key)) continue;

      const previous = loads.get(extension.id) ?? Promise.resolve();
      const next = previous
        .then(() => load(extension, key))
        .catch((error: unknown) => {
          console.warn(`Extension ${extension.name} could not start`, error);

          // The next runtime refresh tries again.
          if (isCurrent(extension, key)) started.delete(extension.id);
        })
        .finally(() => {
          if (loads.get(extension.id) === next) loads.delete(extension.id);

          setExtensionsLoading(loads.size > 0);
        });

      started.set(extension.id, key);
      loads.set(extension.id, next);
    }

    setExtensionsLoading(loads.size > 0);
  });
  onCleanup(() => {
    for (const id of started.keys()) stopExtension(id);

    started.clear();
  });
};

export { runExtensions };
