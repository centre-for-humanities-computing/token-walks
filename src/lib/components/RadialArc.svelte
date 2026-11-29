<script lang="ts">
	import type { NeighborListEntry } from '$lib/workers/trajectory.protocol.js';
	import { arcLayout } from './arc-layout.js';

	interface Props {
		/** The pinned token's display label, at the hub. */
		label: string;
		/** Stored neighbours, nearest first; the first eight sit on the arc. */
		entries: readonly NeighborListEntry[];
		/** Content width the arc must fit. */
		width: number;
		/** Content height the fixed band may use. */
		height: number;
		/** Called with a neighbour's token id when it is jumped to. */
		onpick?: (id: number) => void;
	}

	let { label, entries, width, height, onpick }: Props = $props();

	const layout = $derived(arcLayout(entries.length, width, height));

	/** The decorative arc through the entry centres, open at the bottom. */
	const arcPath = $derived.by(() => {
		const { cx, cy, radius } = layout;
		const dx = radius * Math.sin(Math.PI / 3);
		const dy = radius / 2;
		return `M ${cx - dx} ${cy + dy} A ${radius} ${radius} 0 1 1 ${cx + dx} ${cy + dy}`;
	});
</script>

<div class="radial-arc" style="height: {layout.height}px">
	<svg class="arc-line" width={layout.width} height={layout.height} aria-hidden="true">
		<path d={arcPath} />
	</svg>
	<p class="hub" style="left: {layout.cx}px; top: {layout.cy}px">{label}</p>
	{#each layout.entries as entry (entry.index)}
		{@const e = entries[entry.index]!}
		{@const text = e.label || `#${e.id}`}
		<button
			type="button"
			class="arc-entry"
			style:left={`${entry.cx}px`}
			style:top={`${entry.cy}px`}
			style:width={`${entry.box.width}px`}
			style:height={`${entry.box.height}px`}
			title="{text} · distance {e.dist}"
			aria-label="Jump to token {text}"
			onclick={() => onpick?.(e.id)}
		>
			{text}
		</button>
	{/each}
</div>

<style>
	.radial-arc {
		position: relative;
		width: 100%;
		/* The band is fixed: only the scrollable remainder may shrink. */
		flex: none;
		/* Only the chips take pointer events; the band must not cover the
		   dialog's close button in its top-right corner. */
		pointer-events: none;
	}

	.arc-line {
		position: absolute;
		inset: 0;
		/* Decoration only; the chips and the close button keep their clicks. */
		pointer-events: none;
	}

	.arc-line path {
		fill: none;
		stroke: #d9c9a3;
		stroke-width: 1;
	}

	.hub {
		position: absolute;
		transform: translate(-50%, -50%);
		margin: 0;
		max-width: 60%;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		padding: 2px 6px;
		border-radius: 3px;
		background: #fff;
		font:
			600 0.8rem/1.2 system-ui,
			sans-serif;
		color: #333;
	}

	.arc-entry {
		position: absolute;
		transform: translate(-50%, -50%);
		pointer-events: auto;
		box-sizing: border-box;
		padding: 0 5px;
		border: 1px solid #cbbf9d;
		border-radius: 999px;
		background: #fffdf6;
		font:
			0.7rem/1 system-ui,
			sans-serif;
		color: #4a3f27;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		cursor: pointer;
	}

	.arc-entry:hover,
	.arc-entry:focus-visible {
		background: #f5edd8;
		border-color: #b8963f;
	}
</style>
