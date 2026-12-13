import { test, expect } from '@playwright/test';
import { randomUUID } from 'node:crypto';

test('публикация и открытие ссылки в изолированном контексте, редактор и доступность', async ({ page, context, browser, baseURL }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/');
  await page.getByRole('button', { name: 'Войти', exact: true }).click();
  await page.getByRole('button', { name: 'Зарегистрироваться' }).click();
  await page.getByLabel('Имя', { exact: true }).fill('Автор ссылки');
  await page.getByLabel('Электронная почта').fill(`share-${randomUUID()}@example.com`);
  await page.getByLabel('Пароль').fill('password123');
  await page.getByRole('dialog').getByRole('button', { name: 'Зарегистрироваться' }).click();
  await expect(page.getByRole('dialog')).toBeHidden();

  const title = `Общий шаблон ${randomUUID()}`;
  const prompt = '## Роль\nОтветь на вопрос {{тема}}';
  await page.getByRole('button', { name: 'Создать шаблон' }).first().click();
  const dialog = page.getByRole('dialog');
  const close = dialog.getByRole('button', { name: 'Закрыть' });
  await expect(close).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(dialog.getByRole('button', { name: 'Сохранить шаблон' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(close).toBeFocused();
  await page.getByLabel('Название', { exact: true }).fill(title);
  await page.getByLabel('Техника').fill('Ролевая модель');
  await page.getByLabel('Краткое описание').fill('Проверка общей ссылки');
  const input = page.getByLabel('Текст промпта');
  await input.fill(prompt);
  const overlay = dialog.locator('.prompt-editor__overlay');
  const heading = overlay.locator('.prompt-editor__token--heading');
  const variable = overlay.locator('.prompt-editor__token--variable');
  await expect(heading).toBeVisible();
  await expect(heading).toHaveText('## Роль');
  await expect(variable).toHaveText('{{тема}}');
  await expect(variable).toBeVisible();
  await expect(overlay).toHaveAttribute('aria-hidden', 'true');
  const styles = await input.evaluate(el => {
    const overlay = el.parentElement.querySelector('.prompt-editor__overlay');
    const a = el.getBoundingClientRect(), b = overlay.getBoundingClientRect();
    const inputStyle = getComputedStyle(el), overlayStyle = getComputedStyle(overlay);
    const headingStyle = getComputedStyle(overlay.querySelector('.prompt-editor__token--heading'));
    const variableStyle = getComputedStyle(overlay.querySelector('.prompt-editor__token--variable'));
    return { inputColor: inputStyle.webkitTextFillColor, background: inputStyle.backgroundColor, caret: inputStyle.caretColor, overlayColor: overlayStyle.color, headingColor: headingStyle.color, variableColor: variableStyle.color, inputFont: inputStyle.fontSize, overlayFont: overlayStyle.fontSize, inputLine: inputStyle.lineHeight, overlayLine: overlayStyle.lineHeight, inputPadding: inputStyle.padding, overlayPadding: overlayStyle.padding, rect: [a.x - b.x, a.y - b.y, a.width - b.width, a.height - b.height] };
  });
  expect(styles.inputColor).toBe('rgba(0, 0, 0, 0)');
  expect(styles.background).toBe('rgba(0, 0, 0, 0)');
  expect(styles.caret).not.toBe('rgba(0, 0, 0, 0)');
  expect(styles.headingColor).not.toBe(styles.overlayColor);
  expect(styles.variableColor).not.toBe(styles.overlayColor);
  expect(styles.headingColor).not.toBe(styles.variableColor);
  expect(styles.inputFont).toBe(styles.overlayFont);
  expect(styles.inputLine).toBe(styles.overlayLine);
  expect(styles.inputPadding).toBe(styles.overlayPadding);
  for (const difference of styles.rect) expect(Math.abs(difference)).toBeLessThan(1);

  const draftResponse = page.waitForResponse(response => response.url().endsWith('/api/templates') && response.request().method() === 'POST');
  await dialog.getByRole('button', { name: 'Сохранить шаблон' }).click();
  const draft = (await (await draftResponse).json()).template;
  await expect(page.getByRole('button', { name: title, exact: true })).toBeVisible();

  const visitor = await browser.newContext();
  try {
    const guest = await visitor.newPage();
    const draftURL = new URL('/', baseURL);
    draftURL.searchParams.set('template', draft.id);
    const denied = guest.waitForResponse(response => response.url().includes(`/api/templates/${draft.id}`));
    await guest.goto(draftURL.toString());
    expect((await denied).status()).toBe(404);
    await expect(guest.getByRole('dialog')).toHaveCount(0);
    await expect(guest.getByRole('button', { name: title, exact: true })).toHaveCount(0);

    await page.getByRole('button', { name: title, exact: true }).click();
    await expect(dialog.getByRole('button', { name: 'Поделиться' })).toHaveCount(0);
    await dialog.getByRole('button', { name: 'Редактировать' }).click();
    await page.getByLabel(/Опубликовать в каталоге/).check();
    await dialog.getByRole('button', { name: 'Сохранить шаблон' }).click();
    await expect(dialog).toBeHidden();
    await page.getByRole('button', { name: title, exact: true }).click();
    await dialog.getByRole('button', { name: 'Поделиться' }).click();
    await expect(page.getByRole('status')).toContainText('Ссылка скопирована');
    const sharedURL = await page.evaluate(() => navigator.clipboard.readText());
    expect(new URL(sharedURL).searchParams.get('template')).toBe(draft.id);
    await guest.goto(sharedURL);
    const guestDialog = guest.getByRole('dialog');
    await expect(guestDialog).toContainText(title);
    await expect(guestDialog).toContainText(prompt);
    await expect(guestDialog.getByRole('button', { name: 'Редактировать' })).toHaveCount(0);
    await guest.keyboard.press('Escape');
    await expect(guestDialog).toBeHidden();

    await guest.setViewportSize({ width: 320, height: 700 });
    await guest.reload();
    await expect(guestDialog).toBeVisible();
    await expect(guestDialog).toContainText(title);
    expect(await guest.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    const box = await guestDialog.boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(320);
    await guest.keyboard.press('Escape');
    await expect(guestDialog).toBeHidden();
  } finally {
    await visitor.close();
  }
});
