import type { NavSection } from './nav';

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
		section: 'Custom adapter',
		items: [
			{ label: 'Build Process', id: 'core/build-process' },
			{ label: 'Build Adapters', id: 'core/build-adapters' },
			{ label: 'API Reference', id: 'core/api-reference' },
		],
	},
];
