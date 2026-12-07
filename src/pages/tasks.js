import { escapeHtml, layout } from '../html.js';
import { canChangeTaskStatus, canEditTask } from '../tasks.js';
import { commentsSection } from './comments.js';

function statusLabel(status) {
  return status === 'done' ? 'Selesai' : 'Belum';
}

function formatDue(value) {
  return String(value).replace('T', ' ');
}

export function tasksPage({
  user,
  tasks = [],
  subjects = [],
  filters = {},
  className = null,
  success = false,
}) {
  const status = filters.status ?? 'all';
  const subject = filters.subject ?? '';
  const canCreate = user.role !== 'admin';

  const cards = tasks
    .map((task) => {
      const editable = canEditTask(user, task);
      const canStatus = canChangeTaskStatus(user, task);
      const nextStatus = task.my_status === 'done' ? 'pending' : 'done';
      const actionLabel = task.my_status === 'done' ? 'Belum selesai' : 'Selesai';

      return `<article class="task">
        <div class="task-body">
          <h3><a href="/tasks/${task.id}">${escapeHtml(task.title)}</a></h3>
          <p>${escapeHtml(task.subject)} · Tenggat: ${escapeHtml(formatDue(task.due_at))}</p>
          <p class="hint">Oleh: ${escapeHtml(task.created_by_name)}${user.role === 'student' ? ` · Status Anda: <strong>${escapeHtml(statusLabel(task.my_status))}</strong>` : ''}</p>
        </div>
        <div class="task-actions">
          ${canStatus ? `<form method="post" action="/tasks/${task.id}/status"><input type="hidden" name="status" value="${nextStatus}"><button>${actionLabel}</button></form>` : ''}
          ${editable ? `<a href="/tasks/${task.id}/edit">Ubah</a> <form method="post" action="/tasks/${task.id}/delete" onsubmit="return confirm('Hapus tugas?')"><button>Hapus</button></form>` : ''}
        </div>
      </article>`;
    })
    .join('');

  return layout(
    'Tugas Kelas',
    `<style>
      .task { border: 1px solid #d9e2ec; border-radius: 8px; padding: 12px; margin: 12px 0; display: flex; justify-content: space-between; gap: 12px; align-items: flex-start; }
      .task h3 { margin: 0 0 4px; }
      .task-body { flex: 1; }
      .task-actions { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; justify-content: flex-end; }
      .filters { display: flex; gap: 12px; flex-wrap: wrap; align-items: end; margin: 16px 0; }
      .filters label { font-weight: 600; }
      .filters select, .filters button { padding: 6px; }
      .success { color: #0b6b3a; }
    </style>
    <h1>Tugas Kelas</h1>
    ${success ? '<p class="success">Tugas berhasil disimpan.</p>' : ''}
    <p>${escapeHtml(className ?? 'Semua kelas')}</p>
    ${canCreate ? '<p><a class="button" href="/tasks/new">Buat tugas</a></p>' : '<p class="hint">Anda hanya dapat membaca tugas.</p>'}
    ${user.role === 'teacher' || user.role === 'admin' ? '<p><a href="/tasks/recap">Rekap tugas</a></p>' : ''}

    <form method="get" action="/tasks" class="filters">
      <label>Status
        <select name="status">
          <option value="all" ${status === 'all' ? 'selected' : ''}>Semua</option>
          <option value="pending" ${status === 'pending' ? 'selected' : ''}>Belum</option>
          <option value="done" ${status === 'done' ? 'selected' : ''}>Selesai</option>
        </select>
      </label>
      <label>Mata pelajaran
        <select name="subject">
          <option value="">Semua</option>
          ${subjects.map((item) => `<option value="${escapeHtml(item)}" ${item === subject ? 'selected' : ''}>${escapeHtml(item)}</option>`).join('')}
        </select>
      </label>
      <button type="submit">Filter</button>
      <a href="/tasks">Reset</a>
    </form>

    ${cards
      ? cards
      : `<div class="empty-state">
          <div class="lottie-frame" data-lottie="/animations/empty-tasks.json"></div>
          <h3>Belum ada tugas</h3>
          <p>Buat tugas pertama atau ubah filter untuk melihat data lain.</p>
          <p><a class="button button--small" href="/tasks/new">Buat tugas</a></p>
        </div>`
    }
  `,
    { user }
  );
}

export function taskFormPage({ user, task = null, errors = {}, values = {}, isEdit = false }) {
  const title = values.title ?? task?.title ?? '';
  const subject = values.subject ?? task?.subject ?? '';
  const dueAt = values.due_at ?? values.dueAt ?? task?.due_at ?? '';
  const description = values.description ?? task?.description ?? '';
  const action = isEdit ? `/tasks/${task.id}/edit` : '/tasks';

  return layout(
    isEdit ? 'Ubah tugas' : 'Buat tugas',
    `<style>
      textarea { width: 100%; padding: 8px; box-sizing: border-box; font: inherit; }
    </style>
    <h1>${isEdit ? 'Ubah tugas' : 'Buat tugas'}</h1>
    <form method="post" action="${action}" class="form-card">
      <label for="title">Judul</label>
      <input id="title" name="title" value="${escapeHtml(title)}">
      ${errors.title ? `<p class="error">${escapeHtml(errors.title)}</p>` : ''}

      <label for="subject">Mata pelajaran</label>
      <input id="subject" name="subject" value="${escapeHtml(subject)}">
      ${errors.subject ? `<p class="error">${escapeHtml(errors.subject)}</p>` : ''}

      <label for="due_at">Tenggat</label>
      <input id="due_at" name="due_at" type="datetime-local" value="${escapeHtml(dueAt)}">
      ${errors.due_at ? `<p class="error">${escapeHtml(errors.due_at)}</p>` : ''}

      <label for="description">Deskripsi (opsional)</label>
      <textarea id="description" name="description" rows="4">${escapeHtml(description)}</textarea>
      ${errors.description ? `<p class="error">${escapeHtml(errors.description)}</p>` : ''}

      <button type="submit">${isEdit ? 'Perbarui tugas' : 'Simpan tugas'}</button>
    </form>
    <p><a href="/tasks">Batal</a></p>`,
    { user }
  );
}

export function taskDetailPage({
  user,
  task,
  comments = [],
  canComment = false,
  canEdit = false,
  canDelete = false,
  success = false,
}) {
  return layout(
    task.title,
    `<style>
      .task-detail { border: 1px solid #d9e2ec; border-radius: 8px; padding: 16px; margin: 16px 0; }
      .task-detail h1 { margin-top: 0; }
      .task-meta { color: #52606d; }
      .task-description { white-space: pre-wrap; margin: 16px 0; }
      .task-actions { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; margin: 16px 0; }
      .comments { border-top: 1px solid #d9e2ec; margin-top: 24px; padding-top: 16px; }
      .comment { border: 1px solid #e5e7eb; border-radius: 6px; padding: 8px; margin: 8px 0; }
      .comment p { margin: 4px 0; }
      textarea { width: 100%; padding: 8px; box-sizing: border-box; font: inherit; }
      .success { color: #0b6b3a; }
    </style>
    <div class="task-detail">
      <h1>${escapeHtml(task.title)}</h1>
      <p class="task-meta">${escapeHtml(task.subject)} · Tenggat: ${escapeHtml(formatDue(task.due_at))} · Oleh: ${escapeHtml(task.created_by_name)}</p>
      ${task.description ? `<div class="task-description">${escapeHtml(task.description).replace(/\n/g, '<br>')}</div>` : ''}
      ${canEdit || canDelete ? `<div class="task-actions">
        ${canEdit ? `<a href="/tasks/${task.id}/edit">Ubah</a>` : ''}
        ${canDelete ? `<form method="post" action="/tasks/${task.id}/delete" onsubmit="return confirm('Hapus tugas?')"><button>Hapus</button></form>` : ''}
      </div>` : ''}
    </div>
    ${commentsSection({
      comments,
      canComment,
      formAction: `/tasks/${task.id}/comments`,
      success,
    })}
    <p><a href="/tasks">Kembali ke tugas</a></p>`,
    { user }
  );
}

export function notFoundPage(user = null) {
  return layout(
    'Tugas tidak ditemukan',
    `<div class="error-page">
      <h1>Tugas tidak ditemukan</h1>
      <p>Tugas yang Anda cari tidak ada atau tidak dapat diakses.</p>
      <p><a class="button" href="/tasks">Kembali ke tugas</a></p>
    </div>`,
    { user, variant: 'error' }
  );
}

export function recapPage({ user, recap = [] }) {
  return layout(
    'Rekap tugas',
    `<style>
      .recap-task { border: 1px solid #d9e2ec; border-radius: 8px; padding: 12px; margin: 12px 0; }
      .recap-task h2 { margin: 0 0 4px; }
      .recap-task table { width: 100%; border-collapse: collapse; margin-top: 8px; }
      .recap-task th, .recap-task td { text-align: left; padding: 6px; border-bottom: 1px solid #e5e7eb; }
    </style>
    <h1>Rekap tugas</h1>
    <p>Status pengumpulan per siswa. Tanpa skor atau nilai.</p>
    ${recap.length ? recap.map((task) => `<section class="recap-task">
        <h2>${escapeHtml(task.title)}</h2>
        <p>${escapeHtml(task.subject)} · Tenggat: ${escapeHtml(formatDue(task.due_at))} · Oleh: ${escapeHtml(task.created_by_name)}</p>
        <table>
          <thead><tr><th>Siswa</th><th>Status</th></tr></thead>
          <tbody>
            ${task.students.length
              ? task.students.map((student) => `<tr><td>${escapeHtml(student.name)}</td><td>${statusLabel(student.status)}</td></tr>`).join('')
              : '<tr><td colspan="2">Belum ada siswa.</td></tr>'}
          </tbody>
        </table>
      </section>`).join('') : '<p>Belum ada tugas.</p>'}
    <p><a href="/tasks">Kembali ke tugas</a></p>`,
    { user, wide: true }
  );
}
