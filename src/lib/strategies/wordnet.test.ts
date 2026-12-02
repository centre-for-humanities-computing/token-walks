import { describe, expect, it } from 'vitest';
import { createRng } from '../engine/rng.js';
import { fixtureBundle, fixtureWords as words, type FixtureEdge } from '../wordnet/test-fixture.js';
import { WORDNET_CATEGORIES } from '../wordnet/loader.js';
import { createWordNetTable, type WordNetResource } from '../wordnet/table.js';
import {
	createWordNet,
	createWordNetKernel,
	createWordNetListProvider,
	resolveWordNetCategories,
} from './wordnet.js';
import type { Rng } from './types.js';

/** [target, category] per lemma row. Category order is WORDNET_CATEGORIES. */
const edges: FixtureEdge[][] = [
	[
		[1, 0],
		[2, 0],
		[3, 2],
	],
	[
		[2, 0],
		[0, 1],
	],
	[[1, 1]],
	[[0, 0]],
	[
		[5, 0],
		[6, 0],
	],
	[[4, 1]],
	[[4, 1]],
	[],
];
const bundle = fixtureBundle(edges);
const table = createWordNetTable(bundle, words);
// Ids 0-7 are static; id 8 is an OOV variant that resolves to the `dog` row.
const rows = new Int32Array([0, 1, 2, 3, 4, 5, 6, -1, 0]);
const resource: WordNetResource = { table, rows };

function mockRng(values: number[]): Rng & { calls: () => number } {
	let i = 0;
	const rng = (() => values[i++] ?? 0) as Rng & { calls: () => number };
	rng.calls = () => i;
	return rng;
}

/** Naive cumulative-sum reference built directly from the CSR arrays. */
function naiveSample(token: number, draw: number, selected?: Uint8Array): number {
	const index = rows[token]!;
	if (index < 0) return token;
	const start = bundle.offsets[index]!;
	const end = bundle.offsets[index + 1]!;
	const perCategory = new Uint32Array(bundle.meta.categoryOrder.length);
	let nonEmpty = 0;
	for (let e = start; e < end; e++) {
		const category = bundle.categories[e]!;
		if (selected && selected[category] === 0) continue;
		if (perCategory[category] === 0) nonEmpty++;
		perCategory[category]!++;
	}
	if (nonEmpty === 0) return token;

	let cumulative = 0;
	let last = token;
	for (let e = start; e < end; e++) {
		const category = bundle.categories[e]!;
		if (selected && selected[category] === 0) continue;
		last = bundle.targets[e]!;
		cumulative += 1 / (nonEmpty * perCategory[category]!);
		if (draw < cumulative) return last;
	}
	return last;
}

describe('createWordNetKernel', () => {
	it('gives every non-empty category equal mass and spreads it uniformly', () => {
		const row = createWordNetKernel(resource).getRow(0);
		expect(Array.from(row.ids)).toEqual([1, 2, 3]);
		expect(Array.from(row.probs)).toEqual([0.25, 0.25, 0.5]);
	});

	it('reads OOV ids through the shared row index', () => {
		const kernel = createWordNetKernel(resource);
		expect(Array.from(kernel.getRow(8).ids)).toEqual(Array.from(kernel.getRow(0).ids));
	});

	it('stays on an empty row and still consumes its draw', () => {
		const rng = mockRng([0.9]);
		expect(createWordNetKernel(resource).sampleStep(7, rng)).toBe(7);
		expect(rng.calls()).toBe(1);
	});

	it('never targets itself or an id outside the static vocabulary', () => {
		const kernel = createWordNetKernel(resource);
		for (let token = 0; token < words.length; token++) {
			const row = kernel.getRow(token);
			for (const id of row.ids) {
				expect(id).toBeGreaterThanOrEqual(0);
				expect(id).toBeLessThan(words.length);
				expect(bundle.rowMap[id]).not.toBe(rows[token]);
			}
		}
	});

	it('reports the sampled bundle edge without adding a draw', () => {
		const kernel = createWordNetKernel(resource);
		const early = mockRng([0.1]);
		const first = { edge: -1 };
		expect(kernel.sampleStep(0, early, first)).toBe(1);
		expect(first.edge).toBe(0);
		expect(early.calls()).toBe(1);

		const late = mockRng([0.6]);
		const second = { edge: -1 };
		expect(kernel.sampleStep(0, late, second)).toBe(3);
		expect(second.edge).toBe(2);
		expect(late.calls()).toBe(1);
	});

	it('matches a naive cumulative-sum reference (seeded differential)', () => {
		const kernel = createWordNetKernel(resource);
		for (let seed = 1; seed <= 5; seed++) {
			const actual = createRng(seed);
			const reference = createRng(seed);
			const pick = createRng(seed * 101);
			for (let n = 0; n < 200; n++) {
				const token = Math.floor(pick() * words.length);
				expect(kernel.sampleStep(token, actual)).toBe(naiveSample(token, reference()));
			}
		}
	});
});

describe('WordNet category selection', () => {
	function selectedResource(categories?: readonly string[]): WordNetResource {
		return {
			table,
			rows,
			categories: resolveWordNetCategories(bundle.meta.categoryOrder, categories),
		};
	}

	it('resolves names to the bundle order and falls back to all', () => {
		expect(Array.from(resolveWordNetCategories(bundle.meta.categoryOrder, ['synonym']))).toEqual([
			0, 0, 1, 0, 0,
		]);
		expect(Array.from(resolveWordNetCategories(bundle.meta.categoryOrder, undefined))).toEqual([
			1, 1, 1, 1, 1,
		]);
		expect(Array.from(resolveWordNetCategories(bundle.meta.categoryOrder, ['unknown']))).toEqual([
			1, 1, 1, 1, 1,
		]);
	});

	it('honours one category alone before the equal-mass split', () => {
		const kernel = createWordNetKernel(selectedResource(['hypernym']));
		const row = kernel.getRow(0);
		expect(Array.from(row.ids)).toEqual([1, 2]);
		expect(Array.from(row.probs)).toEqual([0.5, 0.5]);

		const trace = { edge: -1 };
		expect(kernel.sampleStep(0, mockRng([0.1]), trace)).toBe(1);
		expect(trace.edge).toBe(0);
	});

	it('stays on a row whose every edge is excluded and still consumes its draw', () => {
		const rng = mockRng([0.9]);
		expect(createWordNetKernel(selectedResource(['hypernym'])).sampleStep(2, rng)).toBe(2);
		expect(rng.calls()).toBe(1);
	});

	it('filters the inspector before dedupe', () => {
		const duplicateBundle = fixtureBundle([
			[
				[1, 1],
				[1, 0],
			],
		]);
		const duplicateTable = createWordNetTable(duplicateBundle, words);
		const provider = createWordNetListProvider(
			duplicateTable,
			resolveWordNetCategories(duplicateBundle.meta.categoryOrder, ['hypernym']),
		);
		expect(provider.neighborsOf(0)).toEqual([
			{
				id: 1,
				category: 'hypernym',
				synset: 'dog (n.)',
				edge: 1,
			},
		]);
	});

	it('matches a naive reference over random selections (seeded differential)', () => {
		for (let seed = 1; seed <= 5; seed++) {
			const chooser = createRng(seed * 211);
			for (let round = 0; round < 8; round++) {
				const categories = WORDNET_CATEGORIES.filter(() => chooser() < 0.5);
				const selected = selectedResource(categories);
				const kernel = createWordNetKernel(selected);
				const actual = createRng(seed * 1000 + round);
				const reference = createRng(seed * 1000 + round);
				const pick = createRng(seed * 31 + round);
				for (let n = 0; n < 200; n++) {
					const token = Math.floor(pick() * words.length);
					expect(kernel.sampleStep(token, actual)).toBe(
						naiveSample(token, reference(), selected.categories),
					);
				}
			}
		}
	});
});

describe('createWordNet strategy', () => {
	const strategy = createWordNet({}, words.length, { wordnet: resource });

	it('draws exactly two values per step, including on an uncovered token', () => {
		const jump = mockRng([0, 0.1]);
		expect(strategy.sampleStep(0, 1, jump)).toBe(1);
		expect(jump.calls()).toBe(2);

		const stay = mockRng([0.9, 0.1]);
		expect(strategy.sampleStep(0, 0, stay)).toBe(0);
		expect(stay.calls()).toBe(2);

		const uncovered = mockRng([0, 0.1]);
		expect(strategy.sampleStep(7, 1, uncovered)).toBe(7);
		expect(uncovered.calls()).toBe(2);
	});

	it('reports the sampled edge and leaves a stay at -1', () => {
		const jumpTrace = { edge: -1 };
		const jump = mockRng([0, 0.1]);
		expect(strategy.sampleStep(0, 1, jump, jumpTrace)).toBe(1);
		expect(jumpTrace.edge).toBe(0);
		expect(jump.calls()).toBe(2);

		const stayTrace = { edge: -1 };
		const stay = mockRng([0.9, 0.1]);
		expect(strategy.sampleStep(0, 0, stay, stayTrace)).toBe(0);
		expect(stayTrace.edge).toBe(-1);
	});

	it('stays put when no WordNet resource is available', () => {
		const rng = mockRng([0, 0.1]);
		expect(createWordNet({}, words.length).sampleStep(0, 1, rng)).toBe(0);
		expect(rng.calls()).toBe(2);
	});

	it('produces the same seeded walk with tracing on and off', () => {
		const run = (trace: boolean): number[] => {
			const rng = createRng(7);
			const tokens: number[] = [];
			let token = 0;
			for (let i = 0; i < 500; i++) {
				token = strategy.sampleStep(token, 0.7, rng, trace ? { edge: -1 } : undefined);
				tokens.push(token);
			}
			return tokens;
		};
		expect(run(true)).toEqual(run(false));
	});
});
