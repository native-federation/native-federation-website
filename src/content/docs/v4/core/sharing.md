# Sharing Dependencies

> How to share dependencies with Native Federation — fromPackageJson, the deprecated shareAll, secondary entry points, code-splitting, preloading and the build mode.

Shared dependencies are the mechanism that lets hosts and remotes load the same library once and reuse it at runtime. This page covers the `fromPackageJson` builder, the deprecated `shareAll` helper and the options that govern each shared entry.

## `fromPackageJson` (recommended)

`fromPackageJson` is the recommended way to share your dependencies. It shares **all** dependencies found in your `package.json` and returns a small fluent builder so you can fine-tune the result. Called without arguments, it shares every dependency as a strict singleton, each in a bundle of its own:

```js
import {
  withNativeFederation,
  fromPackageJson,
} from "@softarc/native-federation/config";

export default withNativeFederation({
  name: "host",
  // = { singleton: true, strictVersion: true, requiredVersion: 'auto', build: 'package' } for every dependency
  shared: fromPackageJson(),
});
```

Pass a base config to apply other options to every shared dependency. It **replaces** the default above rather than merging into it, so spell out every option you want:

```js
shared: fromPackageJson({
  singleton: true,
  strictVersion: true,
  requiredVersion: "auto",
  includeSecondaries: false,
}),
```

> **Note:** If you omit the `shared` property entirely, Native Federation shares every dependency with `singleton`, `strictVersion` and `requiredVersion: 'auto'`, all in the combined shared bundle (no `build: 'package'`).

The builder offers four chainable methods, each of which returns the builder so you can combine them:

- **`.only(patterns)`** — share only the `package.json` dependencies matching these patterns (e.g. `['@angular/*', 'rxjs']`). Repeated calls add to the selection; omit it to share every dependency. Packages added through `.override(...)` are unaffected, and patching a package `.only()` excluded is ignored with a warning. `.filter()` is the same method under its older name, and is deprecated.
- **`.skip(externals)`** — exclude packages from sharing (added on top of the [default skip list](configuration.md#the-default-skip-list)).
- **`.override(externals)`** — replace the configuration for specific packages entirely. Use this when a package needs a completely different set of options. An override configures only the package of exactly that name: overriding `react` leaves `react-dom` on the base config.
- **`.patch(patterns, cfg)`** — merge a partial configuration onto the shared packages matching these patterns (e.g. `['@angular/*']`), keeping the base options for everything you don't touch. Patterns match `package.json` dependency names, so a secondary entry point takes its package's patch and can't be patched on its own. Patches merge in call order.

```js
import {
  withNativeFederation,
  fromPackageJson,
} from "@softarc/native-federation/config";

export default withNativeFederation({
  name: "host",
  shared: fromPackageJson({
    singleton: true,
    strictVersion: true,
    requiredVersion: "auto",
  })
    // Don't share these dependencies at all
    .skip(["my-lib", "some-dev-only-lib"])
    // Give a package a completely different configuration
    .override({
      "package-a/themes/xyz": {
        singleton: true,
        strictVersion: true,
        requiredVersion: "auto",
        includeSecondaries: { skip: "@package-a/themes/xyz/*" },
        build: "package",
      },
    })
    // Tweak a few options on specific packages while keeping the base config
    .patch(["package-b"], {
      singleton: false,
      includeSecondaries: { skip: "package-b/icons/*" },
      build: "package",
    }),
});
```

Pass the builder itself to `shared`; `withNativeFederation` resolves it for you. Its `.get()` is deprecated: put extra packages in `.override()` instead of spreading the resolved object.

By default the `package.json` is looked up from the build's `packageJson` option, or else from the workspace root, walking up. You can point at a different one by passing its path as the second argument: `fromPackageJson(baseCfg, projectPath)`. A relative `projectPath` is resolved against the [`workspaceRoot`](build-process.md#the-federationoptions-object), not the directory the build starts in; the same holds for `shareAll` and `share`.

## Alternative: the `shareAll` helper

> **Deprecated:** Pass `fromPackageJson(cfg)` as `shared` instead: `.skip()` replaces its `skipList` and `.override()` its `overrides`.

`shareAll` is the older, object-spread style alternative to `fromPackageJson`. It also shares _every_ production dependency declared in your `package.json`, but instead of a fluent builder it returns a plain object that you spread into `shared`. Pass a single options object — these options are applied to every discovered dependency:

```js
import {
  withNativeFederation,
  shareAll,
} from "@softarc/native-federation/config";

export default withNativeFederation({
  name: "host",
  shared: {
    ...shareAll({
      singleton: true,
      strictVersion: true,
      requiredVersion: "auto",
      includeSecondaries: false,
    }),
  },
});
```

### Per-Package Overrides

`shareAll` accepts an `overrides` option to deviate from the defaults for specific packages:

```js
...shareAll(
  { singleton: true, strictVersion: true, requiredVersion: 'auto' },
  {
    overrides: {
      'package-a/themes/xyz': {
        singleton: true,
        strictVersion: true,
        requiredVersion: 'auto',
        includeSecondaries: { skip: '@package-a/themes/xyz/*' },
        build: 'package',
      },
      'package-b': {
        singleton: false,
        strictVersion: true,
        requiredVersion: 'auto',
        includeSecondaries: { skip: 'package-b/icons/*' },
        build: 'package',
      },
    },
  }
)
```

## Hand-picking packages

To share a hand-picked set of dependencies, select them with `.only()` and give a package a configuration of its own with `.override()`. Each override is a complete config:

```js
shared: fromPackageJson({ singleton: true, strictVersion: true, requiredVersion: "auto" })
  .only(["package-a", "package-b"])
  .override({
    "package-a": {
      singleton: true,
      strictVersion: true,
      requiredVersion: "auto",
      includeSecondaries: true,
    },
  }),
```

This replaces the `share` helper, which is deprecated.

## Per-Package Options

The examples below patch one package onto the base options every dependency gets; `base` stands for `{ singleton: true, strictVersion: true, requiredVersion: "auto" }`.

| Option               | Type                                           | Default        | Description                                                                                                                                                                                                                                                                                                 |
| -------------------- | ---------------------------------------------- | -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `singleton`          | `boolean`                                      | `false`        | Share one copy between all remotes that accept its version. A remote with `strictVersion: true` whose range rejects it still loads its own copy. Required for libraries with internal state (Angular, React, zone.js, …).                                                                                                                                                                       |
| `strictVersion`      | `boolean`                                      | `false`        | What to do when the shared version is outside this remote's `requiredVersion`. `true`: the remote loads its own copy, so the page has two instances. `false`: the remote uses the shared version anyway, and breaks if it needs something that version lacks. Outside a [pool](../orchestrator/pooling.md), nothing is logged when the page starts. To reject instead, set `strictVersion: true` and turn on the host's `strict.strictExternalCompatibility`.                                                                                                                                                                                                                               |
| `requiredVersion`    | `string \| 'auto' \| { version?, range? }`      | `'auto'`       | The required semver range. `'auto'` reads the actual version from the closest `package.json`; the object form also [picks the range that is emitted](#choosing-the-emitted-range).                                                                                                                          |
| `version`            | `string`                                       | inferred       | The version that is being shared. Usually inferred from `package.json`.                                                                                                                                                                                                                                     |
| `includeSecondaries` | `boolean \| { skip?, resolveGlob?, keepAll? }` | `true`         | Also share the package's secondary entry points. See below.                                                                                                                                                                                                                                                 |
| `platform`           | `'browser' \| 'node'`                          | config default | Target platform for this shared bundle.                                                                                                                                                                                                                                                                     |
| `build`              | `'default' \| 'separate' \| 'package' \| 'pool'` | `'default'`    | How the shared external is bundled. `'default'` groups all `default` shared externals into one build step. `'separate'` builds the entry on its own. `'package'` builds the entry plus its secondaries as an isolated package bundle — required when you want per-package `chunks` settings to take effect. `'pool'` builds every package with the same `pool` label in one bundle. See [Build modes](configuration.md#build-modes-on-a-shared-entry). `fromPackageJson()` without a base config sets `'package'`. |
| `chunks`             | `boolean`                                      | config default | Enable or disable code-splitting for this specific package. Only applies with `build: 'separate'`, `'package'` or `'pool'`.                                                                                                                                                                               |
| `shareScope`         | `string`                                       | config default | Optional share-scope override for this package.                                                                                                                                                                                                                                                             |
| `pool`               | `string`                                       | –              | Optional resource-pool label for this shared external. Passed through to `remoteEntry.json` and consumed by the orchestrator's [pooling](../orchestrator/pooling.md). On its own it leaves bundling unchanged; together with `build: 'pool'` the members are built in one bundle.                                                       |
| `preload`            | `boolean`                                      | `false`        | Ask the runtime to fetch the package, with every chunk of its bundle, as soon as the import map is in place. See [Preloading a shared package](#preloading-a-shared-package).                                                                                                                 |

### `requiredVersion: 'auto'`

With `'auto'`, the helper looks up the version in the closest `package.json`. This helps resolve unmet peer dependencies and is the recommended default.

When the declared value isn't a semver range — `catalog:`, `workspace:*`, `npm:…`, `file:…` or a dist-tag like `latest` — the emitted range is `~` on the installed version, floored to its minor: `17.3.5` becomes `~17.3.0`, and a prerelease keeps its tag (`~18.0.0-rc.1`). With nothing installed, or an installed `package.json` without a valid `version`, the declared value is published as written, so give a workspace package referenced with `workspace:*` a `version`. A tarball or `file:` library at 1.0.0 and 1.1.0 therefore loads twice. `requiredVersion: { range: '^' }` shares it, unless the host ships an older version.

### Choosing the emitted range

A detected range is emitted exactly as your `package.json` spells it — `^1.2.3` stays `^1.2.3` (a declared value that isn't a range [becomes `~` on the installed version](#requiredversion-auto)). Passing an object instead lets you pick the format:

```js
shared: fromPackageJson(base).patch(["@my-org/lib"], { requiredVersion: { range: "^" } }),
```

| `range`   | `1.2.3` becomes |
| --------- | --------------- |
| `'exact'` | `1.2.3`         |
| `'^'`     | `^1.2.3`        |
| `'~'`     | `~1.2.3`        |
| `'minor'` | `^1.2.3`        |
| `'patch'` | `~1.2.3`        |

Any prefix already on the detected version is replaced, and a prerelease tag is kept (`2.0.0-next.1` becomes `^2.0.0-next.1`). A multi-comparator range such as `>=1.0.0 <2.0.0` has no single prefix to rewrite, so it is passed through untouched.

For a declared value that isn't a range, `range` is applied to the installed version. Set `version` alongside `range` to format a version of your own instead of the detected one. `version: 'auto'` means "look the version up", so in a package's config it takes precedence over a `version` set next to it and falls back to the `package.json` lookup — which fails if the package is not declared there.

## Secondary Entry Points

Many packages expose more than one entry point (e.g. `@angular/common` also ships `@angular/common/http`, `@angular/common/testing`, …). `includeSecondaries` controls how they are handled.

### `true` — include all secondaries

Every directory under the package that contains a `package.json` or that is listed in `exports` becomes its own shared entry:

```js
shared: fromPackageJson(base).patch(["@angular/common"], { includeSecondaries: true }),
```

### `{ skip: ... }` — include but filter

```js
shared: fromPackageJson(base).patch(["@angular/common"], {
  includeSecondaries: { skip: ["@angular/common/http/testing"] },
}),
```

### `{ resolveGlob: true }` — expand glob exports

Some packages declare wildcard exports in their `package.json` — for example RxJS exposes `./internal/*`. By default, the share helpers only emit a bundle for _exact_ entry points, so an import like `rxjs/internal/observable/of` crashes at runtime (the import map only resolves exact matches, never glob paths). You can opt in to glob resolution:

```js
shared: fromPackageJson(base).patch(["rxjs"], { includeSecondaries: { resolveGlob: true } }),
```

The helper walks the glob and produces a shared bundle for every file it matches — that's _every_ valid file under the glob, recursively. For RxJS this can easily add 300+ entries to `remoteEntry.json`. **Only use `resolveGlob` together with the `ignoreUnusedDeps` feature flag** so the builder prunes anything the entry points don't actually import. You can also narrow the scope yourself with `skip`, which accepts wildcards:

```js
includeSecondaries: {
  resolveGlob: true,
  skip: ['rxjs/internal/testing/*'],
}
```

> **Note:** **Why this happens.** Native Federation treats a shared package as an opaque external for your app bundler. The app bundler sees `rxjs/internal/observable/of`, marks it external, and hands the exact specifier to the import map at runtime. The import map has no wildcard semantics, so unless the exact specifier is listed, the browser throws a module-not-found error. `resolveGlob` fixes this by pre-materializing every match into `remoteEntry.json`.

### `{ keepAll: true }` — opt out of unused-dep removal

When `ignoreUnusedDeps` is active and you want _all_ secondaries of a package to survive — to guarantee a single, consistent version across every remote — use `keepAll`:

```js
shared: fromPackageJson(base).patch(["@angular/core"], { includeSecondaries: { keepAll: true } }),
```

`keepAll` is read per **package family** rather than per entry point: every entry point of `@angular/core` is published as long as _something_ still reaches `@angular/core`, while a family nothing imports at all is pruned anyway. That is what keeps the flag meaningful when it is applied to every package at once — it exempts the secondaries from reachability, not the package itself. For a package without secondaries the family is the package, so the flag is a no-op there. To publish everything unconditionally, turn [`ignoreUnusedDeps`](configuration.md#feature-flags) off instead — wildcard `sharedMappings` then still need [`resolveGlob: true`](configuration.md#keeping-mappings-that-nothing-imports).

> **Note:** A [shared mapping](configuration.md#keeping-mappings-that-nothing-imports) reads the same flag more strongly — there it exempts the mapping from reachability entirely, and a bare `includeSecondaries: true` means the same thing.

See [Downsides of treeshaking shared packages](#downsides-of-treeshaking-shared-packages) below for the scenario this protects against.

## Skipping Dependencies

> **Note:** **"Skip" is not the same as "don't load".** A skipped package is _not_ excluded from the micro-frontend — otherwise the app couldn't run on its own. Skip only prevents the package from being _extracted into a shared bundle_. The package itself is still inlined into the micro-frontend or its shared externals.

Use the top-level `skip` option to opt out of sharing specific entries — including mapped paths from your `tsconfig`:

```js
export default withNativeFederation({
  skip: [
    "rxjs/ajax",
    "rxjs/fetch",
    "rxjs/testing",
    "rxjs/webSocket",
    /^@org\/internal-/,
  ],
  shared: fromPackageJson({
    singleton: true,
    strictVersion: true,
    requiredVersion: "auto",
  }),
});
```

Entries accept three forms — matched against the full package name including any secondary entry point:

- `string` — exact match (e.g. `'rxjs/testing'` skips only that secondary; to skip an entire package and its secondaries use a function or regexp).
- `RegExp` — tested with `.test(name)`.
- `(name: string) => boolean` — a predicate, useful for prefix matches like `(pkg) => pkg.startsWith('@angular/cdk')`.

The skip list you provide is merged with [`DEFAULT_SKIP_LIST`](configuration.md#the-default-skip-list), which already excludes the Native Federation packages themselves, `es-module-shims`, `tslib/` and everything under `@types/`.

## Pseudo-treeshaking via deep imports

Once a dependency is _shared_, the bundler can no longer tree-shake it: the shared bundle has to contain every symbol that _any_ consumer might ever import at runtime. For a library like RxJS that's a lot of bytes when all you actually use is `of`.

A pragmatic workaround is to share only the specific deep entry point you use — the rest of the library never enters a shared bundle and stays local to the micro-frontend, where it _can_ be tree-shaken:

```js
// app code
import { of } from "rxjs/internal/observable/of";
```

Pair this with `includeSecondaries: { resolveGlob: true }` and `ignoreUnusedDeps: true` so only the deep entries you actually touch make it into `remoteEntry.json`. The rule of thumb: measure before committing. If only one remote imports a couple of symbols, sharing the package at all may cost more than it saves.

## Downsides of treeshaking shared packages

`ignoreUnusedDeps` is enabled by default and almost always the right choice — but there is a failure mode to be aware of, especially for core framework libraries.

Imagine two remotes, each sharing `@angular/core`: `mfe1` on `21.0.2` and `mfe2` on `21.0.1`. The orchestrator picks `mfe1`'s build to serve `@angular/core`. But if `mfe1` never imports `@angular/core/rxjs-interop`, that secondary is pruned from its `remoteEntry.json`, while `mfe2` does import it. The orchestrator never serves one package from two builds, so `mfe2` runs the whole of `@angular/core` from its own build — coherent, but a second Angular instance on the page, and an extra download. Rendering `mfe2`'s components inside the host's tree then fails with `NG0203` (see [One build per package](../orchestrator/version-resolver.md#one-build-per-package)).

Use `keepAll: true` on such packages to publish _all_ their secondaries, regardless of which ones the entry points touch:

```js
shared: fromPackageJson(base).patch(["@angular/core"], { includeSecondaries: { keepAll: true } }),
```

The package itself still has to be reached from an entry point — `keepAll` covers the spread across a package's entry points, and [`ignoreUnusedDeps: false`](configuration.md#feature-flags) covers a package nothing imports at all.

As a rule of thumb, opt into `keepAll` for tightly-coupled framework packages (Angular, React ecosystems, your own design system) and leave it off for utility libraries where secondaries are genuinely independent.

## Code-Splitting

By default, large shared libraries are split into chunks that load on demand. Control this at two levels:

### Global

```js
export default withNativeFederation({
  chunks: false, // disable code-splitting for every shared entry
  shared: fromPackageJson({
    singleton: true,
    strictVersion: true,
    requiredVersion: "auto",
  }),
});
```

### Per-Package

```js
export default withNativeFederation({
  shared: fromPackageJson({ singleton: true, strictVersion: true, requiredVersion: "auto" })
    .patch(["large-lib"], {
      chunks: false,
      build: "package", // required for per-package chunk settings to take effect
    }),
});
```

> **Note:** Per-package `chunks` settings are only honored when `build` is set to `'package'` (or `'separate'` or `'pool'`). `'default'` externals share one build step that uses the top-level `chunks`, so a different value on one of them logs a warning and is dropped. Shared mappings take `chunks` as well — see [Mapping bundles](configuration.md#mapping-bundles).

### Dense Chunking

Enable `features.denseChunking` to group chunks by bundle name in `remoteEntry.json`. Each shared entry then references its chunk bundle by name rather than listing every chunk individually, producing a smaller and more cache-friendly manifest:

```js
features: {
  denseChunking: true;
}
```

### Dense Externals

The `denseExternals` feature flag reshapes the `shared` array in `remoteEntry.json` so that all entrypoints of a shared external — its primary import plus every secondary and shared mapping — are grouped under a single object:

```js
features: {
  denseExternals: true;
}
```

When enabled, instead of one flat entry per entrypoint, each package becomes one object whose `entries` map keys the full import name to its output file (e.g. `{ "@angular/common": "…", "@angular/common/http": "…" }`). Entrypoints are grouped only when all their metadata matches — everything except the output file and the `dev` hint, so `singleton`, `strictVersion`, `requiredVersion`, `version`, `shareScope`, `pool` and `bundle` included. `importmap.json` is unaffected.

> **Note:** The array is uniformly dense — bundler chunks (`@nf-internal/chunk-…`) are emitted in the same `entries` shape, so a consumer only has to handle one entry shape. A chunk is never grouped with anything: it gets its own single-key `entries` map.

The flag is opt-in and fully backward compatible: the runtime auto-detects each entry by shape, so both old and new `remoteEntry.json` load. It is orthogonal to `denseChunking` — the two can be combined. See [Build Artifacts](artifacts.md#dense-externals) for the resulting `remoteEntry.json` shape.

## Preloading a shared package

A browser finds a module's imports only after it has fetched it, so a heavy package can arrive late in a chain of requests. Mark a package that what the remote exposes always needs with `preload: true`, and the orchestrator [fetches it](../orchestrator/configuration.md#preloading) as soon as the import map is in place, before anything imports it:

```js
shared: fromPackageJson(base).patch(["@my-org/charts"], { preload: true, build: "package" }),
```

Once one entry point of a package sets it, every entry point of that package does. The package brings every chunk of the bundle it is built in, which has two costs the build warns about:

- In the combined shared bundle (`build: 'default'`) or a [pool bundle](configuration.md#building-a-pool-in-one-bundle) that is the chunks of every package in it, so give a preloaded package `build: 'package'`.
- Without [`features.denseChunking`](#dense-chunking) there is no list per bundle, so only its entry files are preloaded.

A bundle's list also holds the chunks the package loads lazily, so a library that splits languages, themes or diagrams into lazy chunks preloads all of them.

## Which file a shared entry point bundles

Core picks the file for each shared entry point the way Node and your bundler resolve the import, from the package's `exports`:

- An exact `exports` key beats a pattern. Among patterns, the longest text before the `*` wins, and a pattern may have text after it (`"./*.js"`).
- An `exports` that is a string, an array or a conditions object without `.` keys is the package root's entry.
- Inside the matched target an ESM condition (`import`, `module`, …) wins, then `default`. A browser entry never takes the `node` condition, and a `platform: 'node'` entry never takes `browser`. A browser entry does not use the `browser` condition either when the package also has `default`; if that bundles the wrong file, the esbuild adapter can swap it with [`fileReplacements`](../adapters/esbuild/configuration.md).
- An entry point the package maps to `null` isn't shared. The build warns that the package's `exports` blocks it; remove it from `shared` or [skip](#skipping-dependencies) it.

Without a matching `exports` key, core falls back to `module`, then `main` and the usual `index` files.

With [`ignoreUnusedDeps`](configuration.md#feature-flags), the scan for used dependencies follows each package where the copy that runs is installed: a shared package from the workspace root, any other package from the folder of the package that imports it. Under an isolated install (pnpm), shared packages reached only through a dependency of a dependency are kept.

## CommonJS externals

The `synthesizeCjsExports` feature flag (**on by default**) makes named imports work for shared dependencies that are still CommonJS.

The problem it solves is the module boundary. A shared external is bundled to ESM and handed to the browser through the import map. When the package's entry point is CJS, the bundler can only see a single default export, so `import { debounce } from 'lodash'` resolves to nothing at runtime even though the property exists on the object.

With the flag on, the core detects a CommonJS entry point, loads it during the build, and generates a small ESM entry that re-exports the names the module actually has. The result is a shared bundle with real named exports, so `import { debounce } from 'lodash'` works.

ESM packages are left untouched, and detection is deliberately conservative: extension, the nearest `package.json` `type` and finally the source itself all have to point at CommonJS before a package is wrapped.

If the package can't be loaded at build time, the external stays default-only and the build warns:

```
[native-federation] Could not enumerate named exports of "…" at build time (…);
falling back to default-only. Named imports from this package may fail across the
module boundary.
```

Setting the flag to `false` skips the pass entirely:

```js
features: {
  synthesizeCjsExports: false,
}
```

> **Deprecated:** The flag itself is deprecated: leave it out. If you set it to `false`, check that your packages build with it on.

## Shared mappings

Monorepo-internal libraries mapped through your `tsconfig` `paths` are shared too, and they accept per-mapping configuration with the same vocabulary as this page: `singleton`, `strictVersion`, `requiredVersion`, `version`, `shareScope`, `pool` and `includeSecondaries`.

```js
sharedMappings: [
  '@my-org/auth-lib',
  [['@my-org/ui/*'], { singleton: false }],
],
```

`requiredVersion` takes the same [object form](#choosing-the-emitted-range) as a shared package, so a mapping can follow its library's version and still choose the range:

```js
sharedMappings: [[['@my-org/ui/*'], { requiredVersion: { range: '^' } }]],
```

A mapped path defaults to `~<version>`, which keeps a remote off a version it wasn't built against; that default also holds for an object that names no `range`. The price is a second instance: if remotes deploy separately, a minor bump, or any bump above the version the host ships, gives the bumped remote or its neighbours their own copy. Redeploy every app that shares a stateful library together, or set `strictVersion: false` to always keep one copy, possibly an older one. An older copy breaks a remote that imports a newer export. The `~` default is the one place mappings differ from a shared package.

Give a mapping an npm-style name (`package` or `@company/package`, lowercase); any other name warns, unless a [declared mapping package](configuration.md#declaring-mapping-packages) covers it. Mapped paths are read from the tsconfig the build compiles with — see [sharedMappings](configuration.md#sharedmappings).

A mapping also honours `build`: by default every mapping lands in one bundle, and `build: 'separate'` or `build: 'package'` gives it a bundle of its own, and `chunks` applies to the bundle the mapping lands in (see [Mapping bundles](configuration.md#mapping-bundles)). A mapping's package comes from its name unless you [declare the packages](configuration.md#declaring-mapping-packages) yourself. See [sharedMappings](configuration.md#sharedmappings) for the builder (`mappingsFromWorkspace`), the `keepAll` / `resolveGlob` interaction with `ignoreUnusedDeps`, and the barrel-import rule.
