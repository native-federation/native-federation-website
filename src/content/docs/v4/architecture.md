# Architecture Overview

> A bird's-eye view of Native Federation — how the Core, Adapters, Runtime and Orchestrator fit together to enable framework-agnostic Micro Frontends.

Native Federation is organized into four cooperating layers. Each has a single responsibility and a narrow contract with its neighbors — so you can replace any one of them (your framework, your bundler, or your runtime) without touching the others.

## The Four Layers

| Layer | Lives at | Runs | Responsibility |
| --- | --- | --- | --- |
| [**Core**](core/index.md) | `@softarc/native-federation` | build time | Normalizes the federation config, bundles shared dependencies and exposed modules, and emits `remoteEntry.json` + the import map. Computes the externals your own bundler must leave unresolved. Bundler-agnostic. |
| [**Adapters**](adapters/index.md) | Angular / esbuild / Vite … | build time | Plug a specific bundler or framework into the Core via the `NFBuildAdapter` contract. Often ship a higher-level API, schematics or CLI integration on top. First-party adapters exist for [Angular](angular-adapter/index.md) and [esbuild](adapters/esbuild/index.md); there is a community [Vite plugin](https://www.npmjs.com/package/@gioboa/vite-module-federation), and [you can build your own](adapters/build-your-own.md). |
| [**Runtime**](runtime/index.md) _(deprecated)_ | in the browser | run time | The original runtime, now end-of-life. Reads `remoteEntry.json` files, constructs a combined import map, and loads remote modules on demand. Small, framework-agnostic — superseded by the Orchestrator. |
| [**Orchestrator**](orchestrator/index.md) | in the browser and in Node | run time | The runtime for v4. Same `remoteEntry.json` contract, plus semver-range resolution for shared dependencies and persistent caching in browser storage. Runs during SSR through its `/node` entry. |

## How They Fit Together

```
                 ┌─────────────────────┐      plugs in      ┌────────────┐
                 │         Core        │ ◄───────────────── │  Adapter   │
                 │ (federationBuilder) │                    │  (esbuild, │
                 │                     │ ──────────────────►│  Angular)  │
                 └──────────┬──────────┘   delegates build  └────────────┘
                            │
                            │ exposes remoteEntry.json + remotes + shared external bundles
                            │
                            ▼
          ┌──────────────────────────────────────┐
          │   Runtime   ─or─   Orchestrator      │
          │ (initFederation, loadRemoteModule)   │
          └──────────────────────────────────────┘
                         in the browser
```

## Build Steps

At a very high level, building a Native Federation micro frontend goes through five stages. The Core orchestrates; the Adapter does the actual bundling.

1. **Init & normalize** — the Core loads `federation.config.(m)js`, merges it with the project's `FederationOptions` and `package.json`, and registers the Adapter.
2. **Compute externals** — derive the list of shared packages and `tsconfig` path mappings that the host bundler must leave unresolved, so the browser can later wire them through the import map.
3. **Bundle shared dependencies** — split shared entries by platform (`browser` / `node`) and bundling strategy (`default` / `package` / `separate`), then hand each group to the Adapter. Results are checksum-cached so unchanged externals are reused on the next build.
4. **Bundle exposed modules & mapped paths** — compile every `exposes` entry plus any monorepo-internal libraries referenced via `paths`, again via the Adapter.
5. **Emit federation artifacts** — write `remoteEntry.json` (name, shared metadata, exposes, chunks) and `importmap.json` into the project's `dist` folder. The Orchestrator reads `remoteEntry.json` and builds its own import map from it; [`importmap.json`](core/artifacts.md#importmapjson) is for pages without the runtime.

What happens in the browser after that is described in [The Mental Model](mental-model.md#how-the-pieces-line-up-at-runtime).

> **Note:** If you only remember one thing: the Core and Runtime speak a simple contract — `remoteEntry.json` plus an import map. Everything else (which bundler, which framework, which runtime) is swappable.

## Where to Go Next

- [The Mental Model](mental-model.md) — why the pieces are shaped this way.
- [Terminology](terminology.md) — canonical glossary for the terms used above.
- [Coming from Module Federation?](/docs/v3/example/) — the working reference implementation, ported from the webpack Module Federation example.
