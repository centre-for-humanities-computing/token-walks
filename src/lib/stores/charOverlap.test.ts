import { describe, it, expect } from 'vitest';
import { charOverlapStore } from './charOverlap.svelte.js';
import { CHAR_OVERLAP_DEFAULTS } from '$lib/strategies/char-overlap-defaults.js';

describe('charOverlapStore defaults', () => {
	it('exposes the retuned defaults as params', () => {
		expect(charOverlapStore.params).toEqual({
			maxDistance: 0.5,
			k: 50,
			epsilon: 0,
			tau: 1.0,
			mode: 'multiset',
			family: 'exponential',
		});
	});

	it('matches the shared CHAR_OVERLAP_DEFAULTS constant (no drift)', () => {
		expect(charOverlapStore.params).toEqual(CHAR_OVERLAP_DEFAULTS);
	});
});
