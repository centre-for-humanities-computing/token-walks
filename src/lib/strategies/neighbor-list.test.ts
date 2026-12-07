import { describe, it, expect } from 'vitest';
import {
	buildNeighborListPage,
	buildStepLabels,
	NEIGHBOR_LIST_PAGE_SIZE,
} from './neighbor-list.js';
import { EditDistanceModel } from './distance-model.js';
import { NeighborhoodProvider } from './neighborhood.js';
import type { NeighborEntry } from './neighborhood.js';
import { createWordNetListProvider } from './wordnet.js';
import { createWordNetTable } from '../wordnet/table.js';
import { fixtureBundle, fixtureWords, type FixtureEdge } from '../wordnet/test-fixture.js';

/** Provider stub: a fixed distance-sorted list. */
function fakeProvider(entries: readonly NeighborEntry[]) {
	return {
		neighborsOf: () => entries,
	} satisfies Pick<NeighborhoodProvider, 'neighborsOf'>;
}

const labelOf = (id: number): string => `t${id}`;

describe('buildNeighborListPage', () => {
	const stored: NeighborEntry[] = Array.from({ length: 30 }, (_, i) => ({ id: i + 100, dist: i }));
	const provider = fakeProvider(stored);

	it('keeps provider order, labels each row and shows raw distance', () => {
		const { entries } = buildNeighborListPage(provider, 0, 0, 5, labelOf);
		expect(entries).toEqual(stored.slice(0, 5).map((e) => ({ ...e, label: `t${e.id}` })));
	});

	it('pages with no gaps or duplicates and a short last page', () => {
		const pages = [0, 25].map((offset) =>
			buildNeighborListPage(provider, 0, offset, NEIGHBOR_LIST_PAGE_SIZE, labelOf),
		);
		expect(pages.map((p) => p.entries.length)).toEqual([25, 5]);
		expect(pages.flatMap((p) => p.entries.map((e) => e.id))).toEqual(stored.map((e) => e.id));
		expect(pages[0]!.total).toBe(30);
	});

	it('scales bars to the whole stored list, not the visible page', () => {
		expect(buildNeighborListPage(provider, 0, 0, 5, labelOf).maxDist).toBe(29);
		expect(buildNeighborListPage(provider, 0, 25, 5, labelOf).maxDist).toBe(29);
	});

	it('keeps total independent of the window and empty past the end', () => {
		const page = buildNeighborListPage(provider, 0, 999, NEIGHBOR_LIST_PAGE_SIZE, labelOf);
		expect(page).toMatchObject({ entries: [], total: 30, hasNeighborhood: true });
	});

	it('reports no neighbourhood without a provider', () => {
		expect(buildNeighborListPage(null, 0, 0, NEIGHBOR_LIST_PAGE_SIZE, labelOf)).toMatchObject({
			entries: [],
			hasNeighborhood: false,
		});
	});

	it('keeps a provider-backed empty list distinct from no provider', () => {
		const empty = fakeProvider([]);
		expect(buildNeighborListPage(empty, 0, 0, NEIGHBOR_LIST_PAGE_SIZE, labelOf)).toMatchObject({
			entries: [],
			total: 0,
			hasNeighborhood: true,
		});
	});
});

describe('buildNeighborListPage on the WordNet bundle', () => {
	// dog's row: canine (hypernym), animal (hypernym), puppy (synonym), canine (hyponym).
	const edges: FixtureEdge[][] = [
		[
			[1, 0, 0, 2],
			[2, 0, 0, 3],
			[3, 2, 0, 4],
			[1, 1, 0, 2],
		],
	];
	const table = createWordNetTable(fixtureBundle(edges), fixtureWords);
	const provider = createWordNetListProvider(table);

	it('keeps the first edge per target and leaves sampling untouched', () => {
		const page = buildNeighborListPage(provider, 0, 0, NEIGHBOR_LIST_PAGE_SIZE, labelOf);
		expect(page.total).toBe(3);
		expect(page.hasNeighborhood).toBe(true);
		expect(page.entries).toEqual([
			{
				id: 1,
				label: 't1',
				category: 'hypernym',
				synset: 'canine (n.)',
				edge: 0,
			},
			{ id: 2, label: 't2', category: 'hypernym', synset: 'animal (n.)', edge: 1 },
			{ id: 3, label: 't3', category: 'synonym', synset: 'puppy (n.)', edge: 2 },
		]);
		expect(page.entries.every((e) => e.dist === undefined)).toBe(true);
		expect(page.maxDist).toBeUndefined();
		expect(table.lookup(0).map((r) => r.target)).toEqual([1, 2, 3, 1]);
	});

	it('names each traced step and leaves -1 steps plain', () => {
		const trace = Int32Array.from([-1, 0, 2, -1]);
		expect(buildStepLabels(table, trace)).toEqual([
			undefined,
			'hypernym → canine (n.)',
			'synonym → puppy (n.)',
			undefined,
		]);
	});

	it('pages without changing the order and reports an empty row as a real page', () => {
		expect(buildNeighborListPage(provider, 0, 2, 2, labelOf).entries.map((e) => e.edge)).toEqual([
			2,
		]);
		expect(buildNeighborListPage(provider, 7, 0, 2, labelOf)).toMatchObject({
			entries: [],
			total: 0,
			hasNeighborhood: true,
		});
	});
});

describe('buildNeighborListPage on the lexical provider', () => {
	const vocab = ['cat', 'cats', 'car', 'cart', 'dog', 'dogs', 'frog', 'log'];
	const provider = new NeighborhoodProvider(new EditDistanceModel(vocab), 2, { maxStored: 200 });
	const labelOf = (id: number): string => vocab[id]!;

	it('pages the real provider list with no gaps and resolved labels', () => {
		const stored = provider.neighborsOf(0);
		expect(stored.length).toBeGreaterThan(2);
		const seen: number[] = [];
		for (let offset = 0; offset < stored.length; offset += 2) {
			const page = buildNeighborListPage(provider, 0, offset, 2, labelOf);
			expect(page.total).toBe(stored.length);
			expect(page.entries.every((e) => e.label.length > 0)).toBe(true);
			seen.push(...page.entries.map((e) => e.id));
		}
		expect(seen).toEqual(stored.map((e) => e.id));
	});
});
