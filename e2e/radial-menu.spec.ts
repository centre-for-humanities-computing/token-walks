// The pinned token's radial arc: the hub label, eight labelled entries on an
// open 240° arc, Tab order, and a click that jumps and re-renders at the new
// token. The shelf below keeps its own caption and rows.
import { expect, test, type Page } from '@playwright/test';

const TIMEOUT = 120_000;
const INPUT = 'The quick brown fox';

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

test('radial arc: hub, eight entries, tab order and a jump', async ({ page }) => {
	const errors: string[] = [];
	page.on('pageerror', (e) => errors.push(e.message));
	page.on('console', (m) => {
		if (m.type() === 'error') errors.push(m.text());
	});

	await openTrail(page);
	const pinnedLabel = (await page.getByTestId('prose-token').nth(1).innerText()).trim();
	await pin(page, 1);

	const dialog = page.getByRole('dialog');
	const arc = dialog.locator('.radial-arc');
	await expect(arc).toBeVisible({ timeout: TIMEOUT });
	const entries = arc.locator('button.arc-entry');
	await expect(entries).toHaveCount(8);

	// The hub carries the pinned token's label, in the tokenizer's display
	// form (`Ġ` for GPT-2's leading space) as the shelf rows do.
	const hubText = await arc.locator('.hub').innerText();
	expect(hubText.replace(/Ġ/g, ' ').trim()).toBe(pinnedLabel);

	// The shelf below still reports the provider's total and never holds more
	// ranks than its page; the arc shows the same count.
	await expect(dialog.locator('.neighbor-list .caption')).toContainText('Neighbours (');
	const stored = await dialog.locator('.neighbor-list .row').count();
	await expect(entries).toHaveCount(Math.min(8, stored));

	// Every chip stays inside the fixed band; a shrunken band would drop the
	// lowest ranks over the graph.
	const outside = await arc.evaluate((band) => {
		const b = band.getBoundingClientRect();
		return [...band.querySelectorAll('.arc-entry')].filter((el) => {
			const r = el.getBoundingClientRect();
			return r.top < b.top - 1 || r.bottom > b.bottom + 1;
		}).length;
	});
	expect(outside).toBe(0);

	// Every entry is a button named for its token, with the distance in its title.
	const labels = await entries.evaluateAll((els) => els.map((el) => el.getAttribute('aria-label')));
	const titles = await entries.evaluateAll((els) =>
		els.map((el) => el.getAttribute('title') ?? ''),
	);
	expect(labels.filter((l) => l?.startsWith('Jump to token '))).toHaveLength(8);
	expect(titles.every((t) => /distance \d+/.test(t))).toBe(true);

	// Tab walks the arc in rank order; Shift+Tab comes back.
	await dialog.locator('.close-btn').focus();
	for (let i = 0; i < 8; i++) {
		await page.keyboard.press('Tab');
		const name = await page.evaluate(() => document.activeElement?.getAttribute('aria-label'));
		expect(name).toBe(labels[i]);
	}
	await page.keyboard.press('Shift+Tab');
	const back = await page.evaluate(() => document.activeElement?.getAttribute('aria-label'));
	expect(back).toBe(labels[6]);

	// A click appends one row, and the arc re-renders at the new token.
	const target = labels[1]!.replace(/^Jump to token /, '');
	await entries.nth(1).click();
	await expect(page.getByTestId('t-max')).toHaveText('1');
	await expect(page.locator('.readout')).toContainText('t = 1 / 1');
	await expect(arc.locator('.hub')).toHaveText(target);

	expect(errors).toEqual([]);
});

test('radial arc: re-fits when the window shrinks', async ({ page }) => {
	await openTrail(page);
	await pin(page, 1);

	const dialog = page.getByRole('dialog');
	const arc = dialog.locator('.radial-arc');
	await expect(arc.locator('.arc-entry').first()).toBeVisible({ timeout: TIMEOUT });

	await page.setViewportSize({ width: 1280, height: 460 });

	// The band follows the shorter panel instead of collapsing under its
	// absolutely positioned chips.
	await expect
		.poll(
			() =>
				arc.evaluate((band) => {
					const r = band.getBoundingClientRect();
					return Math.abs(r.height - parseFloat(band.style.height));
				}),
			{ timeout: TIMEOUT },
		)
		.toBeLessThanOrEqual(1);
});
