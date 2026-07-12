import crypto from 'crypto';
import type { VercelRequest, VercelResponse } from '@vercel/node';

const JWT_SECRET = process.env['JWT_SECRET'] || 'dukkan-fallback-secret-key-change-in-production';
if (!process.env['JWT_SECRET']) {
  console.error('[AUTH] WARNING: JWT_SECRET not set! Using fallback secret. Set JWT_SECRET in Netlify environment variables.');
}
const TOKEN_EXPIRY_SECONDS = 24 * 60 * 60; // 24 hours

interface JwtPayload {
  userId: string;
  tenantId: string;
  role: string;
  exp: number;
}

function base64urlEncode(data: string): string {
  return Buffer.from(data)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=/g, '');
}

function base64urlDecode(data: string): string {
  let base64 = data.replace(/-/g, '+').replace(/_/g, '/');
  while (base64.length % 4 !== 0) base64 += '=';
  return Buffer.from(base64, 'base64').toString('utf-8');
}

export function generateToken(userId: string, tenantId: string, role: string): string {
  const header = base64urlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = base64urlEncode(JSON.stringify({
    userId,
    tenantId,
    role,
    exp: Math.floor(Date.now() / 1000) + TOKEN_EXPIRY_SECONDS,
  }));
  const signature = crypto
    .createHmac('sha256', JWT_SECRET)
    .update(`${header}.${payload}`)
    .digest('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=/g, '');
  return `${header}.${payload}.${signature}`;
}

export function verifyToken(token: string): JwtPayload {
  const parts = token.split('.');
  if (parts.length !== 3) throw new Error('Invalid token format');

  const [header, payload, signature] = parts;
  const expectedSig = crypto
    .createHmac('sha256', JWT_SECRET)
    .update(`${header}.${payload}`)
    .digest('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=/g, '');

  if (signature !== expectedSig) throw new Error('Invalid token signature');

  const decoded: JwtPayload = JSON.parse(base64urlDecode(payload));
  if (!decoded.exp || decoded.exp < Math.floor(Date.now() / 1000)) {
    throw new Error('Token expired');
  }
  if (!decoded.userId || !decoded.tenantId || !decoded.role) {
    throw new Error('Invalid token payload');
  }
  return decoded;
}

export function verifyAuth(event: { headers: Record<string, string | undefined> }): JwtPayload {
  const authHeader = event.headers?.authorization;
  if (!authHeader?.startsWith('Bearer ')) {
    throw Object.assign(new Error('Missing or invalid Authorization header'), { statusCode: 401 });
  }
  const token = authHeader.slice(7);
  try {
    return verifyToken(token);
  } catch (err: any) {
    throw Object.assign(new Error(err.message || 'Invalid token'), { statusCode: 401 });
  }
}

export function requireRole(allowedRoles: string[]) {
  return (auth: JwtPayload) => {
    if (!allowedRoles.includes(auth.role)) {
      throw Object.assign(new Error('Insufficient permissions'), { statusCode: 403 });
    }
  };
}
