# What Gets Published

> How Native Federation v5 decides what a remote publishes — the import walk, the secondaries option and the checks that fail a build on an import that won't work in the browser.

`shared` and `sharedMappings` declare what *may* be shared. What a build actually publishes in `remoteEntry.json` follows from what its code imports. This page explains how core follows those imports, how to publish more or less than it finds with `secondaries`, and the checks that fail a build when an import would not work at runtime.

**On this page**

- [The import walk](#the-walk)
- [Choosing entry points: `secondaries`](#secondaries)
- [The import checks](#bare-import-check)
- [Keeping framework packages whole](#keeping-packages-whole)
- [Sharing a deep import only](#deep-imports)
- [Watch mode](#watch-mode)

## <a id="the-walk"></a> The import walk

When the build starts, core reads the imports of your code and follows them from file to file. These pages call that the **import walk**:

- **It starts from** every exposed module, every file in the adapter's `entryPoints` (such as a host's `main.ts`), and every entry point published even when nothing imports it (an `include`, a custom entry with `prune: false`).
- **It follows value imports**: static imports, `import()`, `require()`, and the imports the compiler adds (`tslib` with `importHelpers`, `<jsxImportSource>/jsx-runtime`). It reads your workspace files and the installed packages they reach.
- **A type import marks nothing.** `import type`, `/// <reference>` and imports of `.d.ts` files aren't followed, so a package imported only for its types isn't shared. An asset import (`'pkg/theme.css'`) marks nothing either.
- **It stops at [externals](configuration.md#externals).** A package that only an external imports isn't shared.

Every declared shared package and mapping the walk reaches is published, with the entry points it reached. A declared package nothing reaches is left out. A build without exposed modules and `entryPoints` throws, since there are no imports to follow, unless an `include` publishes something.

Imports the walk can't see are bundled into their importer without a message. It doesn't see imports inside files that aren't JavaScript or TypeScript (`.vue`), a worker created with `new Worker(new URL(...))`, or a JSX runtime you set only in the bundler. To share such a package anyway, `include` it as below.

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

An exact `include` path must be one the package exports, or the build throws. A path with `*` lists nothing on its own: it picks among the entry points the package lists or your code imports. To pick from the files under a wildcard export, add `glob: true`:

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

An excluded entry point stays a bare import. When your code imports it anyway, the [import checks](#bare-import-check) fail the build and name the `exclude`. Exclude an entry point that fails to build, or one only Node can load.

### Publish every entry point of a package

```js
.patch(['@angular/core'], { secondaries: { prune: false } })
```

With `prune: false`, every entry point the package lists in `exports` is published as soon as something imports the package. See [Keeping framework packages whole](#keeping-packages-whole) for why. Exclude any entry point only Node can load (a `server` or `testing` entry), or the bundler fails on it.

A package without `exports` lists only its main entry, plus the paths something imports.

`.patch` merges `secondaries`: `prune` and `glob` replace the earlier value, `include` and `exclude` add to it. `secondaries` takes only these four fields; any other key throws.

## <a id="bare-import-check"></a> The import checks

A shared package stays a bare import in the built files, and the browser resolves it through the import map. An import of something that isn't published therefore builds fine and fails in the browser. To catch that at build time, core reads every script the build wrote and checks two things.

### Does the import resolve?

Every bare import must be published in `remoteEntry.json` or listed in [`externals`](configuration.md#externals):

```
'react-dom/nope' will not resolve (imported by 'c.cqo0ZDaVp5.js'). 'react-dom' is shared, but its
package.json exports do not export 'nope'. 't/c.tsx' imports it.
Error: 1 bare import(s) cannot be resolved from remoteEntry.json (features.strictImports; set it to
false to only warn). See the errors above.
```

Each line names the import, the built file and the reason:

| Reason | Fix |
| --- | --- |
| The import scan did not reach this entry point | Add it to [`secondaries.include`](#secondaries). |
| `secondaries.exclude` leaves it out | Remove it from `exclude`, or stop importing it. |
| The package's `exports` do not export it | Import a name the package exports. |
| A subpath of a shared mapping | Import the mapping itself, or give the subpath a [`paths` key](shared-mappings.md#from-ts-config). Import a stylesheet or JSON file by its relative path. |
| A Node.js built-in in a browser bundle | Skip the package that imports it, or set [`platform: 'node'`](configuration.md#platform). |
| Anything else | Share it, or add it to `externals` when something else provides it. |

### Does the package export the name?

Every name you import from a shared package must exist in the published file:

```
'react' has no export 'nope' (imported by 'c.KqTYxa6_ZV.js').
Export a type with `export type`. Otherwise fix the import, or stop sharing the package that lacks
the export (`.skip`). (features.strictImports; set it to false to only warn)
```

A common cause is a file that re-exports a type without `export type`. Namespace imports, `import()` and packages that use `export * from` another package aren't checked.

### When the checks fail the build

With [`features.strictImports`](configuration.md#feature-flags) on (the default), a finding fails the build. Set it to `false` to only warn, for example for an import that is resolved some other way.

In a watch session, the build must pass once. After that, unresolved imports only warn and names aren't checked, so a half-written edit doesn't stop the dev loop.

A relative import of a file the build didn't publish, and a script core can't read, fail the build whatever `strictImports` says. They point at the build adapter, not at your config.

## <a id="keeping-packages-whole"></a> Keeping framework packages whole

Publishing only what is imported keeps `remoteEntry.json` small, but it has one failure mode for framework packages.

Two remotes share `@angular/core`: `mfe1` on 21.0.2 and `mfe2` on 21.0.1. The orchestrator picks `mfe1`'s build to serve `@angular/core`. `mfe1` never imports `@angular/core/rxjs-interop`, so that entry point isn't in its `remoteEntry.json`, while `mfe2` does import it. The orchestrator never serves one package from two builds, so `mfe2` runs all of `@angular/core` from its own build: a second Angular on the page, and an extra download. Rendering `mfe2`'s components inside the host then fails with `NG0203` (see the [Version Resolver](../orchestrator/version-resolver.md)).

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

The import walk runs once, at the start of a watch session. When you import a declared package that no file imported at the start, it is bundled into its importer until you restart. Restart after adding such an import; that also runs [every check](#bare-import-check) again.
