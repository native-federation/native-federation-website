# Troubleshooting

> Look up an error text or symptom. Read this page only when something fails.

An option from these docs that has no effect often means an older package. These pages describe the latest releases. Compare `npm ls <package>` with `npm view <package> version`, then see the releases of [core](https://github.com/native-federation/native-federation-core/releases), [orchestrator](https://github.com/native-federation/orchestrator/releases), [esbuild adapter](https://github.com/native-federation/esbuild-adapter/releases) or [Angular adapter](https://github.com/native-federation/angular-adapter/releases).

## `Failed to load module <remote>/<module>`

The remote was probably skipped when the page started, and by default nothing is logged. Pass `logger: consoleLogger, logLevel: 'warn'` to `initFederation` to see the reason: `Could not fetch remote`, `Integrity mismatch`, or a name that does not match. The manifest key must equal the remote's `name`. See [Strictness](orchestrator/configuration.md#strictness).

## `Unable to resolve specifier '<package>/<path>'`

With native import maps: `Failed to resolve module specifier`. The build left out an entry point that only code outside `exposes` imports, such as a remote's standalone `bootstrap.ts`. Set `includeSecondaries: { keepAll: true }` for that package. For Angular apps the build does not warn. See [Unresolvable bare imports](core/configuration.md#unresolvable-bare-imports).

## React error #321, or `Cannot read properties of null (reading 'useState')`

Two copies of React are loaded. The cause can be another remote: one that raised its React range runs its own copy, and a shared library that uses hooks then binds that copy. Keep the published React range as low as your code allows. If remotes must run different versions, see [Dependency Pooling](orchestrator/pooling.md).

## `cannot find tsconfig.json near <file>`

The scan for unused dependencies needs a tsconfig, also in a JavaScript project. Add a `tsconfig.json` with `{}`, or set `ignoreUnusedDeps: false`. See [sharedMappings](core/configuration.md#sharedmappings).

## `Could not resolve "node:crypto"`, `"util"` or another Node built-in

The shared package has a separate browser file that the build did not pick. The `browser` condition is not used when the package also has `default`. Point to the browser file with [`fileReplacements`](adapters/esbuild/configuration.md), or leave the entry point out with `skip`. See [Which file a shared entry point bundles](core/sharing.md#which-file-a-shared-entry-point-bundles).

## `Failed to fetch dynamically imported module <url>`

The file at that URL is gone or its server is down. A shared package is served from the remote that built it, so the URL can belong to another team. After a release, keep the old files available. See [Version Resolver](orchestrator/version-resolver.md).

## I get an error when preparing shared packages. What should I do?

Native Federation needs to prepare all shared packages as EcmaScript modules. This happens once for development and once for production builds, and results are cached.

If preparation fails, it's typically because:

- **Node-only package:** You're trying to share a package intended for Node.js that can't be converted to ESM. If you share every dependency and the package is in your `dependencies`, move it to `devDependencies` or add it to the `skip` section of your `federation.config.(m)js`.
- **Incompatible code:** The package contains code that esbuild can't convert to ESM. This shouldn't happen with packages built using the Angular CLI or Nx (ng-packagr). If it does, please report the specific package.

## How do I see which version of a shared package was actually picked — and why?

Install the [Native Federation DevTools](devtools.md) extension for Chrome or Firefox and open its panel on the running application. The Packages tab lists every shared package with the version that won, whose build serves it, and who ships and uses it, with each declared range checked against it; the Remotes tab shows the same from one remote's point of view, and the Pools tab explains why a remote left its pool. The panel is read-only and needs no permissions.

