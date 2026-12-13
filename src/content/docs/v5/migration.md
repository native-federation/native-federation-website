# Migration from v4

> Upgrade a Native Federation v4 build to the v5 core: every removed config form with its replacement, and the adapter contract changes.

This page takes a v4 (4.13) build to the v5 core preview. Every config form v5 removed throws a build error that names its replacement and links to a section below, so you can also start from the error message and follow its link.

- **App authors** edit a `federation.config`: start at [Before you start](#before-you-start), then [For app authors](#app-authors).
- **Adapter authors** wire core into a bundler, or call `federationBuilder` from a build script of their own: go to [For adapter authors](#adapter-authors).

> [!WARNING]
> v5 is a preview. Until a published adapter supports the v5 contract and Orchestrator 5 is out, stay on [v4](/docs/v4/core/) for production builds. See [Core → Preview status](core/index.md#preview-status). Hit a snag migrating? Report it in the [v5 feedback discussion](https://github.com/orgs/native-federation/discussions/261).

## <a id="before-you-start"></a> Before you start

- **Pin the exact prerelease** the [Overview](core/index.md#preview-status) names, without `^`, `~` or the `next` tag: every prerelease may still change the contract.
- **One core install.** A config built by one core copy and read by another throws ("Another core copy behind @softarc/native-federation/config is the likely cause"), so make sure one core install serves both your config and your build.
- **Monorepo libraries are no longer shared by default.** v4 shared every tsconfig `paths` library; v5 shares only what `sharedMappings` lists. See [shared-mappings](#shared-mappings).
- **Load the output with Orchestrator 5.** `remoteEntry.json` is written as `$version: "v5"`, which Orchestrator 4 can't read. See [Build Artifacts](core/artifacts.md).
- **Set a unique `name`.** `name` is required and names the build's cache folder, so give every project in the workspace its own.
- **Expect one cold build.** The shared cache layout changed, so the first build after the upgrade rebuilds every shared bundle.

## <a id="app-authors"></a> For app authors (`federation.config`)

Most configs need four edits: `shareAll()` becomes `fromPackageJson('package.json')`, `sharedMappings` is added as `fromTsConfig('tsconfig.json')` (or replaces `mappingsFromWorkspace()`), the top-level `skip` goes or moves onto each builder's `.skip()`, and `features.ignoreUnusedDeps` goes. A typical v4 config:

```js
import { withNativeFederation, shareAll } from '@softarc/native-federation/config';

export default withNativeFederation({
  name: 'shell',
  shared: {
    ...shareAll({ singleton: true, strictVersion: true, requiredVersion: 'auto' }),
  },
  skip: ['rxjs/ajax', 'rxjs/fetch', 'rxjs/testing', 'rxjs/webSocket'],
  features: { ignoreUnusedDeps: true },
});
```

becomes:

```js
import { withNativeFederation, fromPackageJson, fromTsConfig } from '@softarc/native-federation/config';

export default withNativeFederation({
  name: 'shell',
  // singleton, strictVersion and requiredVersion: 'auto' are the defaults
  shared: fromPackageJson('package.json'),
  // only if your tsconfig has `paths` (v4 shared them all without asking)
  sharedMappings: fromTsConfig('tsconfig.json'),
});
```

The `rxjs/*` skips can go: v5 publishes the entry points your code imports and nothing else (see [What Gets Published](core/publishing.md)).

> **Note:** **Monorepo?** v4 shared every tsconfig `paths` library unless told otherwise. v5 shares only what `sharedMappings` lists. Add `fromTsConfig('tsconfig.json')` to keep sharing them; see [shared-mappings](#shared-mappings).

In the snippets below, `cfg` on the v4 side stands for your v4 base config, such as `{ singleton: true, strictVersion: true, requiredVersion: 'auto' }`. Those values are the v5 defaults, so the v5 side leaves it out.

| v4 | v5 | Section |
| --- | --- | --- |
| `shareAll(cfg, opts)`, `fromPackageJson(cfg)`, a package map in `shared` | `fromPackageJson('package.json')` or `shared: { packages }` | [shared](#shared) |
| `share({...})` | `fromPackageJson(…).only([...]).override({...})` | [share](#share) |
| `.filter([...])`, `'@angular/*'` patterns | `.only([...])`, `'@angular'` | [filter](#filter) |
| `projectPath`, the `packageJson` build option | `fromPackageJson('apps/x/package.json')` | [project-path](#project-path) |
| top-level `skip`, RegExp or function skips, `DEFAULT_SKIP_LIST` | each builder's `.skip(['name'])` | [skip-list](#skip-list) |
| `includeSecondaries`, subpath keys such as `'rxjs/ajax'` | `secondaries: { prune, glob, include, exclude }` | [secondaries](#secondaries) |
| `features.ignoreUnusedDeps` | removed; `secondaries.include` | [ignore-unused-deps](#ignore-unused-deps) |
| `packageInfo` | `.custom({ name: { entryPoint, version } })` | [package-info](#package-info) |
| `version`, `range: 'minor' \| 'patch'` | `requiredVersion`, `range: '^' \| '~'` | [version](#version) |
| `build: 'default' \| 'separate'` | `'package'` (default) or `'pool'` | [build](#build) |
| top-level `chunks` | `chunks` per package | [chunks](#chunks) |
| `platform` on a package | top-level `platform` only | [platform](#platform) |
| `sharedMappings` array, `mappingsFromWorkspace()`, `features.mappingVersion` | `fromTsConfig('tsconfig.json')` | [shared-mappings](#shared-mappings) |
| `features.strictImports` off by default | on by default | [strict-imports](#strict-imports) |
| `features.denseChunking`, `denseExternals`, `synthesizeCjsExports` | removed | [other-config](#other-config) |

### <a id="shared"></a> `shared`, `shareAll()` and `fromPackageJson()`

`shared` takes the `fromPackageJson(from, cfg?)` builder or a hand-written `{ packages, custom }` object. `from` names the `package.json` to read, relative to the workspace root, or a list of them. `shareAll(cfg, { skipList, projectPath, overrides })` becomes one chain:

```js
// v4
shared: {
  ...shareAll(
    { singleton: true, strictVersion: true, requiredVersion: 'auto' },
    { skipList: ['my-lib'], overrides: { rxjs: { singleton: false } } },
  ),
},

// v5
shared: fromPackageJson('package.json')
  .skip(['my-lib'])
  .override({ rxjs: { singleton: false } }),
```

- **`fromPackageJson(cfg, 'apps/x')`** becomes `fromPackageJson('apps/x/package.json', cfg)`, and `fromPackageJson(cfg)` becomes `fromPackageJson('package.json', cfg)`: the file comes first. See [project-path](#project-path).
- **Calls apply in the order written**, each on what the calls before it left. Put `.skip()` before `.override()` when the override should survive it.
- **Pass the builder itself.** Core calls its `get()` when the build starts; `shared: builder.get()` passes a Promise and throws, naming `.get()`.
- **The base config merges onto the defaults** (`singleton: true`, `strictVersion: true`, `requiredVersion: 'auto'`, `build: 'package'`), instead of replacing them. A hand-written key and an `.override` start from the same defaults, so v4 configs that relied on `singleton: false` there must now set it.
- **A package map written directly in `shared`** throws. Move it into `shared.packages`:

  ```js
  shared: { packages: { rxjs: { singleton: false } } },
  ```

- **Every package is looked up from the workspace root**, and one that isn't installed there throws (`Could not resolve 'rxjs' from /ws.`), whether anything imports it or not. Leave it out with `.skip(['rxjs'])`, or list it in `externals` when the host provides it. With pnpm and no hoisting, a dependency installed only in a sub-project's `node_modules` throws the same way: hoist it, or place it:

  ```js
  .override({ rxjs: { packageJson: 'apps/shell/node_modules/rxjs/package.json' } })
  ```

- **Without `shared`, nothing is shared** (v4 shared every dependency). The build logs `Nothing is shared: the config has no shared.`

### <a id="share"></a> `share()`

`share({ name: cfg, … })` shared exactly the names it listed. Keep those names with `.only()` and give each its config with `.override()`:

```js
// v4
shared: share({
  rxjs: { singleton: true },
  '@angular/core': { singleton: true, strictVersion: true },
}),

// v5
shared: fromPackageJson('package.json')
  .only(['rxjs', '@angular/core'])
  .override({
    rxjs: { singleton: true },
    '@angular/core': { singleton: true, strictVersion: true },
  }),
```

An `.override` starts the package from the defaults (`singleton` and `strictVersion` true, `requiredVersion: 'auto'`). Next to a `shareAll()` spread, drop the `.only()`: the base shares every dependency and `.override()` adjusts the listed ones.

### <a id="filter"></a> `.filter()` and package names

`.filter(names)` becomes `.only(names)`, on `fromPackageJson` and `fromTsConfig` alike. Names changed meaning too:

- **A name is a package, not a pattern.** It covers that package and every package under it at a `/`, so a scope is written bare: `'@angular'` covers `@angular/core` and `@angular/common`.
- **A `*` is literal.** `'@angular/*'` matches nothing: `.only` and `.patch` throw that the name isn't declared, and `.skip` skips nothing. A prefix such as `'lodash*'` has no equivalent; list the packages.
- **Two `.only()` calls intersect.** v4 unioned two `.filter()` calls; merge them into one call.
- **A typo throws.** A name in `.only`, `.patch` or `.override` that matches no dependency fails the build. `.skip` never checks its names, so one preset list can serve every app.

```js
// v4
fromPackageJson(cfg).filter(['@angular/*']).filter(['rxjs'])

// v5
fromPackageJson('package.json').only(['@angular', 'rxjs'])
```

### <a id="project-path"></a> `projectPath` and the `packageJson` option

The second argument of `fromPackageJson(cfg, projectPath)`, the `projectPath` of `shareAll` and `share`, and the build option `packageJson` are gone. Name the file instead, relative to the workspace root:

```js
// v4
shared: fromPackageJson(cfg, 'apps/shell'),

// v5
shared: fromPackageJson('apps/shell/package.json'),
```

Pass a list to read several files; the first file that declares a dependency gives its range, and a later file with a different range warns:

```js
shared: fromPackageJson(['apps/shell/package.json', 'libs/ui/package.json']),
```

The files say what is declared. Every package is still looked up from the workspace root (see [shared](#shared) for pnpm without hoisting).

### <a id="skip-list"></a> Skip lists

The top-level `skip` throws, `skip: []` included. Each builder leaves out what it declares:

```js
// v4
skip: ['@nx/angular', 'lodash', '@org/legacy'],

// v5
shared: fromPackageJson('package.json').skip(['@nx/angular', 'lodash']),
sharedMappings: fromTsConfig('tsconfig.json').skip(['@org/legacy']),
```

- **`.skip()` takes names only.** A RegExp or a function throws: list the names.
- **A builder's `.skip()` names whole packages.** To leave out one entry point, exclude it on its package: `.patch(['lib'], { secondaries: { exclude: ['internal'] } })`.
- **`DEFAULT_SKIP_LIST` is gone** (an import of it fails), and so are `SkipList`, `PreparedSkipList`, `prepareSkipList` and `isInSkipList`. `fromPackageJson` always leaves out the runtime packages (`es-module-shims`, `@softarc/native-federation-orchestrator`, `@softarc/native-federation-runtime`, `vanilla-native-federation`), and the [import walk](core/publishing.md#the-walk) leaves out what nothing imports, such as `@types/*` and build tools. A spread of `DEFAULT_SKIP_LIST` can simply go.

### <a id="secondaries"></a> `includeSecondaries` and subpath keys

`includeSecondaries` is gone. A package states what it publishes with `secondaries: { prune, glob, include, exclude }`, with paths relative to the package (`'.'` is the main entry, a leading `./` is optional, `*` matches any characters). Every entry point your code imports is published, so most configs need nothing:

| v4 | v5 |
| --- | --- |
| `includeSecondaries: true` (the default) | leave it out |
| `includeSecondaries: false` | leave it out; an imported entry point is shared instead of bundled into its importer. To forbid one: `secondaries: { exclude: ['sub'] }` |
| `{ keepAll: true }` | `secondaries: { prune: false }`: every explicit `exports` entry of a package something imports |
| `{ resolveGlob: true }` | `secondaries: { glob: true }`: the files under its wildcard exports too |
| `{ skip: ['rxjs/internal/x'] }` | `secondaries: { exclude: ['internal/x'] }` |
| `{ keepAll: true, resolveGlob: true }` | `secondaries: { prune: false, glob: true }`; for `@angular/common` that is every locale, so prefer `prune: false` with an `include` of the locales you need |

A subpath key or name throws too: a call and a key name whole packages, and an entry point is chosen on its package:

```js
// v4
shared: { ...shareAll(cfg), ...share({ '@angular/common/locales/de': { singleton: true } }) },

// v5: published even though nothing imports it
shared: fromPackageJson('package.json')
  .patch(['@angular/common'], { secondaries: { include: ['locales/de'] } }),
```

- `.only(['p/sub'])` becomes `secondaries: { include: ['sub'] }` on `p`; `.skip(['p/sub'])` becomes `secondaries: { exclude: ['sub'] }`.
- A subpath in `.patch` or `.override` that set config fields becomes a `.patch` on the package: config is per package.
- `include: ['locales/*']` alone lists nothing; the files under a wildcard export need `glob: true` (`{ glob: true, include: ['locales/*'] }`). An exact path such as `'locales/de'` publishes its file without `glob`.
- `secondaries` takes only `prune`, `glob`, `include` and `exclude`; a v4 key left in it (`secondaries: { keepAll: true }`) throws.
- With `prune: false`, exclude any entry point only Node can load (a `server` or `testing` entry), or the bundler fails on it.

On a shared mapping the paths are full names; see [shared-mappings](#shared-mappings).

### <a id="ignore-unused-deps"></a> `features.ignoreUnusedDeps`

`features.ignoreUnusedDeps` throws, `true` and `false` alike: remove it. Your imports always decide what is published: core follows the imports of the exposed modules, the adapter's entry points and every entry published even when nothing imports it (the [import walk](core/publishing.md#the-walk)), and publishes the shared packages and mappings they reach. `true` was the v4 default, so removing it changes nothing.

`false` published every declared package and mapping, imported or not. To keep that, include every entry in the base config:

```js
shared: fromPackageJson('package.json', { secondaries: { include: ['*'] } }),
// add glob: true for `*` paths keys
sharedMappings: fromTsConfig('tsconfig.json', { secondaries: { include: ['*'] } }),
```

Or name only what you need: `.patch(['@org/ui'], { secondaries: { include: ['.'] } })` publishes `@org/ui` even when nothing imports it.

### <a id="package-info"></a> `packageInfo`

`packageInfo` on a shared key throws. A file with no package around it is a **custom entry**:

```js
// v4
'my-lib': { packageInfo: { entryPoint: './vendor/my-lib/index.js', version: '1.4.0' } },

// v5
shared: fromPackageJson('package.json').custom({
  'my-lib': { entryPoint: 'vendor/my-lib/index.js', version: '1.4.0' },
}),
```

`entryPoint` (relative to the workspace root) and an exact `version` are required; `esm` and `prune` are optional, next to the usual package fields. A custom key may not equal or sit under a shared package: to pin the file of an installed package, `.skip()` it first (`.skip(['joi']).custom({ joi: { … } })`). A package with its own `package.json` outside `node_modules` (vendored, a prebuilt checkout) is placed instead, so it keeps its `exports`, entry points and version:

```js
.override({ 'my-lib': { packageJson: 'vendor/my-lib/package.json' } })
```

See [Custom entries](core/sharing.md#custom-entries).

### <a id="version"></a> `version` and `requiredVersion`

`requiredVersion` is the one version input. `version` on a shared package throws: write the range alone, or override the installed version inside `requiredVersion`:

```js
// v4
'@angular/core': { version: '17.0.0', requiredVersion: '^17.0.0' },

// v5: the range alone; the installed version is published
'@angular/core': { requiredVersion: '^17.0.0' },

// v5: an override, published as the version, with a range derived from it
'@angular/core': { requiredVersion: { version: '17.0.0', range: '^' } },
```

- **`range: 'minor'` and `'patch'` throw.** Write `'^'` and `'~'`.
- **Derived ranges are floored.** `{ range: '^' }` on 17.3.5 gives `^17.0.0` (v4: `^17.3.5`); `{ range: '^', floor: false }` keeps `^17.3.5`. The object's default `range` is `'~'`, and it applies to the installed version (or the override), not the declared range.
- **A range the version doesn't satisfy fails the build**, naming the package, the version and the range. A range a sub-project's `package.json` declares counts too: hoist the dependency, install a version in range, or derive the range from the installed one with `.patch(['rxjs'], { requiredVersion: { range: '~' } })`.
- **A range semver can't read throws**, and so does `''`: write `'auto'` or a real range. `'auto'` still turns a declared `workspace:*` or `catalog:` into `~` on the installed version.
- **A package whose `package.json` has no version throws**, naming `requiredVersion: { version }`.
- **A later `.patch` replaces `requiredVersion` whole.** Write every field you want.
- The type `AutoRequiredOptions` is now `RequiredVersionOptions`. `setInferVersion()` is a no-op; remove the call.

See [Versions](core/versions.md) for the full rules.

### <a id="build"></a> `build` modes

Every package is built in a bundle of its own by default. `build: 'separate'` and `'default'` throw, on shared packages and mappings: leave `build` out.

- **A shared package takes `'package'` (the default) or `'pool'`**; a mapping takes only `'package'`.
- **One entry point fails to build?** Leave it out with `secondaries: { exclude: ['<subpath>'] }` instead of giving it a bundle of its own.
- **`chunks` on a package now applies** to that package's own bundle. Remove it unless you mean it.
- **Pool members must agree** on `chunks` and on their share scope (the package's own `shareScope`, else the top-level one), or the build throws, naming them.
- **More bundles cost cold-build time and memory.** `build: 'pool'` (shared) and `.package()` (mappings) put several packages in one bundle.

```js
shared: fromPackageJson('package.json')
  .patch(['lib-a', 'lib-b'], { pool: 'ui', build: 'pool' }),
```

### <a id="chunks"></a> Top-level `chunks`

The top-level `chunks` throws, `chunks: true` included. Code splitting is set per package and is on by default:

```js
// v4
chunks: false,

// v5
shared: fromPackageJson('package.json', { chunks: false }),
sharedMappings: fromTsConfig('tsconfig.json', { chunks: false }),
```

Or `.patch([...], { chunks: false })` on the packages that need it. The exposed modules always split.

### <a id="platform"></a> Per-package `platform`

`platform` is set once, at the top level (`'browser'` by default), and every shared bundle is built for it. A `platform` on a shared package throws: in the base config, in `.patch()` or `.override()`, on a hand-written key or on a custom entry.

```js
// v4
shared: fromPackageJson(cfg).patch(['my-node-lib'], { platform: 'node' }),

// v5
platform: 'node',
shared: fromPackageJson('package.json'),
```

A browser-only package in a node build: leave it out with `.skip(['<name>'])`, so the modules that import it bundle it, or make two builds, one per platform.

### <a id="shared-mappings"></a> `sharedMappings`

`mappingsFromWorkspace()` and the array form throw. Pass `fromTsConfig(from, cfg?)`, naming the tsconfig your build compiles with, relative to the workspace root:

```js
// v4
sharedMappings: mappingsFromWorkspace({ singleton: true })
  .only(['@org/*'])
  .package('@org/data', { version: '3.0.0' }),

// v5
sharedMappings: fromTsConfig('tsconfig.json', { singleton: true })
  .only(['@org'])
  .package('@org/data', { version: '3.0.0' }),
```

- **Without `sharedMappings`, no mapping is shared** (v4 shared every `paths` key). The build logs `No mapping is shared: sharedMappings lists no packages.` An array, `[]` included, throws: leave the field out.
- **Tuples and objects become calls.** `[names, cfg]` becomes `.patch(names, cfg)`; `{ package: 'n', ...cfg }` becomes `.package('n', cfg)`. Calls apply in the order written.
- **Names are package keys, as in `fromPackageJson`.** `'@org'` covers `@org/ui` and `@org/data`. A typo in `.only`, `.patch` or `.package` throws.
- **Each `paths` key is its own package and bundle.** v4 grouped `@org/ui/table` and `@org/ui/button` under `@org/ui`; keep them together with `.package('@org/ui')`.
- **`features.mappingVersion` throws.** Every mapping publishes an exact version: one you set (`.patch(['@org/ui'], { version: '1.0.0' })`), else the first `package.json` with a `version` from the library up to the workspace root. Libraries without one fail the build in one error that lists them; a `version` in the root `package.json` covers them all.
- **Mapping `includeSecondaries` becomes `secondaries`, with full names.** `{ keepAll: true }` on a key is `.patch(['<key>'], { secondaries: { include: ['<key>'] } })`; `resolveGlob` is `{ glob: true }`; `skip` is `exclude`. `pool`, `platform`, `packageJson`, `entryPoint` and `packageInfo` throw on a mapping.
- **A `*` key needs a `*` in its path.** `'@env/*': ['src/env.ts']` throws: give the file an exact key, or `.skip(['@env/*'])`.
- **Two published keys on one file throw**, since a remote importing both would run the file twice: `.skip` one.
- **A library is a mapping or a shared package.** When both declare it, the mapping wins and `shared` drops it with a warning that names the fix.
- **A mapping name can be any name** (`@shared`, `~app/utils`). The build fails only on a name that isn't a barrel (a dot in the last segment that isn't a file extension), contains a `:`, or has an empty, `.` or `..` segment.

See [Sharing Monorepo Libraries](core/shared-mappings.md).

### <a id="strict-imports"></a> Strict imports on by default

`features.strictImports` defaults to `true`: a full build fails on a bare import that `remoteEntry.json` doesn't declare, naming the import, the file that imports it and why it isn't published. Watch rebuilds only warn. Fix the import, publish the entry point (`secondaries.include`), list it in `externals` when something else provides it, or set `features.strictImports: false` to warn only. See [The bare-import check](core/publishing.md#bare-import-check).

### <a id="other-config"></a> Other config changes

- **`features.denseChunking`, `features.denseExternals` and `features.synthesizeCjsExports` are removed.** The `remoteEntry.json` format the dense flags enabled is now the only one, and CommonJS named exports are always synthesized. Delete the keys; a typed config fails to compile with them.
- **`features` holds `integrityHashes` and `strictImports`** only.
- **Externals win.** A `shared` or `sharedMappings` name that an `externals` entry matches is dropped (not walked, built or published) with one warning; the walk stops at externals.
- **Only value imports count.** A package imported only as a type (`import type`, `/// <reference>`) is no longer published.
- **`exports` conditions are read in the package's own key order** for the build's platform, and a string `browser` field is read on browser builds. A few packages resolve to a different file than in v4; pin one with `.skip(['joi']).custom({ joi: { entryPoint, version } })`.
- **`chunkNames`** is new: `{ importPrefix, filePrefix }` (defaults `@nf-internal` and `chunk-`).

## <a id="adapter-authors"></a> For adapter authors

These changes matter if you maintain a build adapter or drive `federationBuilder` from a build script. [Build Adapters](core/build-adapters.md) and [Build Process](core/build-process.md) describe the v5 contract in full.

### <a id="init"></a> Start with `federationBuilder.init`

`init` resolves to the builder, and accessors read from it:

```js
// v4
await federationBuilder.init({ options, adapter });
await esbuild.build({ external: federationBuilder.externals /* … */ });
await federationBuilder.build();

// v5
const fb = await federationBuilder.init({ options, adapter });
await esbuild.build({ external: fb.bareImports /* … */ });
await fb.build();
```

The first `build()` after every `init` is a full build.

### <a id="adapter-options"></a> `NFAdapterOptions`

`FederationOptions` is now `NFAdapterOptions` (the old name stays as a deprecated alias): `{ workspaceRoot, outputPath, federationConfig, tsConfig?, entryPoints?, dev?, cacheRoot?, buildNotificationsEndpoint?, navigator?, analysis? }`.

| Removed v4 field | v5 |
| --- | --- |
| `projectName` | the config's `name` names the cache folder |
| `cacheExternalArtifacts` | the cache is always on |
| `verbose` | call `setLogLevel` from `@softarc/native-federation/internal` before `init` |
| `watch`, `watchLinkedDeps` | adapter-side; feed the watcher from `fb.inputs` and `linkedSharedDirs(config)` |
| `buildNotifications` | pass `buildNotificationsEndpoint` while notifications are on |
| `packageJson` | name the file in `fromPackageJson(from)` |

- `tsConfig` resolves against `workspaceRoot` only, and a missing file throws.
- Every `entryPoints` file starts the import walk, next to the exposed modules, and a missing one throws. Pass every file your bundler builds with `fb.bareImports`, the host's `main.ts` included.

### <a id="providers"></a> Pass the TypeScript providers

Core reads tsconfig `paths` and imports through providers the adapter passes. Import them from the new entry point and pass them uncalled:

```js
import { typescriptAnalysis, typescriptNavigator } from '@softarc/native-federation/typescript';

const fb = await federationBuilder.init({
  options: { /* … */ navigator: typescriptNavigator, analysis: typescriptAnalysis },
  adapter,
});
```

Without them the build throws when one is first needed, naming the missing field.

### <a id="cache-key"></a> `sharedCacheKey` and the cache

- `externalsCacheKey` is renamed `sharedCacheKey` and is **required**. `setBuildAdapter` and `init` throw without it; an adapter still setting the old name gets a message naming the rename.
- Core owns the cache. `createFederationCache`, `bundlerCache` and the cache argument of `normalizeFederationOptions` are gone. Pass the folder as `cacheRoot` (default `node_modules/.cache/native-federation`); core keeps its files under `<cacheRoot>/<name>` and empties that folder on a core version change, so keep compiler caches outside it.

### <a id="bundle-options"></a> `setup()` takes `NFBundleOptions`

`NFBuildAdapterOptions` is now `NFBundleOptions` (a deprecated, non-generic alias remains):

| v4 field | v5 |
| --- | --- |
| `external` | `bareImports` |
| `entryPoints` with `key` | `entryPoints: { fileName, outName }[]`, sorted by `outName` |
| `mappedPaths`, `cache` | `resolveMappingImport`, built by core |
| `tsConfigPath`, `dev`, `watch` | take them when the adapter is created |
| `hash` | build unhashed; core names the files |
| `isMappingOrExposed`, `optimizedMappings` | read `kind` |
| `platform` | set on shared bundles only |

Bundle names are opaque (`<segment>-<8 hex>`), so treat the `name` passed to `setup`, `build`, `dispose` and `cacheData` as a key only.

### <a id="bundle-result"></a> `build()` returns `NFBundleResult`

`build()` returns `{ outputs, inputs }`. Every output names its `kind`:

```ts
type NFBundleOutput =
  | { fileName: string; kind: 'entry'; entry: string } // entry = the EntryPoint.outName
  | { fileName: string; kind: 'chunk' | 'asset' };
```

A module imported only dynamically is a `chunk`. `inputs` lists the absolute paths whose change can change the bundle (it may be empty). Core throws on a result it can't read: a duplicate `entry`, an `outName` with no output, a relative path, a file outside `outdir`, and so on.

### <a id="renamed-exports"></a> Renamed and removed exports

| v4 | v5 |
| --- | --- |
| `getExternals(config)` | `getBareImports(config)` |
| `federationBuilder.externals` | `fb.bareImports` |
| `ExternalConfig` | `DependencyConfig` |
| `SharedExternalsConfig` | `SharedDependenciesConfig` (`{ packages?, custom? }`) |
| `PackageJsonExternalsBuilder` | `PackageJsonDependenciesBuilder` |
| `WorkspaceMappingsBuilder` | `TsConfigMappingsBuilder` |
| `ExternalsCacheKey` | `SharedCacheKey` |
| `matchesExternal` (`./internal`) | `matchesName` |
| `createMappingImportResolver` (`./internal`) | `fb.createMappingImportResolver()` |
| `WatchSources` | `fb.inputs` |
| `createFederationCache`, `NFAdapterInput`, `densifyExternals`, `toDenseSharedInfoFormat`, `writeImportMap`, `inferProjectPath`, `getChecksum`, `findRootTsConfigJson` | removed |

See the [API Reference](core/api-reference.md) for every v5 export.

## <a id="runtime"></a> Runtime: Orchestrator 5

A v5 `remoteEntry.json` has one record per package, each with its own `entries` and `chunks`, and no top-level `chunks`. Loading it needs Orchestrator 5; the [v4 Orchestrator docs](/docs/v4/orchestrator/) describe the current release. See [Build Artifacts](core/artifacts.md) for the format.
