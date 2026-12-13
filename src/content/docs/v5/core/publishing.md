# What Gets Published

> How Native Federation v5 decides what a remote publishes — the import walk, the secondaries option and the bare-import check that fails a build on a missed import.

`shared` and `sharedMappings` declare what *may* be shared. What a build actually publishes in `remoteEntry.json` follows from what its code imports. This page explains how core follows those imports, how to publish more or less than it finds with `secondaries`, and the check that fails a build when an import would not resolve at runtime.

**On this page**

- [The import walk](#the-walk)
- [Choosing entry points: `secondaries`](#secondaries)
- [The bare-import check](#bare-import-check)
- [Keeping framework packages whole](#keeping-packages-whole)
- [Sharing a deep import only](#deep-imports)
- [Watch mode](#watch-mode)

## <a id="the-walk"></a> The import walk

When the build starts, core reads the imports of your code and follows them from file to file. These pages call that the **import walk**:

- **It starts from** every exposed module, every file in the adapter's `entryPoints` (such as a host's `main.ts`), and every entry point published even when nothing imports it (an `include`, a custom entry with `prune: false`).
- **It follows value imports**: static imports, `import()`, `require()`, and the imports the compiler adds (`tslib` with `importHelpers`, `<jsxImportSource>/jsx-runtime`). It reads your workspace files and the installed packages they reach.
- **A type import marks nothing.** `import type`, `/// <reference>` and imports of `.d.ts` files aren't followed, so a package imported only for its types isn't shared. An asset import (`'pkg/theme.css'`) marks nothing either.
- **It stops at [externals](configuration.md#externals).** A package that only an external imports isn't shared.

Every declared shared package and mapping the walk reaches is published, with the entry points it reached. A declared package nothing reaches is left out. A build with no exposed module, no `entryPoints` and nothing published regardless of imports throws: there are no imports to follow.

## <a id="secondaries"></a> Choosing entry points: `secondaries`

Many packages have more than one entry point: `@angular/common` also has `@angular/common/http`, rxjs has `rxjs/operators`. `secondaries` chooses a package's *secondary entry points*, the subpaths such as `rxjs/operators`. The import walk publishes the entry points your code imports, so most configs need nothing more. `secondaries` changes that, per package:

```js
shared: fromPackageJson('package.json')
  .patch(['@angular/common'], { secondaries: { include: ['locales/de'] } }),
```

| Field | Default | Effect |
| --- | --- | --- |
| `include` | `[]` | Published even when nothing imports them. |
| `exclude` | `[]` | Never published; wins over everything else. |
| `prune` | `true` | `false` publishes every explicit `exports` entry of a package something imports. |
| `glob` | `false` | Lists the files under each wildcard export as entry points, so `include` can pick from them. |

Paths are relative to the package: `'.'` is the main entry, `'http'` is `@angular/common/http`, and a leading `./` is optional. A `*` matches any characters, `/` included. On a [shared mapping](shared-mappings.md#secondaries) the paths are full names instead.

### Publish an entry point nothing imports

```js
.patch(['@angular/common'], { secondaries: { include: ['locales/de', 'locales/fr'] } })
```

An exact `include` path must resolve, through an `exports` key or a wildcard export whose file exists, or the build throws. A path with `*` lists nothing on its own: it picks among the entry points the package lists or your code imports. To pick from the files under a wildcard export, add `glob: true`:

```js
.patch(['@angular/common'], { secondaries: { glob: true, include: ['locales/*'] } })
```

To publish every declared package whether or not anything imports it, include everything in the base config:

```js
shared: fromPackageJson('package.json', { secondaries: { include: ['*'] } }),
```

### Leave an entry point out

```js
.patch(['rxjs'], { secondaries: { exclude: ['ajax', 'testing'] } })
```

An excluded entry point stays a bare import. When your code imports it anyway, the [bare-import check](#bare-import-check) fails the build and names the `exclude`. Exclude an entry point that fails to build, or one only Node can load.

### Publish every entry point of a package

```js
.patch(['@angular/core'], { secondaries: { prune: false } })
```

With `prune: false`, every entry point the package lists in `exports` is published as soon as something imports the package. See [Keeping framework packages whole](#keeping-packages-whole) for why. Exclude any entry point only Node can load (a `server` or `testing` entry), or the bundler fails on it.

A package without `exports` lists only its main entry, plus the paths something imports.

`.patch` merges `secondaries`: `prune` and `glob` replace the earlier value, `include` and `exclude` add to it. `secondaries` takes only these four fields; any other key throws.

## <a id="bare-import-check"></a> The bare-import check

The browser's import map only has the exact names `remoteEntry.json` declares, while the bundler keeps every subpath of a shared name as a bare import. An entry point that wasn't published therefore builds fine and fails in the browser with "Failed to resolve module specifier".

To catch that at build time, core reads every script the build wrote and checks each bare import against what `remoteEntry.json` declares and the [`externals`](configuration.md#externals). With `features.strictImports` on (the default), a full build fails on an import that won't resolve:

```
'rxjs/ajax' will not resolve (imported by 'component.Q4XS7K1TAB.js'). …
1 bare import(s) cannot be resolved from remoteEntry.json (features.strictImports; set it to
false to only warn). See the errors above.
```

Each finding names the import, the built files in `outputPath` that import it, and the reason: the entry point is excluded, the package doesn't export it, nothing resolves it, or nothing reached it (with `secondaries.include` as the fix). To fix one:

- publish the entry point with `secondaries.include`, or stop excluding it;
- list it in `externals` when something else provides it at runtime;
- or import a name that is published.

Set `features.strictImports: false` to warn instead, for an import resolved some other way or a lazy path that is never taken.

These findings fail every full build, whatever `strictImports` says, because they point at a build adapter problem rather than your config: a chunk import that no record lists, a relative import of a file the build didn't publish, and a script core couldn't scan. Report those to your adapter.

## <a id="keeping-packages-whole"></a> Keeping framework packages whole

Publishing only what is imported keeps `remoteEntry.json` small, but it has one failure mode for framework packages.

Two remotes share `@angular/core`: `mfe1` on 21.0.2 and `mfe2` on 21.0.1. The orchestrator picks `mfe1`'s build to serve `@angular/core`. `mfe1` never imports `@angular/core/rxjs-interop`, so that entry point isn't in its `remoteEntry.json`, while `mfe2` does import it. The orchestrator never serves one package from two builds, so `mfe2` runs all of `@angular/core` from its own build: a second Angular on the page, and an extra download. Rendering `mfe2`'s components inside the host then fails with `NG0203` (see the v4 [Version Resolver](/docs/v4/orchestrator/version-resolver/)).

`prune: false` publishes every entry point of the package as soon as something imports it:

```js
shared: fromPackageJson('package.json')
  .patch(['@angular/core', '@angular/common', '@angular/router'], { secondaries: { prune: false } }),
```

Use it for tightly coupled framework packages (Angular, React ecosystems, your own design system), and leave utility libraries pruned.

## <a id="deep-imports"></a> Sharing a deep import only

Once a package is shared, the bundler can't tree-shake it: the shared bundle holds every symbol any consumer might import. When you use a single function of a large library, importing its deep entry point shares just that entry point, and the rest of the library never enters a shared bundle:

```js
// app code
import { of } from 'rxjs/internal/observable/of';
```

Core publishes `rxjs/internal/observable/of` because your code imports it. A file under a wildcard export is published when it is imported; `glob: true` is only needed to `include` such files when nothing imports them. Measure before committing: when one remote uses a couple of symbols, not sharing the package at all may cost less.

## <a id="watch-mode"></a> Watch mode

The import walk runs at the start of a watch session. During the session:

- the bare-import check only warns, so the dev loop keeps running;
- an import of a declared package that no file imported at the start is bundled into its importer until the next restart;
- a save rebuilds the exposed modules and every mapping bundle.

Restart the watch session after adding imports of new shared packages, or run a full build to see every check.
