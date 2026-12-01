// The inspector's stored neighbourhood through the rotated arc: turning the
// window requests the next 25-row page before it reaches the loaded tail, a
// jump appends one row and restarts the list at the new token's page 0, and a
// rotated jump is legal even for a distance the kernel never offered.
import { expect, test, type Page } from '@playwright/test';
import { readProse } from './prose';

const TIMEOUT = 120_000;
const INPUT = 'The quick brown fox';
/** The arc's eight-chip window on the default panel. */
const VISIBLE = 8;

async function openTrail(page: Page): Promise<void> {
	await page.goto('/');
	await expect(page.getByTestId('app-status')).toHaveAttribute('data-trajectory-status', 'ready', {
		timeout: TIMEOUT,
	});
	await page.getByRole('button', { name: 'Edit' }).click();
	await page.getByTestId('input-text').fill(INPUT);
	await expect(page.getByTestId('noise-button')).toBeEnabled({ timeout: TIMEOUT });
	await page.getByTestId('noise-button').click();
	await expect(page.getByTestId('app-status')).toHaveAttribute('data-trajectory-status', 'ready', {
		timeout: TIMEOUT,
	});
}

/** Click a prose token and wait for its inspector. */
async function pin(page: Page, index: number): Promise<void> {
	await page.getByTestId('prose-token').nth(index).click();
	await expect(page.getByRole('dialog')).toBeVisible({ timeout: TIMEOUT });
}

/** Jump to the first neighbour node in the inspector. */
async function pick(page: Page): Promise<void> {
	const dialog = page.getByRole('dialog');
	const node = dialog.locator('g.node.neighbor[role="button"]').first();
	await expect(node).toBeVisible({ timeout: TIMEOUT });
	await node.locator('circle').click();
	await expect(dialog).toBeVisible();
}

/** The arc window's token ids, left to right. */
async function windowIds(page: Page): Promise<string[]> {
	const entries = page.getByRole('dialog').locator('.radial-arc button.arc-entry');
	return entries.evaluateAll((els) => els.map((el) => el.getAttribute('data-token-id')!));
}

test('neighbor list: rotation prefetches pages and a jump resets to page 0', async ({ page }) => {
	const errors: string[] = [];
	page.on('pageerror', (e) => errors.push(e.message));
	page.on('console', (m) => {
		if (m.type() === 'error') errors.push(m.text());
	});

	await openTrail(page);
	await pin(page, 1);

	const dialog = page.getByRole('dialog');
	const rows = dialog.locator('.neighbor-list .row');
	const caption = dialog.locator('.neighbor-list .caption');
	await expect(rows.first()).toBeVisible({ timeout: TIMEOUT });
	await expect(caption).toContainText('Neighbours (');

	// The graph keeps its top-eight overview while the list reaches further.
	const graphNodes = await dialog.locator('g.node.neighbor').count();
	expect(graphNodes).toBeLessThanOrEqual(8);
	const total = Number((await caption.innerText()).match(/\((\d+)\)/)![1]);
	expect(total).toBeGreaterThan(VISIBLE);
	const firstPage = await rows.count();
	expect(firstPage).toBe(Math.min(25, total));

	// Turn the window to the end, one entry at a time. Consecutive windows
	// overlap by seven ranks, so the ids show no gaps or repeats; the page
	// must land one window early, so Next never goes dead short of the end.
	const arc = dialog.locator('.radial-arc');
	const next = arc.getByRole('button', { name: 'Next neighbours' });
	let previous = await windowIds(page);
	const seen = [...previous];
	for (let step = 0; step < total; step++) {
		if (!(await next.isEnabled())) break;
		await next.click();
		const window = await windowIds(page);
		expect(window.slice(0, VISIBLE - 1)).toEqual(previous.slice(1));
		seen.push(window[window.length - 1]!);
		previous = window;
		if (step + 1 < total - VISIBLE) expect(await next.isEnabled()).toBe(true);
	}
	expect(new Set(seen).size).toBe(seen.length);
	expect(seen.length).toBe(total);
	await expect(next).toBeDisabled();

	// Rotation fetched every page: the shelf grew past its first page while
	// the provider's count stayed put.
	await expect.poll(() => rows.count()).toBe(total);
	await expect(caption).toContainText(`Neighbours (${total})`);

	// A jump from the far end is an ordinary append, and the list restarts at
	// the new token's page 0. A page requested before the jump is dropped by
	// the monotonic `listPageRequest` guard in +page.svelte.
	const before = await windowIds(page);
	const last = arc.locator('button.arc-entry').last();
	const targetId = (await last.getAttribute('data-token-id'))!;
	await last.click();
	await expect(page.getByTestId('t-max')).toHaveText('1');
	await expect(page.locator('.readout')).toContainText('t = 1 / 1');
	await expect(
		dialog.getByTestId('chain-strip').locator('.chain-chip[aria-current="step"]'),
	).toHaveAttribute('data-token-id', targetId);
	await expect.poll(() => rows.count()).toBeLessThanOrEqual(25);
	expect(await windowIds(page)).not.toEqual(before);

	expect(errors).toEqual([]);
});

test('neighbor list: jumps to a row the kernel never offered', async ({ page }) => {
	const errors: string[] = [];
	page.on('pageerror', (e) => errors.push(e.message));
	page.on('console', (m) => {
		if (m.type() === 'error') errors.push(m.text());
	});

	await openTrail(page);

	// The kernel reaches distance 1; the stored list still holds distance 3.
	await page.getByRole('button', { name: /Advanced/ }).click();
	const param = page.locator('label', { hasText: 'Max distance' });
	await param.locator('input[type="range"]').evaluate((el) => {
		const input = el as HTMLInputElement;
		input.value = '1';
		input.dispatchEvent(new Event('input', { bubbles: true }));
	});
	await expect(param.locator('.param-value')).toHaveText('1');

	// Two ordinary jumps build a future to discard.
	await pin(page, 1);
	await pick(page);
	await pin(page, 2);
	await pick(page);
	await expect(page.getByTestId('t-max')).toHaveText('2');

	// Branch from row 0, then jump through the arc with the keyboard.
	await page.getByTestId('time-slider').fill('0');
	await expect(page.locator('.readout')).toContainText('t = 0 / 2');
	const row0 = (await readProse(page))!;

	await pin(page, 2);
	const dialog = page.getByRole('dialog');
	const arc = dialog.locator('.radial-arc');
	const entries = arc.locator('button.arc-entry');
	const next = arc.getByRole('button', { name: 'Next neighbours' });
	await expect(entries.first()).toBeVisible({ timeout: TIMEOUT });
	const dists = () =>
		entries.evaluateAll((els) =>
			els.map((el) => Number(/distance (\d+)/.exec(el.getAttribute('title') ?? '')?.[1])),
		);

	// Rotate until a distance-2 entry is in the window, then jump to it.
	let far = -1;
	for (let step = 0; step < 60; step++) {
		far = (await dists()).findIndex((d) => d >= 2);
		if (far >= 0 || !(await next.isEnabled())) break;
		await next.click();
	}
	expect(far).toBeGreaterThanOrEqual(0);

	await entries.nth(far).focus();
	await page.keyboard.press('Enter');
	await expect(page.getByTestId('t-max')).toHaveText('1');
	await expect(page.locator('.readout')).toContainText('t = 1 / 1');

	// One row appended; every other cell is copied from row 0.
	const branch = (await readProse(page))!;
	expect(branch.spans[2]!.text).not.toBe(row0.spans[2]!.text);
	expect(branch.spans[0]!.text).toBe(row0.spans[0]!.text);
	expect(branch.spans[1]!.text).toBe(row0.spans[1]!.text);
	expect(branch.spans[3]!.text).toBe(row0.spans[3]!.text);

	expect(errors).toEqual([]);
});
