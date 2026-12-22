import js from "@eslint/js";
import globals from "globals";
import tseslint from "typescript-eslint";
import reactHooks from "eslint-plugin-react-hooks";

export default tseslint.config(
  { ignores: ["**/dist/**", "**/.next/**", "**/coverage/**", "**/node_modules/**", "apps/web/public/sw.js", "apps/web/public/swe-worker-*.js"] },
  js.configs.recommended,
  {
    files: ["**/*.ts", "**/*.tsx"],
    extends: [tseslint.configs.recommendedTypeChecked],
    languageOptions: {
      globals: { ...globals.node },
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
  },
  { files: ["**/*.mjs"], languageOptions: { globals: { ...globals.node } } },
  {
    // S2: SQL só via query builder ou template `sql` com parâmetros dentro dos módulos da API
    files: ["apps/api/src/modules/**/*.ts"],
    ignores: ["**/*.test.ts"],
    rules: {
      "no-restricted-properties": ["error", { object: "sql", property: "raw", message: "Proibido SQL cru: use o template sql`...` com parâmetros." }],
      "no-restricted-syntax": ["error", { selector: "MemberExpression[property.name='unsafe']", message: "Proibido .unsafe(): use o template sql`...` com parâmetros." }],
    },
  },
  {
    files: ["apps/web/**/*.{ts,tsx}"],
    extends: [reactHooks.configs.flat.recommended],
    languageOptions: { globals: { ...globals.browser } },
    rules: {
      // S5: extrato é texto de terceiros; só o escaping do React
      "no-restricted-syntax": ["error", { selector: "JSXAttribute[name.name='dangerouslySetInnerHTML']", message: "Proibido dangerouslySetInnerHTML (XSS)." }],
    },
  },
);
