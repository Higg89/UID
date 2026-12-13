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
