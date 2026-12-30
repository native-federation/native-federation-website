# Migration from v4

> Move from Native Federation v4 to v5 — first the hosts, then the remotes — with a replacement for every removed option.

This page takes you from v4 (core 4.14, Orchestrator 4.12) to the v5 preview. Upgrade your hosts first: Orchestrator 5 loads v4 and v5 remotes on one page, so the remotes can follow one by one.

> [!WARNING]
> v5 is a preview. The orchestrator, core and the esbuild adapter are on npm; the Angular adapter isn't yet, so an Angular build has to stay on [v4](/docs/v4/angular-adapter/). You can already upgrade the orchestrator in any host. Hit a snag migrating? Report it in the [v5 discussion](https://github.com/orgs/native-federation/discussions/261).

## <a id="checklist"></a> What applies to you

| You have | What to do |
| --- | --- |
| A page with `quickstart.mjs` | [Change the URL](#host-install). Do you use `__NF_REGISTRY__`? Also [move to the bus](#registry). |
| A host that calls `initFederation` | [Update the package](#host-install), [pass the converter](#converter) and [check your options](#host-options). |
| A Node.js host (SSR) | The same, on Node.js 22 or newer. Do you pass `hostInstances`? See [`hostInstances`](#host-instances). |
| A remote on v4 | Nothing, until its hosts run Orchestrator 5. Then [upgrade the remote](#remotes). |
| A `federation.config` | [For app authors](#app-authors): most configs need a few edits. |
| A build with the esbuild adapter | [Upgrade the remote](#remotes), and check the [adapter's own changes](https://github.com/native-federation/esbuild-adapter/tree/v5.0.0-next.0#migrating-from-v4). |
| A build adapter or a build script of your own | [For adapter authors](#adapter-authors). |

If a v5 build throws an error that links to this page, you can also start there: the link opens the section with the replacement.

## <a id="runtime"></a> 1. Upgrade your hosts

Do this before any remote moves to v5. Orchestrator 4 doesn't support v5 remotes: such a remote can fail with `Failed to resolve module specifier`.

### <a id="host-install"></a> Update the orchestrator

With the quickstart, change the URL of the script. This one reads v4 and v3 remotes too, so nothing else changes:

```html
<script src="https://unpkg.com/@softarc/native-federation-orchestrator@5.0.0-next.4/quickstart.mjs"></script>
```

With your own host script, install the exact version. On a server it needs Node.js 22 or newer:

```bash
npm install -E @softarc/native-federation-orchestrator@5.0.0-next.4
```

### <a id="converter"></a> Keep loading v4 remotes

`initFederation` and `initNodeFederation` read v5 remotes only, unless you pass the converter. Without it, a v4 remote is skipped, with a warning you only see when you [set a `logger`](orchestrator/configuration.md#logging):

```ts
import { initFederation } from '@softarc/native-federation-orchestrator';
import { convertV4RemoteEntry } from '@softarc/native-federation-orchestrator/v4';

await initFederation(manifest, {
  convertLegacyRemoteEntryFn: convertV4RemoteEntry,
  // …your options
});
```

It also converts the host's own `remoteEntry.json`, so a host built with v4 needs it as well. See [Remotes built with Native Federation 4](orchestrator/configuration.md#v4-remotes).

### <a id="host-options"></a> Check your options

TypeScript reports the removed options. In plain JavaScript they are ignored without a warning.

| v4 | v5 |
| --- | --- |
| `profile.enableDebugging` | `devtools.preferDevBuilds` |
| `strict.strictEntryPointCoverage`, `profile.scopeUncoveredEntrypoints` | removed; delete them |
| `feature.convertFlatSharedInfo` | removed; the converter does this |
| `exposeStorageGetter` | `devtools.exposeState`. The old name still works. |
| a transform typed `(entry: RemoteEntry) => RemoteEntry` | the type `TransformRemoteEntry` from `/options`. Read `entries` instead of `outFileName`. See [Transforming remote entries](orchestrator/configuration.md#transforming-remote-entries). |

### <a id="registry"></a> Replace the event registry

`init-registry.mjs`, the `/registry` import and `window.__NF_REGISTRY__` are gone. Use the [communication](/docs/v4/communication/) bus. The quickstart announces `orch.init-ready` on it:

```html
<!-- v4 -->
<script src="…/init-registry.mjs"></script>
<script>
  window.__NF_REGISTRY__.onReady('orch.init-ready', ({ loadRemoteModule }) => { /* … */ });
</script>

<!-- v5: load install.js before the quickstart -->
<script src="https://unpkg.com/@softarc/native-federation-communication@4.0.0/install.js"></script>
<script>
  __NF_BUS__.on('orch.init-ready', ({ loadRemoteModule }) => { /* … */ });
</script>
```

For your own events, see [Migrating from the registry](/docs/v4/communication/migrating-from-registry/). The bus works with v4 too, so you can make this change first.

### <a id="host-instances"></a> `hostInstances` on Node.js

`hostInstances` takes one form, an object with a `load` function, and needs `hostRemoteEntry`. The old forms are rejected:

| v4 | v5 |
| --- | --- |
| `'all'` | `{ load: s => import(s) }` |
| `{ include: ['@angular/'] }` | `{ load: s => (s.startsWith('@angular/') ? import(s) : undefined) }` |
| `{ exclude: ['rxjs'] }` | `{ load: s => (s.startsWith('rxjs') ? undefined : import(s)) }` |
| a map `modules` | `{ load: s => modules[s] }` |

Only packages that the host's `remoteEntry.json` lists as shared singletons are bridged. See [Bridging host singletons](orchestrator/node.md#host-instances).

### <a id="host-behaviour"></a> Good to know

- **A stored cache is dropped once.** With `localStorage` or `sessionStorage`, the first page load fetches every `remoteEntry.json` again. There is nothing to do.
- **Scripts that read the storage** use `get(key)` with a key from `keys`; the v4 key names are gone. See [Discovering the storage from tools](orchestrator/configuration.md#storage-pointer).
- **A host that shares only a secondary entry point**, such as `@angular/core/rxjs-interop` without `@angular/core`, serves the package without its root. Publish the root too; see [When the host's build lacks an entrypoint](orchestrator/version-resolver.md#when-the-hosts-build-lacks-an-entrypoint).
- **An entry URL without a file extension** (`https://example.org/remotes/entry`) counts as a folder, also with a dot in the `cacheTag`. Give it a file name, such as `remoteEntry.json`.
- **Replaced an adapter through `/sdk`?** The [orchestrator repository](https://github.com/native-federation/orchestrator/blob/v5.0.0-next.4/docs/migration-v5.md#type-changes-on-sdk-and-options) lists the changed types.

## <a id="remotes"></a> 2. Upgrade your remotes

Start when every host that loads the remote runs Orchestrator 5. Then upgrade the remotes in any order; v4 and v5 remotes share packages with each other.

1. **Check the preconditions** under [Before you start](#before-you-start).
2. **Install v5.** With the esbuild adapter:

   ```bash
   npm install -D -E @softarc/native-federation@5.0.0-next.7 @softarc/native-federation-esbuild@5.0.0-next.0
   ```

   Then check the [adapter's own changes](https://github.com/native-federation/esbuild-adapter/tree/v5.0.0-next.0#migrating-from-v4): it dropped a few options, the React preset and the skip lists. Do you call `federationBuilder` yourself, or use an adapter of your own? See [For adapter authors](#adapter-authors).

3. **Update the config**, see [For app authors](#app-authors).
4. **Build it, and fix what the build reports.** v5 checks more than v4: [imports](#strict-imports), [option names](#other-config) and [versions](#version).
5. **Deploy** the new `remoteEntry.json` and the files next to it.

When all your remotes run v5, remove `convertLegacyRemoteEntryFn` from the hosts, or load `quickstart-v5.mjs` instead of `quickstart.mjs`.

### <a id="before-you-start"></a> Before you start

- **Use Node.js 22 or newer.**
- **Pin the exact versions**, without `^`, `~` or the `next` tag: a later prerelease may still change the contract.
- **One core install.** A config built by one core copy and read by another throws ("Another core copy behind @softarc/native-federation/config is the likely cause"), so make sure one core install serves both your config and your build.
- **Set a unique `name`.** `name` is required and names the build's cache folder, so give every project in the workspace its own.
- **Monorepo libraries are no longer shared by default.** v4 shared every tsconfig `paths` library; v5 shares only what `sharedMappings` lists. See [shared-mappings](#shared-mappings).
- **Expect one cold build.** The first build rebuilds every shared bundle.
- **Shared versions can change.** `fromPackageJson` takes each package from the folder of the `package.json` that declares it, not from the workspace root. Compare the `version` fields in `remoteEntry.json` when your projects have their own `node_modules`.

## <a id="app-authors"></a> For app authors (`federation.config`)

Almost every removed form throws a build error that names its replacement. Most configs need four edits: `shareAll()` becomes `fromPackageJson('package.json')`, `sharedMappings` is added as `fromTsConfig('tsconfig.json')` (or replaces `mappingsFromWorkspace()`), the top-level `skip` goes or moves onto each builder's `.skip()`, and `features.ignoreUnusedDeps` goes. A typical v4 config:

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
| `version: 'auto'` for the app itself | `versionFromPackageJson()` | [app-version](#app-version) |
| `packageInfo` | `.custom({ name: { entryPoint, version } })` | [package-info](#package-info) |
| `version` on a package, `range: 'minor' \| 'patch'` | `requiredVersion`, `range: '^' \| '~'` | [version](#version) |
| `build: 'default' \| 'separate'` | `'package'` (default) or `'pool'`; mappings also `'all'` | [build](#build) |
| top-level `chunks` | `chunks` per package | [chunks](#chunks) |
| `platform` on a package | top-level `platform` only | [platform](#platform) |
| `sharedMappings` array, `mappingsFromWorkspace()`, `features.mappingVersion` | `fromTsConfig('tsconfig.json')` | [shared-mappings](#shared-mappings) |
| `features.strictImports` off by default | on by default | [strict-imports](#strict-imports) |
| `features.denseChunking`, `denseExternals`, `synthesizeCjsExports` | removed; always on | [other-config](#other-config) |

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

- **Every package must be installed**, whether anything imports it or not; one that isn't throws (`Could not resolve 'rxjs' from /ws, …`). Leave it out with `.skip(['rxjs'])`, or list it in `externals` when the host provides it.
- **Packages are looked up from the folder of the `package.json` that declares them**, so a dependency installed only in a sub-project works. Only packages in a hand-written `shared: { packages }` are looked up from the workspace root.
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
- **A `*` is literal.** `'@angular/*'` matches nothing, so `fromPackageJson` throws on it in `.only`, `.patch` and `.skip`. In `fromTsConfig` a name with a `*` stands for the `paths` key that is written that way. A prefix such as `'lodash*'` has no equivalent; list the packages.
- **Two `.only()` calls intersect.** v4 unioned two `.filter()` calls; merge them into one call.
- **A typo throws.** A name in `.only`, `.patch` or `.override` that matches no dependency fails the build. `.skip` accepts names that aren't there, so one preset list can serve every app.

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

Or name only what you need: `.patch(['lib-a'], { secondaries: { include: ['.'] } })` on `fromPackageJson` publishes `lib-a` even when nothing imports it.

### <a id="app-version"></a> `version: 'auto'` for the app itself

The top-level `version`, the app's own, no longer takes `'auto'`. Pass a string, or read it from a `package.json`:

```js
import { withNativeFederation, versionFromPackageJson } from '@softarc/native-federation/config';

export default withNativeFederation({
  name: 'mfe1',
  version: versionFromPackageJson(), // the workspace root's
  // version: versionFromPackageJson('apps/mfe1/package.json'),
});
```

The path is relative to the workspace root. A `package.json` that is missing or has no `version` fails the build; in v4 it only warned.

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
- **A range you write must fit the version**, or the build fails, naming the package, the version and the range. Install a version in range, or derive the range with `.patch(['rxjs'], { requiredVersion: { range: '~' } })`. A range declared in `package.json` that doesn't fit the installed version is replaced by `~` on that version.
- **A range semver can't read throws**, and so does `''`: write `'auto'` or a real range. `'auto'` still turns a declared `workspace:*` or `catalog:` into `~` on the installed version.
- **A package whose `package.json` has no version throws**, naming `requiredVersion: { version }`.
- **A later `.patch` replaces `requiredVersion` whole.** Write every field you want.
- **`setInferVersion()` is gone**; remove the call. The type of the object form is `RequiredVersionConfig`.

See [Versions](core/versions.md) for the full rules.

### <a id="build"></a> `build` modes

Every package is built in a bundle of its own by default. `build: 'separate'` and `'default'` throw, on shared packages and mappings: leave `build` out.

- **A shared package takes `'package'` (the default) or `'pool'`**, which builds the packages with one `pool` label in one bundle.
- **A mapping also takes `'all'`.** v4 built all mappings in one bundle; `fromTsConfig('tsconfig.json', { build: 'all' })` keeps that. By default each library is now a bundle of its own.
- **One entry point fails to build?** Leave it out with `secondaries: { exclude: ['<subpath>'] }` instead of giving it a bundle of its own.
- **`chunks` on a package now applies** to that package's own bundle. Remove it unless you mean it.
- **Packages in one bundle must agree** on `chunks`, and a pool on its share scope, or the build throws, naming them. A package that leaves `chunks` out counts as `true`.
- **More bundles cost cold-build time and memory.** `build: 'pool'` puts several packages in one bundle.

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
- **Each `paths` key is its own package and bundle.** v4 grouped `@org/ui/table` and `@org/ui/button` under `@org/ui`; keep them together with `.package('@org/ui')`. To build all libraries in one bundle, as v4 did, see [build](#build).
- **`features.mappingVersion` throws.** Every mapping publishes an exact version: one you set (`.patch(['@org/ui'], { version: '1.0.0' })`), else the first `package.json` with a `version` from the library up to the workspace root. Libraries without one fail the build in one error that lists them; a `version` in the root `package.json` covers them all.
- **Mapping `includeSecondaries` becomes `secondaries`, with full names.** `{ keepAll: true }` on a key is `.patch(['<key>'], { secondaries: { include: ['<key>'] } })`; `resolveGlob` is `{ glob: true }`; `skip` is `exclude`. `platform`, `packageJson`, `entryPoint` and `packageInfo` throw on a mapping.
- **A `*` key needs a `*` in its path.** `'@env/*': ['src/env.ts']` throws: give the file an exact key, or `.skip(['@env/*'])`.
- **Two published keys on one file throw**, since a remote importing both would run the file twice: `.skip` one.
- **Built libraries are shared too.** A `paths` target such as `./dist/ui` counts when the folder's `package.json` names an ES module, so it needs a version as well. A path into `node_modules` is not a mapping: list that package in `shared`.
- **Import stylesheets and JSON files by relative path.** `import '@org/ui/style.css'` fails the build when `@org/ui` is shared.
- **A library is a mapping or a shared package.** When both declare it, the mapping wins and `shared` drops it with a warning that names the fix.
- **A mapping name can be any name** (`@shared`, `~app/utils`). The build fails only on a name that isn't a barrel (a dot in the last segment that isn't a file extension), contains a `:`, or has an empty, `.` or `..` segment.

See [Sharing Monorepo Libraries](core/shared-mappings.md).

### <a id="strict-imports"></a> Strict imports on by default

`features.strictImports` was off by default and is now on. The build fails on two things:

- **An import that nothing provides.** The error names the import, the file that imports it and why it isn't published. Fix the import, publish the entry point (`secondaries.include`), or list it in `externals` when something else provides it.
- **A name the shared package doesn't export** (`'react' has no export 'nope'`). The usual cause is a type that is re-exported without `export type`.

Set `features.strictImports: false` to only warn. In a watch session, once a build has succeeded, unresolved imports only warn and names are not checked. See [The import checks](core/publishing.md#bare-import-check).

### <a id="other-config"></a> Other config changes

- **Unknown options throw**, so a typo no longer goes unnoticed. The error lists the options that exist.
- **`features.denseChunking`, `features.denseExternals` and `features.synthesizeCjsExports` are removed**: what they did is always on. Delete them; core warns when one is still set, and a typed config fails to compile.
- **`nf-graph.json`** is a new file next to `remoteEntry.json`, for devtools. It holds the names of your built files and packages. Turn it off with `features: { importGraph: false }`.
- **The default import of a CommonJS package** is its `module.exports`, or its own `default` when it sets `__esModule`. Remove workarounds such as `lib.default ?? lib`. See [CommonJS packages](core/sharing.md#commonjs).
- **Externals win.** A `shared` or `sharedMappings` name that an `externals` entry matches is dropped (not walked, built or published) with one warning; the walk stops at externals.
- **Only value imports count.** A package imported only as a type (`import type`, `/// <reference>`) is no longer published.
- **`exports` conditions are read in the package's own key order** for the build's platform, and a string `browser` field is read on browser builds. A few packages resolve to a different file than in v4; pin one with `.skip(['joi']).custom({ joi: { entryPoint, version } })`.
- **Chunks are imported by relative path**, so they no longer need the import map. [`chunkFiles`](core/configuration.md#chunk-files) sets their file names.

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
await esbuild.build({ external: [...fb.bareImports] /* … */ });
await fb.build();
await fb.close();
```

- `federationBuilder` itself has only `init`. Every `init` returns a new builder, and each needs an adapter instance of its own.
- Builds are full until one succeeds. After that, `modifiedFiles: []` means nothing changed; leave it out for a full build.
- The low-level functions (`setBuildAdapter`, `normalizeFederationOptions`, `buildForFederation` and the like) are [gone](#renamed-exports).

### <a id="adapter-options"></a> `NFAdapterOptions`

`FederationOptions` is now `NFAdapterOptions` (the old name stays as a deprecated alias): `{ workspaceRoot, outputPath, federationConfig, analyzer?, entryPoints?, dev?, cacheRoot?, buildNotificationsEndpoint? }`.

| Removed v4 field | v5 |
| --- | --- |
| `projectName` | the config's `name` names the cache folder |
| `cacheExternalArtifacts` | the cache is always on |
| `verbose` | call `setLogLevel` from `@softarc/native-federation/internal` before `init` |
| `watch`, `watchLinkedDeps` | adapter-side; feed the watcher from `fb.inputs` and `linkedSharedDirs(config)` |
| `buildNotifications` | pass `buildNotificationsEndpoint` while notifications are on |
| `packageJson` | name the file in `fromPackageJson(from)` |
| `tsConfig` | pass it to the [analyzer](#providers) |

Every `entryPoints` file starts the import walk, next to the exposed modules, and a missing one throws. Pass every file your bundler builds with `fb.bareImports`, the host's `main.ts` included.

### <a id="providers"></a> Pass the analyzer

Core no longer reads TypeScript itself. Install `@softarc/native-federation-typescript-analyzer`, in the same version as core, and pass it with the tsconfig your build compiles with:

```js
import { typescriptAnalyzer } from '@softarc/native-federation-typescript-analyzer';

const fb = await federationBuilder.init({
  options: { /* … */ analyzer: typescriptAnalyzer({ tsConfig: 'tsconfig.json' }) },
  adapter,
});
```

JavaScript projects need it too; leave out `tsConfig` when there is none. Without an analyzer, a build that shares anything throws `… needs NFAdapterOptions.analyzer, and the adapter passed none`. See [The analyzer](core/build-process.md#analyzer).

### <a id="cache-key"></a> `sharedCacheKey` and the cache

- `externalsCacheKey` is renamed `sharedCacheKey` and is **required**. `init` throws without it, and names the rename when an adapter still sets the old name. Put the version of your adapter in it.
- Core owns the cache. `createFederationCache` and `bundlerCache` are gone; keep the state of your bundler in the adapter. Pass the folder as `cacheRoot` (default `node_modules/.cache/native-federation`); core keeps its files under `<cacheRoot>/<name>` and empties that folder on a core version change, so keep compiler caches outside it.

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
| `chunks` | always set |
| `platform` | set on shared bundles only |

Bundle names are opaque, so treat the `name` passed to `setup`, `build`, `dispose` and `cacheData` as a key only.

Your adapter must also keep `bareImports` bare, `require()` calls included, and replace `process.env.NODE_ENV`. See [What the output must look like](core/build-adapters.md#output-rules).

### <a id="bundle-result"></a> `build()` returns `NFBundleResult`

`build()` returns `{ outputs, inputs }`. Every output names its `kind`:

```ts
type NFBundleOutput =
  | { fileName: string; kind: 'entry'; entry: string } // entry = the EntryPoint.outName
  | { fileName: string; kind: 'chunk' | 'asset' };
```

A module imported only dynamically is a `chunk`. `inputs` lists the absolute paths whose change can change the bundle, config files such as the tsconfig included. Core throws on a [result it can't use](core/build-adapters.md#bundle-result).

### <a id="renamed-exports"></a> Renamed and removed exports

| v4 | v5 |
| --- | --- |
| `federationBuilder.externals`, `getExternals(config)` | `fb.bareImports` |
| `federationBuilder.build()`, `.close()` and the accessors | the same on the builder `init` returns |
| `ExternalConfig` | `DependencyConfig` |
| `SharedExternalsConfig` | `SharedDependenciesConfig` (`{ packages?, custom? }`) |
| `PackageJsonExternalsBuilder` | `PackageJsonDependenciesBuilder` |
| `WorkspaceMappingsBuilder` | `TsConfigMappingsBuilder` |
| `ExternalsCacheKey` | `SharedCacheKey` |
| `matchesExternal` (`./internal`) | `matchesName` |
| `createMappingImportResolver` (`./internal`) | `fb.createMappingImportResolver()` |
| `WatchSources` | `fb.inputs` |
| `setBuildAdapter`, `normalizeFederationOptions`, `buildForFederation`, `rebuildForFederation`, `bundleExposedAndMappings`, `writeFederationInfo` | `federationBuilder.init()` and the builder |
| `createFederationCache`, `NFAdapterInput`, `densifyExternals`, `toDenseSharedInfoFormat`, `writeImportMap`, `inferProjectPath`, `getChecksum`, `hashFile`, `findRootTsConfigJson`, `setInferVersion`, `ArtifactInfo`, `FederationManifest`, `ChunkInfo`, `BuildNotificationOptions`, `NormalizedFederationOptions` | removed |
| the entry point `/internal/browser` | removed |

See the [API Reference](core/api-reference.md) for every v5 export.

### <a id="remote-entry"></a> Code that reads `remoteEntry.json`

| v4 | v5 |
| --- | --- |
| `$version` is `"v4"` or missing | `"v5"` |
| `shared[].outFileName` | `shared[].entries`: every import name of the package, mapped to its file |
| `shared[].bundle`, `exposes[].chunks` | gone; see `chunks` |
| `chunks`: a list of files per bundle | an object per bundle: `packages`, `eager`, `other`, and `exposes` for the exposed modules |
| chunks as `@nf-internal/…` names | relative imports; bare names only with `chunkFiles: { relative: false }`, listed in `chunkImports` |

See [Build Artifacts](core/artifacts.md) for the format.
