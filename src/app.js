import http from 'node:http';
import { registerPage } from './html.js';
import { registerStudent } from './registration.js';
import { loginWithIdentifier } from './auth/login.js';
import {
  clearSessionCookie,
  destroySession,
  getSessionId,
  getSessionUser,
  sessionCookie,
} from './auth/session.js';
import { adminPage, dashboardPage, forbiddenPage, loginPage } from './pages/auth.js';
import { profilePage } from './pages/profile.js';
import { updateProfile } from './profile.js';

function readBody(req, limit = 1_000_000) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
      if (body.length > limit) {
        req.destroy();
        reject(new Error('Body too large'));
      }
    });
    req.on('end', () => resolve(body));
    req.on('error', reject);
  });
}

function currentUser(db, req) {
  const sessionId = getSessionId(req);
  return sessionId ? getSessionUser(db, sessionId) : null;
}

function currentClass(db, user) {
  if (user.role === 'admin' || !user.class_id) return { code: '', name: null };

  return (
    db.prepare('SELECT code, name FROM classes WHERE id = ?').get(user.class_id) ?? {
      code: '',
      name: null,
    }
  );
}

function currentClassName(db, user) {
  return currentClass(db, user).name;
}

function redirect(res, location) {
  res.writeHead(303, { Location: location });
  res.end();
}

function html(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(body);
}

export function createServer({ db } = {}) {
  return http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost');

      if (req.method === 'GET' && url.pathname === '/health') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true }));
        return;
      }

      if (req.method === 'GET' && url.pathname === '/register') {
        const success = url.searchParams.get('success') === '1';
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(registerPage({ success }));
        return;
      }

      if (req.method === 'POST' && url.pathname === '/register') {
        const body = new URLSearchParams(await readBody(req));
        const input = Object.fromEntries(body.entries());
        const result = registerStudent(db, input);

        if (result.ok) {
          res.writeHead(303, { Location: '/register?success=1' });
          res.end();
          return;
        }

        res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(registerPage({ errors: result.errors, values: result.values }));
        return;
      }

      if (req.method === 'GET' && url.pathname === '/login') {
        const user = currentUser(db, req);
        if (user) {
          redirect(res, user.role === 'admin' ? '/admin' : '/dashboard');
          return;
        }
        html(res, 200, loginPage({ mode: 'student' }));
        return;
      }

      if (req.method === 'POST' && url.pathname === '/login') {
        const body = new URLSearchParams(await readBody(req));
        const identifier = String(body.get('identifier') ?? '').trim();
        const password = String(body.get('password') ?? '');
        const result = loginWithIdentifier(db, { identifier, password, role: 'student' });

        if (!result.ok) {
          html(res, 400, loginPage({ error: result.error, identifier, mode: 'student' }));
          return;
        }

        res.setHeader('Set-Cookie', sessionCookie(result.token));
        redirect(res, '/dashboard');
        return;
      }

      if (req.method === 'GET' && url.pathname === '/login/admin') {
        const user = currentUser(db, req);
        if (user) {
          redirect(res, user.role === 'admin' ? '/admin' : '/dashboard');
          return;
        }
        html(res, 200, loginPage({ mode: 'admin' }));
        return;
      }

      if (req.method === 'POST' && url.pathname === '/login/admin') {
        const body = new URLSearchParams(await readBody(req));
        const identifier = String(body.get('identifier') ?? '').trim();
        const password = String(body.get('password') ?? '');
        const result = loginWithIdentifier(db, { identifier, password, role: 'admin' });

        if (!result.ok) {
          html(res, 400, loginPage({ error: result.error, identifier, mode: 'admin' }));
          return;
        }

        res.setHeader('Set-Cookie', sessionCookie(result.token));
        redirect(res, '/admin');
        return;
      }

      if (req.method === 'GET' && url.pathname === '/login/guru') {
        const user = currentUser(db, req);
        if (user) {
          redirect(res, user.role === 'admin' ? '/admin' : '/dashboard');
          return;
        }
        html(res, 200, loginPage({ mode: 'teacher' }));
        return;
      }

      if (req.method === 'POST' && url.pathname === '/login/guru') {
        const body = new URLSearchParams(await readBody(req));
        const identifier = String(body.get('identifier') ?? '').trim();
        const password = String(body.get('password') ?? '');
        const result = loginWithIdentifier(db, { identifier, password, role: 'teacher' });

        if (!result.ok) {
          html(res, 400, loginPage({ error: result.error, identifier, mode: 'teacher' }));
          return;
        }

        res.setHeader('Set-Cookie', sessionCookie(result.token));
        redirect(res, '/dashboard');
        return;
      }

      if (req.method === 'POST' && url.pathname === '/logout') {
        destroySession(db, getSessionId(req));
        res.setHeader('Set-Cookie', clearSessionCookie());
        redirect(res, '/login');
        return;
      }

      if (req.method === 'GET' && url.pathname === '/dashboard') {
        const user = currentUser(db, req);
        if (!user) {
          redirect(res, '/login');
          return;
        }

        if (user.role === 'admin') {
          redirect(res, '/admin');
          return;
        }

        const classRow = user.class_id
          ? db.prepare('SELECT name FROM classes WHERE id = ?').get(user.class_id)
          : null;

        html(res, 200, dashboardPage({ user, className: classRow?.name ?? null }));
        return;
      }

      if (req.method === 'GET' && url.pathname === '/profile') {
        const user = currentUser(db, req);
        if (!user) {
          redirect(res, '/login');
          return;
        }

        const classInfo = currentClass(db, user);
        const values =
          user.role === 'admin'
            ? { name: user.name, username: user.username }
            : {
                name: user.name,
                identifier: user.nis,
                email: user.email,
                classCode: classInfo.code,
              };

        html(
          res,
          200,
          profilePage({
            user,
            values,
            className: classInfo.name,
            success: url.searchParams.get('success') === '1',
          })
        );
        return;
      }

      if (req.method === 'POST' && url.pathname === '/profile') {
        const user = currentUser(db, req);
        if (!user) {
          redirect(res, '/login');
          return;
        }

        const body = new URLSearchParams(await readBody(req));
        const input = Object.fromEntries(body.entries());
        const result = updateProfile(db, user, input);

        if (!result.ok) {
          html(
            res,
            400,
            profilePage({
              user,
              errors: result.errors,
              values: result.values,
              className: currentClassName(db, user),
            })
          );
          return;
        }

        redirect(res, '/profile?success=1');
        return;
      }

      if (req.method === 'GET' && url.pathname === '/admin') {
        const user = currentUser(db, req);
        if (!user) {
          redirect(res, '/login/admin');
          return;
        }

        if (user.role !== 'admin') {
          html(res, 403, forbiddenPage());
          return;
        }

        html(res, 200, adminPage({ user }));
        return;
      }

      res.writeHead(404, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Not found' }));
    } catch (error) {
      if (!res.headersSent) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
      }
      res.end(JSON.stringify({ error: 'Internal server error' }));
    }
  });
}
