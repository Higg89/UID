import { test, expect } from '@playwright/test';

test('регистрация и создание опубликованного шаблона', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /Хороший ответ/ })).toBeVisible();
  await page.getByRole('button', { name: 'Войти', exact: true }).click();
  await page.getByRole('button', { name: 'Зарегистрироваться' }).click();
  await page.getByLabel('Имя', { exact: true }).fill('Студент');
  await page.getByLabel('Электронная почта').fill(`student-${crypto.randomUUID()}@example.com`);
  await page.getByLabel('Пароль').fill('password');
  await page.getByRole('button', { name: 'Зарегистрироваться' }).click();
  await expect(page.getByRole('status')).toContainText('Вы вошли');
  await page.getByRole('button', { name: 'Создать шаблон' }).first().click();
  await page.getByLabel('Название', { exact: true }).fill('Мой шаблон');
  await page.getByLabel('Техника').fill('Ролевая модель');
  await page.getByLabel('Краткое описание').fill('Полезный шаблон');
  await page.getByLabel('Текст промпта').fill('## Роль\nТы — {{role}}.');
  await page.getByLabel(/Опубликовать в каталоге/).check();
  await page.getByRole('button', { name: 'Сохранить шаблон' }).click();
  await expect(page.getByRole('status')).toContainText('Шаблон создан');
  await expect(page.getByRole('button', { name: 'Мой шаблон', exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Мой шаблон', exact: true })).toBeVisible();
});

test('фото видно у автора шаблона, а удаление аккаунта убирает шаблон из каталога', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Войти', exact: true }).click();
  await page.getByRole('button', { name: 'Зарегистрироваться' }).click();
  await page.getByLabel('Имя', { exact: true }).fill('Автор с фото');
  await page.getByLabel('Электронная почта').fill(`avatar-${crypto.randomUUID()}@example.com`);
  await page.getByLabel('Пароль').fill('password123');
  await page.getByRole('dialog').getByRole('button', { name: 'Зарегистрироваться' }).click();

  const profile = page.getByRole('button', { name: 'Автор с фото' });
  await profile.click();
  const dialog = page.getByRole('dialog');
  const photo = dialog.getByLabel('Фото 150×150');
  async function imageFile(size) {
    const data = await page.evaluate(size => {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = size;
      canvas.getContext('2d').fillRect(0, 0, size, size);
      return canvas.toDataURL().split(',')[1];
    }, size);
    return { name: 'avatar.png', mimeType: 'image/png', buffer: Buffer.from(data, 'base64') };
  }
  await photo.setInputFiles(await imageFile(100));
  await expect(dialog.getByRole('alert')).toContainText('150×150');
  await photo.setInputFiles(await imageFile(150));
  await expect(dialog.getByRole('img', { name: 'Фото профиля' })).toBeVisible();
  await dialog.getByRole('button', { name: 'Сохранить', exact: true }).click();
  await expect(profile.locator('img')).toBeVisible();

  const title = `Шаблон автора ${crypto.randomUUID()}`;
  await page.getByRole('button', { name: 'Создать шаблон' }).first().click();
  await dialog.getByLabel('Название', { exact: true }).fill(title);
  await dialog.getByLabel('Техника').fill('Ролевая модель');
  await dialog.getByLabel('Краткое описание').fill('Шаблон с фото автора');
  await dialog.getByLabel('Текст промпта').fill('Предложи идею.');
  await dialog.getByLabel(/Опубликовать в каталоге/).check();
  await dialog.getByRole('button', { name: 'Сохранить шаблон' }).click();
  const card = page.getByRole('article').filter({ hasText: title });
  await expect(card.locator('.account-avatar')).toHaveAttribute('src', /^data:image\/png/);
  await card.getByRole('button', { name: title, exact: true }).click();
  await expect(dialog.locator('.account-avatar')).toHaveAttribute('src', /^data:image\/png/);
  await dialog.getByRole('button', { name: 'Закрыть' }).click();

  await profile.click();
  page.once('dialog', confirmation => confirmation.accept());
  await dialog.getByRole('button', { name: 'Удалить аккаунт' }).click();
  await expect(page.getByRole('status')).toContainText('Аккаунт удалён');
  await expect(page.getByRole('button', { name: 'Войти', exact: true })).toBeVisible();
  await expect(card).toHaveCount(0);
  const response = page.waitForResponse(response => new URL(response.url()).pathname === '/api/templates');
  await page.reload();
  const { templates } = await (await response).json();
  expect(templates.some(item => item.title === title)).toBe(false);
});
