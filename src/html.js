export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character]);
}

function icon(name, className = '') {
  const paths = {
    home: '<path d="M3 10.7 12 3l9 7.7"/><path d="M5 9.7V21h14V9.7"/>',
    tasks: '<rect x="3.5" y="4.5" width="17" height="16" rx="2.5"/><path d="m8 12.5 2.3 2.3L16 9.8"/>',
    notes: '<path d="M5.5 3.5h10l4 4v13h-14z"/><path d="M15.5 3.5v4h4"/><path d="M9 12h6M9 15.5h4"/>',
    recap: '<path d="M4 6.5h16M4 12h9.5M4 17.5h6"/>',
    profile: '<circle cx="12" cy="8" r="3.5"/><path d="M5 20c1.2-3.8 3.9-6 7-6s5.8 2.2 7 6"/>',
    students:
      '<circle cx="9" cy="8" r="3.2"/><path d="M3.5 19.5c.7-3.4 3.2-5.5 5.5-5.5s4.8 2.1 5.5 5.5"/><path d="M16.5 6.2a3 3 0 0 1 0 5.7M17.5 14.6c2 .7 3.2 2.3 3.6 4.5"/>',
    teachers: '<path d="M4 5.5h16v13H4z"/><path d="M12 8.5v8M8.5 12.5h7"/>',
    classes: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M4 10h16M10 4v16"/>',
    grid:
      '<rect x="4" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5"/>',
    bell:
      '<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2.5h-15z"/><path d="M10 20a2 2 0 0 0 4 0"/>',
  };

  return `<svg class="${className}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] ?? paths.home}</svg>`;
}

function initials(name) {
  return String(name ?? 'U')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

function roleLabel(role) {
  if (role === 'teacher') return 'Guru wali';
  if (role === 'admin') return 'Admin';
  return 'Siswa';
}

function primaryNav(user) {
  if (user.role === 'admin') {
    return [
      { href: '/admin', label: 'Ringkasan', icon: 'grid', nav: 'admin' },
      { href: '/admin/students', label: 'Siswa', icon: 'students', nav: 'students' },
      { href: '/admin/teachers', label: 'Guru', icon: 'teachers', nav: 'teachers' },
      { href: '/admin/classes', label: 'Kelas', icon: 'classes', nav: 'classes' },
    ];
  }

  if (user.role === 'teacher') {
    return [
      { href: '/dashboard', label: 'Beranda', icon: 'home', nav: 'dashboard' },
      { href: '/tasks', label: 'Tugas', icon: 'tasks', nav: 'tasks' },
      { href: '/notes', label: 'Catatan', icon: 'notes', nav: 'notes' },
      { href: '/tasks/recap', label: 'Rekap', icon: 'recap', nav: 'recap' },
    ];
  }

  return [
    { href: '/dashboard', label: 'Beranda', icon: 'home', nav: 'dashboard' },
    { href: '/tasks', label: 'Tugas', icon: 'tasks', nav: 'tasks' },
    { href: '/notes', label: 'Catatan', icon: 'notes', nav: 'notes' },
  ];
}

function bottomNav(user) {
  if (user.role === 'admin') {
    return primaryNav(user);
  }

  if (user.role === 'teacher') {
    return [
      { href: '/dashboard', label: 'Beranda', icon: 'home', nav: 'dashboard' },
      { href: '/tasks', label: 'Tugas', icon: 'tasks', nav: 'tasks' },
      { href: '/notes', label: 'Catatan', icon: 'notes', nav: 'notes' },
      { href: '/tasks/recap', label: 'Rekap', icon: 'recap', nav: 'recap' },
    ];
  }

  return [
    { href: '/dashboard', label: 'Beranda', icon: 'home', nav: 'dashboard' },
    { href: '/tasks', label: 'Tugas', icon: 'tasks', nav: 'tasks' },
    { href: '/notes', label: 'Catatan', icon: 'notes', nav: 'notes' },
    { href: '/profile', label: 'Profil', icon: 'profile', nav: 'profile' },
  ];
}

function parallaxMarkup() {
  return `<div class="parallax-backdrop" aria-hidden="true">
      <span class="parallax-layer parallax-layer--one" data-parallax="10"></span>
      <span class="parallax-layer parallax-layer--two" data-parallax="6"></span>
      <span class="parallax-layer parallax-layer--three" data-parallax="4"></span>
    </div>`;
}

export function layout(title, content, { wide = false, user = null, variant = 'app' } = {}) {
  const safeContent = String(content);
  const wrappedContent = variant === 'auth' ? `<div class="auth-card">${safeContent}</div>` : safeContent;
  const home = user ? (user.role === 'admin' ? '/admin' : '/dashboard') : '/';
  const topNav = user
    ? `<nav class="topbar__nav" aria-label="Navigasi utama">
        ${primaryNav(user)
          .map((item) => `<a href="${item.href}" data-nav="${item.nav}">${icon(item.icon)}${item.label}</a>`)
          .join('')}
      </nav>`
    : '';
  const actions = user
    ? `<a class="icon-link" href="/notifications" aria-label="Notifikasi">${icon('bell')}</a>
       <a class="profile-chip" href="/profile">
         <span class="avatar">${escapeHtml(initials(user.name))}</span>
         <span class="profile-chip__text">
           <strong>${escapeHtml(user.name)}</strong>
           <small>${escapeHtml(roleLabel(user.role))}</small>
         </span>
       </a>`
    : `<a class="button button--small" href="/login">Masuk</a>
       <a class="button button--small button--secondary" href="/register">Daftar</a>`;
  const mobileNav = user
    ? `<nav class="bottom-nav" aria-label="Navigasi mobile">
        ${bottomNav(user)
          .map((item) => `<a href="${item.href}" data-nav="${item.nav}">${icon(item.icon)}<span>${item.label}</span></a>`)
          .join('')}
      </nav>`
    : '';
  const showParallax = variant === 'dashboard' || variant === 'auth';

  return `<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#0f6b63">
  <title>${escapeHtml(title)}</title>
  <link rel="stylesheet" href="/styles.css?v=5">
</head>
<body class="app-shell app-shell--${variant}">
  <a class="skip-link" href="#main-content">Lewati ke isi</a>
  ${showParallax ? parallaxMarkup() : ''}
  <header class="topbar">
    <div class="topbar__inner">
      <a class="brand" href="${home}" aria-label="To-Do List Kelas, beranda">
        <span class="brand__mark" aria-hidden="true">K</span>
        <span class="brand__text">
          <strong>Kelas</strong>
          <small>To-Do List</small>
        </span>
      </a>
      ${topNav}
      <div class="topbar__actions">${actions}</div>
    </div>
  </header>
  <main class="app-main" id="main-content">
    <div class="page${wide ? ' page--wide' : ''}">
      ${wrappedContent}
    </div>
  </main>
  ${mobileNav}
  <script src="/vendor/lottie-web.min.js"></script>
  <script src="/lottie-init.js" defer></script>
  <script src="/app.js" defer></script>
</body>
</html>`;
}

export function registerPage({ errors = {}, values = {}, success = false } = {}) {
  if (success) {
    return layout(
      'Registrasi berhasil',
      `<div class="empty-state">
        <h1>Akun berhasil dibuat</h1>
        <p>Silakan login dengan NIS dan password yang sudah Anda daftarkan.</p>
        <p><a class="button" href="/login">Silakan login</a></p>
      </div>`,
      { variant: 'auth' }
    );
  }

  const fieldError = (key) => (errors[key] ? `<p class="error">${escapeHtml(errors[key])}</p>` : '');

  return layout(
    'Daftar siswa',
    `<h1>Daftar siswa</h1>
    <p class="lead">Lengkapi data awal Anda untuk bergabung ke kelas.</p>
    <form method="post" action="/register">
      <label for="name">Nama lengkap</label>
      <input id="name" name="name" type="text" value="${escapeHtml(values.name ?? '')}">
      ${fieldError('name')}

      <label for="nis">NIS</label>
      <input id="nis" name="nis" type="text" value="${escapeHtml(values.nis ?? '')}">
      ${fieldError('nis')}
      <p class="hint">Contoh: 12345/1234.123</p>

      <label for="email">Email</label>
      <input id="email" name="email" type="email" value="${escapeHtml(values.email ?? '')}">
      ${fieldError('email')}

      <label for="password">Password</label>
      <input id="password" name="password" type="password" minlength="6">
      ${fieldError('password')}

      <label for="classCode">Kode kelas</label>
      <input id="classCode" name="classCode" type="text" value="${escapeHtml(values.classCode ?? '')}">
      ${fieldError('classCode')}
      <p class="hint">Contoh: XI PPLG 1</p>

      <div class="form-actions">
        <button type="submit">Daftar</button>
        <a href="/login">Sudah punya akun? Masuk</a>
      </div>
    </form>`,
    { variant: 'auth' }
  );
}
