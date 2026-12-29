# Shared Mappings: sharing monorepo libraries

> Share monorepo libraries with Native Federation v5 — fromTsConfig, mapping packages, bundles, versions, secondaries and the hand-written sharedMappings object.

A shared mapping is a workspace library shared by its import name, usually one your tsconfig maps with `paths`. Core builds it with your app and publishes it in `remoteEntry.json`, so a host and its remotes load it once.

A **mapping package** is the unit core builds and versions: one `paths` key, or several grouped with `.package()`. On these pages an *entry* is an import name of a mapping, such as `@my-org/ui`.

Libraries installed in `node_modules` are shared through [`shared`](sharing.md); a library is either a mapping or a shared package.

**On this page**

- [`fromTsConfig`](#from-ts-config)
- [Choosing what to share: `.only`, `.skip`, `.patch`](#builder-calls)
- [Grouping libraries into one package: `.package`](#package)
- [Mapping options](#options)
- [Building mappings in one bundle](#bundles)
- [Stylesheets and JSON files](#assets)
- [Versions](#versions)
- [Publishing mappings nothing imports](#secondaries)
- [Writing `sharedMappings` by hand](#hand-written)
- [Mapping names](#names)
- [When a library is also in `shared`](#overlap)

## <a id="from-ts-config"></a> `fromTsConfig`

`fromTsConfig(from, base?)` shares the libraries a tsconfig maps. `from` is the tsconfig your build compiles with, relative to the workspace root; `base` is the config every mapping gets:

```jsonc
// tsconfig.json
{
  "compilerOptions": {
    "paths": {
      "@my-org/auth": ["libs/auth/src/index.ts"],
      "@my-org/ui": ["libs/ui/src/index.ts"]
    }
  }
}
```

```js
import { withNativeFederation, fromPackageJson, fromTsConfig } from '@softarc/native-federation/config';

export default withNativeFederation({
  name: 'shell',
  shared: fromPackageJson('package.json'),
  sharedMappings: fromTsConfig('tsconfig.json'),
});
```

- **Each `paths` key is one mapping package**, built from its first target, with `base` on it.
- **The tsconfig is read when the build starts**, by the TypeScript analyzer, so `extends`, `baseUrl` and `${configDir}` mean what they mean to the compiler.
- **A target may be** a file, a file without its extension, a folder with an index file, or a folder whose `package.json` names an ES module. So a built library (`./dist/ui`) is shared too. One that only has CommonJS is bundled into each importer instead.
- **A target in `node_modules` is no mapping.** Share that package through [`shared`](sharing.md).
- **Your imports decide what is published.** A mapping nothing imports is left out, like a shared package. See [What Gets Published](publishing.md).
- **Without `sharedMappings`, no mapping is shared.** The build logs `No mapping is shared: sharedMappings lists no packages.` A tsconfig without `paths` warns.

## <a id="builder-calls"></a> Choosing what to share: `.only`, `.skip`, `.patch`

The builder's calls take the same names as `fromPackageJson`'s: a name is a `paths` key that covers the keys under it at a `/`, and a `*` in it is literal. Calls apply in the order written.

```js
sharedMappings: fromTsConfig('tsconfig.json')
  .only(['@my-org'])                         // every key under @my-org
  .skip(['@my-org/legacy'])
  .patch(['@my-org/ui'], { singleton: false }),
```

- **`.only(names)`** keeps only these packages. Two `.only()` calls keep what both list.
- **`.skip(names)`** removes these keys. It accepts keys that aren't there.
- **`.patch(names, cfg)`** merges `cfg` into these packages' config; `secondaries` merges deeply.
- **A typo throws.** An `.only`, `.patch` or `.package` name that no `paths` key yields fails the build, naming the tsconfig.
- **Names are whole packages.** A name inside a package, such as a library a `'@my-org/*'` key yields, throws. Give the library a `paths` key of its own, or leave it out with `.patch(['@my-org/*'], { secondaries: { exclude: ['@my-org/table', '@my-org/table/*'] } })`.

### Wildcard keys

A `*` key makes every library it matches a package of its own:

```json
"paths": { "@my-org/*": ["libs/*/src/index.ts"] }
```

`@my-org/ui` and `@my-org/auth` are then two packages, each with the key's config. Name the key itself in calls (`.patch(['@my-org/*'], …)`).

A `*` key needs a `*` in its target: `"@env/*": ["src/env.ts"]` throws, since every `@env/<x>` would load one file. Give that file an exact key, or `.skip(['@env/*'])`. A catch-all `"*"` key yields every name; write `.skip(['*'])` first when it maps no library you share.

## <a id="package"></a> Grouping libraries into one package: `.package`

`.package(name, cfg?)` moves every key at or under `name` into one package, built in one bundle and published as one record with one version:

```json
"paths": {
  "@my-org/data/core": ["libs/data/core/src/index.ts"],
  "@my-org/data/http": ["libs/data/http/src/index.ts"]
}
```

```js
sharedMappings: fromTsConfig('tsconfig.json')
  .package('@my-org/data', { version: '3.0.0' }),
```

- The package starts from `base` with `cfg` patched on. Configs earlier calls gave the moved keys are dropped, so write `.patch()` calls for the package after its `.package()`.
- Use it for libraries that hold shared state and depend on each other, or to cut the number of bundles in a large workspace.
- `.package()` groups `paths` keys. It refuses a one-segment name (`'@my-org'`), a `*`, and a name only a `*` key yields: add a `paths` key for that library first.
- Code two mapping packages share through relative imports is copied into each package's bundle and runs once per copy. Give the shared code a `paths` key of its own, or group the packages with `.package()`.

> **Note:** Every remote that shares a library has to publish it the same way. Keep the `fromTsConfig` chain in one module that every remote's config imports.

## <a id="options"></a> Mapping options

A mapping package takes the shared-package vocabulary, minus what only applies to installed packages:

| Option | Default | Description |
| --- | --- | --- |
| `singleton` | `true` | Share one copy between host and remotes. |
| `strictVersion` | `true` | Keep the remote's own copy when the shared version is outside its range; `false` uses the shared one anyway. |
| `version` | its `package.json` | The exact version the library provides. See [Versions](#versions). |
| `requiredVersion` | `'auto'` | The accepted range; `'auto'` is `~` on the version, floored (`1.2.3` gives `~1.2.0`). See [Versions](versions.md). |
| `secondaries` | — | Which entries are published; full names. See [below](#secondaries). |
| `chunks` | `true` | The package's bundle splits shared code into chunks. |
| `shareScope` | the top-level `shareScope` | The package's share scope. |
| `preload` | `false` | Fetched once the import map is in place. See [Preloading](sharing.md#preloading). |
| `build` | `'package'` | `'package'`, `'pool'` or `'all'`. See [below](#bundles). |
| `pool` | — | The label `build: 'pool'` groups by. Also published, for the orchestrator's [pooling](../orchestrator/pooling.md). |

## <a id="bundles"></a> Building mappings in one bundle

By default every mapping package is a bundle of its own, so saving one library rebuilds only the bundles that need it. With many libraries, or a bundler that starts a compilation per bundle, building them together can be faster:

```js
sharedMappings: fromTsConfig('tsconfig.json', { build: 'all' })
  // keep a heavy library in a bundle of its own
  .patch(['@my-org/charts'], { build: 'package' }),
```

- **`'all'`** builds every mapping that sets no `build` of its own in one bundle.
- **`'pool'`** builds the mappings with the same `pool` label in one bundle.
- Each library keeps its own record and version. Saving one rebuilds the whole bundle it is in.
- The mappings in one bundle must agree on `chunks`; one that leaves it out counts as `true`. Those in a pool must share one `shareScope` too.

> **Note:** Libraries that import each other in a circle can read each other too early. The build passes, but the page fails with `Class extends value undefined` or `Cannot access 'x' before initialization`. Break the circle, or make the libraries [one package](#hand-written).

## <a id="assets"></a> Stylesheets and JSON files

Only modules are shared. Import a stylesheet or JSON file of a shared library by its relative path; importing it by name (`@my-org/ui/style.css`) fails the build:

```ts
import '../../../libs/ui/src/style.css';
```

The stylesheet ends up in the output of each app that imports it. Core doesn't add it to the page; load it yourself.

## <a id="versions"></a> Versions

Every mapping publishes an exact version, so the orchestrator can tell two builds of a library apart. Core takes, in order:

1. `requiredVersion: { version }`;
2. an explicit `version`;
3. the first `package.json` with a `version`, walking up from the library's source entry to the workspace root.

A library with none fails the build, and the error lists every such library. Fix them with a `version` in the workspace root `package.json` (which covers them all), in each library's `package.json`, or in the config:

```js
sharedMappings: fromTsConfig('tsconfig.json')
  .patch(['@my-org/ui'], { version: '1.0.0' }),
```

For a library a `*` key yields, patch the key: `.patch(['@my-org/*'], { version: '1.0.0' })`. `strictVersion: false` relaxes only the runtime check; the version is still needed.

## <a id="secondaries"></a> Publishing mappings nothing imports

A mapping is published when the build imports it. A host that exposes little but supplies libraries to its remotes can publish mappings that nothing imports with `secondaries`, which on a mapping take **full names**:

```js
sharedMappings: fromTsConfig('tsconfig.json')
  // publish @my-org/ui whether or not anything imports it
  .patch(['@my-org/ui'], { secondaries: { include: ['@my-org/ui'] } }),
```

- **`include`** publishes the named entries even when nothing imports them. An exact name must resolve through an entry of the same package. A name with `*` lists nothing; it only picks among what is listed or reached.
- **`glob: true`** lists the files a `*` entry matches on disk, so `include` can pick from them: `{ glob: true, include: ['@my-org/*'] }` on a `'@my-org/*'` key publishes every library it matches.
- **`prune: false`** on a `.package()` group publishes all its entries once one is imported.
- **`exclude`** never publishes the named entries, and wins over everything else.

To publish every mapping:

```js
sharedMappings: fromTsConfig('tsconfig.json', { secondaries: { include: ['*'] } }),
```

Add `glob: true` when your `paths` use `*` keys. Every entry published this way also starts the [import walk](publishing.md#the-walk), so what it imports is shared too.

> **Note:** A host that provides the libraries its remotes depend on couples the two: the remote can no longer run on its own. Letting each app share what it imports, and the orchestrator deduplicate at runtime, is usually the better default.

## <a id="hand-written"></a> Writing `sharedMappings` by hand

`fromTsConfig` produces a `{ packages }` object. You can write it yourself, with no tsconfig:

```js
sharedMappings: {
  packages: {
    '@my-org/ui': {
      singleton: true,
      entries: { '@my-org/ui': 'libs/ui/src/index.ts' },
    },
    '@my-org/data': {
      version: '3.0.0',
      entries: {
        '@my-org/data/core': 'libs/data/core/src/index.ts',
        '@my-org/data/http': 'libs/data/http/src/index.ts',
      },
    },
    '@my-org/feature-*': {
      entries: { '@my-org/feature-*': 'libs/feature-*/src/index.ts' },
    },
  },
},
```

- Each key is a package; `entries` maps a specifier (or a pattern with one `*`) to a path relative to the workspace root with the same `*`.
- A `*` packages key makes every name it yields a package of its own.
- `entries` is required, in every package.
- The build resolves mapped imports from this object. Keep its paths equal to your tsconfig's, or the bundler resolves an import to a different file than the one published.

## <a id="names"></a> Mapping names

A mapping is published under its name as written: `@shared`, `~app/utils` and `Ui` all work. The build fails, whatever `strictImports` says, on a name a browser import map can't keep as a bare key:

- a name that isn't a barrel: a dot in its last segment that isn't a file extension (`@my-org/ui/button.component`);
- a name with a `:`;
- a name with an empty, `.` or `..` segment.

Rename such a `paths` key, or leave it out of `sharedMappings`.

Two published names that map to one file also fail the build, naming both: a remote importing both would run the file twice. `.skip` one of them.

## <a id="overlap"></a> When a library is also in `shared`

A workspace library is often both mapped in tsconfig and declared in `package.json` (`"@my-org/sdk": "workspace:*"`). When the mapping is published, it takes the name: `shared` leaves the library out and the build warns once, naming the change that silences the warning (`fromPackageJson(...).skip(['@my-org/sdk'])`). A mapping nothing imports is pruned and leaves the shared copy alone.

To share the built copy from `node_modules` instead, remove the library's `paths` alias. Skipping the key in `sharedMappings` isn't enough: the alias still points imports at the source, which is then bundled.
