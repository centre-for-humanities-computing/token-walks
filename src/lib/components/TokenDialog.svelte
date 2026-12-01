<script lang="ts">
	import NeighborGraph from './NeighborGraph.svelte';
	import NeighborList from './NeighborList.svelte';
	import RadialArc from './RadialArc.svelte';
	import ChainStrip, { STRIP_HEIGHT } from './ChainStrip.svelte';
	import { arcBandHeight, arcRadius } from './arc-layout.js';
	import type {
		NeighborGraph as NeighborGraphData,
		NeighborListPage,
	} from '$lib/workers/trajectory.protocol.js';

	interface Props {
		/** Viewport-space anchor point (top-left of the clicked token). */
		x: number;
		y: number;
		/**
		 * Dialog state: `loading` while querying, `ready` with a graph,
		 * `error` when graph construction failed, `unavailable` when the
		 * strategy has no neighborhood support.
		 */
		status: 'loading' | 'ready' | 'error' | 'unavailable';
		/** The graph, when `status === 'ready'`. */
		graph: NeighborGraphData | null;
		/** The stored-neighbourhood page below the graph, when available. */
		list?: NeighborListPage | null;
		/** The visible column's token ids, $x_0, \ldots, x_t$. */
		column: Int32Array;
		/** Display labels for `column`, resolved on the main thread. */
		labels: readonly string[];
		/** The pinned token's display label, at the arc's hub. */
		label: string;
		/** Token id at the focused step; rings and ramps against it. */
		focusId: number;
		/** Step the graph was focused on. */
		focusStep: number;
		/** Whether the focused position is frozen for a hand-walk step. */
		frozen?: boolean;
		/** Ergodicity floor of the active kernel; shows the caveat above 0. */
		epsilon?: number;
		/** True while one step is in flight. */
		flipping?: boolean;
		/** True at the trail's snapshotted horizon. */
		atHorizon?: boolean;
		/** Bumped by a keyboard open to move focus into the dialog. */
		focusRequest?: number;
		/** Force a jump to one next token at the focused position. */
		onflip?: () => void;
		/** Close the inspector. */
		onclose?: () => void;
		/** Called with a neighbor's token id when it is jumped to. */
		onpick?: (id: number) => void;
		/** Append the next page of the stored neighbourhood. */
		onloadmore?: () => void;
	}

	let {
		x,
		y,
		status,
		graph,
		column,
		labels,
		label,
		focusId,
		focusStep,
		frozen = false,
		epsilon = 0,
		flipping = false,
		atHorizon = false,
		focusRequest = 0,
		onflip,
		onclose,
		onpick,
		onloadmore,
		list = null,
	}: Props = $props();

	const OFFSET = 12;
	/** Preferred dialog width; capped to the viewport on narrow screens. */
	const WIDTH = 380;
	/** 8 px padding each side plus the 1 px border, when measuring content. */
	const CHROME = 2 * 8 + 2 * 1;

	let dialogEl: HTMLDivElement | null = null;

	/** Viewport size, tracked so the dialog re-fits when the window changes. */
	let viewport = $state({
		vw: typeof window !== 'undefined' ? window.innerWidth : 1200,
		vh: typeof window !== 'undefined' ? window.innerHeight : 900,
	});

	$effect(() => {
		if (typeof window === 'undefined') return;
		const measure = () => {
			viewport = { vw: window.innerWidth, vh: window.innerHeight };
		};
		measure();
		window.addEventListener('resize', measure);
		return () => window.removeEventListener('resize', measure);
	});

	$effect(() => {
		if (focusRequest > 0) dialogEl?.focus();
	});

	const box = $derived.by(() => {
		const vw = viewport.vw;
		const vh = viewport.vh;
		const width = Math.min(WIDTH, vw - 16);
		const contentWidth = width - CHROME;
		// Flip left of the token near the right edge, then keep the left edge
		// on screen so the right edge cannot leave it either.
		const flip = x + width + OFFSET > vw;
		const left = Math.max(8, flip ? x - width - OFFSET : x + OFFSET);
		// Flip above the token when the room below is too small; anchor by
		// `bottom` so the room above caps the scrolled content instead. The
		// arc band is fixed, so it sets the room the flip must reserve. The
		// chain strip is fixed too and sits under it.
		const minHeight = arcBandHeight(arcRadius(contentWidth)) + STRIP_HEIGHT + 120;
		const flipY = y + OFFSET + minHeight + 8 > vh;
		const vertical = flipY ? `bottom: ${vh - y + OFFSET}px;` : `top: ${y + OFFSET}px;`;
		const maxHeight = flipY ? Math.max(0, y - OFFSET - 8) : Math.max(0, vh - y - OFFSET - 8);
		return { width, contentWidth, left, vertical, maxHeight };
	});

	const style = $derived(
		`left: ${box.left}px; ${box.vertical} width: ${box.width}px; max-height: ${box.maxHeight}px;`,
	);
</script>

<div
	class="token-dialog"
	{style}
	role="dialog"
	aria-label="Token inspector"
	tabindex="-1"
	bind:this={dialogEl}
>
	<button class="close-btn" aria-label="Close inspector" onclick={() => onclose?.()}>×</button>
	{#if list?.hasNeighborhood && list.entries.length > 0}
		<!-- A new pinned token starts its arc at rank 0; a re-query keeps it. -->
		{#key focusId}
			<RadialArc
				{label}
				entries={list.entries}
				total={list.total}
				width={box.contentWidth}
				height={Math.max(0, box.maxHeight - CHROME - STRIP_HEIGHT)}
				{onpick}
				{onloadmore}
			/>
		{/key}
	{/if}
	<ChainStrip {column} {labels} />
	<div class="dialog-scroll">
		{#if status === 'loading'}
			<p class="msg">Reading inspector…</p>
		{:else if status === 'error'}
			<p class="msg error">Failed to compute the inspection graph.</p>
		{:else if status === 'unavailable'}
			<p class="msg">Neighborhood not available for this strategy.</p>
		{:else if graph}
			<NeighborGraph {graph} {focusId} {focusStep} {onpick} />
			{#if list?.hasNeighborhood}
				<NeighborList page={list} {onpick} {onloadmore} />
			{/if}
		{/if}
		<div class="pin-actions">
			<button
				class="flip-btn"
				data-testid="flip-button"
				disabled={frozen || atHorizon || flipping || status === 'loading' || status === 'error'}
				title="Force a jump to one next token from the active kernel at this position"
				onclick={() => onflip?.()}
			>
				Flip this token
			</button>
			{#if epsilon > 0}
				<p class="note">The sample may leave the drawn graph because the kernel has an ε floor.</p>
			{/if}
			{#if frozen}
				<p class="note">This position is frozen, so it cannot be flipped.</p>
			{/if}
		</div>
	</div>
</div>

<style>
	.token-dialog {
		position: fixed;
		box-sizing: border-box;
		z-index: 200;
		background: #fff;
		border: 1px solid #ccc;
		border-radius: 6px;
		box-shadow: 0 2px 10px rgba(0, 0, 0, 0.15);
		padding: 8px;
		/* A fixed arc band above a scrolling remainder. */
		display: flex;
		flex-direction: column;
		overflow: hidden;
		/* A Svelte intro would not run on mount, so the open is a keyframe. */
		animation: dialog-in 100ms ease-out;
	}

	.dialog-scroll {
		overflow-y: auto;
		min-height: 0;
	}

	@keyframes dialog-in {
		from {
			opacity: 0;
			transform: translateY(2px);
		}
		to {
			opacity: 1;
			transform: none;
		}
	}

	.close-btn {
		position: absolute;
		top: 2px;
		right: 4px;
		/* The arc band is pointer-interactive and paints after this button. */
		z-index: 1;
		border: none;
		background: transparent;
		font-size: 1rem;
		line-height: 1;
		color: #666;
		cursor: pointer;
		padding: 0 2px;
	}

	.close-btn:hover {
		color: #222;
	}

	.msg {
		margin: 0;
		font-size: 0.8rem;
		color: #555;
		font-family: system-ui, sans-serif;
	}

	.msg.error {
		color: #a33;
	}

	.pin-actions {
		margin-top: 6px;
		display: flex;
		flex-direction: column;
		gap: 4px;
	}

	.flip-btn {
		align-self: flex-start;
		padding: 0.3rem 0.7rem;
		font-size: 0.8rem;
		border: 1px solid #bbb;
		border-radius: 4px;
		background: #f7f7f7;
		cursor: pointer;
	}

	.flip-btn:hover:not(:disabled) {
		background: #eee;
	}

	.flip-btn:disabled {
		opacity: 0.5;
		cursor: not-allowed;
	}

	.note {
		margin: 0;
		font-size: 0.7rem;
		color: #555;
		font-family: system-ui, sans-serif;
	}

	@media (prefers-reduced-motion: reduce) {
		.token-dialog {
			animation: none;
		}
	}
</style>
