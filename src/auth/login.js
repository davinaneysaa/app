import { verifyPassword } from '../password.js';
import { createSession } from './session.js';

const INVALID_CREDENTIALS = 'NIS atau password salah.';

export function loginWithIdentifier(db, { identifier, password, role }) {
  const identifierColumn = role === 'admin' ? 'username' : 'nis';

  const user = db
    .prepare(
      `SELECT * FROM users
       WHERE role = ? AND ${identifierColumn} = ? AND is_active = 1`
    )
    .get(role, identifier);

  if (!user || !verifyPassword(password, user.password_hash)) {
    return { ok: false, error: INVALID_CREDENTIALS };
  }

  const { token } = createSession(db, user.id);
  return { ok: true, user, token };
}
