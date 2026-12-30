# Build Adapters

> The NFBuildAdapter contract — how Native Federation Core hands each bundle to a bundler-specific adapter, and what the adapter reports back.

Core ships no bundler. It plans the bundles (what is shared, mapped and exposed), hands each one to a **build adapter**, and processes what comes back: naming, import rewriting, integrity, `remoteEntry.json`. This page is the contract an adapter implements.

> **Note:** This page is for adapter authors. The [esbuild adapter](https://github.com/native-federation/esbuild-adapter/tree/v5.0.0-next.0/src/lib) follows this contract; read its source next to this page. Porting an adapter from v4? See [Migration → For adapter authors](../migration.md#adapter-authors).

## <a id="contract"></a> The contract

A build adapter is an object implementing three methods and a cache key, plus two optional members:

```ts
import type { NFBundleOptions, NFBundleResult, SharedCacheKey } from '@softarc/native-federation/domain';

export interface NFBuildAdapter {
  readonly sharedCacheKey: SharedCacheKey; // { adapter: string; options?: Record<string, string | number | boolean> }
  readonly externals?: readonly string[];

  setup(name: string, options: NFBundleOptions): Promise<void>;

  build(
    name: string,
    opts?: { modifiedFiles?: string[]; signal?: AbortSignal }
  ): Promise<NFBundleResult>;

  dispose(name?: string): Promise<void>;

  cacheData?(name: string): unknown | Promise<unknown>;
}
```

- **`sharedCacheKey`** names the adapter and every adapter option that changes a shared bundle, the adapter's and bundler's version included. It is part of the [cache key](caching.md#cache-key). `init` throws without it.
- **`externals`** lists imports the adapter adds to every app it builds (a dev client, a polyfill), so users don't have to list them. Core adds them to the config's [`externals`](configuration.md#externals). Keep them exact or scoped.
- **`setup(name, options)`** creates a bundler context for one bundle. Calling it again under the same `name` replaces that context. Bundles under different names may be set up and built concurrently.
- **`build(name, opts)`** runs the context and reports every file it wrote.
- **`dispose(name?)`** closes one context, or all of them. `fb.close()` calls it without a name.
- **`cacheData(name)`** stores data with a cached shared bundle, so a cache hit, which runs no build, still has it. It must be small JSON with no absolute paths: the cache may be restored into another checkout. Read it back from `fb.adapterData`.

Bundle names are opaque. Use them as keys only.

### When core calls what

| | `setup` | `build` |
| --- | --- | --- |
| Full build | for every bundle, except shared ones that are in the cache | without `modifiedFiles` |
| Rebuild, mapping and exposed bundles | only when an exposed module's file moved | with `modifiedFiles`, only for the bundles a change reaches |
| Rebuild, shared bundles | when a linked package changed | without `modifiedFiles` |

`modifiedFiles` holds every file changed since the last successful build of that bundle. Hand it to the bundler, whose own change detection may miss a file, and drop what you cached for the files in it. Honour `signal` to abort.

## <a id="bundle-options"></a> `NFBundleOptions`

What one bundle needs:

| Field | Type | Description |
| --- | --- | --- |
| `kind` | `'shared' \| 'mapping' \| 'exposed'` | Which kind of bundle this is. |
| `entryPoints` | `{ fileName, outName }[]` | The entries to build, sorted by `outName`; the order decides how shared code splits into chunks. `outName` is a flat file name, unique within the bundle. |
| `bareImports` | `readonly string[]` | Names to leave bare. See [below](#bare-imports). |
| `resolveMappingImport` | `MappingImportResolver?` | On mapping and exposed bundles when the config maps anything. See [below](#mapping-imports). |
| `outdir` | `string` | Absolute. Every output goes flat into it. |
| `chunks` | `boolean` | Whether the bundle splits shared code into chunks. Always `true` for the exposed bundle. |
| `platform` | `'browser' \| 'node'?` | Set on shared bundles only: the config's platform. |

The tsconfig, dev mode, watch mode and the bundler's own caches belong to the adapter: take them when the adapter is created.

## <a id="bundle-result"></a> `NFBundleResult`

`build()` returns every file it wrote, on a rebuild too, and every file it read:

```ts
export interface NFBundleResult {
  outputs: NFBundleOutput[];
  inputs: string[]; // absolute paths
}

export type NFBundleOutput =
  | { fileName: string; kind: 'entry'; entry: string }
  | { fileName: string; kind: 'chunk' | 'asset' };
```

- **`fileName`** is absolute and directly in `outdir`. The file is on disk when the promise resolves.
- **`entry`** names the `outName` the file was built from.
- **`chunk`** is a script the entries reach by import, a module only imported dynamically included.
- **`asset`** is everything else: a source map (paired with its script by `<file>.map`), a web worker and its own split files, a stylesheet.
- **`inputs`** lists every file whose change can change the bundle: the modules, the files plugins read, and config files such as the tsconfig and those it `extends`. Core feeds them to the watcher ([`fb.inputs`](build-process.md#watching)). A mapping or exposed bundle that reports none in a dev build warns.
- **Build unhashed.** Core names every chunk and production entry after its content; any name the bundler picks will do.

Core throws on a result it can't use, and names the file or entry:

| Mistake | Message |
| --- | --- |
| An array or another shape | `NFBuildAdapter.build must resolve to { outputs, inputs } (NFBundleResult).` |
| An `outName` without output | `NFBuildAdapter.build reported no output with kind 'entry' and entry …` |
| An `entry` no `outName` asks for | `… which no EntryPoint.outName asks for; report a dynamically imported module as a chunk.` |
| Two outputs for one entry | `NFBuildAdapter.build returned two results for entry …` |
| A file reported twice | `NFBuildAdapter.build reported '…' twice.` |
| A relative path | `NFBuildAdapter.build returned a relative fileName '…'; it must be absolute.` |
| Another `kind` | `… use 'entry', 'chunk' or 'asset'.` |
| A chunk or entry that isn't a script | `… but it is not a script; report it as an 'asset'.` |

## <a id="registering"></a> Registering an adapter

Pass the adapter to `federationBuilder.init`, together with the analyzer:

```js
import { federationBuilder } from '@softarc/native-federation';
import { typescriptAnalyzer } from '@softarc/native-federation-typescript-analyzer';

const fb = await federationBuilder.init({
  options: {
    workspaceRoot,
    outputPath,
    federationConfig,
    entryPoints, // every file you build with fb.bareImports besides the exposed modules
    dev,
    analyzer: typescriptAnalyzer({ tsConfig }),
  },
  adapter: myAdapter,
});
```

See [Build Process](build-process.md#adapter-options) for every field. An adapter's own options type holds an `NFAdapterOptions` and doesn't extend it.

- **`analyzer`**: depend on `@softarc/native-federation-typescript-analyzer` and create the analyzer yourself, so your users don't have to. Pin it to the same version as core.
- **`entryPoints`**: list the files of every bundle your adapter builds with `fb.bareImports` (the app build, a server entry). A package that only an unlisted file imports would stay bare and unpublished.
- **One adapter instance per `init`.** Keep the builder `init` returns, and call its `close()` when you are done.
- **The cache** is core's. Keep your compiler caches outside `<cacheRoot>/<name>`: core empties that folder when its version changes.
- **Watching**: see [A watch script](build-process.md#watching). Your adapter decides whether to watch linked packages.

## <a id="output-rules"></a> What the output must look like

- Write ES modules, flat into `outdir`, and report every written file.
- Replace `process.env.NODE_ENV`, following the `dev` you pass to core. The browser has no `process`.
- Look at `kind` and `platform`: shared packages and exposed modules often need different bundler settings.

A relative import that names no reported file, or a script core can't read, fails the first build whatever `features.strictImports` says. See [The bare-import check](publishing.md#bare-import-check).

### <a id="bare-imports"></a> Bare imports

Leave every name in `bareImports` as it is written, so the browser's import map can resolve it. A name covers its subpaths too, and one `*` is a wildcard. Use core's own rule rather than the bundler's:

```js
import { matchesName } from '@softarc/native-federation/internal';

const isBare = specifier => {
  const name = specifier.replace(/(?<=[^./])\/$/, ''); // 'buffer/' asks for 'buffer'
  return bareImports.some(bare => matchesName(name, bare));
};
```

A CommonJS package may `require()` a shared one, and the browser has no `require`. Turn such a call into an import that gives back what `require()` would: `module.exports` for a plain CommonJS package, otherwise the whole module. The esbuild adapter does this in its [`commonjs-plugin.ts`](https://github.com/native-federation/esbuild-adapter/blob/v5.0.0-next.0/src/lib/esbuild/commonjs-plugin.ts).

### <a id="mapping-imports"></a> Mapping imports

A relative import that lands inside a shared mapping (`../../libs/ui/src/button` rather than `@my-org/ui`) would bundle that file into its importer next to the shared copy. `resolveMappingImport(importedFile, importerFile)` returns the mapping name to rewrite such an import onto, or `null` to leave it. Call it from your bundler's resolve hook for every relative import, with paths as the bundler reports them. It belongs to that one bundle: keep it for the life of the context.

For a bundle core doesn't build, such as the app build, take a resolver from `fb.createMappingImportResolver()` at the start of each run.

## <a id="skeleton"></a> Test your adapter

A green build is no proof that the output runs: load it in a browser once, with a CommonJS package such as `react-dom` shared.

## <a id="reference-adapters"></a> Existing adapters

- [`@softarc/native-federation-esbuild`](https://github.com/native-federation/esbuild-adapter/tree/v5.0.0-next.0) — the reference adapter for v5, a thin wrapper over esbuild.
- [`@angular-architects/native-federation`](/docs/v4/angular-adapter/) — the Angular adapter, which plugs into the Angular CLI builders. It still runs on v4.
