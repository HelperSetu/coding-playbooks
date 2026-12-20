# Astro Web Standards

Production rules for Astro content sites, marketing apps, and hybrid SSG/SSR frontends.

## 1. Zero-JS Baseline & Strict Typing

- Keep `.astro` components server-rendered HTML by default; omit `client:*` hydration directives unless interactive browser state is required.
- Enable TypeScript `strict` checking and run `astro check` before shipping changes.
- Validate all content collections with strict Zod schemas (`z.object({...})`) in `src/content.config.ts`.

## 2. Naming, Routing & Modularity

- Use `kebab-case` for routes (`src/pages/`) and reusable layouts/partials; use `PascalCase` for UI components.
- Keep component `<style>` blocks scoped or backed by shared design tokens; separate data-fetching helpers from presentation templates.

## 3. Error Handling, Resilience & Server Islands

- Wrap `server:defer` islands with explicit `slot="fallback"` skeletons sized to prevent Cumulative Layout Shift (CLS).
- Handle missing content entries or failed SSR fetches gracefully with explicit 404/fallback states without leaking stack traces.

## 4. Security, Assets & Environment

- Validate environment variables with `astro:env` schema definitions rather than raw `process.env` reads in components.
- Optimize images with `<Image />` from `astro:assets`, providing explicit `alt`, `width`, and `height`.
- Never embed private API keys in client-hydrated islands or `PUBLIC_*` variables.

## 5. Verification

```sh
npx astro check
npm test
npm run build
```

> Source & updates: [HelperSetu/coding-playbooks](https://github.com/HelperSetu/coding-playbooks) · Star on GitHub if helpful.
