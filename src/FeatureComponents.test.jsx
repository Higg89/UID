// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import Research from './Research.jsx';
import AccountForms from './AccountForms.jsx';
import { CatalogFilters, TemplateFields } from './TemplateFields.jsx';
import { request } from './api.js';

vi.mock('./api.js', () => ({
  request: vi.fn(),
}));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

beforeEach(() => vi.clearAllMocks());

describe('Research', () => {
  it('loads research sections and links to arXiv papers', async () => {
    request.mockResolvedValue({ research: [{ category: 'Few-shot', overview: 'Примеры', papers: [{ id: '2310.07019', description: 'Описание' }] }] });
    render(<Research />);
    expect(await screen.findByText('Few-shot (1)')).toBeTruthy();
    fireEvent.click(screen.getByText('Few-shot (1)'));
    expect(screen.getByRole('link', { name: /2310.07019/ }).getAttribute('href')).toBe('https://arxiv.org/pdf/2310.07019');
  });

  it('shows an API error', async () => {
    request.mockRejectedValue(new Error('Исследования недоступны'));
    render(<Research />);
    expect((await screen.findByRole('alert')).textContent).toContain('Исследования недоступны');
  });
});

describe('TemplateFields and CatalogFilters', () => {
  it('updates template metadata and filters', () => {
    const update = vi.fn();
    const onTool = vi.fn();
    const onConversion = vi.fn();
    const { rerender } = render(<TemplateFields form={{ tools: [] }} update={update}/>);
    fireEvent.click(screen.getByLabelText('ChatGPT'));
    expect(update).toHaveBeenCalledWith({ tools: ['ChatGPT'] });
    update.mockClear();
    rerender(<TemplateFields form={{ tools: ['ChatGPT'], conversion_type: 'txt2txt', result: '' }} update={update}/>);
    fireEvent.click(screen.getByLabelText('ChatGPT'));
    expect(update).toHaveBeenCalledWith({ tools: [] });
    fireEvent.change(screen.getByLabelText('Тип конвертации'), { target: { value: 'txt2img' } });
    fireEvent.change(screen.getByLabelText(/Пример результата/), { target: { value: 'Изображение' } });
    expect(update).toHaveBeenCalledWith({ conversion_type: 'txt2img' });
    expect(update).toHaveBeenCalledWith({ result: 'Изображение' });
    rerender(<CatalogFilters tool="" conversion="" onTool={onTool} onConversion={onConversion}/>);
    fireEvent.change(screen.getByLabelText('Инструмент'), { target: { value: 'Veo' } });
    fireEvent.change(screen.getByLabelText('Тип конвертации'), { target: { value: 'img2vid' } });
    expect(onTool).toHaveBeenCalledWith('Veo');
    expect(onConversion).toHaveBeenCalledWith('img2vid');
  });
});

describe('AccountForms', () => {
  it('can remove an existing photo and rejects unsupported uploads', async () => {
    const onProfile = vi.fn();
    const user = { name: 'Анна', photo: 'https://example.com/photo.png' };
    request.mockResolvedValue({ user: { ...user, photo: '' } });
    render(<AccountForms mode="profile" user={user} onProfile={onProfile}/>);
    fireEvent.change(screen.getByLabelText('Фото 150×150'), {
      target: { files: [new File(['text'], 'photo.txt', { type: 'text/plain' })] },
    });
    expect(screen.getByRole('alert').textContent).toContain('PNG или JPEG');
    fireEvent.click(screen.getByRole('button', { name: 'Убрать фото' }));
    expect(screen.queryByRole('img', { name: 'Фото профиля' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }));
    await waitFor(() => expect(onProfile).toHaveBeenCalledWith({ ...user, photo: '' }));
    expect(request).toHaveBeenCalledWith('/auth/profile', { method: 'PATCH', body: { name: 'Анна', photo: '' } });
  });

  it('deletes an account after confirmation', async () => {
    const onDelete = vi.fn();
    request.mockResolvedValue({});
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    render(<AccountForms mode="profile" user={{ name: 'Анна' }} onDelete={onDelete}/>);
    fireEvent.click(screen.getByRole('button', { name: 'Удалить аккаунт' }));
    await waitFor(() => expect(request).toHaveBeenCalledWith('/auth/account', { method: 'DELETE' }));
    expect(onDelete).toHaveBeenCalledOnce();
  });

  it('does not delete the account without confirmation', async () => {
    request.mockResolvedValue({});
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    render(<AccountForms mode="profile" user={{ name: 'Анна' }} onDelete={vi.fn()}/>);
    fireEvent.click(screen.getByRole('button', { name: 'Удалить аккаунт' }));
    expect(request).not.toHaveBeenCalled();
  });
  it('updates profile', async () => {
    const onProfile = vi.fn();
    request.mockResolvedValue({ user: { id: 1, name: 'Новое имя', email: 'a@b.test', photo: '' } });
    render(<AccountForms mode="profile" user={{ name: 'Анна', email: 'a@b.test', photo: '' }} onProfile={onProfile} onComplete={vi.fn()}/>);
    fireEvent.change(screen.getByLabelText('Имя'), { target: { value: 'Новое имя' } });
    fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }));
    await waitFor(() => expect(onProfile).toHaveBeenCalled());
  });

  it('requests a password reset', async () => {
    const onComplete = vi.fn();
    request.mockResolvedValue({ message: 'Письмо отправлено' });
    render(<AccountForms mode="forgot" onProfile={vi.fn()} onComplete={onComplete}/>);
    fireEvent.change(screen.getByLabelText('Электронная почта'), { target: { value: 'a@b.test' } });
    fireEvent.click(screen.getByRole('button', { name: 'Отправить ссылку' }));
    await waitFor(() => expect(onComplete).toHaveBeenCalledWith('Письмо отправлено'));
  });

  it('submits a new password', async () => {
    const onComplete = vi.fn();
    request.mockResolvedValue({});
    render(<AccountForms mode="reset" resetToken="token" onProfile={vi.fn()} onComplete={onComplete}/>);
    fireEvent.change(screen.getByLabelText('Новый пароль'), { target: { value: 'password123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }));
    await waitFor(() => expect(request).toHaveBeenCalledWith('/auth/password-reset/confirm', expect.objectContaining({ token: null })));
    expect(onComplete).toHaveBeenCalledWith('Пароль изменён. Войдите с новым паролем.', true);
  });

  it('shows the API error without closing the form', async () => {
    const onComplete = vi.fn();
    request.mockRejectedValue(new Error('Ссылка устарела'));
    render(<AccountForms mode="reset" resetToken="token" onComplete={onComplete}/>);
    fireEvent.change(screen.getByLabelText('Новый пароль'), { target: { value: 'password123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }));
    expect((await screen.findByRole('alert')).textContent).toBe('Ссылка устарела');
    expect(onComplete).not.toHaveBeenCalled();
  });
});
