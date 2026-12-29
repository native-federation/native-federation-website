# Caching

> How Native Federation v5 caches built shared packages between builds — what is cached, the cache key, where it lives and how to reset it.

Building every shared package on every build (all of Angular, every time you hit save) would make federation builds slow. Core caches each built shared bundle and copies it back on the next build when nothing that changes its bytes has changed. The cache is always on; this page explains what it keys on and how to reset it.

**On this page**

- [What is cached](#what-is-cached)
- [Cache location](#cache-location)
- [The cache key](#cache-key)
- [Linked and placed packages](#linked-packages)
- [Cache hit vs. miss](#hit-or-miss)
- [Dev and prod caches](#dev-and-prod)
- [Resetting the cache](#resetting)

## <a id="what-is-cached"></a> What is cached

Only **shared packages** are cached; your exposed modules and mappings are built from source. Each shared package is a bundle of its own, so changing one package rebuilds only its bundle. A [pool](sharing.md#pools) is one bundle and one cache entry: changing any of its members rebuilds all of them.

## <a id="cache-location"></a> Cache location

The cache lives under the adapter's `cacheRoot`, in a folder named after the config's [`name`](configuration.md#name):

```
node_modules/.cache/native-federation/<name>/
```

`node_modules/.cache/native-federation` is the default `cacheRoot`. Inside, each bundle has a meta file and a folder of the same name; bundle names are the package (or pool) name followed by a hash:

```
node_modules/.cache/native-federation/mfe1/
├── angular_core-1a2b3c4d.meta.json
├── angular_core-1a2b3c4d/             # the bundle's entry files and chunks
├── angular_core-1a2b3c4d.dev.meta.json  # the dev build of the same bundle
├── angular_core-1a2b3c4d.dev/
├── rxjs-5e6f7a8b.meta.json
└── rxjs-5e6f7a8b/
```

Because each project has its own folder, remotes in one monorepo don't overwrite each other's cache. Two configs with the same `name` share a folder and keep rebuilding each other's bundles, so give each project its own.

## <a id="cache-key"></a> The cache key

A cache hit is decided by a key over everything that changes a bundle's bytes:

- per package: its name, the entry points built, the installed version, its `version` override, the `package.json` it is read from, and for a custom entry its file and `esm` flag;
- a content signal for each package outside `node_modules` (see below);
- the bundle's `chunks`, the [`externals`](configuration.md#externals), and [`chunkFiles`](configuration.md#chunk-files) when you change it;
- the core version and [`integrityHashes`](configuration.md#feature-flags);
- the build adapter's identity and the adapter options that change shared bundles, as the adapter declares them in its [`sharedCacheKey`](build-adapters.md#contract).

Fields that only `remoteEntry.json` reads are outside the key: `requiredVersion`, `singleton`, `strictVersion`, `shareScope`, `pool` and `preload`. Changing one keeps the cache; `remoteEntry.json` takes them from the config on every build. The same goes for the `strictImports` and `importGraph` flags. The `platform` is part of the bundle name, so a browser and a node build of one app keep separate entries.

Paths in the key are relative to the workspace root, so one workspace checked out at two paths (two CI agents, say) shares the same keys.

Core also checks what a cached bundle holds inside it. After an upgrade of a dependency that was bundled into it, the build logs `Cached <bundle> shared bundle is stale (<reason>), rebuilding.`

## <a id="linked-packages"></a> Linked and placed packages

A library you are editing through `npm link`, or a package placed outside `node_modules` with [`packageJson`](sharing.md#placing-packages), keeps the same version across builds, so a version-based key alone would serve the first build forever. For every package outside `node_modules`, core adds a content signal from the package folder to the key, so editing the library and rebuilding picks up the change. Packages installed normally are keyed on their version.

## <a id="hit-or-miss"></a> Cache hit vs. miss

For each shared bundle, core computes the key and compares it with the bundle's meta file:

- **Hit**: the adapter isn't called. The cached files are copied into `outputPath`, and the build logs `Checksum of <bundle> matched, re-using the cached shared bundle.`
- **Miss**: core empties the bundle's folder, has the adapter build it, and writes a new meta file.

A first build, a version bump, a new shared package or a dev/prod switch is a miss for the affected bundles. After an upgrade of core, expect one cold build.

## <a id="dev-and-prod"></a> Dev and prod caches

A dev build keeps its own entry per bundle (`<bundle>.dev.meta.json` and `<bundle>.dev/`), so switching between dev and prod builds leaves the other half of the cache warm.

## <a id="resetting"></a> Resetting the cache

Deleting the cache folder is always safe; the next build recreates it. Do it after a change core can't see:

- you patched or edited an installed package in place, under the same version;
- you edited the file of a [custom entry](sharing.md#custom-entries) in place (raising its `version` works too);
- you changed a linked package that another shared package re-exports.

```bash
# every project
rm -rf node_modules/.cache/native-federation

# one project
rm -rf node_modules/.cache/native-federation/mfe1
```

To rebuild one bundle, delete its `.meta.json` and its folder (and the `.dev.*` pair for dev builds).

If a cached file is missing, core logs it and rebuilds that bundle by itself.

## See also

- [Build Process](build-process.md) — where the cache fits in the `federationBuilder` lifecycle and how `cacheRoot` is set.
- [Sharing Dependencies](sharing.md#bundles) — which packages share a bundle.
- [Build Adapters](build-adapters.md) — `sharedCacheKey` and keeping adapter caches out of `<cacheRoot>/<name>`.
