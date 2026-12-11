/**
 * Express Server for Portfolio & Secure Admin Portal
 * Serves the static resume website, protects admin routes with HTTP-only
 * session cookies, and persists portfolio & resume updates.
 */

const fs = require("fs");
const path = require("path");
const express = require("express");
const cookieParser = require("cookie-parser");
const multer = require("multer");
const dotenv = require("dotenv");

dotenv.config({ path: path.join(__dirname, ".env") });

const {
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
} = require("./auth");

const app = express();
const PORT = Number(process.env.PORT) || 3000;

const ROOT_DIR = path.resolve(__dirname, "..");
const DATA_FILE = path.join(__dirname, "data", "portfolio.json");
const RESUME_PDF_PATH = path.join(ROOT_DIR, "assets", "resume.pdf");

const EMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;

/* --------------------------------------------------------------------------
   Helpers: Portfolio JSON Persistence & Resume Metadata
   -------------------------------------------------------------------------- */
function readPortfolioData() {
  const raw = fs.readFileSync(DATA_FILE, "utf8");
  return JSON.parse(raw);
}

function writePortfolioData(data) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2), "utf8");
}

function getResumeMeta() {
  if (!fs.existsSync(RESUME_PDF_PATH)) {
    return { exists: false, sizeBytes: 0, updatedAt: null };
  }
  const stats = fs.statSync(RESUME_PDF_PATH);
  return {
    exists: true,
    sizeBytes: stats.size,
    updatedAt: stats.mtime.toISOString(),
    path: "assets/resume.pdf"
  };
}

/* --------------------------------------------------------------------------
   Multer Setup for Resume PDF Upload (Memory Buffer + Magic-Byte Check)
   -------------------------------------------------------------------------- */
const uploadResume = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB max
  fileFilter: (_req, file, cb) => {
    const isPdfMime = file.mimetype === "application/pdf";
    const isPdfExt = path.extname(file.originalname || "").toLowerCase() === ".pdf";
    if (!isPdfMime || !isPdfExt) {
      return cb(new Error("Only valid PDF files (.pdf) are allowed."));
    }
    cb(null, true);
  }
});

/* --------------------------------------------------------------------------
   Global Middleware & Security Headers
   -------------------------------------------------------------------------- */
app.disable("x-powered-by");
app.use(express.json({ limit: "1mb" }));
app.use(cookieParser());

app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");

  // Never serve backend files, .env, or dotfiles publicly
  const normalizedPath = req.path.toLowerCase();
  if (
    normalizedPath.startsWith("/server") ||
    normalizedPath.includes("/.") ||
    normalizedPath.endsWith(".env")
  ) {
    return res.status(403).send("Forbidden");
  }

  next();
});

// Server-side protection for admin-dashboard.html
app.get("/admin-dashboard.html", (req, res, next) => {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
  const session = getSessionFromRequest(req);
  if (!session) {
    return res.redirect(302, "/admin-login.html?reason=auth_required");
  }
  next();
});

// Serve static frontend files from project root
app.use(express.static(ROOT_DIR));

/* --------------------------------------------------------------------------
   Public Portfolio Read Endpoint
   -------------------------------------------------------------------------- */
app.get("/api/portfolio", (_req, res) => {
  res.setHeader("Cache-Control", "no-store");
  try {
    const portfolio = readPortfolioData();
    res.json({
      ...portfolio,
      resume: getResumeMeta()
    });
  } catch (err) {
    res.status(500).json({ error: "Unable to load portfolio data." });
  }
});

/* --------------------------------------------------------------------------
   Authentication Endpoints
   -------------------------------------------------------------------------- */
app.post("/api/auth/login", checkLoginRateLimit, async (req, res) => {
  res.setHeader("Cache-Control", "no-store");

  const { identifier, password, rememberMe } = req.body || {};
  const trimmedId = String(identifier || "").trim();
  const rawPassword = String(password || "");

  if (!trimmedId || !rawPassword) {
    return res.status(400).json({
      error: "Username or email and password are required."
    });
  }

  if (trimmedId.includes("@") && !EMAIL_REGEX.test(trimmedId)) {
    return res.status(400).json({
      error: "Please enter a valid email address."
    });
  }

  const result = await verifyCredentials(trimmedId, rawPassword);

  if (!result.configured) {
    return res.status(503).json({
      error:
        "Server authentication is not configured. Copy server/.env.example to server/.env and set ADMIN_PASSWORD_HASH and SESSION_SECRET."
    });
  }

  if (!result.valid) {
    recordFailedLogin(req);
    return res.status(401).json({
      error: "Invalid username/email or password."
    });
  }

  clearFailedLogins(req);
  const { cookieValue, ttlMs, session } = createSession(result.user, Boolean(rememberMe));
  setSessionCookie(res, cookieValue, ttlMs, Boolean(rememberMe));

  return res.json({
    authenticated: true,
    user: {
      username: session.username,
      email: session.email
    },
    expiresAt: session.expiresAt
  });
});

app.get("/api/auth/session", (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const session = getSessionFromRequest(req);
  if (!session) {
    return res.status(401).json({ authenticated: false });
  }

  return res.json({
    authenticated: true,
    user: {
      username: session.username,
      email: session.email
    },
    rememberMe: session.rememberMe,
    expiresAt: session.expiresAt
  });
});

app.post("/api/auth/logout", (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  destroySession(req);
  clearSessionCookie(res);
  return res.json({ success: true, message: "Signed out successfully." });
});

/* --------------------------------------------------------------------------
   Protected Admin Management API Routes
   -------------------------------------------------------------------------- */
app.get("/api/admin/dashboard", requireAdminAuth, (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  try {
    const portfolio = readPortfolioData();
    res.json({
      user: {
        username: req.adminSession.username,
        email: req.adminSession.email
      },
      portfolio,
      resume: getResumeMeta()
    });
  } catch {
    res.status(500).json({ error: "Failed to read portfolio data." });
  }
});

app.put("/api/admin/profile", requireAdminAuth, (req, res) => {
  const {
    name,
    initials,
    title,
    greeting,
    availability,
    heroSummary,
    aboutParagraph1,
    aboutParagraph2,
    location,
    degree,
    focus
  } = req.body || {};

  if (!name || !title || !location || !degree) {
    return res.status(400).json({
      error: "Name, title, location, and degree are required."
    });
  }

  const portfolio = readPortfolioData();
  portfolio.profile = {
    name: String(name).trim(),
    initials: String(initials || name.slice(0, 2)).trim().toUpperCase(),
    title: String(title).trim(),
    greeting: String(greeting || "Hello, I'm").trim(),
    availability: String(availability || "").trim(),
    heroSummary: String(heroSummary || "").trim(),
    aboutParagraph1: String(aboutParagraph1 || "").trim(),
    aboutParagraph2: String(aboutParagraph2 || "").trim(),
    location: String(location).trim(),
    degree: String(degree).trim(),
    focus: String(focus || "").trim()
  };

  writePortfolioData(portfolio);
  res.json({ message: "Profile updated successfully.", profile: portfolio.profile });
});

app.put("/api/admin/education", requireAdminAuth, (req, res) => {
  const { education } = req.body || {};
  if (!Array.isArray(education)) {
    return res.status(400).json({ error: "Education payload must be an array." });
  }

  const sanitized = education
    .filter((item) => item && item.degree && item.institution)
    .map((item, idx) => ({
      id: String(item.id || `edu-${Date.now()}-${idx}`),
      degree: String(item.degree).trim(),
      institution: String(item.institution).trim(),
      years: String(item.years || "").trim(),
      score: String(item.score || "").trim(),
      description: String(item.description || "").trim(),
      coursework: Array.isArray(item.coursework)
        ? item.coursework.map((c) => String(c).trim()).filter(Boolean)
        : [],
      featured: Boolean(item.featured)
    }));

  const portfolio = readPortfolioData();
  portfolio.education = sanitized;
  writePortfolioData(portfolio);
  res.json({ message: "Education updated successfully.", education: sanitized });
});

app.put("/api/admin/skills", requireAdminAuth, (req, res) => {
  const { skills } = req.body || {};
  if (!Array.isArray(skills)) {
    return res.status(400).json({ error: "Skills payload must be an array." });
  }

  const sanitized = skills
    .filter((cat) => cat && cat.category && Array.isArray(cat.items))
    .map((cat, idx) => ({
      id: String(cat.id || `cat-${idx}`),
      category: String(cat.category).trim(),
      subtitle: String(cat.subtitle || "").trim(),
      icon: String(cat.icon || "bi-code-square").trim(),
      items: cat.items
        .filter((skill) => skill && skill.name)
        .map((skill) => ({
          name: String(skill.name).trim(),
          level: Math.min(100, Math.max(10, Number(skill.level) || 75))
        }))
    }));

  const portfolio = readPortfolioData();
  portfolio.skills = sanitized;
  writePortfolioData(portfolio);
  res.json({ message: "Technical skills updated successfully.", skills: sanitized });
});

app.put("/api/admin/projects", requireAdminAuth, (req, res) => {
  const { projects } = req.body || {};
  if (!Array.isArray(projects)) {
    return res.status(400).json({ error: "Projects payload must be an array." });
  }

  const sanitized = projects
    .filter((p) => p && p.title && p.description)
    .map((p, idx) => ({
      id: String(p.id || `proj-${Date.now()}-${idx}`),
      category: String(p.category || "Software Engineering").trim(),
      title: String(p.title).trim(),
      description: String(p.description).trim(),
      image: String(p.image || "assets/images/project-code-arena.svg").trim(),
      tech: Array.isArray(p.tech) ? p.tech.map((t) => String(t).trim()).filter(Boolean) : [],
      github: String(p.github || "https://github.com/").trim(),
      highlights: Array.isArray(p.highlights)
        ? p.highlights.map((h) => String(h).trim()).filter(Boolean)
        : []
    }));

  const portfolio = readPortfolioData();
  portfolio.projects = sanitized;
  writePortfolioData(portfolio);
  res.json({ message: "Projects updated successfully.", projects: sanitized });
});

app.put("/api/admin/certifications", requireAdminAuth, (req, res) => {
  const { certifications, achievements } = req.body || {};
  if (!Array.isArray(certifications) || !Array.isArray(achievements)) {
    return res.status(400).json({
      error: "Both certifications and achievements arrays are required."
    });
  }

  const sanitizedCerts = certifications
    .filter((c) => c && c.title && c.issuer)
    .map((c, idx) => ({
      id: String(c.id || `cert-${Date.now()}-${idx}`),
      issuer: String(c.issuer).trim(),
      year: String(c.year || "").trim(),
      title: String(c.title).trim(),
      description: String(c.description || "").trim(),
      credentialId: String(c.credentialId || "").trim(),
      icon: String(c.icon || "bi-patch-check-fill").trim()
    }));

  const sanitizedAchievements = achievements
    .filter((a) => a && a.title)
    .map((a, idx) => ({
      id: String(a.id || `ach-${Date.now()}-${idx}`),
      title: String(a.title).trim(),
      description: String(a.description || "").trim(),
      icon: String(a.icon || "bi-award-fill").trim()
    }));

  const portfolio = readPortfolioData();
  portfolio.certifications = sanitizedCerts;
  portfolio.achievements = sanitizedAchievements;
  writePortfolioData(portfolio);

  res.json({
    message: "Certifications and achievements updated successfully.",
    certifications: sanitizedCerts,
    achievements: sanitizedAchievements
  });
});

app.put("/api/admin/contact", requireAdminAuth, (req, res) => {
  const { email, github, linkedin, availabilityNote } = req.body || {};
  const trimmedEmail = String(email || "").trim();

  if (!EMAIL_REGEX.test(trimmedEmail)) {
    return res.status(400).json({ error: "Please provide a valid contact email address." });
  }

  const portfolio = readPortfolioData();
  portfolio.contact = {
    email: trimmedEmail,
    github: String(github || "").trim(),
    linkedin: String(linkedin || "").trim(),
    availabilityNote: String(availabilityNote || "").trim()
  };

  writePortfolioData(portfolio);
  res.json({ message: "Contact information updated successfully.", contact: portfolio.contact });
});

app.post(
  "/api/admin/resume",
  requireAdminAuth,
  (req, res, next) => {
    uploadResume.single("resume")(req, res, (err) => {
      if (err) {
        return res.status(400).json({ error: err.message || "Invalid file upload." });
      }
      next();
    });
  },
  (req, res) => {
    if (!req.file || !req.file.buffer) {
      return res.status(400).json({ error: "Please choose a PDF file to upload." });
    }

    // Verify PDF magic header (%PDF-)
    const header = req.file.buffer.subarray(0, 5).toString("ascii");
    if (header !== "%PDF-") {
      return res.status(400).json({
        error: "The uploaded file is not a valid PDF document."
      });
    }

    fs.mkdirSync(path.dirname(RESUME_PDF_PATH), { recursive: true });
    fs.writeFileSync(RESUME_PDF_PATH, req.file.buffer);

    return res.json({
      message: "Resume PDF uploaded and updated successfully.",
      resume: getResumeMeta()
    });
  }
);

/* --------------------------------------------------------------------------
   Start Server
   -------------------------------------------------------------------------- */
app.listen(PORT, () => {
  const authStatus = getAuthConfig().isConfigured
    ? "configured"
    : "NOT configured (copy server/.env.example -> server/.env)";
  console.log(`Portfolio & Admin Server listening on http://localhost:${PORT}`);
  console.log(`Admin auth status: ${authStatus}`);
});
