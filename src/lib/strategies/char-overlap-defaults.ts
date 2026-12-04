import type { CharOverlapConfig } from './char-overlap.js';

/**
 * Canonical defaults for the character-overlap strategy.
 *
 * Single source of truth read by both the UI store
 * (`src/lib/stores/charOverlap.svelte.ts`) and the registry fallback
 * (`src/lib/strategies/registry.ts`) so the two can never drift.
 *
 * Config-shaped, not slider-shaped: the store derives
 * `minSimilarity = 1 - maxDistance`.
 */
export const CHAR_OVERLAP_DEFAULTS: Required<CharOverlapConfig> = {
	maxDistance: 0.5,
	k: 50,
	epsilon: 0,
	tau: 1.0,
	mode: 'multiset',
	family: 'exponential',
};
