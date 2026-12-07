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
  const subtitle = isAdmin
    ? 'Kelola akun, kelas, dan seluruh forum kelas.'
    : isTeacher
      ? 'Kelola tugas, catatan, dan rekap kelas Anda.'
      : 'Lihat tugas, catatan, dan pengingat kelas Anda.';

  return layout(
    title,
    `<h1>${title}</h1>
    <p class="lead">${subtitle}</p>
    <form method="post" action="${action}">
      <label for="identifier">${identifierLabel}</label>
      <input id="identifier" name="identifier" type="text" value="${escapeHtml(identifier)}" placeholder="${isAdmin ? 'Masukkan username' : isTeacher ? 'Masukkan NIP' : 'Masukkan NIS'}" autocomplete="${isAdmin ? 'username' : 'off'}">

      <label for="password">Kata Sandi</label>
      <input id="password" name="password" type="password" placeholder="Masukkan kata sandi" autocomplete="current-password">

      ${error ? `<p class="error">${escapeHtml(error)}</p>` : ''}

      <div class="form-actions">
        <button type="submit">Masuk</button>
      </div>
    </form>
    ${isAdmin || isTeacher
      ? '<p class="hint">Siswa mendaftar <a href="/register">di sini</a>.</p>'
      : `<p class="hint">Belum punya akun? <a href="/register">Daftar siswa</a></p>
         <p class="hint"><a href="/login/guru">Guru masuk di sini</a></p>`}`,
    { variant: 'auth' }
  );
}

export function dashboardPage({ user, className = null, unreadNotifications = 0, pendingTasks = [], recentNotes = [] }) {
  const firstName = String(user.name ?? 'Kelas').split(/\s+/)[0];
  const isTeacher = user.role === 'teacher';
  const roleLabel = user.role === 'teacher' ? 'Guru wali' : 'Siswa';
  const upcoming = pendingTasks.slice(0, 3);
  const notes = recentNotes.slice(0, 3);

  return layout(
    'Dashboard',
    `<div class="dashboard">
      <section class="dashboard-hero">
        <div>
          <p class="eyebrow">${escapeHtml(roleLabel)} · ${escapeHtml(className ?? 'Semua kelas')}</p>
          <h1>Halo, ${escapeHtml(firstName)}</h1>
          <p class="lead">
            ${isTeacher
              ? 'Lihat tugas kelas, catatan forum, dan rekap pengumpulan dalam satu tempat.'
              : 'Lihat tugas terdekat, catatan kelas, dan pengingat yang perlu Anda kerjakan.'}
          </p>
          <div class="quick-actions">
            <a class="button" href="/tasks/new">Buat tugas</a>
            <a class="button button--secondary" href="/notes">Lihat catatan</a>
          </div>
        </div>
        <aside class="hero-card" aria-label="Ringkasan aktivitas">
          <p class="hero-card__label">Notifikasi belum dibaca</p>
          <p class="hero-card__value">${unreadNotifications} <span>baru</span></p>
          <p>${unreadNotifications === 0 ? 'Semua sudah terbaru.' : 'Buka notifikasi untuk detail terbaru.'}</p>
        </aside>
      </section>

      <section class="dashboard-grid">
        <div class="panel">
          <div class="panel__head">
            <div>
              <h2>Tugas terdekat</h2>
              <p>${upcoming.length ? `${upcoming.length} tugas perlu perhatian.` : 'Belum ada tugas yang perlu ditangani.'}</p>
            </div>
            <a class="button button--secondary button--small" href="/tasks">Semua tugas</a>
          </div>
          ${upcoming.length
            ? `<div class="stack">
                ${upcoming
                  .map(
                    (task) => `<div class="mini-item">
                      <div>
                        <p class="mini-item__title"><a href="/tasks/${task.id}">${escapeHtml(task.title)}</a></p>
                        <p>${escapeHtml(task.subject)} · tenggat ${escapeHtml(String(task.due_at).replace('T', ' '))}</p>
                      </div>
                      <div class="mini-item__side">
                        <span class="badge ${task.my_status === 'done' ? 'badge--success' : 'badge--warning'}">${task.my_status === 'done' ? 'Selesai' : 'Belum'}</span>
                      </div>
                    </div>`
                  )
                  .join('')}
              </div>`
            : `<div class="empty-state">
            <div class="lottie-frame" data-lottie="/animations/empty-tasks.json"></div>
            <h3>Belum ada tugas</h3>
            <p>Buat tugas pertama atau lihat daftar tugas kelas.</p>
            <p><a class="button button--small" href="/tasks">Buka tugas</a></p>
          </div>`}
        </div>

        <aside class="panel panel--soft">
          <div class="panel__head">
            <div>
              <h2>Catatan kelas</h2>
              <p>Terbaru dari forum dan catatan yang Anda ikuti.</p>
            </div>
            <a class="button button--secondary button--small" href="/notes">Semua</a>
          </div>
          ${notes.length
            ? `<div class="stack">
                ${notes
                  .map(
                    (note) => `<div class="mini-item">
                      <div>
                        <p class="mini-item__title"><a href="/notes/${note.id}">${escapeHtml(note.title)}</a></p>
                        <p>${escapeHtml(note.owner_name)} · ${note.shared_to_forum ? 'Untuk forum' : 'Pribadi'}</p>
                      </div>
                      <div class="mini-item__side"><span class="badge">${note.shared_to_forum ? 'Forum' : 'Privat'}</span></div>
                    </div>`
                  )
                  .join('')}
              </div>`
            : `<div class="empty-state">
          <div class="lottie-frame" data-lottie="/animations/empty-notes.json"></div>
          <h3>Belum ada catatan</h3>
          <p>Bagikan catatan pertama ke forum kelas.</p>
          <p><a class="button button--small" href="/notes/new">Buat catatan</a></p>
        </div>`}
        </aside>
      </section>
    </div>`,
    { user, variant: 'dashboard', wide: true }
  );
}

export function forbiddenPage(user = null) {
  return layout(
    'Akses ditolak',
    `<div class="error-page">
      <h1>Akses ditolak</h1>
      <p>Anda tidak punya akses ke halaman ini.</p>
      <p><a class="button" href="/dashboard">Kembali ke dashboard</a></p>
    </div>`,
    { user, variant: 'error' }
  );
}
