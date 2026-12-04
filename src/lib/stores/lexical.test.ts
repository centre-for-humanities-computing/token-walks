import { describe, it, expect } from 'vitest';
import { lexicalStore } from './lexical.svelte.js';
import { LEXICAL_DEFAULTS } from '$lib/strategies/lexical-defaults.js';

describe('lexicalStore defaults', () => {
	it('exposes the retuned defaults as params', () => {
		expect(lexicalStore.params).toEqual({
			maxDistance: 2,
			k: 50,
			epsilon: 0,
			tau: 1.0,
			family: 'exponential',
		});
	});

	it('matches the shared LEXICAL_DEFAULTS constant (no drift)', () => {
		expect(lexicalStore.params).toEqual(LEXICAL_DEFAULTS);
	});
});
