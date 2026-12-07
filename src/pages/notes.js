import { escapeHtml, layout } from '../html.js';
import { commentsSection } from './comments.js';

function noteRoleBadge(note) {
  return note.owner_role === 'teacher' ? 'Catatan guru' : 'Catatan siswa';
}

function previewBody(body) {
  return String(body ?? '').replace(/\s+/g, ' ').trim().slice(0, 180);
}

export function notesPage({ user, notes = [], className = null, success = false }) {
  const canCreate = user.role !== 'admin';

  return layout(
    'Catatan & Forum',
    `<style>
      .note { border: 1px solid #d9e2ec; border-radius: 8px; padding: 12px; margin: 12px 0; display: flex; justify-content: space-between; gap: 12px; align-items: flex-start; }
      .note-teacher { border-left: 5px solid #2563eb; }
      .note-student { border-left: 5px solid #64748b; }
      .note h3 { margin: 0 0 4px; }
      .note-body { flex: 1; }
      .note-actions { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; justify-content: flex-end; }
      .note-meta { color: #52606d; font-size: 0.9rem; }
      .badge { display: inline-block; border: 1px solid #cbd5e1; border-radius: 999px; padding: 1px 8px; font-size: 0.8rem; margin-right: 6px; }
      .success { color: #0b6b3a; }
    </style>
    <h1>Catatan &amp; Forum</h1>
    ${success ? '<p class="success">Catatan berhasil disimpan.</p>' : ''}
    <p>${escapeHtml(className ?? 'Semua kelas')}</p>
    ${canCreate ? '<p><a class="button" href="/notes/new">Buat catatan</a></p>' : '<p class="hint">Anda hanya dapat membaca catatan forum.</p>'}

    ${notes.length
      ? notes
          .map(
            (note) => `<article class="note ${note.owner_role === 'teacher' ? 'note-teacher' : 'note-student'}">
              <div class="note-body">
                <h3><a href="/notes/${note.id}">${escapeHtml(note.title)}</a></h3>
                <p>${escapeHtml(previewBody(note.body))}${String(note.body ?? '').length > 180 ? '…' : ''}</p>
                <p class="note-meta">
                  <span class="badge ${note.owner_role === 'teacher' ? 'badge--primary' : ''}">${escapeHtml(noteRoleBadge(note))}</span>
                  ${note.shared_to_forum ? '<span class="badge badge--success">Untuk forum</span>' : '<span class="badge">Pribadi</span>'}
                  ${note.owner_id === user.id ? '<span class="badge">Milik Anda</span>' : ''}
                  Oleh: ${escapeHtml(note.owner_name)}
                </p>
              </div>
              <div class="note-actions"><a class="button button--secondary button--small" href="/notes/${note.id}">Buka</a></div>
            </article>`
          )
          .join('')
      : `<div class="empty-state">
          <div class="lottie-frame" data-lottie="/animations/empty-notes.json"></div>
          <h3>Belum ada catatan</h3>
          <p>Buat catatan pribadi atau bagikan pertama Anda ke forum kelas.</p>
          <p><a class="button button--small" href="/notes/new">Buat catatan</a></p>
        </div>`
    }
  `,
    { user }
  );
}

export function noteFormPage({ user, note = null, errors = {}, values = {}, isEdit = false }) {
  const title = values.title ?? note?.title ?? '';
  const body = values.body ?? note?.body ?? '';
  const shared = values.shared_to_forum ?? note?.shared_to_forum ?? 0;
  const forcedShared = user.role === 'teacher';
  const action = isEdit ? `/notes/${note.id}` : '/notes';

  return layout(
    isEdit ? 'Ubah catatan' : 'Buat catatan',
    `<style>
      input[type="checkbox"] { width: auto; }
      textarea { width: 100%; padding: 8px; box-sizing: border-box; font: inherit; }
    </style>
    <h1>${isEdit ? 'Ubah catatan' : 'Buat catatan'}</h1>
    <form method="post" action="${action}" class="form-card">
      <label for="title">Judul</label>
      <input id="title" name="title" value="${escapeHtml(title)}">
      ${errors.title ? `<p class="error">${escapeHtml(errors.title)}</p>` : ''}

      <label for="body">Isi catatan</label>
      <textarea id="body" name="body" rows="8">${escapeHtml(body)}</textarea>
      ${errors.body ? `<p class="error">${escapeHtml(errors.body)}</p>` : ''}

      ${
        forcedShared
          ? '<input type="hidden" name="shared_to_forum" value="1"><p class="hint">Catatan guru selalu terlihat forum kelas.</p>'
          : `<label><input type="checkbox" name="shared_to_forum" value="1" ${shared ? 'checked' : ''}> Bagikan ke forum kelas</label>
             <p class="hint">Catatan pribadi hanya terlihat oleh Anda.</p>`
      }

      <button type="submit">${isEdit ? 'Perbarui catatan' : 'Simpan catatan'}</button>
    </form>
    <p><a href="/notes">Batal</a></p>`,
    { user }
  );
}

export function noteDetailPage({
  user,
  note,
  comments = [],
  canComment = false,
  canEdit = false,
  canDelete = false,
  success = false,
}) {
  return layout(
    note.title,
    `<style>
      .note-detail { border: 1px solid #d9e2ec; border-radius: 8px; padding: 16px; margin: 16px 0; }
      .note-detail h1 { margin-top: 0; }
      .note-meta { color: #52606d; font-size: 0.9rem; }
      .note-body { white-space: pre-wrap; margin: 16px 0; }
      .note-actions { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; margin: 16px 0; }
      .comments { border-top: 1px solid #d9e2ec; margin-top: 24px; padding-top: 16px; }
      .comment { border: 1px solid #e5e7eb; border-radius: 6px; padding: 8px; margin: 8px 0; }
      .comment p { margin: 4px 0; }
      textarea { width: 100%; padding: 8px; box-sizing: border-box; font: inherit; }
      input[type="checkbox"] { width: auto; }
      .success { color: #0b6b3a; }
    </style>
    <div class="note-detail">
      <h1>${escapeHtml(note.title)}</h1>
      <p class="note-meta">
        ${escapeHtml(note.owner_role === 'teacher' ? 'Catatan guru' : 'Catatan siswa')}
        · Oleh: ${escapeHtml(note.owner_name)}
        · ${note.shared_to_forum ? 'Untuk forum' : 'Pribadi'}
      </p>
      <div class="note-body">${escapeHtml(note.body).replace(/\n/g, '<br>')}</div>
      ${canEdit || canDelete ? `<div class="note-actions">
        ${canEdit ? `<a href="/notes/${note.id}/edit">Ubah</a>` : ''}
        ${canDelete ? `<form method="post" action="/notes/${note.id}/delete" onsubmit="return confirm('Hapus catatan?')"><button>Hapus</button></form>` : ''}
      </div>` : ''}
    </div>
    ${commentsSection({
      comments,
      canComment,
      formAction: `/notes/${note.id}/comments`,
      success,
    })}
    <p><a href="/notes">Kembali ke catatan</a></p>`,
    { user }
  );
}

export function notificationsPage({ user, notifications = [], success = false }) {
  return layout(
    'Notifikasi',
    `<style>
      .notification { border: 1px solid #d9e2ec; border-radius: 8px; padding: 12px; margin: 12px 0; }
      .notification.unread { border-left: 5px solid #2563eb; }
      .notification.read { opacity: 0.75; }
      .notification p { margin: 4px 0; }
      .success { color: #0b6b3a; }
    </style>
    <h1>Notifikasi</h1>
    ${success ? '<p class="success">Notifikasi ditandai sudah dibaca.</p>' : ''}
    <form method="post" action="/notifications/read"><button type="submit">Tandai semua sudah dibaca</button></form>
    ${notifications.length
      ? notifications
          .map((notification) => {
            const payload = notification.payload ?? {};
            const targetHref =
              payload.targetType === 'task'
                ? `/tasks/${payload.targetId}`
                : payload.targetType === 'note'
                  ? `/notes/${payload.targetId}`
                  : '';
            return `<div class="notification ${notification.read_at ? 'read' : 'unread'}">
              <p><strong>${escapeHtml(notification.type === 'comment' ? 'Komentar' : 'Unggahan')}</strong> ${escapeHtml(payload.title ?? '')}</p>
              <p>${escapeHtml(payload.body ?? '')}</p>
              <p class="hint">${escapeHtml(String(notification.created_at).replace('T', ' '))}</p>
              ${targetHref ? `<p><a href="${targetHref}">Buka</a></p>` : ''}
            </div>`;
          })
          .join('')
      : `<div class="empty-state">
        <div class="lottie-frame" data-lottie="/animations/empty-notifications.json"></div>
        <h3>Belum ada notifikasi</h3>
        <p>Tugas dan komentar baru akan muncul di sini.</p>
        <p><a class="button button--small" href="/dashboard">Ke dashboard</a></p>
      </div>`
    }
    <p><a href="/dashboard">Kembali ke dashboard</a></p>`,
    { user }
  );
}