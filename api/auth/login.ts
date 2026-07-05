import type { VercelRequest, VercelResponse } from '@vercel/node';
import { turso } from '../db/turso';
import crypto from 'crypto';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', process.env['ALLOWED_ORIGINS'] || 'http://localhost:5173');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');

  if (req.method === 'OPTIONS') return res.status(200).end();

  try {
    if (req.method === 'POST') {
      const { username, password, tenant_id } = req.body;
      if (!username || !password) return res.status(400).json({ error: 'username and password required' });

      let user: any;
      if (tenant_id) {
        const r = await turso.execute({ sql: 'SELECT * FROM users WHERE tenant_id = ? AND username = ?', args: [tenant_id, username] });
        user = r.rows[0] as any;
      }
      if (!user) {
        const r = await turso.execute({ sql: 'SELECT * FROM users WHERE username = ?', args: [username] });
        user = r.rows[0] as any;
      }
      if (!user) return res.status(401).json({ error: 'Invalid credentials' });

      // ── L6/Presentation: Verify password (timing-safe) ──
      const pwHash = user.password_hash || '';
      let passwordValid = false;
      if (pwHash.startsWith('$pbkdf2$')) {
        // PBKDF2 hash
        const parts = pwHash.split('$');
        const salt = parts[2];
        const stored = parts[3];
        const derived = crypto.pbkdf2Sync(password, salt, 100000, 32, 'sha512').toString('hex');
        passwordValid = crypto.timingSafeEqual(Buffer.from(stored, 'hex'), Buffer.from(derived, 'hex'));
      } else {
        // Legacy SHA-256 fallback
        const inputHash = crypto.createHash('sha256').update(password).digest('hex');
        if (inputHash.length === pwHash.length) {
          passwordValid = crypto.timingSafeEqual(
            Buffer.from(inputHash, 'hex'),
            Buffer.from(pwHash, 'hex')
          );
        }
      }
      if (!passwordValid) return res.status(401).json({ error: 'Invalid credentials' });

      const tenant = await turso.execute({ sql: 'SELECT * FROM tenants WHERE id = ?', args: [user.tenant_id] });
      // ── L6/Presentation: Strip password_hash from response ──
      const { password_hash: _, ...safeUser } = user;
      return res.status(200).json({ user: safeUser, tenant: tenant.rows[0] || null });
    }
  } catch (err: any) {
    return res.status(500).json({ error: 'Internal Server Error' });
  }
}
