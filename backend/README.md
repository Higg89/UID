# Promptly API

Только стандартная библиотека Python 3.9+. Из корня проекта:

```bash
python backend/server.py
python -m unittest discover -s backend -p "test_*.py"
```

По умолчанию API слушает `http://127.0.0.1:8000`, база создаётся в `backend/promptly.sqlite3`. Переменные окружения: `PROMPTLY_DB` — путь к базе, `PROMPTLY_HOST`, `PROMPTLY_PORT`, `PROMPTLY_ORIGIN` — единственный разрешённый CORS origin (по умолчанию `http://localhost:5173`; для `127.0.0.1:5173` задайте его явно).
## Контракт

JSON UTF-8, все пути начинаются с `/api`. Ошибки: `{ "error": "описание" }`; коды 400, 401, 403, 404, 409, 413, 415, 500. Для защищённых запросов заголовок `Authorization: Bearer <token>`. POST/PATCH с телом требуют `Content-Type: application/json`.

| Метод и путь | Назначение |
| --- | --- |
| POST `/api/auth/register` | `{name,email,password}`; 201 и `{token,expires_in,user}` |
| POST `/api/auth/login` | `{email,password}`; 200 и `{token,expires_in,user}` |
| GET `/api/auth/me` | 200 `{user}`; токен обязателен |
| POST `/api/auth/logout` | отзывает текущий токен; 204 без тела |
| PATCH `/api/auth/profile` | изменить `name` и `photo` (data URL PNG 150×150 или пустая строка); требуется токен |
| DELETE `/api/auth/account` | удалить аккаунт, его шаблоны, сессии и избранное; требуется токен |
| POST `/api/auth/password-reset` | запросить письмо по `email`; требуется настроенный SMTP |
| POST `/api/auth/password-reset/confirm` | установить новый `password` по одноразовому `token`; 204 |
| GET `/api/research` | публичные рубрики и записи из `research.json` |
| GET `/api/favorites` | опубликованные шаблоны в избранном текущего пользователя |
| POST, DELETE `/api/templates/{id}/favorite` | добавить чужой опубликованный шаблон в избранное или удалить закладку |
| GET `/api/templates` | 200 `{templates:[...]}`: все опубликованные |
| GET `/api/templates/mine` | 200 `{templates:[...]}`: все свои, включая черновики; токен обязателен |
| POST `/api/templates` | создать шаблон; токен обязателен; 201 `{template}` |
| GET `/api/templates/{id}` | опубликованный доступен всем, черновик — только владельцу; 200 `{template}` |
| PATCH `/api/templates/{id}` | частичное изменение только владельцем; 200 `{template}` |
| DELETE `/api/templates/{id}` | удаление только владельцем; 204 без тела |

Пример тела создания: `{"title":"Идея","category":"Работа","technique":"Роль","description":"Описание","prompt":"Текст промпта","published":true}`. Все строки обязательны и непусты: максимум 80/60/60/180/20000 символов соответственно. `published` — boolean, необязателен (по умолчанию false). PATCH принимает только изменяемые поля. В ответе дополнительно `id` (случайная строка для ссылки), `author`, `created_at`, `updated_at` (Unix-секунды). Владелец определяется сервером, не полем запроса; для интерфейса редактирования используйте список `/mine`.

Дополнительные поля шаблона: `tools` — массив названий из списка инструментов, `conversion_type` — `txt2txt`, `txt2img` или `img2vid`, `result` — текстовый пример результата (до 1000 символов). Для старых записей используются пустой список инструментов, `txt2txt` и пустой результат. Схема SQLite обновляется при запуске сервера.

Регистрация: имя 1–80 символов, пароль 8–128, email не более 254 символов; email нормализуется в нижний регистр. Пароли хешируются PBKDF2-HMAC-SHA256 с индивидуальной солью; в SQLite хранятся только SHA-256 хеши случайных токенов, действительных 7 дней. Клиент подключён к API через прокси Vite; демонстрационные шаблоны добавляются при первой инициализации базы.

## Восстановление пароля

Перед запуском Python задайте `PROMPTLY_SMTP_HOST`, `PROMPTLY_SMTP_FROM` и `PROMPTLY_PUBLIC_URL` (адрес фронтенда, на котором откроется форма; по умолчанию используется `PROMPTLY_ORIGIN`). SMTP использует STARTTLS и порт `587` по умолчанию; порт переопределяется через `PROMPTLY_SMTP_PORT`. Для SMTP с авторизацией задайте `PROMPTLY_SMTP_USER` и `PROMPTLY_SMTP_PASSWORD`. Токен одноразовый, действует 30 минут; после изменения пароля старые сессии отзываются.
