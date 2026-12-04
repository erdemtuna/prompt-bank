import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const composerFixture = '/tests/fixtures/composer.html';

// The Windows clipboard normalizes line endings to CRLF on read, so both sides
// are normalized before comparing. The composed text itself is always LF.
const normalizeText = (value: string) => value.replace(/\r\n/g, '\n').trim();

// Fluent's Tabster inserts aria-hidden `data-tabster-dummy` focus sentinels for
// tab lists and popovers; they are framework internals, so Axe skips them.

test('the default view has no serious or critical accessibility violations', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Rewrite for Clarity', exact: true })).toBeVisible();

  const results = await new AxeBuilder({ page }).exclude('[data-tabster-dummy]').analyze();
  const blocking = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  const summary = blocking.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.length }));
  expect(summary, JSON.stringify(summary, null, 2)).toEqual([]);
});

test('a selected prompt with inputs and options has no serious or critical violations', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /^Review a Pull Request(?:, selected)?$/ }).click();
  await page.getByLabel('pullRequest', { exact: true }).fill('example change');
  await expect(page.getByRole('region', { name: 'Composed prompt' })).toContainText('example change');
  await page.waitForLoadState('networkidle');

  const results = await new AxeBuilder({ page }).exclude('[data-tabster-dummy]').analyze();
  const blocking = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  const summary = blocking.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.length }));
  expect(summary, JSON.stringify(summary, null, 2)).toEqual([]);
});

test('select and slider prompt controls have no serious or critical violations', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Investigate a Topic', exact: true }).click();
  await expect(page.getByLabel('Purpose', { exact: true })).toBeVisible();
  await expect(page.getByRole('slider', { name: 'Analysis depth' })).toBeVisible();

  const results = await new AxeBuilder({ page }).exclude('[data-tabster-dummy]').analyze();
  const blocking = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  const summary = blocking.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.length }));
  expect(summary, JSON.stringify(summary, null, 2)).toEqual([]);
});

test('default model role groups and selects have exact scoped accessible names', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('button', { name: /^Review a Pull Request(?:, selected)?$/ })).toBeVisible();

  for (const roleLabel of ['General model', 'Alternative model']) {
    const group = page.getByRole('group', { name: roleLabel, exact: true });
    await expect(group).toBeVisible();
    const model = group.getByRole('combobox', { name: roleLabel, exact: true });
    await expect(model).toHaveValue('');
    await expect(model.locator('option').first()).toHaveText('No explicit model');
    await expect(group.getByRole('combobox', { name: `${roleLabel} context`, exact: true })).toHaveCount(0);
    await expect(group.getByRole('combobox', { name: `${roleLabel} reasoning`, exact: true })).toHaveCount(0);
    await model.selectOption('gpt-5-6-sol');
    await expect(group.getByRole('combobox', { name: `${roleLabel} context`, exact: true })).toBeVisible();
    await expect(group.getByRole('combobox', { name: `${roleLabel} reasoning`, exact: true })).toBeVisible();
  }
});

test('the copy action is reachable and activatable by keyboard', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Rewrite for Clarity', exact: true }).click();
  await page.getByLabel('draft', { exact: true }).fill('Keyboard reachable content.');

  const copy = page.getByRole('button', { name: 'Copy prompt' });
  await copy.focus();
  await expect(copy).toBeFocused();
  await page.keyboard.press('Enter');

  await expect(page.getByText('Prompt copied', { exact: true })).toBeVisible();
  const preview = page.getByRole('region', { name: 'Composed prompt' });
  const previewText = (await preview.locator('pre').innerText()).trim();
  const clipboard = await page.evaluate(() => navigator.clipboard.readText());
  expect(normalizeText(clipboard)).toBe(normalizeText(previewText));
  expect(clipboard).toContain('Keyboard reachable content.');
});

test('the info tooltip is a button that opens on focus and closes on Escape', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Rewrite for Clarity', exact: true }).click();

  const info = page.getByRole('button', { name: 'About draft' });
  await info.focus();
  await expect(page.getByRole('tooltip')).toContainText('The text to rewrite');
  await expect(page.locator('aside[aria-label="Prompt inputs"]').getByRole('tooltip')).toHaveCount(0);

  await page.keyboard.press('Escape');
  await expect(page.getByRole('tooltip')).toHaveCount(0);

  const promptHelp = page.getByRole('button', { name: 'About this prompt' });
  await promptHelp.hover();
  await expect(page.getByRole('tooltip')).toContainText("Make a piece of writing clearer without turning it into someone else's voice.");
});

test('conditional Composer controls are accessible by keyboard and screen reader', async ({ page }) => {
  await page.goto(composerFixture);
  const purpose = page.getByLabel('Purpose', { exact: true });
  await purpose.focus();
  await expect(purpose).toBeFocused();

  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'About Delivery workflow' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByLabel('Delivery workflow', { exact: true })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'About Technical scope' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByLabel('Technical scope', { exact: true })).toBeFocused();

  const depth = page.getByRole('slider', { name: 'Analysis depth' });
  await depth.focus();
  await page.keyboard.press('End');
  await expect(depth).toHaveAttribute('aria-valuetext', 'Deep');

  await page.getByLabel('Technical scope', { exact: true }).selectOption('backend');
  const unavailable = page.getByRole('checkbox', { name: 'UI mockups and recovery-state interactions' });
  await expect(unavailable).toBeDisabled();
  await expect(unavailable).toHaveAttribute('aria-describedby');
  await expect(unavailable).toHaveAccessibleDescription('Available when Technical scope is Frontend or Full-stack.');
  await expect(page.locator('[data-option-control="uiMockups"]').getByText('Available when Technical scope is Frontend or Full-stack.')).toHaveCSS('clip', 'rect(0px, 0px, 0px, 0px)');

  await page.getByLabel('Technical scope', { exact: true }).focus();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'About Topology' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByLabel('Topology', { exact: true })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'About Execution' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByLabel('Execution', { exact: true })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(depth).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'About UI mockups and recovery-state interactions' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('checkbox', { name: 'API / data-flow diagram' })).toBeFocused();

  await purpose.selectOption('general');
  await expect(page.getByLabel('Technical scope', { exact: true })).toHaveCount(0);
  await expect(page.getByRole('checkbox', { name: 'UI mockups and recovery-state interactions' })).toHaveCount(0);
});

test('Composer sections and model role groups expose programmatic names and descriptions', async ({ page }) => {
  await page.goto(composerFixture);

  for (const name of ['Workflow', 'Focus areas', 'Model guidance', 'Context']) {
    await expect(page.getByRole('region', { name, exact: true })).toBeVisible();
  }

  const executionGroup = page.getByRole('group', { name: 'Approved execution model', exact: true });
  const executionDescription = 'Used by approved implementation workers. Select No explicit model to leave model choice to Copilot CLI and emit no model descriptor.';
  await expect(executionGroup).toBeVisible();
  await expect(executionGroup).toHaveAccessibleDescription(executionDescription);
  await expect(executionGroup.getByText(executionDescription)).toHaveCSS('clip', 'rect(0px, 0px, 0px, 0px)');
  const executionModel = executionGroup.getByRole('combobox', { name: 'Approved execution model', exact: true });
  await expect(executionModel).toHaveValue('');
  await executionModel.selectOption('gpt-5-6-sol');
  await expect(executionGroup.getByRole('combobox', { name: 'Approved execution model context', exact: true })).toBeVisible();
  await expect(executionGroup.getByRole('combobox', { name: 'Approved execution model reasoning', exact: true })).toBeVisible();

  const reviewGroup = page.getByRole('group', { name: 'Planning and review model', exact: true });
  const reviewDescription = 'Used by reviewers that critique execution waves. Select No explicit model to leave model choice to Copilot CLI and emit no model descriptor.';
  await expect(reviewGroup).toBeVisible();
  await expect(reviewGroup).toHaveAccessibleDescription(reviewDescription);
  await expect(reviewGroup.getByText(reviewDescription)).toHaveCSS('clip', 'rect(0px, 0px, 0px, 0px)');
  const reviewModel = reviewGroup.getByRole('combobox', { name: 'Planning and review model', exact: true });
  await expect(reviewModel).toHaveValue('');
  await reviewModel.selectOption('gpt-5-6-sol');
  await expect(reviewGroup.getByRole('combobox', { name: 'Planning and review model context', exact: true })).toBeVisible();
  await expect(reviewGroup.getByRole('combobox', { name: 'Planning and review model reasoning', exact: true })).toBeVisible();

  const roleHelp = page.getByRole('button', { name: 'About Approved execution model' });
  await roleHelp.focus();
  await expect(page.getByRole('tooltip')).toHaveText(executionDescription);
});

test('unavailable option help merges author guidance and availability in one tooltip', async ({ page }) => {
  await page.goto(composerFixture);
  await page.getByLabel('Technical scope', { exact: true }).selectOption('backend');

  const option = page.locator('[data-option-control="uiMockups"]');
  const help = option.getByRole('button', { name: 'About UI mockups and recovery-state interactions' });
  await expect(option.locator('[data-help-trigger]')).toHaveCount(1);
  await help.focus();
  await expect(page.getByRole('tooltip')).toHaveText(
    'Include visual interaction states. Available when Technical scope is Frontend or Full-stack.'
  );
});

test('conditional and disabled Composer states have no serious or critical violations', async ({ page }) => {
  await page.goto(composerFixture);
  await page.getByLabel('Technical scope', { exact: true }).selectOption('backend');

  const results = await new AxeBuilder({ page }).exclude('[data-tabster-dummy]').analyze();
  const blocking = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  const summary = blocking.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.length }));
  expect(summary, JSON.stringify(summary, null, 2)).toEqual([]);
});

test('gutter marker semantics are static, hidden, focus-safe, reduced-motion-safe, and Axe clean', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(composerFixture);
  const region = page.getByRole('region', { name: 'Composed prompt' });
  const surface = region.locator('[data-preview-surface]');
  const description = 'Vertical gutter bars mean additions from the initial prompt; horizontal gutter ticks mean deletions. Hover or focus a marker to trace it to its source control.';
  await expect(surface).toHaveAccessibleDescription(description);
  await expect(region.getByText(description)).toHaveCSS('clip', 'rect(0px, 0px, 0px, 0px)');
  await expect(region.locator('[aria-live]')).toHaveCount(0);

  await surface.evaluate((element) => {
    element.style.height = '150px';
    element.style.minHeight = '150px';
    element.style.maxHeight = '150px';
    element.scrollTop = 0;
  });
  const apiFlow = page.getByRole('checkbox', { name: 'API / data-flow diagram' });
  await apiFlow.focus();
  await apiFlow.uncheck({ force: true });
  await expect(apiFlow).toBeFocused();
  const markerLayer = region.locator('[data-marker-layer]');
  await expect(markerLayer).toHaveAttribute('aria-hidden', 'true');
  await expect(markerLayer.locator('[data-composition-marker]')).not.toHaveCount(0);
  const markerTarget = region.locator('[data-marker-hit-target]').first();
  await expect(markerTarget).toHaveAccessibleName(/Removed by API \/ data-flow diagram: disabled/);
  await markerTarget.focus();
  await expect(markerTarget).toBeFocused();
  await expect(page.getByRole('tooltip')).toContainText('Removed by API / data-flow diagram: disabled');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('tooltip')).toHaveCount(0);
  await expect.poll(() => surface.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
  const firstPosition = await surface.evaluate((element) => element.scrollTop);
  await page.evaluate(() => new Promise<void>((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
  ));
  expect(await surface.evaluate((element) => element.scrollTop)).toBe(firstPosition);
  await expect(page.getByText(/impact|affected text|modified/i)).toHaveCount(0);

  const results = await new AxeBuilder({ page }).exclude('[data-tabster-dummy]').analyze();
  const blocking = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  const summary = blocking.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.length }));
  expect(summary, JSON.stringify(summary, null, 2)).toEqual([]);
});

test('preview-only scrolling animates over frames, settles, and becomes immediate for reduced motion', async ({ page }) => {
  await page.goto(composerFixture);
  const region = page.getByRole('region', { name: 'Composed prompt' });
  const surface = region.locator('[data-preview-surface]');
  const rail = page.locator('aside[aria-label="Prompt inputs"]');
  const apiFlow = page.getByRole('checkbox', { name: 'API / data-flow diagram' });
  await surface.evaluate((element) => {
    element.style.height = '150px';
    element.style.minHeight = '150px';
    element.style.maxHeight = '150px';
    element.scrollTop = 0;
  });
  const before = {
    page: await page.evaluate(() => window.scrollY),
    rail: await rail.evaluate((element) => element.scrollTop)
  };
  await page.evaluate(() => {
    const values: number[] = [];
    const surface = document.querySelector<HTMLElement>('[data-preview-surface]');
    (window as typeof window & { __previewSamples?: number[] }).__previewSamples = values;
    const sample = () => {
      values.push(surface?.scrollTop ?? 0);
      if (values.length < 40) requestAnimationFrame(sample);
    };
    requestAnimationFrame(sample);
  });
  await apiFlow.uncheck({ force: true });
  await expect(region.locator('[data-marker-kind="deletion"]')).not.toHaveCount(0);
  await page.waitForTimeout(360);

  const motion = await page.evaluate(() => {
    const values = (window as typeof window & { __previewSamples?: number[] }).__previewSamples ?? [];
    const positive = values.filter((value) => value > 0);
    return {
      positive,
      distinct: [...new Set(positive.map((value) => Math.round(value * 10) / 10))]
    };
  });
  expect(motion.distinct.length).toBeGreaterThan(2);
  const settled = await surface.evaluate((element) => element.scrollTop);
  expect(settled).toBeGreaterThan(0);
  const target = await surface.evaluate((element) => {
    const content = element.querySelector<HTMLElement>('[data-preview-content]');
    const marker = element.querySelector<HTMLElement>('[data-marker-kind="deletion"]');
    if (!content || !marker) throw new Error('Deletion marker target was not found');
    const markerTop = content.offsetTop + Number.parseFloat(marker.style.top);
    const markerHeight = Number.parseFloat(marker.style.height);
    return Math.max(
      0,
      Math.min(
        element.scrollHeight - element.clientHeight,
        markerTop + markerHeight / 2 - element.clientHeight / 2
      )
    );
  });
  expect(settled).toBeCloseTo(target, 1);
  await page.evaluate(() => new Promise<void>((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
  ));
  expect(await surface.evaluate((element) => element.scrollTop)).toBeCloseTo(settled, 1);
  expect(await page.evaluate(() => window.scrollY)).toBe(before.page);
  expect(await rail.evaluate((element) => element.scrollTop)).toBe(before.rail);

  await apiFlow.check({ force: true });
  await expect(region.locator('[data-composition-marker]')).toHaveCount(0);
  await surface.evaluate((element) => {
    element.scrollTop = 0;
  });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await apiFlow.uncheck({ force: true });
  await expect(region.locator('[data-marker-kind="deletion"]')).not.toHaveCount(0);
  const immediate = await surface.evaluate((element) => element.scrollTop);
  expect(immediate).toBeGreaterThan(0);
  await page.evaluate(() => new Promise<void>((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
  ));
  expect(await surface.evaluate((element) => element.scrollTop)).toBe(immediate);
  expect(await page.evaluate(() => window.scrollY)).toBe(before.page);
  expect(await rail.evaluate((element) => element.scrollTop)).toBe(before.rail);
});

test('the reset confirmation is keyboard operable and has no serious or critical violations', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Rewrite for Clarity', exact: true }).click();
  const draft = page.getByLabel('draft', { exact: true });
  await draft.fill('Text to throw away.');

  const reset = page.getByRole('button', { name: 'Reset to defaults' });
  await reset.focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('Reset this prompt?');
  await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused();

  const results = await new AxeBuilder({ page }).exclude('[data-tabster-dummy]').analyze();
  const blocking = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  const summary = blocking.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.length }));
  expect(summary, JSON.stringify(summary, null, 2)).toEqual([]);

  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(reset).toBeFocused();
  await expect(draft).toHaveValue('Text to throw away.');

  await page.keyboard.press('Enter');
  await page.getByRole('dialog').getByRole('button', { name: 'Reset' }).click();
  await expect(draft).toHaveValue('');
  await expect(page.getByText('Reset to defaults', { exact: true })).toBeVisible();
  await expect(reset).toHaveAttribute('aria-disabled', 'true');
});
