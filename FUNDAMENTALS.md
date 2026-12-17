# Astro fundamentals for this portfolio

## 1. Pages are files

Every file in `src/pages/` becomes a URL. `about.astro` becomes `/about/`.
The dynamic file `projects/[...id].astro` creates one page for every project.

## 2. The component script runs at build time

An `.astro` file has two parts. Code between `---` fences runs while building:

```astro
---
const title = 'Shahd';
---
<h1>{title}</h1>
```

The browser receives `<h1>Shahd</h1>`, not that TypeScript.

## 3. Layouts share page structure

`BaseLayout.astro` owns the document, navigation, metadata and footer. Its
`<slot />` is where each page inserts its unique content.

## 4. Content collections validate Markdown

`src/content.config.ts` defines the allowed project fields. Each Markdown file
contains frontmatter for structured data and a Markdown body for long-form
copy. An invalid `hairRegion` makes the build fail instead of publishing bad
data.

## 5. React is opt-in

React components render as static HTML unless a `client:*` directive hydrates
them. On the homepage:

```astro
<PortraitIsland client:visible />
```

means “load React and Three.js only when this portrait approaches the
viewport.” The rest of the page ships no React runtime.

## 6. Build means publishable files

`npm run build` creates `dist/`, containing only HTML, CSS, JavaScript and
assets. That directory can be hosted by GitHub Pages without PHP or a database.
