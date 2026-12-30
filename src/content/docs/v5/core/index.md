# Core

> Native Federation Core v5 (preview) — the bundler- and framework-agnostic builder, where what a remote shares follows from what its code imports.

<a id="preview-status"></a>

> [!WARNING]
> v5 is a preview: core (`5.0.0-next.7`), the [esbuild adapter](https://github.com/native-federation/esbuild-adapter/tree/v5.0.0-next.0#readme) (`5.0.0-next.0`) and the [Orchestrator](../orchestrator/index.md) (`5.0.0-next.4`) are on npm. The Angular adapter isn't yet. Keep using [v4](/docs/v4/core/) for your production apps. Pin the exact versions, without `^`, `~` or the `next` tag: a later prerelease may still change the contract.
>
> Tried it? Share your feedback in the [v5 discussion](https://github.com/orgs/native-federation/discussions/261).

**To try v5**, follow [Getting Started](getting-started.md): it builds a remote and loads it in a plain HTML page. Coming from v4? [Migration from v4](../migration.md) lists what replaces every removed option.

The core package, `@softarc/native-federation`, is the builder library at the heart of Native Federation. It reads your `federation.config`, decides what to share and expose, has a build adapter run the bundler, and writes the `remoteEntry.json` that is loaded at runtime.

## What the core does

Given a federation config and a build adapter, core:

- Reads `federation.config` and looks up the packages and libraries it names.
- Follows the imports of your exposed modules and entry points, and publishes the shared packages and monorepo libraries they reach.
- Has the adapter build every shared package, every shared library and the exposed modules.
- Names every file after its content, and checks that every import in the output will resolve in the browser.
- Writes `remoteEntry.json`, the contract between host and remote, an `importmap.json` for hosts without the Orchestrator, and an `nf-graph.json` for devtools.
- Caches built shared packages, so warm builds skip them.

## Where it fits

Core defines two contracts: the [federation config](configuration.md) (what to share and expose) and the [build adapter](build-adapters.md) (how to run the bundler). An analyzer reads your source code and tsconfig for it. The runtime side, the [Orchestrator](../orchestrator/index.md), reads what core writes. For how the layers relate, see the [Architecture Overview](/docs/v4/architecture/).

## <a id="why-v5"></a> How v5 works

- **Your imports decide what is published.** The config declares what *may* be shared; core publishes what your code imports from it. There is no default skip list to maintain. See [What Gets Published](publishing.md).
- **Problems fail the build.** An import that won't resolve in the browser, a name the shared package doesn't export and an unknown option in the config each stop the build. The message names the cause and usually the fix. In watch mode, imports only warn after the first successful build.
- **Nothing is shared by default.** Leave out `shared` or `sharedMappings` and nothing of that kind is shared; the build logs one line about it.
- **A name is a whole package.** `.only(['@angular'])` covers every `@angular/*` package. Calls apply in the order you write them, and a typo throws.
- **Each package is a bundle of its own.** Code that a package's entry points share exists once, and a change rebuilds only that bundle. Many packages cost cold-build time; `build: 'pool'` groups them, and `build: 'all'` groups monorepo libraries.
- **Remotes on different patches share one copy.** `requiredVersion` sets both the version and the accepted range, and a derived range leaves out the patch: `17.3.5` gives `~17.3.0`. See [Versions](versions.md).

## In this section

- [Getting Started](getting-started.md) — build a remote, load it in a page, and add core to your own build.
- [federation.config](configuration.md) — every top-level field and feature flag.
- [Sharing Dependencies](sharing.md) — `fromPackageJson`, per-package options, custom entries, pools and chunks.
- [Sharing Monorepo Libraries](shared-mappings.md) — share workspace libraries with `fromTsConfig`.
- [What Gets Published](publishing.md) — the import walk, `secondaries` and the import checks.
- [Versions](versions.md) — `requiredVersion`, floored ranges and the version check.
- [Caching](caching.md) — how shared packages are cached between builds.
- [Build Artifacts](artifacts.md) — `remoteEntry.json`, the import map and file names.

For adapter authors:

- [Build Process](build-process.md) — the `federationBuilder` lifecycle and watch mode.
- [Build Adapters](build-adapters.md) — the `NFBuildAdapter` contract.
- [API Reference](api-reference.md) — the exports of each entry point.
