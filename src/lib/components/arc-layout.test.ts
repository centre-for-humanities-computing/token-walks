import { describe, expect, it } from 'vitest';
import { ARC_SPAN, ARC_START, arcLayout, arcRadius, fitCount } from './arc-layout.js';
import type { ArcBox } from './arc-layout.js';

function overlaps(a: ArcBox, b: ArcBox): boolean {
	return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}

describe('arcLayout', () => {
	it('spaces eight entries equally over the open 240° arc', () => {
		const layout = arcLayout(8, 380);
		expect(layout.entries[0]!.angle).toBeCloseTo(ARC_START);
		expect(layout.entries[7]!.angle).toBeCloseTo(ARC_START + ARC_SPAN);
		const step = ARC_SPAN / 7;
		for (let i = 1; i < 8; i++) {
			expect(layout.entries[i]!.angle - layout.entries[i - 1]!.angle).toBeCloseTo(step);
		}
	});

	it('places every centre on the circle at the chosen radius', () => {
		const layout = arcLayout(8, 380);
		expect(layout.radius).toBe(150);
		for (const e of layout.entries) {
			expect(Math.hypot(e.cx - layout.cx, e.cy - layout.cy)).toBeCloseTo(layout.radius);
		}
	});

	it('is deterministic for the same input', () => {
		expect(arcLayout(8, 380)).toEqual(arcLayout(8, 380));
	});

	it('shrinks the radius on a narrow panel', () => {
		expect(arcRadius(380)).toBe(150);
		expect(arcRadius(300)).toBeCloseTo(126);
	});

	it('caps the arc at eight entries however many are stored', () => {
		expect(arcLayout(25, 380).entries.length).toBe(8);
		expect(arcLayout(3, 380).entries.length).toBe(3);
	});

	it('sheds ranks when the band is short', () => {
		const mid = arcLayout(8, 380, 200);
		expect(mid.radius).toBeCloseTo(108);
		expect(mid.entries.length).toBe(6);
		const short = arcLayout(8, 380, 150);
		expect(short.radius).toBeCloseTo(74.67, 1);
		expect(short.entries.length).toBe(4);
		expect(arcLayout(8, 380, 80).entries.length).toBe(1);
	});

	it('keeps a rank only while its adjacent chord clears the chip', () => {
		expect(fitCount(8, 150)).toBe(8);
		expect(fitCount(8, 126)).toBe(7);
		expect(fitCount(8, 108)).toBe(6);
		expect(fitCount(8, 75)).toBe(4);
		expect(fitCount(8, 20)).toBe(1);
		expect(fitCount(3, 150)).toBe(3);
	});

	it('prints the eight-entry geometry table and keeps every box apart', () => {
		const layout = arcLayout(8, 380);
		const rows = layout.entries.map((e) =>
			[
				e.index,
				e.angle.toFixed(1),
				e.cx.toFixed(1),
				e.cy.toFixed(1),
				e.box.x.toFixed(1),
				e.box.y.toFixed(1),
			].join('\t'),
		);
		process.stdout.write(
			`arc table (width=${layout.width}, radius=${layout.radius})\nrank\tdeg\tcx\tcy\tbox.x\tbox.y\n${rows.join('\n')}\n`,
		);

		for (let i = 0; i < layout.entries.length; i++) {
			const box = layout.entries[i]!.box;
			expect(box.x).toBeGreaterThanOrEqual(0);
			expect(box.x + box.width).toBeLessThanOrEqual(layout.width);
			expect(box.y).toBeGreaterThanOrEqual(0);
			expect(box.y + box.height).toBeLessThanOrEqual(layout.height);
			for (let j = i + 1; j < layout.entries.length; j++) {
				expect(overlaps(box, layout.entries[j]!.box)).toBe(false);
			}
		}
	});
});
