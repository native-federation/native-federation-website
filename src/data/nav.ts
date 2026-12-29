import { navV3 } from './nav.v3';
import { navV4 } from './nav.v4';
import { navV5 } from './nav.v5';

export const VERSIONS = ['v5', 'v4', 'v3'] as const;
export type Version = (typeof VERSIONS)[number];

export const DEFAULT_VERSION: Version = 'v4';
/** Versions whose docs track a pre-release; their pages carry a preview banner. */
export const PREVIEW_VERSIONS: readonly Version[] = ['v5'];

export const VERSION_LABELS: Record<Version, string> = {
	v5: 'v5 (preview)',
	v4: 'v4 (current)',
	v3: 'v3',
};

// The v5 tree has no top-level getting-started page; it opens on the core overview.
const VERSION_ROOTS: Record<Version, string> = { v5: 'core', v4: 'getting-started', v3: 'getting-started' };

/** The landing page of a version tree: the fallback when a page has no counterpart there. */
export const versionRoot = (version: Version): string => VERSION_ROOTS[version];

export interface NavItem {
	label: string;
	/** Version-relative clean URL (rendered as `/docs/${version}/${id}/`). */
	id: string;
	/** Absolute href for cross-version links; when set, `id` is not used to build the URL. */
	href?: string;
}

export interface NavSection {
	section: string;
	items: NavItem[];
}

const trees: Record<Version, NavSection[]> = { v3: navV3, v4: navV4, v5: navV5 };

export const navFor = (version: Version): NavSection[] => trees[version];

export const isVersion = (value: string): value is Version =>
	(VERSIONS as readonly string[]).includes(value);
