// src/core/utils/hash.ts

// ── L7/App: Client-side password hashing for offline mode ──
// NOTE: Production auth should always go through the API (bcrypt).
// This module is ONLY used for offline/local SQLite fallback.

/**
 * Hashes a password using Web Crypto SHA-256.
 * Used for offline mode ONLY — server-side uses bcrypt.
 */
export async function hashPassword(password: string): Promise<string> {
  // ── L7/App: Enforce minimum password length ──
  if (password.length < 6) {
    throw new Error('Password must be at least 6 characters');
  }

  try {
    if (window.crypto && window.crypto.subtle) {
      const msgUint8 = new TextEncoder().encode(password);
      const hashBuffer = await window.crypto.subtle.digest('SHA-256', msgUint8);
      const hashArray = Array.from(new Uint8Array(hashBuffer));
      const hashHex = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
      return hashHex;
    }
  } catch (e) {
    console.warn('Web Crypto not available', e);
  }

  // ── Fallback: PBKDF2 via Web Crypto (no more djb2) ──
  const encoder = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw', encoder.encode(password), { name: 'PBKDF2' }, false, ['deriveBits']
  );
  const derivedBits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: encoder.encode('dukkan_salt_v1'), iterations: 100000, hash: 'SHA-256' },
    keyMaterial, 256
  );
  return Array.from(new Uint8Array(derivedBits)).map(b => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Validates a plaintext password against a stored hash.
 * ── L6/Presentation: Uses timing-safe comparison to prevent timing attacks ──
 */
export async function comparePassword(password: string, hash: string): Promise<boolean> {
  const inputHash = await hashPassword(password);
  if (inputHash.length !== hash.length) return false;
  // Constant-time comparison
  let result = 0;
  for (let i = 0; i < inputHash.length; i++) {
    result |= inputHash.charCodeAt(i) ^ hash.charCodeAt(i);
  }
  return result === 0;
}
