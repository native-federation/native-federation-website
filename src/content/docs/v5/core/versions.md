# Versions

> How Native Federation v5 sets the version and accepted range of each shared package — requiredVersion, floored ranges, overrides and the build-time version check.

Every shared package and mapping in `remoteEntry.json` carries two fields: `version`, what this build provides, and `requiredVersion`, the range it accepts. The orchestrator compares them across remotes to decide which build serves a package. In v5 one option sets both: `requiredVersion` (a mapping also takes `version`; see [Mappings and custom entries](#mappings)).

**On this page**

- [The default: `'auto'`](#auto)
- [Writing a range](#written-range)
- [Deriving a range from the version](#derived-range)
- [Overriding the version](#override)
- [The version check](#version-check)
- [Mappings and custom entries](#mappings)

## <a id="auto"></a> The default: `'auto'`

Leave `requiredVersion` out, or write `'auto'`, and core takes:

- **`version`**: the installed one, read from the package's own `package.json`.
- **`requiredVersion`**: the range your `package.json` declares, when semver can read it. A declared value that isn't a range (`workspace:*`, `catalog:`, `npm:…`, `file:…`) and a package nothing declares get `~` on the installed version, [floored](#derived-range): 17.3.5 gives `~17.3.0`.

```js
// package.json: "@angular/core": "^21.0.0", installed 21.0.6
// published: version 21.0.6, requiredVersion ^21.0.0
shared: fromPackageJson('package.json'),
```

## <a id="written-range"></a> Writing a range

A semver range is published as written:

```js
shared: fromPackageJson('package.json')
  .patch(['rxjs'], { requiredVersion: '>=7.5.0 <8.0.0' }),
```

An exact string such as `'17.3.5'` is an exact range, not a version override. A string semver can't read (`'workspace:*'`, `'latest'`) throws, and so does `''`: write `'auto'` or a real range.

## <a id="derived-range"></a> Deriving a range from the version

The object form derives the range from the installed version:

```js
.patch(['@my-org/lib'], { requiredVersion: { range: '^' } })
```

| Field | Default | Description |
| --- | --- | --- |
| `range` | `'~'` | `'exact'`, `'^'` or `'~'`. |
| `floor` | `true` | Zeroes the parts the range lets float. |
| `version` | the installed version | An exact version that [overrides](#override) the installed one. |

Floored ranges name the release line the build was made against rather than the patch it happened to install, so remotes on different patches still share one copy:

| Installed | `'~'` | `'^'` | `'~'`, `floor: false` | `'^'`, `floor: false` | `'exact'` |
| --- | --- | --- | --- | --- | --- |
| `17.3.5` | `~17.3.0` | `^17.0.0` | `~17.3.5` | `^17.3.5` | `17.3.5` |
| `0.14.2` | `~0.14.0` | `^0.14.0` | `~0.14.2` | `^0.14.2` | `0.14.2` |
| `0.0.7` | `~0.0.0` | `^0.0.7` | `~0.0.7` | `^0.0.7` | `0.0.7` |

A prerelease keeps its tag and isn't floored: `18.0.0-rc.1` gives `~18.0.0-rc.1`.

A later `.patch` replaces `requiredVersion` whole, so write every field you want. `{ floor: false }` written after `{ range: '^' }` gives `~`, the default range.

## <a id="override"></a> Overriding the version

`version` inside `requiredVersion` replaces the installed version: the record publishes it, and the range derives from it:

```js
// published: version 17.0.0, requiredVersion ^17.0.0
.override({ '@angular/core': { requiredVersion: { version: '17.0.0', range: '^' } } })
```

The override must be an exact version. It also builds a package whose `package.json` has no `version`, which otherwise throws.

## <a id="version-check"></a> The version check

Every range, written, declared or derived, must accept the record's own `version`, as the runtime checks it. A range that doesn't fails the build, naming the package, the version and the range, instead of publishing a record the runtime would refuse or duplicate.

A common case is a range a sub-project declares while the workspace root installs another version (pnpm without hoisting). Fix it by:

- hoisting the dependency, so the root installs the version in range;
- installing a version in range at the root;
- or deriving the range from what is installed: `.patch(['rxjs'], { requiredVersion: { range: '~' } })`.

## <a id="mappings"></a> Mappings and custom entries

- **A shared mapping** takes the same `requiredVersion`. Its `version` is what the library provides and must be exact: set it with `version` or `requiredVersion: { version }`, or core reads the first `package.json` with a version from the library up to the workspace root. There is no declared range, so `'auto'` gives `~` on the version, floored (`1.2.3` gives `~1.2.0`). See [Sharing Monorepo Libraries → Versions](shared-mappings.md#versions).
- **A custom entry** publishes its own `version`, as semver normalizes it (`'v1.2.3'` gives `1.2.3`), with `~` on it, floored.
