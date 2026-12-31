import {
  ELEMENT_BLOCKS,
  ELEMENT_NAME,
  ELEMENT_TAG_NAME,
  RESERVED_ELEMENT_NAMES
} from "@andesine/document";
import * as z from "zod";
import { uniqueItems } from "../webhooks/events";
import { extensionElementPropsType, isElementPropValue } from "./element-props";
import { extensionStorageLimits } from "./storage";

interface ElementContentFields {
  accepts?: z.output<typeof extensionElementAcceptsType>;
  rejects?: z.output<typeof extensionElementAcceptsType>;
  structure?: z.output<typeof extensionElementStructureType>;
}
interface ExtensionSurfaces {
  blockActions: ExtensionBlockAction[];
  panels: ExtensionPanel[];
  pages: ExtensionPage[];
}

type ExtensionElementView = z.output<typeof extensionElementViewType>;
type ExtensionBlockAction = z.output<typeof extensionBlockActionType>;
type ExtensionPanel = z.output<typeof extensionPanelType>;
type ExtensionPage = z.output<typeof extensionPageType>;
type ExtensionPageWhen = z.output<typeof extensionPageWhenType>;

const extensionContributionLimits = {
  elementViews: 50,
  blockActions: 20,
  panelsPerSide: 2,
  pages: 5,
  subPages: 20
} as const;
/** Stable across versions; settings and managed records are keyed by it. */
const extensionStableIDType = z
  .string()
  .regex(/^[A-Za-z][A-Za-z0-9_-]{0,63}$/, "Use a letter, then letters, digits, - or _");
const extensionViewNameType = z
  .string()
  .regex(/^[A-Za-z_$][A-Za-z0-9_$]{0,63}$/, "Use the name of a view of defineViews")
  .describe("The view of `defineViews` that renders this contribution");
/** UnoCSS icon class, e.g. `i-lucide:rocket` (`?bg` for colored); the build checks it exists. */
const extensionIconType = z
  .string()
  .max(120)
  .regex(
    /^i-[a-z\d]+(?:-[a-z\d]+)*:[a-z\d]+(?:-[a-z\d]+)*(?:\?(?:bg|mask))?$/,
    "Use an icon class, e.g. i-lucide:rocket"
  );
const labelType = z.string().min(1).max(60);
const elementNameType = z
  .string()
  .max(100)
  .regex(ELEMENT_TAG_NAME, "Use an element name, e.g. Accordion")
  .refine((name) => !RESERVED_ELEMENT_NAMES.includes(name), "This element name is reserved");
const contentBlockType = z
  .string()
  .refine((block) => block !== "element" && ELEMENT_BLOCKS.includes(block), "Unknown block type");
/** The element's direct child blocks that its content accepts; without it, any blocks. */
const extensionElementAcceptsType = z
  .strictObject({
    /** Child elements by name, e.g. `Tab`. */
    elements: z
      .array(elementNameType)
      .max(20)
      .refine(uniqueItems, "Elements must be unique")
      .optional(),
    /** Standard blocks, e.g. `codeBlock`; elements are listed in `elements`. */
    blocks: z
      .array(contentBlockType)
      .max(ELEMENT_BLOCKS.length)
      .refine(uniqueItems, "Blocks must be unique")
      .optional()
  })
  .optional();
const fixedValuesType = z
  .record(
    z.string().max(100).regex(ELEMENT_NAME, "Use a name, e.g. orientation"),
    z.union([z.string().max(1000), z.number(), z.boolean()])
  )
  .refine((values) => Object.keys(values).length <= 20, "Use at most 20 values")
  .optional();
const structureBlockType = z.strictObject({
  block: contentBlockType,
  /** Attributes that the block always has there; IDs and ones that it doesn't support are ignored. */
  attrs: fixedValuesType
});
const structureElementType = z.strictObject({
  element: elementNameType,
  /** Props that the element always has there, e.g. `{ orientation: "horizontal" }`. */
  props: fixedValuesType
});
/** An item is there once, without these. */
const structureCountShape = {
  /** One or more; with `optional`, any number. */
  repeat: z.boolean().optional(),
  optional: z.boolean().optional()
};
/** All direct child blocks of the content, in order; a new element gets the first of a `oneOf`. */
const extensionElementStructureType = z
  .array(
    z.union([
      structureBlockType.extend(structureCountShape),
      structureElementType.extend(structureCountShape),
      z.strictObject({
        oneOf: z
          .array(z.union([structureBlockType, structureElementType]))
          .min(2)
          .max(20),
        ...structureCountShape
      })
    ])
  )
  .min(1)
  .max(20)
  .optional();
const hasOneContentRule = ({ accepts, rejects, structure }: ElementContentFields): boolean => {
  return !structure || (!accepts && !rejects);
};
const oneContentRuleError = {
  message: "Use `structure`, or `accepts` and `rejects`, not both",
  path: ["structure"]
};
/**
 * `children` are the descendant elements that the view draws with `<Element>` templates, inside
 * this root (nearest root first); they override those elements' own root views there.
 */
const extensionElementViewType = z
  .strictObject({
    id: extensionStableIDType,
    name: labelType,
    /** Shown in the editor's slash menu and the extension's settings. */
    description: z.string().min(1).max(200).optional(),
    /** The slash menu group, e.g. `Docs`; the same name groups elements of any extension. */
    category: z.string().trim().min(1).max(50).optional(),
    icon: extensionIconType.optional(),
    element: elementNameType,
    view: extensionViewNameType,
    /** Defaults to true with children. */
    content: z.boolean().optional(),
    accepts: extensionElementAcceptsType,
    /** Blocks that don't fit, even with `accepts`, e.g. no nested `Accordion`. */
    rejects: extensionElementAcceptsType,
    structure: extensionElementStructureType,
    /** The props, in the menu's order; a new element gets their defaults. The view renders them. */
    props: extensionElementPropsType.optional(),
    children: z
      .array(
        z
          .strictObject({
            element: elementNameType,
            /** Offers the element in the slash menu, inside its root. */
            name: labelType.optional(),
            description: z.string().min(1).max(200).optional(),
            /** Defaults to the root's category. */
            category: z.string().trim().min(1).max(50).optional(),
            icon: extensionIconType.optional(),
            /** Defaults to true. */
            content: z.boolean().optional(),
            accepts: extensionElementAcceptsType,
            rejects: extensionElementAcceptsType,
            structure: extensionElementStructureType,
            props: extensionElementPropsType.optional()
          })
          .refine(hasOneContentRule, oneContentRuleError)
          .refine(({ content, structure }) => content !== false || !structure, {
            message: "An element with a structure needs content",
            path: ["content"]
          })
      )
      .max(20)
      .refine(
        (children) => uniqueItems(children.map(({ element }) => element.toLowerCase())),
        "Use one entry per child element"
      )
      .default([])
  })
  .refine((view) => view.content !== false || !view.children.some(({ name }) => name), {
    message: "Named children are inserted in the content, so the view needs content",
    path: ["content"]
  })
  .refine(hasOneContentRule, oneContentRuleError)
  .refine(({ children, content, structure }) => !structure || (content ?? children.length > 0), {
    message: "An element with a structure needs content",
    path: ["content"]
  });
/** Only the extension's own elements can be checked; props that they don't declare are allowed. */
const findInvalidStructureProps = (views: ExtensionElementView[]): string[] => {
  const elements = views.flatMap((view) => [view, ...view.children]);
  const choices = elements
    .flatMap(({ structure }) => structure ?? [])
    .flatMap((item) => ("oneOf" in item ? item.oneOf : [item]));

  return choices.flatMap((choice) => {
    if (!("element" in choice)) return [];

    const name = choice.element.toLowerCase();
    const fields = elements
      .filter(({ element }) => element.toLowerCase() === name)
      .flatMap(({ props }) => props ?? []);

    return Object.entries(choice.props ?? {}).flatMap(([key, value]) => {
      const declared = fields.filter((field) => field.name === key);
      const isValid =
        !declared.length || declared.some((field) => isElementPropValue(field, value));

      return isValid ? [] : [`<${choice.element}> ${key}`];
    });
  });
};
const extensionBlockActionType = z.strictObject({
  id: extensionStableIDType,
  label: labelType,
  icon: extensionIconType.optional(),
  blocks: z
    .array(z.string().refine((block) => ELEMENT_BLOCKS.includes(block), "Unknown block type"))
    .min(1)
    .max(ELEMENT_BLOCKS.length)
    .refine(uniqueItems, "Blocks must be unique"),
  view: extensionViewNameType,
  /** Shown to guests too; their API calls and checks have the guest's access. */
  guests: z.boolean().optional()
});
const panelType = { id: extensionStableIDType, name: labelType, icon: extensionIconType };
const extensionPanelType = z.discriminatedUnion("side", [
  z.strictObject({ ...panelType, side: z.literal("left"), view: extensionViewNameType }),
  z.strictObject({
    ...panelType,
    side: z.literal("right"),
    context: z.enum(["workspace", "collection", "entry"]),
    view: extensionViewNameType,
    /** Shown to guests too, in a collection or entry context. */
    guests: z.boolean().optional()
  })
]);
/**
 * A storage key with the page's context IDs, e.g. `mapping:{publishingCollectionID}`; it starts
 * with fixed text, which the host lists the keys by.
 */
const extensionPageStorageKeyType = z
  .string()
  .max(extensionStorageLimits.keyLength)
  .regex(
    /^[^{}\p{Cc}]+(?:\{(?:collectionID|entryID|publishingCollectionID)\}[^{}\p{Cc}]*)*$/u,
    "Start with fixed text; use only {collectionID}, {entryID}, or {publishingCollectionID}"
  );
/**
 * When the page is available, in menus, links, and `openPage`; all conditions must hold. The host
 * checks them, without running the extension.
 */
const extensionPageWhenType = z.strictObject({
  /** Whether the collection or one around it has publishing on. */
  publishing: z.boolean().optional(),
  /** Whether a key of the extension's storage exists, e.g. a mapping that its backend saves. */
  storage: z.strictObject({ key: extensionPageStorageKeyType, exists: z.boolean() }).optional()
});
/** A view in the main content area, e.g. settings too large for a panel. */
const extensionPageType = z.strictObject({
  ...panelType,
  context: z.enum(["workspace", "collection", "entry"]),
  /** Marks the page's collection or entry as open in the explorer while the page shows. */
  highlightContext: z.boolean().optional(),
  /**
   * A page without a parent that this page is under, e.g. a group of its settings: it isn't in
   * menus, `openPage` opens it, and its title follows the parent's.
   */
  parent: extensionStableIDType.optional(),
  when: extensionPageWhenType.optional(),
  view: extensionViewNameType,
  /** Shown to guests too, in a collection or entry context, without storage conditions. */
  guests: z.boolean().optional()
});
const extensionContributionsType = {
  elementViews: z
    .array(extensionElementViewType)
    .max(extensionContributionLimits.elementViews)
    .refine(
      (views) => uniqueItems(views.map(({ element }) => element.toLowerCase())),
      "Use one view per element"
    )
    .default([]),
  blockActions: z
    .array(extensionBlockActionType)
    .max(extensionContributionLimits.blockActions)
    .default([]),
  panels: z
    .array(extensionPanelType)
    .refine((panels) => {
      return ["left", "right"].every((side) => {
        const count = panels.filter((panel) => panel.side === side).length;

        return count <= extensionContributionLimits.panelsPerSide;
      });
    }, `Use at most ${extensionContributionLimits.panelsPerSide} panels per side`)
    .refine((panels) => {
      return panels.every(
        (panel) => panel.side === "left" || !panel.guests || panel.context !== "workspace"
      );
    }, "Guests see only collection and entry panels")
    .default([]),
  pages: z
    .array(extensionPageType)
    .superRefine((pages, context) => {
      const { pages: maxPages, subPages: maxSubPages } = extensionContributionLimits;
      const topLevel = pages.filter(({ parent }) => !parent);

      if (topLevel.length > maxPages) {
        context.addIssue({
          code: "custom",
          message: `Use at most ${maxPages} pages without a parent`
        });
      }

      if (pages.length - topLevel.length > maxSubPages) {
        context.addIssue({
          code: "custom",
          message: `Use at most ${maxSubPages} pages with a parent`
        });
      }

      pages.forEach((page, index) => {
        const parent = page.parent && topLevel.find(({ id }) => id === page.parent);
        const key = page.when?.storage?.key ?? "";
        const usesCollection = page.when?.publishing !== undefined || /\{(?!entryID)/.test(key);
        const isMissingContext =
          (page.context === "workspace" && usesCollection) ||
          (page.context !== "entry" && key.includes("{entryID}"));

        if (isMissingContext) {
          context.addIssue({
            code: "custom",
            path: [index, "when"],
            message: "Use only conditions of the page's context"
          });
        }

        // Guests can't read the extension's storage, and have no workspace context.
        if (page.guests && (page.context === "workspace" || page.when?.storage)) {
          context.addIssue({
            code: "custom",
            path: [index, "guests"],
            message: "Guests see only collection and entry pages without storage conditions"
          });
        }

        if (page.guests && parent && !parent.guests) {
          context.addIssue({
            code: "custom",
            path: [index, "guests"],
            message: "Show the parent page to guests too"
          });
        }

        if (page.parent && !parent) {
          context.addIssue({
            code: "custom",
            path: [index, "parent"],
            message: "Use the ID of a page without a parent"
          });
        } else if (parent && parent.context !== page.context) {
          context.addIssue({
            code: "custom",
            path: [index, "context"],
            message: "Use the parent page's context"
          });
        }
      });
    })
    .default([])
};
/** The surfaces that guests see; element views render for everyone. */
const toGuestSurfaces = (surfaces: ExtensionSurfaces): ExtensionSurfaces => {
  return {
    blockActions: surfaces.blockActions.filter(({ guests }) => guests),
    panels: surfaces.panels.filter((panel) => panel.side === "right" && panel.guests),
    pages: surfaces.pages.filter(({ guests }) => guests)
  };
};
const hasGuestSurfaces = (surfaces: ExtensionSurfaces): boolean => {
  return Object.values(toGuestSurfaces(surfaces)).some((items) => items.length > 0);
};

export {
  extensionContributionLimits,
  extensionStableIDType,
  extensionIconType,
  extensionElementViewType,
  extensionElementAcceptsType,
  extensionElementStructureType,
  findInvalidStructureProps,
  extensionBlockActionType,
  extensionPanelType,
  extensionPageType,
  extensionPageWhenType,
  extensionContributionsType,
  hasGuestSurfaces,
  toGuestSurfaces
};
export type {
  ExtensionElementView,
  ExtensionBlockAction,
  ExtensionPanel,
  ExtensionPage,
  ExtensionPageWhen
};
