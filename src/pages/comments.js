import { escapeHtml } from '../html.js';

export function commentsSection({
  comments = [],
  canComment = false,
  formAction = '',
  success = false,
}) {
  const items = comments
    .map(
      (comment) => `<div class="comment">
        <p><strong>${escapeHtml(comment.author_name)}</strong> <span class="hint">· ${escapeHtml(String(comment.created_at).replace('T', ' '))}</span></p>
        <p>${escapeHtml(comment.body)}</p>
      </div>`
    )
    .join('');

  return `<section class="comments">
    <h2>Komentar</h2>
    ${success ? '<p class="success">Komentar berhasil ditambahkan.</p>' : ''}
    ${items || '<p class="hint">Belum ada komentar.</p>'}
    ${canComment
      ? `<form method="post" action="${escapeHtml(formAction)}">
          <label for="comment-body">Tulis komentar</label>
          <textarea id="comment-body" name="body" rows="3"></textarea>
          <button type="submit">Kirim komentar</button>
        </form>`
      : '<p class="hint">Anda hanya dapat membaca komentar pada unggahan ini.</p>'}
  </section>`;
}