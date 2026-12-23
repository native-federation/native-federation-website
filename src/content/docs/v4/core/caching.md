# Caching

> How Native Federation caches bundled shared externals between builds — the checksum, the cache layout, and how to control or invalidate it.

Bundling every shared external on every build would be slow, so the core caches them. The cache is on by default. This page explains what is cached, how cache hits are decided, and how to control or invalidate the cache.

**On this page**

- [What is cached](#what-is-cached)
- [Cache location](#cache-location)
- [The checksum](#the-checksum)
- [The cache meta file](#the-cache-meta-file)
- [Cache hit vs. miss](#cache-hit-vs-miss)
- [Dev and prod caches](#dev-and-prod-caches)
- [Controlling the cache](#controlling-the-cache)
- [Invalidation & recovery](#invalidation--recovery)
- [Observability](#observability)

## What is cached

Only **shared externals** are cached — never your exposed modules, never your app entry points. That's on purpose: shared externals are stable (one npm version stays put for weeks), while your own source changes on every keystroke. Scoping the cache to externals keeps it simple and safe.

Caching happens per *bundle*, not per package. A bundle is a group of externals that the core hands to the build adapter in one pass:

- `browser-shared` — every `build: 'default'` browser external.
- `node-shared` — every `build: 'default'` node external.
- `browser-<package>` / `node-<package>` — one bundle per package declared with `build: 'separate'` or `build: 'package'`.
- `browser-pool-<label>` / `node-pool-<label>` — every package declared with `build: 'pool'` and that `pool` label.

Each bundle owns its own cache key, so bumping one isolated package doesn't invalidate the others. A bundle that holds several packages (`*-shared`, a pool) is one entry: changing any of them rebuilds it.

## Cache location

By default the cache lives under the workspace's `node_modules` folder, isolated per project (by the `name` field in `federation.config.js`):

```
node_modules/.cache/native-federation/<name>/
```

Every character in the name that isn't a letter or a digit becomes `_`, so `@org/mfe1` uses the folder `org_mfe1`.

Inside you'll find one `.meta.json` per bundle, each next to a folder of the same name that holds that bundle's emitted files:

```
node_modules/.cache/native-federation/mfe1/
├── .nf-cache.json                      # records the builder version that wrote this folder
├── browser-shared.meta.json
├── browser-shared/
│   ├── _angular_core.CH1f-PL9lh.js
│   ├── _angular_core_primitives_di.63DUUDHkzv.js
│   ├── _angular_core_primitives_signals.5PqDyOp3np.js
│   ├── chunk-IXOA6WTM.js
│   ├── chunk-WDE5IQ2F.js
│   └── .nf-cjs-entries/                # synthetic ESM entries for CommonJS externals
├── browser-shared-dev.meta.json        # dev cache lives side-by-side
├── browser-shared-dev/
├── node-shared.meta.json
└── node-shared/
```

The `.nf-cjs-entries` folder holds the generated entries for [CommonJS externals](sharing.md#commonjs-externals). They are build inputs — nothing from it is copied into `outputPath`.

Because the cache is scoped by project name, two remotes in the same monorepo don't stomp on each other. If `name` is missing, the core falls back to `'shell'` and logs a warning — with multiple nameless projects that fallback *will* cause collisions.

## The checksum

A cache hit is decided by a SHA-256 checksum over everything that affects a bundle's output:

- the packages in the bundle and their **installed** versions — the version actually resolved from `node_modules`, not the range declared in your config,
- their sharing metadata: `requiredVersion`, `singleton`, `strictVersion`, `shareScope`, `pool` and `preload`,
- the bundle's `chunks` setting,
- the [feature flags](configuration.md#feature-flags), the builder version, and whether it's a dev or a prod build,
- the build adapter's identity and the adapter options that change shared bundles, when the adapter declares them (see [`externalsCacheKey`](../adapters/build-your-own.md#1-the-contract)).

Change any of those and the affected bundles rebuild. Leave them alone and the cache is reused.

Sharing metadata is in the key because a cache hit replays the recorded externals into `remoteEntry.json` verbatim — if `singleton` changed but the checksum didn't, the runtime would negotiate versions against stale metadata.

### Symlinked (`npm link`) packages

A dependency resolved through a symlink — a library you're actively editing via `npm link` — keeps the same version across builds, so a version-based checksum alone would pin the cache to the first build forever.

For those packages the core additionally folds in a content signal derived from the package directory, so editing the linked library and rebuilding picks up your changes. Packages resolved normally out of `node_modules` are unaffected.

The signal is limited to **linked checkouts** — a symlink whose target sits outside `node_modules`. pnpm's default linker symlinks every dependency it installs, so the link alone identifies nothing; where the target lives is what tells a dev checkout from a store entry. Secondary entry points resolve to the same package directory, so that directory is walked once per build and the result reused across them.

The signal is independent of the [`watchLinkedDeps`](build-process.md#watching-npm-linked-shared-dependencies) option: that one decides whether an edit is noticed while a watching build is running, the signal decides whether the next build is correct. Walking a checkout costs roughly 250 ms on one with ~17k vendored files, and is free on a pure source checkout.

## The cache meta file

Each bundle produces one meta file, e.g. `browser-shared.meta.json`. It's the record the core consults on the next build:

```json
{
  "checksum": "071b3e8776554ee81b8266b5ae574e2e4f6db39f253ee7bb680a1a25c79ae237",
  "externals": [
    {
      "packageName": "@angular/core",
      "outFileName": "_angular_core.CH1f-PL9lh.js",
      "requiredVersion": "^21.0.6",
      "singleton": true,
      "strictVersion": true,
      "version": "21.0.6"
    },
    {
      "packageName": "@angular/core/primitives/di",
      "outFileName": "_angular_core_primitives_di.63DUUDHkzv.js",
      "requiredVersion": "^21.0.6",
      "singleton": true,
      "strictVersion": true,
      "version": "21.0.6"
    },
    {
      "packageName": "@nf-internal/chunk-IXOA6WTM",
      "outFileName": "chunk-IXOA6WTM.js",
      "singleton": false,
      "strictVersion": false,
      "requiredVersion": "0.0.0",
      "version": "0.0.0"
    }
  ],
  "files": [
    "_angular_core.CH1f-PL9lh.js",
    "_angular_core_primitives_di.63DUUDHkzv.js",
    "chunk-IXOA6WTM.js"
  ]
}
```

Three fields matter:

- **`checksum`** — compared against a freshly computed one on the next build.
- **`externals`** — inlined into `remoteEntry.json` on a cache hit, so the manifest is identical to what a cold build would have produced.
- **`files`** — the list the core copies out of the cache folder into `outputPath/`.

## Cache hit vs. miss

At the start of each bundle phase, the core:

1. Computes the fresh checksum for the bundle.
2. Reads the stored meta file, if any, and compares its `checksum`.
3. **If they match** — cache hit. The build adapter is never invoked. The cached `files` are copied straight into the output directory, and the cached `externals` are added to the in-memory `FederationCache`.
4. **If they differ** — cache miss. The core empties the bundle's cache folder, calls the adapter to rebuild the bundle, and persists a new meta file.

A first-ever build, a version bump, a new shared package, or a dev/prod flip all look like a miss on the affected bundle. Everything else is a hit.

When the project cache folder was written by a different minor version of the core, the build deletes it before bundling and starts cold. A patch upgrade keeps the folder and only rebuilds the bundles whose checksum changed.

## Dev and prod caches

The `dev` flag is folded into the checksum and the filename (`browser-shared-dev.meta.json` vs. `browser-shared.meta.json`), so development and production artifacts are kept in parallel. Switching modes doesn't invalidate the other half of the cache — a prod build right after a dev run is still warm.

## Controlling the cache

Caching is on by default, in the default cache folder. To rebuild the shared bundles, [delete the cache folder](#invalidation--recovery). The `cacheExternalArtifacts: false` option on `FederationOptions` still turns the cache off, but is deprecated.

To keep the cache somewhere else, set `cachePath` on the [Angular](../angular-adapter/builder.md#builder-options) or [esbuild](../adapters/esbuild/builder.md#esbuildbuilderoptions) builder. In a build script of your own, construct a cache yourself and thread it through the low-level API. This API is deprecated in favour of `federationBuilder.init()`, which always uses the default folder; a custom folder is the one thing it still covers:

```js
import {
  createFederationCache,
  normalizeFederationOptions,
  getExternals,
  buildForFederation,
} from '@softarc/native-federation';

const cache = createFederationCache('.nf-cache');

const { config, options } = await normalizeFederationOptions(fedOptions, cache);
const externals = getExternals(config);
await buildForFederation(config, options, externals);
```

With the low-level API, adapters use the `bundlerCache` slot on `FederationCache` to persist bundler-specific state (e.g. an esbuild `context`) across rebuilds — one more layer of warm-start work on top of the file-level cache described here.

## Invalidation & recovery

Most edits that change the output change [the checksum](#the-checksum), and so invalidate the cache on their own. A hit is also checked against the installed versions of the dependencies a shared bundle inlines, so upgrading one of those rebuilds the bundle too. Moving the workspace or reinstalling the same tree still hits.

A few cases still keep a stale hit, and need the cache folder deleted:

- a package patched in place inside `node_modules` under the same version, or an npm-linked package that isn't shared itself but inlined in a shared bundle;
- a move between several installed copies of the same version (for example after a dedupe);
- an inlined package that no `package.json` on the way declares.

Two builds of the same project running at the same time can also delete each other's files and fail.

If a build ever produces surprising output and you suspect a stale entry, wipe the cache folder and let the next build recreate it:

```bash
rm -rf node_modules/.cache/native-federation
```

For a single project, delete only that project's subfolder:

```bash
rm -rf node_modules/.cache/native-federation/mfe1
```

There is no built-in "force rebuild one bundle" flag — deleting the corresponding `.meta.json` and its folder is the manual way.

### A damaged cache entry

If a file listed in a meta file's `files` array is missing from the cache folder, or the meta file can't be read, the build says so and rebuilds the bundle:

```
INFO Cached browser-react externals are damaged ('chunk-4COJPIC6.js' is missing), rebuilding.
```

If the file disappears while the build is copying it, for example because another build of the same project is running, the build stops:

```
Cached artifact 'x.js' recorded in '…/browser-shared.meta.json' is missing.
Delete '…' and rebuild.
```

## Observability

A build logs per bundle whether it used the cache. Turn on verbose logging to see the timings as well. Call `setLogLevel('verbose')` from `@softarc/native-federation/internal` before `init()`. (`verbose` on `FederationOptions` is deprecated, and core itself doesn't read it; adapter builders such as `runEsBuildBuilder` turn their own `verbose` option into this call.)

```
DBG! 00:00:387.914ms - To load the federation config.
INFO Building federation artefacts
DBG! 00:00:779.642ms - [build artifacts] - To bundle all mappings and exposed.
INFO Checksum of browser-shared matched, re-using cached externals.
DBG! 00:00:008.745ms - [build artifacts] - To bundle all shared browser externals
DBG! 00:00:788.998ms - To build the artifacts.
```

The `Checksum of <bundle> matched, re-using cached externals.` line is the signal that the cache did its job. When it's missing, the build went through the adapter. `Cached <bundle> externals are stale (…), rebuilding.` names the reason when the checksum matched but the entry no longer fits.

## See also

- [Build modes](configuration.md#build-modes-on-a-shared-entry) — how `build: 'default' | 'separate' | 'package' | 'pool'` decides which cache bundle a package lands in.
