import { describe, it, expect, afterEach } from 'vitest';
import { scheduleStore } from './schedule.svelte.js';

afterEach(() => {
	scheduleStore.selectSchedule('constant');
	scheduleStore.setMultiplier(1);
});

describe('scheduleStore defaults', () => {
	it('defaults to the constant schedule', () => {
		expect(scheduleStore.currentId).toBe('constant');
	});

	it('holds the flat rate beta_t = 0.02 lambda across the horizon', () => {
		scheduleStore.selectSchedule('constant');
		const instance = scheduleStore.instance;
		expect(instance).not.toBeNull();
		for (let t = 0; t < scheduleStore.T; t++) {
			expect(instance!.beta(t)).toBeCloseTo(0.02, 10);
		}
	});

	it('re-instantiates at a scaled rate when the multiplier changes', () => {
		scheduleStore.selectSchedule('constant');
		scheduleStore.setMultiplier(2);
		expect(scheduleStore.multiplier).toBe(2);
		expect(scheduleStore.instance!.beta(0)).toBeCloseTo(0.04, 6);
		expect(scheduleStore.instance!.beta(scheduleStore.T - 1)).toBeCloseTo(0.04, 6);
	});
});
