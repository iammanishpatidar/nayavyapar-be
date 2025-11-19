import globals from "globals";
import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["dist/**", "node_modules/**", "lib/generated/**"] },
  {
    extends: [tseslint.configs.recommended],
    files: ["**/*.ts"],
    languageOptions: {
      globals: {
        ...globals.node,
      },
    },
    rules: {
      "@typescript-eslint/no-misused-promises": "off",
      "no-console": "warn",
    },
  }
);

