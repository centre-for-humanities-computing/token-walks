// The hand-walk Show: one row in, pin a token, jump to a neighbour, branch
// from an earlier row, and undo. No trajectory is computed ahead.
import { expect, test, type Page } from '@playwright/test';
import { readProse } from './prose';

const TIMEOUT = 120_000;
const INPUT = 'The quick brown fox';

/** Enter Edit, fill the input, and return to Explore on row 0. */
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
	await expect(page.getByTestId('t-max')).toHaveText('0');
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

test('hand-walk: start, pin, jump, branch and undo', async ({ page }) => {
	const errors: string[] = [];
	page.on('pageerror', (e) => errors.push(e.message));
	page.on('console', (m) => {
		if (m.type() === 'error') errors.push(m.text());
	});

	await openTrail(page);

	// AC2: one row, t = 0 / 0, no future.
	await expect(page.locator('.readout')).toContainText('t = 0 / 0');
	await expect(page.getByTestId('time-slider')).toHaveAttribute('max', '0');
	const row0 = (await readProse(page))!;
	expect(row0.text).toBe(INPUT);
	expect(row0.spans).toHaveLength(4);

	// AC5: opening the dialog must not move the prose row.
	const probe = page.getByTestId('prose-token').nth(1);
	await probe.scrollIntoViewIfNeeded();
	const rowBox = (await probe.boundingBox())!;

	// AC3: click pins the inspector at position 1; the chain shows the token.
	await pin(page, 1);
	const dialog = page.getByRole('dialog');
	await expect(dialog.getByTestId('flip-button')).toHaveText('Random jump', { timeout: TIMEOUT });
	await expect(dialog.getByRole('button', { name: 'Close inspector' })).toBeVisible();
	expect(await probe.boundingBox()).toEqual(rowBox);

	// AC4: a neighbour pick appends one row and follows it.
	await pick(page);
	await expect(page.getByTestId('t-max')).toHaveText('1');
	await expect(page.locator('.readout')).toContainText('t = 1 / 1');
	const row1 = (await readProse(page))!;
	expect(row1.spans[1]!.text).not.toBe(row0.spans[1]!.text);
	expect(row1.spans[0]!.text).toBe(row0.spans[0]!.text);
	expect(row1.spans[2]!.text).toBe(row0.spans[2]!.text);
	expect(row1.spans[3]!.text).toBe(row0.spans[3]!.text);

	// A second jump on another position reaches row 2.
	await pin(page, 2);
	await pick(page);
	await expect(page.getByTestId('t-max')).toHaveText('2');
	const row2 = (await readProse(page))!;
	expect(row2.spans[2]!.text).not.toBe(row1.spans[2]!.text);

	// AC2: the chain shows the visible column, current chip marked. The
	// first jump was at position 1, so this position's t=0 and t=1 tokens are
	// the same and collapse to one chip.
	const chain = dialog.getByTestId('chain-strip');
	await expect(chain.locator('.chain-chip')).toHaveCount(2);
	await expect(chain.locator('.chain-chip').nth(1)).toHaveAttribute(
		'data-token-id',
		row2.spans[2]!.tokenId,
	);
	await expect(chain.locator('.chain-chip').nth(1)).toHaveAttribute('aria-current', 'step');
	// The chain is a readout, not a control.
	await expect(chain.getByRole('button')).toHaveCount(0);

	// AC5: undo pops the tail and restores row 1; the open dialog re-queries
	// at the restored step, so the chain loses the jumped chip.
	await page.getByRole('button', { name: 'Undo' }).click();
	await expect(page.getByTestId('t-max')).toHaveText('1');
	expect((await readProse(page))!.text).toBe(row1.text);
	await expect(dialog).toBeVisible();
	await expect(chain.locator('.chain-chip')).toHaveCount(1);
	await expect(chain.locator('.chain-chip').nth(0)).toHaveAttribute(
		'data-token-id',
		row1.spans[2]!.tokenId,
	);

	// Scrubbing closes the inspector so the branch point and focus
	// agree; the next pin belongs to the visible row.
	await page.getByTestId('time-slider').fill('0');
	await expect(page.getByRole('dialog')).toHaveCount(0);
	await expect(page.locator('.readout')).toContainText('t = 0 / 1');

	// Branch from row 0: the future is replaced, not appended at 3.
	await pin(page, 2);
	await pick(page);
	await expect(page.locator('.readout')).toContainText('t = 1 / 1');
	const branch = (await readProse(page))!;
	expect(branch.text).not.toBe(row1.text);
	expect(branch.text).not.toBe(row2.text);
	expect(branch.spans[0]!.text).toBe(row0.spans[0]!.text);
	expect(branch.spans[1]!.text).toBe(row0.spans[1]!.text);
	expect(branch.spans[2]!.text).not.toBe(row0.spans[2]!.text);
	expect(branch.spans[3]!.text).toBe(row0.spans[3]!.text);

	expect(errors).toEqual([]);
});

test('hand-walk: flip repeats by seed and diffuse steps the whole row', async ({ page }) => {
	const errors: string[] = [];
	page.on('pageerror', (e) => errors.push(e.message));
	page.on('console', (m) => {
		if (m.type() === 'error') errors.push(m.text());
	});

	await openTrail(page);
	await pin(page, 1);
	const row0 = (await readProse(page))!;
	const chain = page.getByTestId('chain-strip');

	// Keyboard activation: focus Flip and press Enter.
	const flipButton = page.getByTestId('flip-button');
	await expect(flipButton).toBeEnabled({ timeout: TIMEOUT });
	await flipButton.focus();
	await page.keyboard.press('Enter');
	await expect(page.getByTestId('t-max')).toHaveText('1', { timeout: TIMEOUT });
	const flip1 = (await readProse(page))!;
	expect(flip1.spans).toHaveLength(4);
	expect(flip1.spans[1]!.tokenId).toBeTruthy();
	expect(flip1.spans[1]!.tokenId).not.toBe(row0.spans[1]!.tokenId);
	expect(flip1.spans[1]!.text).not.toBe(row0.spans[1]!.text);

	// Undo pops the flip and restores row 0, then the same seed/row/step
	// repeats the token.
	await page.getByRole('button', { name: 'Undo' }).click();
	await expect(page.getByTestId('t-max')).toHaveText('0');
	expect((await readProse(page))!.text).toBe(row0.text);
	await pin(page, 1);
	await page.getByTestId('flip-button').focus();
	await page.keyboard.press('Enter');
	await expect(page.getByTestId('t-max')).toHaveText('1', { timeout: TIMEOUT });
	const flip2 = (await readProse(page))!;
	expect(flip2.text).toBe(flip1.text);
	expect(flip2.spans[1]!.tokenId).toBe(flip1.spans[1]!.tokenId);

	// Keyboard activation: focus Diffuse and press Space. The whole row is
	// appended at the next step; low beta may leave every token unchanged.
	await page.getByTestId('diffuse-button').focus();
	await page.keyboard.press('Space');
	await expect(page.getByTestId('t-max')).toHaveText('2', { timeout: TIMEOUT });
	const diffuse = (await readProse(page))!;
	expect(diffuse.spans).toHaveLength(4);
	// The chain records changes, not time steps: an unchanged position adds
	// no chip.
	await expect(chain.locator('.chain-chip')).toHaveCount(
		diffuse.spans[1]!.tokenId === flip2.spans[1]!.tokenId ? 2 : 3,
	);

	// Undo restores the flipped row.
	await page.getByRole('button', { name: 'Undo' }).click();
	await expect(page.getByTestId('t-max')).toHaveText('1');
	expect((await readProse(page))!.text).toBe(flip2.text);

	expect(errors).toEqual([]);
});

test('hand-walk: each close leaves t-max alone and a keyboard open takes focus', async ({
	page,
}) => {
	await openTrail(page);
	await pin(page, 1);
	await pick(page);
	await expect(page.getByTestId('t-max')).toHaveText('1');
	const row1 = (await readProse(page))!;

	// AC3: the hub's Random jump appends exactly one row and one chain chip.
	const chain = page.getByTestId('chain-strip');
	await expect(chain.locator('.chain-chip')).toHaveCount(2);
	await page.getByTestId('flip-button').click();
	await expect(page.getByTestId('t-max')).toHaveText('2');
	const row2 = (await readProse(page))!;
	await expect(chain.locator('.chain-chip')).toHaveCount(
		row1.spans[1]!.tokenId === row2.spans[1]!.tokenId ? 2 : 3,
	);

	// Escape, × and an outside click close without touching the timeline.
	await page.keyboard.press('Escape');
	await expect(page.getByRole('dialog')).toHaveCount(0);
	await expect(page.getByTestId('t-max')).toHaveText('2');

	await pin(page, 1);
	await page.getByRole('button', { name: 'Close inspector' }).click();
	await expect(page.getByRole('dialog')).toHaveCount(0);
	await expect(page.getByTestId('t-max')).toHaveText('2');

	await pin(page, 1);
	await page.getByRole('heading', { name: 'Token Walks' }).click();
	await expect(page.getByRole('dialog')).toHaveCount(0);
	await expect(page.getByTestId('t-max')).toHaveText('2');

	// A pointer open leaves focus on the token; a keyboard open moves it in.
	await page.getByTestId('prose-token').nth(1).focus();
	await page.keyboard.press('Enter');
	await expect(page.getByRole('dialog')).toBeFocused();
	await expect(page.getByTestId('t-max')).toHaveText('2');
});

test('hand-walk: the rate is constant and indexed by diffuse steps', async ({ page }) => {
	const errors: string[] = [];
	page.on('pageerror', (e) => errors.push(e.message));
	page.on('console', (m) => {
		if (m.type() === 'error') errors.push(m.text());
	});

	await openTrail(page);
	const readout = page.getByTestId('beta-readout');
	const multiplier = page.getByTestId('rate-multiplier');
	const beta = async () => Number(await readout.getAttribute('data-beta'));

	// AC1/AC3: 1.0x and 2.0% at load, with the picker hidden in Advanced.
	await expect(multiplier).toHaveValue('1');
	await expect(page.locator('.rate-control .param-value')).toHaveText('1.0×');
	expect(await beta()).toBeCloseTo(0.02, 6);
	await expect(readout).toContainText('≈ 2.0%');
	await expect(page.getByRole('radiogroup', { name: 'Noise schedule' })).toHaveCount(0);

	// Three diffuse clicks each stay at 2%. The changed counts are
	// stochastic, so they are recorded as an annotation for the PR, not
	// asserted.
	const counts: number[] = [];
	let prev = (await readProse(page))!;
	for (let i = 1; i <= 3; i++) {
		await page.getByTestId('diffuse-button').click();
		await expect(page.getByTestId('t-max')).toHaveText(String(i), { timeout: TIMEOUT });
		const row = (await readProse(page))!;
		counts.push(row.spans.filter((s, j) => s.tokenId !== prev.spans[j]!.tokenId).length);
		prev = row;
		expect(await beta()).toBeCloseTo(0.02, 6);
	}
	test.info().annotations.push({ type: 'diffuse-changed', description: counts.join(',') });

	// Scrub to row 0 and make 20 neighbour jumps: 1.0x / 2.0% all the way.
	await page.getByTestId('time-slider').focus();
	await page.keyboard.press('Home');
	await expect(page.getByTestId('t-max')).toHaveText('3');
	await pin(page, 1);
	for (let i = 1; i <= 20; i++) {
		await page.getByTestId('flip-button').click();
		await expect(page.getByTestId('t-max')).toHaveText(String(i), { timeout: TIMEOUT });
	}
	expect(await beta()).toBeCloseTo(0.02, 6);
	await expect(readout).toContainText('≈ 2.0%');

	// AC3: opening Advanced shows the picker beside the plot, still Constant.
	await page.getByRole('button', { name: /Advanced/ }).click();
	const picker = page.getByRole('radiogroup', { name: 'Noise schedule' });
	await expect(picker.getByRole('radio', { name: /Constant/ })).toHaveAttribute(
		'aria-checked',
		'true',
	);

	// Linear reads at diffuse steps, not rows: after 20 flips it is still
	// beta_0 = 1e-4, not the ramp's row-20 value.
	await picker.getByRole('radio', { name: /Linear/ }).click();
	expect(await beta()).toBeCloseTo(1e-4, 8);
	await expect(readout).toContainText('1.0e-4');

	// Scrub to row 0 and diffuse twice: the ramp's steps 0 and 1.
	await page.getByTestId('time-slider').focus();
	await page.keyboard.press('Home');
	await expect(page.getByTestId('t-max')).toHaveText('20');
	await page.getByTestId('diffuse-button').click();
	await expect(page.getByTestId('t-max')).toHaveText('1', { timeout: TIMEOUT });
	expect(await beta()).toBeCloseTo(1.6656e-4, 8);
	await expect(readout).toContainText('1.7e-4');

	await page.getByTestId('diffuse-button').click();
	await expect(page.getByTestId('t-max')).toHaveText('2', { timeout: TIMEOUT });
	expect(await beta()).toBeCloseTo(2.3311e-4, 8);

	expect(errors).toEqual([]);
});
