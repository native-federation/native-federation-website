# Angular Config

> What @angular-architects/native-federation/config adds on top of the core federation.config.mjs — Angular skip list, platform inference and locale handling.

The Angular adapter re-exports the core's `withNativeFederation`, `share` and `shareAll` from a wrapper at `@angular-architects/native-federation/config`. The wrappers are thin: same options, same shape, same semantics. They only differ in the Angular-aware defaults they apply. For everything that isn't called out here, refer to the canonical [core configuration reference](../core/configuration.md).

**On this page**

- [Imports](#imports)
- [withNativeFederation differences](#what-withnativefederation-adds)
- [NG_SKIP_LIST](#ng_skip_list)
- [Building the shared config from package.json](#building-the-shared-config-from-packagejson)
- [Platform inference](#platform-inference)
- [shareAngularLocales & locale handling](#shareangularlocales--locale-handling)
- [Version-pinned share scopes](#version-pinned-share-scopes)
- [Shared mappings](#shared-mappings)
- [What the schematic generates](#what-the-schematic-generates)

## Imports

```ts
import {
  withNativeFederation,
  share,
  shareAll,
  fromPackageJson,
  shareAngularLocales,
  autoShareScope,
  mappingsFromWorkspace,
  NG_SKIP_LIST,
} from "@angular-architects/native-federation/config";
```

Everything except `mappingsFromWorkspace` is an Angular-aware wrapper; `mappingsFromWorkspace` is a plain re-export of the core builder (see [below](#shared-mappings)). Anything else (helpers, other types, advanced overrides) lives in the core — import it from `@softarc/native-federation/config` or `@softarc/native-federation/domain`.

The `FederationConfig` type is exported from this entry point too, next to the `withNativeFederation` that takes it. So are `ExternalConfig`, `SharedExternalsConfig` and `SharedMappingEntry`. Add `// @ts-check` at the top of `federation.config.mjs` to have your editor check the config against `FederationConfig`.

## What `withNativeFederation` Adds

If you didn't set `platform` explicitly, the Angular wrapper infers it from your shared dependencies (see [below](#platform-inference)). Then it calls the core's `withNativeFederation` with your config.

Everything else — `name`, `exposes`, `shared`, `sharedMappings`, `skip`, `chunks`, `features`, build modes, … — comes from the core and lives in `federation.config.mjs`. See the [core configuration reference](../core/configuration.md) for the complete schema.

## NG_SKIP_LIST

The Angular `fromPackageJson`, `share` and `shareAll` use `NG_SKIP_LIST` instead of the core's `DEFAULT_SKIP_LIST`. The list extends the core defaults with packages that should never be shared in an Angular project:

```ts
export const NG_SKIP_LIST: SkipList = [
  ...DEFAULT_SKIP_LIST,
  "@angular-architects/native-federation",
  "@angular-architects/native-federation/config",
  "@angular-architects/native-federation/internal",
  "zone.js",
  "@angular/localize",
  "@angular/localize/init",
  "@angular/localize/tools",
  /^@nx\/angular/,
  (pkg) => pkg.startsWith("@angular/") && !!pkg.match(/\/testing(\/|$)/),
  // only when the optional peer is not installed:
  (pkg) => pkg.startsWith("@angular/platform-browser/animations") && !isInstalled("@angular/animations"),
  (pkg) => /^@angular\/(router|common)\/upgrade$/.test(pkg) && !isInstalled("@angular/upgrade"),
];
```

Why these:

- **`zone.js`** patches global APIs and must run once per realm — sharing across remotes corrupts patching.
- **`@angular/localize`** entries inject globals at boot and aren't safe to load lazily.
- **`@angular/platform-browser/animations*`** and **`@angular/{router,common}/upgrade`** import an optional peer (`@angular/animations`, `@angular/upgrade`) and can't be built without it. They are skipped only when that peer isn't installed; with it installed they are shared like any other entry point.
- **`@nx/angular`** is dev-only.
- **Any `@angular/.../testing`** entry — these are not part of the runtime.

If you omit `shared`, only the core's `DEFAULT_SKIP_LIST` applies, so packages such as `zone.js` are shared.

You can pass your own skip list to `shareAll` or `share`:

```ts
shareAll(
  { singleton: true, strictVersion: true, requiredVersion: "auto" },
  { skipList: [...NG_SKIP_LIST, /^@my-org\//] },
);
```

For the broader semantics of `skip` (entry-by-entry exclusion vs. the global skip list), see [core configuration → skip](../core/configuration.md#skip).

## Building the Shared Config from package.json

The `fromPackageJson` builder derives the shared config from your `package.json` and returns a fluent builder you can refine before handing it to `withNativeFederation`:

```ts
import {
  withNativeFederation,
  fromPackageJson,
} from "@angular-architects/native-federation/config";

export default withNativeFederation({
  shared: fromPackageJson()
    .skip(["rxjs/ajax", "rxjs/fetch"])
    .override({ "large-lib": { singleton: false } }),
});
```

The base config is optional; pass one to replace the default options. See [core → `fromPackageJson`](../core/sharing.md#frompackagejson-recommended) for the default and the builder methods.

Unlike the core's `fromPackageJson`, this adapter's version pre-seeds `NG_SKIP_LIST` — the same list `shareAll` uses — so Angular-internal and localization packages are skipped out of the box and `.skip()` only lists what is specific to your app. The builder is otherwise identical. `shareAll`, `share` and `.get()` are [deprecated](../core/sharing.md#deprecated-shareall-and-share), as in the core.

## Platform Inference

Native Federation builds for either `browser` (default) or `node`. The Angular wrapper infers `platform` when you don't set it: if any shared dependency starts with `@angular/platform-server` or `@angular/ssr`, it sets `platform: 'node'`. Otherwise it stays on `browser`. A builder passed as `shared` is resolved first, so the inference sees the packages it shares.

You can always override:

```ts
export default withNativeFederation({
  name: 'mfe1',
  platform: 'node',  // ← explicit wins
  shared: { ... },
});
```

## shareAngularLocales & Locale Handling

Angular ships per-locale data as separate files under `@angular/common/locales`. With `features.ignoreUnusedDeps` on (the default), the locales you import are shared without extra configuration. If you can't use it, list them with `shareAngularLocales`. See [Localization](localization.md) for both, including the `pool` and `build` options.

## Version-Pinned Share Scopes

A `shareScope` isolates shared dependencies into a named bucket, so packages are only shared between remotes that use the same scope. The `autoShareScope` helper derives that name from a dependency's declared version, letting you pin sharing to a version line without hardcoding the number:

```ts
import {
  withNativeFederation,
  shareAll,
  autoShareScope,
} from "@angular-architects/native-federation/config";

export default withNativeFederation({
  // Only share with remotes built against the same Angular minor, e.g. "ng21.1"
  shareScope: autoShareScope(),

  shared: {
    ...shareAll({
      singleton: true,
      strictVersion: true,
      requiredVersion: "auto",
    }),
  },
});
```

`autoShareScope(opts?)` reads the version from `dependencies`, `devDependencies` or `peerDependencies` in your `package.json` and returns a scope string. It accepts:

| Option        | Type                            | Default           | Description                                 |
| ------------- | ------------------------------- | ----------------- | ------------------------------------------- |
| `level`       | `'major' \| 'minor' \| 'patch'` | `'minor'`         | Granularity of the generated scope.         |
| `dependency`  | `string`                        | `'@angular/core'` | The package whose version drives the scope. |
| `prefix`      | `string`                        | `'ng'`            | Prepended to the generated name.            |
| `projectPath` | `string`                        | workspace root | Where to start looking for `package.json`. A relative path is resolved against the workspace root. |

The `level` controls the granularity of the generated scope (given `@angular/core` is `21.1.4`):

| `level`   | Result               |
| --------- | -------------------- |
| `'major'` | `"ng21"`             |
| `'minor'` | `"ng21.1"` (default) |
| `'patch'` | `"ng21.1.4"`         |

You can also point it at another package or set a per-dependency scope:

```ts
export default withNativeFederation({
  shareScope: autoShareScope({ level: "patch" }),

  shared: {
    // Override the scope for a single package
    rxjs: {
      singleton: true,
      shareScope: autoShareScope({ dependency: "rxjs" }),
    },
  },
});
```

`autoShareScope` throws if the dependency isn't declared, or if the declared version lacks enough segments for the requested `level`.

## Shared Mappings

Workspace libraries mapped in `compilerOptions.paths` are shared via `sharedMappings`, exactly as in the core. The adapter re-exports the core's `mappingsFromWorkspace` builder, so a config file can reach it without depending on `@softarc/native-federation` directly:

```ts
import {
  withNativeFederation,
  mappingsFromWorkspace,
} from "@angular-architects/native-federation/config";

export default withNativeFederation({
  sharedMappings: mappingsFromWorkspace({
    singleton: true,
    strictVersion: true,
  })
    .only(["@my-org/ui/*", "@my-org/auth-lib"])
    .patch(["@my-org/ui/*"], { singleton: false }),
});
```

See [core configuration → sharedMappings](../core/configuration.md#sharedmappings) for the builder methods, the array form, [declaring mapping packages](../core/configuration.md#declaring-mapping-packages), which `ExternalConfig` properties a mapping honours, how `includeSecondaries: { keepAll: true, resolveGlob: true }` keeps mappings nothing imports, and why only barrel imports can be shared as a mapped path.

## What the Schematic Generates

For reference, this is the `federation.config.mjs` that `ng add` emits for a remote on v4:

```ts
import {
  withNativeFederation,
  fromPackageJson,
} from "@angular-architects/native-federation/config";

export default withNativeFederation({
  name: "mfe1",

  exposes: {
    "./Component": "./projects/mfe1/src/app/app.component.ts",
  },

  //shareScope: autoShareScope({level: 'minor'}),

  shared: fromPackageJson()
    .patch(["@angular/*"], { includeSecondaries: { keepAll: true } }),

  //sharedMappings: mappingsFromWorkspace({ singleton: true }).filter(['@my-org/*']).get(),

  skip: ["rxjs/ajax", "rxjs/fetch", "rxjs/testing", "rxjs/webSocket"],

  // Please read our docs about configuring native federation:
  // https://native-federation.com/docs/v4/angular-adapter/configuration/

  features: {
    denseChunking: true,
    denseExternals: true,
    strictImports: false,
  },
});
```

Notable defaults: `fromPackageJson()` without a base config shares every dependency as a strict singleton (`singleton`, `strictVersion`, `requiredVersion: 'auto'`) with `build: 'package'` for the per-package build mode (each external gets its own meta file — see [build modes](../core/configuration.md#build-modes-on-a-shared-entry)), `includeSecondaries.keepAll` patched onto every `@angular/*` package (see [below](#why-keepall-for-angularcore)), `denseChunking: true` to compress the `remoteEntry.json`, and [`denseExternals: true`](../core/configuration.md#feature-flags) so each package's entry points travel as one entry. `.patch()` merges into the entries `fromPackageJson` already built, so every Angular package keeps the base options and its installed version. [`strictImports`](../core/configuration.md#unresolvable-bare-imports) is spelled out as `false`; flip it to fail the build on an import nothing resolves. Older generated configs pass those options explicitly or spread `shareAll(...)` with an `overrides` entry; the resolved config is the same.

### Why `keepAll` for `@angular/core`?

With `ignoreUnusedDeps` on, the core only shares the secondary entry points (e.g. `@angular/core/rxjs-interop`) that this remote actually imports. That's fine for most packages but costly for Angular: the orchestrator serves each package from [one build](../orchestrator/version-resolver.md#one-build-per-package), so a remote that imports a secondary the serving build omitted runs its own copy of that package — a second Angular instance, which fails with `NG0203` when its components render inside the host's tree. `includeSecondaries: { keepAll: true }` makes every build publish the same Angular entry points, so they can all share one.

The builder warns when `denseExternals` is off or an `@angular/*` package is shared without `keepAll`; the template above avoids both.

## Related

- [Core: federation.config.mjs reference](../core/configuration.md) — the canonical source for every option.
- [Core: Sharing Dependencies](../core/sharing.md) — share, shareAll, secondary entry points, the downsides of sharing.
- [Localization](localization.md) — locale data in detail.
