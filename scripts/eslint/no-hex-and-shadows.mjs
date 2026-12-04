// Two checks of docs/spec/10-redesign-plan.md section 7 for code that renders.
//
// - `noHexColors`: no hex color literal outside src/ui/tokens.css. Every
//   color is a token, so a second theme stays one file. It reads every string
//   and template in the file, wherever the value ends up.
// - `noShadows`: depth comes from surfaces and 1 px borders. No Tailwind
//   shadow or blur class, and no `boxShadow`, `backdropFilter`, or a
//   `filter` with `drop-shadow()` in an inline style. Stylesheets get the same rule from stylelint.

/** @typedef {import("estree").Node} Node */

// `#` and 3, 4, 6, or 8 hex digits, not inside a longer word, so `#main` and
// `#12345` are not colors.
const HEX = /(?<![\w&#])#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})(?![\w-])/i;

// A Tailwind class, after any variants, that draws a shadow or a blur behind.
const SHADOW_CLASS =
  /^(?:[^:\s]+:)*!?(?:shadow|drop-shadow|inset-shadow|text-shadow|backdrop-[a-z-]+)(?:-|$)/;
const SHADOW_STYLE_KEYS = new Set(["boxShadow", "backdropFilter", "WebkitBackdropFilter"]);

/** @param {Node | { type: "JSXText", value: string }} node */
function stringValue(node) {
  if (node.type === "JSXText") return node.value;
  if (node.type === "Literal" && typeof node.value === "string") return node.value;
  if (node.type === "TemplateElement") return node.value.cooked ?? node.value.raw;
  return undefined;
}

/** @type {import("eslint").Rule.RuleModule} */
export const noHexColors = {
  meta: {
    type: "problem",
    docs: { description: "No hex color outside src/ui/tokens.css (redesign plan section 7)" },
    schema: [],
    messages: {
      hex: "Hex color `{{value}}`. Use a token from src/ui/tokens.css (redesign plan section 7).",
    },
  },
  create(context) {
    /** @param {Node} node */
    function check(node) {
      const text = stringValue(node);
      const match = text === undefined ? null : HEX.exec(text);
      if (match) context.report({ node, messageId: "hex", data: { value: match[0] } });
    }
    return { Literal: check, TemplateElement: check, JSXText: check };
  },
};

/** @type {import("eslint").Rule.RuleModule} */
export const noShadows = {
  meta: {
    type: "problem",
    docs: { description: "No shadow or backdrop blur (redesign plan section 1.3)" },
    schema: [],
    messages: {
      shadow:
        "`{{value}}` draws a shadow or a blur. Depth comes from surfaces and borders (redesign plan section 1.3).",
    },
  },
  create(context) {
    /** @param {Node} node @param {string} text */
    function checkClasses(node, text) {
      for (const name of text.split(/\s+/)) {
        if (SHADOW_CLASS.test(name)) {
          context.report({ node, messageId: "shadow", data: { value: name } });
        }
      }
    }
    return {
      /** @param {Node} node */
      Literal(node) {
        const text = stringValue(node);
        if (text !== undefined) checkClasses(node, text);
      },
      /** @param {Node} node */
      TemplateElement(node) {
        const text = stringValue(node);
        if (text !== undefined) checkClasses(node, text);
      },
      /** @param {import("estree").Property} node */
      Property(node) {
        const key =
          node.key.type === "Identifier"
            ? node.key.name
            : node.key.type === "Literal"
              ? String(node.key.value)
              : undefined;
        if (key !== undefined && SHADOW_STYLE_KEYS.has(key)) {
          context.report({ node, messageId: "shadow", data: { value: key } });
        }
        const value = node.value;
        if (
          key === "filter" &&
          value.type === "Literal" &&
          typeof value.value === "string" &&
          value.value.includes("drop-shadow")
        ) {
          context.report({ node, messageId: "shadow", data: { value: value.value } });
        }
      },
    };
  },
};
