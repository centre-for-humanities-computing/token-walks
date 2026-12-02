/**
 * Deterministic force-directed layout for large graphs.
 *
 * Pure function: no DOM, no randomness when `initial` is omitted (nodes
 * start on a deterministic phyllotaxis spiral), so the same graph always
 * yields the same layout. Intended for the full-graph view.
 *
 * Forces per iteration:
 * - Pairwise repulsion $\propto 1/d^2$ with a $2.5L$ cutoff, accelerated
 *   by a uniform spatial hash grid.
 * - Spring attraction along edges $\propto (d - L)$, weighted by the edge
 *   weight so strongly-connected tokens pull closer.
 * - Capped displacement per iteration, annealed over the run.
 */

/**
 * The ideal edge length used by `computeForceLayoutLarge` for a graph
 * of `n` nodes: scaled down mildly from `baseIdeal` as $L \cdot
 * (10/n)^{0.3}$ (with a floor of 2). Exported so callers building
 * initial positions (the union-graph builder's seed grid) use the
 * same scale as the layout.
 */
export function largeIdealLength(n: number, baseIdeal = 60): number {
	return Math.max(2, baseIdeal * Math.pow(10 / Math.max(10, n), 0.3));
}

/** Options for `computeForceLayoutLarge`. */
export interface LargeLayoutOptions {
	/** Base ideal edge length. Scaled down as $L \cdot (n_0/n)^{0.3}$. Default 60. */
	idealLength?: number;
	/** Simulation iterations for this call. Default 300. */
	iterations?: number;
	/** Damping schedule length for the hold-then-cool schedule (see
	 *  below). Defaults to `iterationOffset + iterations`. */
	dampTotal?: number;
	/** Iteration offset into the damping schedule (for chunked runs). Default 0. */
	iterationOffset?: number;
	/** Repulsion strength: the per-pair coefficient is $c = \text{repulsion} \cdot L^3 / 7200$
	 *  (with $L$ the ideal length), applied with $1/d^2$ falloff. Default 15. */
	repulsion?: number;
	/** Spring strength: displacement along an edge is
	 *  $\text{spring} \cdot (d - L)$ (Fruchterman–Reingold style, proportional to
	 *  extension). Default 0.1. */
	spring?: number;
	/**
	 * Per-iteration displacement cap as a multiple of the ideal length,
	 * annealed: the cap runs from `maxDispScale` (early, damp $= 1$)
	 * down to $\frac{2}{3}$ of it (late, damp $= 0$), so long init edges
	 * contract fast and the layout settles calmly. Default 10.
	 */
	maxDispScale?: number;
	/**
	 * Initial positions to continue from (e.g. for chunked, progress-
	 * reporting runs). When omitted, nodes start on a deterministic
	 * phyllotaxis spiral.
	 */
	initial?: { x: Float32Array; y: Float32Array } | null;
}

/**
 * Force-directed layout for large graphs (thousands of nodes), used by
 * the full-graph view. Weighted springs, repulsion with a $2.5L$ cutoff,
 * and capped displacement; differences that matter at scale:
 *
 * - Repulsion is accelerated by a uniform spatial hash grid (cell size
 *   = the repulsion cutoff), so each iteration is $O(n + E)$ instead
 *   of $O(n^2)$.
 * - Springs are proportional to extension, $\Delta \propto (d - L)$, and
 *   repulsion falls off as $1/d^2$ with coefficient $\propto L^3$.
 * - There is no viewport clamp and no centering force: positions live
 *   in unbounded world space, the camera fits the result, and the
 *   initial positions (from the union-graph growth scan) already place
 *   components where they belong. Nothing pushes outward except
 *   short-range repulsion, so nothing needs containing.
 *
 * Pure and deterministic: same inputs (including `initial`) always
 * produce the same positions. The worker runs it in chunks by passing
 * the previous result back as `initial` plus the matching
 * `iterationOffset`/`dampTotal`.
 */
export function computeForceLayoutLarge(
	nodeCount: number,
	edgeSrc: Int32Array,
	edgeDst: Int32Array,
	edgeWeight: Float32Array | null,
	opts: LargeLayoutOptions = {},
): { x: Float32Array; y: Float32Array } {
	const n = nodeCount;
	const x = new Float32Array(n);
	const y = new Float32Array(n);
	if (n === 0) return { x, y };

	const baseIdeal = opts.idealLength ?? 60;
	const ideal = largeIdealLength(n, baseIdeal);
	const iterations = opts.iterations ?? 300;
	const iterationOffset = opts.iterationOffset ?? 0;
	const dampTotal = opts.dampTotal ?? iterationOffset + iterations;
	const spring = opts.spring ?? 0.1;
	const repulsion = opts.repulsion ?? 15;
	const maxDispScale = opts.maxDispScale ?? 10;

	// Initial positions: continue, or deterministic phyllotaxis spiral.
	if (opts.initial && opts.initial.x.length === n) {
		x.set(opts.initial.x);
		y.set(opts.initial.y);
	} else {
		const ga = Math.PI * (3 - Math.sqrt(5));
		const spacing = ideal * 1.2;
		for (let i = 0; i < n; i++) {
			const r = spacing * Math.sqrt(i + 0.5);
			const a = i * ga;
			x[i] = r * Math.cos(a);
			y[i] = r * Math.sin(a);
		}
	}

	// Force scalings. The repulsion coefficient $\propto L^3$ balances
	// the extension-proportional springs so edges settle near $1.3L$
	// (with ~12 nodes inside the $2.5L$ cutoff at that spacing).
	const repulseK = (repulsion * ideal * ideal * ideal) / 7200;
	const cutoff = 2.5 * ideal;
	const cutoff2 = cutoff * cutoff;
	const maxDisp = ideal * maxDispScale;

	// Spatial hash grid: chained buckets, table a power of two ≥ 2n.
	// Allocated once; `head` is refilled (with -1) every iteration.
	let table = 16;
	while (table < 2 * n) table *= 2;
	const hashMask = table - 1;
	const head = new Int32Array(table);
	const next = new Int32Array(n);
	const dispX = new Float32Array(n);
	const dispY = new Float32Array(n);
	const cellX = new Int32Array(n);
	const cellY = new Int32Array(n);

	/** Hash a grid cell (non-negative coords, offset by the current
	 *  bounds origin) to a bucket index. Hash collisions are harmless:
	 *  cells are compared explicitly before applying forces. */
	function bucket(cx: number, cy: number): number {
		let h = (cx * 73856093) ^ (cy * 19349663);
		h = (h ^ (h >>> 16)) & hashMask;
		return h;
	}

	for (let iter = 0; iter < iterations; iter++) {
		// Hold-then-cool schedule: full strength while long-range
		// contraction happens (displacement is cap-limited anyway, so a
		// strong early phase is stable), then linear cooling so the
		// layout settles instead of diffusing. A linear 1 − i/n schedule
		// spends most of the run too weak to contract wide inits.
		const g = iterationOffset + iter;
		const hold = dampTotal * 0.75;
		const damp = g >= hold ? Math.max(0, 1 - (g - hold) / Math.max(1, dampTotal - hold)) : 1;

		// Bounds → non-negative cell coords for hashing.
		let minX = Infinity;
		let minY = Infinity;
		for (let i = 0; i < n; i++) {
			if (x[i]! < minX) minX = x[i]!;
			if (y[i]! < minY) minY = y[i]!;
		}
		const ox = Math.floor(minX / cutoff) * cutoff;
		const oy = Math.floor(minY / cutoff) * cutoff;

		// Fill the grid and cache cell coords.
		head.fill(-1);
		for (let i = 0; i < n; i++) {
			const cx = Math.floor((x[i]! - ox) / cutoff);
			const cy = Math.floor((y[i]! - oy) / cutoff);
			cellX[i] = cx;
			cellY[i] = cy;
			const b = bucket(cx, cy);
			next[i] = head[b]!;
			head[b] = i;
		}

		// Repulsion: for each node, scan the 3×3 cell neighborhood. A
		// pair is processed once (the outer index is the larger). A node
		// within `cutoff` always lies in an adjacent cell because the
		// cell size equals `cutoff`.
		dispX.fill(0);
		dispY.fill(0);
		for (let i = 0; i < n; i++) {
			const cxi = cellX[i]!;
			const cyi = cellY[i]!;
			const xi = x[i]!;
			const yi = y[i]!;
			let fxAcc = 0;
			let fyAcc = 0;
			for (let gx = -1; gx <= 1; gx++) {
				for (let gy = -1; gy <= 1; gy++) {
					const b = bucket(cxi + gx, cyi + gy);
					for (let j = head[b]!; j !== -1; j = next[j]!) {
						if (j >= i) continue; // pair handled (or self)
						if (cellX[j] !== cxi + gx || cellY[j] !== cyi + gy) continue; // hash collision
						let dx = xi - x[j]!;
						let dy = yi - y[j]!;
						let d2 = dx * dx + dy * dy;
						if (d2 > cutoff2) continue;
						if (d2 < 1e-6) {
							// Deterministic jitter to break overlaps.
							const a = i * 2.399963;
							dx = Math.cos(a) * 0.01;
							dy = Math.sin(a) * 0.01;
							d2 = 1e-4;
						}
						const d = Math.sqrt(d2);
						// $1/d^2$ falloff: force vector $\propto \vec{d}/d^3$.
						const f = (repulseK * damp) / d2;
						const fx = (f * dx) / d;
						const fy = (f * dy) / d;
						fxAcc += fx;
						fyAcc += fy;
						dispX[j] = dispX[j]! - fx;
						dispY[j] = dispY[j]! - fy;
					}
				}
			}
			dispX[i] = dispX[i]! + fxAcc;
			dispY[i] = dispY[i]! + fyAcc;
		}

		// Springs (edges). Extension-proportional displacement:
		// $|\Delta| = \text{spring} \cdot w \cdot \text{damp} \cdot (d - L)$.
		for (let e = 0; e < edgeSrc.length; e++) {
			const a = edgeSrc[e]!;
			const b = edgeDst[e]!;
			const w = edgeWeight ? edgeWeight[e]! : 0.5;
			const dx = x[b]! - x[a]!;
			const dy = y[b]! - y[a]!;
			const d = Math.sqrt(dx * dx + dy * dy) || 1e-6;
			const f = (spring * w * damp * (d - ideal)) / d;
			dispX[a] = dispX[a]! + f * dx;
			dispY[a] = dispY[a]! + f * dy;
			dispX[b] = dispX[b]! - f * dx;
			dispY[b] = dispY[b]! - f * dy;
		}

		// Apply capped displacement (annealed cap).
		const cap = maxDisp * (0.66 + 0.34 * damp);
		for (let i = 0; i < n; i++) {
			const dx = dispX[i]!;
			const dy = dispY[i]!;
			const mag = Math.sqrt(dx * dx + dy * dy);
			if (mag > cap) {
				x[i] = x[i]! + (dx / mag) * cap;
				y[i] = y[i]! + (dy / mag) * cap;
			} else {
				x[i] = x[i]! + dx;
				y[i] = y[i]! + dy;
			}
		}
	}

	return { x, y };
}
