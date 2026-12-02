import { beforeEach, describe, expect, it } from 'vitest';
import { WORDNET_CATEGORIES } from '$lib/wordnet/loader.js';
import { wordnetStore } from './wordnet.svelte.js';

describe('wordnetStore', () => {
	beforeEach(() => {
		wordnetStore.categories = [...WORDNET_CATEGORIES];
	});

	it('defaults to every category in canonical order', () => {
		expect(wordnetStore.params).toEqual({ categories: [...WORDNET_CATEGORIES] });
	});

	it('keeps a re-checked category in canonical order', () => {
		wordnetStore.setCategory('hypernym', false);
		wordnetStore.setCategory('hypernym', true);
		expect(wordnetStore.categories).toEqual([...WORDNET_CATEGORIES]);
	});

	it('refuses to uncheck the last category', () => {
		for (const category of WORDNET_CATEGORIES.slice(1)) {
			wordnetStore.setCategory(category, false);
		}
		expect(wordnetStore.categories).toEqual(['hypernym']);
		wordnetStore.setCategory('hypernym', false);
		expect(wordnetStore.categories).toEqual(['hypernym']);
	});
});
