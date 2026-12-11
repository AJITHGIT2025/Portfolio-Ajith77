/**
 * Authentication & Session Security Module
 * - Verifies credentials against bcrypt hashes stored in environment variables.
 * - Issues HMAC-SHA256 signed, HTTP-only session cookies backed by a server-side session store.
 * - Provides brute-force rate limiting and route-protection middleware.
 */

const crypto = require("crypto");
const bcrypt = require("bcryptjs");

const SESSION_COOKIE_NAME = "admin_session";
const SHORT_SESSION_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours
const REMEMBER_SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

// Rate limiting: max 5 failed login attempts per 15 minutes per IP
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILED_ATTEMPTS = 5;

const activeSessions = new Map();
const failedLoginTracker = new Map();

/**
 * Checks whether required security environment variables are properly configured.
 */
function getAuthConfig() {
  const username = (process.env.ADMIN_USERNAME || "").trim();
  const email = (process.env.ADMIN_EMAIL || "").trim().toLowerCase();
  const passwordHash = (process.env.ADMIN_PASSWORD_HASH || "").trim();
  const sessionSecret = (process.env.SESSION_SECRET || "").trim();

  const isConfigured =
    Boolean(username || email) &&
    passwordHash.startsWith("$2") &&
    !passwordHash.includes("REPLACE_WITH") &&
    sessionSecret.length >= 32 &&
    !sessionSecret.includes("REPLACE_WITH");

  return {
    isConfigured,
    username,
    email,
    passwordHash,
    sessionSecret
  };
}

/**
 * Computes an HMAC-SHA256 signature for a session ID.
 */
function signSessionId(sessionId, secret) {
  return crypto.createHmac("sha256", secret).update(sessionId).digest("hex");
}

/**
 * Parses and cryptographically verifies a signed session cookie value.
 */
function verifySignedCookie(cookieValue, secret) {
  if (!cookieValue || typeof cookieValue !== "string" || !secret) {
    return null;
  }

  const parts = cookieValue.split(".");
  if (parts.length !== 2) {
    return null;
  }

  const [sessionId, providedSig] = parts;
  if (!sessionId || !providedSig) {
    return null;
  }

  const expectedSig = signSessionId(sessionId, secret);
  const providedBuf = Buffer.from(providedSig, "utf8");
  const expectedBuf = Buffer.from(expectedSig, "utf8");

  if (providedBuf.length !== expectedBuf.length) {
    return null;
  }

  if (!crypto.timingSafeEqual(providedBuf, expectedBuf)) {
    return null;
  }

  return sessionId;
}

/**
 * Constant-time string comparison for identifier matching.
 */
function safeTextEqual(a, b) {
  if (!a || !b) return false;
  const bufA = Buffer.from(String(a), "utf8");
  const bufB = Buffer.from(String(b), "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Verifies username/email and password against environment-configured hash.
 */
async function verifyCredentials(identifier, password) {
  const config = getAuthConfig();
  if (!config.isConfigured) {
    return { configured: false, valid: false };
  }

  const normalizedId = String(identifier || "").trim().toLowerCase();
  const matchesUsername = config.username && safeTextEqual(normalizedId, config.username.toLowerCase());
  const matchesEmail = config.email && safeTextEqual(normalizedId, config.email);

  // Always execute bcrypt.compare to mitigate timing side-channels
  const dummyHash = "$2a$12$C6UzMDM.H6dfI/f/IKcEeO6v7kS0K4P3hH0P5r1C9b8y9H2N6P7eW";
  const hashToCheck = matchesUsername || matchesEmail ? config.passwordHash : dummyHash;
  const passwordOk = await bcrypt.compare(String(password || ""), hashToCheck);

  return {
    configured: true,
    valid: Boolean((matchesUsername || matchesEmail) && passwordOk),
    user: {
      username: config.username || "admin",
      email: config.email
    }
  };
}

/**
 * Creates a new server-side session and returns the signed cookie value.
 */
function createSession(user, rememberMe = false) {
  const config = getAuthConfig();
  const sessionId = crypto.randomBytes(32).toString("hex");
  const ttlMs = rememberMe ? REMEMBER_SESSION_TTL_MS : SHORT_SESSION_TTL_MS;
  const now = Date.now();

  const sessionRecord = {
    sessionId,
    username: user.username,
    email: user.email,
    rememberMe: Boolean(rememberMe),
    createdAt: now,
    expiresAt: now + ttlMs
  };

  activeSessions.set(sessionId, sessionRecord);

  const signature = signSessionId(sessionId, config.sessionSecret);
  return {
    cookieValue: `${sessionId}.${signature}`,
    ttlMs,
    session: sessionRecord
  };
}

/**
 * Retrieves and validates the active session for an incoming request.
 */
function getSessionFromRequest(req) {
  const config = getAuthConfig();
  if (!config.isConfigured) {
    return null;
  }

  const rawCookie = req.cookies?.[SESSION_COOKIE_NAME];
  const sessionId = verifySignedCookie(rawCookie, config.sessionSecret);
  if (!sessionId) {
    return null;
  }

  const session = activeSessions.get(sessionId);
  if (!session) {
    return null;
  }

  if (Date.now() > session.expiresAt) {
    activeSessions.delete(sessionId);
    return null;
  }

  return session;
}

/**
 * Removes a session from the server-side store.
 */
function destroySession(req) {
  const config = getAuthConfig();
  const rawCookie = req.cookies?.[SESSION_COOKIE_NAME];
  const sessionId = verifySignedCookie(rawCookie, config.sessionSecret);
  if (sessionId) {
    activeSessions.delete(sessionId);
  }
}

/**
 * Sets the HTTP-only session cookie on the response.
 */
function setSessionCookie(res, cookieValue, ttlMs, rememberMe) {
  const options = {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
    path: "/"
  };

  if (rememberMe) {
    options.maxAge = ttlMs;
  }

  res.cookie(SESSION_COOKIE_NAME, cookieValue, options);
}

/**
 * Clears the HTTP-only session cookie.
 */
function clearSessionCookie(res) {
  res.clearCookie(SESSION_COOKIE_NAME, {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
    path: "/"
  });
}

/**
 * Middleware protecting admin API routes.
 */
function requireAdminAuth(req, res, next) {
  const session = getSessionFromRequest(req);
  if (!session) {
    return res.status(401).json({
      error: "Authentication required. Please sign in to continue."
    });
  }

  req.adminSession = session;
  next();
}

/**
 * Basic IP-based brute-force protection for login attempts.
 */
function getClientIp(req) {
  return req.ip || req.socket?.remoteAddress || "unknown";
}

function checkLoginRateLimit(req, res, next) {
  const ip = getClientIp(req);
  const entry = failedLoginTracker.get(ip);

  if (entry) {
    if (Date.now() - entry.firstAttemptAt > RATE_LIMIT_WINDOW_MS) {
      failedLoginTracker.delete(ip);
    } else if (entry.count >= MAX_FAILED_ATTEMPTS) {
      const retryMinutes = Math.ceil(
        (RATE_LIMIT_WINDOW_MS - (Date.now() - entry.firstAttemptAt)) / 60000
      );
      return res.status(429).json({
        error: `Too many failed login attempts. Please try again in ${retryMinutes} minute(s).`
      });
    }
  }
  next();
}

function recordFailedLogin(req) {
  const ip = getClientIp(req);
  const existing = failedLoginTracker.get(ip);
  if (!existing || Date.now() - existing.firstAttemptAt > RATE_LIMIT_WINDOW_MS) {
    failedLoginTracker.set(ip, { count: 1, firstAttemptAt: Date.now() });
  } else {
    existing.count += 1;
  }
}

function clearFailedLogins(req) {
  failedLoginTracker.delete(getClientIp(req));
}

module.exports = {
  SESSION_COOKIE_NAME,
  getAuthConfig,
  verifyCredentials,
  createSession,
  getSessionFromRequest,
  destroySession,
  setSessionCookie,
  clearSessionCookie,
  requireAdminAuth,
  checkLoginRateLimit,
  recordFailedLogin,
  clearFailedLogins
};
