// Stylesheet checks of docs/spec/10-redesign-plan.md section 7, run by
// `pnpm lint` and so by the `static` check. ESLint's CSS rules (eslint.config.mjs)
// stay as well; these add the plan's three.
const config = {
  plugins: ["stylelint-use-logical"],
  rules: {
    // Every color is a token, and the tokens live in one file.
    "color-no-hex": true,
    // Inline sides are logical so right to left is one attribute. Block-axis
    // sides (top, bottom) stay allowed, as in the ESLint rule.
    "csstools/use-logical": [
      "always",
      { except: ["top", "bottom", /^margin-(top|bottom)$/, /^padding-(top|bottom)$/] },
    ],
    // Depth comes from surfaces and 1 px borders: no shadow, no blur.
    "property-disallowed-list": ["box-shadow", "backdrop-filter", "-webkit-backdrop-filter"],
  },
  overrides: [{ files: ["src/ui/tokens.css"], rules: { "color-no-hex": null } }],
};

export default config;
