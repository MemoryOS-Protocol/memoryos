import tsParser from "@typescript-eslint/parser";
import tsPlugin from "@typescript-eslint/eslint-plugin";
import functional from "eslint-plugin-functional";

/** @type {import("eslint").Linter.FlatConfig[]} */
export default [
  // ── SDK: strict pure-function rules ──────────────────────────────────────
  {
    files: ["sdk/src/**/*.ts"],
    languageOptions: {
      parser: tsParser,
      parserOptions: {
        project: "./sdk/tsconfig.json",
        tsconfigRootDir: import.meta.dirname,
      },
    },
    plugins: {
      "@typescript-eslint": tsPlugin,
      functional,
    },
    rules: {
      // No classes — pure functions only
      "no-class": "off",
      "functional/no-classes": "error",

      // No mutation of variables after declaration
      "functional/no-let": "error",
      "functional/immutable-data": "error",

      // No void/side-effect-only statements (enforces returning values)
      "functional/no-expression-statements": [
        "error",
        {
          // Allow throw expressions and void-typed calls (e.g. console.log)
          ignoreCodePattern: "^(throw|console\\.)",
          ignoreVoid: true,
        },
      ],

      // No loops — use map/filter/reduce
      "functional/no-loop-statements": "error",

      // No throw inside functions — return errors as values instead
      // (relaxed: we allow throw at top-level SDK boundary)
      "functional/no-throw-statements": "off",

      // Prefer readonly parameters
      "functional/prefer-readonly-type": "warn",

      // Standard TS rules
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/explicit-function-return-type": "error",
    },
  },

  // ── Server src: lighter rules (side effects are expected in server code) ──
  {
    files: ["src/**/*.ts"],
    languageOptions: {
      parser: tsParser,
    },
    plugins: {
      "@typescript-eslint": tsPlugin,
      functional,
    },
    rules: {
      // Discourage mutation, but don't ban it in server code
      "functional/no-let": "warn",
      "functional/immutable-data": "warn",
      "@typescript-eslint/no-explicit-any": "warn",
    },
  },
];
