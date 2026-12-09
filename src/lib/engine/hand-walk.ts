/**
 * Growable hand-walk trail: row $0$ is the encoded input. A jump copies one
 * visible row and replaces exactly one position; `append` copies a full row
 * already sampled by the worker.
 *
 * The trail draws no RNG and holds no future: the reader's jump or random
 * step decides the next row. The buffer is preallocated at
 * `(maxSteps + 1) * L` cells and rows beyond the built tail are overwritten,
 * so branching from an earlier row truncates the future instead of growing a
 * tree.
 */
/**
 * Row kinds, recorded per step so the built prefix can be read: the start
 * row $0$, a jump or flip (one position), and a full-row diffuse.
 */
export const ROW_START = 0;
export const ROW_JUMP = 1;
export const ROW_DIFFUSE = 2;

export class HandWalk {
	/** Sequence length $L$. */
	readonly length: number;
	/** Maximum number of jumps the trail may hold. */
	readonly maxSteps: number;

	private readonly buffer: Int32Array;
	/** Parallel sampled-edge buffer; `-1` where a cell took no edge. */
	private readonly edgeBuffer: Int32Array;
	/** Parallel kind buffer; row $0$ is `ROW_START`, beyond the tail is stale. */
	private readonly kindBuffer: Uint8Array;
	/** Number of built steps $T$; row $T$ is the visible tail. */
	private _T = 0;

	/**
	 * @param inputIds - Row $0$, length $L$.
	 * @param maxSteps - Maximum $T$ (the schedule horizon).
	 */
	constructor(inputIds: Int32Array, maxSteps: number) {
		this.length = inputIds.length;
		this.maxSteps = Math.max(0, maxSteps);
		this.buffer = new Int32Array((this.maxSteps + 1) * this.length);
		this.buffer.set(inputIds);
		this.edgeBuffer = new Int32Array((this.maxSteps + 1) * this.length).fill(-1);
		this.kindBuffer = new Uint8Array(this.maxSteps + 1);
	}

	/** Number of built steps $T$. */
	get T(): number {
		return this._T;
	}

	/** The built rows, row-major $(T+1) \times L$. */
	get rows(): Int32Array {
		return this.buffer.subarray(0, (this._T + 1) * this.length);
	}

	/** Row $t$ as a view; no copy. */
	tokensAt(t: number): Int32Array {
		const L = this.length;
		return this.buffer.subarray(t * L, (t + 1) * L);
	}

	/** The built edge rows, row-major $(T+1) \times L$. */
	get edges(): Int32Array {
		return this.edgeBuffer.subarray(0, (this._T + 1) * this.length);
	}

	/** Edge row $t$ as a view; no copy. */
	edgesAt(t: number): Int32Array {
		const L = this.length;
		return this.edgeBuffer.subarray(t * L, (t + 1) * L);
	}

	/**
	 * Number of diffuse rows among the built rows $1..T$ — the index a ramp
	 * schedule is read at. Jumps and flips never advance it, and rows beyond
	 * the tail are not counted, so undo and branch truncation fall out.
	 */
	get diffuseSteps(): number {
		let n = 0;
		for (let t = 1; t <= this._T; t++) {
			if (this.kindBuffer[t] === ROW_DIFFUSE) n++;
		}
		return n;
	}

	/**
	 * Append one row from visible row `from`: copy every cell and its edge,
	 * then replace `position` with `tokenId` and `edge`. Rows after `from`
	 * are discarded. Fails when `from` or `position` is out of range, or the
	 * jump would exceed the horizon.
	 */
	jump(from: number, position: number, tokenId: number, edge = -1): boolean {
		if (from < 0 || from > this._T) return false;
		if (from >= this.maxSteps) return false;
		if (position < 0 || position >= this.length) return false;

		const L = this.length;
		const src = from * L;
		const dst = (from + 1) * L;
		this.buffer.copyWithin(dst, src, src + L);
		this.edgeBuffer.copyWithin(dst, src, src + L);
		this.buffer[dst + position] = tokenId;
		this.edgeBuffer[dst + position] = edge;
		this.kindBuffer[from + 1] = ROW_JUMP;
		this._T = from + 1;
		return true;
	}

	/**
	 * Append a full row from visible row `from`: copy every cell of `row`
	 * and, when supplied, its edges; discard the future, and make the copy
	 * the new tail. Without edges the new row is all `-1`. Fails when `from`
	 * is out of range, a buffer is not length $L$, or the step would exceed
	 * the horizon.
	 */
	append(from: number, row: Int32Array, edges?: Int32Array): boolean {
		if (from < 0 || from > this._T) return false;
		if (from >= this.maxSteps) return false;
		if (row.length !== this.length) return false;
		if (edges && edges.length !== this.length) return false;

		const dst = (from + 1) * this.length;
		this.buffer.set(row, dst);
		if (edges) {
			this.edgeBuffer.set(edges, dst);
		} else {
			this.edgeBuffer.fill(-1, dst, dst + this.length);
		}
		this.kindBuffer[from + 1] = ROW_DIFFUSE;
		this._T = from + 1;
		return true;
	}

	/** Pop the tail row; a no-op at $T = 0$. */
	undo(): boolean {
		if (this._T === 0) return false;
		this._T--;
		return true;
	}
}
