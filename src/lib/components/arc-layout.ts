/**
 * Geometry for the radial neighbour arc.
 *
 * Entries sit on an open 240° arc with equal angular spacing, leaving a gap
 * at the bottom for the chain strip. Rank 0 is the left end and angles grow
 * clockwise from twelve o'clock:
 *
 * $$ \theta_i = -120^\circ + i \cdot \frac{240^\circ}{n - 1}, \qquad
 *    x_i = c_x + r \sin \theta_i, \qquad y_i = c_y - r \cos \theta_i. $$
 *
 * Label boxes are a fixed size, so adjacent entries meet when the radius
 * shrinks: their centre distance is $2r \sin(120^\circ / (n - 1))$.
 *
 * The arc draws a window of $\min(\text{count}, 8)$ entries starting at a
 * rank; the geometry depends on the window size, not on the stored count.
 */

export const ARC_SPAN = 240;
export const ARC_START = -120;
/** A chip's fixed box, in px; long labels ellipsize. */
export const ARC_CHIP_WIDTH = 72;
export const ARC_CHIP_HEIGHT = 22;
/** Preferred radius; shrinks with the panel width or height. */
export const ARC_MAX_RADIUS = 150;
/** Room above the top box and below the lowest one, in px. */
export const ARC_MARGIN = 8;
/** The arc never shows more than the ranks the shelf also reaches. */
export const ARC_MAX_ENTRIES = 8;
/** Adjacent boxes need this centre distance before the arc sheds a rank. */
export const ARC_MIN_CHORD = 76;

export interface ArcBox {
	x: number;
	y: number;
	width: number;
	height: number;
}

export interface ArcEntry {
	/** Rank in the provider's distance order (0 = nearest). */
	index: number;
	/** Degrees clockwise from twelve o'clock. */
	angle: number;
	/** Box centre. */
	cx: number;
	cy: number;
	box: ArcBox;
}

export interface ArcLayout {
	width: number;
	/** Height the band needs at this radius. */
	height: number;
	radius: number;
	cx: number;
	cy: number;
	entries: ArcEntry[];
}

/** Radius for a panel `width` by `height` px: 150, shrinking with either. */
export function arcRadius(width: number, height = Infinity): number {
	const byWidth = width * 0.42;
	const byHeight = (height - ARC_CHIP_HEIGHT - 2 * ARC_MARGIN) / 1.5;
	return Math.max(0, Math.min(ARC_MAX_RADIUS, byWidth, byHeight));
}

/** Band height a radius needs, including the chips and their margins. */
export function arcBandHeight(radius: number): number {
	// Top box: $c_y - r - h/2$; lowest box ($\pm 120^\circ$): $c_y + r/2 + h/2$.
	return 1.5 * radius + ARC_CHIP_HEIGHT + 2 * ARC_MARGIN;
}

/**
 * Largest count not above `count` whose adjacent boxes clear
 * `ARC_MIN_CHORD`; the adjacent centre distance is
 * $2r \sin(120^\circ / (n - 1))$. Falls back to a lone entry.
 */
export function fitCount(count: number, radius: number): number {
	for (let n = Math.min(count, ARC_MAX_ENTRIES); n > 1; n--) {
		if (2 * radius * Math.sin((2 * Math.PI) / 3 / (n - 1)) >= ARC_MIN_CHORD) return n;
	}
	return Math.min(count, 1);
}

/** Entries the arc can show for `count` stored at this radius. */
export function visibleCount(count: number, radius: number): number {
	return Math.min(count, ARC_MAX_ENTRIES, fitCount(count, radius));
}

/**
 * Largest window start that still fills the arc: the window ends on the last
 * stored entry rather than past it, and never starts before rank 0.
 */
export function clampWindowStart(start: number, count: number, radius: number): number {
	return Math.max(0, Math.min(start, count - visibleCount(count, radius)));
}

const rad = (deg: number) => (deg * Math.PI) / 180;

export function arcLayout(
	count: number,
	width: number,
	panelHeight = Infinity,
	start = 0,
): ArcLayout {
	const radius = arcRadius(width, panelHeight);
	const height = arcBandHeight(radius);
	const shown = visibleCount(count, radius);
	// The layout is pure: a stale `start` from a longer list is clamped here.
	const first = clampWindowStart(start, count, radius);
	const cx = width / 2;
	const cy = ARC_MARGIN + radius + ARC_CHIP_HEIGHT / 2;
	const entries: ArcEntry[] = [];
	for (let i = 0; i < shown; i++) {
		// A lone entry sits at the left end, like rank 0 of a longer arc.
		const angle = shown === 1 ? ARC_START : ARC_START + (i * ARC_SPAN) / (shown - 1);
		const ex = cx + radius * Math.sin(rad(angle));
		const ey = cy - radius * Math.cos(rad(angle));
		entries.push({
			index: first + i,
			angle,
			cx: ex,
			cy: ey,
			box: {
				x: ex - ARC_CHIP_WIDTH / 2,
				y: ey - ARC_CHIP_HEIGHT / 2,
				width: ARC_CHIP_WIDTH,
				height: ARC_CHIP_HEIGHT,
			},
		});
	}
	return { width, height, radius, cx, cy, entries };
}
