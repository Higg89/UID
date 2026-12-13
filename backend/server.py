"""Minimal Promptly JSON API. Run with python backend/server.py."""
import base64
import binascii
import hashlib
import hmac
import json
import mimetypes
import os
import re
import secrets
import smtplib
import sqlite3
import ssl
import time
from contextlib import closing
from email.message import EmailMessage
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlencode, urlsplit

DB = os.environ.get('PROMPTLY_DB', str(Path(__file__).with_name('promptly.sqlite3')))
RESEARCH_FILE = Path(__file__).with_name('research.json')
STATIC_ROOT = Path(__file__).parent.parent / 'dist'
ORIGIN = os.environ.get('PROMPTLY_ORIGIN', 'http://localhost:5173')
ITERATIONS = 310_000
TOKEN_TTL = 7 * 24 * 60 * 60
MAX_BODY = 131_072
FIELDS = {'title': 80, 'category': 60, 'technique': 60, 'description': 180, 'prompt': 20000}
TOOLS = ('ChatGPT', 'GigaChat', 'Nano Banana', 'Veo')
CONVERSIONS = ('txt2txt', 'txt2img', 'img2vid')
EXAMPLES = [
    ('Разбор сложной темы', 'Обучение', 'Объяснение простыми словами', 'Превратите сложную концепцию в понятное объяснение с примерами из жизни.', 'Объясни мне [тема] простыми словами, как будто я только начинаю изучать её. Используй аналогии из повседневной жизни и приведи 3 примера. В конце задай мне несколько вопросов для проверки понимания.'),
    ('Идеи для нового проекта', 'Креатив', 'Мозговой штурм', 'Найдите неожиданные направления и разверните идеи в работающие концепции.', 'Предложи 10 оригинальных идей для проекта на тему [тема]. Для каждой опиши целевую аудиторию, главную ценность и первый шаг к реализации. Избегай очевидных решений.'),
    ('Текст, который цепляет', 'Тексты', 'Ролевая модель', 'Создайте содержательный текст с нужным тоном и понятной структурой.', 'Ты опытный редактор. Напиши текст на тему [тема] для аудитории [аудитория]. Тон: [тон]. Используй ясную структуру, конкретные примеры и закончи текст призывом к действию.'),
    ('План достижения цели', 'Продуктивность', 'Пошаговое мышление', 'Разбейте амбициозную цель на последовательные и выполнимые шаги.', 'Помоги мне достичь цели [цель] за [срок]. Разбей её на этапы, предложи конкретные действия и критерии прогресса. Учитывай возможные препятствия и способы их преодоления.'),
    ('Конструктивная обратная связь', 'Работа', 'Задание контекста', 'Получите полезный взгляд со стороны и конкретные рекомендации по улучшению.', 'Проанализируй мою работу: [вставьте текст]. Сначала отметь сильные стороны, затем предложи конкретные улучшения. Объясни каждую рекомендацию и приведи примеры.'),
    ('Личный наставник', 'Обучение', 'Диалог', 'Составьте персональный маршрут обучения с учётом ваших знаний и целей.', 'Выступи моим наставником по теме [тема]. Сначала задай вопросы о моём уровне, целях и доступном времени. Затем составь персональный план обучения с практическими заданиями.'),
]


def connect():
    db = sqlite3.connect(DB, timeout=10)
    db.row_factory = sqlite3.Row
    db.execute('PRAGMA foreign_keys = ON')
    return db


def init_db():
    with closing(connect()) as db, db:
        db.executescript('''
        CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE, salt BLOB NOT NULL, password_hash BLOB NOT NULL);
        CREATE TABLE IF NOT EXISTS sessions (token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires INTEGER NOT NULL);
        CREATE TABLE IF NOT EXISTS templates (id TEXT PRIMARY KEY, owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, title TEXT NOT NULL, category TEXT NOT NULL, technique TEXT NOT NULL, description TEXT NOT NULL, prompt TEXT NOT NULL, published INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
        CREATE INDEX IF NOT EXISTS templates_published ON templates(published, created_at);
        CREATE INDEX IF NOT EXISTS templates_owner ON templates(owner_id, created_at);
        CREATE TABLE IF NOT EXISTS migrations (name TEXT PRIMARY KEY);
        CREATE TABLE IF NOT EXISTS favorites (user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, template_id TEXT NOT NULL REFERENCES templates(id) ON DELETE CASCADE, created_at INTEGER NOT NULL, PRIMARY KEY (user_id, template_id));
        CREATE TABLE IF NOT EXISTS password_resets (user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, token_hash TEXT NOT NULL UNIQUE, expires INTEGER NOT NULL);
        ''')
        db.execute('BEGIN IMMEDIATE')
        columns = {row['name'] for row in db.execute('PRAGMA table_info(templates)')}
        for name, default in (('tools', '[]'), ('conversion_type', 'txt2txt'), ('result', '')):
            if name not in columns:
                db.execute(f"ALTER TABLE templates ADD COLUMN {name} TEXT NOT NULL DEFAULT '{default}'")
        if 'photo' not in {row['name'] for row in db.execute('PRAGMA table_info(users)')}:
            db.execute("ALTER TABLE users ADD COLUMN photo TEXT NOT NULL DEFAULT ''")
        if not db.execute('SELECT 1 FROM migrations WHERE name=?', ('example_templates_v1',)).fetchone():
            salt = secrets.token_bytes(16)
            cursor = db.execute('INSERT INTO users (name,email,salt,password_hash) VALUES (?,?,?,?)',
                                ('Команда Promptly', f'system:{secrets.token_hex(16)}', salt, secrets.token_bytes(32)))
            now = int(time.time())
            db.executemany('INSERT INTO templates (id,owner_id,title,category,technique,description,prompt,published,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)',
                           [(secrets.token_hex(16), cursor.lastrowid, *example, 1, now - index, now - index) for index, example in enumerate(EXAMPLES)])
            db.execute('INSERT INTO migrations (name) VALUES (?)', ('example_templates_v1',))
        if not db.execute('SELECT 1 FROM migrations WHERE name=?', ('example_metadata_v1',)).fetchone():
            system = db.execute("SELECT id FROM users WHERE email LIKE 'system:%' ORDER BY id LIMIT 1").fetchone()
            if system:
                texts = json.dumps(['ChatGPT', 'GigaChat'])
                db.execute('UPDATE templates SET tools=? WHERE owner_id=?', (texts, system['id']))
                now = int(time.time())
                media_examples = [
                    ('Иллюстрация для путеводителя', 'Креатив', 'Описание сцены', 'Шаблон для генерации иллюстрации к туристическому маршруту.', 'Создай акварельную иллюстрацию места {{место}} на рассвете. На переднем плане — тропинка, вдали — силуэт города. Без текста.', '["Nano Banana"]', 'txt2img'),
                    ('Оживите пейзаж', 'Креатив', 'Описание движения', 'Шаблон для короткой анимации по исходному изображению.', 'Используй изображение {{пейзаж}} как первый кадр. За 5 секунд медленно приблизь камеру к горизонту. Сохрани освещение и композицию.', '["Veo"]', 'img2vid'),
                ]
                db.executemany('INSERT INTO templates (id,owner_id,title,category,technique,description,prompt,tools,conversion_type,published,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,1,?,?)',
                               [(secrets.token_hex(16), system['id'], *example, now - len(EXAMPLES) - index, now) for index, example in enumerate(media_examples)])
            db.execute('INSERT INTO migrations (name) VALUES (?)', ('example_metadata_v1',))


def password_hash(password, salt):
    return hashlib.pbkdf2_hmac('sha256', password.encode('utf-8'), salt, ITERATIONS)


def token_hash(token):
    return hashlib.sha256(token.encode('ascii')).hexdigest()


class APIError(Exception):
    def __init__(self, status, message):
        self.status, self.message = status, message


def validate_template(data, partial=False):
    if not isinstance(data, dict) or set(data) - (set(FIELDS) | {'published', 'tools', 'conversion_type', 'result'}):
        raise APIError(400, 'Неизвестные поля шаблона')
    result = {}
    for field, limit in FIELDS.items():
        if field not in data and partial:
            continue
        value = data.get(field)
        if not isinstance(value, str) or not value.strip() or len(value) > limit:
            raise APIError(400, f'{field}: требуется непустая строка до {limit} символов')
        result[field] = value.strip()
    if not partial or 'tools' in data:
        tools = data.get('tools', [])
        if not isinstance(tools, list) or len(tools) > len(TOOLS) or any(tool not in TOOLS for tool in tools):
            raise APIError(400, 'Выберите инструменты из списка')
        result['tools'] = json.dumps(list(dict.fromkeys(tools)))
    if not partial or 'conversion_type' in data:
        conversion = data.get('conversion_type', 'txt2txt')
        if conversion not in CONVERSIONS:
            raise APIError(400, 'Выберите тип конвертации из списка')
        result['conversion_type'] = conversion
    if not partial or 'result' in data:
        example = data.get('result', '')
        if not isinstance(example, str) or len(example) > 1000:
            raise APIError(400, 'Пример результата должен содержать не более 1000 символов')
        result['result'] = example.strip()
    if 'published' in data:
        if type(data['published']) is not bool:
            raise APIError(400, 'published: требуется boolean')
        result['published'] = int(data['published'])
    elif not partial:
        result['published'] = 0
    if not result:
        raise APIError(400, 'Нет полей для изменения')
    return result


class Handler(BaseHTTPRequestHandler):
    server_version = 'PromptlyAPI'
    sys_version = ''

    def respond(self, status, data=None):
        payload = json.dumps(data, ensure_ascii=False).encode('utf-8') if data is not None else b''
        self.send_response(status)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(payload)))
        self.send_header('Cache-Control', 'no-store')
        self.send_header('X-Content-Type-Options', 'nosniff')
        if self.headers.get('Origin') == ORIGIN:
            self.send_header('Access-Control-Allow-Origin', ORIGIN)
            self.send_header('Vary', 'Origin')
        self.end_headers()
        if payload:
            self.wfile.write(payload)

    def serve_frontend(self):
        """Serve the Vite build and fall back to index.html for the SPA."""
        relative = unquote(urlsplit(self.path).path).lstrip('/')
        candidate = (STATIC_ROOT / relative).resolve()
        root = STATIC_ROOT.resolve()
        if root not in candidate.parents and candidate != root:
            self.send_error(404)
            return
        if not candidate.is_file():
            candidate = root / 'index.html'
        if not candidate.is_file():
            self.send_error(503, 'Frontend build is missing')
            return
        content = candidate.read_bytes()
        self.send_response(200)
        self.send_header('Content-Type', mimetypes.guess_type(candidate.name)[0] or 'application/octet-stream')
        self.send_header('Content-Length', str(len(content)))
        self.send_header('Cache-Control', 'public, max-age=31536000, immutable' if candidate.parent != root else 'no-cache')
        self.end_headers()
        self.wfile.write(content)

    def do_GET(self):
        path = urlsplit(self.path).path
        if path == '/health' or path.startswith('/api/'):
            self.handle_request()
        else:
            self.serve_frontend()

    def do_OPTIONS(self):
        self.send_response(204)
        if self.headers.get('Origin') == ORIGIN:
            self.send_header('Access-Control-Allow-Origin', ORIGIN)
            self.send_header('Vary', 'Origin')
            self.send_header('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS')
            self.send_header('Access-Control-Allow-Headers', 'Authorization, Content-Type')
        self.send_header('Content-Length', '0')
        self.end_headers()

    def body(self):
        try:
            length = int(self.headers.get('Content-Length', '0'))
        except ValueError:
            raise APIError(400, 'Некорректный Content-Length')
        if length < 1 or length > MAX_BODY:
            raise APIError(413 if length > MAX_BODY else 400, 'Некорректный размер запроса')
        if self.headers.get_content_type() != 'application/json':
            raise APIError(415, 'Ожидается application/json')
        try:
            data = json.loads(self.rfile.read(length).decode('utf-8'))
        except (ValueError, UnicodeError):
            raise APIError(400, 'Некорректный JSON')
        if not isinstance(data, dict):
            raise APIError(400, 'Ожидается объект JSON')
        return data

    def user(self, db, required=True):
        header = self.headers.get('Authorization', '')
        match = re.fullmatch(r'Bearer ([A-Za-z0-9_-]{43})', header)
        row = None
        if match:
            row = db.execute('SELECT users.id, users.name, users.email, users.photo FROM users JOIN sessions ON sessions.user_id = users.id WHERE sessions.token_hash = ? AND sessions.expires > ?', (token_hash(match.group(1)), int(time.time()))).fetchone()
        if not row and required:
            raise APIError(401, 'Требуется авторизация')
        return row

    def issue_token(self, db, user_id):
        token = secrets.token_urlsafe(32)
        db.execute('DELETE FROM sessions WHERE expires <= ?', (int(time.time()),))
        db.execute('INSERT INTO sessions VALUES (?, ?, ?)', (token_hash(token), user_id, int(time.time()) + TOKEN_TTL))
        return token

    def template(self, db, ident):
        return db.execute('SELECT t.*, u.name AS author, u.photo AS author_photo FROM templates t JOIN users u ON u.id=t.owner_id WHERE t.id=?', (ident,)).fetchone()

    @staticmethod
    def research():
        with RESEARCH_FILE.open(encoding='utf-8') as source:
            return json.load(source)

    @staticmethod
    def serialize(row):
        fields = ('id', 'title', 'category', 'technique', 'description', 'prompt', 'result', 'conversion_type', 'author', 'author_photo', 'created_at', 'updated_at')
        return {**{key: row[key] for key in fields}, 'published': bool(row['published']), 'tools': json.loads(row['tools'])}

    def request_password_reset(self, data):
        email = data.get('email')
        if not isinstance(email, str) or len(email) > 254 or not re.fullmatch(r'[^\s@]+@[^\s@]+\.[^\s@]+', email):
            raise APIError(400, 'Некорректный email')
        smtp_host = os.environ.get('PROMPTLY_SMTP_HOST')
        sender = os.environ.get('PROMPTLY_SMTP_FROM')
        if not smtp_host or not sender:
            raise APIError(503, 'Отправка писем не настроена. Обратитесь к администратору.')
        with closing(connect()) as db, db:
            user = db.execute('SELECT id FROM users WHERE email=?', (email.lower(),)).fetchone()
            if user:
                token = secrets.token_urlsafe(32)
                db.execute('INSERT OR REPLACE INTO password_resets VALUES (?, ?, ?)', (user['id'], token_hash(token), int(time.time()) + 1800))
        if user:
            link = f"{os.environ.get('PROMPTLY_PUBLIC_URL', ORIGIN).rstrip('/')}/#{urlencode({'reset': token})}"
            message = EmailMessage()
            message['Subject'] = 'Восстановление пароля Promptly'
            message['From'] = sender
            message['To'] = email.lower()
            message.set_content(f'Откройте ссылку в течение 30 минут: {link}\nЕсли вы не запрашивали смену пароля, проигнорируйте письмо.')
            try:
                with smtplib.SMTP(smtp_host, int(os.environ.get('PROMPTLY_SMTP_PORT', '587')), timeout=10) as smtp:
                    smtp.starttls(context=ssl.create_default_context())
                    username = os.environ.get('PROMPTLY_SMTP_USER')
                    if username:
                        smtp.login(username, os.environ['PROMPTLY_SMTP_PASSWORD'])
                    smtp.send_message(message)
            except (OSError, ValueError, KeyError):
                self.log_error('Password reset email delivery failed')
        return 200, {'message': 'Если аккаунт существует, на почту придёт ссылка для восстановления.'}

    def reset_password(self, db, data):
        token, password = data.get('token'), data.get('password')
        if not isinstance(token, str) or not re.fullmatch(r'[A-Za-z0-9_-]{43}', token):
            raise APIError(400, 'Ссылка восстановления недействительна или устарела')
        if not isinstance(password, str) or not 8 <= len(password) <= 128:
            raise APIError(400, 'Пароль должен содержать от 8 до 128 символов')
        db.execute('BEGIN IMMEDIATE')
        hashed = token_hash(token)
        reset = db.execute('SELECT user_id FROM password_resets WHERE token_hash=? AND expires>?', (hashed, int(time.time()))).fetchone()
        if not reset:
            raise APIError(400, 'Ссылка восстановления недействительна или устарела')
        user_id = reset['user_id']
        salt = secrets.token_bytes(16)
        db.execute('UPDATE users SET salt=?, password_hash=? WHERE id=?', (salt, password_hash(password, salt), user_id))
        db.execute('DELETE FROM password_resets WHERE user_id=?', (user_id,))
        db.execute('DELETE FROM sessions WHERE user_id=?', (user_id,))
        return 204, None

    def dispatch(self):
        path = urlsplit(self.path).path.rstrip('/') or '/'
        method = self.command
        if path == '/api/auth/password-reset' and method == 'POST':
            return self.request_password_reset(self.body())
        with closing(connect()) as db, db:
            if path == '/health' and method == 'GET':
                return 200, {'status': 'ok'}
            if path in ('/api/auth/register', '/api/auth/login') and method == 'POST':
                data = self.body()
                email, password = data.get('email'), data.get('password')
                if not isinstance(email, str) or len(email) > 254 or not re.fullmatch(r'[^\s@]+@[^\s@]+\.[^\s@]+', email):
                    raise APIError(400, 'Некорректный email')
                email = email.lower()
                if not isinstance(password, str) or not 8 <= len(password) <= 128:
                    raise APIError(400, 'Пароль должен содержать от 8 до 128 символов')
                if path.endswith('register'):
                    name = data.get('name')
                    if not isinstance(name, str) or not 1 <= len(name.strip()) <= 80:
                        raise APIError(400, 'Имя должно содержать от 1 до 80 символов')
                    salt = secrets.token_bytes(16)
                    try:
                        cursor = db.execute('INSERT INTO users (name,email,salt,password_hash) VALUES (?,?,?,?)', (name.strip(), email, salt, password_hash(password, salt)))
                    except sqlite3.IntegrityError:
                        raise APIError(409, 'Email уже зарегистрирован')
                    user = db.execute('SELECT id,name,email,photo FROM users WHERE id=?', (cursor.lastrowid,)).fetchone()
                else:
                    user = db.execute('SELECT * FROM users WHERE email=?', (email,)).fetchone()
                    salt = user['salt'] if user else b'\0' * 16
                    candidate = password_hash(password, salt)
                    if not user or not hmac.compare_digest(candidate, user['password_hash']):
                        raise APIError(401, 'Неверный email или пароль')
                token = self.issue_token(db, user['id'])
                return (201 if path.endswith('register') else 200), {'token': token, 'expires_in': TOKEN_TTL, 'user': {k: user[k] for k in ('id', 'name', 'email', 'photo')}}
            if path == '/api/auth/me' and method == 'GET':
                return 200, {'user': dict(self.user(db))}
            if path == '/api/auth/profile' and method == 'PATCH':
                user = self.user(db)
                data = self.body()
                name = data.get('name')
                if not isinstance(name, str) or not 1 <= len(name.strip()) <= 80:
                    raise APIError(400, 'Имя должно содержать от 1 до 80 символов')
                photo = data.get('photo', user['photo'])
                if photo != user['photo'] and photo != '':
                    if not isinstance(photo, str) or len(photo) > 125_000 or not photo.startswith('data:image/png;base64,'):
                        raise APIError(400, 'Загрузите фото через форму профиля')
                    try:
                        image = base64.b64decode(photo.partition(',')[2], validate=True)
                    except (binascii.Error, ValueError) as error:
                        raise APIError(400, 'Файл изображения повреждён') from error
                    png_header = b'\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR'
                    if not image.startswith(png_header) or image[16:24] != (150).to_bytes(4, 'big') * 2:
                        raise APIError(400, 'Фото должно иметь размер ровно 150×150 пикселей')
                db.execute('UPDATE users SET name=?, photo=? WHERE id=?', (name.strip(), photo, user['id']))
                updated = db.execute('SELECT id,name,email,photo FROM users WHERE id=?', (user['id'],)).fetchone()
                return 200, {'user': dict(updated)}
            if path == '/api/auth/account' and method == 'DELETE':
                db.execute('BEGIN IMMEDIATE')
                user = self.user(db)
                db.execute('DELETE FROM users WHERE id=?', (user['id'],))
                return 204, None
            if path == '/api/auth/password-reset/confirm' and method == 'POST':
                return self.reset_password(db, self.body())
            if path == '/api/auth/logout' and method == 'POST':
                self.user(db)
                db.execute('DELETE FROM sessions WHERE token_hash=?', (token_hash(self.headers['Authorization'][7:]),))
                return 204, None
            if path == '/api/templates' and method == 'GET':
                rows = db.execute('SELECT t.*, u.name AS author, u.photo AS author_photo FROM templates t JOIN users u ON u.id=t.owner_id WHERE t.published=1 ORDER BY t.created_at DESC, t.id DESC').fetchall()
                return 200, {'templates': [self.serialize(row) for row in rows]}
            if path == '/api/research' and method == 'GET':
                return 200, {'research': self.research()}
            if path == '/api/favorites' and method == 'GET':
                user = self.user(db)
                rows = db.execute('SELECT t.*, u.name AS author, u.photo AS author_photo FROM favorites f JOIN templates t ON t.id=f.template_id JOIN users u ON u.id=t.owner_id WHERE f.user_id=? AND t.published=1 ORDER BY f.created_at DESC, t.id', (user['id'],)).fetchall()
                return 200, {'templates': [self.serialize(row) for row in rows]}
            favorite = re.fullmatch(r'/api/templates/([a-f0-9]{32})/favorite', path)
            if favorite and method in ('POST', 'DELETE'):
                user = self.user(db)
                ident = favorite.group(1)
                if method == 'POST':
                    db.execute('BEGIN IMMEDIATE')
                    template = self.template(db, ident)
                    if not template or not template['published']:
                        raise APIError(404, 'Шаблон не найден')
                    if template['owner_id'] == user['id']:
                        raise APIError(400, 'В избранное можно добавить только чужой шаблон')
                    db.execute('INSERT OR IGNORE INTO favorites VALUES (?, ?, ?)', (user['id'], ident, int(time.time())))
                    return 200, {'favorite': True}
                db.execute('DELETE FROM favorites WHERE user_id=? AND template_id=?', (user['id'], ident))
                return 200, {'favorite': False}
            if path == '/api/templates/mine' and method == 'GET':
                user = self.user(db)
                rows = db.execute('SELECT t.*, u.name AS author, u.photo AS author_photo FROM templates t JOIN users u ON u.id=t.owner_id WHERE t.owner_id=? ORDER BY t.created_at DESC, t.id DESC', (user['id'],)).fetchall()
                return 200, {'templates': [self.serialize(row) for row in rows]}
            if path == '/api/templates' and method == 'POST':
                user = self.user(db)
                values = validate_template(self.body())
                ident, now = secrets.token_hex(16), int(time.time())
                db.execute('INSERT INTO templates (id,owner_id,title,category,technique,description,prompt,published,tools,conversion_type,result,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)', (ident, user['id'], *(values[k] for k in FIELDS), values['published'], values['tools'], values['conversion_type'], values['result'], now, now))
                return 201, {'template': self.serialize(self.template(db, ident))}
            match = re.fullmatch(r'/api/templates/([a-f0-9]{32})', path)
            if match:
                ident = match.group(1)
                row = self.template(db, ident)
                user = self.user(db, required=method != 'GET')
                if not row or (not row['published'] and (not user or row['owner_id'] != user['id'])):
                    raise APIError(404, 'Шаблон не найден')
                if method == 'GET':
                    return 200, {'template': self.serialize(row)}
                if row['owner_id'] != user['id']:
                    raise APIError(403, 'Недостаточно прав')
                if method == 'PATCH':
                    values = validate_template(self.body(), partial=True)
                    assignments = ', '.join(f'{key}=?' for key in values)
                    db.execute(f'UPDATE templates SET {assignments}, updated_at=? WHERE id=?', (*values.values(), int(time.time()), ident))
                    return 200, {'template': self.serialize(self.template(db, ident))}
                if method == 'DELETE':
                    db.execute('DELETE FROM templates WHERE id=?', (ident,))
                    return 204, None
            raise APIError(404, 'Маршрут не найден')

    def handle_request(self):
        try:
            status, data = self.dispatch()
            self.respond(status, data)
        except APIError as error:
            self.respond(error.status, {'error': error.message})
        except (sqlite3.Error, OSError):
            self.log_error('Database or I/O error')
            self.respond(500, {'error': 'Внутренняя ошибка сервера'})

    do_POST = do_PATCH = do_DELETE = handle_request


if __name__ == '__main__':
    init_db()
    host = os.environ.get('PROMPTLY_HOST', '127.0.0.1')
    port = int(os.environ.get('PORT', os.environ.get('PROMPTLY_PORT', '8000')))
    server = ThreadingHTTPServer ( (host, port), Handler)
    print(f'Promptly API: http://{host}:{port}', flush=True)
    server.serve_forever()
