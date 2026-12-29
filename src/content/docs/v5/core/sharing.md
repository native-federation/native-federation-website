# Sharing Dependencies

> Share npm packages with Native Federation v5 — the fromPackageJson builder, per-package options, custom entries, pools, code splitting and preloading.

Shared dependencies let a host and its remotes load a library once and reuse it at runtime. This page covers `shared`: the `fromPackageJson` builder, the options each package takes, and how packages are bundled. Which entry points of a package get published is on [What Gets Published](publishing.md); version ranges are on [Versions](versions.md).

**On this page**

- [`fromPackageJson`](#from-package-json)
- [The defaults](#defaults)
- [Narrowing and tuning the list](#builder-calls)
- [Leaving a package out](#skipping)
- [Per-package options](#per-package-options)
- [Bundles and pools](#bundles)
- [Code splitting](#chunks)
- [Preloading a shared package](#preloading)
- [Custom entries](#custom-entries)
- [Writing `shared` by hand](#hand-written)
- [Reading several `package.json` files](#several-files)
- [Where packages are looked up](#lookup)
- [Packages outside `node_modules`](#placing-packages)
- [Which file a shared entry point bundles](#resolving-files)
- [CommonJS packages](#commonjs)

## <a id="from-package-json"></a> `fromPackageJson`

`fromPackageJson(from, base?)` shares what a `package.json` lists under `dependencies` (not `devDependencies` or `peerDependencies`). `from` is the file's path relative to the workspace root; `base` is the config every package gets:

```js
import { withNativeFederation, fromPackageJson } from '@softarc/native-federation/config';

export default withNativeFederation({
  name: 'host',
  shared: fromPackageJson('package.json'),
});
```

These are the packages that *may* be shared; the build publishes the ones your code imports (see [What Gets Published](publishing.md)). It leaves out the Native Federation runtime packages: `es-module-shims`, `@softarc/native-federation-orchestrator`, `@softarc/native-federation-runtime` and `vanilla-native-federation`.

Pass the builder to `shared` as is. Core reads the files when the build starts, so an edit to `package.json` is picked up on the next build.

## <a id="defaults"></a> The defaults

Every package starts from one defaults table, whichever way it is declared:

| Option | Default |
| --- | --- |
| `singleton` | `true` |
| `strictVersion` | `true` |
| `requiredVersion` | `'auto'` |
| `build` | `'package'` |
| `chunks` | `true` |
| `preload` | `false` |

The `base` you pass to `fromPackageJson` merges onto this table, so you only write what differs:

```js
// Every package a non-singleton
shared: fromPackageJson('package.json', { singleton: false }),
```

## <a id="builder-calls"></a> Narrowing and tuning the list

The builder has five chainable calls:

- **`.only(names)`** keeps only these packages.
- **`.skip(names)`** leaves these packages out.
- **`.patch(names, cfg)`** merges `cfg` into these packages' config.
- **`.override({ name: cfg })`** replaces each package's config with its own, starting from the defaults table without the base. It also shares a package again that an earlier call removed.
- **`.custom({ name: cfg })`** shares a single file with no package around it. See [Custom entries](#custom-entries).

```js
shared: fromPackageJson('package.json')
  // Let each remote bundle its own copy of these
  .skip(['lodash'])
  // Tweak a few options and keep the base for the rest
  .patch(['@angular/core'], { secondaries: { prune: false } })
  // Give one package a config of its own
  .override({ 'package-b': { singleton: false } }),
```

How names and calls behave:

- **A name is a whole package.** It covers that package and every package under it at a `/`: `'@angular'` covers `@angular/core` and `@angular/common`. A `*` in a name is literal, so write `'@angular'`, not `'@angular/*'`.
- **Calls apply in the order written**, each on what the calls before it left. Two `.only()` calls keep only the names both list. A `.skip()` after an `.override()` removes the overridden package again, so put `.skip()` first when the override should survive.
- **None of these calls share a package your `package.json` files don't declare.** Add it there, or give `.override` a [`packageJson`](#placing-packages).
- **A typo throws.** A name in `.only`, `.patch` or `.override` that matches no dependency fails the build, and so does an unknown option. `.skip` accepts names that aren't there, so one skip list can serve every app; only a name with a `*` must match.
- **Names are packages, not entry points.** A subpath such as `'rxjs/ajax'` throws; choose entry points with [`secondaries`](publishing.md#secondaries) on the package.
- **`.patch` merges `secondaries` deeply**: `prune` and `glob` replace, `include` and `exclude` add up. Any other field, `requiredVersion` included, replaces the earlier value whole.

## <a id="skipping"></a> Leaving a package out

`.skip(names)` takes package names only:

```js
shared: fromPackageJson('package.json').skip(['@nx/angular', 'lodash']),
```

To leave out one entry point (`rxjs/ajax`), see [Leave an entry point out](publishing.md#secondaries).

A skipped package still runs. It isn't extracted into a shared bundle, so each micro frontend that imports it bundles its own copy.

Skip lists rarely need build tools or `@types/*`: the [import walk](publishing.md#the-walk) leaves out what nothing imports.

## <a id="per-package-options"></a> Per-package options

| Option | Type | Default | Description |
| --- | --- | --- | --- |
| `singleton` | `boolean` | `true` | Share one copy between all remotes that accept its version; `false` keeps a copy per remote. Needed for libraries with state (Angular, React, zone.js, …). |
| `strictVersion` | `boolean` | `true` | What to do when the shared version is outside this remote's `requiredVersion`. `true`: the remote loads its own copy, so the page has two. `false`: the remote uses the shared version anyway. To make the page fail instead, see the orchestrator's [strict options](../orchestrator/configuration.md#strictness). |
| `requiredVersion` | `string \| { version?, range?, floor? }` | `'auto'` | The accepted range: `'auto'`, a semver range, or a range derived from the version. See [Versions](versions.md). |
| `secondaries` | `{ prune?, glob?, include?, exclude? }` | — | Which entry points besides the main one are published. See [secondaries](publishing.md#secondaries). |
| `build` | `'package' \| 'pool'` | `'package'` | `'package'` builds the package in a bundle of its own; `'pool'` builds the packages of one `pool` label in one bundle. See [Bundles and pools](#bundles). |
| `pool` | `string` | — | The label `build: 'pool'` groups by. Also published, for the orchestrator's [pooling](../orchestrator/pooling.md). |
| `chunks` | `boolean` | `true` | The package's bundle splits shared code into chunks. See [Code splitting](#chunks). |
| `shareScope` | `string` | the top-level `shareScope` | The package's share scope. |
| `preload` | `boolean` | `false` | Fetched once the import map is in place, before anything imports it. See [Preloading](#preloading). |
| `packageJson` | `string` | — | Places the package outside `node_modules`, relative to the workspace root. Only in `.override` and a hand-written key. See [Packages outside `node_modules`](#placing-packages). |

## <a id="bundles"></a> Bundles and pools

Every shared package is built in a bundle of its own (`build: 'package'`, the default). All entry points of the package are built together, so code they share through private files exists once. Angular is an example: `@angular/core`, `@angular/core/rxjs-interop` and `@angular/core/primitives/di` all import the file that holds the current injector.

Each bundle builds in parallel and is cached apart, so changing one package rebuilds only its bundle. More packages mean more bundles, which costs cold-build time and memory.

### <a id="pools"></a> Building a pool in one bundle

Two shared packages with bundles of their own each inline a dependency they both import but don't share, so its module state exists twice. For an Angular component library compiled into two shared libraries, that ends in `NG0912` (component ID collision). Give the packages one `pool` label and `build: 'pool'`, and the dependency becomes one chunk of their common bundle:

```js
shared: fromPackageJson('package.json')
  .patch(['lib-a', 'lib-b'], { pool: 'ui', build: 'pool' }),
```

- `build: 'pool'` without a `pool` label throws. A `pool` label alone changes nothing about bundling; it is published for the orchestrator.
- The members must agree on `chunks` and on their share scope (the package's own `shareScope`, else the top-level one), or the build throws, naming them. A package that leaves `chunks` out counts as `true`, so set `chunks: false` on all of them or on none.
- The pool is one bundle and one cache entry: changing any member rebuilds all of them.
- The single instance holds while one build serves the whole pool at runtime, which is what the orchestrator's [pooling](../orchestrator/pooling.md) aims for.

## <a id="chunks"></a> Code splitting

A shared package's bundle splits shared code into chunks that load on demand. Turn it off per package:

```js
// One package
shared: fromPackageJson('package.json').patch(['large-lib'], { chunks: false }),

// Every package
shared: fromPackageJson('package.json', { chunks: false }),
```

With `chunks: false`, a package's entry points still import each other by name, so a singleton exists once, but code they share through private relative imports is copied into each. Leave `chunks` on for a package like `@angular/core`.

The exposed modules always split.

## <a id="preloading"></a> Preloading a shared package

A browser finds a module's imports only after it has fetched the module, so a heavy package can arrive late in a chain of requests. Mark a package that what the remote exposes always needs with `preload: true`, and the orchestrator [fetches it](../orchestrator/configuration.md#preloading) as soon as the import map is in place:

```js
shared: fromPackageJson('package.json').patch(['@my-org/charts'], { preload: true }),
```

The [chunks](artifacts.md#chunks) its entry points reach through static imports are fetched with it. Chunks behind an `import()` load when they are needed. A [shared mapping](shared-mappings.md) takes `preload` too.

## <a id="custom-entries"></a> Custom entries

A custom entry shares a single file that has no package around it, under a name you choose. Core reads the file from `entryPoint`; there is no package lookup:

```js
shared: fromPackageJson('package.json').custom({
  'my-lib': { entryPoint: 'vendor/my-lib/index.js', version: '1.4.0' },
}),
```

| Field | Required | Description |
| --- | --- | --- |
| `entryPoint` | yes | The file, relative to the workspace root. |
| `version` | yes | The exact version it provides. Published as semver normalizes it (`'v1.4.2'` → `'1.4.2'`), with the range `~` on it, [floored](versions.md#derived-range) (`1.4.2` gives `~1.4.0`). |
| `esm` | no | The file is ESM. Default: `false`. |
| `prune` | no | `false` publishes it even when nothing imports it, for a catalog other apps load. Default: `true`. |

A custom entry also takes `singleton`, `strictVersion`, `build`, `pool`, `chunks`, `shareScope` and `preload`. A later `.custom()` call wins per key.

- **Pinning a file of an installed package.** A custom key may not equal or sit under a shared package, so skip the package first:

  ```js
  shared: fromPackageJson('package.json')
    .skip(['joi'])
    .custom({ joi: { entryPoint: 'node_modules/joi/dist/joi-browser.min.js', version: '17.13.3' } }),
  ```

- **Editing the file.** A custom entry is cached by its path, `esm` and `version`. After editing the file in place, raise its `version` or delete the [cache folder](caching.md#resetting).

## <a id="hand-written"></a> Writing `shared` by hand

`shared` also takes the object the builder produces: `{ packages, custom }`.

```js
shared: {
  packages: {
    rxjs: {},
    '@angular/core': { secondaries: { prune: false } },
  },
  custom: {
    'my-lib': { entryPoint: 'vendor/my-lib/index.js', version: '1.4.0' },
  },
},
```

Each key in `packages` is a whole package, looked up from the workspace root, and starts from the [defaults table](#defaults): `rxjs: {}` is a strict singleton with `requiredVersion: 'auto'`. A hand-written key takes the same checks and version rules as one the builder reads.

## <a id="several-files"></a> Reading several `package.json` files

`from` also takes a list. A dependency takes its range from the first file that declares it; a later file that declares a different range warns:

```js
shared: fromPackageJson(['apps/shell/package.json', 'libs/ui/package.json']),
```

In a monorepo with a `package.json` per app, name the app's own file: `fromPackageJson('apps/shell/package.json')`. A file that isn't there throws.

## <a id="lookup"></a> Where packages are looked up

A package from `fromPackageJson` is looked up from the folder of the `package.json` that declares it, as Node does. So `fromPackageJson('apps/shell/package.json')` finds what is installed in `apps/shell/node_modules`, also with pnpm, and otherwise what is at the workspace root. A [hand-written](#hand-written) key is looked up from the workspace root.

The installed `package.json` gives the version, the `exports` and the files.

A declared package that isn't installed throws, whether anything imports it or not. Install it, leave it out with `.skip(['rxjs'])`, or list it in [`externals`](configuration.md#externals) when the host provides it.

If other code in the build uses another installed version of the package, the build warns: that code gets the shared version in the browser. Install one version for both.

## <a id="placing-packages"></a> Packages outside `node_modules`

A package with its own `package.json` outside `node_modules` (vendored, a prebuilt checkout) is placed with `packageJson`, relative to the workspace root:

```js
shared: fromPackageJson('package.json')
  .override({ 'my-lib': { packageJson: 'vendor/my-lib/package.json' } }),
```

It keeps its `exports`, its entry points and its version, like an installed package. Core watches it and keys the [cache](caching.md#linked-packages) on its content, so an edit rebuilds it. `packageJson` is accepted in `.override` and on a hand-written key; in `.patch` and the base config it throws.

## <a id="resolving-files"></a> Which file a shared entry point bundles

Core picks the file for each shared entry point the way Node and your bundler resolve the import, from the package's `exports`:

- An exact `exports` key beats a pattern. Among patterns, the longest text before the `*` wins.
- Inside the matched target, conditions are read **in the package's own key order**, against the set for the build's [`platform`](configuration.md#platform):
  - browser: `browser`, `import`, `module`, `default`;
  - node: `node`, `import`, `module`, `default`;
  - both: the es-year conditions (`es2020`, `esnext`, …).
- An entry point the package maps to `null` isn't exported, and isn't shared.

Without a matching `exports` key, core reads a string `browser` field on browser builds, then `module`, then `main` and the usual `index` files.

Because the package's key order decides, a few packages resolve to another file than a bundler that prefers ESM would pick. To bundle a file of your choice, skip the package and share the file as a [custom entry](#custom-entries).

## <a id="commonjs"></a> CommonJS packages

Shared packages that are still CommonJS work like ES modules: core generates an ESM entry for them.

- **Named imports**, such as `import { debounce } from 'lodash'`, get the package's exports.
- **The default import** is `module.exports`. For a package that sets `__esModule`, it is the package's own `default`.

If the package can't be loaded at build time, it stays default-only and the build warns:

```
[native-federation] Could not enumerate named exports of "…" at build time (…);
falling back to default-only. Named imports from this package may fail across the
module boundary.
```

## See also

- [What Gets Published](publishing.md) — the import walk, `secondaries` and the import checks.
- [Versions](versions.md) — `requiredVersion` and the version checks.
- [Sharing Monorepo Libraries](shared-mappings.md) — sharing workspace libraries.
