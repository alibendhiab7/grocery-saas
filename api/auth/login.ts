import type { VercelRequest, VercelResponse } from '@vercel/node';
import bcrypt from 'bcryptjs';
import { turso } from '../db/turso';
import { generateToken } from '../middleware/auth';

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

      // Verify password: try bcrypt first, fall back to legacy simple hash
      let passwordValid = false;
      if (user.password_hash?.startsWith('$2')) {
        // bcrypt hash
        passwordValid = await bcrypt.compare(password, user.password_hash).catch(() => false);
      } else {
        // Legacy simple hash
        let hash = 0;
        for (let i = 0; i < password.length; i++) {
          const char = password.charCodeAt(i);
          hash = ((hash << 5) - hash) + char;
          hash = hash & hash;
        }
        const inputHash = (hash >>> 0).toString(16).padStart(8, '0');
        passwordValid = inputHash === user.password_hash;
      }

      if (!passwordValid) return res.status(401).json({ error: 'Invalid credentials' });

      const tenant = await turso.execute({ sql: 'SELECT * FROM tenants WHERE id = ?', args: [user.tenant_id] });

      // Generate JWT token
      const token = generateToken(user.id, user.tenant_id, user.role);

      const { password_hash: _, ...safeUser } = user;
      return res.status(200).json({ user: safeUser, tenant: tenant.rows[0] || null, token });
    }
  } catch (err: any) {
    return res.status(500).json({ error: 'Internal Server Error' });
  }
}
