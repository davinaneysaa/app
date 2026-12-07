import { escapeHtml, layout } from '../html.js';

export function profilePage({
  user,
  errors = {},
  values = {},
  className = null,
  success = false,
} = {}) {
  const isAdmin = user.role === 'admin';
  const isTeacher = user.role === 'teacher';
  const identifierLabel = isTeacher ? 'NIP' : 'NIS';
  const backLink = isAdmin ? '/admin' : '/dashboard';

  const identityFields = isAdmin
    ? `<label for="username">Username</label>
      <input id="username" name="username" value="${escapeHtml(values.username ?? '')}">
      ${errors.username ? `<p class="error">${escapeHtml(errors.username)}</p>` : ''}`
    : `<label for="identifier">${identifierLabel}</label>
      <input id="identifier" name="identifier" value="${escapeHtml(values.identifier ?? '')}">
      ${errors.identifier ? `<p class="error">${escapeHtml(errors.identifier)}</p>` : ''}

      <label for="email">Email</label>
      <input id="email" name="email" type="email" value="${escapeHtml(values.email ?? '')}">
      ${errors.email ? `<p class="error">${escapeHtml(errors.email)}</p>` : ''}

      <label for="classCode">Kode kelas</label>
      <input id="classCode" name="classCode" value="${escapeHtml(values.classCode ?? '')}">
      ${errors.classCode ? `<p class="error">${escapeHtml(errors.classCode)}</p>` : ''}
      <p class="hint">Kelas saat ini: ${escapeHtml(className ?? '-')}</p>`;

  return layout(
    'Edit profil',
    `<h1>Edit profil</h1>
    <form method="post" action="/profile" class="form-card">
      ${success ? '<p class="success">Profil berhasil diperbarui.</p>' : ''}

      <label for="name">Nama lengkap</label>
      <input id="name" name="name" value="${escapeHtml(values.name ?? '')}">
      ${errors.name ? `<p class="error">${escapeHtml(errors.name)}</p>` : ''}

      ${identityFields}

      <label for="password">Password baru (opsional)</label>
      <input id="password" name="password" type="password" minlength="6">
      ${errors.password ? `<p class="error">${escapeHtml(errors.password)}</p>` : ''}
      <p class="hint">Kosongkan jika tidak ingin mengganti password.</p>

      <button type="submit">Simpan</button>
    </form>
    <p><a href="${backLink}">Kembali</a></p>
    <form method="post" action="/logout">
      <button type="submit">Keluar</button>
    </form>`,
    { user, variant: 'profile' }
  );
}
