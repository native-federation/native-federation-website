import type { NavSection } from './nav';

// v5 is a preview of core only; the other packages are still documented in the v4 tree.
export const navV5: NavSection[] = [
	{
		section: 'Core',
		items: [
			{ label: 'Overview', id: 'core' },
			{ label: 'Migration from v4', id: 'migration' },
			{ label: 'Getting Started', id: 'core/getting-started' },
			{ label: 'federation.config', id: 'core/configuration' },
			{ label: 'Sharing Dependencies', id: 'core/sharing' },
			{ label: 'Sharing Monorepo Libraries', id: 'core/shared-mappings' },
			{ label: 'What Gets Published', id: 'core/publishing' },
			{ label: 'Versions', id: 'core/versions' },
			{ label: 'Caching', id: 'core/caching' },
			{ label: 'Build Artifacts', id: 'core/artifacts' },
		],
	},
	{
		section: 'For adapter authors',
		items: [
			{ label: 'Build Process', id: 'core/build-process' },
			{ label: 'Build Adapters', id: 'core/build-adapters' },
			{ label: 'API Reference', id: 'core/api-reference' },
		],
	},
	{
		section: 'Other packages (v4 docs)',
		items: [
			{ label: 'Orchestrator (v4) ↗', id: 'orchestrator', href: '/docs/v4/orchestrator/' },
			{ label: 'Angular Adapter (v4) ↗', id: 'angular-adapter', href: '/docs/v4/angular-adapter/' },
			{ label: 'esbuild Adapter (v4) ↗', id: 'adapters/esbuild', href: '/docs/v4/adapters/esbuild/' },
			{ label: 'Communication (v4) ↗', id: 'communication', href: '/docs/v4/communication/' },
		],
	},
];
