/**
 * Format a neighbour distance at two significant digits, e.g. `0.1234` →
 * `"0.12"`, `1.234` → `"1.2"`, `12.34` → `"12"`. Trailing zeros are dropped
 * so whole numbers stay short.
 */
export function formatDistance(value: number): string {
	return Number(value.toPrecision(2)).toString();
}
