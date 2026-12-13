# Build Process

> The v5 federationBuilder lifecycle — init, build and close — with NFAdapterOptions, the TypeScript providers, watch-mode rebuilds and build notifications.

`federationBuilder` is the entry point of a core build. Adapters call it for you; you call it yourself in a custom build script or a new adapter. It wraps the build in three calls: `init`, `build` and `close`.

## <a id="lifecycle"></a> Lifecycle

1. **`init(params)`** reads and normalizes `federation.config.mjs`, registers the build adapter, follows the imports of the exposed modules and entry points (the [import walk](publishing.md#the-walk)), and resolves to the builder. `fb.bareImports` then lists the names your bundler must leave bare.
2. **Your own bundler step** compiles your application with `fb.bareImports` as externals, so shared, mapped and external names stay bare imports.
3. **`build(opts?)`** builds every shared package (once, with [caching](caching.md)), every mapping package and the exposed modules, checks the bare imports of the output, and writes `remoteEntry.json` and `importmap.json`. The first `build()` after every `init` is a full build; later calls rebuild what changed.
4. **`close()`** disposes the adapter's contexts.

## <a id="minimal-example"></a> Minimal example

```js
import * as esbuild from 'esbuild';
import { federationBuilder } from '@softarc/native-federation';
import { typescriptAnalysis, typescriptNavigator } from '@softarc/native-federation/typescript';
import { myAdapter } from './my-adapter.mjs'; // an NFBuildAdapter for the v5 contract; see Build Adapters

const fb = await federationBuilder.init({
  options: {
    workspaceRoot: process.cwd(),
    outputPath: 'dist/shell',
    tsConfig: 'tsconfig.json',
    federationConfig: 'shell/federation.config.mjs',
    entryPoints: ['shell/main.ts'],
    navigator: typescriptNavigator,
    analysis: typescriptAnalysis,
  },
  adapter: myAdapter,
});

await esbuild.build({
  entryPoints: ['shell/main.ts'],
  outdir: 'dist/shell',
  bundle: true,
  format: 'esm',
  external: fb.bareImports,
});

await fb.build();
await fb.close();
```

`init` resolves to the builder, so `fb` and `federationBuilder` are the same object. It is one per process: one federation build per Node process.

## <a id="adapter-options"></a> The `NFAdapterOptions` object

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `workspaceRoot` | `string` | yes | The workspace root. Every relative path in these options and in the config resolves against it. |
| `outputPath` | `string` | yes | Where the remote's files, `remoteEntry.json` and `importmap.json` go. |
| `federationConfig` | `string` | yes | Path to `federation.config.mjs`. |
| `tsConfig` | `string` | no | The tsconfig the build compiles with. A missing file throws. |
| `entryPoints` | `string[]` | no | Files your own build compiles with `fb.bareImports`, besides the exposed modules. Each starts the [import walk](publishing.md#the-walk); a missing file throws. |
| `dev` | `boolean` | no | A development build. Default: `false`. |
| `cacheRoot` | `string` | no | Core keeps its cache under `<cacheRoot>/<name>`. Default: `node_modules/.cache/native-federation`. See [Caching](caching.md). |
| `buildNotificationsEndpoint` | `string` | no | Published in `remoteEntry.json` on dev builds. See [Build notifications](#build-notifications). |
| `navigator` | provider | when anything is shared or mapped | Reads tsconfig `paths` and walks the imports. Pass `typescriptNavigator`. |
| `analysis` | provider | when a mapping is published | Reads a mapping's exports. Pass `typescriptAnalysis`. |

`navigator` and `analysis` come from `@softarc/native-federation/typescript` and are passed uncalled. Core calls each at most once per `init`, only when the build needs it, and throws naming the field when it is missing.

**SRI hashes** are set in the config, under [`features.integrityHashes`](configuration.md#feature-flags).

### Logging

Core logs through its own logger. Raise or lower the level before `init`:

```js
import { setLogLevel } from '@softarc/native-federation/internal';

setLogLevel('verbose');
```

## <a id="incremental-builds"></a> Incremental builds

The first `build()` after `init` is a full build. Every later call on the same builder rebuilds what changed:

```js
// initial build
await fb.build();

// a file-change notification from your watcher
await fb.build({
  modifiedFiles: ['/abs/path/to/mfe1/component.ts'],
  signal: abortController.signal,
});
```

A rebuild re-bundles the exposed modules and every mapping bundle (until 5.0.0, which rebuilds only the bundles an edited file belongs to), and only the shared bundles whose packages changed (an npm-linked or placed package). Pass an `AbortSignal` to cancel a build when a newer change arrives. The bare-import check only warns on a rebuild; see [Watch mode](publishing.md#watch-mode).

### <a id="watching"></a> What to watch

The builder tells your watcher what to watch:

- **`fb.inputs`** lists every file the mapping and exposed bundles read in their latest build. Feed it to your watcher after each build.
- **`linkedSharedDirs(config)`** and **`sharedMappingDirs(config)`** (from `@softarc/native-federation/internal`) list the folders of shared packages outside `node_modules` (npm-linked or placed) and of the mapped libraries. Poll the linked folders: tools that rewrite a library's `dist` replace whole folders, which file watches miss.

`createNfWatcher` and `syncNfFileWatcher` from `@softarc/native-federation/internal` implement a watcher that takes these paths.

## <a id="accessors"></a> Accessors

| Accessor | Available after | Description |
| --- | --- | --- |
| `bareImports` | `init` | Names and patterns to pass as externals to your bundler: every shared package, mapping and external. |
| `config` | `init` | The normalized federation config. |
| `options` | `init` | The normalized options. |
| `createMappingImportResolver()` | `init` | For a bundle core doesn't build, such as your app build: a function that rewrites a relative import into a mapped library onto its mapping name. Take a new one at the start of each run. `undefined` when nothing is mapped. |
| `federationInfo` | `build` | The `FederationInfo` written to `remoteEntry.json`. |
| `outputFiles` | `build` | Every file the federation build wrote into `outputPath` (entries, chunks, source maps and assets) as `{ fileName, platform }`. Use it to post-process federation output instead of globbing the folder, which also holds your app's own files. |
| `inputs` | `build` | What the mapping and exposed bundles read; feed it to the watcher. |
| `adapterData` | `build` | Per shared bundle, the data the adapter stored with it through [`cacheData`](build-adapters.md#contract), on a cache hit too. |

## <a id="build-notifications"></a> Dev-mode build notifications

Pass `buildNotificationsEndpoint` while build notifications are on. On a dev build, core writes it into `remoteEntry.json`; the runtime subscribes to that endpoint and reloads when a rebuild finishes.

## <a id="inside-build"></a> What happens inside `build()`

1. **Shared packages.** Each shared package, or each pool, is built in a bundle of its own, in parallel. A bundle whose [cache](caching.md) key matches is copied from the cache instead.
2. **Mappings and exposed modules.** Each mapping package is built in a bundle of its own, then the exposed modules in one bundle that always splits into chunks.
3. **Naming.** Core names every chunk and production entry after its content and rewrites the imports that point at them. See [File names](artifacts.md#file-names).
4. **Checks.** Every file the adapter reported must exist in `outputPath`, and every bare import must resolve (see [The bare-import check](publishing.md#bare-import-check)).
5. **Writing.** `remoteEntry.json` and `importmap.json` are written. See [Build Artifacts](artifacts.md).

A shared bundle that fails names its packages: `Error bundling shared package 'react'`.
