# Build Artifacts

> The files a Native Federation v5 build writes — remoteEntry.json, importmap.json, nf-graph.json, file names, chunks and integrity hashes.

After `fb.build()`, the `outputPath` holds the files that hosts and remotes load at runtime. Serve that folder as a whole.

## <a id="output-layout"></a> Output layout

```
dist/<project>/
├── remoteEntry.json              # what this build publishes, read by the orchestrator
├── importmap.json                # the same as an import map, for hosts without the orchestrator
├── nf-graph.json                 # which file imports what, for devtools
├── component.k3J_9xPq2A.js       # an exposed module
├── _my_org_ui.Hq81_ZbT0c.js      # a shared mapping
├── _angular_core.Zp0-4mWqLd.js   # a shared package entry point
└── chunk-ABCD2345.js             # a chunk
```

## <a id="file-names"></a> File names

Core names every file after its content, whatever the bundler called it:

- **Entries** (shared, mapping, exposed): `<name>.<hash>.js`.
- **Chunks**: `chunk-<hash>.js`, in dev builds too. [`chunkFiles`](configuration.md#chunk-files) changes the prefix.
- **Dev builds**: exposed and mapping entries keep their plain names, and a shared entry keeps its name across saves that don't change it.

In a production build, changed bytes always get a new name, so you can serve these files with long-lived cache headers. `remoteEntry.json`, `importmap.json` and `nf-graph.json` keep their names and must be revalidated.

Core rewrites the imports that point at a renamed file. A plain string that names a file, such as `new URL('./x.js', import.meta.url)`, keeps the bundler's name.

## <a id="remote-entry"></a> `remoteEntry.json`

The remote's public manifest. Hosts fetch it when they load a remote:

```json
{
  "$version": "v5",
  "name": "mfe1",
  "version": "1.4.0",
  "shared": [
    {
      "packageName": "react",
      "version": "19.3.1",
      "requiredVersion": "^19.0.0",
      "singleton": true,
      "strictVersion": true,
      "preload": true,
      "entries": {
        "react": "react.N9m8pK3hPS.js",
        "react/jsx-runtime": "react_jsx_runtime.Rox6tS0Nt8.js"
      }
    }
  ],
  "exposes": [
    { "key": "./component", "outFileName": "component.0TljNKvCrU.js" }
  ],
  "chunks": {
    "react-13d95522": { "packages": ["react"], "eager": ["chunk-RE5IFC35.js"] }
  },
  "importGraph": "nf-graph.json"
}
```

All file names are relative to `remoteEntry.json`. The full format:

```ts
interface FederationInfo {
  $version: 'v5';
  name: string;
  version?: string; // the app's version, when the config sets one
  exposes: ExposesInfo[];
  shared: SharedInfo[];
  chunks?: Record<string, BundleChunks>; // by bundle name
  chunkImports?: Record<string, string>; // import name → file, only with chunkFiles.relative: false
  integrity?: Record<string, string>; // file → SRI hash
  buildNotificationsEndpoint?: string; // dev only
  importGraph?: string; // 'nf-graph.json'
}

interface ExposesInfo {
  key: string; // e.g. './component'
  outFileName: string;
  element?: string; // custom-element tag name, when set on the exposes entry
  dev?: { entryPoint: string };
}

interface SharedInfo {
  packageName: string;
  version?: string;
  requiredVersion: string;
  singleton: boolean;
  strictVersion: boolean;
  shareScope?: string;
  pool?: string;
  preload?: true;
  entries: Record<string, string>; // import name → file
  dev?: { entryPoint: string };
}

interface BundleChunks {
  packages?: string[];
  eager?: string[];
  other?: string[];
  exposes?: Record<string, string[]>;
}
```

- **One record per package.** Every shared package and every mapping has one record in `shared`, whose `entries` lists each published entry point.
- **`shareScope`** is the package's own, else the top-level one.

### <a id="version-marker"></a> The `$version` marker

`$version: "v5"` names the format of the file, so tools can tell it from older ones. Don't confuse it with `version`, the [version of your app](configuration.md#version). Loading a v5 remote needs [Orchestrator 5](../orchestrator/index.md).

## <a id="chunks"></a> Chunks

With code splitting on, the bundler splits a bundle into entry files and chunks. The built files import their chunks by relative path (`./chunk-ABCD2345.js`), so chunks need no place in the import map. A chunk belongs to its build and is never shared between applications.

`chunks` in `remoteEntry.json` tells the orchestrator which chunks to [preload](../orchestrator/configuration.md#preloading). It has one row per bundle, and a row named `exposed` for all exposed modules:

| Field | Content |
| --- | --- |
| `packages` | The packages built in this bundle. |
| `eager` | The chunks to load with the bundle's packages that set [`preload: true`](sharing.md#preloading). |
| `exposes` | Only in `exposed`: per exposed module, the chunks to load with it. |
| `other` | Only with [integrity hashes](#integrity): the bundle's remaining scripts, such as lazy chunks. |

Only chunks reached through static imports count as `eager`. Chunks behind an `import()` load when they are needed. A bundle with nothing to list has no row.

## <a id="import-map"></a> `importmap.json`

A standard [import map](https://html.spec.whatwg.org/multipage/webappapis.html#import-maps) with every shared package and mapping in `remoteEntry.json`. A host without the orchestrator can load an exposed module with this map alone; the orchestrator builds its own.

Every path is relative to the map itself (`"react": "./react.N9m8pK3hPS.js"`), so a page can load another build's map and resolve its files from there:

```html
<script type="importmap-shim" src="/shared-libraries/importmap.json"></script>
```

## <a id="import-graph"></a> `nf-graph.json`

Says which built file imports what, and which files were built together. It is meant for devtools: loading an app never needs it.

It names your files and packages, so give it the same access rules as your scripts. To leave it out, set [`features.importGraph: false`](configuration.md#feature-flags) or don't deploy the file.

## <a id="integrity"></a> Integrity map

With [`features.integrityHashes`](configuration.md#feature-flags) on, core hashes every published entry and chunk, lazy ones included, and writes the hashes under a top-level `integrity` map:

```json
"integrity": {
  "react.N9m8pK3hPS.js": "sha384-…",
  "component.0TljNKvCrU.js": "sha384-…",
  "chunk-RE5IFC35.js": "sha384-…"
}
```

The orchestrator copies them onto the import map, so the browser verifies each module before running it. See [Subresource Integrity](../orchestrator/security.md).

## <a id="output-files"></a> Every file the build wrote

`remoteEntry.json` names only what it publishes. For every file the federation build wrote (entries, chunks, source maps and assets), read [`fb.outputFiles`](build-process.md#accessors) instead of globbing `outputPath`, which also holds your app's own files.
