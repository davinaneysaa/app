import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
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
import { dashboardPage, forbiddenPage, loginPage } from './pages/auth.js';
import { adminDashboardPage, adminClassesPage, adminClassFormPage, adminStudentsPage, adminStudentFormPage, adminTeachersPage, adminTeacherFormPage } from './pages/admin.js';
import { createClass, createStudent, createTeacher, deleteUser, getAccountWithClass, getAdminDashboard, listClasses, listStudents, listTeachers, toggleUserActive, updateClass, updateStudent, updateTeacher } from './admin.js';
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

function requireAdmin(db, req, res) {
  const user = currentUser(db, req);
  if (!user) {
    redirect(res, '/login/admin');
    return null;
  }
  if (user.role !== 'admin') {
    html(res, 403, forbiddenPage(user));
    return null;
  }
  return user;
}

function isSameOriginRequest(req) {
  const raw = req.headers.origin ?? req.headers.referer;
  if (!raw) return true;

  try {
    return new URL(raw).host === req.headers.host;
  } catch {
    return false;
  }
}

function redirect(res, location) {
  res.writeHead(303, { Location: location });
  res.end();
}

function html(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(body);
}

const publicDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');
const staticTypes = {
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
};

async function serveStatic(req, res, pathname) {
  if (req.method !== 'GET') return false;

  const filePath = path.resolve(publicDir, `.${pathname}`);
  if (!filePath.startsWith(`${publicDir}${path.sep}`)) return false;
  if (!staticTypes[path.extname(filePath)]) return false;

  try {
    const body = await readFile(filePath);
    res.writeHead(200, {
      'Content-Type': staticTypes[path.extname(filePath)],
      'Cache-Control': 'public, max-age=300',
    });
    res.end(body);
    return true;
  } catch {
    return false;
  }
}

export function createServer({ db, emailSink = createMemoryEmailSink() } = {}) {
  const notifier = db
    ? createNotifier(db, emailSink)
    : { notifyClassPost() {}, notifyComment() {} };

  return http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost');

      if (await serveStatic(req, res, url.pathname)) return;

      if (req.method === 'POST' && !isSameOriginRequest(req)) {
        html(res, 403, forbiddenPage());
        return;
      }

      if (req.method === 'GET' && url.pathname === '/health') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true }));
        return;
      }

      if (req.method === 'GET' && url.pathname === '/') {
        const user = currentUser(db, req);
        res.writeHead(303, { Location: user ? '/dashboard' : '/login' });
        res.end();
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
            pendingTasks: listTasks(db, user, { status: 'pending' }).slice(0, 3),
            recentNotes: db
              .prepare(
                `SELECT n.*, u.name AS owner_name
                 FROM notes n
                 JOIN users u ON u.id = n.owner_id
                 WHERE n.shared_to_forum = 1 OR n.owner_id = ?
                 ORDER BY n.created_at DESC, n.id DESC
                 LIMIT 3`
              )
              .all(user.id),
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
          html(res, 403, forbiddenPage(user));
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
          html(res, 403, forbiddenPage(user));
          return;
        }

        html(res, 200, recapPage({ user, recap: listTaskRecap(db, user) }));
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
          html(res, 404, notFoundPage(user));
          return;
        }

        html(
          res,
          200,
          taskDetailPage({
            user,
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
          html(res, 403, forbiddenPage(user));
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
          html(res, 403, forbiddenPage(user));
          return;
        }

        const body = new URLSearchParams(await readBody(req));
        const input = Object.fromEntries(body.entries());
        const result = createTask(db, user, input);

        if (!result.ok) {
          if (result.status === 403) {
            html(res, 403, forbiddenPage(user));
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
          html(res, 403, forbiddenPage(user));
          return;
        }

        const task = getTaskForUser(db, Number(editMatch[1]), user.id);
        if (!task) {
          html(res, 404, notFoundPage(user));
          return;
        }

        if (!canEditTask(user, task)) {
          html(res, 403, forbiddenPage(user));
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
          html(res, 403, forbiddenPage(user));
          return;
        }

        const body = new URLSearchParams(await readBody(req));
        const input = Object.fromEntries(body.entries());
        const result = updateTask(db, user, Number(updateMatch[1]), input);

        if (!result.ok) {
          if (result.status === 404) {
            html(res, 404, notFoundPage(user));
            return;
          }
          if (result.status === 403) {
            html(res, 403, forbiddenPage(user));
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
          html(res, 403, forbiddenPage(user));
          return;
        }

        const result = deleteTask(db, user, Number(deleteMatch[1]));
        if (!result.ok) {
          if (result.status === 404) {
            html(res, 404, notFoundPage(user));
            return;
          }
          html(res, 403, forbiddenPage(user));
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
            html(res, 404, notFoundPage(user));
            return;
          }
          if (result.status === 403) {
            html(res, 403, forbiddenPage(user));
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
          html(res, 403, forbiddenPage(user));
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
          html(res, 403, forbiddenPage(user));
          return;
        }

        const body = new URLSearchParams(await readBody(req));
        const input = Object.fromEntries(body.entries());
        const result = createNote(db, user, input);

        if (!result.ok) {
          if (result.status === 403) {
            html(res, 403, forbiddenPage(user));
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
          html(res, 404, notFoundPage(user));
          return;
        }

        if (!canViewNote(user, note)) {
          html(res, 403, forbiddenPage(user));
          return;
        }

        html(
          res,
          200,
          noteDetailPage({
            user,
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
          html(res, 404, notFoundPage(user));
          return;
        }

        if (!canEditNote(user, note)) {
          html(res, 403, forbiddenPage(user));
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
          html(res, 404, notFoundPage(user));
          return;
        }

        if (!canEditNote(user, note)) {
          html(res, 403, forbiddenPage(user));
          return;
        }

        const body = new URLSearchParams(await readBody(req));
        const input = Object.fromEntries(body.entries());
        const result = updateNote(db, user, note.id, input);

        if (!result.ok) {
          if (result.status === 404) {
            html(res, 404, notFoundPage(user));
            return;
          }
          if (result.status === 403) {
            html(res, 403, forbiddenPage(user));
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
            html(res, 404, notFoundPage(user));
            return;
          }
          html(res, 403, forbiddenPage(user));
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
          html(res, 403, forbiddenPage(user));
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
            user,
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
        const admin = requireAdmin(db, req, res);
        if (!admin) return;

        html(
          res,
          200,
          adminDashboardPage({
            user: admin,
            dashboard: getAdminDashboard(db),
            unreadNotifications: unreadNotificationCount(db, admin.id),
          })
        );
        return;
      }

      if (req.method === 'GET' && url.pathname === '/admin/students') {
        const admin = requireAdmin(db, req, res);
        if (!admin) return;

        html(
          res,
          200,
          adminStudentsPage({
            user: admin,
            students: listStudents(db),
            classes: listClasses(db),
            success: url.searchParams.get('success') === '1',
            error: url.searchParams.get('error') ?? '',
          })
        );
        return;
      }

      if (req.method === 'POST' && url.pathname === '/admin/students') {
        const admin = requireAdmin(db, req, res);
        if (!admin) return;

        const body = new URLSearchParams(await readBody(req));
        const result = createStudent(db, Object.fromEntries(body.entries()));

        if (result.ok) {
          redirect(res, '/admin/students?success=1');
          return;
        }

        if (result.status === 400) {
          html(
            res,
            400,
            adminStudentsPage({
              user: admin,
              students: listStudents(db),
              classes: listClasses(db),
              errors: result.errors,
              values: result.values,
            })
          );
          return;
        }

        html(res, 403, forbiddenPage(admin));
        return;
      }

      const studentEditMatch = /^\/admin\/students\/(\d+)\/edit$/.exec(url.pathname);
      if (req.method === 'GET' && studentEditMatch) {
        const admin = requireAdmin(db, req, res);
        if (!admin) return;

        const student = getAccountWithClass(db, Number(studentEditMatch[1]));
        if (!student) {
          html(res, 404, notFoundPage(admin));
          return;
        }

        html(
          res,
          200,
          adminStudentFormPage({
            user: admin,
            student,
            classes: listClasses(db),
            isEdit: true,
          })
        );
        return;
      }

      const studentUpdateMatch = /^\/admin\/students\/(\d+)$/.exec(url.pathname);
      if (req.method === 'POST' && studentUpdateMatch) {
        const admin = requireAdmin(db, req, res);
        if (!admin) return;

        const id = Number(studentUpdateMatch[1]);
        const body = new URLSearchParams(await readBody(req));
        const result = updateStudent(db, admin.id, id, Object.fromEntries(body.entries()));

        if (result.ok) {
          redirect(res, '/admin/students?success=1');
          return;
        }

        if (result.status === 400) {
          const student = getAccountWithClass(db, id);
          html(
            res,
            400,
            adminStudentFormPage({
              user: admin,
              student,
              classes: listClasses(db),
              errors: result.errors,
              values: result.values,
              isEdit: true,
            })
          );
          return;
        }

        if (result.status === 404) {
          html(res, 404, notFoundPage(admin));
          return;
        }

        html(res, 403, forbiddenPage(admin));
        return;
      }

      const studentToggleMatch = /^\/admin\/students\/(\d+)\/toggle$/.exec(url.pathname);
      if (req.method === 'POST' && studentToggleMatch) {
        const admin = requireAdmin(db, req, res);
        if (!admin) return;

        const result = toggleUserActive(db, admin.id, Number(studentToggleMatch[1]));
        if (!result.ok) {
          if (result.status === 404) {
            html(res, 404, notFoundPage(admin));
            return;
          }
          html(res, 403, forbiddenPage(admin));
          return;
        }

        redirect(res, '/admin/students?success=1');
        return;
      }

      const studentDeleteMatch = /^\/admin\/students\/(\d+)\/delete$/.exec(url.pathname);
      if (req.method === 'POST' && studentDeleteMatch) {
        const admin = requireAdmin(db, req, res);
        if (!admin) return;

        const result = deleteUser(db, admin.id, Number(studentDeleteMatch[1]));
        if (result.ok) {
          redirect(res, '/admin/students?success=1');
          return;
        }

        if (result.status === 409) {
          html(
            res,
            409,
            adminStudentsPage({
              user: admin,
              students: listStudents(db),
              classes: listClasses(db),
              error: result.error ?? 'Tidak dapat menghapus akun.',
            })
          );
          return;
        }

        if (result.status === 404) {
          html(res, 404, notFoundPage(admin));
          return;
        }

        html(res, 403, forbiddenPage(admin));
        return;
      }

      const teacherEditMatch = /^\/admin\/teachers\/(\d+)\/edit$/.exec(url.pathname);
      if (req.method === 'GET' && teacherEditMatch) {
        const admin = requireAdmin(db, req, res);
        if (!admin) return;

        const teacher = getAccountWithClass(db, Number(teacherEditMatch[1]));
        if (!teacher) {
          html(res, 404, notFoundPage(admin));
          return;
        }

        html(
          res,
          200,
          adminTeacherFormPage({
            user: admin,
            teacher,
            classes: listClasses(db),
            isEdit: true,
          })
        );
        return;
      }

      const teacherUpdateMatch = /^\/admin\/teachers\/(\d+)$/.exec(url.pathname);
      if (req.method === 'POST' && teacherUpdateMatch) {
        const admin = requireAdmin(db, req, res);
        if (!admin) return;

        const id = Number(teacherUpdateMatch[1]);
        const body = new URLSearchParams(await readBody(req));
        const result = updateTeacher(db, admin.id, id, Object.fromEntries(body.entries()));

        if (result.ok) {
          redirect(res, '/admin/teachers?success=1');
          return;
        }

        if (result.status === 400) {
          const teacher = getAccountWithClass(db, id);
          html(
            res,
            400,
            adminTeacherFormPage({
              user: admin,
              teacher,
              classes: listClasses(db),
              errors: result.errors,
              values: result.values,
              isEdit: true,
            })
          );
          return;
        }

        if (result.status === 404) {
          html(res, 404, notFoundPage(admin));
          return;
        }

        html(res, 403, forbiddenPage(admin));
        return;
      }

      if (req.method === 'GET' && url.pathname === '/admin/teachers') {
        const admin = requireAdmin(db, req, res);
        if (!admin) return;

        html(
          res,
          200,
          adminTeachersPage({
            user: admin,
            teachers: listTeachers(db),
            classes: listClasses(db),
            success: url.searchParams.get('success') === '1',
          })
        );
        return;
      }

      if (req.method === 'POST' && url.pathname === '/admin/teachers') {
        const admin = requireAdmin(db, req, res);
        if (!admin) return;

        const body = new URLSearchParams(await readBody(req));
        const result = createTeacher(db, Object.fromEntries(body.entries()));

        if (result.ok) {
          redirect(res, '/admin/teachers?success=1');
          return;
        }

        if (result.status === 400) {
          html(
            res,
            400,
            adminTeachersPage({
              user: admin,
              teachers: listTeachers(db),
              classes: listClasses(db),
              errors: result.errors,
              values: result.values,
            })
          );
          return;
        }

        html(res, 403, forbiddenPage(admin));
        return;
      }

      const teacherToggleMatch = /^\/admin\/teachers\/(\d+)\/toggle$/.exec(url.pathname);
      if (req.method === 'POST' && teacherToggleMatch) {
        const admin = requireAdmin(db, req, res);
        if (!admin) return;

        const result = toggleUserActive(db, admin.id, Number(teacherToggleMatch[1]));
        if (!result.ok) {
          if (result.status === 404) {
            html(res, 404, notFoundPage(admin));
            return;
          }
          html(res, 403, forbiddenPage(admin));
          return;
        }

        redirect(res, '/admin/teachers?success=1');
        return;
      }

      const teacherDeleteMatch = /^\/admin\/teachers\/(\d+)\/delete$/.exec(url.pathname);
      if (req.method === 'POST' && teacherDeleteMatch) {
        const admin = requireAdmin(db, req, res);
        if (!admin) return;

        const result = deleteUser(db, admin.id, Number(teacherDeleteMatch[1]));
        if (result.ok) {
          redirect(res, '/admin/teachers?success=1');
          return;
        }

        if (result.status === 409) {
          html(
            res,
            409,
            adminTeachersPage({
              user: admin,
              teachers: listTeachers(db),
              classes: listClasses(db),
              error: result.error ?? 'Tidak dapat menghapus akun.',
            })
          );
          return;
        }

        if (result.status === 404) {
          html(res, 404, notFoundPage(admin));
          return;
        }

        html(res, 403, forbiddenPage(admin));
        return;
      }

      if (req.method === 'GET' && url.pathname === '/admin/classes') {
        const admin = requireAdmin(db, req, res);
        if (!admin) return;

        html(
          res,
          200,
          adminClassesPage({
            user: admin,
            classes: listClasses(db),
            success: url.searchParams.get('success') === '1',
          })
        );
        return;
      }

      if (req.method === 'POST' && url.pathname === '/admin/classes') {
        const admin = requireAdmin(db, req, res);
        if (!admin) return;

        const body = new URLSearchParams(await readBody(req));
        const result = createClass(db, Object.fromEntries(body.entries()));

        if (result.ok) {
          redirect(res, '/admin/classes?success=1');
          return;
        }

        if (result.status === 400) {
          html(
            res,
            400,
            adminClassesPage({
              user: admin,
              classes: listClasses(db),
              errors: result.errors,
              values: result.values,
            })
          );
          return;
        }

        html(res, 403, forbiddenPage(admin));
        return;
      }

      const classEditMatch = /^\/admin\/classes\/(\d+)\/edit$/.exec(url.pathname);
      if (req.method === 'GET' && classEditMatch) {
        const admin = requireAdmin(db, req, res);
        if (!admin) return;

        const classRow = listClasses(db).find((row) => row.id === Number(classEditMatch[1]));
        if (!classRow) {
          html(res, 404, notFoundPage(admin));
          return;
        }

        html(
          res,
          200,
          adminClassFormPage({ user: admin, classRow, isEdit: true })
        );
        return;
      }

      const classUpdateMatch = /^\/admin\/classes\/(\d+)$/.exec(url.pathname);
      if (req.method === 'POST' && classUpdateMatch) {
        const admin = requireAdmin(db, req, res);
        if (!admin) return;

        const id = Number(classUpdateMatch[1]);
        const body = new URLSearchParams(await readBody(req));
        const result = updateClass(db, id, Object.fromEntries(body.entries()));

        if (result.ok) {
          redirect(res, '/admin/classes?success=1');
          return;
        }

        if (result.status === 400) {
          const classRow = listClasses(db).find((row) => row.id === id);
          html(
            res,
            400,
            adminClassFormPage({
              user: admin,
              classRow,
              errors: result.errors,
              values: result.values,
              isEdit: true,
            })
          );
          return;
        }

        if (result.status === 404) {
          html(res, 404, notFoundPage(admin));
          return;
        }

        html(res, 403, forbiddenPage(admin));
        return;
      }

      res.writeHead(404, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Not found' }));
    } catch (error) {
      console.error('Request failed:', req.method, req.url, error);
      if (!res.headersSent) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
      }
      res.end(JSON.stringify({ error: 'Internal server error' }));
    }
  });
}
