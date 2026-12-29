# API Reference

> The public API of @softarc/native-federation v5 — exports from the main, /config, /domain and /internal entry points, and the TypeScript analyzer package.

`@softarc/native-federation` has four entry points. The main entry is the build API; `/config` is what a `federation.config` imports; `/domain` holds the TypeScript contracts; `/internal` holds utilities for adapter authors. The TypeScript analyzer is a package of its own.

## `@softarc/native-federation`

The build API.

| Export | Kind | Summary |
| --- | --- | --- |
| `federationBuilder` | object | Its `init({ options, adapter })` resolves to a `FederationBuilder`. See [Build Process](build-process.md). |
| `FederationBuilder` | type | `build`, `close` and `createMappingImportResolver`, with the `bareImports`, `config`, `options`, `federationInfo`, `outputFiles`, `inputs` and `adapterData` accessors. |
| `BuildHelperParams` | type | The argument of `init`. |

The main entry also re-exports everything from `/domain`.

## `@softarc/native-federation/config`

What a `federation.config` imports.

| Export | Kind | Summary |
| --- | --- | --- |
| `withNativeFederation(config)` | function | Checks the config and fills in the defaults. See [Configuration](configuration.md). |
| `fromPackageJson(from, base?)` | function | Shares the dependencies of these `package.json` files, relative to the workspace root. Returns a builder with `.only`, `.skip`, `.patch`, `.override` and `.custom`. See [Sharing Dependencies](sharing.md). |
| `fromTsConfig(from, base?)` | function | Shares the libraries a tsconfig's `paths` map. Returns a builder with `.only`, `.skip`, `.patch` and `.package`. See [Sharing Monorepo Libraries](shared-mappings.md). |
| `versionFromPackageJson(file?)` | function | The app's own `version`, read from this `package.json` (default: the one in the workspace root). See [Configuration](configuration.md#version). |
| `shareAll`, `share`, `mappingsFromWorkspace` | function | Removed; each throws with its replacement and a [migration](../migration.md) link. |

It also exports the config types listed below.

## `@softarc/native-federation/domain`

TypeScript contracts, for adapter authors and type-level integrations.

- **Config:** `FederationConfig`, `ExposeConfig`, `ChunkFilesConfig`, `DependencyConfig`, `RequiredVersionConfig`, `SecondariesConfig`, `CustomDependencyConfig`, `PackagesConfig`, `SharedDependenciesConfig`, `MappingPackageConfig`, `SharedMappingsConfig`, and the builder types `ConfigBuilder`, `PackageJsonDependenciesBuilder`, `TsConfigMappingsBuilder`. Also exported from `/config`.
- **Adapter:** `NFAdapterOptions`, `NFBuildAdapter`, `NFBundleOptions`, `NFBundleResult`, `NFBundleOutput`, `NFBundleKind`, `EntryPoint`, `SharedCacheKey`, `MappingImportResolver`. See [Build Adapters](build-adapters.md).
- **Output:** `FederationInfo`, `SharedInfo`, `ExposesInfo`, `BundleChunks`, `IntegrityMap`, `OutputFile`, and for `nf-graph.json` `ImportGraph`, `GraphFile`, `GraphBundle`, `FileImports`. See [Build Artifacts](artifacts.md).
- **Other:** `BuildNotificationType`, an enum with the messages of the [build notifications endpoint](build-process.md#build-notifications).
- **Deprecated aliases:** `FederationOptions` (use `NFAdapterOptions`), `NFBuildAdapterOptions` (use `NFBundleOptions`), `NFBuildAdapterResult` (use `NFBundleOutput`), `DenseSharedInfo` (use `SharedInfo`).

## `@softarc/native-federation/internal`

Utilities for adapter authors. They may change between minor versions, so pin core with `~` when you import from here.

| Export | Summary |
| --- | --- |
| `setLogLevel(level)`, `logger` | Core's logger; `setLogLevel('verbose')` turns on debug output. |
| `createNfWatcher(options?)`, `syncNfFileWatcher(watcher, inputs, linkedDirs?)` | Core's file watcher. See [A watch script](build-process.md#watching). |
| `linkedSharedDirs(config)`, `sharedMappingDirs(config)` | The folders to watch next to `fb.inputs`. |
| `RebuildQueue`, `AbortedError` | Runs one build at a time; the error of an aborted build. |
| `matchesName(specifier, name)` | The rule core reads `bareImports` and `externals` by. |
| `isUnderDir(file, dir)`, `isUnderAnyDir(file, dirs)`, `toDiskCase(path)`, `getDefaultCachePath(workspaceRoot)` | Path helpers. |

Types:

- **Watcher:** `NfFileWatcher`, `NfFileWatcherOptions`, `WatchPort`, `WatchHandle`, `TrackResult`.
- **Config:** `DeclaredFederationConfig` (what `withNativeFederation` returns) and `NormalizedFederationConfig` (the type of `fb.config`).
- **Analyzer**, for an analyzer other than the TypeScript one: `ModuleAnalyzer`, `AnalyzerOptions`, `AnalysisSession`, `ImportEdge`, `AliasMap`, `BindingId`, `Resolve`, `ResolveScope`.

## `@softarc/native-federation-typescript-analyzer`

| Export | Summary |
| --- | --- |
| `typescriptAnalyzer({ tsConfig? })` | Reads imports, exports and tsconfig `paths` with the TypeScript compiler. Pass the result as `NFAdapterOptions.analyzer`. See [The analyzer](build-process.md#analyzer). |

> **Note:** Application developers rarely import from this package's build API: an [adapter](build-adapters.md) does it for them. No v5 adapter is published yet, so [Getting Started](getting-started.md) uses the build API directly.
