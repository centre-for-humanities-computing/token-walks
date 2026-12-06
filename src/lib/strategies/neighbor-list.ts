/**
 * Page the stored neighbourhood of one token for the inspector's list.
 *
 * Reads `provider.neighborsOf(token)` directly — the provider's distance
 * order, not `resolveNeighbors` — and shows raw distance, never a softmax
 * weight: weights are only meaningful within the strategy's top-$k$.
 *
 * Pure function over a provider-shaped object: no worker, no DOM.
 */

import type { WordNetCategory } from '../wordnet/loader.js';
import type { WordNetTable } from '../wordnet/table.js';
import type { NeighborListEntry, NeighborListPage } from '../workers/trajectory.protocol.js';

/** Rows per page in the inspector's neighbourhood list. */
export const NEIGHBOR_LIST_PAGE_SIZE = 25;

/** One entry a list source yields; WordNet adds the sampled-edge provenance. */
export interface NeighborListSourceEntry {
	id: number;
	dist?: number;
	category?: WordNetCategory;
	synset?: string;
	edge?: number;
}

/** The slice of a list source the page builder reads. */
export interface NeighborListSource {
	neighborsOf(token: number): readonly NeighborListSourceEntry[];
}

/**
 * Name the edge behind each cell of a column's trace slice.
 *
 * `-1` cells stay `undefined`, so the chain keeps the plain token title
 * wherever the step took no WordNet edge.
 */
export function buildStepLabels(table: WordNetTable, trace: Int32Array): (string | undefined)[] {
	const labels = new Array<string | undefined>(trace.length);
	const { bundle } = table;
	for (let i = 0; i < trace.length; i++) {
		const edge = trace[i]!;
		if (edge < 0) continue;
		const category = bundle.meta.categoryOrder[bundle.categories[edge]!];
		const synset = table.synset(bundle.targetSynset[edge]!)?.label;
		if (category && synset) labels[i] = `${category} → ${synset}`;
	}
	return labels;
}

/**
 * Return one `offset`/`limit` window of the token's stored list, nearest
 * first. `total` is the full stored length; `maxDist` spans that whole list
 * so a chip's bar keeps its relative length as the window turns and pages
 * load. `hasNeighborhood` is false without a provider.
 */
export function buildNeighborListPage(
	provider: NeighborListSource | null,
	tokenId: number,
	offset: number,
	limit: number,
	labelOf: (id: number) => string,
): NeighborListPage {
	if (!provider) {
		return { entries: [], total: 0, hasNeighborhood: false };
	}

	const stored = provider.neighborsOf(tokenId);
	let maxDist: number | undefined;
	for (const e of stored) {
		if (e.dist === undefined) continue;
		maxDist = Math.max(maxDist ?? 0, e.dist);
	}
	const page: NeighborListPage = {
		entries: stored.slice(offset, offset + limit).map((e) => {
			const entry: NeighborListEntry = { id: e.id, label: labelOf(e.id) };
			if (e.dist !== undefined) entry.dist = e.dist;
			if (e.category !== undefined) entry.category = e.category;
			if (e.synset !== undefined) entry.synset = e.synset;
			if (e.edge !== undefined) entry.edge = e.edge;
			return entry;
		}),
		total: stored.length,
		hasNeighborhood: true,
	};
	if (maxDist !== undefined) page.maxDist = maxDist;
	return page;
}
