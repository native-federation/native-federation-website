# `federation.config.js`

> The complete federation.config.js reference — name, exposes, shared, sharedMappings, skip, chunks, feature flags, overrides and build modes.

Every host and remote declares a `federation.config.js` that is passed to `withNativeFederation`. This page is the single reference for every field, every feature flag and every knob you can turn to shape the output of a Native Federation build.

**On this page**

- [The `withNativeFederation` helper](#the-withnativefederation-helper)
- [Top-level options](#top-level-options)
- [name](#name)
- [version](#version)
- [exposes](#exposes)
- [shared & share helpers](#shared--the-share-helpers)
- [sharedMappings](#sharedmappings)
- [skip](#skip)
- [chunks](#chunks)
- [build modes](#build-modes-on-a-shared-entry)
- [features](#feature-flags)
- [platform & share scope](#platform--sharescope)
- [Common recipes](#common-recipes)

## The `withNativeFederation` Helper

The helper normalizes your config — it applies defaults, resolves the skip list, reads mapped paths from your `tsconfig`, and returns a `NormalizedFederationConfig` for the builder to consume:

```js
import { withNativeFederation, fromPackageJson } from '@softarc/native-federation/config';

export default withNativeFederation({
  name: 'shell',
  exposes: { /* ... */ },
  shared: fromPackageJson({ singleton: true, strictVersion: true, requiredVersion: 'auto' }),
});
```

## Top-level Options

| Option | Type | Default | Description |
| --- | --- | --- | --- |
| `name` | `string` | `''` | The remote's name. Used as the key in the host manifest and in the generated `remoteEntry.json`. |
| `version` | `'auto' \| string` | — | The app's own version, written to `remoteEntry.json`. See [version](#version). _Added in 4.14.0._ |
| `exposes` | `Record<string, string \| { file, element? }>` | `{}` | Map of public keys (e.g. `'./component'`) to file paths. Every entry becomes a module a host can load via `loadRemoteModule`. A value can be a path string or an object with an explicit `file` and an optional `element` tag name. |
| `shared` | `SharedExternalsConfig` | *all deps* | Packages to share between host and remotes. If omitted, the core shares every dependency found in `package.json` with sensible defaults. See [Sharing Dependencies](sharing.md). |
| `sharedMappings` | `Array<string \| [string[], ExternalConfig]>` | all `tsconfig` paths | Paths mapped in your `tsconfig` that should be treated as shared (monorepo-internal libraries). Entries are matched as **patterns**, and each can carry its own `ExternalConfig`. |
| `platform` | `'browser' \| 'node'` | `'browser'` | Default platform for shared externals that don't set their own. |
| `chunks` | `boolean` | `true` | Default code-splitting behavior for shared dependencies. Set to `false` to bundle each shared package as a single file. |
| `skip` | `string[]` | *see skip list* | Packages (or mapped paths) to exclude from sharing. Merged with the built-in skip list. |
| `externals` | `string[]` | `[]` | Specifiers something else provides at runtime (the host page, another loader). They reach the bundler as externals, so they stay bare imports, but they are never published in `remoteEntry.json`. |
| `shareScope` | `string` | *undefined* | Optional share scope name, propagated to every shared external. |
| `features` | `{ mappingVersion?, ignoreUnusedDeps?, denseChunking?, denseExternals?, integrityHashes?, synthesizeCjsExports?, strictImports? }` | see below | Feature flags — [details below](#feature-flags). |

## name

The remote's stable identifier. It is written into `remoteEntry.json`, used as the manifest key hosts reference, and as the namespace for `loadRemoteModule` calls. It also determines the cache folder — `node_modules/.cache/native-federation/<name>`.

Use npm-style names: `'mfe1'`, `'@org/mfe1'`, or `'team/mfe1'`. Stick to one remote per team or bounded context — that's the grain the mental model is designed for.

> **Note:** If `name` is missing or empty, the build logs a warning and falls back to `'shell'` for the cache folder — which will collide with other nameless projects in the same workspace.

## version

_Added in 4.14.0._ The version of the app itself, written as a top-level `version` field in `remoteEntry.json`, right after `name`. Pass a string, or `'auto'` to read the `version` from the project's `package.json` (the same file `requiredVersion: 'auto'` reads):

```js
export default withNativeFederation({
  name: 'mfe1',
  version: 'auto',
  shared: fromPackageJson(),
});
```

```json
{ "$version": "v4", "name": "mfe1", "version": "1.4.0", "exposes": [ ... ], "shared": [ ... ] }
```

Orchestrator 4.12.0 and later keep it per remote, so a page can [show which versions it runs](../orchestrator/architecture.md#remote-information-cache).

Leave it out and the field is omitted. With `'auto'` and no `version` in `package.json`, the build warns and omits the field. Don't confuse it with `$version`, which marks the format of `remoteEntry.json` itself.

## exposes

A remote's `exposes` object declares which internal modules can be loaded into a host. Keys are the public specifiers that hosts use when calling `loadRemoteModule`; values are paths to the source file, relative to the workspace root. A path may leave out the extension or name a folder (its index file), as in a module import.

```js
exposes: {
  './Component': './projects/mfe1/src/bootstrap.ts',
  './routes':    './projects/mfe1/src/routes.ts',
}
```

Each entry ends up in `remoteEntry.json` as:

```json
{
  "exposes": [
    { "key": "./Component", "outFileName": "Component-5EECHNWY.js" }
  ]
}
```

A host then imports it as `mfe1/./Component` via the import map. Hosts that don't expose modules simply omit the field.

### Object form

Instead of a bare path string, an entry can be an object. This lets you attach extra metadata to an exposed module while keeping the path under `file`:

```js
exposes: {
  // string form — shorthand for { file: '...' }
  './routes': './projects/mfe1/src/routes.ts',

  // object form
  './Widget': {
    file: './projects/mfe1/src/widget.ts',
    element: 'mfe1-widget',
  },
}
```

`withNativeFederation` normalizes both forms to `{ file, element? }`. The optional `element` is a custom-element tag name, carried through to the exposed module's entry in `remoteEntry.json` (`{ "key": "./Widget", "outFileName": "…", "element": "mfe1-widget" }`) so a consumer can register the module as a web component. It's metadata only — the core build doesn't act on it.

## shared & the share helpers

The `shared` object lists every npm package that should be extracted into its own ESM bundle and reused between host and remotes. Share the dependencies in your `package.json` with the `fromPackageJson` builder. If the property is omitted, `withNativeFederation` falls back to the equivalent of `fromPackageJson({ singleton: true, strictVersion: true, requiredVersion: 'auto', platform: 'browser' })`.

```js
import { withNativeFederation, fromPackageJson } from '@softarc/native-federation/config';

export default withNativeFederation({
  name: 'mfe1',
  // Recommended: the fromPackageJson builder
  shared: fromPackageJson(),
});
```

Without arguments, `fromPackageJson()` shares every dependency with `singleton`, `strictVersion`, `requiredVersion: 'auto'` and `build: 'package'`. A base config you pass replaces that default instead of merging into it.

`fromPackageJson` returns a fluent builder (`.only()`, `.skip()`, `.override()`, `.patch()`) that you pass to `shared` as is. To hand-pick packages, select them with `.only([...])` and give any of them a config of their own with `.override({...})`. The older `shareAll` and `share` helpers and the builder's `.get()` are deprecated. The builder is covered in full on [Sharing Dependencies](sharing.md).

Every per-package option (`singleton`, `strictVersion`, `requiredVersion`, `includeSecondaries`, `build`, `chunks`, `platform`, `shareScope`, `pool`, `preload`) is documented on [Sharing Dependencies](sharing.md).

### Empty vs. populated `shared`

An explicit empty object (`shared: {}`) means **share nothing**: the bundler inlines every dependency into the remote, which lets esbuild aggressively tree-shake — great for a single MFE in isolation, bad when you have many remotes pulling in the same libraries independently.

### Per-package overrides

`fromPackageJson` applies the same defaults to every dependency in your `package.json`. `.patch()` merges extra options into some of them; `.override()` gives a package a complete config of its own:

```js
shared: fromPackageJson({ singleton: true, strictVersion: true, requiredVersion: 'auto' })
  .patch(['@angular/core'], { includeSecondaries: { keepAll: true } })
  .override({
    rxjs: {
      singleton: true,
      strictVersion: true,
      requiredVersion: 'auto',
      includeSecondaries: { resolveGlob: true },
    },
  }),
```

> **Deprecated:** `shareAll(cfg, { overrides })` still works, but is deprecated. Pass `fromPackageJson(cfg)` as `shared` and use `.skip()` and `.override()` in place of its options.

## sharedMappings

Paths declared in your `tsconfig.json` (or `tsconfig.base.json`) are treated as shared libraries by default — perfect for monorepo-internal packages:

```json
{
  "compilerOptions": {
    "paths": {
      "shared-lib": ["libs/shared-lib/index.ts"]
    }
  }
}
```

Use `sharedMappings` to limit the set of mapped paths considered, or `skip` to drop specific ones. Entries are matched as **patterns**, so `'@my-org/*'` selects every mapped path under that scope:

```js
sharedMappings: ['@my-org/auth-lib', '@my-org/ui/*'],
```

Notes:

- `sharedMappings` is optional. Omit it and **all** mapped paths are shared.
- `skip` still applies on top. For wildcard mappings it is matched against each resolved import (`@my-org/ui/button`), not against the pattern.
- Mapped paths are read from the tsconfig the build compiles with (the adapter's `tsConfig`, resolved against the workspace root), so sharing and compiling see the same `paths`. They are parsed the way TypeScript does it: `extends` is followed, and targets resolve against `baseUrl` or the file that defines `paths`.
- A `paths` target may be a file, a folder (its index file is the entry point) or a file without its extension (`./libs/ui/index`), which is resolved like a module import.
- Without one, mapped paths come from the workspace root tsconfig — `tsconfig.base.json` if present, otherwise `tsconfig.json`.
- A remote without any tsconfig builds with no shared mappings. The unused-dependency scan still needs a tsconfig, so such a remote that shares packages also sets [`ignoreUnusedDeps: false`](#feature-flags).
- A library that is both a `shared` package and a shared mapping is published once, as the mapping. The build drops it from `shared` and warns; remove it from `shared` (`fromPackageJson(...).skip([...])`) to silence the warning. Only the exact name counts. _Since 4.14.0._
- Name mappings like npm packages: `package` or `@company/package`, lowercase. A published mapping with another name warns once per package, unless a [package declaration](#declaring-mapping-packages) covers it. Subpaths and wildcards (`@company/package/*`) are fine, but they belong to the package their name implies: `build: 'package'`, pruning and `denseExternals` group them under it. To draw the package boundaries yourself, [declare the packages](#declaring-mapping-packages).

### Per-mapping configuration

A mapped path can carry the same kind of metadata as a shared npm package. Pair a list of patterns with a config object:

```js
sharedMappings: [
  '@my-org/auth-lib',
  [['@my-org/ui/*'], { singleton: false }],
],
```

Plain strings and annotated pairs mix freely. When several entries match the same mapped path **the first one wins**, so put specific entries before general ones.

The honoured properties are `singleton`, `strictVersion`, `requiredVersion`, `version`, `shareScope`, `pool`, `includeSecondaries`, [`build`](#mapping-bundles) and [`chunks`](#mapping-bundles). Anything you omit keeps its default: `singleton: true`, `strictVersion` following the [`mappingVersion`](#feature-flags) flag, and the version read from the mapped library's nearest `package.json`. Setting `version` explicitly also drives `requiredVersion` unless you set that too.

`requiredVersion` also accepts the [object form](sharing.md#choosing-the-emitted-range) a shared package takes, so a mapping can follow its library's version and still choose the range it emits:

```js
sharedMappings: [[['@my-org/ui/*'], { requiredVersion: { range: '^' } }]],
```

A mapping defaults to `~<version>`, and that default holds for an object that names no `range` — the one place mappings differ from a shared package, where a detected version is emitted the way `package.json` spells it.

A mapping config takes no `platform` or `packageInfo`: a mapped path has nothing for them to select.

### Mapping bundles

Since v4.7, shared mappings and exposed modules are built in separate bundler passes. A chunk the bundler factored out of both would be reached through two import trails — the mapping may be served by another remote, the exposed module never is — and evaluated twice.

By default every mapping goes into one bundle, `mapping-bundle`. A mapping can ask for its own with `build`, the same way a [shared external](#build-modes-on-a-shared-entry) does:

```js
sharedMappings: [
  [['@my-org/ui/*'], { build: 'package' }],
  [['@my-org/auth-lib'], { build: 'separate' }],
],
```

- **`'separate'`** — one bundle per mapped entry point.
- **`'package'`** — one bundle per mapped package, so every expansion of a wildcard mapping stays together.

`chunks` applies to the bundle a mapping is built in. A mapping that leaves it out follows the global [`chunks`](#chunks); two mappings in one bundle that set different values fail the build, so give a mapping that needs its own setting its own bundle with `build`:

```js
sharedMappings: [
  [['@my-org/charts'], { build: 'separate', chunks: false }],
],
```

The exposed modules always build as `mapping-or-exposed`. With [`denseChunking`](#feature-flags) on, each of these bundles gets its own list in the `chunks` map of `remoteEntry.json` and each mapping carries its bundle's name.

### `mappingsFromWorkspace`

For more than a couple of entries, the `mappingsFromWorkspace` builder is easier to read. It is pure sugar — it resolves to exactly the array form above:

```js
import { withNativeFederation, mappingsFromWorkspace } from '@softarc/native-federation/config';

export default withNativeFederation({
  name: 'shell',
  sharedMappings: mappingsFromWorkspace({ singleton: true, strictVersion: true })
    .only(['@my-org/ui/*', '@my-org/auth-lib'])
    .patch(['@my-org/ui/*'], { singleton: false }),
});
```

- **`.only(patterns)`** — narrow the selection. Repeated calls add to it; omit it to select every mapped path, the same default as omitting `sharedMappings`. `.filter()` is the same method under its older name, and is deprecated.
- **`.patch(patterns, cfg)`** — annotate a subset. It never *widens* the selection: patching a pattern that `.only()` excluded is ignored with a warning.
- **`.package(prefix, cfg?)`** — declare a package boundary. See [Declaring mapping packages](#declaring-mapping-packages).
- **`.get()`** — materialize the `sharedMappings` array. It is optional: `sharedMappings` also accepts the builder itself.

Patches are emitted ahead of the base selection, so first-match-wins resolves them first.

### Declaring mapping packages

A mapping's package normally comes from its name: `@shared/components/table` and `@shared/components/collapse` are two entry points of one package, `@shared/components`. In a workspace where slashes mark a domain rather than a package, that groups independent libraries together. `.package()` lets you declare the boundaries yourself:

```js
sharedMappings: mappingsFromWorkspace({ singleton: true })
  .package('@shared/components/table')
  .package('@shared/components/collapse', { singleton: false })
  .package('@my-org/ui'),
```

- Every mapping that equals the prefix or sits under it at a `/` belongs to that package, so a declaration can be finer or coarser than the name rule. When declarations nest, the longest prefix wins.
- Mappings outside every declaration keep the name rule.
- A declared package has exactly one config: the builder's base config (minus `build`) merged with `cfg`. A `.patch()` or pattern config that targets a mapping inside a declared package fails the build — set it on the `.package()` call instead. `build` isn't accepted on a declaration.
- A declaration selects nothing on its own; `.only()` still decides which mappings are shared.
- The entry points of one declared package must read the same version from their `package.json`; the build checks this before anything is bundled.
- A prefix is a package name — `package` or `@company/package`, optionally with subpaths (`@company/package/ui`) — without a `*`. A prefix that no tsconfig `paths` key reaches logs a warning.

The declared package is what `build: 'package'`, [pruning](#keeping-mappings-that-nothing-imports) and [`denseExternals`](#feature-flags) group by. Declared mappings bundle like any other mapping, into `mapping-bundle`.

> **Note:** Every remote that shares a library has to publish it the same way. Keep the declarations in one module that every remote's `federation.config.js` imports.

### Keeping mappings that nothing imports

With [`ignoreUnusedDeps`](#feature-flags) on (the default), mapped paths are pruned to those actually reachable from your entry points. A host that exposes little of its own but is expected to supply libraries to its remotes can opt out per mapping, exactly the way `shared` packages do:

```js
sharedMappings: mappingsFromWorkspace({
  includeSecondaries: { keepAll: true, resolveGlob: true },
}),
```

- **`keepAll`** keeps the mapping even when nothing imports it, and on a mapping a bare `includeSecondaries: true` means the same thing — a mapping has no secondary entry points, so the flag can only mean "exempt from reachability". A shared package reads it more narrowly: `true` is the default there, and [`{ keepAll: true }`](sharing.md#-keepall-true---opt-out-of-unused-dep-removal) exempts that package's secondaries while the package itself still has to be reached.
- **`resolveGlob`** is additionally required for **wildcard** mappings. A wildcard is a pattern rather than an entry point; normally only the reachability scan turns it into concrete files. `resolveGlob` expands it against the filesystem instead. Without it a wildcard mapping is dropped with a warning. That includes `ignoreUnusedDeps: false`: with no reachability scan running, `resolveGlob` is the only thing that can expand a wildcard.

Without that exemption, the reachability scan resolves wildcards itself, so no `resolveGlob` is needed. The scan also follows imports by specifier from one mapping into another: an entry point that only another mapping's barrel re-exports stays published. Relative imports inside a mapping are that library's own code and are bundled into it.

An expanded wildcard is named by the same rule the reachability scan uses, so `libs/ui/*` matching `libs/ui/button/index.ts` is shared as `@my-org/ui/button`.

The build warns when pruning leaves no mapping at all. The build still succeeds, and the missing libraries only surface at runtime, far from the cause:

```
No shared mapping is reachable from the entry points, so remoteEntry.json will ship
without this workspace's libraries. Disable 'ignoreUnusedDeps' to publish them anyway.
```

A second warning covers the partial case — imports that match a mapping only once case is ignored. That means one directory spelled two ways, usually a mis-cased `paths` value that TypeScript resolves anyway on a case-insensitive filesystem:

```
2 import(s) match a shared mapping only when case is ignored, so those libraries were
pruned from remoteEntry.json:
  - /repo/Libs/ui/src/index.ts
  - /repo/Libs/auth/src/index.ts
```

The build also warns when a mapping imports a **subpath** of another published mapping — `@my-org/ui/button` while only `@my-org/ui` is published. The bundler keeps every subpath of an external as it is written, but the import map has no key for it, so the import fails at runtime:

```
'libs/feature/src/index.ts' imports '@my-org/ui/button', a subpath of the shared mapping
'@my-org/ui'. The bundler keeps it external, but the import map cannot resolve it. Import a
mapping by its exact name instead.
```

Only the files a mapping itself matches are scanned — for a single-file mapping, just its barrel.

> **Note:** A host that provides the libraries its remotes depend on couples the two — the remote can no longer run standalone. Letting each application share the entry points it imports and leaving the orchestrator to deduplicate at runtime is usually the better default.

### Only barrel imports can be shared

A mapped path is advertised under its import specifier and left external, so the specifier has to be one a browser import map can resolve. A specifier with a dot in its last segment — `@my-org/ui/button/button.component` — does not resolve (see [vitejs/vite#21036](https://github.com/vitejs/vite/issues/21036)), so it can't be shared as a mapped path.

If your app genuinely imports such a path, the build stops:

```
Invalid 'shared mappings' config. Only barrel imports can be shared as a sharedMapping:
'@my-org/ui/button/button.component'.
```

Import the barrel instead (`@my-org/ui/button`) and re-export the symbol from it.

Wildcard expansion applies the same rule quietly: matches that aren't entry points — `*.component.ts`, `*.spec.ts` — are skipped rather than shared, so pointing a glob at a library doesn't turn its internals into a build error.

## skip

`withNativeFederation` merges your `skip` with the built-in [`DEFAULT_SKIP_LIST`](#the-default-skip-list). Each entry can be a string, a regular expression or a predicate — the full package name (including any secondary entry point) is matched against all three forms:

```js
skip: [
  'rxjs/ajax',
  'rxjs/fetch',
  'rxjs/testing',
  'rxjs/webSocket',
  /^@types\//,
]
```

> **Note:** **"Skip" doesn't remove the package.** The package is still installed and still bundled into the micro-frontend — it just isn't extracted into a shared external. A skipped package continues to run locally in that remote; it just isn't de-duplicated across remotes.

### The default skip list

Exported from `@softarc/native-federation/config` as `DEFAULT_SKIP_LIST`. Out of the box it covers:

- every Native Federation package itself (`@softarc/native-federation`, `-core`, `-esbuild`, `-runtime`, `-orchestrator`, `vanilla-native-federation`)
- `es-module-shims` — the import-map polyfill
- `tslib/` and everything under `@types/`

## chunks

By default, large shared packages are split into chunks that load on demand. Toggle this globally at the top level — or per-package via the `chunks` field on a shared entry:

```js
// disable globally
chunks: false,

// disable only for one package (requires build: 'package')
shared: fromPackageJson({ singleton: true, strictVersion: true, requiredVersion: 'auto' })
  .patch(['large-lib'], { chunks: false, build: 'package' }),
```

> **Note:** Per-package `chunks` only applies when the package has a bundle of its own — `build: 'package'`, `'separate'` or `'pool'`. Default-mode externals share one build step and take the global `chunks`; one that sets a different value logs a warning. Entries built in one bundle that set different values also warn, and the first one listed in `shared` wins.

Shared mappings take `chunks` too — see [Mapping bundles](#mapping-bundles).

## Build modes on a shared entry

The `build` field on each shared entry controls how the core groups packages when handing them to the bundler. There are four modes:

| Mode | Behavior | When to use |
| --- | --- | --- |
| `'default'` | Every `default` external on a given platform is bundled in a **single** build step. Produces one `browser-shared` (or `node-shared`) meta file in the cache and the shortest build time. | The baseline. Use unless you have a specific reason not to. |
| `'separate'` | Each entry gets its own build step, producing one meta file per external. | Edge cases where a single package needs different bundler settings from the rest — rarely needed. |
| `'package'` | The package and all its secondaries are built together as an isolated package bundle. The default of `fromPackageJson()` without a base config. | Required whenever you want per-package `chunks`, or when a single package needs its own bundler pass (custom chunking, isolated polyfills, wildcard exports that must not bleed into the shared bundle). |
| `'pool'` | Every package with `build: 'pool'` and the same [`pool`](sharing.md#per-package-options) label (and share scope) is built in one bundle per platform, `<platform>-pool-<label>`. | Packages that import the same unshared dependency, which must exist once — see [below](#building-a-pool-in-one-bundle). |

### Building a pool in one bundle

Two shared packages with bundles of their own each inline a dependency they both import but don't share, so its module state exists twice. For an Angular component compiled into two shared libraries that ends in `NG0912` (component ID collision). Give the packages one `pool` label and `build: 'pool'`, and the dependency is split into one chunk of their common bundle:

```js
shared: fromPackageJson()
  .patch(["lib-a", "lib-b"], { pool: "ui", build: "pool" }),
```

- `build: 'pool'` without a `pool` label fails the build. A `pool` label alone changes nothing about bundling.
- The bundle is one cache entry: changing any member rebuilds all of them.
- The single instance holds only while one build serves the whole pool at runtime, which is what the orchestrator's [pooling](../orchestrator/pooling.md) aims for.

### Entry points that share private files

Some packages ship several entry points that share private files through relative imports. Angular is one: `@angular/core`, `@angular/core/rxjs-interop` and `@angular/core/primitives/di` all import the file that holds the current injector. A relative import can't be made external, so those files exist once only when every entry point that reaches them is built in one bundle with code splitting on: the combined bundle, `build: 'package'` or `build: 'pool'`, each with `chunks` left on. With `build: 'separate'`, or with `chunks: false`, each entry point gets its own copy and its own state, which shows up as errors such as `NG0203`.

## Feature Flags

All feature flags live under `features` on the config. `ignoreUnusedDeps`, `mappingVersion` and `synthesizeCjsExports` are on by default (opt-out); `denseChunking`, `denseExternals`, `integrityHashes` and `strictImports` are off by default (opt-in).

| Flag | Default | Effect |
| --- | --- | --- |
| `ignoreUnusedDeps` | `true` | Drops shared externals that aren't actually imported by the entry points. Static imports and dynamic `import()` calls both count. Also the pass that materializes wildcard mapped paths — with it off, a wildcard mapping needs [`includeSecondaries: { resolveGlob: true }`](#keeping-mappings-that-nothing-imports) or it is dropped with a warning. |
| `denseChunking` | `false` | Groups chunks by bundle name in `remoteEntry.json` so each shared package references its chunk bundle by name rather than listing chunks individually. Produces a smaller, more cache-friendly `remoteEntry.json`. |
| `denseExternals` | `false` | Groups all entrypoints of a shared external (primary import, secondaries and shared mappings) under a single object with an `entries` map in `remoteEntry.json`, instead of one flat entry per entrypoint. Opt-in and backward compatible. See [Dense Externals](sharing.md#dense-externals). |
| `mappingVersion` | `true` | Emits a real semver for every shared mapped path (monorepo-internal library) — picked up from the nearest `package.json` walking up from the entry file to the workspace root. Also sets `requiredVersion: '~<version>'` and `strictVersion: true` on the resulting shared entry, so version mismatches across remotes are detected at runtime. The `~` is a default a per-mapping [`requiredVersion`](#per-mapping-configuration) can replace. Set to `false` to fall back to the unversioned `version: ''` shape. |
| `integrityHashes` | `false` | Emit SRI hashes for every shared external, exposed module and chunk under a top-level `integrity` map in `remoteEntry.json`. The orchestrator copies these onto the import map so the browser (or `es-module-shims`) can verify each module before executing it. See [Subresource Integrity](../orchestrator/security.md#subresource-integrity). |
| `synthesizeCjsExports` | `true` | For a shared external that is CommonJS, `require()`s it at build time, enumerates its runtime named exports and bundles a synthetic ESM entry that re-exports them. See [CommonJS externals](sharing.md#commonjs-externals). **Deprecated:** leave it out. If you set `false`, check that your packages build with it on. |
| `strictImports` | `false` | Fails the build, instead of warning, on a bare import that `remoteEntry.json` doesn't declare. See [Unresolvable bare imports](#unresolvable-bare-imports). |

### When to leave `ignoreUnusedDeps` on (and when to override it)

The feature is on by default because most builds benefit from it: unused secondaries never enter `remoteEntry.json`, build output stays small, and glob-expanded libraries (RxJS, Material) don't explode. But it has a subtle interaction with cross-remote version resolution — if two remotes share different versions of Angular and one of them hasn't used `@angular/core/rxjs-interop`, the remote that does use it ends up running its own copy of the whole framework (the orchestrator never serves one package from two builds). Opt out per-package with `includeSecondaries: { keepAll: true }` for tightly-coupled framework libraries. See [Downsides of treeshaking shared packages](sharing.md#downsides-of-treeshaking-shared-packages) for the full scenario.

### Unresolvable bare imports

The bundler keeps every subpath of an external as a bare import, but the import map only has the exact keys `remoteEntry.json` declares. A secondary entry point of a shared package that `ignoreUnusedDeps` pruned, or that is in `skip`, therefore stays an import nothing resolves, and the page fails at runtime.

After writing `remoteEntry.json`, the build reads every script it wrote (shared externals, mappings, exposed modules and all chunks, including the ones `remoteEntry.json` doesn't name) and reports each bare specifier that is neither declared in `remoteEntry.json`, a published chunk, nor listed in [`externals`](#top-level-options). It warns by default; turn on `strictImports` to fail the build instead:

```js
features: { strictImports: true },
```

To fix a finding, share the missing entry point (`includeSecondaries: { keepAll: true }` keeps every secondary of a package), stop skipping it, or list it in `externals` when something else provides it.

## platform & shareScope

`platform` at the top level sets the default target (`'browser'` or `'node'`) for any shared external that doesn't declare one itself. Mix both in a single config — the builder splits the work per platform into the combined bundle (`browser-shared`, `node-shared`), package bundles (`browser-<pkg>`, `node-<pkg>`) and pool bundles (`browser-pool-<label>`, `node-pool-<label>`), and bundles each in its own step.

`shareScope`, if set, is propagated to every shared external that doesn't already have its own scope. It's passed through to `remoteEntry.json` so the orchestrator can honour it at load time.

## Common Recipes

### Share everything the root `package.json` declares

```js
shared: fromPackageJson({
  singleton: true,
  strictVersion: true,
  requiredVersion: 'auto',
}),
skip: [
  'rxjs/ajax',
  'rxjs/fetch',
  'rxjs/testing',
  'rxjs/webSocket',
],
features: { ignoreUnusedDeps: true },
```

### Hand-pick a small set of shared packages

```js
shared: fromPackageJson({ singleton: true, strictVersion: true, requiredVersion: 'auto' })
  .only(['@angular/core', 'rxjs'])
  .patch(['@angular/core'], { includeSecondaries: { keepAll: true } })
  .override({
    rxjs: {
      singleton: true,
      strictVersion: true,
      requiredVersion: 'auto',
      includeSecondaries: { resolveGlob: true, skip: 'rxjs/internal/testing/*' },
    },
  }),
features: { ignoreUnusedDeps: true },
```

`.only()` picks the packages from `package.json`, which then take the base options (plus any `.patch()`); a package in `.override()` takes the complete config given there instead.

### Keep every build on the same framework entry points

```js
shared: fromPackageJson({ singleton: true, strictVersion: true, requiredVersion: 'auto' })
  .patch(['@angular/*'], { includeSecondaries: { keepAll: true } }),
features: { ignoreUnusedDeps: true },
```

### Isolate one package with its own chunking strategy

```js
shared: fromPackageJson({ singleton: true, strictVersion: true, requiredVersion: 'auto' })
  .patch(['very-large-lib'], { build: 'package', chunks: false }),
```

### A minimal remote with no sharing (smallest possible bundle)

```js
export default withNativeFederation({
  name: 'mfe1',
  exposes: { './Component': './projects/mfe1/src/bootstrap.ts' },
  shared: {},
  skip: [],
});
```

## Full Example

```js
import { withNativeFederation, fromPackageJson } from '@softarc/native-federation/config';

export default withNativeFederation({
  name: 'shell',
  version: 'auto',

  exposes: {
    './header': './shell/header',
  },

  shared: fromPackageJson({
    singleton: true,
    strictVersion: true,
    requiredVersion: 'auto',
    includeSecondaries: false,
  }),

  skip: [
    'rxjs/ajax',
    'rxjs/fetch',
    'rxjs/testing',
    'rxjs/webSocket',
  ],

  features: {
    ignoreUnusedDeps: true,
    denseChunking: true,
  },
});
```

For details on each `shared` entry's options — `singleton`, `strictVersion`, `requiredVersion`, `includeSecondaries`, `chunks`, `build`, `platform` — see [Sharing Dependencies](sharing.md).
