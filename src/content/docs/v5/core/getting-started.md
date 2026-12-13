# Getting Started with Core

> Install the @softarc/native-federation v5 preview and wire the core builder into your build script with a bundler adapter.

This page sets up the core builder directly: install the package, write a federation config, and wrap your build script with the three `federationBuilder` calls.

Today the preview lets you migrate a config and run a build. No published adapter or Orchestrator supports v5 yet, so the output can't run in a browser. For an app you ship, use the [v4 Getting Started](/docs/v4/core/getting-started/).

> **Note:** This page is for wiring core into a custom stack or writing an adapter. An app built with Angular or esbuild normally uses the matching adapter, which runs these steps for you once it supports v5.

## 1. Install the core package

Pin the exact prerelease:

```bash
npm i -E @softarc/native-federation@5.0.0-next.3
```

Core brings no bundler. Install the bundler your build script imports, next to an adapter written for the v5 contract (see [Build Adapters](build-adapters.md)):

```bash
npm i esbuild
```

## 2. Create a federation config

Every host and every remote has a `federation.config.mjs` (or `.js`): the one place that says what to share and what to expose. A minimal host:

```js
// shell/federation.config.mjs
import { withNativeFederation, fromPackageJson } from '@softarc/native-federation/config';

export default withNativeFederation({
  name: 'shell',
  shared: fromPackageJson('package.json'),
});
```

A remote also declares `exposes`:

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

- `name` is required and must be unique in the workspace: it also names the build's cache folder.
- `fromPackageJson('package.json')` declares the dependencies of the workspace root `package.json` as shared, each a strict singleton (see [The defaults](sharing.md#defaults)). The build publishes the ones your code imports.
- Every path is relative to the workspace root.
- **Sharing Angular or React?** Add `.patch(['@angular/core', '@angular/common', '@angular/router'], { secondaries: { prune: false } })` for the framework packages, so every remote serves the whole framework from one build; see [Keeping framework packages whole](publishing.md#keeping-packages-whole).
- **Monorepo?** To share libraries from your tsconfig `paths`, add [`sharedMappings: fromTsConfig('tsconfig.json')`](shared-mappings.md).

See [federation.config](configuration.md) for every field.

## 3. Wrap your build script

`federationBuilder` wraps your own build in three steps:

1. `init(...)` reads and normalizes the config, registers the adapter, and resolves to the builder.
2. *Your build* runs your bundler with `fb.bareImports` as its externals, so shared packages stay bare imports.
3. `fb.build()` builds the shared packages, monorepo libraries and exposed modules, then writes `remoteEntry.json` and the import map.

```js
// build.mjs
import * as esbuild from 'esbuild';
import { federationBuilder } from '@softarc/native-federation';
import { typescriptAnalysis, typescriptNavigator } from '@softarc/native-federation/typescript';
import { myAdapter } from './my-adapter.mjs'; // an NFBuildAdapter for the v5 contract; see Build Adapters

const outputPath = 'dist/shell';

// 1. Initialize Native Federation
const fb = await federationBuilder.init({
  options: {
    workspaceRoot: process.cwd(),
    outputPath,
    tsConfig: 'tsconfig.json',
    federationConfig: 'shell/federation.config.mjs',
    // The files your own build compiles with fb.bareImports
    entryPoints: ['shell/main.ts'],
    // The TypeScript-based providers core uses to read `paths` and follow imports
    navigator: typescriptNavigator,
    analysis: typescriptAnalysis,
  },
  adapter: myAdapter,
});

// 2. Run your own build, leaving shared, mapped and external names bare
await esbuild.build({
  entryPoints: ['shell/main.ts'],
  outdir: outputPath,
  bundle: true,
  format: 'esm',
  external: fb.bareImports,
});

// 3. Build shared packages, libraries and exposed modules; write remoteEntry.json
await fb.build();
await fb.close();
```

- **`entryPoints`** tells core which files your own build compiles. Core follows the imports of these files and of `exposes` to decide what to publish, so list the host's `main.ts` here. A host with neither `exposes` nor `entryPoints` fails the build: there are no imports to follow.
- **`navigator` and `analysis`** are the TypeScript-based **providers** core uses to read `paths` and follow imports. Pass them uncalled.

See [Build Process](build-process.md) for every option and for watch mode.

## 4. Serve the output

After the build, `outputPath` holds `remoteEntry.json`, `importmap.json` and the built shared, mapped and exposed files next to your app's own output. Serve that folder; Orchestrator 5, once released, loads it from `remoteEntry.json`.

If the build fails with `bare import(s) cannot be resolved from remoteEntry.json`, your code imports something the config doesn't publish. The error names the import and the built file that imports it; see [The bare-import check](publishing.md#bare-import-check).

## Next steps

- [federation.config](configuration.md) — every field on `withNativeFederation`.
- [Sharing Dependencies](sharing.md) — narrow, skip and tune shared packages.
- [Sharing Monorepo Libraries](shared-mappings.md) — share libraries from your tsconfig `paths`.
- [Build Adapters](build-adapters.md) — implement `NFBuildAdapter` for a bundler.
