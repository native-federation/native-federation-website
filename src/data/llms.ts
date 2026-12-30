import { getCollection } from 'astro:content';
import { navFor, type Version } from './nav';

const SITE = 'https://native-federation.com';

const INTRO = `> Native Federation is a browser-native implementation of Module Federation for building Micro Frontends using web standards (ESM + Import Maps). It provides a shared API across build tools (esbuild, Angular CLI, Vite) and a runtime that wires remotes into a host via a generated import map.

This file indexes the Native Federation documentation for LLMs and AI coding tools. Each link points to a standalone markdown version of the corresponding docs page, mirroring the site's folder structure.`;

const LAYERS_V4 = `The ecosystem is split into four layers, plus a communication package:

- **Core** (\`@softarc/native-federation\`) — the tooling-agnostic builder that consumes a \`federation.config.mjs\` and produces a \`remoteEntry.json\` plus an import map.
- **Orchestrator** (\`@softarc/native-federation-orchestrator\`) — the host-side runtime: version negotiation across many remotes, caching, and SRI verification.
- **Adapters** — wire the core into a specific build tool (esbuild, Vite, Angular CLI).
- **Runtime** (\`@softarc/native-federation-runtime\`) — the classic host runtime the Orchestrator replaces; end-of-life.
- **Communication** (\`@softarc/native-federation-communication\`) — a page-wide channel bus (\`globalThis.__NF_BUS__\`) shared by every micro frontend; supersedes the Orchestrator's event registry.`;

const LAYERS_V3 = `The v3 ecosystem is split into three layers:

- **Core** (\`@softarc/native-federation@3.x\`) — the tooling-agnostic builder that consumes a \`federation.config.js\` and produces a \`remoteEntry.json\` plus an import map.
- **Adapters** — wire the core into a specific build tool (Angular CLI, esbuild, Vite).
- **Runtime** (\`@softarc/native-federation-runtime@3.x\`) — the host-side browser library: it merges every remote's entry into one import map and resolves \`loadRemoteModule()\` against it.

The v4 **Orchestrator** (\`@softarc/native-federation-orchestrator\`) reads the same \`remoteEntry.json\` contract and can be opted into on v3; its reference lives in the v4 tree.`;

// `{id}` becomes the markdown URL of that page; an unknown id fails the build.
const READING_PATHS: Partial<Record<Version, string>> = {
	v4: `## Where to start

Read only what your task needs. For any other task, choose a page by its description below.

- **First app with Angular:** [Getting Started]({angular-adapter/getting-started}), then [Runtime]({angular-adapter/runtime}) to load remotes from the host. To change what is shared, read [Angular Config]({angular-adapter/configuration}): import the config helpers from the adapter, not from the core as the Core pages show.
- **First app with React or another framework, using esbuild:** [Getting Started]({adapters/esbuild/getting-started}) for a remote and a plain HTML host. If the host is itself a framework app, read "Host with its own shared packages" in [Orchestrator]({orchestrator/getting-started}). For a framework that needs an esbuild plugin, such as Vue, read [Adapter Configuration]({adapters/esbuild/configuration}).
- **Remotes that deploy separately:** "Releasing a remote" in [Orchestrator]({orchestrator/getting-started}), "Per-Package Options" in [Sharing Dependencies]({core/sharing}) for version ranges, and "Priority rules" in [Version Resolver]({orchestrator/version-resolver}) for which version wins. Remotes on another origin must send CORS headers. If the host sets \`storage\`, also read "Remote cache override behavior" in Version Resolver. If the remotes share packages that must match, such as \`@angular/*\` or \`react\` and \`react-dom\`, read "Do you need it?" in [Dependency Pooling]({orchestrator/pooling}).
- **Monorepo with shared libraries:** "sharedMappings" in [federation.config.mjs]({core/configuration}). If its apps deploy separately, also read "Shared mappings" in [Sharing Dependencies]({core/sharing}).
- **Something fails:** look up the error text or symptom in [Troubleshooting]({faq}).`,
	v5: `## Where to start

The esbuild adapter is the only one published for v5 so far. Angular builds have to stay on v4.

- **Try v5:** [Getting Started]({core/getting-started}) builds a remote with the esbuild adapter and loads it in an HTML page.
- **Load v5 remotes, or v4 and v5 remotes together, in a host:** [Orchestrator]({orchestrator/getting-started}).
- **Move an existing project:** [Migration from v4]({migration}). Upgrade hosts before remotes.
- **Write an adapter:** [Build Adapters]({core/build-adapters}).`,
};

const HEADERS: Record<Version, string> = {
	v5: `# Native Federation (v5 — preview)

${INTRO}

This index covers the **v5 preview** of the core package (\`@softarc/native-federation\`) and the Orchestrator (\`@softarc/native-federation-orchestrator\`). It tracks a pre-release and may change before it ships. The current documentation is indexed at ${SITE}/llms.txt.`,
	v4: `# Native Federation (v4)

${INTRO}

${LAYERS_V4}

Documentation for the previous major is indexed separately at ${SITE}/docs/v3/llms.txt.

A preview of the next major (v5, pre-release) is indexed at ${SITE}/docs/v5/llms.txt. Use it only when the project is on v5.`,
	v3: `# Native Federation (v3 — legacy)

${INTRO}

${LAYERS_V3}

This index covers the **v3** documentation only. Pages that exist for v4 alone are absent here. The current documentation is indexed at ${SITE}/llms.txt.`,
};

// Keyed by version-relative page id. Pages without an entry are listed without a suffix,
// matching the hand-written file this generator replaces.
const DESCRIPTIONS: Record<string, string> = {
	'getting-started': "switchboard linking to every section's getting-started page",
	architecture: 'how hosts, remotes, the builder, and the runtime fit together',
	'mental-model': 'core concepts for reasoning about Native Federation',
	terminology: 'glossary of host, remote, shared, exposed, import map, etc.',
	tutorial: 'build an Angular host and remote, end to end',
	example: 'the original webpack Module Federation plugin example, migrated to Native Federation',
	'v3-vs-v4': 'what changed between majors',
	migration: 'upgrade steps from v3',

	orchestrator: 'what the orchestrator solves and when to use it',
	'orchestrator/getting-started':
		'load remotes in a host: the quickstart script, a custom setup, `loadRemoteModule`, and how to release a remote',
	'orchestrator/architecture': 'how it works at runtime: the steps, what it caches and the generated import map',
	'orchestrator/configuration': 'every config option',
	'orchestrator/version-resolver': 'how shared-dependency version conflicts are resolved',
	'orchestrator/pooling':
		'keep packages that must have matching versions together; matters when remotes deploy separately',
	'orchestrator/event-registry':
		'`window.__NF_REGISTRY__` — race-free init, cross-MFE resources and event streams; deprecated in favour of the communication bus',
	'orchestrator/node': '`initNodeFederation` and the `module.register()` loader hook',
	'orchestrator/module-federation':
		"`createGetShared` — bridge resolved singletons into webpack Module Federation's `shared` config",
	'orchestrator/security': 'subresource integrity for remote entries and their chunks',
	runtime: 'the end-of-life classic runtime and the gaps that motivated the Orchestrator',

	communication: 'the page-wide channel bus for micro frontends — what it solves and a quick start',
	'communication/getting-started': 'install the bus in the host (bundler or script tag), state channels and commands',
	'communication/api': 'entry points, `emit`, `on`, `peek`, `tap`, `connectTransport`, transports, setup functions, delivery rules and pitfalls',
	'communication/typing': 'checked channels via the `Channels` interface, typed handles, strict names',
	'communication/recipes': 'any framework, custom elements, React, RxJS, `firstValue`, `values`, SSR, React Native ↔ WebView and testing',
	'communication/multiple-copies': 'how every copy shares one `__NF_BUS__`, the protocol, other runtimes and the 4.x compatibility promises',
	'communication/cross-tab': 'sharing channels between same-origin tabs with `broadcastChannelTransport`',
	'communication/migrating-from-registry': 'moving from the orchestrator\'s `__NF_REGISTRY__` to the bus',

	core: 'what the core package does and its public surface',
	'core/getting-started': 'install, minimal config, wire the builder',
	'core/configuration': 'every option on `withNativeFederation`',
	'core/sharing': '`share`, `shareAll`, secondary entry points',
	'core/build-process': 'the `federationBuilder` lifecycle including watch mode',
	'core/caching': 'how the builder caches shared bundles, and how to clear a stale or corrupted cache',
	'core/build-adapters': 'the `NFBuildAdapter` contract',
	'core/artifacts': '`remoteEntry.json` and the generated import map',
	'core/api-reference': 'exported functions and types',

	adapters: 'which adapters exist and when to use each',
	'adapters/build-your-own': 'implement `NFBuildAdapter` for a new bundler',
	'adapters/esbuild': 'the framework-agnostic reference build adapter',
	'adapters/esbuild/getting-started': 'a complete build script for a host and a remote',
	'adapters/esbuild/builder': 'the adapter-provided builder',
	'adapters/esbuild/configuration': 'every field on the adapter config',
	'adapters/esbuild/react-interop': 'working with CommonJS and React ecosystems',

	'angular-adapter': 'the builder, schematics and helpers that integrate with the Angular CLI',
	'angular-adapter/getting-started': 'scaffold a host and a remote with `ng add`',
	'angular-adapter/builder': 'the Angular CLI builder',
	'angular-adapter/schematics': '`ng add` and generators',
	'angular-adapter/configuration': 'the config entry point and the generated federation config',
	'angular-adapter/runtime': 'Angular-specific runtime helpers',
	'angular-adapter/ssr': 'server-side rendering with federated remotes',
	'angular-adapter/i18n': 'Angular internationalization integration',
	'angular-adapter/localization': '`@angular/common/locales` data and `shareAngularLocales`',
	'angular-adapter/custom-builder': 'wrapping the builder factory in your own Architect builder',
	'angular-adapter/migration-v4': 'the Angular-specific upgrade steps',

	'ssr-hydration': 'general SSR patterns',
	'native-and-module-federation': 'interop and differences',
	'component-libs': 'sharing component libraries',
	devtools: 'the read-only Chrome and Firefox DevTools panel for v4 Orchestrator apps — what it shows, install, what it cannot tell you',
	faq: 'common questions and pitfalls',
	documentation: 'the blog series behind these docs',
	workshop: 'the architecture workshop material',
};

// Ids whose page means something different per version. Consulted before DESCRIPTIONS.
const VERSION_DESCRIPTIONS: Partial<Record<Version, Record<string, string>>> = {
	v4: {
		faq: 'look up an error text or symptom; read only when something fails',
		core: 'what the core package does; read only to write an adapter or work on Native Federation itself',
		'core/configuration': 'every option on `withNativeFederation`, including `sharedMappings` for monorepo libraries',
		'core/sharing': 'share npm packages with `fromPackageJson`: `singleton`, `strictVersion`, version ranges, secondary entry points',
		'adapters/esbuild/getting-started': 'build a React remote and load it in a plain HTML page',
		'angular-adapter/configuration':
			'what to import in an Angular `federation.config.mjs`, the Angular skip list, and the generated config',
		'angular-adapter/runtime': '`initFederation`, `loadRemoteModule`, the manifest, and dynamic remotes',
		'core/getting-started': 'call the core builder from your own build script, without an adapter\'s builder',
	},
	v5: {
		migration: 'upgrade from v4: the order for hosts and remotes, every removed config form with its replacement, and the adapter contract changes',
		core: 'preview status, why v5, and what the core package does',
		'orchestrator/getting-started':
			'load v5 and v4 remotes in a host: which quickstart file to use, `initFederation` and `loadRemoteModule`',
		'core/getting-started': 'try v5 end to end: a remote, a build script with the esbuild adapter and a plain HTML host',
		'core/configuration': 'every top-level field on `withNativeFederation`',
		'core/sharing': '`fromPackageJson`, per-package options, custom entries, pools, chunks and preloading',
		'core/shared-mappings': 'sharing monorepo libraries: `fromTsConfig`, mapping packages, versions and the hand-written `sharedMappings` object',
		'core/publishing': 'the import walk, `secondaries` and the bare-import check',
		'core/versions': '`requiredVersion`, floored ranges, version overrides and the build-time version check',
		'core/build-process': 'the `federationBuilder` lifecycle, `NFAdapterOptions` and watch mode',
		'core/caching': 'how built shared bundles are cached, the cache key and resetting it',
		'core/build-adapters': 'the `NFBuildAdapter` contract: `NFBundleOptions`, `NFBundleResult` and `sharedCacheKey`',
		'core/artifacts': 'the v5 `remoteEntry.json` format, `nf-graph.json`, the import map and file names',
		'core/api-reference': 'the exports of the main, /config, /domain and /internal entry points',
	},
	v3: {
		runtime: '`@softarc/native-federation-runtime` — v3\'s default host runtime',
		'runtime/getting-started': 'install, es-module-shims, the bootstrap split, first remote',
		'runtime/init-federation': 'manifest URLs, `deployUrl`, `cacheTag`, error behaviour',
		'runtime/load-remote-module': 'both call forms, lazy registration, fallbacks',
		'runtime/import-map': 'root imports, per-remote scopes, the externals registry',
		'runtime/api-reference': 'every export and the global registry',
		orchestrator: 'the v4 runtime as an opt-in on v3 — what it adds and what v3 builds cannot use',
		'core/build-adapters': 'the `BuildAdapter` contract',
		'core/build-process': 'what `buildForFederation` does, rebuilds, and the bundle cache',
	},
};

/**
 * Builds the llms.txt body for one version from that version's sidebar tree, so the index and
 * the navigation can never disagree about which pages exist. Links point at the raw markdown
 * sources emitted next to the HTML by the raw-md integration.
 */
export async function buildLlmsTxt(version: Version): Promise<string> {
	const docs = await getCollection('docs');
	const sourceOf = new Map(
		docs
			.filter((entry) => entry.id.startsWith(`${version}/`))
			.map((entry) => [entry.id.slice(version.length + 1), entry.filePath!.replace(/^src\/content\/docs\//, '')]),
	);

	const urlOf = (id: string) => {
		if (!sourceOf.has(id)) throw new Error(`llms.txt links to '${id}', which is not a ${version} page.`);
		return `${SITE}/docs/${sourceOf.get(id)}`;
	};
	const readingPaths = READING_PATHS[version]?.replace(/\{([^}]+)\}/g, (_, id) => urlOf(id)) ?? '';

	const sections = navFor(version).map((group) => {
		const lines = group.items
			// Cross-version pointers are indexed by the other version's file.
			.filter((item) => !item.href && sourceOf.has(item.id))
			.map((item) => {
				const description = VERSION_DESCRIPTIONS[version]?.[item.id] ?? DESCRIPTIONS[item.id];
				return `- [${item.label}](${urlOf(item.id)})${description ? `: ${description}` : ''}`;
			});
		// A section of only cross-version pointers has nothing to index here.
		return lines.length ? `## ${group.section}\n\n${lines.join('\n')}` : '';
	});

	return `${[HEADERS[version], readingPaths, ...sections].filter(Boolean).join('\n\n')}\n`;
}
