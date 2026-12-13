# Build Adapters

> The v5 NFBuildAdapter contract — how Native Federation Core hands each bundle to a bundler-specific adapter, and what the adapter reports back.

Core ships no bundler. It plans the bundles (what is shared, mapped and exposed), hands each one to a **build adapter**, and post-processes what comes back: naming, import rewriting, integrity, `remoteEntry.json`. This page is the contract an adapter implements.

> **Note:** This page is for adapter authors. Porting an adapter from v4? [Migration → For adapter authors](../migration.md#adapter-authors) lists what changed.

## <a id="contract"></a> The contract

```ts
import type {
  NFBuildAdapter,
  NFBundleOptions,
  NFBundleResult,
  SharedCacheKey,
} from '@softarc/native-federation/domain';

interface NFBuildAdapter {
  // Part of the shared cache key; read before setup()
  readonly sharedCacheKey: SharedCacheKey; // { adapter: string; options?: Record<string, string | number | boolean> }

  // Imports the adapter injects itself (a dev client, a polyfill)
  readonly externals?: readonly string[];

  setup(name: string, options: NFBundleOptions): Promise<void>;

  build(
    name: string,
    opts?: { modifiedFiles?: string[]; signal?: AbortSignal }
  ): Promise<NFBundleResult>;

  dispose(name?: string): Promise<void>;

  // Shared bundles only: small JSON stored with the cache entry
  cacheData?(name: string): unknown | Promise<unknown>;
}
```

- **`sharedCacheKey`** is required. It names the adapter and the adapter options that change the bytes of a shared bundle, and joins the [cache key](caching.md#cache-key). `init` and `setBuildAdapter` throw without it.
- **`externals`** lists imports the adapter adds to every app it builds, so users don't have to list them. Core adds them to the config's [`externals`](configuration.md#externals). Keep them exact or scoped.
- **`setup(name, options)`** creates a bundler context for one bundle. Calling it again under the same `name` replaces that context. Bundles under different names may be set up and built concurrently.
- **`build(name, opts)`** runs the context and reports every file it wrote. A watch rebuild of a mapping or exposed bundle calls `build` without `setup`. Treat `modifiedFiles` as authoritative and hand it to the bundler; honour `signal` to abort.
- **`dispose(name?)`** closes one context, or all of them.
- **`cacheData(name)`** stores data with a cached shared bundle, so a cache hit, which runs no build, still has it. It must be small JSON with no absolute paths: the cache may be restored into another checkout. Read it back from `fb.adapterData`.

Bundle names are opaque (`<segment>-<8 hex>`). Use them as keys only.

## <a id="bundle-options"></a> `NFBundleOptions`

What one bundle needs:

| Field | Type | Description |
| --- | --- | --- |
| `kind` | `'shared' \| 'mapping' \| 'exposed'` | Which kind of bundle this is. Shared packages and exposed modules often need different bundler settings. |
| `entryPoints` | `{ fileName, outName }[]` | The entries to build, sorted by `outName`; the order decides how shared code splits into chunks. `outName` is a flat file name, unique within the bundle. |
| `bareImports` | `readonly string[]` | Names to leave bare, as written. A name covers its subpaths at a `/`, and one `*` is a wildcard; read them as `matchesName` does. |
| `resolveMappingImport` | `MappingImportResolver?` | On mapping and exposed bundles when the config maps anything. See [below](#mapping-imports). |
| `outdir` | `string` | Absolute. Every output goes flat into it. |
| `chunks` | `boolean?` | Whether the bundle splits shared code into chunks. Core always sets it; it is always `true` for the exposed bundle. |
| `platform` | `'browser' \| 'node'?` | Set on shared bundles only: the config's platform. |

Compile context (the tsconfig, dev mode, watch mode) and the bundler's own caches belong to the adapter: take them when the adapter is created.

## <a id="bundle-result"></a> `NFBundleResult`

`build()` returns every file it wrote, on a rebuild too, and what it read:

```ts
interface NFBundleResult {
  outputs: NFBundleOutput[];
  inputs: string[]; // absolute paths whose change can change this bundle; may be empty
}

type NFBundleOutput =
  | { fileName: string; kind: 'entry'; entry: string } // entry = the EntryPoint.outName, verbatim
  | { fileName: string; kind: 'chunk' | 'asset' };
```

- **`fileName`** is absolute and directly in `outdir`, and the file is on disk with this build's bytes when the promise resolves.
- **`entry`** outputs name the `outName` they were built from.
- **`chunk`** is a script the entries reach by import, a module only imported dynamically included.
- **`asset`** is everything else: a source map (paired with its script by `<file>.map`), a web worker and its own split files, a stylesheet.
- **Build unhashed.** Core names every chunk and production entry after its content and rewrites the imports; any name the bundler picks will do.
- **`inputs`** lists every module the bundler resolved and every file its plugins read. Core feeds them to the watcher ([`fb.inputs`](build-process.md#watching)); a mapping or exposed bundle that reports none in a dev build warns.

Core throws on a result it can't read: a duplicate `entry`, an `outName` no output names, an `entry` no `outName` asks for, an entry or chunk that isn't a script, a `kind` other than the three, a file reported twice, a relative path, or a file outside or missing from `outdir`.

## <a id="registering"></a> Registering an adapter

Pass the adapter to `federationBuilder.init`, together with the TypeScript providers:

```js
import { federationBuilder } from '@softarc/native-federation';
import { typescriptAnalysis, typescriptNavigator } from '@softarc/native-federation/typescript';

const fb = await federationBuilder.init({
  options: {
    workspaceRoot,
    outputPath,
    federationConfig,
    tsConfig,
    entryPoints, // every file you build with fb.bareImports besides the exposed modules
    dev,
    cacheRoot,   // optional; core keeps its files under <cacheRoot>/<name>
    navigator: typescriptNavigator,
    analysis: typescriptAnalysis,
  },
  adapter: myAdapter,
});
```

An adapter's own options type holds an `NFAdapterOptions` and never extends it. See [Build Process](build-process.md#adapter-options) for every field.

- **`entryPoints`**: every bundle your adapter builds with `fb.bareImports` (the app build, a server entry) must list its files here, so the walk sees what they import. A declared package only such a bundle imports would otherwise stay bare and unpublished.
- **The cache** is core's. Keep your compiler caches in a folder of your own outside `<cacheRoot>/<name>`: core empties that folder when its version changes.
- **Watching**: feed your watcher from `fb.inputs`, `sharedMappingDirs(config)` and, when your users opt in, `linkedSharedDirs(config)`. Your adapter decides whether to watch linked packages and prints its own hint about the ones it leaves unwatched.

To drive the lower-level API instead, register the adapter with `setBuildAdapter(adapter)` and call `normalizeFederationOptions(options, adapter)`, `getBareImports(config)` and `buildForFederation(config, options, bareImports)`.

## <a id="mapping-imports"></a> Mapping imports

A relative import that lands inside a shared mapping (`../../libs/ui/src/button` rather than `@my-org/ui`) would bundle that file into its importer next to the shared copy. `resolveMappingImport(importedFile, importerFile)` returns the mapping name to rewrite such an import onto, or `null` to leave it. Call it from your bundler's resolve hook, with paths as the bundler reports them, and keep the function for the life of the context: core starts its session anew at the start of every run.

For a bundle core doesn't build, such as the app build, take a resolver from `fb.createMappingImportResolver()` at the start of each run.

## <a id="output-rules"></a> Output rules

- Emit ES modules, written flat into `outdir`, and report every written file.
- Every bare import in the output must be published, an external, or a chunk import core wrote. Core checks this after the build; see [The bare-import check](publishing.md#bare-import-check). Findings that point at the adapter (an unlisted chunk, a relative import of an unreported file, a script core can't scan) fail every full build.
- Look at `kind` and `platform`: shared packages and exposed modules often need different bundler settings.

## <a id="skeleton"></a> A minimal adapter

```ts
import type { NFBuildAdapter } from '@softarc/native-federation/domain';

export function createMyAdapter(compileOptions: MyCompileOptions): NFBuildAdapter {
  const contexts = new Map<string, MyBundlerContext>();

  return {
    sharedCacheKey: { adapter: 'my-adapter@1', options: { target: compileOptions.target } },

    async setup(name, options) {
      await contexts.get(name)?.dispose();
      contexts.set(
        name,
        await myBundler.createContext({
          entries: options.entryPoints.map(e => ({ in: e.fileName, out: e.outName })),
          external: options.bareImports,
          outdir: options.outdir,
          splitting: options.chunks,
          platform: options.platform ?? 'browser',
          ...compileOptions,
        }),
      );
    },

    async build(name, opts) {
      const result = await contexts.get(name)!.rebuild({
        modifiedFiles: opts?.modifiedFiles,
        signal: opts?.signal,
      });
      return {
        outputs: result.outputs.map(o =>
          o.entry
            ? { fileName: o.path, kind: 'entry', entry: o.entry }
            : { fileName: o.path, kind: o.isChunk ? 'chunk' : 'asset' },
        ),
        inputs: result.inputs,
      };
    },

    async dispose(name) {
      const names = name ? [name] : [...contexts.keys()];
      for (const n of names) {
        await contexts.get(n)?.dispose();
        contexts.delete(n);
      }
    },
  };
}
```

## <a id="reference-adapters"></a> Reference adapters

- [`@softarc/native-federation-esbuild`](/docs/v4/adapters/esbuild/) — the reference adapter, a thin wrapper over esbuild (v4 docs).
- [`@angular-architects/native-federation`](/docs/v4/angular-adapter/) — the Angular adapter, which plugs into the Angular CLI (v4 docs).
- [Build Your Own Adapter](/docs/v4/adapters/build-your-own/) — a walkthrough against the v4 contract; for what changed in v5, see [Migration → For adapter authors](../migration.md#adapter-authors).
