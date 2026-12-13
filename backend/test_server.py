import http.client
import json
import os
import tempfile
import threading
import unittest
from contextlib import closing
from http.server import ThreadingHTTPServer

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
