// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getToken, request, setToken } from './api.js';

beforeEach(() => { localStorage.clear(); });
afterEach(() => { vi.unstubAllGlobals(); });

describe('API client', () => {
  it('stores and removes the token', () => {
    expect(getToken()).toBeNull();
    setToken('secret');
    expect(getToken()).toBe('secret');
    setToken(null);
    expect(getToken()).toBeNull();
  });

  it('sends JSON and the stored bearer token', async () => {
    setToken('secret');
    const fetch = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ id: 1 }) });
    vi.stubGlobal('fetch', fetch);
    await expect(request('/templates', { method: 'POST', body: { title: 'Hello' } })).resolves.toEqual({ id: 1 });
    expect(fetch).toHaveBeenCalledWith('/api/templates', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer secret' }, body: '{"title":"Hello"}' });
  });

  it('supports token overrides, empty responses and invalid JSON', async () => {
    setToken('stored');
    const fetch = vi.fn().mockResolvedValueOnce({ ok: true, status: 204 }).mockResolvedValueOnce({ ok: true, status: 200, json: () => Promise.reject(new Error()) });
    vi.stubGlobal('fetch', fetch);
    await expect(request('/item', { token: null })).resolves.toBeNull();
    expect(fetch).toHaveBeenCalledWith('/api/item', { method: 'GET', headers: {} });
    await expect(request('/item')).resolves.toBeNull();
  });

  it('reports server and network failures', async () => {
    const fetch = vi.fn().mockResolvedValueOnce({ ok: false, status: 400, json: async () => ({ error: 'Bad input' }) }).mockResolvedValueOnce({ ok: false, status: 500, json: () => Promise.reject(new Error()) }).mockRejectedValueOnce(new Error('offline'));
    vi.stubGlobal('fetch', fetch);
    await expect(request('/')).rejects.toMatchObject({ message: 'Bad input', status: 400 });
    await expect(request('/')).rejects.toMatchObject({ message: 'Ошибка сервера.', status: 500 });
    await expect(request('/')).rejects.toThrow('Не удалось связаться с сервером.');
  });
});
