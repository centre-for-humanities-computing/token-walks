import { describe, expect, it } from 'vitest';
import { formatDistance } from './distance-format.js';

describe('formatDistance', () => {
	it('keeps two significant digits', () => {
		expect(formatDistance(0.1234)).toBe('0.12');
		expect(formatDistance(1.234)).toBe('1.2');
		expect(formatDistance(12.34)).toBe('12');
		expect(formatDistance(0.05)).toBe('0.05');
		expect(formatDistance(0)).toBe('0');
	});
});
