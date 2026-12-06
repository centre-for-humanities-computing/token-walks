/**
 * Message protocol for the trajectory Web Worker.
 *
 * Uses discriminated unions so both sides can narrow on `kind`.
 * The worker receives a spec and constructs strategy/schedule internally;
 * no closures cross the worker boundary.
 */

import type { TrajectorySpec } from '../engine/types.js';
import type { ConnectivityReport } from '../engine/connectivity.js';
import type { WordNetCategory } from '../wordnet/loader.js';

// ---- Requests (main → worker) ----

export interface TrajectoryWorkerComputeRequest {
	kind: 'compute';
	/** Monotonic request id for staleness detection. */
	requestId: number;
	/** The trajectory spec (all fields serializable). */
	spec: TrajectorySpec;
}

/**
 * Query the inspection graph for the token dialog.
 *
 * Asks the worker to build a graph showing the focused token's trajectory
 * (the chain of tokens $x_0 \to x_1 \to \cdots \to x_t$ at one sequence
 * position) plus the 1-hop neighborhood of the current token. Edge
 * weights are exact transition probabilities $Q_s(x_{s+1} \mid x_s)$
 * computed by the strategy. Neighborhoods exclude the ergodicity floor.
 *
 * The trajectory column and per-step $\beta$ values are supplied by the
 * main thread (it owns the computed trajectory); the worker owns the
 * strategy instance needed to evaluate $Q_s$.
 */
export interface TrajectoryWorkerNeighborsRequest {
	kind: 'neighbors';
	/** Monotonic request id (separate counter from compute requests). */
	requestId: number;
	tokenizerId: string;
	strategyId: string;
	/** Strategy config (maxDistance, k, tau, mode, …) for read-time filtering. */
	strategyConfig: Record<string, unknown>;
	/** Vocabulary size $K$ (needed to instantiate the strategy). */
	vocabSize: number;
	/** Append-only OOV table: index `i` has id `Tokenizer.vocabSize + i`. */
	oovTokens?: readonly string[];
	/** The hovered token's trajectory column: $x_0, x_1, \ldots, x_t$. */
	column: Int32Array;
	/** Step in `column` to focus: only this node's 1-hop neighbors are drawn. */
	focusStep: number;
	/** Schedule $\beta$ values: $\beta_0, \ldots, \beta_{t-1}$ (length = column.length - 1). */
	betas: Float32Array;
	/** Spread limit mode for the neighborhood. */
	limitMode: 'top-k' | 'top-p';
	/** Top-k cutoff (used when `limitMode === 'top-k'`). */
	k: number;
	/** Cumulative probability cutoff in $[0, 1]$ (used when `limitMode === 'top-p'`). */
	p: number;
}

/**
 * Page the focused token's complete stored neighbourhood for the pinned
 * inspector's list. Reads the provider's distance order directly at one
 * `offset`/`limit` window; the graph keeps its separate top-eight cut.
 */
export interface TrajectoryWorkerNeighborsListRequest {
	kind: 'neighbors-list';
	/** Monotonic request id (separate counter from compute requests). */
	requestId: number;
	tokenizerId: string;
	strategyId: string;
	strategyConfig: Record<string, unknown>;
	vocabSize: number;
	/** Append-only OOV table: index `i` has id `Tokenizer.vocabSize + i`. */
	oovTokens?: readonly string[];
	/** Token id whose stored neighbourhood is paged. */
	tokenId: number;
	/** Offset into the distance-sorted stored list. */
	offset: number;
	/** Maximum number of rows to return. */
	limit: number;
	/** Column edge trace, one entry per step; the first page asks for it. */
	trace?: Int32Array;
}

/**
 * Sample one hand-walk step from the supplied visible row.
 *
 * The main thread owns the row and the schedule, so the worker only
 * resolves the strategy resource, draws from
 * `createRng(deriveSeed(seed, destinationStep))`, and returns the result.
 * A `flip` returns one token; a `diffuse` returns one full row. No
 * future row and no full trajectory is computed.
 */
export interface TrajectoryWorkerStepRequest {
	kind: 'step';
	/** Which kind of step to take. */
	mode: 'flip' | 'diffuse';
	/** Monotonic request id (separate counter from compute requests). */
	requestId: number;
	tokenizerId: string;
	strategyId: string;
	strategyConfig: Record<string, unknown>;
	/** Vocabulary size $K$ (needed to instantiate the strategy). */
	vocabSize: number;
	/** Append-only OOV table: index `i` has id `Tokenizer.vocabSize + i`. */
	oovTokens?: readonly string[];
	/** The visible seed. */
	seed: number;
	/** Destination step $t+1$; the stream is derived from this alone. */
	destinationStep: number;
	/** The rate $\beta_t$ for the step out of the visible row. */
	beta: number;
	/** The visible row $x_t$, length $L$. */
	row: Int32Array;
	/** The one position to sample for a `flip`; ignored by `diffuse`. */
	position?: number;
}

/**
 * Build the **union graph** for the full-graph view: one token-space
 * graph merging the trajectories of *all* positions over all steps
 * $0..T$, plus the 1-hop neighborhood of every trajectory node (when
 * the strategy supports one), laid out with the large force layout.
 *
 * The full rows buffer is copied by the main thread and transferred;
 * the worker builds the graph and layout in chunks, posting progress
 * (`union-graph-progress`) and aborting early when a newer request
 * supersedes this one.
 */
export interface TrajectoryWorkerUnionGraphRequest {
	kind: 'union-graph';
	/**
	 * Monotonic request id from the graph store's own counter. The worker
	 * honors only the newest union-graph request id; older builds abort.
	 */
	requestId: number;
	tokenizerId: string;
	strategyId: string;
	/** Strategy config (maxDistance, k, tau, mode, …) for read-time filtering. */
	strategyConfig: Record<string, unknown>;
	/** Vocabulary size $K$; the mask sentinel id is also $K$. */
	vocabSize: number;
	/** Append-only OOV table: index `i` has id `Tokenizer.vocabSize + i`. */
	oovTokens?: readonly string[];
	/** Full trajectory rows, row-major $(T+1) \times L$ (transferred). */
	rows: Int32Array;
	/** Number of noise steps $T$. */
	T: number;
	/** Sequence length $L$. */
	L: number;
	/** Spread limit mode for the neighborhood. */
	limitMode: 'top-k' | 'top-p';
	/** Top-k cutoff (used when `limitMode === 'top-k'`). */
	k: number;
	/** Cumulative probability cutoff in $[0, 1]$ (used when `limitMode === 'top-p'`). */
	p: number;
}

export type TrajectoryWorkerRequest =
	| TrajectoryWorkerComputeRequest
	| TrajectoryWorkerNeighborsRequest
	| TrajectoryWorkerNeighborsListRequest
	| TrajectoryWorkerStepRequest
	| TrajectoryWorkerUnionGraphRequest;

// ---- Responses (worker → main) ----

/** Computation phase a progress message refers to. */
export type TrajectoryWorkerPhase = 'preparing' | 'materializing' | 'embeddings' | 'walking';

/** Phases of the union-graph build: neighborhood pass, then layout. */
export type UnionGraphPhase = 'neighbors' | 'layout';

export interface TrajectoryWorkerProgressResponse {
	kind: 'progress';
	requestId: number;
	/** Which phase the progress refers to. */
	phase: TrajectoryWorkerPhase;
	/** Units completed in the current phase. */
	step: number;
	/** Total units in the current phase. */
	total: number;
}

export interface TrajectoryWorkerComputeResultResponse {
	kind: 'result';
	requestId: number;
	/** The computed trajectory rows buffer, transferred. */
	rows: Int32Array;
	/** Number of noise steps $T$. */
	T: number;
	/** Sequence length $L$. */
	length: number;
	/** The seed used. */
	seed: number;
	/** Fraction of letter-bearing positions covered by WordNet, when active. */
	coverage?: number;
}

/** A node in the neighborhood graph. */
export interface NeighborGraphNode {
	/** Token id. */
	id: number;
	/** Role in the graph: `'trajectory'` (on the walked path) or `'neighbor'`. */
	role: 'trajectory' | 'neighbor';
	/**
	 * Chronology anchor: the trajectory step $s$ at which this token
	 * appeared (first occurrence for trajectory nodes; the anchor step
	 * for neighbors). Drives the saturation ramp.
	 */
	anchorStep: number;
	/** Display string for the token. */
	label: string;
}

/** A directed edge in the inspection graph. */
export interface NeighborGraphEdge {
	/** Source token id. */
	from: number;
	/** Target token id. */
	to: number;
	/**
	 * Edge weight in $[0, 1]$: for trajectory edges the exact transition
	 * probability $Q_s(x_{s+1} \mid x_s)$; for neighborhood edges the
	 * floor-free softmax weight over $-d/\tau$.
	 */
	weight: number;
	/** Raw distance between the endpoints (0 for trajectory edges). */
	dist: number;
	/** Whether this edge is on the walked trajectory. */
	trajectory: boolean;
	/**
	 * Chronology anchor: the step $s$ at which this transition happened
	 * (trajectory edges) or the anchor step of the neighborhood
	 * (neighborhood edges). Drives the saturation ramp.
	 */
	anchorStep: number;
	/**
	 * The trajectory steps $s$ at which this transition was taken
	 * (trajectory edges only; a token pair can recur). Empty for
	 * neighborhood edges.
	 */
	steps: number[];
}

/** The inspection graph: trajectory chain + 1-hop neighborhood. */
export interface NeighborGraph {
	nodes: NeighborGraphNode[];
	edges: NeighborGraphEdge[];
	/**
	 * Whether a neighborhood could be computed. `false` when the strategy
	 * has no neighborhood support (uniform) or no neighbors were in range
	 * — the trajectory is still present either way.
	 */
	hasNeighborhood: boolean;
	/**
	 * Whether the focused position is frozen in the hand walk. The worker
	 * reads it with the same visible-row mask rule the step uses.
	 */
	frozen?: boolean;
}

export interface TrajectoryWorkerNeighborsResultResponse {
	kind: 'neighbors';
	requestId: number;
	/** The built graph (always non-null; check `hasNeighborhood`). */
	graph: NeighborGraph;
}

/** One sampled hand-walk result: a Flip token or a Diffuse row. */
export interface TrajectoryWorkerStepResultResponse {
	kind: 'step';
	requestId: number;
	/** The sampled token id $x_{t+1}$ at the requested position (Flip). */
	tokenId?: number;
	/** The sampled next row $x_{t+1}$, length $L$ (Diffuse). */
	row?: Int32Array;
	/** Bundle edge index of the sampled jump, or `-1` (Flip). */
	edge?: number;
	/** Per-position edge indices for the next row, or `-1` (Diffuse). */
	edges?: Int32Array;
}

/** One row of the stored-neighbourhood list. */
export interface NeighborListEntry {
	/** Token id. */
	id: number;
	/** Display string for the token, resolved by `tokenLabel`. */
	label: string;
	/** Raw provider distance (nearest first); absent on edge-backed pages. */
	dist?: number;
	/** WordNet relation category of the sampled edge, if this is one. */
	category?: WordNetCategory;
	/** Decoded target synset label for the sampled edge. */
	synset?: string;
	/** Bundle index of the sampled edge. */
	edge?: number;
}

/** One page of the stored-neighbourhood list. */
export interface NeighborListPage {
	/** Rows in this page, distance ascending. */
	entries: NeighborListEntry[];
	/** Length of the provider's full stored list for the token. */
	total: number;
	/** Farthest distance in the full stored list, when rows carry distances. */
	maxDist?: number;
	/** Whether the strategy has a neighbourhood provider at all. */
	hasNeighborhood: boolean;
	/**
	 * Whether the focused position is frozen for a hand-walk step. Present
	 * only on pages with a neighbourhood; provider-less pages omit it.
	 */
	frozen?: boolean;
	/** Relation label per trace step, or absent where the step took no edge. */
	stepLabels?: (string | undefined)[];
}

export interface TrajectoryWorkerNeighborsListResultResponse extends NeighborListPage {
	kind: 'neighbors-list';
	requestId: number;
}

export interface TrajectoryWorkerComputeErrorResponse {
	kind: 'error';
	requestId: number;
	message: string;
}

export interface TrajectoryWorkerNeighborsErrorResponse {
	kind: 'neighbors-error';
	requestId: number;
	message: string;
}

export interface TrajectoryWorkerNeighborsListErrorResponse {
	kind: 'neighbors-list-error';
	requestId: number;
	message: string;
}

export interface TrajectoryWorkerStepErrorResponse {
	kind: 'step-error';
	requestId: number;
	message: string;
}

/** The built union graph with its layout, in compact typed-array form. */
export interface UnionGraph {
	/** Number of nodes; all per-node arrays have this length. */
	nodeCount: number;
	/** Number of noise steps the graph was built over. */
	T: number;
	/** Token id per node (the mask sentinel is the vocab size). */
	ids: Int32Array;
	/** First step any position held this token; $-1$ for neighbor-only nodes. */
	trajStep: Int32Array;
	/** Step at which the node becomes visible ($t \ge$ `revealStep`). */
	revealStep: Int32Array;
	/** Display string per node. */
	labels: string[];
	/** Edge endpoints as node indices. */
	edgeSrc: Int32Array;
	edgeDst: Int32Array;
	/** Step at which the edge becomes visible ($t \ge$ `firstStep`). */
	edgeFirstStep: Int32Array;
	/** How many times any position took a trajectory edge (1 for neighbor edges). */
	edgeCount: Int32Array;
	/** 1 for trajectory edges, 0 for neighborhood edges. */
	edgeTraj: Uint8Array;
	hasNeighborhood: boolean;
	/** True when the size guards shrank or skipped the neighborhood. */
	truncated: boolean;
	/** Connectivity of the neighbourhood graph; `null` without a neighbourhood. */
	connectivity: ConnectivityReport | null;
	/** Layout positions (world units). */
	layoutX: Float32Array;
	layoutY: Float32Array;
}

export interface TrajectoryWorkerUnionGraphProgressResponse {
	kind: 'union-graph-progress';
	requestId: number;
	phase: UnionGraphPhase;
	/** Units completed in the current phase. */
	step: number;
	/** Total units in the current phase. */
	total: number;
}

export interface TrajectoryWorkerUnionGraphResultResponse {
	kind: 'union-graph';
	requestId: number;
	graph: UnionGraph;
}

export interface TrajectoryWorkerUnionGraphErrorResponse {
	kind: 'union-graph-error';
	requestId: number;
	message: string;
}

export type TrajectoryWorkerResultResponse =
	| TrajectoryWorkerComputeResultResponse
	| TrajectoryWorkerNeighborsResultResponse
	| TrajectoryWorkerNeighborsListResultResponse
	| TrajectoryWorkerStepResultResponse
	| TrajectoryWorkerUnionGraphResultResponse;

export type TrajectoryWorkerErrorResponse =
	| TrajectoryWorkerComputeErrorResponse
	| TrajectoryWorkerNeighborsErrorResponse
	| TrajectoryWorkerNeighborsListErrorResponse
	| TrajectoryWorkerStepErrorResponse
	| TrajectoryWorkerUnionGraphErrorResponse;

export type TrajectoryWorkerResponse =
	| TrajectoryWorkerProgressResponse
	| TrajectoryWorkerResultResponse
	| TrajectoryWorkerErrorResponse
	| TrajectoryWorkerUnionGraphProgressResponse;
