# Localization

> Configure Angular locale data loading with Native Federation — the ignoreUnusedDeps default and the shareAngularLocales fallback.

Angular ships per-locale data (numbers, dates, plural rules) under `@angular/common/locales`. These files don't follow standard package exports, so the share helpers can't pick them up automatically. The Angular adapter has two ways to handle them; new projects get the recommended one by default.

## Recommended: `ignoreUnusedDeps`

Locale data loading is automatic when `features.ignoreUnusedDeps` is on:

```ts
export default withNativeFederation({
  // ...
  features: {
    ignoreUnusedDeps: true,
  },
});
```

The core scans your entry points and only ships the locale files you actually import — no manual list, no surprises. New v4 projects get this enabled by default.

## Fallback: `shareAngularLocales`

If you can't enable `ignoreUnusedDeps`, declare the locales explicitly:

```ts
import {
  withNativeFederation,
  shareAll,
  shareAngularLocales,
} from '@angular-architects/native-federation/config';

export default withNativeFederation({
  name: 'mfe1',
  shared: {
    ...shareAll({ singleton: true, strictVersion: true, requiredVersion: 'auto' }),
    ...shareAngularLocales(['en', 'de', 'fr']),
  },
});
```

`shareAngularLocales` generates one shared entry per locale (`@angular/common/locales/<key>`), published at the installed `@angular/common` version.

### Options

```ts
shareAngularLocales(keys: string[], opts?: {
  config?: ExternalConfig;
  legacy?: boolean;
  pool?: string;
  build?: ExternalConfig['build'];
})
```

- **`keys`** — locale codes to share. Anything available under `@angular/common/locales`.
- **`opts.config`** — overrides the per-entry shared config. Defaults to `{ singleton: true, strictVersion: true, requiredVersion: 'auto' }`.
- **`opts.legacy`** — use the old `.mjs` filenames instead of `.js`. Only relevant for older `@angular/common` versions.
- **`opts.pool`**, **`opts.build`** — win over the same fields in `config`. Set them the way `@angular/common` is shared, so the locales join its pool and its bundle. With a different `build`, the locale lands in a second bundle and the remote publishes a second `@angular/common` record:

```ts
shared: {
  ...shareAll({ singleton: true, strictVersion: true, requiredVersion: 'auto', build: 'package' }),
  ...shareAngularLocales(['en', 'de', 'fr'], { build: 'package' }),
},
```

When `@angular/common` is in a [pool](../orchestrator/pooling.md), pass the same label as `pool`.

## Related

- [I18N](i18n.md) — Angular's `i18n` + translation pipeline integration.
- [Builder → Dev server](builder.md#dev-server--hot-reload) — reload the shell automatically when a remote rebuilds.
- [Core configuration → features](../core/configuration.md#feature-flags) — the canonical reference for `ignoreUnusedDeps`.
