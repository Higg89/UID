// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import App from './App.jsx';
import { getToken, setToken, request } from './api.js';

vi.mock('./api.js', () => ({
  getToken: vi.fn(() => null),
  setToken: vi.fn(),
  request: vi.fn(async () => ({
    templates: [
      {
        id: '1',
        title: 'Разбор сложной темы',
        category: 'Обучение',
        technique: 'Объяснение',
        description: 'Описание',
        prompt: 'Текст',
        author: 'Автор',
        published: true,
      },
      {
        id: '2',
        title: 'Идеи для нового проекта',
        category: 'Креатив',
        technique: 'Идеи',
        description: 'Описание',
        prompt: 'Текст',
        author: 'Автор',
        published: true,
      },
      {
        id: '3',
        title: 'Личный наставник',
        category: 'Обучение',
        technique: 'Диалог',
        description: 'Описание',
        prompt: 'Текст',
        author: 'Автор',
        published: true,
      },
    ],
  })),
}));

const user = { name: 'Анна', email: 'anna@example.com' };

const owned = {
  id: 'owned/1',
  title: 'Мой шаблон',
  category: 'Обучение',
  technique: 'Диалог',
  description: 'Моё описание',
  prompt: 'Мой промпт',
  author: 'Анна',
  published: false,
};

const publicTemplates = [
  {
    id: '1',
    title: 'Разбор сложной темы',
    category: 'Обучение',
    technique: 'Объяснение',
    description: 'Описание',
    prompt: 'Текст',
    author: 'Автор',
    published: true,
  },
  {
    id: '2',
    title: 'Идеи для нового проекта',
    category: 'Креатив',
    technique: 'Идеи',
    description: 'Описание',
    prompt: 'Текст',
    author: 'Автор',
    published: true,
  },
  {
    id: '3',
    title: 'Личный наставник',
    category: 'Обучение',
    technique: 'Диалог',
    description: 'Описание',
    prompt: 'Текст',
    author: 'Автор',
    published: true,
  },
];

beforeEach(() => {
  localStorage.clear();
  window.history.replaceState({}, '', '/');
  vi.clearAllMocks();

  getToken.mockReturnValue(null);
  request.mockImplementation(async path =>
    path === '/templates/mine'
      ? { templates: [] }
      : { templates: publicTemplates },
  );
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function authenticated(mine = [owned]) {
  getToken.mockReturnValue('token');

  request.mockImplementation(async path => {
    if (path === '/auth/me') {
      return { user };
    }

    if (path === '/templates/mine') {
      return { templates: mine };
    }

    return { templates: publicTemplates };
  });
}

async function openAccountItem() {
  render(<App />);

  await screen.findByRole('button', { name: 'Анна' });

  fireEvent.click(screen.getByRole('button', { name: 'Мои шаблоны' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Мой шаблон' }));
}

async function fillEditor() {
  fireEvent.change(screen.getByLabelText('Название'), {
    target: { value: 'Новый' },
  });

  fireEvent.change(screen.getByLabelText('Техника'), {
    target: { value: 'Диалог' },
  });

  fireEvent.change(screen.getByLabelText('Краткое описание'), {
    target: { value: 'Описание' },
  });

  fireEvent.change(await screen.findByLabelText('Текст промпта'), {
    target: { value: 'Запрос' },
  });
}

describe('catalog interface', () => {
  it('filters the catalog by category and search', async () => {
    render(<App />);

    expect(
      await screen.findByRole('button', { name: 'Разбор сложной темы' }),
    ).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Креатив' }));

    expect(
      screen.getByRole('button', { name: 'Идеи для нового проекта' }),
    ).toBeTruthy();

    expect(
      screen.queryByRole('button', { name: 'Разбор сложной темы' }),
    ).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Все', exact: true }));

    fireEvent.change(screen.getByLabelText('Поиск шаблонов'), {
      target: { value: 'наставник' },
    });

    expect(
      screen.getByRole('button', { name: 'Личный наставник' }),
    ).toBeTruthy();

    expect(
      screen.queryByRole('button', { name: 'Идеи для нового проекта' }),
    ).toBeNull();
  });

  it('opens details and closes the dialog with Escape', async () => {
    render(<App />);

    const open = await screen.findByRole('button', {
      name: 'Разбор сложной темы',
    });

    open.focus();
    fireEvent.click(open);

    const dialog = screen.getByRole('dialog');

    expect(within(dialog).getByText('ТЕКСТ ПРОМПТА')).toBeTruthy();

    fireEvent.keyDown(document, { key: 'Escape' });

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(open);
  });

  it('opens a template from a shared URL', async () => {
    window.history.replaceState({}, '', '/?template=1');

    request.mockImplementation(async path => {
      if (path === '/templates/1') {
        return { template: publicTemplates[0] };
      }

      if (path === '/templates/mine') {
        return { templates: [] };
      }

      return { templates: publicTemplates };
    });

    render(<App />);

    const dialog = await screen.findByRole('dialog');

    expect(
      within(dialog).getByRole('heading', {
        name: 'Разбор сложной темы.',
      }),
    ).toBeTruthy();

    expect(within(dialog).getByText('ТЕКСТ ПРОМПТА')).toBeTruthy();
    expect(request).toHaveBeenCalledWith('/templates/1');
  });

  it('saves and removes another author’s published template from favorites', async () => {
    authenticated([]);
    request.mockImplementation(async (path, options = {}) => {
      if (path === '/auth/me') return { user };
      if (path === '/templates/mine' || path === '/favorites') return { templates: [] };
      if (path === '/templates/1/favorite') return { favorite: options.method === 'POST' };
      return { templates: publicTemplates };
    });
    render(<App />);
    await screen.findByRole('button', { name: 'Анна' });
    fireEvent.click(await screen.findByRole('button', { name: 'Разбор сложной темы' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'В избранное' }).disabled).toBe(false));
    fireEvent.click(screen.getByRole('button', { name: 'В избранное' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Убрать из избранного' })).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: 'Убрать из избранного' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'В избранное' })).toBeTruthy());
  });

  it('combines the tool and conversion filters', async () => {
    const tagged = { ...publicTemplates[0], id: '4', title: 'Видео по изображению', tools: ['Veo'], conversion_type: 'img2vid' };
    request.mockResolvedValue({ templates: [...publicTemplates, tagged] });
    render(<App />);
    expect(await screen.findByRole('button', { name: 'Видео по изображению' })).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Инструмент'), { target: { value: 'Veo' } });
    fireEvent.change(screen.getByLabelText('Тип конвертации'), { target: { value: 'txt2txt' } });
    expect(screen.queryByRole('button', { name: 'Видео по изображению' })).toBeNull();
    fireEvent.change(screen.getByLabelText('Тип конвертации'), { target: { value: 'img2vid' } });
    expect(screen.getByRole('button', { name: 'Видео по изображению' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Разбор сложной темы' })).toBeNull();
  });

  it('edits the name and photo URL from the header', async () => {
    authenticated([]);
    request.mockImplementation(async (path, options = {}) => {
      if (path === '/auth/me') return { user };
      if (path === '/auth/profile') return { user: { ...user, ...options.body } };
      if (path === '/templates/mine' || path === '/favorites') return { templates: [] };
      return { templates: publicTemplates };
    });
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: 'Анна' }));
    fireEvent.change(screen.getByLabelText('Имя'), { target: { value: 'Анна Петрова' } });
    fireEvent.change(screen.getByLabelText('Ссылка на фото'), { target: { value: 'https://example.com/avatar.png' } });
    fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Анна Петрова' }));
    expect(screen.getByRole('img', { name: 'Фото профиля' }).getAttribute('src')).toBe('https://example.com/avatar.png');
  });

  it('wraps keyboard focus inside the detail dialog', async () => {
    vi.spyOn(HTMLElement.prototype, 'getClientRects').mockReturnValue([
      { width: 1, height: 1 },
    ]);

    render(<App />);

    const card = await screen.findByRole('button', {
      name: 'Разбор сложной темы',
    });

    fireEvent.click(card);

    const dialog = screen.getByRole('dialog');
    const closeButton = within(dialog).getByRole('button', {
      name: 'Закрыть',
    });
    const shareButton = within(dialog).getByRole('button', {
      name: 'Поделиться',
    });

    closeButton.focus();

    fireEvent.keyDown(document, {
      key: 'Tab',
      shiftKey: true,
    });

    expect(document.activeElement).toBe(shareButton);

    fireEvent.keyDown(document, { key: 'Tab' });

    expect(document.activeElement).toBe(closeButton);
  });

  it('requires authentication to create a template', () => {
    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'Создать свой' }));

    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toContain('Войдите');

    fireEvent.click(screen.getByRole('button', { name: 'Закрыть' }));

    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('authentication and template management', () => {
  it('logs in and refreshes the private collection', async () => {
    request.mockImplementation(async path => {
      if (path === '/auth/login') {
        return { token: 'new-token', user };
      }

      if (path === '/templates/mine') {
        return { templates: [owned] };
      }

      return { templates: publicTemplates };
    });

    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'Войти' }));

    fireEvent.change(screen.getByPlaceholderText('hello@example.com'), {
      target: { value: 'ANNA@EXAMPLE.COM' },
    });

    fireEvent.change(screen.getByPlaceholderText('Не менее 8 символов'), {
      target: { value: 'password123' },
    });

    fireEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: 'Войти',
      }),
    );

    expect(await screen.findByRole('button', { name: 'Анна' })).toBeTruthy();
    expect(setToken).toHaveBeenCalledWith('new-token');

    expect(request).toHaveBeenCalledWith(
      '/auth/login',
      expect.objectContaining({
        body: {
          email: 'anna@example.com',
          password: 'password123',
        },
        token: null,
      }),
    );
  });

  it('shows registration errors and clears them when switching modes', async () => {
    request.mockImplementation(async path => {
      if (path === '/auth/register') {
        throw new Error('Неверные данные');
      }

      return { templates: publicTemplates };
    });

    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'Войти' }));
    fireEvent.click(screen.getByRole('button', { name: 'Зарегистрироваться' }));

    fireEvent.change(screen.getByPlaceholderText('Как вас зовут?'), {
      target: { value: 'Анна' },
    });

    fireEvent.change(screen.getByPlaceholderText('hello@example.com'), {
      target: { value: 'a@b.test' },
    });

    fireEvent.change(screen.getByPlaceholderText('Не менее 8 символов'), {
      target: { value: 'password123' },
    });

    fireEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: 'Зарегистрироваться',
      }),
    );

    expect((await screen.findByRole('alert')).textContent).toContain(
      'Неверные данные',
    );

    fireEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: 'Войти',
      }),
    );

    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('creates a template and shows save errors', async () => {
    authenticated([]);

    render(<App />);

    await screen.findByRole('button', { name: 'Анна' });

    fireEvent.click(
      screen.getAllByRole('button', { name: 'Создать шаблон' })[0],
    );

    await fillEditor();

    fireEvent.click(
      screen.getByRole('button', { name: /Сохранить шаблон/ }),
    );

    await waitFor(() => {
      expect(request).toHaveBeenCalledWith(
        '/templates',
        expect.objectContaining({
          method: 'POST',
          body: expect.objectContaining({
            title: 'Новый',
            prompt: 'Запрос',
          }),
        }),
      );
    });

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });

    fireEvent.click(
      screen.getAllByRole('button', { name: 'Создать шаблон' })[0],
    );

    await fillEditor();

    request.mockRejectedValueOnce(new Error('Ошибка сохранения'));

    fireEvent.click(
      screen.getByRole('button', { name: /Сохранить шаблон/ }),
    );

    expect((await screen.findByRole('alert')).textContent).toContain(
      'Ошибка сохранения',
    );
  });

  it('edits and deletes an owned template', async () => {
    authenticated();

    await openAccountItem();

    fireEvent.click(screen.getByRole('button', { name: 'Редактировать' }));

    fireEvent.change(screen.getByLabelText('Название'), {
      target: { value: 'Обновлённый' },
    });

    fireEvent.click(
      screen.getByRole('button', { name: /Сохранить шаблон/ }),
    );

    await waitFor(() => {
      expect(request).toHaveBeenCalledWith(
        '/templates/owned%2F1',
        expect.objectContaining({
          method: 'PATCH',
          body: expect.objectContaining({ title: 'Обновлённый' }),
        }),
      );
    });

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });

    fireEvent.click(
      await screen.findByRole('button', { name: 'Мой шаблон' }),
    );

    vi.spyOn(window, 'confirm').mockReturnValue(true);

    fireEvent.click(screen.getByRole('button', { name: 'Удалить' }));

    await waitFor(() => {
      expect(request).toHaveBeenCalledWith('/templates/owned%2F1', {
        method: 'DELETE',
      });
    });

    await waitFor(() => {
      expect(
        screen.queryByRole('button', { name: 'Мой шаблон' }),
      ).toBeNull();
    });
  });

  it('copies and shares prompts and reports clipboard failures', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);

    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });

    render(<App />);

    fireEvent.click(
      await screen.findByRole('button', {
        name: 'Разбор сложной темы',
      }),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Скопировать' }));

    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith('Текст');
    });

    fireEvent.click(screen.getByRole('button', { name: 'Поделиться' }));

    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith(
        expect.stringContaining('template=1'),
      );
    });

    writeText.mockRejectedValueOnce(new Error('denied'));

    fireEvent.click(screen.getByRole('button', { name: 'Скопировать' }));

    await waitFor(() => {
      expect(screen.getByRole('status').textContent).toContain(
        'Не удалось скопировать',
      );
    });
  });

  it('logs out and returns to the catalog', async () => {
    authenticated([]);

    render(<App />);

    await screen.findByRole('button', { name: 'Анна' });

    fireEvent.click(screen.getByRole('button', { name: 'Мои шаблоны' }));

    expect(
      screen.getByRole('heading', { name: /Мои шаблоны/ }),
    ).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Выйти' }));

    await waitFor(() => {
      expect(setToken).toHaveBeenCalledWith(null);
    });

    expect(
      screen.getByRole('heading', { name: /Найдите свой промпт/ }),
    ).toBeTruthy();

    expect(screen.getByRole('button', { name: 'Войти' })).toBeTruthy();

    expect(request).toHaveBeenCalledWith('/auth/logout', {
      method: 'POST',
    });
  });

  it('shows a logout error and keeps the user logged in', async () => {
    getToken.mockReturnValue('token');

    request.mockImplementation(async path => {
      if (path === '/auth/me') {
        return { user };
      }

      if (path === '/auth/logout') {
        throw Object.assign(new Error('Сервер недоступен'), {
          status: 500,
        });
      }

      if (path === '/templates/mine') {
        return { templates: [] };
      }

      return { templates: publicTemplates };
    });

    render(<App />);

    await screen.findByRole('button', { name: 'Анна' });

    fireEvent.click(screen.getByRole('button', { name: 'Мои шаблоны' }));
    fireEvent.click(screen.getByRole('button', { name: 'Выйти' }));

    expect((await screen.findByRole('status')).textContent).toContain(
      'Сервер недоступен',
    );

    expect(screen.getByRole('button', { name: 'Анна' })).toBeTruthy();
    expect(setToken).not.toHaveBeenCalledWith(null);
  });

  it('clears an expired token and shows loading errors', async () => {
    getToken.mockReturnValue('expired');

    request.mockImplementation(async path => {
      if (path === '/auth/me') {
        throw Object.assign(new Error('Unauthorized'), {
          status: 401,
        });
      }

      throw new Error('Каталог недоступен');
    });

    render(<App />);

    await waitFor(() => {
      expect(setToken).toHaveBeenCalledWith(null);
    });

    expect((await screen.findByRole('status')).textContent).toContain(
      'Каталог недоступен',
    );
  });
});
