# Build Artifacts

> The files a Native Federation v5 build writes — the remoteEntry.json v5 format with per-record chunks, importmap.json, file names and the integrity map.

After `fb.build()`, the `outputPath` holds the files that form the contract between host, remote and runtime: `remoteEntry.json`, `importmap.json`, and the built shared, mapped and exposed modules.

## <a id="output-layout"></a> Output layout

```
dist/<project>/
├── remoteEntry.json              # what this build publishes, read by the orchestrator
├── importmap.json                # an import map of everything remoteEntry.json publishes
├── component.k3J_9xPq2A.js       # an exposed module
├── _my-org_ui.Hq81_ZbT0c.js      # a shared mapping
├── _angular_core.Zp0-4mWqLd.js   # a shared package entry point
└── chunk-ABCD2345.js             # a chunk
```

## <a id="file-names"></a> File names

Core names every file after its content, whatever the bundler called it:

- **Production entries** (shared, mapping, exposed): `<name>.<hash>.js`, the hash taken from the final bytes.
- **Chunks**: `<filePrefix><hash>.js`, in every build, dev included. `filePrefix` is `chunk-` by default; see [`chunkNames`](configuration.md#chunk-names).
- **Dev builds**: a shared entry keeps its name across saves that don't change it. Exposed and mapping entries keep their plain names.

Identical bytes keep one name across builds, and changed bytes always get a new one, so you can serve these files with long-lived cache headers. Only `remoteEntry.json` and `importmap.json` need revalidation.

Core rewrites the imports that point at a renamed file. A plain string that names a file, such as `new URL('./x.js', import.meta.url)`, keeps the bundler's name.

## <a id="remote-entry"></a> `remoteEntry.json`

The remote's public manifest. Hosts fetch it when they load a remote:

```ts
interface FederationInfo {
  $version: 'v5';
  name: string;
  exposes: ExposesInfo[];
  shared: DenseSharedInfo[];
  integrity?: Record<string, string>;
  buildNotificationsEndpoint?: string;
}

interface ExposesInfo {
  key: string; // e.g. './component'
  outFileName: string; // relative to remoteEntry.json
  chunks?: ChunkMap; // the chunks this module reaches
  element?: string; // custom-element tag name, when set on the exposes entry
  dev?: { entryPoint: string };
}

type DenseSharedInfo = {
  packageName: string;
  version: string;
  requiredVersion: string;
  singleton: boolean;
  strictVersion: boolean;
  shareScope?: string;
  pool?: string;
  preload?: true;
  entries: Record<string, string>; // import name → file
  chunks?: ChunkMap; // the chunks this package reaches
  dev?: { entryPoint: string };
};

type ChunkMap = Record<string, { file: string; initial?: true }>; // keyed by import name
```

- **One record per package.** Every shared package and every mapping package has one record, whose `entries` lists each of its published entry points.
- **Each record lists its own chunks** (see [Chunks](#chunks)).
- **`shareScope`** is written on each record that has one: the package's own, else the top-level one.

### Example

```json
{
  "$version": "v5",
  "name": "mfe1",
  "exposes": [
    {
      "key": "./component",
      "outFileName": "component.k3J_9xPq2A.js",
      "chunks": {
        "@nf-internal/chunk-ABCD2345": { "file": "chunk-ABCD2345.js", "initial": true }
      }
    }
  ],
  "shared": [
    {
      "packageName": "@angular/core",
      "version": "21.0.6",
      "requiredVersion": "^21.0.0",
      "singleton": true,
      "strictVersion": true,
      "entries": {
        "@angular/core": "_angular_core.Zp0-4mWqLd.js",
        "@angular/core/rxjs-interop": "_angular_core_rxjs-interop.Bq7tY2nVxe.js"
      },
      "chunks": {
        "@nf-internal/chunk-EFGH6723": { "file": "chunk-EFGH6723.js", "initial": true }
      }
    }
  ]
}
```

### <a id="version-marker"></a> The `$version` marker

Every `remoteEntry.json` starts with `$version: "v5"`. It names the manifest format, so the orchestrator and other tools can branch on it. Loading a v5 manifest needs Orchestrator 5.

## <a id="chunks"></a> Chunks

With code splitting on, the bundler splits a bundle into entry files and chunks. Core gives every chunk a bare import name under the import prefix, `@nf-internal/chunk-ABCD2345` by default, and rewrites the imports of it.

Each exposed module, shared record and mapping record lists in `chunks` every chunk of its own build it reaches:

- A row is keyed by the chunk's import name and names its `file`.
- `initial: true` marks the chunks reached through static imports alone. Chunks reached only through `import()` are listed without it.
- A chunk reached by several owners is listed by each. An owner that reaches no chunk has no `chunks`.

A chunk belongs to its build, not to a dependency, so it is never shared between applications: each remote loads its own copy. The orchestrator [preloads](/docs/v4/orchestrator/configuration/#preloading) the `initial` chunks next to an exposed module, and next to a shared package marked [`preload: true`](sharing.md#preloading).

## <a id="import-map"></a> `importmap.json`

A standard [import map](https://html.spec.whatwg.org/multipage/webappapis.html#import-maps) with one entry for every specifier `remoteEntry.json` publishes: shared packages, mappings, and every chunk an exposed module or record lists. It is built from the published records, so the two files always agree.

A host without the orchestrator can load an exposed module with this map alone. The orchestrator builds its own import map from `remoteEntry.json`.

Every path is relative to the map itself (`"react": "./react.Zp0-4mWqLd.js"`), so a page can load another build's map and resolve its files from there:

```html
<script type="importmap-shim" src="/shared-libraries/importmap.json"></script>
```

## <a id="integrity"></a> Integrity map

With [`features.integrityHashes`](configuration.md#feature-flags) on, core hashes every published entry and chunk and writes the digests under a top-level `integrity` map, keyed by file name:

```json
{
  "name": "mfe1",
  "exposes": [ /* … */ ],
  "shared": [ /* … */ ],
  "integrity": {
    "_angular_core.Zp0-4mWqLd.js": "sha384-…",
    "component.k3J_9xPq2A.js": "sha384-…",
    "chunk-ABCD2345.js": "sha384-…"
  }
}
```

The orchestrator copies each entry onto the `integrity` block of the import map it injects, so the browser (or `es-module-shims`) verifies each module before running it. See [Subresource Integrity](/docs/v4/orchestrator/security/).

## <a id="output-files"></a> Every file the build wrote

`remoteEntry.json` names only what it publishes. For every file the federation build wrote (entries, chunks, source maps and assets), read [`fb.outputFiles`](build-process.md#accessors) instead of globbing `outputPath`, which also holds your app's own files.
