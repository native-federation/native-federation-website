# Getting Started with Core

> Try the Native Federation v5 preview — build a remote with core and a small esbuild adapter, then load it in a plain HTML page with the Orchestrator.

This page builds a small remote with v5 and loads it in a plain HTML page. Copy the steps from top to bottom; every file you need is on this page. You need Node 22 or newer.

> **Note:** No v5 adapter (Angular, esbuild) is published yet, and the published ones only work with v4. That is why this page brings a small esbuild adapter of its own. For your apps, keep using [v4](/docs/v4/core/).

## <a id="install"></a> 1. Create the project

```bash
mkdir try-v5
cd try-v5
npm init -y
npm pkg set type=module
npm i -E @softarc/native-federation@5.0.0-next.7 @softarc/native-federation-typescript-analyzer@5.0.0-next.7
npm i esbuild rxjs
```

- **`@softarc/native-federation`** is core. It decides what to share and writes `remoteEntry.json`.
- **`@softarc/native-federation-typescript-analyzer`** reads your imports and your tsconfig for core. Keep both on the same exact version.
- **`rxjs`** is the package this example shares.

npm may say that it blocked an install script of esbuild. The build works without it.

## <a id="remote"></a> 2. Write a remote

The remote exposes one file, which registers a web component:

```ts
// mfe1/component.ts
import { interval, map, startWith } from 'rxjs';

class Mfe1Clock extends HTMLElement {
  connectedCallback() {
    interval(1000)
      .pipe(startWith(0), map(() => new Date().toLocaleTimeString()))
      .subscribe(time => (this.textContent = `Hello from mfe1, it is ${time}`));
  }
}

customElements.define('mfe1-clock', Mfe1Clock);
```

Its `federation.config.mjs` says what to expose and what to share:

```js
// mfe1/federation.config.mjs
import { withNativeFederation, fromPackageJson } from '@softarc/native-federation/config';

export default withNativeFederation({
  name: 'mfe1',
  exposes: {
    './component': './mfe1/component.ts',
  },
  shared: fromPackageJson('package.json'),
});
```

- `name` must be unique in the workspace.
- `fromPackageJson('package.json')` offers every package under `dependencies` for sharing, as a [strict singleton](sharing.md#defaults). The build publishes the ones your code imports: here `rxjs`, not `esbuild`.
- Every path is relative to the workspace root, the folder of `build.mjs`.

## <a id="adapter"></a> 3. Add an esbuild adapter

Core doesn't bundle anything itself; a [build adapter](build-adapters.md) runs the bundler for it. Copy this one as it is:

```js
// esbuild-adapter.mjs
import { existsSync } from 'node:fs';
import * as path from 'node:path';
import * as esbuild from 'esbuild';
import { matchesName } from '@softarc/native-federation/internal';

export function createEsbuildAdapter({ workspaceRoot, dev = false }) {
  const contexts = new Map();

  return {
    // Whatever changes the output of a shared package; part of the cache key
    sharedCacheKey: { adapter: 'my-esbuild-adapter@1', options: { esbuild: esbuild.version } },

    async setup(name, { entryPoints, bareImports, resolveMappingImport, outdir, chunks, platform }) {
      await contexts.get(name)?.context.dispose();
      const context = await esbuild.context({
        absWorkingDir: workspaceRoot,
        entryPoints: entryPoints.map(({ fileName, outName }) => ({
          in: fileName,
          out: outName.replace(/\.js$/, ''),
        })),
        outdir,
        bundle: true,
        format: 'esm',
        splitting: chunks,
        platform: platform ?? 'browser',
        define: { 'process.env.NODE_ENV': dev ? '"development"' : '"production"' },
        minify: !dev,
        metafile: true,
        logLevel: 'warning',
        plugins: [sharedImports(bareImports, resolveMappingImport)],
      });
      contexts.set(name, { context, outNames: entryPoints.map(entry => entry.outName) });
    },

    async build(name) {
      const { context, outNames } = contexts.get(name);
      const { metafile } = await context.rebuild();
      const absolute = file => path.resolve(workspaceRoot, file);
      return {
        outputs: Object.keys(metafile.outputs).map(file => {
          const entry = path.basename(file);
          if (outNames.includes(entry)) return { fileName: absolute(file), kind: 'entry', entry };
          return { fileName: absolute(file), kind: file.endsWith('.js') ? 'chunk' : 'asset' };
        }),
        inputs: Object.keys(metafile.inputs).map(absolute).filter(existsSync),
      };
    },

    async dispose(name) {
      const names = name === undefined ? [...contexts.keys()] : [name];
      for (const key of names) {
        await contexts.get(key)?.context.dispose();
        contexts.delete(key);
      }
    },
  };
}

// Leaves shared names as bare imports, so the browser's import map resolves them.
function sharedImports(bareImports, resolveMappingImport) {
  return {
    name: 'shared-imports',
    setup(build) {
      build.onResolve({ filter: /.*/ }, async ({ path: specifier, pluginData, ...from }) => {
        if (from.kind === 'entry-point' || pluginData === 'resolving') return undefined;

        const name = specifier.replace(/(?<=[^./])\/$/, ''); // 'buffer/' asks for 'buffer'
        if (bareImports.some(bare => matchesName(name, bare))) {
          return from.kind === 'require-call'
            ? { path: name, namespace: 'shared-require' }
            : { path: name, external: true };
        }

        // A relative import into a shared mapping
        if (!resolveMappingImport || from.kind !== 'import-statement' || !specifier.startsWith('.')) {
          return undefined;
        }
        const { kind, importer, resolveDir } = from;
        const found = await build.resolve(specifier, {
          kind,
          importer,
          resolveDir,
          pluginData: 'resolving',
        });
        const mapped = found.path && resolveMappingImport(found.path, importer);
        return mapped ? { path: mapped, external: true } : undefined;
      });

      // A browser has no require(): import the shared package and hand back what require() would.
      build.onLoad({ filter: /.*/, namespace: 'shared-require' }, ({ path: name }) => ({
        contents: `
          import * as shared from ${JSON.stringify(name)};
          const { default: whole, ...named } = shared;
          const isCommonJs = whole && !shared.__esModule &&
            Object.keys(named).every(key => whole[key] === named[key]);
          module.exports = isCommonJs ? whole : shared;`,
      }));
    },
  };
}
```

## <a id="build-script"></a> 4. Write the build script

```js
// build.mjs
import { federationBuilder } from '@softarc/native-federation';
import { typescriptAnalyzer } from '@softarc/native-federation-typescript-analyzer';
import { createEsbuildAdapter } from './esbuild-adapter.mjs';

const workspaceRoot = import.meta.dirname;
const project = process.argv[2];

const fb = await federationBuilder.init({
  options: {
    workspaceRoot,
    outputPath: `dist/${project}`,
    federationConfig: `${project}/federation.config.mjs`,
    analyzer: typescriptAnalyzer(),
  },
  adapter: createEsbuildAdapter({ workspaceRoot }),
});

try {
  await fb.build();
} finally {
  await fb.close();
}
```

This project has no tsconfig. If yours has one, name the file your build compiles with, so core sees its `paths` and JSX settings: `typescriptAnalyzer({ tsConfig: 'tsconfig.json' })`.

## <a id="host"></a> 5. Write the host page

The host is a plain HTML page with the [Orchestrator quickstart](../orchestrator/getting-started.md), so it needs no build:

```html
<!-- index.html -->
<!DOCTYPE html>
<html>
  <head>
    <title>Trying Native Federation v5</title>

    <!-- The remotes of this page -->
    <script type="application/json" id="mfe-manifest">
      { "mfe1": "./dist/mfe1/remoteEntry.json" }
    </script>

    <!-- Load the exposed module once the orchestrator is ready -->
    <script>
      window.addEventListener(
        'mfe-loader-available',
        e => {
          e.detail.loadRemoteModule('mfe1', './component');
        },
        { once: true }
      );
    </script>

    <!-- The orchestrator; keep it below the two scripts above -->
    <script src="https://unpkg.com/@softarc/native-federation-orchestrator@5.0.0-next.4/quickstart.mjs"></script>
  </head>
  <body>
    <mfe1-clock></mfe1-clock>
  </body>
</html>
```

## <a id="run"></a> 6. Build and open it

```bash
node build.mjs mfe1
npx esbuild --servedir=. --serve=localhost:3000
```

Open `http://localhost:3000`. The page shows `Hello from mfe1, it is …` with a running clock.

`dist/mfe1` holds what the remote publishes:

```
dist/mfe1/
├── remoteEntry.json         # what the orchestrator reads
├── component.f6WbHGnP90.js  # the exposed module
├── rxjs.9Z_olp_GcP.js       # the shared package
├── importmap.json
└── nf-graph.json
```

The hashes in your file names can differ. See [Build Artifacts](artifacts.md) for each file.

## <a id="second-remote"></a> 7. Share a package between two remotes

Copy the folder `mfe1` to `mfe2`, replace `mfe1` with `mfe2` in both files, and build it in a second terminal, in `try-v5`:

```bash
node build.mjs mfe2
```

Then add the second remote to `index.html`, in these three places:

```html
<!-- the manifest -->
{
  "mfe1": "./dist/mfe1/remoteEntry.json",
  "mfe2": "./dist/mfe2/remoteEntry.json"
}

<!-- the event listener -->
e.detail.loadRemoteModule('mfe1', './component');
e.detail.loadRemoteModule('mfe2', './component');

<!-- the body -->
<mfe1-clock></mfe1-clock>
<mfe2-clock></mfe2-clock>
```

Reload the page and look at the network tab: both clocks run, and rxjs is loaded once.

## <a id="own-build"></a> Add core to your own build

A host or remote with a bundle of its own, such as a `main.ts`, wraps that build in three steps:

1. `federationBuilder.init(...)` reads the config and resolves to the builder.
2. *Your build* runs your bundler and leaves the names in `fb.bareImports` as bare imports.
3. `fb.build()` builds the shared packages, libraries and exposed modules, and writes `remoteEntry.json`.

```js
// 1. As in build.mjs, plus the files your own build compiles
const fb = await federationBuilder.init({
  options: {
    workspaceRoot,
    outputPath: 'dist/shell',
    federationConfig: 'shell/federation.config.mjs',
    entryPoints: ['shell/main.ts'],
    analyzer: typescriptAnalyzer(),
  },
  adapter: createEsbuildAdapter({ workspaceRoot }),
});

// 2. Run your own build
await esbuild.build({
  entryPoints: ['shell/main.ts'],
  outdir: 'dist/shell',
  bundle: true,
  format: 'esm',
  external: [...fb.bareImports],
});

// 3. Build what is shared and exposed
await fb.build();
await fb.close();
```

Core follows the imports of `entryPoints` and `exposes` to decide what to publish. A host that exposes nothing must therefore list its `main.ts`.

See [Build Process](build-process.md) for every option and for watch mode, and the [Orchestrator](../orchestrator/index.md) for loading remotes from your own script.

## <a id="errors"></a> If the build fails

| Error | What to do |
| --- | --- |
| `… needs NFAdapterOptions.analyzer, and the adapter passed none` | Pass `analyzer: typescriptAnalyzer()` in the options. |
| `… bare import(s) cannot be resolved from remoteEntry.json` | Your code imports something the build doesn't publish. The lines above the error name the import and the reason. See [The bare-import check](publishing.md#bare-import-check). |
| `'react' has no export '…'` | The shared package doesn't export that name. Fix the import; re-export types with `export type`. |
| `Unknown option '…'` | A typo or a v4 option in the config. The error lists the options that go there. |
| `No file to find the used shared packages from` | The project exposes nothing. List its entry file in `entryPoints`. |

## Next steps

- [federation.config](configuration.md) — every field on `withNativeFederation`.
- [Sharing Dependencies](sharing.md) — narrow, skip and tune shared packages. Sharing Angular or React? Read [Keeping framework packages whole](publishing.md#keeping-packages-whole) first.
- [Sharing Monorepo Libraries](shared-mappings.md) — share libraries from your tsconfig `paths`.
- [Orchestrator](../orchestrator/index.md) — caching, version resolution and custom hosts.
- [Migration from v4](../migration.md) — what replaces each v4 option.
