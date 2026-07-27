const js = require("@eslint/js");
const jest = require("eslint-plugin-jest");
const prettier = require("eslint-config-prettier");

module.exports = [
  {
    ignores: ["node_modules/**", "coverage/**", "static/**"],
  },
  js.configs.recommended,
  {
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: "commonjs",
      globals: {
        require: "readonly",
        module: "writable",
        exports: "writable",
        process: "readonly",
        console: "readonly",
        __dirname: "readonly",
        setImmediate: "readonly",
        setTimeout: "readonly",
        Buffer: "readonly",
      },
    },
    rules: {
      //The defect that mattered most here: assigning without a declaration
      //creates a shared binding rather than a local, which let concurrent
      //requests overwrite each other's filtered post lists. Four of these
      //shipped in models/post.js.
      "no-undef": "error",
      //Catches the `contnet` typo class -- a misspelled reference that only
      //throws once the line is finally executed.
      "no-unused-vars": [
        "error",
        { argsIgnorePattern: "^next$|^_", caughtErrors: "none" },
      ],
      //Reassigning a caught error hides the original value, which is how
      //several error paths here ended up reporting null.
      "no-ex-assign": "error",
      //An async function used as a promise executor returns a promise nobody
      //awaits, so a rejection inside it goes unhandled. Every model in this
      //codebase does it.
      "no-async-promise-executor": "warn",
      eqeqeq: ["warn", "smart"],
    },
  },
  {
    files: ["tests/**/*.js"],
    plugins: { jest: jest },
    languageOptions: {
      globals: { ...jest.environments.globals.globals },
    },
  },
  //Must stay last so it can switch off stylistic rules that would fight the
  //formatter.
  prettier,
];
