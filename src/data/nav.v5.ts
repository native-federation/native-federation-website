import type { NavSection } from './nav';

export const navV5: NavSection[] = [
	{
		section: 'Getting Started',
		items: [
			{ label: 'Overview', id: 'core' },
			{ label: 'Try v5', id: 'core/getting-started' },
			{ label: 'Migration from v4', id: 'migration' },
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
			{ label: 'Node.js / SSR', id: 'orchestrator/node' },
			{ label: 'Module Federation', id: 'orchestrator/module-federation' },
			{ label: 'Security & SRI', id: 'orchestrator/security' },
		],
	},
	{
		section: 'Core',
		items: [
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
