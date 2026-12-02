<script module lang="ts">
	/** Fixed height of the chain strip, in px; the dialog budgets reserve it. */
	export const STRIP_HEIGHT = 30;
</script>

<script lang="ts">
	import { chainSteps } from './chain-steps.js';

	interface Props {
		/** The visible column's token ids, $x_0, \ldots, x_t$. */
		column: Int32Array;
		/** Display labels for `column`, resolved on the main thread. */
		labels: readonly string[];
		/** Relation label per column step, when the trace carries one. */
		titles?: readonly (string | undefined)[];
	}

	let { column, labels, titles }: Props = $props();

	const steps = $derived(chainSteps(column, labels, titles));

	let scroller = $state<HTMLDivElement | null>(null);
	/** True once the chain is scrolled off its oldest chip. */
	let scrubbed = $state(false);

	// Follow the newest chip whenever the chain grows. Unchanged steps do
	// not change `steps.length`, so a diffuse that stays put does not scroll.
	$effect(() => {
		if (steps.length === 0) return;
		const el = scroller;
		if (!el) return;
		el.scrollLeft = el.scrollWidth;
	});

	function handleScroll(): void {
		scrubbed = (scroller?.scrollLeft ?? 0) > 0;
	}
</script>

<div class="chain-frame" style="height: {STRIP_HEIGHT}px" data-testid="chain-strip">
	<div
		class="chain-strip"
		role="group"
		aria-label="Trajectory chain"
		bind:this={scroller}
		onscroll={handleScroll}
	>
		{#each steps as step, i (i)}
			{#if i > 0}
				<span class="arrow" aria-hidden="true">→</span>
			{/if}
			<span
				class="chain-chip"
				class:current={i === steps.length - 1}
				aria-current={i === steps.length - 1 ? 'step' : undefined}
				data-token-id={step.id}
				title={step.title ?? step.label}
			>
				{step.label}
			</span>
		{/each}
	</div>
	<span class="fade" class:shown={scrubbed} aria-hidden="true"></span>
</div>

<style>
	.chain-frame {
		position: relative;
		flex: none;
		border-top: 1px solid #eee;
	}

	.chain-strip {
		display: flex;
		align-items: center;
		gap: 4px;
		height: 100%;
		overflow-x: auto;
		overflow-y: hidden;
		scrollbar-width: none;
		font:
			0.7rem/1 system-ui,
			sans-serif;
	}

	.chain-strip::-webkit-scrollbar {
		display: none;
	}

	.chain-chip {
		flex: none;
		max-width: 96px;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		padding: 2px 6px;
		border: 1px solid #ddd;
		border-radius: 999px;
		background: #fafafa;
		color: #444;
		animation: chip-in 120ms ease-out;
	}

	.chain-chip.current {
		border-color: #b8963f;
		background: #fff8e6;
		color: #333;
		font-weight: 600;
	}

	.arrow {
		flex: none;
		color: #aaa;
	}

	/* The older end fades only once the chain is scrolled. */
	.fade {
		position: absolute;
		left: 0;
		top: 0;
		bottom: 0;
		width: 16px;
		pointer-events: none;
		opacity: 0;
		background: linear-gradient(to right, #fff, transparent);
		transition: opacity 150ms ease-out;
	}

	.fade.shown {
		opacity: 1;
	}

	@keyframes chip-in {
		from {
			opacity: 0;
			transform: translateX(4px);
		}
		to {
			opacity: 1;
			transform: none;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.chain-chip {
			animation: none;
		}

		.fade {
			transition: none;
		}
	}
</style>
