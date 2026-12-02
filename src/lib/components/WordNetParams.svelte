<script lang="ts">
	import { WORDNET_CATEGORIES, type WordNetCategory } from '$lib/wordnet/loader.js';

	interface Props {
		categories: WordNetCategory[];
		disabled: boolean;
		oncategorychange: (category: WordNetCategory, checked: boolean) => void;
	}

	const LABELS: Record<WordNetCategory, string> = {
		hypernym: 'Hypernyms',
		hyponym: 'Hyponyms',
		synonym: 'Synonyms',
		meronym: 'Meronyms',
		holonym: 'Holonyms',
	};

	let { categories, disabled, oncategorychange }: Props = $props();
	const selected = $derived(new Set(categories));
</script>

<div class="wordnet-params">
	<div class="category-grid">
		{#each WORDNET_CATEGORIES as category (category)}
			<label>
				<input
					type="checkbox"
					checked={selected.has(category)}
					disabled={disabled || (selected.has(category) && categories.length === 1)}
					onchange={(e) => oncategorychange(category, e.currentTarget.checked)}
				/>
				{LABELS[category]}
			</label>
		{/each}
	</div>

	<p class="wordnet-caption">
		Coverage and frozen tokens describe the whole WordNet table: a known token stays known even when
		its only relations are switched off.
	</p>
</div>

<style>
	.wordnet-params {
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
	}

	.category-grid {
		display: flex;
		gap: 1rem;
		flex-wrap: wrap;
	}

	.category-grid label {
		display: flex;
		align-items: center;
		gap: 0.3rem;
		font-size: 0.8rem;
		cursor: pointer;
	}

	.wordnet-caption {
		font-size: var(--font-size-xs);
		color: var(--color-text-quiet);
		margin: 0;
		max-width: 40rem;
	}
</style>
