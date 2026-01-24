import globals from "globals";
import pluginJs from "@eslint/js";

export default [
  {
    ignores: ["node_modules/", "data/", "coverage/"]
  },
  {
    files: ["**/*.js"],
    languageOptions: { 
        globals: {
            ...globals.node
        },
        ecmaVersion: 2022,
        sourceType: "commonjs"
    },
    ...pluginJs.configs.recommended,
    rules: {
        "indent": ["error", 2],
        "quotes": ["error", "single", { "avoidEscape": true }],
        "semi": ["error", "always"],
        "no-unused-vars": ["warn"],
        "no-console": "off" // CLI apps need console
    }
  }
];
