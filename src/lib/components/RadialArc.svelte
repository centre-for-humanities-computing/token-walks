<script lang="ts">
	import type { NeighborListEntry } from '$lib/workers/trajectory.protocol.js';
	import { cubicOut } from 'svelte/easing';
	import { arcLayout, arcRadius, clampWindowStart, visibleCount } from './arc-layout.js';
	import { formatDistance } from './distance-format.js';

	interface Props {
		/** Stored neighbours, nearest first; the arc draws a window of them. */
		entries: readonly NeighborListEntry[];
		/** The provider's count, which can exceed the loaded entries. */
		total?: number;
		/** Farthest distance in the full stored list; scales every chip bar. */
		maxDist?: number;
		/** Content width the arc must fit. */
		width: number;
		/** Content height the fixed band may use. */
		height: number;
		/** Force a jump to one next token from the kernel at this position. */
		onflip?: () => void;
		/** True when the hub's random jump cannot run. */
		disabled?: boolean;
		/** Called with a neighbour's token id and sampled edge when jumped to. */
		onpick?: (id: number, edge?: number) => void;
		/** Append the next stored page; the window prefetches one ahead. */
		onloadmore?: () => void;
		/** Identity of the shown page; a change starts the window at rank 0. */
		pageKey?: number;
		/** True while the next page loads and the previous ring is held. */
		pending?: boolean;
	}

	let {
		entries,
		total,
		maxDist = 0,
		width,
		height,
		onflip,
		disabled = false,
		onpick,
		onloadmore,
		pageKey = 0,
		pending = false,
	}: Props = $props();

	/** One wheel notch; a line-mode delta counts as sixteen pixels. */
	const WHEEL_STEP = 40;
	const WHEEL_LINE = 16;
	/** A turn sooner than this after the last one is the same notch repeating. */
	const WHEEL_COOLDOWN = 40;

	const RAD = Math.PI / 180;

	/** Decorative motion snaps when the reader asks for less of it. */
	function reduced(): boolean {
		return (
			typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
		);
	}

	/** A new chip starts at the hub and travels to its place on the arc. */
	function fromHub(
		_node: unknown,
		{ radius, angle }: { radius: number; angle: number },
	): { duration: number; easing?: typeof cubicOut; css?: (t: number, u: number) => string } {
		if (reduced()) return { duration: 0 };
		return {
			duration: 180,
			easing: cubicOut,
			css: (t, u) =>
				`transform: translate(${-u * radius * Math.sin(angle * RAD)}px, ${u * radius * Math.cos(angle * RAD)}px); opacity: ${t};`,
		};
	}

	/** A leaver drifts outward along its radius and fades from the ring. */
	function outward(
		_node: unknown,
		{ angle, distance = 42 }: { angle: number; distance?: number },
	): { duration: number; easing?: typeof cubicOut; css?: (t: number) => string } {
		if (reduced()) return { duration: 0 };
		return {
			duration: 180,
			easing: cubicOut,
			css: (t) =>
				`transform: translate(${t * distance * Math.sin(angle * RAD)}px, ${-t * distance * Math.cos(angle * RAD)}px); opacity: ${1 - t};`,
		};
	}

	const radius = $derived(arcRadius(width, height));
	/** Only loaded ranks can be drawn, so a page in flight stops the window. */
	const loaded = $derived(Math.min(total ?? entries.length, entries.length));
	const maxStart = $derived(Math.max(0, loaded - visibleCount(loaded, radius)));

	/** First rank in the window, tagged with the page it belongs to. */
	let view = $state<{ key: number | null; start: number }>({ key: null, start: 0 });
	// A landed page starts at rank 0; a held page keeps its window while the
	// next one is in flight.
	const start = $derived(view.key === pageKey ? Math.min(view.start, maxStart) : 0);
	// With no entries the band is just the hub: a compact strip instead of a
	// full arc, so a provider-less strategy still has its Random jump.
	const layout = $derived(
		loaded === 0 ? arcLayout(0, width, 0, 0) : arcLayout(loaded, width, height, start),
	);
	/** Hovered chip, keyed by token so a wheel turn keeps the line attached. */
	let hoveredId = $state<number | null>(null);
	/** The clicked chip's frozen point, held through the page swap. */
	let clicked = $state<{ id: number; x: number; y: number } | null>(null);
	/** True while the landed ring settles and the arrow retracts. */
	let settling = $state(false);
	let wasPending = false;

	const hoverEntry = $derived.by(() => {
		if (hoveredId === null) return null;
		return layout.entries.find((entry) => entries[entry.index]?.id === hoveredId) ?? null;
	});
	const arrowTo = $derived.by(() => {
		if (clicked) return { x: clicked.x, y: clicked.y };
		return hoverEntry ? { x: hoverEntry.cx, y: hoverEntry.cy } : null;
	});
	const arrowSolid = $derived(clicked !== null);
	const arrowPath = $derived.by(() => {
		if (!arrowTo) return '';
		const { cx, cy } = layout;
		const dx = arrowTo.x - cx;
		const dy = arrowTo.y - cy;
		const len = Math.hypot(dx, dy) || 1;
		const bow = Math.min(28, len * 0.16);
		const mx = (cx + arrowTo.x) / 2 - (dy / len) * bow;
		const my = (cy + arrowTo.y) / 2 + (dx / len) * bow;
		return `M ${cx} ${cy} Q ${mx} ${my} ${arrowTo.x} ${arrowTo.y}`;
	});

	$effect(() => {
		if (pending) {
			wasPending = true;
			settling = false;
			return;
		}
		if (!wasPending) return;
		wasPending = false;
		settling = true;
		const timer = window.setTimeout(() => {
			settling = false;
			clicked = null;
		}, 300);
		return () => window.clearTimeout(timer);
	});

	function hover(id: number): void {
		hoveredId = id;
	}

	function unhover(id: number): void {
		if (hoveredId === id) hoveredId = null;
		// A click that started no page should not leave a solid line behind.
		if (!pending && clicked?.id === id) clicked = null;
	}

	function pick(id: number, x: number, y: number, edge?: number): void {
		if (pending) return;
		clicked = { id, x, y };
		hoveredId = id;
		onpick?.(id, edge);
	}

	let bandEl = $state<HTMLDivElement | null>(null);
	let wheelDelta = 0;
	let lastTurn = -Infinity;

	/** Move the window by `by` entries, stopping at the first and last. */
	function turn(by: number): void {
		if (pending) return;
		view = { key: pageKey, start: clampWindowStart(start + by, loaded, radius) };
	}

	// Svelte marks `onwheel` passive, and the band owns the wheel: it must be
	// attached non-passively to keep the page and the panel still.
	$effect(() => {
		const el = bandEl;
		if (!el) return;
		const onWheel = (event: WheelEvent) => {
			event.preventDefault();
			if (pending) return;
			if (event.timeStamp - lastTurn < WHEEL_COOLDOWN) return;
			wheelDelta += event.deltaY * (event.deltaMode === 1 ? WHEEL_LINE : 1);
			if (Math.abs(wheelDelta) < WHEEL_STEP) return;
			const by = Math.sign(wheelDelta);
			wheelDelta = 0;
			lastTurn = event.timeStamp;
			turn(by);
		};
		el.addEventListener('wheel', onWheel, { passive: false });
		return () => el.removeEventListener('wheel', onWheel);
	});

	// One window of lookahead: the next page is requested before the window
	// reaches the loaded tail, so a full rotation never shows a gap. A page
	// already in flight is dropped by the parent's pending guard, and the
	// clamp below keeps Next at the loaded tail until it lands.
	$effect(() => {
		if (!onloadmore || loaded >= (total ?? loaded)) return;
		if (start + 2 * layout.entries.length >= loaded) onloadmore();
	});

	/** The decorative arc through the entry centres, open at the bottom. */
	const arcPath = $derived.by(() => {
		const { cx, cy, radius } = layout;
		const dx = radius * Math.sin(Math.PI / 3);
		const dy = radius / 2;
		return `M ${cx - dx} ${cy + dy} A ${radius} ${radius} 0 1 1 ${cx + dx} ${cy + dy}`;
	});
</script>

<div class="radial-arc" style="height: {layout.height}px" bind:this={bandEl}>
	{#if loaded > 0}
		<svg class="arc-line" width={layout.width} height={layout.height} aria-hidden="true">
			<path d={arcPath} />
		</svg>
	{/if}
	{#if arrowTo}
		<svg class="arc-line arc-arrow" width={layout.width} height={layout.height} aria-hidden="true">
			<path
				class:faint={!arrowSolid}
				class:solid={arrowSolid}
				class:retracting={settling}
				d={arrowPath}
				pathLength="1"
			/>
		</svg>
	{/if}
	<button
		type="button"
		class="hub"
		class:pulse={settling}
		data-testid="flip-button"
		style:left={`${layout.cx}px`}
		style:top={`${layout.cy}px`}
		{disabled}
		title="Random jump: sample one next token from the kernel"
		onclick={() => onflip?.()}
	>
		Random jump
	</button>
	{#each layout.entries as entry (entries[entry.index]!.id)}
		{@const e = entries[entry.index]!}
		<!-- Several lemmas can share one synset, so the token keeps each jump distinct. -->
		{@const text = e.label || e.synset || `#${e.id}`}
		{@const target = e.synset || e.label || `#${e.id}`}
		{@const title = e.category
			? `${e.category} → ${target}`
			: e.dist !== undefined
				? `${target} · distance ${formatDistance(e.dist)}`
				: target}
		<button
			type="button"
			class="arc-entry"
			class:collapsing={pending && clicked?.id === e.id}
			data-token-id={e.id}
			style:left={`${entry.box.x}px`}
			style:top={`${entry.box.y}px`}
			style:width={`${entry.box.width}px`}
			style:height={`${entry.box.height}px`}
			style:--dist={e.dist === undefined || maxDist <= 0
				? undefined
				: Math.min(1, e.dist / maxDist)}
			style:transform={pending && clicked?.id === e.id
				? `translate(${(layout.cx - entry.cx) * 0.35}px, ${(layout.cy - entry.cy) * 0.35}px) scale(0.6)`
				: undefined}
			{title}
			aria-label="Jump to token {text}"
			in:fromHub={{ radius: layout.radius, angle: entry.angle }}
			out:outward={{ angle: entry.angle }}
			onmouseenter={() => hover(e.id)}
			onmouseleave={() => unhover(e.id)}
			onfocus={() => hover(e.id)}
			onblur={() => unhover(e.id)}
			onclick={() => pick(e.id, entry.cx, entry.cy, e.edge)}
		>
			<span class="chip-label">{text}</span>
			{#if e.dist !== undefined}
				<span class="chip-distance">{formatDistance(e.dist)}</span>
				<span class="chip-bar" aria-hidden="true">
					<span style:width={`${maxDist > 0 ? (e.dist / maxDist) * 100 : 0}%`}></span>
				</span>
			{/if}
		</button>
	{/each}
	{#if loaded > 0}
		<button
			type="button"
			class="arc-turn prev"
			style:top={`${layout.cy + layout.radius / 2}px`}
			disabled={pending || start === 0}
			aria-label="Previous neighbours"
			onclick={() => turn(-1)}>‹</button
		>
		<button
			type="button"
			class="arc-turn next"
			style:top={`${layout.cy + layout.radius / 2}px`}
			disabled={pending || start >= maxStart}
			aria-label="Next neighbours"
			onclick={() => turn(1)}>›</button
		>
	{/if}
</div>

<style>
	.radial-arc {
		--arc-paper: #fffdf6;
		--arc-wash: #f5edd8;
		--arc-far: #fbf0c9;
		--arc-edge: #cbbf9d;
		position: relative;
		width: 100%;
		/* The band is fixed: only the scrollable remainder may shrink. */
		flex: none;
	}

	.arc-line {
		position: absolute;
		inset: 0;
		/* Decoration only; the chips and the controls keep their clicks. */
		pointer-events: none;
	}

	.arc-line path {
		fill: none;
		stroke: #d9c9a3;
		stroke-width: 1;
	}

	.arc-arrow path {
		fill: none;
		stroke: #b8963f;
		stroke-width: 1.5;
		stroke-linecap: round;
	}

	.arc-arrow path.faint {
		opacity: 0.25;
	}

	.arc-arrow path.solid {
		opacity: 0.85;
	}

	.arc-arrow path.retracting {
		stroke-dasharray: 1;
		stroke-dashoffset: 0;
		animation: retract 260ms ease-in forwards;
	}

	@keyframes retract {
		to {
			stroke-dashoffset: 1;
		}
	}

	.hub.pulse {
		animation: hub-pulse 320ms ease-out;
	}

	@keyframes hub-pulse {
		0% {
			box-shadow:
				0 1px 2px rgba(74, 63, 39, 0.06),
				0 0 0 0 rgba(184, 150, 63, 0.35);
		}
		to {
			box-shadow:
				0 1px 2px rgba(74, 63, 39, 0.06),
				0 0 0 8px rgba(184, 150, 63, 0);
		}
	}

	.hub {
		position: absolute;
		transform: translate(-50%, -50%);
		margin: 0;
		max-width: 60%;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		padding: 2px 8px;
		border: 1px solid var(--arc-edge);
		border-radius: 999px;
		background: var(--arc-paper);
		box-shadow: 0 1px 2px rgba(74, 63, 39, 0.06);
		font:
			600 0.8rem/1.2 system-ui,
			sans-serif;
		color: #4a3f27;
		cursor: pointer;
		transition:
			background-color 120ms ease-out,
			border-color 120ms ease-out;
	}

	.hub:hover:not(:disabled),
	.hub:focus-visible {
		background: var(--arc-wash);
		border-color: #b8963f;
	}

	.hub:disabled {
		opacity: 0.5;
		cursor: not-allowed;
	}

	.arc-entry {
		position: absolute;
		box-sizing: border-box;
		display: flex;
		align-items: center;
		gap: 3px;
		padding: 0 4px 3px;
		border: 1px solid var(--arc-edge);
		border-radius: 999px;
		background: var(--arc-paper);
		/* Distance tint: paper at $t = 0$, pale butter at $t = 1$. */
		background: color-mix(in srgb, var(--arc-far) calc(var(--dist, 0) * 100%), var(--arc-paper));
		box-shadow: 0 1px 2px rgba(74, 63, 39, 0.06);
		font:
			0.7rem/1 system-ui,
			sans-serif;
		color: #4a3f27;
		overflow: hidden;
		white-space: nowrap;
		cursor: pointer;
		transition:
			left 120ms ease-out,
			top 120ms ease-out,
			background-color 120ms ease-out,
			border-color 120ms ease-out;
	}

	.chip-label {
		flex: 1 1 auto;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.chip-distance {
		flex: none;
		font-size: 0.6rem;
		font-variant-numeric: tabular-nums;
		color: #8a7a52;
	}

	.chip-bar {
		position: absolute;
		left: 4px;
		right: 4px;
		bottom: 1px;
		height: 2px;
		border-radius: 1px;
		background: rgba(203, 191, 157, 0.45);
		overflow: hidden;
	}

	.chip-bar > span {
		display: block;
		height: 100%;
		border-radius: inherit;
		background: #b8963f;
	}

	.arc-entry:hover,
	.arc-entry:focus-visible {
		background: var(--arc-wash);
		border-color: #b8963f;
	}

	.arc-entry.collapsing {
		z-index: 1;
		opacity: 0.4;
		pointer-events: none;
		transition:
			transform 160ms ease-out,
			opacity 160ms ease-out;
	}

	.arc-turn {
		position: absolute;
		width: 14px;
		height: 22px;
		padding: 0;
		border: 1px solid var(--arc-edge);
		border-radius: 3px;
		background: var(--arc-paper);
		font:
			0.8rem/1 system-ui,
			sans-serif;
		color: #4a3f27;
		cursor: pointer;
		/* Level with the arc's lower ends, past the end chips. */
		transform: translateY(-50%);
	}

	.arc-turn.prev {
		left: 0;
	}

	.arc-turn.next {
		right: 0;
	}

	.arc-turn:hover:not(:disabled),
	.arc-turn:focus-visible {
		background: var(--arc-wash);
		border-color: #b8963f;
	}

	.arc-turn:disabled {
		opacity: 0.35;
		cursor: not-allowed;
	}

	@media (prefers-reduced-motion: reduce) {
		.arc-entry,
		.arc-entry.collapsing {
			transition: none;
		}

		.hub.pulse,
		.arc-arrow path.retracting {
			animation: none;
		}
	}
</style>
