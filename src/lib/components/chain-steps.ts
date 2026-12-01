export interface ChainStep {
	id: number;
	label: string;
}

/**
 * Collapse a time column to its actual token changes: the first state, then
 * one step per change in token id. A diffuse step that leaves a position
 * unchanged adds no chip; a return to an earlier id is a new change.
 */
export function chainSteps(column: Int32Array, labels: readonly string[]): ChainStep[] {
	const out: ChainStep[] = [];
	for (let i = 0; i < column.length; i++) {
		const id = column[i];
		if (id === undefined) continue;
		if (i > 0 && id === column[i - 1]) continue;
		out.push({ id, label: labels[i] ?? '' });
	}
	return out;
}
