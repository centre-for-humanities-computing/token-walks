// The inspector's stored neighbourhood through the rotated arc: the first
// window holds eight entries, turning requests the next 25-row page before it
// reaches the loaded tail, a jump restarts the window at rank 0, and a rotated
// jump is legal even for a distance the kernel never offered.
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

/** Jump to the first arc entry in the inspector. */
async function pick(page: Page): Promise<void> {
	const dialog = page.getByRole('dialog');
	const entry = dialog.locator('button.arc-entry').first();
	await expect(entry).toBeVisible({ timeout: TIMEOUT });
	await entry.click();
	await expect(dialog).toBeVisible();
}

/** The arc window's token ids, left to right. */
async function windowIds(page: Page): Promise<string[]> {
	const entries = page.getByRole('dialog').locator('.radial-arc button.arc-entry');
	return entries.evaluateAll((els) => els.map((el) => el.getAttribute('data-token-id')!));
}

test('neighbor list: rotation reaches the end of the arc without gaps or repeats', async ({
	page,
}) => {
	const errors: string[] = [];
	page.on('pageerror', (e) => errors.push(e.message));
	page.on('console', (m) => {
		if (m.type() === 'error') errors.push(m.text());
	});

	await openTrail(page);
	await pin(page, 1);

	const dialog = page.getByRole('dialog');
	const arc = dialog.locator('.radial-arc');
	const next = arc.getByRole('button', { name: 'Next neighbours' });
	await expect(arc.locator('button.arc-entry')).toHaveCount(VISIBLE, { timeout: TIMEOUT });
	await expect(dialog.locator('.neighbor-list')).toHaveCount(0);
	await expect(next).toBeEnabled();

	// Turn the window to the end, one entry at a time. Consecutive windows
	// overlap by seven ranks, so the ids show no gaps or repeats; the page
	// must land one window early, so Next never goes dead short of the end.
	let previous = await windowIds(page);
	const seen = [...previous];
	for (let step = 0; step < 200; step++) {
		if (!(await next.isEnabled())) break;
		await next.click();
		const window = await windowIds(page);
		expect(window.slice(0, VISIBLE - 1)).toEqual(previous.slice(1));
		seen.push(window[window.length - 1]!);
		previous = window;
	}
	expect(seen.length).toBeGreaterThan(VISIBLE);
	expect(new Set(seen).size).toBe(seen.length);
	await expect(next).toBeDisabled();

	// A jump from the far end is an ordinary append, and the arc restarts at
	// the new token's rank 0. A page requested before the jump is dropped by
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
