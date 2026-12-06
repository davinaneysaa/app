export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character]);
}

export function layout(title, content, { wide = false } = {}) {
  return `<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(title)}</title>
  <style>
    body { font-family: system-ui, sans-serif; max-width: ${wide ? '1000px' : '520px'}; margin: 40px auto; padding: 0 16px; color: #1f2933; }
    label { display: block; margin-top: 14px; font-weight: 600; }
    input { width: 100%; padding: 8px; margin-top: 4px; box-sizing: border-box; }
    .error { color: #b00020; font-size: 0.9rem; margin: 4px 0 0; }
    .success { color: #0b6b3a; }
    button { margin-top: 18px; padding: 10px 16px; }
    .hint { color: #52606d; font-size: 0.9rem; }
  </style>
</head>
<body>
  <h1>${escapeHtml(title)}</h1>
  ${content}
</body>
</html>`;
}

export function registerPage({ errors = {}, values = {}, success = false } = {}) {
  if (success) {
    return layout(
      'Registrasi berhasil',
      '<p class="success">Akun berhasil dibuat.</p><p><a href="/login">Silakan login</a></p>'
    );
  }

  const fieldError = (key) =>
    errors[key] ? `<p class="error">${escapeHtml(errors[key])}</p>` : '';

  return layout(
    'Daftar siswa',
    `<form method="post" action="/register">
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

      <button type="submit">Daftar</button>
    </form>`
  );
}
