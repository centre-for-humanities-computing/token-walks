// A strategy without a stored neighbour list still needs the Random jump hub:
// the band shrinks to the hub, and the inspector keeps the trajectory graph.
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

async function pin(page: Page, index: number): Promise<void> {
	await page.getByTestId('prose-token').nth(index).click();
	await expect(page.getByRole('dialog')).toBeVisible({ timeout: TIMEOUT });
}

for (const id of ['uniform', 'absorbing']) {
	test(`no-provider strategy ${id}: the Random jump hub still works`, async ({ page }) => {
		const errors: string[] = [];
		page.on('pageerror', (e) => errors.push(e.message));
		page.on('console', (m) => {
			if (m.type() === 'error') errors.push(m.text());
		});

		await openTrail(page);

		const card = page.getByTestId(`strategy-${id}`);
		await expect(card).toBeEnabled({ timeout: TIMEOUT });
		await card.click();
		await expect(card).toHaveAttribute('aria-checked', 'true');

		await pin(page, 1);
		const dialog = page.getByRole('dialog');
		const hub = dialog.getByTestId('flip-button');
		await expect(hub).toBeVisible();
		await expect(hub).toBeEnabled({ timeout: TIMEOUT });

		// The graph is still drawn under the "no neighbourhood" notice.
		await expect(dialog.locator('svg.neighbor-graph')).toBeVisible({ timeout: TIMEOUT });
		await expect(dialog.getByText('Neighborhood not available for this strategy.')).toBeVisible();

		await hub.click();
		await expect(page.getByTestId('t-max')).toHaveText('1', { timeout: TIMEOUT });

		expect(errors).toEqual([]);
	});
}
