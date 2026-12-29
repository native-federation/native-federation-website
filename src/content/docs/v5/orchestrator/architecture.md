# Orchestrator Architecture

> How the Native Federation Orchestrator discovers remotes, caches metadata, resolves shared dependencies and generates the browser's import map.

The orchestrator turns a list of remote URLs into a live import map the browser can resolve. This page walks through the moving parts: the manifest, each `remoteEntry.json`, the internal caches it builds in memory (or persistent storage), and the final import map the browser actually sees.

## The problem, in one paragraph

Host (or shell) applications want to mount micro frontends that other teams build and deploy independently — without downloading their dependencies multiple times. Two teams both needing React shouldn't download React twice, three teams using the same design system shouldn't each ship their own copy, and a legacy app stuck on React 17 shouldn't break the whole page. The orchestrator solves that at runtime, on init: it reads everyone's metadata, decides what can be shared and what has to be isolated, and writes a single import map the browser uses to resolve every `import` in every remote.

## Runtime flow

A single `initFederation` call drives the whole lifecycle:

1. **Discover.** Read the manifest (inline object or URL pointing to a JSON manifest) to know which remotes exist. The `quickstart.mjs` bundle takes it from a `<meta name="mfe-feed" content="URL">` tag, or else from a `<script type="application/json" id="mfe-manifest">` element.
2. **Fetch metadata.** In parallel, fetch each remote's `remoteEntry.json`.
3. **Cache.** Store the parsed exposes and shared externals in the internal caches, keyed by share-scope.
4. **Resolve.** For every shared dependency, pick a winner per scope using the rules described in [Version Resolver](version-resolver.md).
5. **Write the import map.** Commit it to the DOM via `setImportMapFn` — either a native `<script type="importmap">` or the `importmap-shim` form when running under es-module-shims.
6. **Expose loaders.** Resolve the `initFederation` promise with `loadRemoteModule`, `load`, `preloadRemoteModule`, `as`, `config`, `adapters` and `initRemoteEntry`.

Steps 2–5 can happen again after initialization through [dynamic init](version-resolver.md#dynamic-init), but only additively — nothing resolved during the initial pass is ever rewritten.

## Core concepts

### 1. Manifest — the service directory

The manifest maps remote names to `remoteEntry.json` URLs, optionally with an SRI hash. It's the one piece of configuration your host owns end-to-end. See [Configuration — The manifest](configuration.md#manifest) for the format.

The directory that contains each `remoteEntry.json` becomes that remote's **scope URL**. Every module path and every scoped external is resolved relative to that directory — so publishing a remote at `https://example.org/mfe1/remoteEntry.json` means all of its JS lives under `https://example.org/mfe1/`.

> **Note:** Inline manifests are fine for demos. In production, prefer serving the manifest from a discovery endpoint or feed service so you can roll out, A/B-test or feature-flag remotes without rebuilding the host.

### <a id="remote-entry"></a> 2. remoteEntry.json — the component metadata

Every remote publishes one `remoteEntry.json`. It lists the modules the remote exposes and the dependencies the remote wants to share.

```json
{
  "$version": "v5",
  "name": "team/remote1",
  "exposes": [{ "key": "./comp-a", "outFileName": "component-a.js" }],
  "shared": [
    {
      "packageName": "dep-a",
      "version": "1.2.3",
      "requiredVersion": "~1.2.1",
      "strictVersion": false,
      "singleton": true,
      "entries": { "dep-a": "dep-a.js" },
      "preload": true
    },
    {
      "packageName": "dep-b",
      "version": "4.5.6",
      "requiredVersion": "^4.1.1",
      "strictVersion": true,
      "singleton": false,
      "entries": { "dep-b": "dep-b.js" }
    }
  ],
  "chunks": {
    "dep_a-3f2a9c01": { "packages": ["dep-a"], "eager": ["chunk-ABCD1234.js"] },
    "exposed": { "exposes": { "./comp-a": ["chunk-EFGH5678.js"] } }
  },
  "integrity": {
    "component-a.js": "sha384-…",
    "dep-a.js": "sha384-…",
    "dep-b.js": "sha384-…",
    "chunk-ABCD1234.js": "sha384-…",
    "chunk-EFGH5678.js": "sha384-…"
  }
}
```

`$version` names the format of the file. The orchestrator reads `v5`; a remote built with Native Federation 4 or 3 is converted first, see [Remotes built with Native Federation 4](configuration.md#v4-remotes).

The optional `chunks` map lists the files to [preload](configuration.md#preloading), per bundle. `eager` holds the chunks of the packages in that bundle; the `exposed` row lists the chunks of each exposed module by its `key`.

The optional `integrity` map (added by `@softarc/native-federation` when built with `features.integrityHashes: true`) carries an SRI hash per emitted file, keyed by file name. The orchestrator resolves these to absolute URLs and emits them under the `integrity` block of the generated import map — see [Security — Subresource Integrity](security.md#subresource-integrity) for the end-to-end trust chain.

[Build Artifacts](../core/artifacts.md) describes every field.

#### Shared external properties

| Property          | Description                                                                                                                                                        |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `version`         | The actual version this remote ships.                                                                                                                              |
| `requiredVersion` | The range this remote is willing to accept from a shared copy — the basis for compatibility checks.                                                                |
| `strictVersion`   | When the shared version is outside `requiredVersion`: `true` gives the remote its own scoped copy, `false` makes it use the shared version, silently.                                                  |
| `singleton`       | When `true`, the dependency is a candidate for sharing across remotes. When `false`, it is always scoped to this remote.                                           |
| `shareScope`      | Group externals into logical clusters; the special `"strict"` scope enables exact-version sharing. See [shareScope](version-resolver.md#share-scopes).             |
| `packageName`     | The name of the package (e.g. `'react'`).                                                                                                                           |
| `entries`         | Every import name of the package this remote ships, mapped to its file relative to the scope URL. |
| `pool`            | Optional label that groups coupled externals into a pool, so a remote takes the whole family from one build. See [Dependency Pooling](pooling.md).                 |
| `preload`         | Optional: fetch this external's files, with the `eager` chunks of its bundle, once the import map is committed. See [Preloading](configuration.md#preloading).            |
| `dev`             | Optional dev-mode metadata (original source path, etc).                                                                                                            |

## <a id="caches"></a> Internal caches

After fetching metadata, the orchestrator keeps three caches in memory (and optionally mirrors them to `sessionStorage`/`localStorage`). Everything the resolver and the import-map builder need lives in these structures — you can inspect them through [`adapters`](getting-started.md#load-remote-module) in the init result, or from a tool through [`globalThis.__NF_ORCHESTRATOR__`](configuration.md#storage-pointer). The samples below show what is stored; the layout itself is internal and can change in any release.

### Remote information cache

A plain map of remote name → scope URL, the remote's own version (when its `remoteEntry.json` has one) and exposed modules (each with the chunk files to preload as `eagerChunks`, when the build published any):

```json
{
  "shopping-cart": {
    "remoteEntryUrl": "https://ecommerce-team.com/remoteEntry.json",
    "scopeUrl": "https://ecommerce-team.com/",
    "version": "1.4.0",
    "exposes": [
      { "moduleName": "./CartButton", "file": "cart-button.js" },
      { "moduleName": "./CartSummary", "file": "cart-summary.js" }
    ]
  }
}
```

This is what `loadRemoteModule('shopping-cart', './CartButton')` reads to compute the final URL.

The host's own entry is in the cache too (stored under `__NF-HOST__` unless `hostRemoteEntry.name` is set). The build writes `version` when the federation config sets [`version`](../core/configuration.md#version). Use it to show which build of each remote a page is running:

```js
const { keys, get } = globalThis.__NF_ORCHESTRATOR__.storage.__NATIVE_FEDERATION__;
const { remotes } = get(keys[0]);

for (const [name, { version }] of Object.entries(remotes)) {
  console.log(name, version ?? "unknown");
}
```

### Shared externals cache

Dependencies with `singleton: true` become _shared externals_. The cache groups them by `shareScope` (with the special sentinel `__GLOBAL__` for unnamed scopes), then by package name. Each entry is a list of candidate versions, each annotated with a resolved **action**:

```json
{
  "shared": {
    "__GLOBAL__": {
      "dep-a": {
        "dirty": false,
        "versions": [
          {
            "tag": "1.2.3",
            "host": false,
            "action": "share",
            "remotes": [
              {
                "entries": { "dep-a": "dep-a.js" },
                "name": "team/mfe1",
                "requiredVersion": "~1.2.1",
                "strictVersion": false,
                "cached": true
              },
              {
                "entries": { "dep-a": "dep-a.js" },
                "name": "team/mfe2",
                "requiredVersion": "~1.2.1",
                "strictVersion": false,
                "cached": false
              }
            ]
          },
          {
            "tag": "1.2.2",
            "host": false,
            "action": "skip",
            "remotes": [
              {
                "entries": { "dep-a": "dep-a.js" },
                "name": "team/mfe3",
                "requiredVersion": "^1.2.1",
                "strictVersion": true,
                "cached": false
              }
            ]
          }
        ]
      }
    },
    "custom-scope": {
      "dep-c": { "/* … */": "…" }
    }
  }
}
```

`entries` maps every specifier a copy ships to its file. Each shared external also stores its `servingBuild`: the one remote every specifier of its package is served from in that scope (see [One build per package](version-resolver.md#one-build-per-package)). A shared external in a [pool](pooling.md) also carries the pool's `poolName` and `poolWinner`, and each of its remote entries may carry the declared `pool` label, a `servedBy` build and a `poolCause` — see [What pooling stores](pooling.md#what-pooling-stores).

The three possible actions — `share`, `skip`, `scope` — come out of the resolver. The `dirty` flag marks scopes whose version list changed since the last resolution pass; only dirty scopes get re-resolved, which keeps warm reloads fast.

### Scoped externals cache

Dependencies with `singleton: false` are always scoped to their remote. The cache is a simple map `remoteName → packageName → { tag, entries, eagerChunks?, preload? }`; the import-map builder later joins each file in `entries` to the owning remote's `scopeUrl`:

```json
{
  "scoped": {
    "team/mfe1": {
      "dep-b": { "tag": "4.5.6", "entries": { "dep-b": "dep-b.js" } }
    }
  }
}
```

## The generated import map

The caches feed into a single import map that the orchestrator commits to the DOM before resolving the init promise:

```json
{
  "imports": {
    // Exposed modules, addressable as "<remoteName>/<key>"
    "shopping-cart/./CartButton": "https://ecommerce-team.com/cart-button.js",
    "shopping-cart/./CartSummary": "https://ecommerce-team.com/cart-summary.js",

    // Globally shared externals
    "dep-a": "https://example.org/mfe1/dep-a.js"
  },
  "scopes": {
    // Scoped externals — only visible inside one remote
    "https://example.org/mfe1/": {
      "dep-b": "https://example.org/mfe1/dep-b.js",
      "dep-c": "https://example.org/mfe1/dep-c.js"
    },
    // shareScope grouping — same URL reused across several scopes
    "https://example.org/mfe2/": {
      "dep-c": "https://example.org/mfe1/dep-c.js"
    }
  },
  "integrity": {
    // Only files whose remoteEntry.json published a hash, chunks included
    "https://ecommerce-team.com/cart-button.js": "sha384-…",
    "https://example.org/mfe1/dep-a.js": "sha384-…",
    "https://example.org/mfe1/chunk-ABCD1234.js": "sha384-…"
  }
}
```

Four patterns fall out of this structure:

- **Global sharing** via `imports` — one download for every consumer. Whoever serves a shared package is a runtime dependency of the remotes that use it.
- **Scoped isolation** via `scopes` — a specific remote gets its own copy without disturbing anyone else.
- **Scope groups** — the same URL reused in several `scopes` entries. Import maps don't have a first-class "group of scopes" concept, so the orchestrator emulates it by writing the same file under each member scope. From the browser's perspective it's still one download (the URL is identical), but each remote resolves the import inside its own scope.
- **Tamper-evident loads** via the optional [`integrity` block](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/script/type/importmap#integrity) — populated only for files whose `remoteEntry.json` carried an SRI hash, also those the map has no entry for, such as chunks. See [Security — Subresource Integrity](security.md#subresource-integrity) for which browsers enforce it.

### <a id="chunks"></a> Where chunks are

A build can split a package or an exposed module into chunks. Built files import their chunks relatively (`./chunk-ABCD1234.js`), so the browser finds them next to the importing file and the import map needs no entry for them. This also holds when another remote uses that file.

Two kinds of remotes import chunks by a bare name instead, and those names are mapped in the scope of the remote that built them:

- a remote built with [`chunkFiles: { relative: false }`](../core/configuration.md#chunk-files), which lists the names under `chunkImports` in its `remoteEntry.json`;
- a converted remote built with Native Federation 4 (`@nf-internal/chunk-…`).

## Caching & performance

Resolved metadata is worth keeping around. Between page loads, the orchestrator can remember which remotes it already knows about and which shared versions it already picked, so a navigation-triggered reload doesn't re-fetch `remoteEntry.json` files the browser already cached in its HTTP cache.

The default storage is memory, which is lost on reload. A multi-page, server-rendered host is the main use case for `sessionStorage`; see [Configuration — Storage](configuration.md#storage) for the choices. A persisted cache is stamped with the orchestrator version that wrote it; a page running another version, or one that finds a cache it cannot read, clears it once and starts cold.

On top of storage choice, the resolver applies four optimization strategies:

- **Skip cached remotes.** If a remote is already in cache with the same `remoteEntry.json` URL, as written in the manifest and without the `cacheTag`, don't refetch. Controlled by `profile.overrideCachedRemotes`.
- **Reuse resolved versions.** Which version was picked for each shared external last time survives the reload.
- **Host wins.** A `hostRemoteEntry` always dictates the shared version for its scope.
- **Maximize sharing.** The default resolution strategy picks the version that minimizes extra downloads (see [Optimal Version Strategy](version-resolver.md#optimal)).

Every knob above has a dedicated option on [Configuration](configuration.md).

## Where to go next

- [The orchestrator docs](https://github.com/native-federation/orchestrator/blob/v5.0.0-next.4/docs/architecture.md) — The orchestrator docs regarding native-federation's architecture.
- [Version Resolver](version-resolver.md) — the algorithm behind `share` / `skip` / `scope` decisions.
- [Configuration](configuration.md) — every option that changes the behavior described above.
- [Security & Subresource Integrity](security.md) — the Trusted Types policy that wraps the DOM sinks shown above and the SRI trust chain across the manifest, every `remoteEntry.json`, and the import map.
- [v3 vs v4](/docs/v4/v3-vs-v4/) — how the orchestrator compares to the classic `@softarc/native-federation-runtime`.
