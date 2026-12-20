---
name: astro
description: >-
  Build and maintain Astro web applications using Zero-JS static defaults,
  selective client islands, server:defer islands, Content Layer API Zod schemas,
  astro:env, and astro:assets. Trigger when editing Astro pages, layouts,
  collections, RSS/sitemaps, or running astro check and build gates.
license: Apache-2.0
---

# Astro Web Playbook

## When to Use

Use when creating or updating Astro pages, layouts, content collections,
server/client islands, SEO feeds, or static/hybrid SSR builds.

## 1. Architecture & Boundaries

- **Zero-JS Baseline**: Render `.astro` components as static HTML by default.
  Only attach `client:load`, `client:visible`, or `client:idle` when browser
  interactivity is genuinely required.
- **File-Based Routing**: Keep routes under `src/pages/` (`[slug].astro` with
  `getStaticPaths()` for SSG) and shared templates in `src/layouts/`.

## 2. Core Patterns (Content, Islands & Config)

- **Content Layer API**: Define collections in `src/content.config.ts` with
  strict Zod schemas (`z.object({...})`).
- **Server Islands (`server:defer`)**: Always include a dimension-matched
  `slot="fallback"` skeleton to avoid Cumulative Layout Shift (CLS):
  ```astro
  <DynamicBadge server:defer>
    <span slot="fallback" class="skeleton-badge">Loading...</span>
  </DynamicBadge>
  ```
- **Type-Safe Env**: Validate configuration via `astro:env` rather than raw
  `process.env` reads.

## 3. Build, Assets & SEO

- Use `<Image />` from `astro:assets` with explicit `alt`, `width`, and `height`.
- Keep styles scoped in component `<style>` blocks or shared token stylesheets.
- Maintain RSS (`@astrojs/rss` in `src/pages/rss.xml.ts`) and sitemaps
  (`@astrojs/sitemap`) for content sites.

## 4. Common Pitfalls

- Hydrating static marketing sections with `client:load`, shipping unnecessary JS.
- Frontmatter fields drifting from `src/content.config.ts` Zod schemas.
- Exposing private server secrets in `PUBLIC_*` or client-island props.

## 5. Verification Checklist

- [ ] `npx astro check` passes with zero type or template diagnostics.
- [ ] `npm test` (if present) passes cleanly.
- [ ] `npm run build` succeeds and emits clean static/SSR output.

> Source & updates: [HelperSetu/coding-playbooks](https://github.com/HelperSetu/coding-playbooks) · Star on GitHub if helpful.
