# ORBIT Laptop Store

ORBIT is a static storefront for three fictional laptops. It lets visitors inspect each laptop in 3D, open an exploded view to see its components, and try a shopping cart with sample prices in Kyrgyz som. The interface is in Russian.

## Features

- Rotate, zoom, and reset the 3D view of the Orbit Air 14, Studio 16, or Blade 16.
- Disassemble a laptop and inspect seven component groups. Select a part on the model or use the component buttons to reveal its specifications.
- Filter the catalog by category and open a laptop directly from its product card.
- Add products to the cart, adjust quantities, and see the total. The cart is saved in the current browser when local storage is available.
- Use static assembled and exploded previews when WebGL 2 is unavailable or a model fails to load. Failed downloads can be retried in the viewer.

## Demo

![ORBIT demo showing model rotation, component inspection, catalog filtering, and cart updates](docs/assets/demo.gif)

## Screenshots

![Orbit Air 14 selected in the interactive 3D viewer](docs/assets/desktop-viewer.png)

![Exploded Orbit Studio 16 with its cooling system selected and specifications visible](docs/assets/exploded-view.png)

| Catalog and category filters | Cart quantities and total |
| --- | --- |
| ![Three fictional laptops with filter and add-to-cart controls](docs/assets/catalog.png) | ![Cart containing two models and a calculated total](docs/assets/cart.png) |

[Mobile screenshot showing component inspection](docs/assets/mobile.png)

## Stack and architecture

- **React and TypeScript** render the catalog, product filters, component details, and cart.
- **Three.js** renders the Blender-exported OBJ geometry, MTL materials, and PNG textures. OrbitControls handles pointer and touch navigation, and raycasting maps model clicks to component groups.
- **CSS and WebP** provide the responsive layout, catalog thumbnails, and static viewer previews.
- **Vite and GitHub Actions** build the static site. The Pages workflow builds and deploys from `main`.

```mermaid
flowchart LR
    UI["React storefront<br/>src/store.tsx"] --> Data["Products and specs<br/>src/parts.ts"]
    UI --> Storage["Browser localStorage"]
    UI --> Viewer["Viewer controls and state<br/>src/viewer.tsx"]
    Viewer --> Renderer["Three.js renderer and part picking<br/>src/laptop.ts"]
    Viewer --> Loader["OBJ and MTL loaders<br/>src/obj.ts"]
    Loader --> Renderer
    Loader --> Files["OBJ, MTL, PNG and WebP<br/>public/"]
    Files --> Preview["Standalone preview<br/>dist/preview.html"]
    Vite["Vite build"] --> Site["Static site<br/>dist/"]
    Vite --> Preview
```

The editable Blender projects are in `blender/`. The browser uses the exported assets in `public/`.

## Run locally

Use Node.js 24 or later and npm. Install dependencies in the checkout with:

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. The first install requires access to the npm registry. The application itself requires no environment variables, backend, or credentials.

To build and serve the production output locally:

```sh
npm run build
npm run preview
```

The build runs TypeScript checks and writes the deployable site to `dist/`. For offline viewing, open `dist/preview.html` directly after building. The standalone page embeds the models, textures, and previews.

### Viewer controls

Drag to rotate, scroll or pinch to zoom, and use the visible buttons to change the zoom or reset the view. With keyboard focus on the 3D canvas, use the arrow keys to rotate, `+` and `-` to zoom, and `0` to reset. In exploded mode, the component buttons also work with a keyboard.

## Known limitations

- The catalog uses fixed demo data. Checkout, payment, delivery, accounts, and a backend are outside the current scope.
- Cart quantities are stored in one browser profile. Clearing browser storage resets the cart.
- Interactive rendering requires WebGL 2. Static previews still allow visitors to browse the component specifications.
- The 3D engine is part of the initial JavaScript bundle, and the standalone preview embeds every model and texture. Both can take longer to open on slower devices.

## Future work

- Load the 3D renderer only when needed and evaluate glTF exports to reduce startup work.
- Add repeatable browser smoke tests for model loading, fallback recovery, and cart persistence.
- Add an English interface and validate viewer controls across more browsers and physical touch devices.
