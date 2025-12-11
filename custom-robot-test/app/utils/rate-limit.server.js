/**
 * Simple in-memory rate limiting implementation
 * Key: shop domain or IP
 * Value: { requests: number, resetTime: timestamp }
 */
const rateLimitStore = new Map();

/**
 * Check if request should be rate limited
 * @param {string} key - Identifier (shop domain or IP)
 * @param {number} maxRequests - Max requests allowed
 * @param {number} windowMs - Time window in milliseconds
 * @returns {boolean} - True if request should be blocked
 */
export function checkRateLimit(key, maxRequests = 100, windowMs = 60000) {
  const now = Date.now();
  const record = rateLimitStore.get(key);

  if (!record || now > record.resetTime) {
    // Create new record or reset existing one
    rateLimitStore.set(key, {
      requests: 1,
      resetTime: now + windowMs
    });
    return false; // Allow request
  }

  record.requests++;

  if (record.requests > maxRequests) {
    return true; // Block request
  }

  return false; // Allow request
}

/**
 * Get remaining requests for a key
 */
export function getRemainingRequests(key, maxRequests = 100) {
  const record = rateLimitStore.get(key);
  if (!record || Date.now() > record.resetTime) {
    return maxRequests;
  }
  return Math.max(0, maxRequests - record.requests);
}

/**
 * Clean up old records to prevent memory leaks
 * Call this periodically (e.g., every 5 minutes)
 */
export function cleanupRateLimitStore() {
  const now = Date.now();
  let cleaned = 0;

  for (const [key, record] of rateLimitStore.entries()) {
    if (now > record.resetTime) {
      rateLimitStore.delete(key);
      cleaned++;
    }
  }

  console.log(`[RateLimit] Cleaned up ${cleaned} expired records`);
}

// Cleanup every 5 minutes
setInterval(() => {
  cleanupRateLimitStore();
}, 5 * 60 * 1000);
