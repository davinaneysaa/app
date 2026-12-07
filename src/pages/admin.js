import { escapeHtml, layout } from '../html.js';

function roleLabel(role) {
  if (role === 'student') return 'Siswa';
  if (role === 'teacher') return 'Guru';
  return 'Admin';
}

function activeLabel(isActive) {
  return isActive ? 'Aktif' : 'Nonaktif';
}

function identifierOf(user) {
  return user.role === 'admin' ? user.username : user.nis ?? '';
}

function fieldError(errors, key) {
  return errors[key] ? `<p class="error">${escapeHtml(errors[key])}</p>` : '';
}

function classOptions(classes, selectedCode) {
  return classes
    .map(
      (classRow) =>
        `<option value="${escapeHtml(classRow.code)}" ${classRow.code === selectedCode ? 'selected' : ''}>${escapeHtml(
          `${classRow.code} — ${classRow.name}`
        )}</option>`
    )
    .join('');
}

function accountActions(user) {
  if (user.role === 'student') {
    return `<a href="/admin/students/${user.id}/edit">Ubah</a>`;
  }
  if (user.role === 'teacher') {
    return `<a href="/admin/teachers/${user.id}/edit">Ubah</a>`;
  }
  return '—';
}

export function adminDashboardPage({ user, dashboard, unreadNotifications = 0 }) {
  const { counts, accounts, taskRows, noteRows } = dashboard;

  return layout(
    'Admin',
    `<style>
      .topbar { display: flex; justify-content: space-between; gap: 16px; align-items: flex-start; flex-wrap: wrap; }
      .topbar h1 { margin: 0 0 4px; }
      .nav { display: flex; gap: 12px; flex-wrap: wrap; margin: 16px 0; }
      .nav a, .button { display: inline-block; padding: 6px 10px; border: 1px solid #cbd5e1; border-radius: 6px; text-decoration: none; }
      .stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)); gap: 10px; margin: 16px 0; }
      .stat { border: 1px solid #d9e2ec; border-radius: 8px; padding: 10px; }
      .stat span { display: block; color: #52606d; font-size: 0.85rem; }
      .stat strong { font-size: 1.4rem; }
      .data { width: 100%; border-collapse: collapse; margin: 10px 0 24px; }
      .data th, .data td { text-align: left; vertical-align: top; padding: 8px; border-bottom: 1px solid #e5e7eb; }
      .data th { background: #f8fafc; }
      .data tr:nth-child(even) { background: #fbfcfe; }
      .hint { color: #52606d; font-size: 0.9rem; }
      .error { color: #b00020; }
      .success { color: #0b6b3a; }
      .badge { display: inline-block; border: 1px solid #cbd5e1; border-radius: 999px; padding: 1px 8px; font-size: 0.8rem; }
      button { margin-top: 0; }
      .inline { display: inline; }
      .danger { color: #b00020; }
    </style>
    <div class="topbar">
      <div>
        <h1>Admin</h1>
        <p>Halo, <strong>${escapeHtml(user.name)}</strong></p>
        <p class="hint">Kelola akun, kelas, dan lihat forum kelas. Admin tidak dapat mengubah isi forum.</p>
      </div>
      <form method="post" action="/logout"><button type="submit">Keluar</button></form>
    </div>
    <nav class="nav">
      <a href="/admin/students">Kelola siswa</a>
      <a href="/admin/teachers">Kelola guru</a>
      <a href="/admin/classes">Kelola kelas</a>
      <a href="/tasks">Tugas</a>
      <a href="/notes">Catatan &amp; forum</a>
      <a href="/notifications">Notifikasi${unreadNotifications ? ` (${unreadNotifications})` : ''}</a>
      <a href="/profile">Edit profil</a>
    </nav>

    <section class="stats">
      <div class="stat"><span>Total akun</span><strong>${counts.users}</strong></div>
      <div class="stat"><span>Aktif</span><strong>${counts.activeUsers}</strong></div>
      <div class="stat"><span>Siswa</span><strong>${counts.students}</strong></div>
      <div class="stat"><span>Guru</span><strong>${counts.teachers}</strong></div>
      <div class="stat"><span>Kelas</span><strong>${counts.classes}</strong></div>
      <div class="stat"><span>Tugas</span><strong>${counts.tasks}</strong></div>
      <div class="stat"><span>Catatan forum</span><strong>${counts.notes}</strong></div>
    </section>

    <section>
      <h2>Semua akun</h2>
      <table class="data">
        <thead><tr><th>Nama</th><th>Peran</th><th>Identitas</th><th>Kelas</th><th>Status</th><th></th></tr></thead>
        <tbody>
          ${accounts
            .map(
              (account) => `<tr>
                <td>${escapeHtml(account.name)}</td>
                <td><span class="badge">${escapeHtml(roleLabel(account.role))}</span></td>
                <td>${escapeHtml(account.identifier ?? '-')}</td>
                <td>${escapeHtml(account.class_code ?? '-')}</td>
                <td>${activeLabel(account.is_active)}</td>
                <td>${accountActions(account)}</td>
              </tr>`
            )
            .join('') || '<tr><td colspan="6">Belum ada akun.</td></tr>'}
        </tbody>
      </table>
    </section>

    <section>
      <h2>Forum kelas — tugas</h2>
      <table class="data">
        <thead><tr><th>ID</th><th>Judul</th><th>Mata pelajaran</th><th>Kelas</th><th>Pembuat</th><th>Tenggat</th></tr></thead>
        <tbody>
          ${taskRows
            .map(
              (task) => `<tr>
                <td>${task.id}</td>
                <td><a href="/tasks/${task.id}">${escapeHtml(task.title)}</a></td>
                <td>${escapeHtml(task.subject ?? '-')}</td>
                <td>${escapeHtml(task.class_name ?? '-')}</td>
                <td>${escapeHtml(task.created_by_name ?? '-')}</td>
                <td>${escapeHtml(String(task.due_at).replace('T', ' '))}</td>
              </tr>`
            )
            .join('') || '<tr><td colspan="6">Belum ada tugas.</td></tr>'}
        </tbody>
      </table>
    </section>

    <section>
      <h2>Forum kelas — catatan</h2>
      <table class="data">
        <thead><tr><th>ID</th><th>Judul</th><th>Pemilik</th><th>Kelas</th><th>Status</th></tr></thead>
        <tbody>
          ${noteRows
            .map(
              (note) => `<tr>
                <td>${note.id}</td>
                <td><a href="/notes/${note.id}">${escapeHtml(note.title)}</a></td>
                <td>${escapeHtml(note.owner_name ?? '-')}</td>
                <td>${escapeHtml(note.class_name ?? '-')}</td>
                <td>${escapeHtml(roleLabel(note.owner_role))}</td>
              </tr>`
            )
            .join('') || '<tr><td colspan="5">Belum ada catatan forum.</td></tr>'}
        </tbody>
      </table>
    </section>

    <p><a href="/dashboard">Dashboard</a></p>`,
    { user, wide: true }
  );
}

export function adminStudentsPage({ user, students = [], classes = [], errors = {}, values = {}, success = false, error = '' }) {
  const v = {
    name: '',
    nis: '',
    email: '',
    password: '',
    classCode: classes[0]?.code ?? '',
    ...values,
  };
  const classChoices = classOptions(classes, v.classCode);

  return layout(
    'Kelola siswa',
    `<style>
      .form-card { border: 1px solid #d9e2ec; border-radius: 8px; padding: 14px; margin: 16px 0; }
      .form-card h2 { margin-top: 0; }
      .data { width: 100%; border-collapse: collapse; margin: 10px 0; }
      .data th, .data td { text-align: left; vertical-align: top; padding: 8px; border-bottom: 1px solid #e5e7eb; }
      .data th { background: #f8fafc; }
      .data tr:nth-child(even) { background: #fbfcfe; }
      .actions { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
      .inline { display: inline; }
      .danger { color: #b00020; }
      .hint { color: #52606d; font-size: 0.9rem; }
      .error { color: #b00020; }
      .success { color: #0b6b3a; }
      input[type="checkbox"] { width: auto; }
    </style>
    <p><a href="/admin">← Dashboard admin</a></p>
    <h1>Kelola siswa</h1>
    ${error ? `<p class="error">${escapeHtml(error)}</p>` : ''}
    ${success ? '<p class="success">Data siswa berhasil disimpan.</p>' : ''}

    <form method="post" action="/admin/students" class="form-card">
      <h2>Tambah siswa</h2>
      <label for="name">Nama lengkap</label>
      <input id="name" name="name" type="text" value="${escapeHtml(v.name)}">
      ${fieldError(errors, 'name')}

      <label for="nis">NIS</label>
      <input id="nis" name="nis" type="text" value="${escapeHtml(v.nis)}">
      ${fieldError(errors, 'identifier')}
      <p class="hint">Contoh: 12345/1234.123</p>

      <label for="email">Email</label>
      <input id="email" name="email" type="email" value="${escapeHtml(v.email)}">
      ${fieldError(errors, 'email')}

      <label for="password">Password</label>
      <input id="password" name="password" type="password" minlength="6">
      ${fieldError(errors, 'password')}
      <p class="hint">Minimal 6 karakter.</p>

      <label for="classCode">Kode kelas</label>
      <select id="classCode" name="classCode">${classChoices}</select>
      ${fieldError(errors, 'classCode')}

      <button type="submit">Tambah siswa</button>
    </form>

    <h2>Daftar siswa</h2>
    ${students.length
      ? `<table class="data">
          <thead><tr><th>Nama</th><th>NIS</th><th>Email</th><th>Kelas</th><th>Status</th><th>Aksi</th></tr></thead>
          <tbody>
            ${students
              .map(
                (student) => `<tr>
                  <td><a href="/admin/students/${student.id}/edit">${escapeHtml(student.name)}</a></td>
                  <td>${escapeHtml(student.nis ?? '-')}</td>
                  <td>${escapeHtml(student.email ?? '-')}</td>
                  <td>${escapeHtml(student.class_code ?? '-')}</td>
                  <td>${student.is_active ? 'Aktif' : 'Nonaktif'}</td>
                  <td><div class="actions">
                    <form method="post" action="/admin/students/${student.id}/toggle" class="inline">
                      <button type="submit">${student.is_active ? 'Nonaktifkan' : 'Aktifkan'}</button>
                    </form>
                    <form method="post" action="/admin/students/${student.id}/delete" class="inline" onsubmit="return confirm('Hapus akun siswa?')">
                      <button type="submit" class="danger">Hapus</button>
                    </form>
                  </div></td>
                </tr>`
              )
              .join('')}
          </tbody>
        </table>`
      : '<p>Belum ada siswa.</p>'}`,
    { user, wide: true }
  );
}

export function adminStudentFormPage({ user, student = null, classes = [], errors = {}, values = {}, isEdit = false }) {
  const initial = student
    ? {
        name: student.name,
        nis: student.nis,
        email: student.email,
        classCode: student.class_code ?? '',
      }
    : {};
  const v = { ...initial, ...(values ?? {}) };
  const classChoices = classOptions(classes, v.classCode);

  return layout(
    isEdit ? 'Ubah siswa' : 'Tambah siswa',
    `<style>
      .form-card { border: 1px solid #d9e2ec; border-radius: 8px; padding: 14px; margin: 16px 0; }
      .hint { color: #52606d; font-size: 0.9rem; }
      .error { color: #b00020; }
      .success { color: #0b6b3a; }
      .badge { display: inline-block; border: 1px solid #cbd5e1; border-radius: 999px; padding: 1px 8px; font-size: 0.8rem; }
    </style>
    <p><a href="/admin/students">← Daftar siswa</a></p>
    <h1>${isEdit ? 'Ubah siswa' : 'Tambah siswa'}</h1>
    ${student ? `<p><span class="badge">${student.is_active ? 'Aktif' : 'Nonaktif'}</span></p>` : ''}
    <form method="post" action="${isEdit ? `/admin/students/${student.id}` : '/admin/students'}" class="form-card">
      <label for="name">Nama lengkap</label>
      <input id="name" name="name" type="text" value="${escapeHtml(v.name)}">
      ${fieldError(errors, 'name')}

      <label for="nis">NIS</label>
      <input id="nis" name="nis" type="text" value="${escapeHtml(v.nis)}">
      ${fieldError(errors, 'identifier')}
      <p class="hint">Contoh: 12345/1234.123</p>

      <label for="email">Email</label>
      <input id="email" name="email" type="email" value="${escapeHtml(v.email)}">
      ${fieldError(errors, 'email')}

      <label for="password">Password</label>
      <input id="password" name="password" type="password" minlength="6" ${isEdit ? '' : 'required'}>
      ${fieldError(errors, 'password')}
      <p class="hint">${isEdit ? 'Kosongkan untuk tidak mengganti password.' : 'Minimal 6 karakter.'}</p>

      <label for="classCode">Kode kelas</label>
      <select id="classCode" name="classCode">${classChoices}</select>
      ${fieldError(errors, 'classCode')}

      <button type="submit">${isEdit ? 'Simpan perubahan' : 'Tambah siswa'}</button>
    </form>
    <p><a href="/admin/students">Kembali ke daftar</a></p>`,
    { user, wide: true }
  );
}

export function adminTeachersPage({ user, teachers = [], classes = [], errors = {}, values = {}, success = false, error = '' }) {
  const v = {
    name: '',
    nis: '',
    email: '',
    password: '',
    classCode: classes[0]?.code ?? '',
    ...values,
  };
  const classChoices = classOptions(classes, v.classCode);

  return layout(
    'Kelola guru',
    `<style>
      .form-card { border: 1px solid #d9e2ec; border-radius: 8px; padding: 14px; margin: 16px 0; }
      .form-card h2 { margin-top: 0; }
      .data { width: 100%; border-collapse: collapse; margin: 10px 0; }
      .data th, .data td { text-align: left; vertical-align: top; padding: 8px; border-bottom: 1px solid #e5e7eb; }
      .data th { background: #f8fafc; }
      .data tr:nth-child(even) { background: #fbfcfe; }
      .actions { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
      .inline { display: inline; }
      .danger { color: #b00020; }
      .hint { color: #52606d; font-size: 0.9rem; }
      .error { color: #b00020; }
      .success { color: #0b6b3a; }
    </style>
    <p><a href="/admin">← Dashboard admin</a></p>
    <h1>Kelola guru</h1>
    ${error ? `<p class="error">${escapeHtml(error)}</p>` : ''}
    ${success ? '<p class="success">Data guru berhasil disimpan.</p>' : ''}

    <form method="post" action="/admin/teachers" class="form-card">
      <h2>Tambah guru</h2>
      <label for="name">Nama lengkap</label>
      <input id="name" name="name" type="text" value="${escapeHtml(v.name)}">
      ${fieldError(errors, 'name')}

      <label for="nis">NIP</label>
      <input id="nis" name="nis" type="text" value="${escapeHtml(v.nis)}">
      ${fieldError(errors, 'identifier')}
      <p class="hint">Minimal 4 digit.</p>

      <label for="email">Email</label>
      <input id="email" name="email" type="email" value="${escapeHtml(v.email)}">
      ${fieldError(errors, 'email')}

      <label for="password">Password</label>
      <input id="password" name="password" type="password" minlength="6">
      ${fieldError(errors, 'password')}
      <p class="hint">Minimal 6 karakter.</p>

      <label for="classCode">Kode kelas</label>
      <select id="classCode" name="classCode">${classChoices}</select>
      ${fieldError(errors, 'classCode')}

      <button type="submit">Tambah guru</button>
    </form>

    <h2>Daftar guru</h2>
    ${teachers.length
      ? `<table class="data">
          <thead><tr><th>Nama</th><th>NIP</th><th>Email</th><th>Kelas</th><th>Status</th><th>Aksi</th></tr></thead>
          <tbody>
            ${teachers
              .map(
                (teacher) => `<tr>
                  <td><a href="/admin/teachers/${teacher.id}/edit">${escapeHtml(teacher.name)}</a></td>
                  <td>${escapeHtml(teacher.nis ?? '-')}</td>
                  <td>${escapeHtml(teacher.email ?? '-')}</td>
                  <td>${escapeHtml(teacher.class_code ?? '-')}</td>
                  <td>${teacher.is_active ? 'Aktif' : 'Nonaktif'}</td>
                  <td><div class="actions">
                    <form method="post" action="/admin/teachers/${teacher.id}/toggle" class="inline">
                      <button type="submit">${teacher.is_active ? 'Nonaktifkan' : 'Aktifkan'}</button>
                    </form>
                    <form method="post" action="/admin/teachers/${teacher.id}/delete" class="inline" onsubmit="return confirm('Hapus akun guru?')">
                      <button type="submit" class="danger">Hapus</button>
                    </form>
                  </div></td>
                </tr>`
              )
              .join('')}
          </tbody>
        </table>`
      : '<p>Belum ada guru.</p>'}`,
    { user, wide: true }
  );
}

export function adminTeacherFormPage({ user, teacher = null, classes = [], errors = {}, values = {}, isEdit = false }) {
  const initial = teacher
    ? {
        name: teacher.name,
        nis: teacher.nis,
        email: teacher.email,
        classCode: teacher.class_code ?? '',
      }
    : {};
  const v = { ...initial, ...(values ?? {}) };
  const classChoices = classOptions(classes, v.classCode);

  return layout(
    isEdit ? 'Ubah guru' : 'Tambah guru',
    `<style>
      .form-card { border: 1px solid #d9e2ec; border-radius: 8px; padding: 14px; margin: 16px 0; }
      .hint { color: #52606d; font-size: 0.9rem; }
      .error { color: #b00020; }
      .success { color: #0b6b3a; }
      .badge { display: inline-block; border: 1px solid #cbd5e1; border-radius: 999px; padding: 1px 8px; font-size: 0.8rem; }
    </style>
    <p><a href="/admin/teachers">← Daftar guru</a></p>
    <h1>${isEdit ? 'Ubah guru' : 'Tambah guru'}</h1>
    ${teacher ? `<p><span class="badge">${teacher.is_active ? 'Aktif' : 'Nonaktif'}</span></p>` : ''}
    <form method="post" action="${isEdit ? `/admin/teachers/${teacher.id}` : '/admin/teachers'}" class="form-card">
      <label for="name">Nama lengkap</label>
      <input id="name" name="name" type="text" value="${escapeHtml(v.name)}">
      ${fieldError(errors, 'name')}

      <label for="nis">NIP</label>
      <input id="nis" name="nis" type="text" value="${escapeHtml(v.nis)}">
      ${fieldError(errors, 'identifier')}
      <p class="hint">Minimal 4 digit.</p>

      <label for="email">Email</label>
      <input id="email" name="email" type="email" value="${escapeHtml(v.email)}">
      ${fieldError(errors, 'email')}

      <label for="password">Password</label>
      <input id="password" name="password" type="password" minlength="6" ${isEdit ? '' : 'required'}>
      ${fieldError(errors, 'password')}
      <p class="hint">${isEdit ? 'Kosongkan untuk tidak mengganti password.' : 'Minimal 6 karakter.'}</p>

      <label for="classCode">Kode kelas</label>
      <select id="classCode" name="classCode">${classChoices}</select>
      ${fieldError(errors, 'classCode')}

      <button type="submit">${isEdit ? 'Simpan perubahan' : 'Tambah guru'}</button>
    </form>
    <p><a href="/admin/teachers">Kembali ke daftar</a></p>`,
    { user, wide: true }
  );
}

export function adminClassesPage({ user, classes = [], errors = {}, values = {}, success = false }) {
  const v = { code: '', name: '', ...(values ?? {}) };

  return layout(
    'Kelola kelas',
    `<style>
      .form-card { border: 1px solid #d9e2ec; border-radius: 8px; padding: 14px; margin: 16px 0; }
      .form-card h2 { margin-top: 0; }
      .data { width: 100%; border-collapse: collapse; margin: 10px 0; }
      .data th, .data td { text-align: left; vertical-align: top; padding: 8px; border-bottom: 1px solid #e5e7eb; }
      .data th { background: #f8fafc; }
      .data tr:nth-child(even) { background: #fbfcfe; }
      .hint { color: #52606d; font-size: 0.9rem; }
      .error { color: #b00020; }
      .success { color: #0b6b3a; }
    </style>
    <p><a href="/admin">← Dashboard admin</a></p>
    <h1>Kelola kelas</h1>
    ${success ? '<p class="success">Data kelas berhasil disimpan.</p>' : ''}

    <form method="post" action="/admin/classes" class="form-card">
      <h2>Tambah kelas</h2>
      <label for="code">Kode kelas</label>
      <input id="code" name="code" type="text" value="${escapeHtml(v.code)}">
      ${fieldError(errors, 'code')}
      <p class="hint">Contoh: X RPL 1</p>

      <label for="name">Nama kelas</label>
      <input id="name" name="name" type="text" value="${escapeHtml(v.name)}">
      ${fieldError(errors, 'name')}

      <button type="submit">Tambah kelas</button>
    </form>

    <h2>Daftar kelas</h2>
    ${classes.length
      ? `<table class="data">
          <thead><tr><th>Kode</th><th>Nama</th><th>Pengguna</th><th>Tugas</th><th>Aksi</th></tr></thead>
          <tbody>
            ${classes
              .map(
                (classRow) => `<tr>
                  <td><strong>${escapeHtml(classRow.code)}</strong></td>
                  <td>${escapeHtml(classRow.name)}</td>
                  <td>${classRow.user_count}</td>
                  <td>${classRow.task_count}</td>
                  <td><a href="/admin/classes/${classRow.id}/edit">Ubah</a></td>
                </tr>`
              )
              .join('')}
          </tbody>
        </table>`
      : '<p>Belum ada kelas.</p>'}`,
    { user, wide: true }
  );
}

export function adminClassFormPage({ user, classRow = null, errors = {}, values = {}, isEdit = false }) {
  const v = {
    code: classRow?.code ?? '',
    name: classRow?.name ?? '',
    ...(values ?? {}),
  };

  return layout(
    isEdit ? 'Ubah kelas' : 'Tambah kelas',
    `<style>
      .form-card { border: 1px solid #d9e2ec; border-radius: 8px; padding: 14px; margin: 16px 0; }
      .hint { color: #52606d; font-size: 0.9rem; }
      .error { color: #b00020; }
      .success { color: #0b6b3a; }
    </style>
    <p><a href="/admin/classes">← Daftar kelas</a></p>
    <h1>${isEdit ? 'Ubah kelas' : 'Tambah kelas'}</h1>
    <form method="post" action="${isEdit ? `/admin/classes/${classRow.id}` : '/admin/classes'}" class="form-card">
      <label for="code">Kode kelas</label>
      <input id="code" name="code" type="text" value="${escapeHtml(v.code)}">
      ${fieldError(errors, 'code')}
      <p class="hint">Contoh: X RPL 1</p>

      <label for="name">Nama kelas</label>
      <input id="name" name="name" type="text" value="${escapeHtml(v.name)}">
      ${fieldError(errors, 'name')}

      <button type="submit">${isEdit ? 'Simpan perubahan' : 'Tambah kelas'}</button>
    </form>
    <p><a href="/admin/classes">Kembali ke daftar</a></p>`,
    { user, wide: true }
  );
}