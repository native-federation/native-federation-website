# Build Process

> The federationBuilder lifecycle — init, build and close — plus watch-mode rebuilds, caching and build notifications.

The `federationBuilder` object is the entry point for the core build. It wraps the underlying steps (normalize config, compute externals, bundle shared and exposed modules, write artifacts) behind `federationBuilder.init()`, which resolves to a builder with two methods: `build` and `close`. _Changed in 4.14.0:_ `init()` used to resolve to nothing; calling `federationBuilder.build()`, `federationBuilder.close()` and its accessors directly still works but is deprecated.

## Lifecycle Overview

1. **`federationBuilder.init(params)`** — load and normalize `federation.config.js`, register the bundler adapter, decide which packages are externals, and attach a federation cache. Resolves to the builder, whose `externals` list your bundler step uses to exclude them. There is one builder per process: a later `init` re-points it.
2. *Your own bundler step* — compile your application entry points. Pass `builder.externals` as externals so shared packages aren't inlined.
3. **`builder.build(opts?)`** — bundle every shared external (once, with caching), every shared mapped path, and every exposed module, then write `remoteEntry.json` and the import map. When called again on the same builder it performs an incremental rebuild.
4. **`builder.close()`** — dispose the underlying adapter (closes contexts, stops watchers, flushes caches).

## Minimal Example

```js
import * as esbuild from 'esbuild';
import * as path from 'path';
import { createEsBuildAdapter } from '@softarc/native-federation-esbuild';
import { federationBuilder } from '@softarc/native-federation';

const builder = await federationBuilder.init({
  options: {
    workspaceRoot: path.join(__dirname, '..'),
    outputPath: 'dist/shell',
    tsConfig: 'tsconfig.json',
    federationConfig: 'shell/federation.config.js',
  },
  adapter: createEsBuildAdapter({ plugins: [] }),
});

await esbuild.build({
  entryPoints: ['shell/main.ts'],
  outdir: 'dist/shell',
  bundle: true,
  format: 'esm',
  external: builder.externals,
});

await builder.build();
await builder.close();
```

## The `FederationOptions` Object

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `workspaceRoot` | `string` | yes | Path to the monorepo / workspace root; a relative path is resolved against the working directory. All other paths are resolved against it. |
| `outputPath` | `string` | yes | Directory for federation artifacts (shared bundles, `remoteEntry.json`, import map). Relative to `workspaceRoot`, or absolute. |
| `federationConfig` | `string` | yes | Path (relative to `workspaceRoot`) to `federation.config.js`. |
| `projectName` | `string` | no | Overrides the project name used for cache isolation. Defaults to the `name` field of the federation config. _Deprecated in 4.14.0:_ set `name` in the config instead. |
| `tsConfig` | `string` | no | Path to `tsconfig.json`, relative to `workspaceRoot`. Shared mappings are read from its `paths`, following `extends`. |
| `packageJson` | `string` | no | Override the `package.json` used by `fromPackageJson` / `shareAll` for dependency discovery. Relative to `workspaceRoot`. |
| `entryPoints` | `string[]` | no | Additional entry points considered when `ignoreUnusedDeps` is enabled. Defaults to the values of `exposes`. |
| `dev` | `boolean` | no | Development mode — influences bundling and enables the build-notifications endpoint. |
| `watch` | `boolean` | no | Hint to the adapter that it should set up watch mode. |
| `watchLinkedDeps` | `boolean` | no | Poll-watch shared dependencies resolved through `npm link` so rebuilding the linked library live-reloads this app. Off by default — [see below](#watching-npm-linked-shared-dependencies). |
| `verbose` | `boolean` | no | Verbose logging. _Deprecated in 4.14.0_, and not read by core: call `setLogLevel('verbose')` from `@softarc/native-federation/internal`. |
| `cacheExternalArtifacts` | `boolean` | no | Cache built shared externals across builds (default `true`). _Deprecated in 4.14.0:_ leave it out, and delete the cache folder to rebuild the shared bundles. |
| `buildNotifications` | `BuildNotificationOptions` | no | Configures the dev-only notification endpoint that tells the runtime to reload on rebuild. |

> **SRI hashes** are configured under `features.integrityHashes` in `federation.config.js` — see [Feature Flags](configuration.md#feature-flags).

### Watching npm-linked shared dependencies

A shared dependency resolved from the registry is bundled once and cached by checksum, so watching `node_modules` can never change an outcome — which is why `watchLinkedDeps` is off by default. A library you are editing through `npm link` is the exception. With the option on, the core hands that library's directory to the watcher for **polling**, because tools that rewrite their `dist` atomically (ng-packagr, for one) replace the inode and defeat `fs.watch`; a rebuild of the library then reloads this app.

With the option off, a linked library still re-bundles on the next build, it just does not live-reload. Since that is hard to tell apart from a broken setup, a watching build names the packages it is skipping:

```
Detected npm-linked shared packages: @my-org/ui. Set 'watchLinkedDeps' to true to
rebuild when they change.
```

The [content signal](caching.md#symlinked-npm-link-packages) that keeps the cache honest runs either way: `watchLinkedDeps` decides whether an edit is noticed *live*, the signal decides whether the *next* build is correct.

## Incremental Builds

The first call to `builder.build()` after `init` performs a full build. Every subsequent call on the same builder instance is treated as a rebuild and only re-runs what has changed:

```js
// initial build
await builder.build();

// file-change notification from your watcher
await builder.build({
  modifiedFiles: ['/abs/path/to/mfe1/component.ts'],
  signal: abortController.signal,
});
```

Rebuilds reuse the federation cache — already-bundled shared externals are skipped unless their checksum changes. Pass an `AbortSignal` to cancel a build mid-flight (e.g. when a newer file change arrives).

## Caching Shared Externals

Shared externals are the slowest part of a federation build, so the core caches them by default under `node_modules/.cache/native-federation/<name>`. On a cache hit the build adapter is never invoked for that bundle — the outputs are copied from the cache and their metadata is merged into `remoteEntry.json`.

- To rebuild the shared bundles, delete the cache folder. (`cacheExternalArtifacts: false` still disables the cache, but is deprecated.)
- `federationBuilder.init()` always uses the default cache folder. A custom folder still needs the deprecated low-level API: `normalizeFederationOptions(options, cache)` with `createFederationCache(path, bundlerCache?)`.

For the full mechanics — what counts as a cache hit, the checksum format, the cache layout, how to invalidate it — see [Caching](caching.md).

## Builder accessors

The builder `init()` resolves to carries these read-only properties:

| Accessor | Available after | Description |
| --- | --- | --- |
| `externals` | `init` | Array of package names to pass as `external` to your bundler. Includes the adapter's own `externals`. |
| `config` | `init` | The normalized federation config. |
| `options` | `init` | The normalized `FederationOptions`. |
| `federationInfo` | `build` | The last `FederationInfo` object that was written to `remoteEntry.json`. |
| `outputFiles` | `build` | Every file the federation build wrote into `outputPath` — entries, chunks, source maps and assets — as `{ fileName, platform }`. Use it to post-process federation output instead of globbing the folder, which also holds your app's own files. |
| `adapterData` | `build` | Per shared bundle, the data the adapter stored with it through [`cacheData`](../adapters/build-your-own.md#1-the-contract), on a cache hit too. |

## Dev-mode Build Notifications

When `dev: true` and `buildNotifications.enable: true`, the core writes a `buildNotificationsEndpoint` into `remoteEntry.json`. The runtime subscribes to that endpoint and triggers a refresh when a rebuild finishes, giving you a fast HMR-like experience without rebuilding the host.

## What Happens Inside `build()`

Under the hood, `build()` runs three phases (logged with `setLogLevel('verbose')`):

1. **Shared externals** — `bundleShared` groups shared packages by `platform` (browser / node) and by `build` mode (`default`, `separate`, `package`). Each group is bundled via the adapter and cached.
2. **Mapped paths & exposed modules** — `bundleExposedAndMappings` bundles every shared mapped path from your `tsconfig`, then every `exposes` entry, in separate bundler passes: one per [mapping bundle](configuration.md#mapping-bundles), each logged as its own step, then `mapping-or-exposed` for the exposed modules. All of them are rebuilt incrementally.
3. **Artifact writing** — `writeFederationInfo` emits `remoteEntry.json`; `writeImportMap` emits the import map the runtime consumes.

See [Build Artifacts](artifacts.md) for the shape of the generated files.
