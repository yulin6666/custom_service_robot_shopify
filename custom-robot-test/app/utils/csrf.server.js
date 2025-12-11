/**
 * CSRF Protection Utilities
 * Simple CSRF token generation and validation
 */
import crypto from 'crypto';

const csrfTokens = new Map();

/**
 * Generate a CSRF token for a session
 * @param {string} sessionId - Session identifier
 * @returns {string} - CSRF token
 */
export function generateCSRFToken(sessionId) {
  if (!sessionId) {
    throw new Error('Session ID is required');
  }

  const token = crypto.randomBytes(32).toString('hex');
  const hash = crypto.createHash('sha256').update(token).digest('hex');

  // Store hash (not the token itself) for security
  csrfTokens.set(sessionId, {
    hash,
    createdAt: Date.now(),
    expiresAt: Date.now() + 24 * 60 * 60 * 1000 // 24 hours
  });

  return token;
}

/**
 * Validate a CSRF token
 * @param {string} token - Token to validate
 * @param {string} sessionId - Session identifier
 * @returns {boolean} - True if token is valid
 */
export function validateCSRFToken(token, sessionId) {
  if (!token || !sessionId) {
    return false;
  }

  const record = csrfTokens.get(sessionId);

  if (!record) {
    return false;
  }

  // Check expiration
  if (Date.now() > record.expiresAt) {
    csrfTokens.delete(sessionId);
    return false;
  }

  // Verify token hash
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  return crypto.timingSafeEqual(
    Buffer.from(record.hash),
    Buffer.from(tokenHash)
  );
}

/**
 * Rotate CSRF token (invalidate old token, generate new one)
 * @param {string} sessionId - Session identifier
 * @returns {string} - New CSRF token
 */
export function rotateCSRFToken(sessionId) {
  csrfTokens.delete(sessionId);
  return generateCSRFToken(sessionId);
}

/**
 * Clean up expired CSRF tokens
 * Run this periodically (e.g., every hour)
 */
export function cleanupExpiredTokens() {
  const now = Date.now();
  let cleaned = 0;

  for (const [sessionId, record] of csrfTokens.entries()) {
    if (now > record.expiresAt) {
      csrfTokens.delete(sessionId);
      cleaned++;
    }
  }

  console.log(`[CSRF] Cleaned up ${cleaned} expired tokens`);
}

// Run cleanup every hour
setInterval(() => {
  cleanupExpiredTokens();
}, 60 * 60 * 1000);
