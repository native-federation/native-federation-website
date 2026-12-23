import type { NavSection } from './nav';

export const navV4: NavSection[] = [
	{
		section: 'Getting Started',
		items: [
			{ label: 'Overview', id: 'getting-started' },
			{ label: 'Architecture Overview', id: 'architecture' },
			{ label: 'The Mental Model', id: 'mental-model' },
			{ label: 'Terminology', id: 'terminology' },
			{ label: 'Tutorial', id: 'tutorial' },
			{ label: 'v3 vs v4', id: 'v3-vs-v4' },
			{ label: 'Migration to v4', id: 'migration' },
		],
	},
	{
		section: 'Runtime / Orchestrator',
		items: [
			{ label: 'Overview', id: 'orchestrator' },
			{ label: 'Getting Started', id: 'orchestrator/getting-started' },
			{ label: 'Architecture', id: 'orchestrator/architecture' },
			{ label: 'Configuration', id: 'orchestrator/configuration' },
			{ label: 'Version Resolver', id: 'orchestrator/version-resolver' },
			{ label: 'Dependency Pooling', id: 'orchestrator/pooling' },
			{ label: 'Event Registry', id: 'orchestrator/event-registry' },
			{ label: 'Node.js / SSR', id: 'orchestrator/node' },
			{ label: 'Module Federation', id: 'orchestrator/module-federation' },
			{ label: 'Security & SRI', id: 'orchestrator/security' },
			{ label: 'Legacy Runtime', id: 'runtime' },
		],
	},
	{
		section: 'Communication',
		items: [
			{ label: 'Overview', id: 'communication' },
			{ label: 'Getting Started', id: 'communication/getting-started' },
			{ label: 'API', id: 'communication/api' },
			{ label: 'Typing', id: 'communication/typing' },
			{ label: 'Recipes', id: 'communication/recipes' },
			{ label: 'Multiple Copies', id: 'communication/multiple-copies' },
			{ label: 'Cross-tab', id: 'communication/cross-tab' },
			{ label: 'Migrating from the Registry', id: 'communication/migrating-from-registry' },
		],
	},
	{
		section: 'Core',
		items: [
			{ label: 'federation.config.mjs', id: 'core/configuration' },
			{ label: 'Sharing Dependencies', id: 'core/sharing' },
			{ label: 'Caching', id: 'core/caching' },
		],
	},
	{
		section: 'Adapters',
		items: [{ label: 'Overview', id: 'adapters' }],
	},
	{
		section: 'esbuild Adapter',
		items: [
			{ label: 'Overview', id: 'adapters/esbuild' },
			{ label: 'Getting Started', id: 'adapters/esbuild/getting-started' },
			{ label: 'Builder', id: 'adapters/esbuild/builder' },
			{ label: 'Adapter Configuration', id: 'adapters/esbuild/configuration' },
			{ label: 'React & CJS Interop', id: 'adapters/esbuild/react-interop' },
		],
	},
	{
		section: 'Angular Adapter',
		items: [
			{ label: 'Overview', id: 'angular-adapter' },
			{ label: 'Getting Started', id: 'angular-adapter/getting-started' },
			{ label: 'Builder', id: 'angular-adapter/builder' },
			{ label: 'Schematics', id: 'angular-adapter/schematics' },
			{ label: 'Angular Config', id: 'angular-adapter/configuration' },
			{ label: 'Runtime', id: 'angular-adapter/runtime' },
			{ label: 'SSR & Hydration', id: 'angular-adapter/ssr' },
			{ label: 'I18N', id: 'angular-adapter/i18n' },
			{ label: 'Localization', id: 'angular-adapter/localization' },
			{ label: 'Custom Builder', id: 'angular-adapter/custom-builder' },
			{ label: 'Migration to v4', id: 'angular-adapter/migration-v4' },
		],
	},
	{
		section: 'Guides',
		items: [
			{ label: 'SSR & Hydration', id: 'ssr-hydration' },
			{ label: 'Native & Module Federation', id: 'native-and-module-federation' },
			{ label: 'Component Libs', id: 'component-libs' },
		],
	},
	{
		section: 'DevTools',
		items: [{ label: 'Browser Extension', id: 'devtools' }],
	},
	{
		section: 'Contributors',
		items: [
			{ label: 'Core Overview', id: 'core' },
			{ label: 'Core Getting Started', id: 'core/getting-started' },
			{ label: 'Build Process', id: 'core/build-process' },
			{ label: 'Build Artifacts', id: 'core/artifacts' },
			{ label: 'Build Adapters', id: 'core/build-adapters' },
			{ label: 'Build Your Own Adapter', id: 'adapters/build-your-own' },
			{ label: 'Core API Reference', id: 'core/api-reference' },
		],
	},
	{
		section: 'Reference',
		items: [
			{ label: 'Blog Series', id: 'documentation' },
			{ label: 'Architecture Workshop', id: 'workshop' },
			{ label: 'Troubleshooting', id: 'faq' },
		],
	},
];
