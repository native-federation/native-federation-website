# Build Process

> The federationBuilder lifecycle — init, build and close — with its options, a watch script, the builder's accessors and dev-mode build notifications.

`federationBuilder` is the entry point of a core build. The esbuild adapter's `runEsBuildBuilder` calls it for you, watch mode included; you call it yourself in a build script of your own. It wraps the build in three calls: `init`, `build` and `close`.

## <a id="lifecycle"></a> Lifecycle

1. **`federationBuilder.init(params)`** reads `federation.config.mjs`, checks the adapter, follows the imports of the exposed modules and entry points (the [import walk](publishing.md#the-walk)), and resolves to a builder. `fb.bareImports` lists the names your bundler must leave bare.
2. *Your own bundler step* compiles your application with `fb.bareImports` as externals, so shared packages aren't inlined. A remote that only exposes modules has no such step.
3. **`fb.build(opts?)`** builds the shared packages (with [caching](caching.md)), the mapping packages and the exposed modules, checks the imports of the output, and writes `remoteEntry.json`, `importmap.json` and `nf-graph.json`.
4. **`fb.close()`** releases everything `init` opened, the adapter included. Call it after a one-off build too.

Every `init` returns a new builder, so one process can hold several. Give each its own adapter instance, `name` and `outputPath`. The config is read once per process: restart after you edit it.

### <a id="own-build"></a> A project with its own bundle

An app with a `main.ts` runs its own bundler between `init` and `build`:

```js
import * as esbuild from 'esbuild';
import { federationBuilder } from '@softarc/native-federation';
import { createEsBuildAdapter } from '@softarc/native-federation-esbuild';
import { typescriptAnalyzer } from '@softarc/native-federation-typescript-analyzer';

const workspaceRoot = import.meta.dirname;
const tsConfig = 'tsconfig.json';

const fb = await federationBuilder.init({
  options: {
    workspaceRoot,
    outputPath: 'dist/shell',
    federationConfig: 'shell/federation.config.mjs',
    entryPoints: ['shell/main.ts'],
    analyzer: typescriptAnalyzer({ tsConfig }),
  },
  adapter: createEsBuildAdapter({ plugins: [] }, { workspaceRoot, tsConfig }),
});

await esbuild.build({
  entryPoints: ['shell/main.ts'],
  outdir: 'dist/shell',
  bundle: true,
  format: 'esm',
  external: [...fb.bareImports],
});

await fb.build();
await fb.close();
```

Install `esbuild` and `@softarc/native-federation-typescript-analyzer` for this, the analyzer in the same version as core. A host that exposes nothing must list its `main.ts` in `entryPoints`: core follows the imports from there to decide what to publish.

## <a id="adapter-options"></a> The `NFAdapterOptions` object

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `workspaceRoot` | `string` | yes | The workspace root. Every relative path in these options and in the config resolves against it. |
| `outputPath` | `string` | yes | Where the built files, `remoteEntry.json` and `importmap.json` go. |
| `federationConfig` | `string` | yes | Path to `federation.config.mjs`. |
| `analyzer` | function | when anything is shared or mapped | Reads the imports and exports of your files and the tsconfig `paths`. Pass `typescriptAnalyzer({ tsConfig })`, see [below](#analyzer). |
| `entryPoints` | `string[]` | no | Files your own build compiles with `fb.bareImports`, besides the exposed modules. Each starts the [import walk](publishing.md#the-walk); a missing file throws. |
| `dev` | `boolean` | no | A development build. Default: `false`. |
| `cacheRoot` | `string` | no | Core keeps its cache under `<cacheRoot>/<name>`. Default: `node_modules/.cache/native-federation`. The workspace root, or a folder above it, throws. See [Caching](caching.md). |
| `buildNotificationsEndpoint` | `string` | no | Published in `remoteEntry.json` on dev builds. See [Build notifications](#build-notifications). |

A build that shares something needs a file to start from: an exposed module, an `entryPoints` file, or an entry in `secondaries.include`. Without one, `init` throws.

> **SRI hashes** are set in the config, under [`features.integrityHashes`](configuration.md#feature-flags).

### <a id="analyzer"></a> The analyzer

Core has no compiler of its own. `@softarc/native-federation-typescript-analyzer` reads your code for it, in JavaScript projects too:

```js
typescriptAnalyzer({ tsConfig: 'tsconfig.json' }); // relative to the workspace root
typescriptAnalyzer(); // a project without a tsconfig
```

Pass the tsconfig your build compiles with. A missing file throws. Without `tsConfig`, imports resolve through no `paths` or `baseUrl`. The package brings TypeScript along, so there is nothing else to install.

It doesn't see the imports in files such as `.vue`, the file of a `new Worker(new URL(…))`, or the aliases of a tsconfig that only has `references`. A package imported only there is bundled into its importer.

### Logging

Raise or lower the log level before `init`:

```js
import { setLogLevel } from '@softarc/native-federation/internal';

setLogLevel('verbose');
```

## <a id="incremental-builds"></a> Incremental builds

Pass `modifiedFiles` to rebuild only what a change reaches:

```js
// initial build
await fb.build();

// a file-change notification from your watcher
await fb.build({
  modifiedFiles: ['/abs/path/to/mfe1/component.ts'],
  signal: abortController.signal,
});
```

- **`modifiedFiles: []`** means nothing changed. Leave the field out when you don't know what changed: core then builds in full.
- **Builds are full until one succeeds**, whatever you pass.
- **A rebuild** builds only the mapping and exposed bundles the change reaches, and the shared bundles of changed [linked packages](caching.md#linked-packages).
- **`signal`** cancels a build. The call then rejects with `AbortedError` (from `/internal`) or the adapter's own error.
- **Don't overlap** two builds of one builder. `RebuildQueue` below takes care of that.
- **After the first successful build**, an unresolved import only warns; see [Watch mode](publishing.md#watch-mode).

### <a id="watching"></a> A watch script

Core ships a watcher and a queue in `@softarc/native-federation/internal`. `runEsBuildBuilder` uses them when you pass `watch: true`. In a script of your own, this rebuilds the remote of [Getting Started](getting-started.md):

```js
import { federationBuilder } from '@softarc/native-federation';
import {
  AbortedError,
  RebuildQueue,
  createNfWatcher,
  linkedSharedDirs,
  sharedMappingDirs,
  syncNfFileWatcher,
} from '@softarc/native-federation/internal';
import { typescriptAnalyzer } from '@softarc/native-federation-typescript-analyzer';
import { createEsBuildAdapter } from '@softarc/native-federation-esbuild';

const workspaceRoot = import.meta.dirname;
const tsConfig = 'tsconfig.json';

const fb = await federationBuilder.init({
  options: {
    workspaceRoot,
    outputPath: 'dist/mfe1',
    federationConfig: 'mfe1/federation.config.mjs',
    analyzer: typescriptAnalyzer({ tsConfig }),
    dev: true,
  },
  adapter: createEsBuildAdapter({ plugins: [] }, { workspaceRoot, tsConfig, dev: true }),
});

const queue = new RebuildQueue();
const watcher = createNfWatcher({ debounceMs: 50, onChange: rebuild });

await fb.build({ watcher });
watchInputs();

function watchInputs() {
  syncNfFileWatcher(watcher, fb.inputs, linkedSharedDirs(fb.config));
  watcher.addPaths(sharedMappingDirs(fb.config));
}

async function rebuild() {
  const { result } = await queue.track(async signal => {
    const modifiedFiles = [...watcher.get()];
    await fb.build({ modifiedFiles, watcher, signal });
    // Only after a success: a failed build keeps its changed files for the next one
    watcher.mutate(changed => modifiedFiles.forEach(file => changed.delete(file)));
    watchInputs();
    return { success: true };
  });
  if (result.error && !(result.error instanceof AbortedError)) console.error(result.error);
}
```

- **`fb.inputs`** lists every file the mapping and exposed bundles read in their latest build. Sync it after each build.
- **`linkedSharedDirs(config)`** lists the folders of shared packages outside `node_modules` (npm-linked or placed). They are polled, because tools that rewrite a library's `dist` replace the whole folder.
- **`sharedMappingDirs(config)`** lists the folders of the mapped libraries, so new files in them are noticed too.
- **Pass the `watcher` to `build`**, so core can tell an edited file from a new one.
- **`RebuildQueue.track`** runs one build at a time and aborts the running one when a newer change arrives. It doesn't rethrow: an error ends up in `result.error`, so log it.

## <a id="accessors"></a> Accessors

The builder `init()` resolves to carries these read-only properties:

| Accessor | Available after | Description |
| --- | --- | --- |
| `bareImports` | `init` | Names and patterns to pass as externals to your bundler: every shared package, mapping and external. |
| `config` | `init` | The normalized federation config. |
| `options` | `init` | The normalized options. |
| `createMappingImportResolver()` | `init` | For a bundle core doesn't build, such as your app build: a function that rewrites a relative import into a mapped library onto its mapping name. Take a new one at the start of each run. `undefined` when nothing is mapped. |
| `federationInfo` | `build` | The `FederationInfo` written to `remoteEntry.json`. |
| `outputFiles` | `build` | Every file the federation build wrote into `outputPath` (entries, chunks, source maps and assets) as `{ fileName, platform, chunk? }`. Use it to post-process federation output instead of globbing the folder, which also holds your app's own files. |
| `inputs` | `build` | What the mapping and exposed bundles read; feed it to the watcher. |
| `adapterData` | `build` | Per shared bundle, the data the adapter stored with it through [`cacheData`](build-adapters.md#contract), on a cache hit too. |

The shape of `config` and `options` may change in a minor version.

## <a id="build-notifications"></a> Dev-mode build notifications

Pass `buildNotificationsEndpoint` while build notifications are on. On a dev build, core writes it into `remoteEntry.json`; the runtime subscribes to that endpoint and reloads when a rebuild finishes.

## <a id="inside-build"></a> What happens inside `build()`

1. **Shared packages.** Each package is built in a bundle of its own, or with the rest of its [pool](sharing.md#pools), in parallel. A bundle whose [cache](caching.md) key matches is copied from the cache instead.
2. **Mappings and exposed modules.** Each mapping package is built in a bundle of its own, unless its [`build`](shared-mappings.md#bundles) option groups it with others. The exposed modules are built in one bundle that always splits into chunks.
3. **Naming.** Core names every chunk and production entry after its content and rewrites the imports that point at them. See [File names](artifacts.md#file-names).
4. **Checks.** Every file the adapter reported must exist, every bare import must resolve, and every name imported from a shared package must be exported by it. See [The bare-import check](publishing.md#bare-import-check).
5. **Writing.** `remoteEntry.json`, `importmap.json` and `nf-graph.json` are written. See [Build Artifacts](artifacts.md).

A shared bundle that fails names its packages: `Error bundling shared package 'react'`.
