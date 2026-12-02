export interface ChainStep {
	id: number;
	label: string;
	/** Relation label for the transition into this chip, when traced. */
	title?: string;
}

/**
 * Collapse a time column to its actual token changes: the first state, then
 * one step per change in token id. A diffuse step that leaves a position
 * unchanged adds no chip; a return to an earlier id is a new change.
 *
 * `titles` is indexed by column step, matching the trace slice the inspector
 * pages alongside the column.
 */
export function chainSteps(
	column: Int32Array,
	labels: readonly string[],
	titles?: readonly (string | undefined)[],
): ChainStep[] {
	const out: ChainStep[] = [];
	for (let i = 0; i < column.length; i++) {
		const id = column[i];
		if (id === undefined) continue;
		if (i > 0 && id === column[i - 1]) continue;
		const title = titles?.[i];
		out.push({ id, label: labels[i] ?? '', ...(title ? { title } : {}) });
	}
	return out;
}
