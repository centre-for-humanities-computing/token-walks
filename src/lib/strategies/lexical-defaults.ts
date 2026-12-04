import type { LexicalConfig } from './lexical.js';

/**
 * Canonical defaults for the lexical strategy.
 *
 * Single source of truth read by both the UI store
 * (`src/lib/stores/lexical.svelte.ts`) and the registry fallback
 * (`src/lib/strategies/registry.ts`) so the two can never drift.
 */
export const LEXICAL_DEFAULTS: Required<LexicalConfig> = {
	maxDistance: 2,
	k: 50,
	epsilon: 0,
	tau: 1.0,
	family: 'exponential',
};
