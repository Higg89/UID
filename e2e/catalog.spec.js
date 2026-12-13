import { test, expect } from '@playwright/test';
import { randomUUID } from 'node:crypto';

async function register(page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Войти', exact: true }).click();
  await page.getByRole('button', { name: 'Зарегистрироваться' }).click();
  await page.getByLabel('Имя', { exact: true }).fill('Тестовый автор');
  await page.getByLabel('Электронная почта').fill(`e2e-${randomUUID()}@example.com`);
  await page.getByLabel('Пароль').fill('password123');
  await page.getByRole('dialog').getByRole('button', { name: 'Зарегистрироваться' }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
}

async function fillTemplate(page, title) {
  await page.getByLabel('Название', { exact: true }).fill(title);
  await page.getByLabel('Техника').fill('Тестовая техника');
  await page.getByLabel('Краткое описание').fill('Описание тестового шаблона');
  await page.getByLabel('Текст промпта').fill('Ответь на вопрос {{тема}}');
}

test('фильтры категории и поиска работают совместно и сбрасываются', async ({ page }) => {
  await page.goto('/');
  const search = page.getByLabel('Поиск шаблонов');
  const category = page.getByRole('button', { name: 'Обучение', exact: true });
  await category.click();
  await expect(category).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: 'Разбор сложной темы', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Идеи для нового проекта', exact: true })).toBeHidden();
  await search.fill('  НАСТАВНИК  ');
  await expect(page.getByRole('button', { name: 'Личный наставник', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Разбор сложной темы', exact: true })).toBeHidden();
  await search.fill('несуществующий запрос e2e');
  await expect(page.locator('.cards article')).toHaveCount(0);
  await page.getByRole('button', { name: 'Каталог', exact: true }).click();
  await expect(search).toHaveValue('');
  await expect(page.getByRole('button', { name: 'Все', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: 'Идеи для нового проекта', exact: true })).toBeVisible();
});

test('клавиатура открывает карточку и Escape закрывает диалог', async ({ page }) => {
  await page.goto('/');
  const card = page.getByRole('button', { name: 'Разбор сложной темы', exact: true });
  await card.focus();
  await expect(card).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toContainText('Объясни мне');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();
});

test('раздел исследований открывает список работ из учебного файла', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Исследования', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Исследования' })).toBeVisible();
  await page.getByText('Форматирование и структура (20)').click();
  await expect(page.getByRole('link', { name: /2504\.02052/ })).toHaveAttribute('href', 'https://arxiv.org/pdf/2504.02052');
});

test('чужой шаблон можно добавить в избранное и удалить оттуда', async ({ page }) => {
  await register(page);
  await page.getByRole('button', { name: 'Каталог', exact: true }).click();
  await page.getByRole('button', { name: 'Разбор сложной темы', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'В избранное' }).click();
  await expect(page.getByRole('status')).toContainText('Добавлено в избранное');
  await page.getByRole('button', { name: 'Закрыть' }).click();
  await page.getByRole('button', { name: 'Избранное', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Разбор сложной темы', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Разбор сложной темы', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Убрать из избранного' }).click();
  await expect(page.getByRole('status')).toContainText('Удалено из избранного');
});

test('обязательные поля не позволяют сохранить пустой шаблон', async ({ page }) => {
  await register(page);
  await page.getByRole('button', { name: 'Создать шаблон' }).first().click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Сохранить шаблон' }).click();
  await expect(dialog).toBeVisible();
  await expect(page.getByLabel('Название', { exact: true })).toBeFocused();
  await expect(page.getByLabel('Название', { exact: true })).toHaveJSProperty('validity.valueMissing', true);
});

test('черновик редактируется, публикуется и сохраняется после перезагрузки', async ({ page }) => {
  await register(page);
  const title = `Черновик ${randomUUID()}`;
  const updated = `${title} изменён`;
  await page.getByRole('button', { name: 'Создать шаблон' }).first().click();
  await fillTemplate(page, title);
  await page.getByRole('button', { name: 'Сохранить шаблон' }).click();
  await expect(page.getByRole('button', { name: title, exact: true })).toBeVisible();
  await expect(page.locator('article').filter({ hasText: title })).toContainText('Черновик');
  await page.getByRole('button', { name: 'Каталог', exact: true }).click();
  await expect(page.getByRole('button', { name: title, exact: true })).toBeHidden();
  await page.getByRole('button', { name: 'Мои шаблоны' }).click();
  await page.getByRole('button', { name: title, exact: true }).click();
  await page.getByRole('button', { name: 'Редактировать' }).click();
  await expect(page.getByLabel('Название', { exact: true })).toHaveValue(title);
  await page.getByLabel('Название', { exact: true }).fill(updated);
  await page.getByLabel('Категория').selectOption({ label: 'Креатив' });
  await page.getByLabel(/Опубликовать в каталоге/).check();
  await page.getByRole('button', { name: 'Сохранить шаблон' }).click();
  await expect(page.locator('article').filter({ hasText: updated })).toContainText('Опубликован');
  await page.reload();
  await page.getByLabel('Поиск шаблонов').fill(updated);
  await expect(page.getByRole('button', { name: updated, exact: true })).toBeVisible();
  await page.getByRole('button', { name: updated, exact: true }).click();
  await expect(page.getByRole('dialog')).toContainText('Ответь на вопрос {{тема}}');
  await expect(page.getByRole('dialog')).toContainText('Креатив');
});
