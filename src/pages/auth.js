import { escapeHtml, layout } from '../html.js';

export function loginPage({ error = '', identifier = '', mode = 'student' } = {}) {
  const isAdmin = mode === 'admin';
  const isTeacher = mode === 'teacher';
  const title = isAdmin
    ? 'Masuk sebagai admin'
    : isTeacher
      ? 'Masuk sebagai guru'
      : 'Masuk sebagai siswa';
  const action = isAdmin ? '/login/admin' : isTeacher ? '/login/guru' : '/login';
  const identifierLabel = isAdmin ? 'Username' : isTeacher ? 'NIP' : 'NIS';

  return layout(
    title,
    `<form method="post" action="${action}">
      <label for="identifier">${identifierLabel}</label>
      <input id="identifier" name="identifier" type="text" value="${escapeHtml(identifier)}" autocomplete="${isAdmin ? 'username' : 'off'}">

      <label for="password">Password</label>
      <input id="password" name="password" type="password" autocomplete="current-password">

      ${error ? `<p class="error">${escapeHtml(error)}</p>` : ''}

      <button type="submit">Masuk</button>
    </form>
    ${isAdmin || isTeacher
      ? ''
      : '<p>Belum punya akun? <a href="/register">Daftar siswa</a></p><p>Guru masuk <a href="/login/guru">di sini</a></p>'}`
  );
}

export function dashboardPage({ user, className = null, unreadNotifications = 0 }) {
  const roleLabel = user.role === 'teacher' ? 'Guru wali' : 'Siswa';

  return layout(
    'Dashboard',
    `<p>Halo, <strong>${escapeHtml(user.name)}</strong></p>
     <p>Peran: ${escapeHtml(roleLabel)}</p>
     ${className ? `<p>Kelas: ${escapeHtml(className)}</p>` : ''}
     <p>Email: ${escapeHtml(user.email ?? '-')}</p>
      <form method="post" action="/logout">
        <button type="submit">Keluar</button>
      </form>
      <p><a href="/profile">Edit profil</a></p>
      <p><a href="/tasks">Lihat tugas</a></p>
      <p><a href="/notes">Lihat catatan &amp; forum</a></p>
      <p><a href="/notifications">Notifikasi${unreadNotifications ? ` (${unreadNotifications})` : ''}</a></p>`
  );
}

export function adminPage({ user, unreadNotifications = 0 }) {
  return layout(
    'Admin',
    `<p>Halo, <strong>${escapeHtml(user.name)}</strong></p>
     <p>Anda login sebagai admin.</p>
     <form method="post" action="/logout">
       <button type="submit">Keluar</button>
     </form>
    <p><a href="/profile">Edit profil</a></p>
    <p><a href="/tasks">Lihat tugas</a></p>
    <p><a href="/notes">Lihat catatan &amp; forum</a></p>
    <p><a href="/notifications">Notifikasi${unreadNotifications ? ` (${unreadNotifications})` : ''}</a></p>`
  );
}

export function forbiddenPage() {
  return layout(
    'Akses ditolak',
    '<p>Anda tidak punya akses ke halaman ini.</p><p><a href="/dashboard">Kembali ke dashboard</a></p>'
  );
}
