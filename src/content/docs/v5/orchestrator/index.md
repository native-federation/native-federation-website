# Orchestrator

> A runtime micro-frontend orchestrator that loads Native Federation remotes into any web page, with advanced dependency resolution and cross-reload caching.

<a id="preview-status"></a>

> [!WARNING]
> Orchestrator v5 (`5.0.0-next.4`) is a preview, together with [core](../core/index.md) and the esbuild adapter. The v5 Angular adapter isn't published yet. Keep using [v4](/docs/v4/orchestrator/) for your production apps.
>
> Tried it? Share your feedback in the [v5 discussion](https://github.com/orgs/native-federation/discussions/261).

The Orchestrator — `@softarc/native-federation-orchestrator` — is the browser runtime for Native Federation: the way to load remotes on the host, whether the host is a SPA, a plain HTML page, or a server-rendered application (PHP, Rails, Java, …).

It reads the `remoteEntry.json` of remotes built with Native Federation 5. Remotes built with v4 or v3 load next to them through a small converter, so you can try v5 in the host first and rebuild your remotes one by one. See [Which remotes load](getting-started.md#which-remotes-load).

## Try it

- **In a plain HTML page:** add the [quickstart](getting-started.md#1-quickstart--drop-in-html) script and a list of remotes. There is nothing to install.
- **In your own host script:** install the package and call [`initFederation`](getting-started.md#custom-implementation).
- **With a v5 remote:** [Getting Started with Core](../core/getting-started.md) builds one and loads it with the quickstart.
- **With an existing v4 host:** follow the [migration page](../migration.md).

## What it does

- **Semver-aware version resolution.** When remotes disagree on a shared dependency version, the orchestrator picks the most compatible version per share-scope and falls back to scoped downloads only when it has to. See [Version Resolver](version-resolver.md).
- **Cross-reload caching.** Resolved `remoteEntry.json` metadata and shared externals can be persisted in `sessionStorage` or `localStorage`, so server-rendered hosts that refresh on every navigation don't re-download what the browser already has.
- **A zero-setup quickstart bundle.** For HTML-only hosts, a single `<script>` tag reads a manifest out of the DOM and wires everything up — no npm install, no build step.
- **Built-in Trusted Types & SRI.** The two DOM sinks (the injected `<script type="importmap">` and the dynamic `import()`) flow through a vetted Trusted Types policy, and every artifact the orchestrator touches — the manifest, every `remoteEntry.json`, every JavaScript module — can be pinned against an SRI hash. See [Security](security.md).
- **Server-side orchestration.** The same pipeline runs in Node through `@softarc/native-federation-orchestrator/node`, so SSR / edge-render hosts use the same version resolver as the browser, and remote modules execute during SSR itself. See [Node.js / SSR](node.md).

> **Note:** New to Native Federation? Start with the [Architecture Overview](/docs/v4/architecture/) and [Mental Model](/docs/v4/mental-model/).

## In this section

- [Getting Started](getting-started.md) — the quickstart bundle, the communication bus, and writing your own orchestrator script.
- [Architecture](architecture.md) — the manifest, `remoteEntry.json`, the internal caches, and how the final import map is built.
- [Configuration](configuration.md) — the full `initFederation` options reference: host entry, import-map implementation, logging, modes and storage.
- [Version Resolver](version-resolver.md) — how shared dependencies are resolved across scopes, the `shareScope` mechanism, the strict scope, and dynamic init.
- [Dependency Pooling](pooling.md) — the opt-in feature that keeps a coupled package family (`@angular/*`, `react`/`react-dom`, your own design system) from being assembled out of builds that never shipped together.
- [Node.js / SSR](node.md) — `initNodeFederation`, the `module.register()` loader hook, and migration from `@softarc/native-federation-node`.
- [Module Federation](module-federation.md) — `createGetShared`, the bridge that hands Native Federation's resolved singletons to webpack Module Federation's `shared` config.
- [Security & Subresource Integrity](security.md) — CSP setup for the built-in Trusted Types policy and the SRI trust chain (manifest → `remoteEntry.json` → modules).

For events and shared state between micro frontends, use the [Communication](/docs/v4/communication/) bus, a separate package that works with v4 and v5.
