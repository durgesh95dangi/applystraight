import parser from "@typescript-eslint/parser";

const designTokens = {
  meta: {
    type: "problem",
    schema: [],
    messages: {
      palette: "Use a semantic theme token instead of a literal palette color.",
      dark: "Theme colors belong in src/theme.css, not dark: component overrides.",
      arbitrary:
        "Use a named utility/token, or document the structural Radix geometry justification in this file.",
      scale:
        "Use a named theme duration or layer instead of a numeric utility.",
    },
  },
  create(context) {
    const justified = context.sourceCode.text.includes(
      "Design-system justification:",
    );
    return {
      Literal(node) {
        if (typeof node.value !== "string") return;
        if (/(?:^|\s)(?:[\w-]+:)*(?:duration|z)-\d+(?:\s|$)/.test(node.value))
          context.report({ node, messageId: "scale" });
        if (
          /#[\da-f]{3,8}\b|\b(?:rgb|rgba|hsl|hsla)\(/i.test(node.value) ||
          /(?:^|\s)(?:[\w-]+:)*(?:bg|text|border|ring|fill|stroke)-(?:red|blue|green|yellow|slate|gray|zinc|neutral|stone|orange|purple|emerald|amber|white|black)(?:-\d+)?(?:\/\d+)?(?:\s|$)/.test(
            node.value,
          )
        )
          context.report({ node, messageId: "palette" });
        if (
          /\bdark:(?:[\w-]+:)*(?:bg|text|border|ring|fill|stroke)-/.test(
            node.value,
          )
        )
          context.report({ node, messageId: "dark" });
        if (
          !justified &&
          /(?:^|\s)(?:[\w-]+:)*(?:w|h|min-w|max-w|min-h|max-h|text|rounded|p|px|py|m|mx|my|z|gap|top|left|right|bottom|ring|grid-cols|grid-rows)-\[/.test(
            node.value,
          )
        )
          context.report({ node, messageId: "arbitrary" });
      },
    };
  },
};
export default [
  { ignores: ["node_modules/**", "dist/**", ".local-checks/**", "qa/**"] },
  {
    files: ["src/**/*.{ts,tsx}"],
    languageOptions: {
      parser,
      parserOptions: {
        ecmaVersion: "latest",
        sourceType: "module",
        ecmaFeatures: { jsx: true },
      },
    },
    plugins: { "design-system": { rules: { tokens: designTokens } } },
    rules: {
      "design-system/tokens": "error",
      "no-restricted-syntax": [
        "error",
        {
          selector: "JSXAttribute[name.name='style']",
          message:
            "Visual inline styles are forbidden. Use a theme token and named utility.",
        },
      ],
    },
  },
];
