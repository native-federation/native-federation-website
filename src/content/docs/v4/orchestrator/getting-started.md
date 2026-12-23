# Getting Started with the Orchestrator

> Integrate the @softarc/native-federation-orchestrator into any HTML page — from the drop-in quickstart bundle to a fully customized orchestrator script.

This page walks through three ways to wire the orchestrator into a host — the drop-in **quickstart** bundle for plain HTML pages, the **event registry** for race-free module loading, and a fully custom **orchestrator script** you bundle yourself for production.

> **Note:** The orchestrator is a _host-side_ library. Your remotes are still built the usual way ([Angular adapter](../angular-adapter/index.md), [esbuild adapter](../adapters/esbuild/index.md), …) and just need to publish a standard `remoteEntry.json`.

## Prerequisites

- Basic HTML and JavaScript.
- One or more remotes that publish a `remoteEntry.json` (built with `@softarc/native-federation` v3 or v4).

## 1. Quickstart — drop-in HTML

The simplest integration uses the pre-built `quickstart.mjs` runtime and a declarative manifest in the DOM. No npm install, no bundler — everything lives in the HTML.

```html
<!DOCTYPE html>
<html>
  <head>
    <title>My Application</title>

    <!-- Define your remotes -->
    <script type="application/json" id="mfe-manifest">
      {
        "team/mfe1": "http://localhost:3000/remoteEntry.json",
        "team/mfe2": "http://localhost:4000/remoteEntry.json"
      }
    </script>

    <!-- Load remote modules once the orchestrator is ready -->
    <script>
      window.addEventListener(
        'mfe-loader-available',
        e => {
          e.detail.loadRemoteModule('team/mfe1', './Button');
          e.detail.loadRemoteModule('team/mfe2', './Header');
        },
        { once: true }
      );
    </script>

    <!-- Include the orchestrator -->
    <script src="https://unpkg.com/@softarc/native-federation-orchestrator@4.12.0/quickstart.mjs"></script>
  </head>
  <body>
    <my-header></my-header>
    <my-button>Click me</my-button>
  </body>
</html>
```

### Three pieces, three responsibilities

**The manifest** (`<script type="application/json" id="mfe-manifest">`) tells the orchestrator where every remote lives. The `id="mfe-manifest"` is required — `quickstart.mjs` specifically looks up that element. Each key must equal the `name` in that remote's `federation.config`; otherwise the remote is registered under its own name. Each value is the URL of a `remoteEntry.json`, or an object that also [pins it to an SRI hash](configuration.md#manifest). A remote on another origin must send CORS headers, otherwise the browser blocks it.

> **Note:** In production, you'll often fetch the manifest from a discovery service (feature-flag backend, micro-frontend registry, tenant-aware feed) rather than hard-coding it. The quickstart can fetch it too: `<meta name="mfe-feed" content="URL">` wins over the `mfe-manifest` element. For more control, use the [custom implementation](#custom-implementation) below and pass `initFederation` a URL instead of an object.

**The event handler** listens for `mfe-loader-available`. Initialization is asynchronous — the orchestrator fetches every `remoteEntry.json`, resolves shared versions, writes the import map, and only then fires the event with `{ loadRemoteModule }` attached to `event.detail`. The `{ once: true }` flag avoids double-wiring.

**The runtime script** performs all the orchestration work. It must appear _after_ the manifest and the event listener in the DOM — it runs immediately and fires the event as soon as the import map is live.

### Rendering the components

Remotes typically register [custom elements](https://developer.mozilla.org/en-US/docs/Web/API/Web_components) when their module executes. The elements in your HTML stay empty until the corresponding module loads — which happens inside `loadRemoteModule`.

## 2. Avoiding race conditions — the event registry

Native DOM events are fire-and-forget: a listener attached after the event fires never hears it. For hosts that add listeners late (framework bootstrap, async imports, user navigation) the orchestrator ships a small **event registry** that replays the ready event and resolves promises retroactively.

```html
<!DOCTYPE html>
<html>
  <head>
    <title>My Application</title>

    <!-- 1. Init the registry BEFORE any consumers -->
    <script src="https://unpkg.com/@softarc/native-federation-orchestrator@4.12.0/init-registry.mjs"></script>

    <!-- 2. Manifest -->
    <script type="application/json" id="mfe-manifest">
      {
        "team/mfe1": "http://localhost:3000/remoteEntry.json",
        "team/mfe2": "http://localhost:4000/remoteEntry.json"
      }
    </script>

    <!-- 3. Consumer can register whenever — even after ready -->
    <script>
      window.__NF_REGISTRY__.onReady('orch.init-ready', ({ loadRemoteModule }) => {
        loadRemoteModule('team/mfe1', './Button');
        loadRemoteModule('team/mfe2', './Header');
      });
    </script>

    <!-- 4. The orchestrator -->
    <script src="https://unpkg.com/@softarc/native-federation-orchestrator@4.12.0/quickstart.mjs"></script>
  </head>
  <body>
    <my-header></my-header>
    <my-button>Click me</my-button>
  </body>
</html>
```

> **Note:** The registry is also a clean channel for remote-to-remote communication after initialization — any module can `emit` and any other can `onReady`. See the [Event Registry](event-registry.md) reference for the full API.

> [!WARNING] **The event registry is deprecated** and removed in v5. For communication between micro frontends, use the [Communication](../communication/index.md) bus instead. From orchestrator 4.10.1 on, the quickstart also announces `orch.init-ready` on that bus — see [Migrating from the Registry](../communication/migrating-from-registry.md).

> **Important:** `window.__NF_REGISTRY__` only exists after `init-registry.mjs` runs (or after you call `createRegistry` yourself in a custom orchestrator setup). If the script tag is missing, the orchestrator quietly falls back to the legacy `mfe-loader-available` `CustomEvent` and any consumer that calls `__NF_REGISTRY__.onReady(...)` will throw. See [Event Registry — Installation](event-registry.md#installation).

## <a id="custom-implementation"></a> 3. Custom orchestrator — production builds

For production-grade hosts you usually want a bundled orchestrator you control: custom loggers (Sentry, Bugsnag), remote discovery over HTTP, integration with a framework bootstrap, explicit error handling. That's what `initFederation` is for.

### Install

```bash
npm install @softarc/native-federation-orchestrator es-module-shims
```

[es-module-shims](https://www.npmjs.com/package/es-module-shims) polyfills [import maps](https://caniuse.com/import-maps) for older browsers and is also needed for the orchestrator's dynamic-init flow. Even when targeting modern browsers, including it broadens compatibility.

### Write the orchestrator script

```ts
// src/orchestrator.ts
import 'es-module-shims';
import { initFederation } from '@softarc/native-federation-orchestrator';
import { consoleLogger, useShimImportMap } from '@softarc/native-federation-orchestrator/options';

const manifest = {
  'team/button': 'http://localhost:3000/remoteEntry.json',
  'team/header': 'http://localhost:4000/remoteEntry.json',
};

const { loadRemoteModule } = await initFederation(manifest, {
  ...useShimImportMap({ shimMode: true }),
  logger: consoleLogger,
  logLevel: 'warn', // a remote that cannot be reached is skipped with a warning
});

// Not awaited together: one remote that fails must not hold back the others.
const load = (remote: string, module: string) =>
  loadRemoteModule(remote, module).catch(error => console.error(`${remote} is unavailable`, error));

load('team/button', './Button');
load('team/header', './Header');
```

`initFederation` accepts either an inline manifest object or a URL string that points to a remote manifest file; both forms return a promise that resolves with the loader API (see [Loading remote modules](#load-remote-module)).

### Embed it in the host page

```html
<!DOCTYPE html>
<html>
  <head>
    <title>Application</title>
    <script type="esms-options">{ "shimMode": true }</script>
  </head>
  <body>
    <my-header></my-header>
    <my-button>Click me</my-button>

    <script type="module" src="./orchestrator.js"></script>
  </body>
</html>
```

The bundle contains es-module-shims, so don't load it from a CDN as well. The `esms-options` tag must come before the script: in shim mode, es-module-shims loads the remotes, which lets the orchestrator add import maps after the page has loaded.

### Bundling the orchestrator

Produce a single file so the host only loads one script. Any bundler works — esbuild is the lightest:

```js
// build.js
import * as esbuild from 'esbuild';

await esbuild.build({
  entryPoints: ['src/orchestrator.ts'],
  bundle: true,
  format: 'esm',
  outfile: 'dist/orchestrator.js',
  minify: true,
  platform: 'browser',
  target: 'es2022',
});
```

## <a id="load-remote-module"></a> Loading remote modules

`initFederation` resolves with a `NativeFederationResult` that exposes seven properties. `loadRemoteModule`, `load`, and both functions inside `as<T>()` all delegate to the same underlying loader — they only differ in their TypeScript types.

```ts
const {
  loadRemoteModule,   // <T = unknown>(remoteName, exposedModule) => Promise<T>
  load,               // alias of loadRemoteModule
  as,                 // typed-loader factory: <T>() => { loadRemoteModule, load }
  preloadRemoteModule, // (remoteName, exposedModule) => void — fetch a module and its chunks ahead of its load
  config,             // resolved ConfigContract (logger, storage, import-map fns)
  adapters,           // DrivingContract — the cache repos + providers + browser/sse
  initRemoteEntry,    // (url, name?) => Promise<NativeFederationResult> — dynamic init
} = await initFederation(manifest, { /* options */ });

// Side-effectful loading (e.g. custom-element registration)
await loadRemoteModule('team/button', './Button');
await load('team/button', './Button');                              // identical

// Typed loading (TypeScript) — generic on the call
const btn1 = await loadRemoteModule<ButtonModule>('team/button', './Button');

// Typed loading — scoped factory (handy when you reuse the same type)
const typed = as<ButtonModule>();
const btn2 = await typed.loadRemoteModule('team/button', './Button');

// Read the resolved configuration
console.log(config);
```

### Binding the module type to a loader variable

`loadRemoteModule` is the generic call signature `<T = unknown>(remoteName, exposedModule) => Promise<T>`, exported as the type `LoadRemoteModule`. When you pass a loader through DI (or to a framework bootstrap) and want every call site to be typed without re-specifying the generic, use `LoadRemoteModuleOf<T>` to lock the return type onto the variable itself:

```ts
import {
  LoadRemoteModule,        // <T = unknown>(name, exposed) => Promise<T>
  LoadRemoteModuleOf,      // (name, exposed) => Promise<T>  — T baked in
} from '@softarc/native-federation-orchestrator';

const { loadRemoteModule } = await initFederation(manifest);

// Generic on the call — each site picks its own T
const btn = await loadRemoteModule<ButtonModule>('team/button', './Button');

// Or bind T to the variable, then call without the generic
const loadButton: LoadRemoteModuleOf<ButtonModule> = loadRemoteModule;
const btn2 = await loadButton('team/button', './Button'); // typed as ButtonModule
```

`config` is the `ConfigContract` — the merged result of your options and the library defaults. It exposes the active logger, storage handle and import-map functions, so you can reach the orchestrator's internals from anywhere without re-creating them.

`adapters` is the `DrivingContract`: direct handles to `remoteInfoRepo`, `sharedExternalsRepo`, `scopedExternalsRepo`, `sharedChunksRepo`, the manifest and remote-entry providers, and the browser/SSE adapters. Use it to introspect the caches described in [Architecture — caches](architecture.md#caches).

`preloadRemoteModule(remoteName, exposedModule)` fetches an exposed module and its static chunks ahead of its load, for example on hover or when a route is about to open. It never throws. See [Configuration — Preloading](configuration.md#preloading).

`initRemoteEntry(remoteEntryUrl, remote?)` adds a remote after the initial load and resolves with the same `NativeFederationResult` shape (so the chain can continue). The second argument can be either a remote name string or a `RemoteRef` object — the same shape used inside the manifest:

```ts
// Plain name
await initRemoteEntry('http://localhost:5000/remoteEntry.json', 'team/dashboard');

// RemoteRef — also pins the remoteEntry.json against an SRI hash
await initRemoteEntry('http://localhost:5000/remoteEntry.json', {
  name: 'team/dashboard',
  integrity: 'sha384-…',
});
```

See [Dynamic init](version-resolver.md#dynamic-init) for the rules and constraints.

## Configuration at a glance

[Configuration](configuration.md) documents every option, with defaults. The ones most hosts look at first:

| Option | Default | What to know |
| --- | --- | --- |
| [`storage`](configuration.md#storage) | In memory | Lost on reload. A multi-page, server-rendered host wants `sessionStorageEntry`, so the resolved versions survive navigation. |
| [`...useShimImportMap({ shimMode: true })`](configuration.md#import-map) | Native import maps | Supports older browsers, and [dynamic init](version-resolver.md#dynamic-init) on them. |
| [`logger`, `logLevel`](configuration.md#logging) | Nothing is logged | `consoleLogger` with `'warn'` shows what was skipped. A custom logger connects the orchestrator to Sentry, Bugsnag or your own telemetry. |
| [`hostRemoteEntry`](configuration.md#host) | Off | Makes the host's own shared versions win over every remote's: use it to lock Angular, React or a design system across the page. |

All four together, for a host whose pages reload on navigation:

```ts
import 'es-module-shims';
import { initFederation } from '@softarc/native-federation-orchestrator';
import {
  consoleLogger,
  sessionStorageEntry,
  useShimImportMap,
} from '@softarc/native-federation-orchestrator/options';

const { loadRemoteModule } = await initFederation('/federation.manifest.json', {
  // The host's own shared packages win over those of the remotes.
  hostRemoteEntry: { url: './remoteEntry.json' },

  // Keep the resolved versions while the user moves between pages.
  storage: sessionStorageEntry,
  // Fetch every remoteEntry.json again on a page load, so a remote redeployed at the same URL is picked up.
  profile: { overrideCachedRemotesIfURLMatches: true },

  ...useShimImportMap({ shimMode: true }),

  logger: consoleLogger,
  logLevel: 'warn',
});
```

Leave out `hostRemoteEntry` if the host has no federation build of its own. Leave out `profile` if every deploy of a remote gets its own URL: then the stored entries save a request per remote. See [Remote cache override behavior](version-resolver.md#remote-cache-override-behavior).

## Releasing a remote

1. Upload the hashed files first and `remoteEntry.json` last.
2. Keep the old files: open tabs, and other remotes that share a package from this build, still load them.
3. Serve `remoteEntry.json` and the manifest with `Cache-Control: no-cache`. Hashed files never change, so they can be cached for good.

## Framework integration

The orchestrator only needs a browser and a script tag, so it drops into any framework. The pattern is always the same: initialize first, bootstrap second.

### Host with its own shared packages

In Angular, use the [Angular adapter](../angular-adapter/runtime.md), which does this for you. Elsewhere, start with an entry that loads the rest of the host through the orchestrator:

```ts
// src/main.ts
import 'es-module-shims';
import { initFederation } from '@softarc/native-federation-orchestrator';
import { useShimImportMap } from '@softarc/native-federation-orchestrator/options';

initFederation(
  {},
  {
    hostRemoteEntry: './remoteEntry.json',
    ...useShimImportMap({ shimMode: true }),
  }
)
  .then(async nf => {
    const app = await nf.loadRemoteModule<typeof import('./bootstrap')>(
      '__NF-HOST__',
      './bootstrap'
    );
    await app.bootstrap(nf.loadRemoteModule);
  })
  .catch(err => {
    console.error('Failed to load app!', err);
  });
```

`loadRemoteModule` routes through the orchestrator's `loadModuleFn` — in shim mode, that's `importShim`, which actually sees the import map the orchestrator just committed. A raw `import('./bootstrap')` would bypass the shim loader and miss every shared external. The `'__NF-HOST__'` name is the default assigned to `hostRemoteEntry` (override it via `hostRemoteEntry.name`), and `./bootstrap` must be listed in the host's `federation.config.mjs` under `exposes`.

```tsx
// src/bootstrap.tsx
import { createRoot } from 'react-dom/client';
import type { LoadRemoteModule } from '@softarc/native-federation-orchestrator';
import { App } from './App';

export const bootstrap = (loadRemoteModule: LoadRemoteModule) =>
  createRoot(document.getElementById('root')!).render(<App loadRemoteModule={loadRemoteModule} />);
```

React is only the example here: start your own framework in `bootstrap`, and pass `loadRemoteModule` on through props, context or dependency injection.

## Next steps

- [Architecture](architecture.md) — the domain model behind the runtime.
- [Configuration](configuration.md) — every option, with defaults.
- [Version Resolver](version-resolver.md) — how the orchestrator picks which versions to share.
