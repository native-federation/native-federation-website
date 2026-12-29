# Node.js / SSR

> Run the orchestrator's full pipeline server-side. `@softarc/native-federation-orchestrator/node` is a drop-in Node entry that resolves federated modules through `module.register()` instead of an HTML `<script type="importmap">` tag.

The `/node` subpath gives you the same orchestrator runtime — version resolver, SRI verification, shared-scope handling — running in a Node process. Use it for SSR, edge rendering, integration tests, server-side prerendering, or any other long-lived Node runtime that needs to import federated modules.

It replaces the deprecated [`@softarc/native-federation-node`](https://www.npmjs.com/package/@softarc/native-federation-node) package; see [Migrating](#migrating) below.

## Prerequisites

- **Node.js ≥ 22.** The loader is installed with [`module.register()`](https://nodejs.org/api/module.html#moduleregisterspecifier-parenturl-options). Node 26 prints a `DEP0205` deprecation warning for it; the loader still works.
- The host application is run as an ES module (`"type": "module"` in your `package.json` or a `.mjs` entry file).
- One or more remotes that publish a `remoteEntry.json` — either reachable over http(s) or available on the local filesystem.

## Quick start

```bash
npm install -E @softarc/native-federation-orchestrator@5.0.0-next.4
```

```js
import { initNodeFederation } from '@softarc/native-federation-orchestrator/node';

await initNodeFederation('./dist/browser/federation.manifest.json', {
  hostRemoteEntry: './dist/browser/remoteEntry.json',
});

// All subsequent imports go through the federation import map.
await import('./server.mjs');
```

That's the whole integration. The first call:

1. Loads the manifest (from disk, http, or an inline object).
2. Loads each remote's `remoteEntry.json` (from disk or http). v5 entries are read as they are; for v4 ones, see [Remotes built with Native Federation 4](#v4-remotes).
3. Builds a W3C-spec import map exactly as the browser orchestrator does — running the same version resolver, integrity checks, and shared-scope logic.
4. Installs a Node loader hook (`module.register`) and hands it the resolved import map over a `MessageChannel`.
5. Resolves once the loader has acknowledged the map (10-second acknowledgement timeout, after which the call rejects).

After that, any bare specifier matching the import map — whether produced by `loadRemoteModule(...)` or written directly as `import 'team/remote-a/./Hello'` — is rewritten by the loader and fetched from disk or over http as needed.

## Manifest and remote sources

| Where | http(s) URL | `file://` URL | Filesystem path |
| --- | --- | --- | --- |
| The manifest (first argument) | Yes | Yes | Yes |
| `hostRemoteEntry` | Yes | Yes | Yes |
| A remote's URL inside the manifest | Yes | Yes | **No** |

http(s) URLs are fetched with the global `fetch`, everything else is read from disk. A relative path is relative to `process.cwd()`.

> **Important:** Inside the manifest, always write a full URL, whether the manifest is a file or an object. The URL decides where the remote's modules load from, and with a path its shared packages or chunks are not found. Use `pathToFileURL` for a remote on disk.

You can also pass the manifest as a JavaScript object to skip the load step entirely:

```js
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

await initNodeFederation(
  {
    'team/remote-a': 'https://cdn.example.com/remote-a/remoteEntry.json',
    'team/remote-b': pathToFileURL(resolve('dist/browser/remote-b/remoteEntry.json')).href,
  },
  {
    hostRemoteEntry: './dist/browser/remoteEntry.json',
  }
);
```

The manifest, its entries and the host entry can be pinned to an SRI hash the same way as in the browser:

```js
await initNodeFederation(
  {
    'team/remote-a': {
      url: 'https://cdn.example.com/remote-a/remoteEntry.json',
      integrity: 'sha384-…',
    },
  },
  {
    hostRemoteEntry: {
      url: './dist/browser/remoteEntry.json',
      integrity: 'sha384-…',
    },
  }
);
```

If the manifest is a file or URL instead of an object, pin the manifest itself with `manifestIntegrity: 'sha384-…'`. The loader does not check modules against the hashes in `remoteEntry.json`. See [Security — Pinning `remoteEntry.json` and `manifest.json`](security.md#pinning-remoteentryjson-and-manifestjson).

### <a id="v4-remotes"></a> Remotes built with Native Federation 4

As in the browser, pass the [converter](configuration.md#v4-remotes) to load remotes built with v4 or v3 next to v5 ones:

```js
import { initNodeFederation } from '@softarc/native-federation-orchestrator/node';
import { convertV4RemoteEntry } from '@softarc/native-federation-orchestrator/v4';

await initNodeFederation('./dist/browser/federation.manifest.json', {
  convertLegacyRemoteEntryFn: convertV4RemoteEntry,
});
```

Without it, such a remote is skipped. The default logger prints nothing, so pass `logger: consoleLogger` and `logLevel: 'warn'` to see why.

## API

```ts
import {
  initNodeFederation,
  type InitNodeFederationOptions,
} from '@softarc/native-federation-orchestrator/node';
import type {
  NativeFederationResult,
  FederationManifest,
} from '@softarc/native-federation-orchestrator';

declare function initNodeFederation(
  remotesOrManifestUrl: string | FederationManifest,
  options?: InitNodeFederationOptions
): Promise<NativeFederationResult>;
```

`InitNodeFederationOptions` extends the browser `NFOptions` shape (see the [Configuration Guide](configuration.md) for the full set) with one server-only field:

```ts
export type InitNodeFederationOptions = NFOptions & {
  hostInstances?: HostInstancesOption;
};
```

`hostInstances` bridges the host's shared singletons into the loader so a remote's `import '@angular/core'` resolves to the host's already-loaded instance — see [Bridging host singletons](#host-instances). The Node entry also pre-wires sensible server-side defaults:

| Concern               | Default on Node                                                                       |
| --------------------- | ------------------------------------------------------------------------------------- |
| `setImportMapFn`      | Posts the map to the loader thread over a `MessageChannel` — no DOM mutation.         |
| `loadModuleFn`        | `(url) => import(url)` — Node's native dynamic import.                                |
| `reloadBrowserFn`     | No-op.                                                                                |
| `preloadModulesFn`    | `noPreload`: `import()` would evaluate the module, so nothing is fetched ahead.       |
| Storage               | In-memory (`globalThisStorageEntry`) — the SSR process is long-lived; no disk needed. |
| SSE (build watching)  | Disabled and stubbed out — HMR is a browser concern.                                  |
| Manifest provider     | fs-aware (`file://` or bare path), falls back to `fetch` for http(s).                 |
| Remote-entry provider | fs-aware, same fallback to `fetch`.                                                   |

Anything in `options` overrides the default. The returned `NativeFederationResult` has the same members as the browser one — `loadRemoteModule`, `load`, `preloadRemoteModule` (a no-op unless you pass a `preloadModulesFn`), `initRemoteEntry` ([don't use it on Node](#adding-remotes)), `as<T>()`, `config`, and `adapters`.

## How the loader works

`initNodeFederation` registers a customization hook (an ESM [loader](https://nodejs.org/api/module.html#customization-hooks)) that runs in its own worker thread and gets the import map over a `MessageChannel`.

The loader hosts a W3C-compatible import-map resolve algorithm. For every `import(...)` call from user code, the `resolve` hook:

1. If the specifier is a **bridged host instance** (see [below](#host-instances)), short-circuits it to a synthetic `nf-host:<specifier>` URL — these win over the import map.
2. Otherwise walks `scopes` matching the parent URL and falls back to top-level `imports`, matching by exact specifier first then by trailing-slash prefix.
3. With no import-map match, resolves a relative specifier (a sibling chunk) against its parent, and passes an absolute `http(s)://` specifier through as-is. A bare specifier imported from an http(s) module that the import map doesn't cover fails with `Unable to resolve '<spec>' imported from <parent>: not in the import map`.
4. Short-circuits any `http(s)://` result, and passes everything else on to the default resolver.

Only federated modules — import-map targets and the relative chunks they import — are marked as ESM. Everything else, such as the host's own npm dependencies, keeps Node's own format detection, so a package that resolves to CommonJS (rxjs 7 under the `node` condition, for one) loads as CommonJS.

The `load` hook then handles three cases:

- `nf-host:<spec>` → synthesizes a tiny ES module re-exporting from the host's instance (see [below](#host-instances)).
- `http(s)://…` → short-circuits the default loader and fetches the source over the wire. A remote module that doesn't respond within 30 s (a fixed limit) fails the import with an error naming the URL, instead of hanging. A URL served by the same Node process can never answer, since that process is waiting on the import.
- `file://` / `node:` / everything else → falls through normally.

> **Note:** The acknowledgement round-trip has a fixed
> 10-second timeout. If the loader thread fails to ack —
> e.g. because it crashed or was forcibly unregistered — `initNodeFederation`
> rejects with an explicit `node-loader.client` error.

### <a id="adding-remotes"></a> Adding a remote later

Don't use `initRemoteEntry` on Node. It sends the loader a map with only the new remote's entries, and that map replaces the current one. Shared packages and earlier remotes then fail with `Cannot find package '…'` or `not in the import map`, unless they were already loaded.

Call `initNodeFederation` again instead, with the complete manifest and the same options. The loader then gets a complete map:

```js
const { loadRemoteModule } = await initNodeFederation({ ...manifest, 'team/remote-c': url }, options);
```

## <a id="host-instances"></a> Bridging host singletons (`hostInstances`)

In development the host often runs from its own `node_modules`, so its `@angular/core` is loaded outside the import map. The remotes resolve `@angular/core` through the import map, to a **second** copy in the same process. That breaks singletons: in Angular you get `NG0203` ("inject() must be called from an injection context"). `hostInstances` closes that gap by routing the remotes' imports to the host's *already-loaded* instances.

Pass a `load` function. It is called for every entry point of every shared singleton in the host's `remoteEntry.json`, so `hostRemoteEntry` must be set too:

```js
await initNodeFederation('./dist/browser/federation.manifest.json', {
  hostRemoteEntry: './dist/browser/remoteEntry.json',
  hostInstances: { load: specifier => import(specifier) },
});
```

To bridge only some packages, return `undefined` for the others. They resolve through the import map:

```js
hostInstances: {
  load: specifier => (specifier.startsWith('@angular/') ? import(specifier) : undefined),
},
```

If a package is bundled into the host itself, `import(specifier)` loads a second copy. Hand over the instances the host already holds instead:

```js
import * as core from '@angular/core';
import * as common from '@angular/common';

const modules = { '@angular/core': core, '@angular/common': common };
// …
hostInstances: { load: specifier => modules[specifier] },
```

- Write `load` in the host's own entry file: an `import()` resolves from the file it is written in.
- Use it in development only. `load` runs before the import map exists, so an `import()` gets whatever `node_modules` holds. In production, the host and its remotes resolve shared packages through one import map, which already gives one instance of each.
- `initNodeFederation` rejects when `load` or `hostRemoteEntry` is missing.
- A bridged package skips version resolution and integrity checks, and its exports are copied once. Don't bridge a package that reassigns its exports later.

What `initNodeFederation` does when `hostInstances` is set (before the main init flow):

1. `resolveHostInstances(...)` calls `load` for each entry point and builds a map of `specifier → module namespace`.
2. Those namespaces are published on `globalThis.__NF_HOST_INSTANCES__`.
3. The export *key names* per specifier are pushed to the loader hook.

From then on the loader bridges any matching import:

```
remote SSR code:  import { inject } from '@angular/core'
        │
        ▼  resolve(): '@angular/core' is a host instance → nf-host:%40angular%2Fcore  (shortCircuit)
        ▼  load():    synthesize  export const inject = globalThis.__NF_HOST_INSTANCES__['@angular/core'].inject
        ▼
   resolves to the host's already-loaded @angular/core  ✔ single instance
```

The synthesized module re-exports every captured key (named exports plus `default`), so a remote's `import '@angular/core'` returns the *same* object the host loaded — one core, no duplication. When `load` fails or returns something that is not an object or a function, that specifier is skipped with a warning and resolves through the import map.

## What is *not* on the Node entry

These are deliberately omitted because they make no sense server-side:

- **SSE (`buildNotificationsEndpoint`).** The hook is wired to a no-op; setting `sse: true` on the Node entry has no effect.
- **`localStorageEntry` / `sessionStorageEntry`.** Storage defaults to in-memory; the browser storages don't exist on Node.
- **Trusted Types.** Node has no Trusted Types — the import-map config simply skips that pipeline.
- **`es-module-shims` / `useShimImportMap`.** No need; Node loader hooks resolve everything.

If you pass a custom `setImportMapFn` or `loadModuleFn` you take over from the defaults. The loader hook is still registered (and `hostInstances` still uses it), but with a custom `setImportMapFn` it never receives an import map.

## <a id="migrating"></a> Migrating from `@softarc/native-federation-node`

The deprecated package can be replaced one-for-one.

```diff
- import { initNodeFederation } from '@softarc/native-federation-node';
+ import { initNodeFederation } from '@softarc/native-federation-orchestrator/node';

  await initNodeFederation({
-   remotesOrManifestUrl: './dist/browser/federation.manifest.json',
-   relBundlePath: '../browser',
+ });
+
+ await initNodeFederation('./dist/browser/federation.manifest.json', {
+   hostRemoteEntry: './dist/browser/remoteEntry.json',
+ });
```

Notable differences:

- The signature is `initNodeFederation(manifest, options)` to match the browser `initFederation`, rather than a single options bag.
- `relBundlePath` is gone. Point `hostRemoteEntry` directly at your host's `remoteEntry.json` (path, `file://`, or http URL).
- The package no longer writes `node.importmap` or `federation-resolver.mjs` to your cwd. Everything is handed to the loader in-memory via `MessageChannel`.
- Version resolution, shared scopes, and integrity checks on the manifest and `remoteEntry.json` work on the server as they do in the browser — none of these existed in the old package.

The old `nfstart` CLI is not ported. If you previously relied on it, replace it with a three-line entry script — see the [Quick start](#quick-start) above.

## Example: SSR bootstrap

```js
// server.entry.mjs
import { initNodeFederation } from '@softarc/native-federation-orchestrator/node';
import { consoleLogger } from '@softarc/native-federation-orchestrator/options';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const BROWSER = resolve(process.cwd(), 'dist/browser');

await initNodeFederation(
  pathToFileURL(resolve(BROWSER, 'federation.manifest.json')).href,
  {
    hostRemoteEntry: pathToFileURL(resolve(BROWSER, 'remoteEntry.json')).href,
    logger: consoleLogger, // the default logger prints nothing
    logLevel: 'warn',
  }
);

// Now bring up the actual server — any of its imports that resolve to a
// federated module go through the loader.
await import('./server.mjs');
```

## Example: integration tests

The Node entry is also handy as a way to load federated modules from a test runner without standing up a browser:

```js
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { initNodeFederation } from '@softarc/native-federation-orchestrator/node';

const { loadRemoteModule } = await initNodeFederation(
  { 'team/remote-a': pathToFileURL(resolve('dist/browser/remote-a/remoteEntry.json')).href },
  { hostRemoteEntry: './dist/browser/remoteEntry.json' }
);

const { greet } = await loadRemoteModule('team/remote-a', './Hello');
expect(greet('world')).toBe('hello, world!');
```

## See also

- [The orchestrator node docs](https://github.com/native-federation/orchestrator/blob/v5.0.0-next.4/docs/node.md) — the upstream version of this page.
- [Configuration](configuration.md) — the full `initFederation` options surface; the Node entry accepts the same shape.
- [Security — Subresource Integrity](security.md#subresource-integrity) — pinning the manifest and `remoteEntry.json` works the same way on Node as in the browser. Modules are not checked on Node.
