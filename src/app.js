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
import { addComment, listComments } from './comments.js';
import {
  canCommentOnNote,
  canEditNote,
  canViewNote,
  createNote,
  deleteNote,
  getNote,
  listNotesForUser,
  updateNote,
} from './notes.js';
import {
  createMemoryEmailSink,
  createNotifier,
  listNotifications,
  markAllNotificationsRead,
  unreadNotificationCount,
} from './notifications.js';
import {
  canEditTask,
  canCommentOnTask,
  canViewTask,
  createTask,
  deleteTask,
  getTaskForUser,
  listSubjects,
  listTaskRecap,
  listTasks,
  setTaskStatus,
  updateTask,
} from './tasks.js';
import { notFoundPage, recapPage, taskDetailPage, taskFormPage, tasksPage } from './pages/tasks.js';
import { noteDetailPage, noteFormPage, notesPage, notificationsPage } from './pages/notes.js';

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

export function createServer({ db, emailSink = createMemoryEmailSink() } = {}) {
  const notifier = db
    ? createNotifier(db, emailSink)
    : { notifyClassPost() {}, notifyComment() {} };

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

        html(
          res,
          200,
          dashboardPage({
            user,
            className: classRow?.name ?? null,
            unreadNotifications: unreadNotificationCount(db, user.id),
          })
        );
        return;
      }

      if (req.method === 'GET' && url.pathname === '/tasks') {
        const user = currentUser(db, req);
        if (!user) {
          redirect(res, '/login');
          return;
        }

        const statusParam = url.searchParams.get('status') ?? 'all';
        const status = ['pending', 'done', 'all'].includes(statusParam) ? statusParam : 'all';
        const subject = String(url.searchParams.get('subject') ?? '');
        const tasks = listTasks(db, user, { status, subject });
        const subjects = listSubjects(db, user);

        html(
          res,
          200,
          tasksPage({
            user,
            tasks,
            subjects,
            filters: { status, subject },
            className: currentClassName(db, user),
            success: url.searchParams.get('success') === '1',
          })
        );
        return;
      }

      if (req.method === 'GET' && url.pathname === '/tasks/new') {
        const user = currentUser(db, req);
        if (!user) {
          redirect(res, '/login');
          return;
        }

        if (user.role === 'admin') {
          html(res, 403, forbiddenPage());
          return;
        }

        html(res, 200, taskFormPage({ user }));
        return;
      }

      if (req.method === 'GET' && url.pathname === '/tasks/recap') {
        const user = currentUser(db, req);
        if (!user) {
          redirect(res, '/login');
          return;
        }

        if (user.role === 'student') {
          html(res, 403, forbiddenPage());
          return;
        }

        html(res, 200, recapPage({ recap: listTaskRecap(db, user) }));
        return;
      }

      const taskDetailMatch = /^\/tasks\/(\d+)$/.exec(url.pathname);
      if (req.method === 'GET' && taskDetailMatch) {
        const user = currentUser(db, req);
        if (!user) {
          redirect(res, '/login');
          return;
        }

        const task = getTaskForUser(db, Number(taskDetailMatch[1]), user.id);
        if (!task || !canViewTask(user, task)) {
          html(res, 404, notFoundPage());
          return;
        }

        html(
          res,
          200,
          taskDetailPage({
            task,
            comments: listComments(db, 'task', task.id),
            canComment: canCommentOnTask(user, task),
            canEdit: canEditTask(user, task),
            canDelete: canEditTask(user, task),
            success: url.searchParams.get('success') === '1',
          })
        );
        return;
      }

      const taskCommentMatch = /^\/tasks\/(\d+)\/comments$/.exec(url.pathname);
      if (req.method === 'POST' && taskCommentMatch) {
        const user = currentUser(db, req);
        if (!user) {
          redirect(res, '/login');
          return;
        }

        const task = getTaskForUser(db, Number(taskCommentMatch[1]), user.id);
        if (!task || !canCommentOnTask(user, task)) {
          html(res, 403, forbiddenPage());
          return;
        }

        const body = new URLSearchParams(await readBody(req));
        const result = addComment(db, {
          targetType: 'task',
          targetId: task.id,
          authorId: user.id,
          body: body.get('body'),
        });

        if (!result.ok) {
          redirect(res, `/tasks/${task.id}`);
          return;
        }

        notifier.notifyComment({
          targetAuthorId: task.created_by,
          commenterId: user.id,
          targetType: 'task',
          targetId: task.id,
          title: task.title,
          commentBody: body.get('body'),
        });

        redirect(res, `/tasks/${task.id}?success=1`);
        return;
      }

      if (req.method === 'POST' && url.pathname === '/tasks') {
        const user = currentUser(db, req);
        if (!user) {
          redirect(res, '/login');
          return;
        }

        if (user.role === 'admin') {
          html(res, 403, forbiddenPage());
          return;
        }

        const body = new URLSearchParams(await readBody(req));
        const input = Object.fromEntries(body.entries());
        const result = createTask(db, user, input);

        if (!result.ok) {
          if (result.status === 403) {
            html(res, 403, forbiddenPage());
            return;
          }
          html(res, 400, taskFormPage({ user, errors: result.errors, values: result.values }));
          return;
        }

        const task = db.prepare('SELECT * FROM tasks WHERE id = ?').get(result.taskId);
        notifier.notifyClassPost({
          classId: task.class_id,
          actorId: user.id,
          type: 'task',
          title: `Tugas baru: ${task.title}`,
          body: `${task.subject} — tenggat ${task.due_at}`,
          targetType: 'task',
          targetId: task.id,
        });

        redirect(res, '/tasks?success=1');
        return;
      }

      const editMatch = /^\/tasks\/(\d+)\/edit$/.exec(url.pathname);
      if (req.method === 'GET' && editMatch) {
        const user = currentUser(db, req);
        if (!user) {
          redirect(res, '/login');
          return;
        }

        if (user.role === 'admin') {
          html(res, 403, forbiddenPage());
          return;
        }

        const task = getTaskForUser(db, Number(editMatch[1]), user.id);
        if (!task) {
          html(res, 404, notFoundPage());
          return;
        }

        if (!canEditTask(user, task)) {
          html(res, 403, forbiddenPage());
          return;
        }

        html(res, 200, taskFormPage({
          user,
          task,
          values: {
            title: task.title,
            subject: task.subject,
            due_at: task.due_at,
            description: task.description ?? '',
          },
          isEdit: true,
        }));
        return;
      }

      const updateMatch = /^\/tasks\/(\d+)\/edit$/.exec(url.pathname);
      if (updateMatch) {
        const user = currentUser(db, req);
        if (!user) {
          redirect(res, '/login');
          return;
        }

        if (user.role === 'admin') {
          html(res, 403, forbiddenPage());
          return;
        }

        const body = new URLSearchParams(await readBody(req));
        const input = Object.fromEntries(body.entries());
        const result = updateTask(db, user, Number(updateMatch[1]), input);

        if (!result.ok) {
          if (result.status === 404) {
            html(res, 404, notFoundPage());
            return;
          }
          if (result.status === 403) {
            html(res, 403, forbiddenPage());
            return;
          }
          html(res, 400, taskFormPage({
            user,
            task: { id: Number(updateMatch[1]) },
            errors: result.errors,
            values: result.values,
            isEdit: true,
          }));
          return;
        }

        redirect(res, '/tasks?success=1');
        return;
      }

      const deleteMatch = /^\/tasks\/(\d+)\/delete$/.exec(url.pathname);
      if (deleteMatch) {
        const user = currentUser(db, req);
        if (!user) {
          redirect(res, '/login');
          return;
        }

        if (user.role === 'admin') {
          html(res, 403, forbiddenPage());
          return;
        }

        const result = deleteTask(db, user, Number(deleteMatch[1]));
        if (!result.ok) {
          if (result.status === 404) {
            html(res, 404, notFoundPage());
            return;
          }
          html(res, 403, forbiddenPage());
          return;
        }

        redirect(res, '/tasks?success=1');
        return;
      }

      const statusMatch = /^\/tasks\/(\d+)\/status$/.exec(url.pathname);
      if (statusMatch) {
        const user = currentUser(db, req);
        if (!user) {
          redirect(res, '/login');
          return;
        }

        const body = new URLSearchParams(await readBody(req));
        const result = setTaskStatus(
          db,
          Number(statusMatch[1]),
          user.id,
          String(body.get('status') ?? '')
        );

        if (!result.ok) {
          if (result.status === 404) {
            html(res, 404, notFoundPage());
            return;
          }
          if (result.status === 403) {
            html(res, 403, forbiddenPage());
            return;
          }
          redirect(res, '/tasks');
          return;
        }

        redirect(res, '/tasks?success=1');
        return;
      }

      if (req.method === 'GET' && url.pathname === '/notes') {
        const user = currentUser(db, req);
        if (!user) {
          redirect(res, '/login');
          return;
        }

        html(
          res,
          200,
          notesPage({
            user,
            notes: listNotesForUser(db, user),
            className: currentClassName(db, user),
            success: url.searchParams.get('success') === '1',
          })
        );
        return;
      }

      if (req.method === 'GET' && url.pathname === '/notes/new') {
        const user = currentUser(db, req);
        if (!user) {
          redirect(res, '/login');
          return;
        }

        if (user.role === 'admin') {
          html(res, 403, forbiddenPage());
          return;
        }

        html(res, 200, noteFormPage({ user }));
        return;
      }

      if (req.method === 'POST' && url.pathname === '/notes') {
        const user = currentUser(db, req);
        if (!user) {
          redirect(res, '/login');
          return;
        }

        if (user.role === 'admin') {
          html(res, 403, forbiddenPage());
          return;
        }

        const body = new URLSearchParams(await readBody(req));
        const input = Object.fromEntries(body.entries());
        const result = createNote(db, user, input);

        if (!result.ok) {
          if (result.status === 403) {
            html(res, 403, forbiddenPage());
            return;
          }
          html(res, 400, noteFormPage({ user, errors: result.errors, values: result.values }));
          return;
        }

        const note = getNote(db, result.noteId);
        if (result.sharedToForum) {
          notifier.notifyClassPost({
            classId: user.class_id,
            actorId: user.id,
            type: 'note',
            title: `Catatan baru: ${note.title}`,
            body: note.body.slice(0, 300),
            targetType: 'note',
            targetId: note.id,
          });
        }

        redirect(res, '/notes?success=1');
        return;
      }

      const noteDetailMatch = /^\/notes\/(\d+)$/.exec(url.pathname);
      if (req.method === 'GET' && noteDetailMatch) {
        const user = currentUser(db, req);
        if (!user) {
          redirect(res, '/login');
          return;
        }

        const note = getNote(db, Number(noteDetailMatch[1]));
        if (!note) {
          html(res, 404, notFoundPage());
          return;
        }

        if (!canViewNote(user, note)) {
          html(res, 403, forbiddenPage());
          return;
        }

        html(
          res,
          200,
          noteDetailPage({
            note,
            comments: listComments(db, 'note', note.id),
            canComment: canCommentOnNote(user, note),
            canEdit: canEditNote(user, note),
            canDelete: canEditNote(user, note),
            success: url.searchParams.get('success') === '1',
          })
        );
        return;
      }

      const noteEditMatch = /^\/notes\/(\d+)\/edit$/.exec(url.pathname);
      if (req.method === 'GET' && noteEditMatch) {
        const user = currentUser(db, req);
        if (!user) {
          redirect(res, '/login');
          return;
        }

        const note = getNote(db, Number(noteEditMatch[1]));
        if (!note) {
          html(res, 404, notFoundPage());
          return;
        }

        if (!canEditNote(user, note)) {
          html(res, 403, forbiddenPage());
          return;
        }

        html(
          res,
          200,
          noteFormPage({
            user,
            note,
            values: {
              title: note.title,
              body: note.body,
              shared_to_forum: note.shared_to_forum,
            },
            isEdit: true,
          })
        );
        return;
      }

      const noteUpdateMatch = /^\/notes\/(\d+)$/.exec(url.pathname);
      if (req.method === 'POST' && noteUpdateMatch) {
        const user = currentUser(db, req);
        if (!user) {
          redirect(res, '/login');
          return;
        }

        const note = getNote(db, Number(noteUpdateMatch[1]));
        if (!note) {
          html(res, 404, notFoundPage());
          return;
        }

        if (!canEditNote(user, note)) {
          html(res, 403, forbiddenPage());
          return;
        }

        const body = new URLSearchParams(await readBody(req));
        const input = Object.fromEntries(body.entries());
        const result = updateNote(db, user, note.id, input);

        if (!result.ok) {
          if (result.status === 404) {
            html(res, 404, notFoundPage());
            return;
          }
          if (result.status === 403) {
            html(res, 403, forbiddenPage());
            return;
          }
          html(res, 400, noteFormPage({
            user,
            note,
            errors: result.errors,
            values: result.values,
            isEdit: true,
          }));
          return;
        }

        if (result.sharedChanged && result.isShared) {
          const updatedNote = getNote(db, note.id);
          notifier.notifyClassPost({
            classId: user.class_id,
            actorId: user.id,
            type: 'note',
            title: `Catatan dibagikan: ${updatedNote.title}`,
            body: updatedNote.body.slice(0, 300),
            targetType: 'note',
            targetId: updatedNote.id,
          });
        }

        redirect(res, '/notes?success=1');
        return;
      }

      const noteDeleteMatch = /^\/notes\/(\d+)\/delete$/.exec(url.pathname);
      if (req.method === 'POST' && noteDeleteMatch) {
        const user = currentUser(db, req);
        if (!user) {
          redirect(res, '/login');
          return;
        }

        const result = deleteNote(db, user, Number(noteDeleteMatch[1]));
        if (!result.ok) {
          if (result.status === 404) {
            html(res, 404, notFoundPage());
            return;
          }
          html(res, 403, forbiddenPage());
          return;
        }

        redirect(res, '/notes?success=1');
        return;
      }

      const noteCommentMatch = /^\/notes\/(\d+)\/comments$/.exec(url.pathname);
      if (req.method === 'POST' && noteCommentMatch) {
        const user = currentUser(db, req);
        if (!user) {
          redirect(res, '/login');
          return;
        }

        const note = getNote(db, Number(noteCommentMatch[1]));
        if (!note || !canCommentOnNote(user, note)) {
          html(res, 403, forbiddenPage());
          return;
        }

        const body = new URLSearchParams(await readBody(req));
        const result = addComment(db, {
          targetType: 'note',
          targetId: note.id,
          authorId: user.id,
          body: body.get('body'),
        });

        if (!result.ok) {
          redirect(res, `/notes/${note.id}`);
          return;
        }

        notifier.notifyComment({
          targetAuthorId: note.owner_id,
          commenterId: user.id,
          targetType: 'note',
          targetId: note.id,
          title: note.title,
          commentBody: body.get('body'),
        });

        redirect(res, `/notes/${note.id}?success=1`);
        return;
      }

      if (req.method === 'GET' && url.pathname === '/notifications') {
        const user = currentUser(db, req);
        if (!user) {
          redirect(res, '/login');
          return;
        }

        html(
          res,
          200,
          notificationsPage({
            notifications: listNotifications(db, user.id),
            success: url.searchParams.get('success') === '1',
          })
        );
        return;
      }

      if (req.method === 'POST' && url.pathname === '/notifications/read') {
        const user = currentUser(db, req);
        if (!user) {
          redirect(res, '/login');
          return;
        }

        markAllNotificationsRead(db, user.id);
        redirect(res, '/notifications?success=1');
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

        html(
          res,
          200,
          adminPage({
            user,
            unreadNotifications: unreadNotificationCount(db, user.id),
          })
        );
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
