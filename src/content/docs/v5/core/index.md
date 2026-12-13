# Core

> Native Federation Core v5 (preview) — the bundler- and framework-agnostic builder, where what a remote shares follows from what its code imports.

<a id="preview-status"></a>

> [!WARNING]
> v5 is a preview of the core builder (`5.0.0-next.3`). You can migrate a config and run a build with it today. No published adapter (Angular, esbuild) or Orchestrator supports it yet, so nothing can load its output in a browser. **For anything you ship, use [v4](/docs/v4/core/).**
>
> Tried it? Share what works and what doesn't in the [v5 feedback discussion](https://github.com/orgs/native-federation/discussions/261).

Trying it out? Pin that exact version, without `^`, `~` or the `next` tag, because later prereleases may still change the contract. Coming from v4? The [Migration from v4](../migration.md) page maps every removed form to its replacement.

The core package, `@softarc/native-federation`, is the builder library at the heart of Native Federation. It reads your `federation.config`, decides what to share and expose, has a bundler adapter build it, and writes the `remoteEntry.json` that hosts and remotes load at runtime. Every adapter (Angular, esbuild, …) is built on it.

## What the core does

Given a federation config and a build adapter, core:

- Reads `federation.config` and resolves `shared` and `sharedMappings` when the build starts, looking every package up from the workspace root.
- Follows the imports of your exposed modules and the adapter's entry points, and publishes the shared packages and monorepo libraries they import.
- Has the adapter build every shared package, every shared library and the exposed modules, each in a bundle of its own.
- Names every entry and chunk after its content, and checks that every bare import in the output resolves.
- Writes `remoteEntry.json`, the contract between host and remote, and an `importmap.json` for hosts that load an exposed module without the runtime.
- Caches built shared bundles, so warm builds skip them.

## Where it fits

Core defines two contracts: the [federation config](configuration.md) (what to share and expose) and the [build adapter](build-adapters.md) (how to run the bundler). The runtime side, the Orchestrator, reads what core writes. For how the layers relate, see the [Architecture Overview](/docs/v4/architecture/) in the v4 docs.

## <a id="why-v5"></a> Why v5

In v5, what a remote shares follows from what its code actually imports. The config is one explicit declaration that core reads when the build starts, and anything ambiguous or missed fails the build with a message naming the fix, instead of publishing something different without a word.

What that changes for you:

- **A missed import fails the build.** In v4, a bare import that `remoteEntry.json` didn't declare was bundled next to a shared copy, with only a warning. v5 fails the build, naming the import, the file that imports it and why it isn't published. Watch rebuilds only warn, so the dev loop keeps running.
- **One way to say each thing.** `shareAll`, `share`, `.filter()`, five shapes of `includeSecondaries`, a top-level `skip` and `packageInfo` are replaced by one builder (`fromPackageJson`), one object shape (`{ packages, custom }`), one defaults table and one `secondaries` option. A removed form throws, naming its replacement.
- **Names mean packages.** `.only(['@angular'])` covers every `@angular/*` package, calls apply in the order written, and a typo throws instead of sharing nothing.
- **Your imports decide what is published.** Core follows the imports of your exposed modules and entry points (the [import walk](publishing.md#the-walk)) and publishes what they reach. That replaces `ignoreUnusedDeps`, the default skip list and the folder crawl. A package imported only as a type is no longer shared.
- **Versions the runtime accepts.** `requiredVersion` is the one version input. A range the build's own version doesn't satisfy fails the build, and derived ranges are floored (the patch, or the minor for `^`, is zeroed: `17.3.5` gives `^17.0.0`; see [Versions](versions.md#derived-range)), so remotes on different patches share one copy.
- **Only the monorepo libraries you declare.** `sharedMappings` shares what it lists, every shared library publishes a version, and a library is either a mapping or a shared package.
- **Each package runs once.** Every package is built in a bundle of its own, so code shared by a package's entry points exists once.
- **A cache that follows the bytes.** Settings that only `remoteEntry.json` reads (`singleton`, `requiredVersion`, …) no longer rebuild shared bundles, and one workspace at two checkout paths shares a cache key.

Some of this has a cost:

- **More bundles.** One bundle per package means more cold-build time and memory. `build: 'pool'` (shared) and `.package()` (monorepo libraries) group packages.
- **Nothing is shared by default.** Leaving `shared` or `sharedMappings` out shares nothing; the build logs one line about it.

## In this section

- [Migration from v4](../migration.md) — every removed config form and its replacement.
- [Getting Started](getting-started.md) — install core and wire it into a build script.
- [federation.config](configuration.md) — every top-level field and feature flag.
- [Sharing Dependencies](sharing.md) — `fromPackageJson`, per-package options, custom entries, pools and chunks.
- [Sharing Monorepo Libraries](shared-mappings.md) — share workspace libraries with `fromTsConfig`.
- [What Gets Published](publishing.md) — the import walk, `secondaries` and the bare-import check.
- [Versions](versions.md) — `requiredVersion`, floored ranges and the version checks.
- [Caching](caching.md) — how shared bundles are cached between builds.
- [Build Artifacts](artifacts.md) — `remoteEntry.json`, the import map and file names.

For adapter authors:

- [Build Process](build-process.md) — the `federationBuilder` lifecycle and watch mode.
- [Build Adapters](build-adapters.md) — the `NFBuildAdapter` contract.
- [API Reference](api-reference.md) — the exports of each entry point.

## <a id="before-stable"></a> Before 5.0.0

These parts of the adapter-facing surface still change before 5.0.0:

- The provider contract types (`ModuleNavigator`, `ModuleAnalysis` and their helpers) are frozen only from 5.0.0.
- The deprecated 4.x exports still present (`bundleExposedAndMappings`, `writeFederationInfo`, `setInferVersion`, `FederationManifest`, `ArtifactInfo`, `NFBuildAdapterContext`, `hashFile`) are removed.
- An adapter conformance kit (`@softarc/native-federation/testing`) is added.
- Exposed and mapping bundles are built for the browser in every build, `platform: 'node'` included; whether they follow the config's platform is still being decided.
