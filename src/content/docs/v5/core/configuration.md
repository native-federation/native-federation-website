# `federation.config`

> The v5 federation.config reference — name, version, exposes, shared, sharedMappings, externals, platform, shareScope, chunkFiles and feature flags.

Every host and remote has a `federation.config` that passes its config to `withNativeFederation`. The file can be `.js` or `.mjs`; examples use `.mjs`. This page lists every top-level field. The two big ones, `shared` and `sharedMappings`, have pages of their own: [Sharing Dependencies](sharing.md) and [Sharing Monorepo Libraries](shared-mappings.md).

**On this page**

- [The `withNativeFederation` helper](#with-native-federation)
- [Top-level options](#top-level-options)
- [name](#name)
- [version](#version)
- [exposes](#exposes)
- [shared](#shared)
- [sharedMappings](#shared-mappings)
- [externals](#externals)
- [platform](#platform)
- [shareScope](#share-scope)
- [chunkFiles](#chunk-files)
- [Feature flags](#feature-flags)
- [Common recipes](#recipes)

## <a id="with-native-federation"></a> The `withNativeFederation` helper

`withNativeFederation` checks your config, fills in the defaults and returns it for the builder:

```js
import { withNativeFederation, fromPackageJson, fromTsConfig } from '@softarc/native-federation/config';

export default withNativeFederation({
  name: 'mfe1',
  exposes: { './component': './mfe1/component.ts' },
  shared: fromPackageJson('package.json'),
  sharedMappings: fromTsConfig('tsconfig.json'),
});
```

Core reads the `package.json` and tsconfig that `fromPackageJson` and `fromTsConfig` name when the build starts, relative to the workspace root. Pass the builder itself.

An unknown option throws, and the error lists the options that go there, so a typo such as `singelton` can't go unnoticed. A removed v4 option throws with its replacement and a link to the [migration guide](../migration.md).

## <a id="top-level-options"></a> Top-level options

| Option | Type | Default | Description |
| --- | --- | --- | --- |
| `name` | `string` | required | Unique name of this host or remote; also names its build cache folder. |
| `version` | `string` or `versionFromPackageJson(...)` | — | This app's version, written to `remoteEntry.json`. |
| `exposes` | `Record<string, string \| { file, element? }>` | `{}` | Public key (e.g. `'./component'`) → file, relative to the workspace root. |
| `shared` | `fromPackageJson(...)` or `{ packages?, custom? }` | nothing shared | Installed packages to share. See [Sharing Dependencies](sharing.md). |
| `sharedMappings` | `fromTsConfig(...)` or `{ packages }` | nothing shared | Workspace libraries to share. See [Sharing Monorepo Libraries](shared-mappings.md). |
| `externals` | `string[]` | `[]` | Specifiers something else provides at runtime. Left bare, never published; they win over `shared` and `sharedMappings`. |
| `platform` | `'browser' \| 'node'` | `'browser'` | The platform the shared packages resolve and build for. |
| `shareScope` | `string` | the global scope | The share scope of every package that sets none. |
| `chunkFiles` | `{ prefix?, relative? }` | `'chunk-'`, `true` | How chunk files are [named and imported](#chunk-files). |
| `features` | `{ integrityHashes?, strictImports?, importGraph? }` | see below | [Feature flags](#feature-flags). |

## <a id="name"></a> name

The host's or remote's identifier. It is written into `remoteEntry.json`, and it names the cache folder: `<cacheRoot>/<name>`, by default `node_modules/.cache/native-federation/<name>`.

`name` is required. The build throws when it is missing or empty, or leaves no folder name (`'_'`, `'@'`). Give every project in the workspace its own name: two configs with one name share a cache folder and rebuild each other's bundles.

Use npm-style names: `'mfe1'`, `'@org/mfe1'` or `'team/mfe1'`.

## <a id="version"></a> version

The version of this host or remote, for tools and people that read `remoteEntry.json`. It has no effect on sharing. Write it yourself, or read it from a `package.json` when the build starts:

```js
import { withNativeFederation, versionFromPackageJson } from '@softarc/native-federation/config';

export default withNativeFederation({
  name: 'mfe1',
  version: versionFromPackageJson('apps/mfe1/package.json'),
});
```

The path is relative to the workspace root; without one, it is the root `package.json`. The build throws when the file is missing or has no `version`. Without `version`, `remoteEntry.json` has none.

## <a id="exposes"></a> exposes

A remote's `exposes` declares which of its modules a host can load. Keys are the public names hosts load; values are the source files, relative to the workspace root. A path may leave out the extension or name a folder (its index file), as in an import.

```js
exposes: {
  './Component': './projects/mfe1/src/bootstrap.ts',
  './routes': './projects/mfe1/src/routes.ts',
},
```

Each exposed module is a starting point of the [import walk](publishing.md#the-walk): the shared packages and mappings it imports are published.

### Object form

An entry can also be an object, to attach a custom-element tag name:

```js
exposes: {
  './routes': './projects/mfe1/src/routes.ts',
  './Widget': { file: './projects/mfe1/src/widget.ts', element: 'mfe1-widget' },
},
```

`element` is copied to the exposed module's record in `remoteEntry.json` (`{ "key": "./Widget", "outFileName": "…", "element": "mfe1-widget" }`), so a consumer can register the module as a web component.

## <a id="shared"></a> shared

`shared` lists the installed npm packages that are built into bundles of their own and loaded once across host and remotes. The `fromPackageJson` builder shares what a `package.json` declares:

```js
shared: fromPackageJson('package.json')
  .skip(['some-dev-only-lib']),
```

You can also write the object yourself:

```js
shared: {
  packages: {
    rxjs: {},
    '@angular/core': { secondaries: { prune: false } },
  },
},
```

Without `shared`, nothing is shared and the build logs `Nothing is shared: the config has no shared.` See [Sharing Dependencies](sharing.md) for the builder, every per-package option and custom entries.

## <a id="shared-mappings"></a> sharedMappings

`sharedMappings` shares workspace libraries, usually those your tsconfig maps with `paths`:

```js
sharedMappings: fromTsConfig('tsconfig.json').only(['@my-org']),
```

Without `sharedMappings`, no mapping is shared. See [Sharing Monorepo Libraries](shared-mappings.md).

## <a id="externals"></a> externals

`externals` lists specifiers something else provides at runtime: the host page, another loader, another micro frontend. They reach the bundler as bare imports and are never built or published.

```js
externals: ['@my-org/host-api'],
```

- A name covers its subpaths at a `/`, and a `*` is a wildcard.
- **Externals win.** A `shared` or `sharedMappings` name an external matches is dropped, not built or published, with one warning per declaration. Silence it by removing the name from `shared` (`.skip()`), `sharedMappings` or `custom`.
- The [import walk](publishing.md#the-walk) stops at externals: a package that only an external imports isn't shared.

Adapters can add externals of their own (a dev client, a polyfill); core adds them to this list.

## <a id="platform"></a> platform

`platform` is the one platform every shared bundle is built for: `'browser'` (the default) or `'node'`. It also decides which `exports` conditions core reads when it resolves a shared package (see [Which file a shared entry point bundles](sharing.md#resolving-files)).

```js
platform: 'node',
```

One build has one platform; a `platform` on a single package throws. A browser-only package in a node build can be left out with `.skip()`, or built in a second build. Exposed modules and mappings are built for the browser.

## <a id="share-scope"></a> shareScope

`shareScope` is the share scope of every package that sets none. A package can set its own `shareScope`, and each record in `remoteEntry.json` carries its effective scope, so the orchestrator can honour it at load time.

```js
shareScope: 'team-a',
```

## <a id="chunk-files"></a> chunkFiles

Core names every chunk `<prefix><hash>.js`, and the built files import chunks by relative path. Most projects can leave this alone:

```js
chunkFiles: { prefix: 'mfe1-' },
```

| Field | Default | Description |
| --- | --- | --- |
| `prefix` | `'chunk-'` | What every chunk file name starts with. Letters, digits, `.`, `_` and `-`, not starting with `.`; may be empty. |
| `relative` | `true` | `false` imports chunks by bare name (`chunk-ABCD2345`) through the import map. Only for a host that maintains its own import map and wants to name chunks in it. |

## <a id="feature-flags"></a> Feature flags

Feature flags live under `features`:

| Flag | Default | Effect |
| --- | --- | --- |
| `strictImports` | `true` | The build fails on an import that won't resolve in the browser, and on a name the shared package doesn't export. `false` only warns. See [The import checks](publishing.md#bare-import-check). |
| `integrityHashes` | `false` | Writes an SRI hash for every published file into `remoteEntry.json`. The orchestrator copies them onto the import map so the browser verifies each module before running it. See [Subresource Integrity](../orchestrator/security.md). |
| `importGraph` | `true` | Writes [`nf-graph.json`](artifacts.md#import-graph) for devtools. `false` leaves it out, and deletes one an earlier build wrote. |

```js
features: { integrityHashes: true, importGraph: false },
```

## <a id="recipes"></a> Common recipes

### Share every dependency the root `package.json` declares

```js
shared: fromPackageJson('package.json'),
```

Each dependency is a strict singleton with `requiredVersion: 'auto'` (see [The defaults](sharing.md#defaults)). Only the packages your code imports are published.

### Share a framework (Angular, React) across remotes

```js
shared: fromPackageJson('package.json')
  .patch(['@angular/core', '@angular/common', '@angular/router'], { secondaries: { prune: false } }),
```

Publishes every entry point of the framework packages once one is imported, so every remote serves the whole framework from one build. Without it, a remote that imports an entry point the serving build didn't publish runs a second copy of the framework, which in Angular fails with `NG0203`. See [Keeping framework packages whole](publishing.md#keeping-packages-whole).

### Share a hand-picked set of packages

```js
shared: fromPackageJson('package.json')
  .only(['@angular', 'rxjs'])
  .patch(['@angular/core'], { secondaries: { prune: false } }),
```

### Share an app's own `package.json` in a monorepo

```js
shared: fromPackageJson('apps/shell/package.json'),
```

### Isolate one package with its own chunking

```js
shared: fromPackageJson('package.json').patch(['very-large-lib'], { chunks: false }),
```

### A remote that shares nothing

```js
export default withNativeFederation({
  name: 'mfe1',
  exposes: { './Component': './projects/mfe1/src/bootstrap.ts' },
});
```

Without `shared` and `sharedMappings`, every dependency is bundled into the remote, where the bundler can tree-shake it. That suits one micro frontend on its own, and costs a download per remote when many use the same libraries.

## Full example

```js
import {
  withNativeFederation,
  fromPackageJson,
  fromTsConfig,
  versionFromPackageJson,
} from '@softarc/native-federation/config';

export default withNativeFederation({
  name: 'shell',
  version: versionFromPackageJson(),

  exposes: {
    './header': './shell/header.ts',
  },

  shared: fromPackageJson('package.json')
    .skip(['some-dev-only-lib'])
    .patch(['@angular/core'], { secondaries: { prune: false } }),

  sharedMappings: fromTsConfig('tsconfig.json').only(['@my-org']),

  externals: ['@my-org/host-api'],

  features: {
    integrityHashes: true,
  },
});
```
