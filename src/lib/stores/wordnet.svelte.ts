import { WORDNET_CATEGORIES, type WordNetCategory } from '$lib/wordnet/loader.js';

/**
 * Reactive store for the WordNet walk's category selection.
 *
 * The selection stays in `WORDNET_CATEGORIES` order and never becomes
 * empty: the last checked category cannot be unchecked here, matching the
 * panel's disabled checkbox. All five selected serialises back to `{}`
 * through `strategyConfigFor`, so the default walk and cache key do not
 * change.
 */
class WordNetStore {
	/** Selected relation categories, in canonical order. */
	categories: WordNetCategory[] = $state([...WORDNET_CATEGORIES]);

	/** Current selection as a plain object for `strategyConfigFor`. */
	get params(): Record<string, unknown> {
		return { categories: [...this.categories] };
	}

	/** Check or uncheck one category; the last checked one refuses to clear. */
	setCategory(category: WordNetCategory, enabled: boolean): void {
		if (enabled) {
			this.categories = WORDNET_CATEGORIES.filter(
				(candidate) => candidate === category || this.categories.includes(candidate),
			);
			return;
		}
		if (this.categories.length === 1) return;
		this.categories = this.categories.filter((candidate) => candidate !== category);
	}
}

/** Singleton WordNet params store. */
export const wordnetStore = new WordNetStore();
