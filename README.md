# Orbit — Interactive 3D Laptop Store

A browser-based laptop catalog that combines a shopping interface with an interactive 3D product viewer. Users can examine the laptop models and explore their internal components before adding products to a demo cart.

**Scope:** Frontend showcase / store prototype; no live payment or order backend.

## Features

- Custom 3D rendering and interactive rotation, zoom and exploded views.
- Three product models with individual component details.
- Catalog, product selection and cart quantity controls.
- Blender source files and exported OBJ/MTL models with texture assets.

## Tech stack

TypeScript, WebGL, HTML, CSS, Blender; dependency-free Node.js development and build scripts.

## Repository structure

- `src/laptop.ts` — 3D renderer and camera mathematics
- `src/obj.ts` — model loader
- `src/parts.ts` — product and component definitions
- `src/store.ts` — catalog, viewer and cart interactions
- `public/models/` — exported assets
- `blender/` — editable model sources

## Getting started

Node.js 24 is used by the repository's Pages workflow.

```bash
npm run dev
npm run build
```

The development server prints its local address. The production build is handled by `scripts/build.mjs`.

## Deployment

A GitHub Pages workflow is included in `.github/workflows/pages.yml`.

## Project status

This overview describes the repository as it exists in source control. A successful build, deployment and production readiness have not been independently verified.
