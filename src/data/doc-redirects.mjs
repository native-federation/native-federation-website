import { readdirSync } from 'node:fs';
import path from 'node:path';

/**
 * Maps every pre-split `/docs/<page>` URL onto its versioned replacement, so inbound links
 * and search results keep working after the v3/v4 fork. Read from disk at config load
 * because astro.config cannot query the content collection.
 *
 * v4 wins on collision; a page that survives only in v3 (example) redirects there instead.
 */
const CONTENT_BASE = path.join('src', 'content', 'docs');

const ORCHESTRATOR_V3_REMOVED = [
	'architecture',
	'configuration',
	'event-registry',
	'getting-started',
	'module-federation',
	'pooling',
	'security',
	'version-resolver',
];

// Pages that exist only in v3 now, with the page that replaces them in v4.
const V4_REMOVED = {
	'ssr-hydration': '/docs/v4/angular-adapter/ssr/',
	'component-libs': '/docs/v4/angular-adapter/',
	documentation: '/resources/',
};

function docIds(version) {
	const root = path.join(CONTENT_BASE, version);
	const ids = [];
	const walk = (dir) => {
		for (const entry of readdirSync(dir, { withFileTypes: true })) {
			const abs = path.join(dir, entry.name);
			if (entry.isDirectory()) walk(abs);
			else if (entry.name.endsWith('.md')) {
				const rel = path.relative(root, abs).split(path.sep).join('/');
				ids.push(rel.replace(/\.md$/, '').replace(/(^|\/)index$/, ''));
			}
		}
	};
	walk(root);
	return ids;
}

export function docRedirects() {
	const redirects = { '/docs': '/docs/v4/getting-started/' };
	for (const version of ['v3', 'v4']) {
		for (const id of docIds(version)) redirects[`/docs/${id}`] = `/docs/${version}/${id}/`;
	}
	// runtime-v3.md was absorbed as the v3 tree's angular-adapter/runtime, so it has no
	// versioned counterpart to derive this from.
	redirects['/docs/angular-adapter/runtime-v3'] = '/docs/v3/angular-adapter/runtime/';
	// The v3 orchestrator section collapsed to a single opt-in page; its former deep pages
	// were verbatim copies of the v4 ones, so send them there.
	for (const page of ORCHESTRATOR_V3_REMOVED) {
		redirects[`/docs/v3/orchestrator/${page}`] = `/docs/v4/orchestrator/${page}/`;
	}
	for (const [page, target] of Object.entries(V4_REMOVED)) {
		redirects[`/docs/${page}`] = target;
		redirects[`/docs/v4/${page}`] = target;
	}
	return redirects;
}
