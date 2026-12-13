import http.client
import json
import os
import tempfile
import threading
import unittest
from contextlib import closing
from http.server import ThreadingHTTPServer
from unittest.mock import patch
from urllib.parse import parse_qs, urlsplit

import server


class APITest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        server.DB = os.path.join(cls.tmp.name, 'test.sqlite3')
        server.init_db()
        cls.httpd = ThreadingHTTPServer(('127.0.0.1', 0), server.Handler)
        cls.thread = threading.Thread(target=cls.httpd.serve_forever, daemon=True)
        cls.thread.start()

    @classmethod
    def tearDownClass(cls):
        cls.httpd.shutdown()
        cls.httpd.server_close()
        cls.thread.join()
        cls.tmp.cleanup()

    def request(self, method, path, data=None, token=None):
        conn = http.client.HTTPConnection('127.0.0.1', self.httpd.server_port)
        headers = {}
        if data is not None:
            data = json.dumps(data).encode()
            headers['Content-Type'] = 'application/json'
        if token:
            headers['Authorization'] = 'Bearer ' + token
        conn.request(method, path, data, headers)
        response = conn.getresponse()
        body = response.read()
        conn.close()
        return response.status, json.loads(body) if body else None

    def test_password_reset_revokes_sessions_and_can_only_be_used_once(self):
        email = 'reset@example.com'
        old_password = 'password1'
        status, result = self.request('POST', '/api/auth/register', {'name': 'Reset', 'email': email, 'password': old_password})
        self.assertEqual(status, 201)
        session = result['token']
        settings = {'PROMPTLY_SMTP_HOST': 'smtp.example.com', 'PROMPTLY_SMTP_FROM': 'sender@example.com',
                    'PROMPTLY_SMTP_USER': '', 'PROMPTLY_PUBLIC_URL': 'https://example.com'}
        with patch.dict(os.environ, settings), patch.object(server.smtplib, 'SMTP') as smtp:
            status, message = self.request('POST', '/api/auth/password-reset', {'email': email})
            self.assertEqual(status, 200)
            self.assertEqual(self.request('POST', '/api/auth/password-reset', {'email': 'missing@example.com'}), (200, message))
            send = smtp.return_value.__enter__.return_value.send_message
            send.assert_called_once()
            link = send.call_args.args[0].get_content().splitlines()[0].split()[-1]
            token = parse_qs(urlsplit(link).fragment)['reset'][0]
        body = {'token': token, 'password': 'new-password'}
        self.assertEqual(self.request('POST', '/api/auth/password-reset/confirm', body)[0], 204)
        self.assertEqual(self.request('POST', '/api/auth/password-reset/confirm', body)[0], 400)
        self.assertEqual(self.request('GET', '/api/auth/me', token=session)[0], 401)
        self.assertEqual(self.request('POST', '/api/auth/login', {'email': email, 'password': old_password})[0], 401)
        self.assertEqual(self.request('POST', '/api/auth/login', {'email': email, 'password': body['password']})[0], 200)

    def test_complete_flow(self):
        status, result = self.request('POST', '/api/auth/register', {'name': 'Alice', 'email': 'alice@example.com', 'password': 'password1'})
        self.assertEqual(status, 201)
        alice = result['token']
        self.assertEqual(self.request('POST', '/api/auth/register', {'name': 'Alice', 'email': 'ALICE@example.com', 'password': 'password1'})[0], 409)
        self.assertEqual(self.request('POST', '/api/auth/login', {'email': 'alice@example.com', 'password': 'incorrect'})[0], 401)
        status, result = self.request('POST', '/api/auth/register', {'name': 'Bob', 'email': 'bob@example.com', 'password': 'password2'})
        self.assertEqual(status, 201)
        bob = result['token']
        draft = {'title': 'Test', 'category': 'Работа', 'technique': 'Role', 'description': 'Описание', 'prompt': 'Привет'}
        self.assertEqual(self.request('POST', '/api/templates', {**draft, 'unknown': 1}, alice)[0], 400)
        self.assertEqual(self.request('POST', '/api/templates', {**draft, 'published': 1}, alice)[0], 400)
        status, result = self.request('POST', '/api/templates', draft, alice)
        self.assertEqual(status, 201)
        ident = result['template']['id']
        path = '/api/templates/' + ident
        self.assertEqual(self.request('GET', path)[0], 404)
        self.assertEqual(self.request('GET', path, token=bob)[0], 404)
        self.assertEqual(self.request('PATCH', path, {'title': 'stolen'}, bob)[0], 404)
        self.assertEqual(len(self.request('GET', '/api/templates/mine', token=alice)[1]['templates']), 1)
        self.assertEqual(self.request('PATCH', path, {'published': True}, alice)[0], 200)
        self.assertEqual(self.request('GET', path)[0], 200)
        self.assertEqual(self.request('POST', path + '/favorite', token=bob)[0], 200)
        self.assertEqual(self.request('PATCH', path, {'published': False}, alice)[0], 200)
        self.assertEqual(self.request('GET', '/api/favorites', token=bob)[1]['templates'], [])
        self.assertEqual(self.request('PATCH', path, {'published': True}, alice)[0], 200)
        self.assertTrue(any(item['id'] == ident for item in self.request('GET', '/api/templates')[1]['templates']))
        self.assertEqual(self.request('DELETE', path, token=bob)[0], 403)
        self.assertEqual(self.request('PATCH', path, {}, alice)[0], 400)
        self.assertEqual(self.request('DELETE', path, token=alice)[0], 204)
        self.assertEqual(self.request('POST', '/api/auth/logout', token=alice)[0], 204)
        self.assertEqual(self.request('GET', '/api/auth/me', token=alice)[0], 401)
        status, result = self.request('POST', '/api/auth/login', {'email': 'alice@example.com', 'password': 'password1'})
        self.assertEqual(status, 200)
        self.assertEqual(self.request('GET', '/api/auth/me', token=result['token'])[0], 200)
        with closing(server.connect()) as db:
            row = db.execute('SELECT password_hash, salt FROM users WHERE email=?', ('alice@example.com',)).fetchone()
            self.assertNotIn(b'password1', bytes(row['password_hash']))
            self.assertNotIn(result['token'], str(db.execute('SELECT token_hash FROM sessions').fetchall()))


if __name__ == '__main__':
    unittest.main()
