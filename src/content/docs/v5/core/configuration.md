# `federation.config`

> The v5 federation.config reference — name, exposes, shared, sharedMappings, externals, platform, shareScope, chunkNames and feature flags.

Every host and remote has a `federation.config` that passes its config to `withNativeFederation`. The file can be `.js` or `.mjs`; examples use `.mjs`. This page lists every top-level field. The two big ones, `shared` and `sharedMappings`, have pages of their own: [Sharing Dependencies](sharing.md) and [Sharing Monorepo Libraries](shared-mappings.md).

**On this page**

- [The `withNativeFederation` helper](#with-native-federation)
- [Top-level options](#top-level-options)
- [name](#name)
- [exposes](#exposes)
- [shared](#shared)
- [sharedMappings](#shared-mappings)
- [externals](#externals)
- [platform](#platform)
- [shareScope](#share-scope)
- [chunkNames](#chunk-names)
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

A removed v4 field or form throws with its replacement and a link to the [migration guide](../migration.md).

## <a id="top-level-options"></a> Top-level options

| Option | Type | Default | Description |
| --- | --- | --- | --- |
| `name` | `string` | required | Unique name of this host or remote; also names its build cache folder. |
| `exposes` | `Record<string, string \| { file, element? }>` | `{}` | Public key (e.g. `'./component'`) → file, relative to the workspace root. |
| `shared` | `fromPackageJson(...)` or `{ packages?, custom? }` | nothing shared | Installed packages to share. See [Sharing Dependencies](sharing.md). |
| `sharedMappings` | `fromTsConfig(...)` or `{ packages }` | nothing shared | Workspace libraries to share. See [Sharing Monorepo Libraries](shared-mappings.md). |
| `externals` | `string[]` | `[]` | Specifiers something else provides at runtime. Left bare, never published; they win over `shared` and `sharedMappings`. |
| `platform` | `'browser' \| 'node'` | `'browser'` | The platform the shared packages resolve and build for. |
| `shareScope` | `string` | the global scope | The share scope of every package that sets none. |
| `chunkNames` | `{ importPrefix?, filePrefix? }` | `@nf-internal`, `chunk-` | How chunks are imported and named. |
| `features` | `{ integrityHashes?, strictImports? }` | see below | [Feature flags](#feature-flags). |

## <a id="name"></a> name

The host's or remote's identifier. It is written into `remoteEntry.json`, and it names the cache folder: `<cacheRoot>/<name>`, by default `node_modules/.cache/native-federation/<name>`.

`name` is required. The build throws when it is missing or empty, or leaves no folder name (`'_'`, `'@'`). Give every project in the workspace its own name: two configs with one name share a cache folder and rebuild each other's bundles.

Use npm-style names: `'mfe1'`, `'@org/mfe1'` or `'team/mfe1'`.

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
    rxjs: { singleton: true },
    '@angular/core': { singleton: true, strictVersion: true },
  },
},
```

Without `shared`, nothing is shared and the build logs `Nothing is shared: the config has no shared.` See [Sharing Dependencies](sharing.md) for the builder, every per-package option and custom entries.

## <a id="shared-mappings"></a> sharedMappings

`sharedMappings` shares workspace libraries, usually those your tsconfig maps with `paths`:

```js
sharedMappings: fromTsConfig('tsconfig.json', { singleton: true }).only(['@my-org']),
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

## <a id="chunk-names"></a> chunkNames

Core names every chunk it publishes. Change the defaults when they clash with your own names:

```js
chunkNames: { importPrefix: '@mfe1-internal', filePrefix: 'c-' },
```

| Field | Default | Rule |
| --- | --- | --- |
| `importPrefix` | `'@nf-internal'` | The bare name chunks are imported under. One bare segment, not a Node built-in, and no shared, mapping or external name. |
| `filePrefix` | `'chunk-'` | What every chunk file name starts with: `<filePrefix><hash>.js`. Letters, digits, `.`, `_` and `-`, not starting with `.`; may be empty. |

## <a id="feature-flags"></a> Feature flags

Feature flags live under `features`:

| Flag | Default | Effect |
| --- | --- | --- |
| `strictImports` | `true` | A full build fails on a bare import `remoteEntry.json` doesn't declare. Watch rebuilds only warn. See [The bare-import check](publishing.md#bare-import-check). |
| `integrityHashes` | `false` | Writes an SRI hash for every published file into `remoteEntry.json`. The orchestrator copies them onto the import map so the browser verifies each module before running it. See [Subresource Integrity](/docs/v4/orchestrator/security/). |

```js
features: { integrityHashes: true },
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
import { withNativeFederation, fromPackageJson, fromTsConfig } from '@softarc/native-federation/config';

export default withNativeFederation({
  name: 'shell',

  exposes: {
    './header': './shell/header.ts',
  },

  shared: fromPackageJson('package.json', {
    singleton: true,
    strictVersion: true,
    requiredVersion: 'auto',
  })
    .skip(['some-dev-only-lib'])
    .patch(['@angular/core'], { secondaries: { prune: false } }),

  sharedMappings: fromTsConfig('tsconfig.json').only(['@my-org']),

  externals: ['@my-org/host-api'],

  features: {
    integrityHashes: true,
  },
});
```
