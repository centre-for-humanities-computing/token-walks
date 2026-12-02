import { describe, expect, it } from 'vitest';
import { chainSteps } from './chain-steps.js';

describe('chainSteps', () => {
	it('keeps one chip per change and labels it from the first step of the run', () => {
		const column = Int32Array.from([5, 5, 5, 7, 7, 9]);
		const labels = ['a', 'b', 'c', 'd', 'e', 'f'];
		expect(chainSteps(column, labels)).toEqual([
			{ id: 5, label: 'a' },
			{ id: 7, label: 'd' },
			{ id: 9, label: 'f' },
		]);
	});

	it('keeps a return to an earlier id as a new step', () => {
		const column = Int32Array.from([1, 2, 1, 2]);
		expect(chainSteps(column, ['a', 'b', 'c', 'd'])).toEqual([
			{ id: 1, label: 'a' },
			{ id: 2, label: 'b' },
			{ id: 1, label: 'c' },
			{ id: 2, label: 'd' },
		]);
	});

	it('keeps different ids with the same decoded label separate', () => {
		const column = Int32Array.from([1, 2]);
		expect(chainSteps(column, ['same', 'same'])).toEqual([
			{ id: 1, label: 'same' },
			{ id: 2, label: 'same' },
		]);
	});

	it('attaches a title to the chip at its column step', () => {
		const column = Int32Array.from([1, 1, 2]);
		const titles = [undefined, undefined, 'hypernym → b (n.)'];
		expect(chainSteps(column, ['a', 'a', 'b'], titles)).toEqual([
			{ id: 1, label: 'a' },
			{ id: 2, label: 'b', title: 'hypernym → b (n.)' },
		]);
	});

	it('returns no steps for an empty column', () => {
		expect(chainSteps(new Int32Array(0), [])).toEqual([]);
	});
});
