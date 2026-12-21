import expoConfig from "eslint-config-expo/flat.js";
import { defineConfig } from "eslint/config";

export default defineConfig([
  {
    ignores: [
      "node_modules/**",
      ".expo/**",
      "dist/**",
      "coverage/**",
      "src/lib/api-generated.d.ts",
    ],
  },
  ...expoConfig,
  {
    settings: {
      react: {
        version: "19.3.0",
      },
    },
  },
  {
    files: ["**/*.ts", "**/*.tsx", "**/*.d.ts"],
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
    },
  },
]);
