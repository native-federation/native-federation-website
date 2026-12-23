# Terminology

> Glossary of Native Federation terms — manifest, remoteEntry.json, remote, host, external, exposed module, shared dependency, build adapter and more.

A shared vocabulary for working with Native Federation. The same terms show up across the Core builder, the runtime, the orchestrator, and every adapter — this page is the canonical definition of each one.

## Actors

### Host

The application that loads remotes. Also called the *shell*. A host is a regular web application built the same way as any other — it just reaches out at runtime to pull in code from separately deployed remotes. From the framework's perspective this looks like ordinary lazy loading; the difference is that the host doesn't know the remotes at compile time. A host has its own `federation.config.js` (without `exposes`) and produces its own `remoteEntry.json`.

### Remote

A separately built and deployed application that publishes one or more EcmaScript modules for hosts (or other remotes) to consume. In micro-frontend terms, a remote represents a subdomain within your architecture — typically one remote per team or bounded context. Each remote has its own `name`, its own `federation.config.js`, and its own `remoteEntry.json`. Names are npm-style: `'mfe1'`, `'@org/mfe1'`, `'team/mfe1'`.

### Micro Frontend (MFE)

A remote, viewed through the lens of the micro-frontend architecture. The terms are used interchangeably in these docs: every micro frontend is a remote, and in practice every remote in a micro-frontend architecture *is* the MFE for a team's subdomain.

### Runtime

The browser library that boots federation on the host — initializes federation (`initFederation`), fetches remote manifests, resolves shared dependencies and exposes `loadRemoteModule`. On v4 that is the Orchestrator; the classic `@softarc/native-federation-runtime` is deprecated and end-of-life. See [Legacy Runtime](runtime/index.md).

### Orchestrator

The browser runtime for v4 — `@softarc/native-federation-orchestrator` — which replaces v3's classic Runtime as the way to load remotes on the host. It speaks the same `remoteEntry.json` contract but adds semver-range resolution for shared dependencies and persistent caching of `remoteEntry.json` in `localStorage` or `sessionStorage`. Works in SPAs, plain HTML pages and server-rendered hosts, and on v4 runs during SSR itself through its `/node` entry. See [Orchestrator](orchestrator/index.md).

### Build Adapter

A thin shim that plugs a specific bundler (esbuild, Angular CLI, Vite, Rspack, …) into the Core builder. Build adapters implement the `NFBuildAdapter` contract (`setup` / `build` / `dispose`) and let the Core stay bundler-agnostic. See [Build Adapters](core/build-adapters.md) and [Build Your Own Adapter](adapters/build-your-own.md).

## Artifacts

### `remoteEntry.json`

The public contract of a remote — one JSON file written alongside the bundled output by every Native Federation build. It tells hosts exactly what the remote publishes, which packages it expects to share, and where to find the corresponding files. For its fields see [Build Artifacts](core/artifacts.md#remoteentryjson).

### Manifest

A JSON file on the host that maps every *known* remote name to the URL of its `remoteEntry.json`. The host passes a manifest to `initFederation`; the runtime fetches each listed remote entry and wires everything together.

```json
{
  "mfe1": "http://localhost:3001/remoteEntry.json",
  "checkout": "https://checkout.example.com/remoteEntry.json"
}
```

Manifests decouple configuration from code: to point a host at different remotes per environment, you ship a different manifest — no recompilation needed. A manifest can also be passed as an inline object to `initFederation`. See [Configuration — The manifest](orchestrator/configuration.md#manifest).

> **Note:** **Manifest vs. `remoteEntry.json`.** The *manifest* lives on the host and says *where the remotes are*. A `remoteEntry.json` lives on each remote and says *what that remote publishes*. Hosts use the manifest to find remotes; the runtime uses each remote's `remoteEntry.json` to load its modules.

### Import Map

A [W3C-standard browser feature](https://html.spec.whatwg.org/multipage/webappapis.html#import-maps) for redirecting bare module specifiers to URLs. Native Federation produces an `importmap.json` alongside `remoteEntry.json` in every build. At runtime, the orchestrator builds the import map from the `remoteEntry.json` of host and remotes, resolves version conflicts, and injects the result into the page so imports like `@angular/core` resolve to the single chosen file.

### Chunk (`@nf-internal/*`)

A shared bit of code the bundler split off from one or more shared externals. Chunks avoid duplicating code that multiple externals have in common. In `remoteEntry.json` they appear under synthetic package names like `@nf-internal/chunk-IXOA6WTM`. With `features.denseChunking` enabled, they move to a dedicated `chunks` object and each shared entry gets a `bundle` property linking it to its chunk group.

## Sharing concepts

### Shared Dependency

A package that the host and one or more remotes agree to load *once* and reuse at runtime instead of each bundling their own copy. Shared dependencies are the whole point of federation: they de-duplicate bytes on the wire and, for stateful libraries, guarantee that every remote talks to the same instance. Declared in `federation.config.js` under `shared`, usually with the `fromPackageJson` builder. See [Sharing Dependencies](core/sharing.md).

### External

A package or mapped path the app bundler is told *not* to inline — it's left as a bare `import 'some-lib'` in the emitted code and resolved at runtime by the import map. In Native Federation terms, every shared dependency (and every shared mapped path) ends up on the externals list that is passed to your bundler via `federationBuilder.externals`. "Shared external" is the same thing viewed from the federation side; "external" is the same thing viewed from your app bundler's side.

### Exposed Module

A module a remote makes available to hosts. Declared under `exposes` in the remote's `federation.config.js`:

```js
exposes: {
  './Component': './projects/mfe1/src/bootstrap.ts',
}
```

The key (`./Component`) is the public specifier hosts use; the value is the path to the source file. Each exposed module is built into its own ESM bundle and listed in `remoteEntry.json` under `exposes`. A host loads it via:

```ts
await loadRemoteModule('mfe1', './Component');
```

### Secondary Entry Point

A subpath of an npm package that is importable on its own — for example `@angular/core/rxjs-interop` or `rxjs/operators`. Native Federation discovers secondaries by reading the package's `exports` field (or falling back to directory scanning) and, by default, shares each one as an entry of its own. Controlled per-package with `includeSecondaries`.

### Shared Mapping

A `tsconfig.json` path mapping that Native Federation treats as a shared library. Monorepo-internal libraries (`libs/shared-lib`, `@org/utils`) are usually consumed through `tsconfig` paths; the Core picks them up automatically and shares them like any other external. Drop unwanted ones with `skip`.

### Singleton

A shared-dependency flag that shares one copy between all remotes that accept its version. Required for libraries with internal state — Angular, React, `zone.js`, state stores. Without it, each remote runs its own copy. See [Per-Package Options](core/sharing.md#per-package-options).

### strictVersion

Decides what a remote does when the shared version is outside its range: load its own copy (`true`) or use the shared version anyway (`false`). See [Per-Package Options](core/sharing.md#per-package-options).

### requiredVersion

The semver range a consumer expects of a shared dependency, written into `remoteEntry.json`. `'auto'`, the default, reads it from the closest `package.json`. See [`requiredVersion: 'auto'`](core/sharing.md#requiredversion-auto).

### Share Scope

A named bucket of shared dependencies. Two remotes share a package only if they use the same share scope (and the same package name). Most apps never set one; it's useful when a single page hosts multiple independently versioned federation graphs that must not cross-contaminate.

### Version Mismatch

What happens when two remotes declare different versions of the same shared dependency. For a singleton, the orchestrator picks one version to share, and a remote whose range rejects it either gets its own copy or uses the shared one anyway, depending on `strictVersion`. See [Version Resolver](orchestrator/version-resolver.md) for how it picks.

## Configuration

### `federation.config.js`

The single configuration file every host and every remote owns. Describes `name`, `exposes`, `shared`, `skip`, feature flags, and more. Loaded by the Core at build time via `withNativeFederation`. See [`federation.config.js`](core/configuration.md) for the complete reference.

### `withNativeFederation`

The helper you wrap your config in. See [The `withNativeFederation` helper](core/configuration.md#the-withnativefederation-helper).

### Skip list

An array of strings, regular expressions, or predicates that opts specific packages out of sharing. Native Federation also has a [default skip list](core/configuration.md#the-default-skip-list) of its own.

> **Note:** **Skip != exclude.** A skipped package is still bundled into the remote — otherwise the remote couldn't run standalone. Skip only prevents the package from being extracted into a *shared* bundle.

### Feature Flag

A behavior toggle under `features` on the federation config, such as `ignoreUnusedDeps`. See [Feature Flags](core/configuration.md#feature-flags) for all of them.

## Build & runtime

### `federationBuilder`

The high-level build-time API that a build script or adapter calls. Its `init()` resolves to a builder with `build` and `close`. See [Build Process](core/build-process.md).

### Federation Cache

The on-disk cache for bundled shared externals, under `node_modules/.cache/native-federation/<name>`. See [Caching](core/caching.md).

### Build mode

Per-shared-entry setting, `build`, that controls how the Core groups packages into bundles: `'default'`, `'separate'`, `'package'` or `'pool'`. See [Build modes](core/configuration.md#build-modes-on-a-shared-entry).

### `loadRemoteModule`

The runtime function hosts call to load an exposed module from a remote. It comes from the result of `initFederation`:

```ts
const { loadRemoteModule } = await initFederation(manifest);
const mod = await loadRemoteModule('mfe1', './Component');
```

Accepts an optional type parameter for typed remotes. See [Loading remote modules](orchestrator/getting-started.md#load-remote-module). The Angular adapter also exports a deprecated [top-level version](angular-adapter/runtime.md#loadremotemodule).

### `initFederation`

The runtime bootstrap call. On the host, it takes a manifest (inline object or URL) and sets up the import map from every listed remote. A remote that runs on its own calls it too, during its own startup, so it can in turn act as a host for *other* remotes. Without any remotes the manifest is `{}`; only the [Angular adapter](angular-adapter/runtime.md#initfederation) lets you leave it out.
