const TOKEN_KEY = 'promptly-token';

export function getToken() { return localStorage.getItem(TOKEN_KEY); }
export function setToken(token) { if (token) localStorage.setItem(TOKEN_KEY, token); else localStorage.removeItem(TOKEN_KEY); }

export async function request(path, { method = 'GET', body, token = getToken() } = {}) {
  let response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
  } catch {
    throw new Error('Не удалось связаться с сервером.');
  }
  const data = response.status === 204 ? null : await response.json().catch(() => null);
  if (!response.ok) { const error = new Error(data?.error || 'Ошибка сервера.'); error.status = response.status; throw error; }
  return data;
}
