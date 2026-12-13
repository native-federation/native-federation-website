# API Reference

> The public API of @softarc/native-federation v5 — exports from the main, /config, /domain, /typescript and /internal entry points.

`@softarc/native-federation` has several entry points. The main entry is the build API; `/config` is what a `federation.config` imports; `/domain` holds the TypeScript contracts; `/typescript` holds the TypeScript providers; `/internal` and `/internal/browser` hold utilities for adapter authors.

## `@softarc/native-federation`

The build API.

| Export | Kind | Summary |
| --- | --- | --- |
| `federationBuilder` | object | `init`, `build`, `close` and `createMappingImportResolver`, with the `bareImports`, `config`, `options`, `federationInfo`, `outputFiles`, `inputs` and `adapterData` accessors. `init` resolves to the builder. See [Build Process](build-process.md). |
| `setBuildAdapter(adapter)` | function | Registers a build adapter; throws without `sharedCacheKey`. `federationBuilder.init` calls it for you. |
| `normalizeFederationOptions(options, adapter?)` | function | Loads and normalizes the federation config and options, returning both. `adapter.externals` joins `config.externals`. |
| `getBareImports(config)` | function | The names a bundler leaves bare, from a normalized config. |
| `buildForFederation(config, options, bareImports, signal?)` | function | A full build: shared, mapping and exposed bundles, then `remoteEntry.json` and the import map. |
| `rebuildForFederation(config, options, bareImports, modifiedFiles, signal?)` | function | A rebuild. `federationBuilder.build` calls it after the first full build. |
| `toChunkImport(fileName, prefix?)` | function | The bare import name of a chunk file. |
| `CHUNK_PREFIX` | const | `'@nf-internal'`, the default chunk import prefix. |
| `bundleExposedAndMappings`, `writeFederationInfo` | function | Deprecated steps of `buildForFederation`; removed before 5.0.0. |
| `FederationBuilder`, `BuildHelperParams` | type | The builder's type and `init`'s argument. |

The main entry also re-exports every type from `/domain`.

## `@softarc/native-federation/config`

What a `federation.config` imports.

| Export | Kind | Summary |
| --- | --- | --- |
| `withNativeFederation(config)` | function | Checks the config and fills in the defaults. See [Configuration](configuration.md). |
| `fromPackageJson(from, base?)` | function | Shares the dependencies of these `package.json` files, relative to the workspace root. Returns a builder with `.only`, `.skip`, `.patch`, `.override` and `.custom`. See [Sharing Dependencies](sharing.md). |
| `fromTsConfig(from, base?)` | function | Shares the libraries a tsconfig's `paths` map. Returns a builder with `.only`, `.skip`, `.patch` and `.package`. See [Sharing Monorepo Libraries](shared-mappings.md). |
| `shareAll`, `share`, `mappingsFromWorkspace` | function | Removed; each throws with its replacement and a [migration](../migration.md) link. |
| `setInferVersion(fn)` | function | Deprecated no-op. |
| `FederationConfig`, `DependencyConfig`, `RequiredVersionOptions`, `CustomDependencyConfig`, `PackagesConfig`, `SharedDependenciesConfig`, `MappingPackageConfig`, `SharedMappingsConfig`, `ConfigBuilder`, `PackageJsonDependenciesBuilder`, `TsConfigMappingsBuilder` | type | The config types. |

## `@softarc/native-federation/domain`

TypeScript contracts, for adapter authors and type-level integrations.

- **Config:** `FederationConfig`, `DependencyConfig`, `RequiredVersionOptions`, `CustomDependencyConfig`, `PackagesConfig`, `SharedDependenciesConfig`, `MappingPackageConfig`, `SharedMappingsConfig`, `ChunkNames`, and the builder types `ConfigBuilder`, `PackageJsonDependenciesBuilder`, `TsConfigMappingsBuilder`.
- **Adapter:** `NFAdapterOptions`, `NormalizedFederationOptions`, `NFBuildAdapter`, `NFBundleOptions`, `NFBundleResult`, `NFBundleOutput`, `NFBundleKind`, `EntryPoint`, `SharedCacheKey`, `MappingImportResolver`. See [Build Adapters](build-adapters.md).
- **Providers:** `ModuleNavigator`, `ModuleAnalysis`, `AnalysisSession`, `ImportEdge`, `AliasMap`, `BindingId`, `ProviderContext`, `ResolveScope`, `Resolve`, for a provider other than the TypeScript one. These are frozen from 5.0.0; a prerelease may still change them.
- **Output:** `FederationInfo`, `SharedInfo`, `DenseSharedInfo`, `ExposesInfo`, `ChunkInfo`, `ChunkMap`, `IntegrityMap`, `OutputFile`. See [Build Artifacts](artifacts.md).
- **Other:** `FederationCache`, `BuildNotificationOptions`, `BuildNotificationType`.
- **Deprecated aliases:** `FederationOptions` (= `NFAdapterOptions`), `NFBuildAdapterOptions` (= `NFBundleOptions`), `NFBuildAdapterResult` (= `NFBundleOutput`), `MappingConfigInput`, `SharedMappingEntry`, and `NFBuildAdapterContext`, `ArtifactInfo`, `FederationManifest`.

## `@softarc/native-federation/typescript`

The TypeScript providers an adapter passes to `init`. This entry point loads `typescript`; the others don't.

| Export | Summary |
| --- | --- |
| `typescriptNavigator` | Reads tsconfig `paths` and walks imports. Pass it as `NFAdapterOptions.navigator`. |
| `typescriptAnalysis` | Reads the exports of mapped libraries. Pass it as `NFAdapterOptions.analysis`. |

## `@softarc/native-federation/internal`

Utilities for adapter authors. They may change between minor versions, so pin core with `~` when you import from here.

- `logger` and `setLogLevel(level)`; `setLogLevel('verbose')` turns on debug output.
- `AbortedError`, `RebuildQueue`.
- The watcher: the `NfFileWatcher` contract, `createNfWatcher`, `syncNfFileWatcher`, `WatchPort` and `WatchHandle`, and `linkedSharedDirs(config)` / `sharedMappingDirs(config)` for what to watch. See [What to watch](build-process.md#watching).
- `matchesName(specifier, name)`, the rule core reads `bareImports` and `externals` by, for a bundler whose own matching differs.
- `collectOutputFiles(federationCache)`, the list behind `fb.outputFiles`.
- `getDefaultCachePath`, `toDiskCase(path)`, `isUnderDir`, `isUnderAnyDir`, and the deprecated `hashFile`.
- The normalized config types: `DeclaredFederationConfig`, `NormalizedFederationConfig`, `NormalizedDependencyConfig`, `NormalizedSharedDependenciesConfig`, `PathToImport`.

## `@softarc/native-federation/internal/browser`

The browser-safe subset of `/internal`, with no Node dependencies: `AbortedError` and the normalized config types. Everything here is also exported from `/internal`.

> **Note:** Application developers rarely import from this package's build API. Use an [adapter](build-adapters.md#reference-adapters) instead.
