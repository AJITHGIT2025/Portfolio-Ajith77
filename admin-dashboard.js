/**
 * Admin Dashboard Controller
 * - Enforces server-verified HTTP-only session authentication on load
 * - Loads portfolio content & allows editing Profile, Education, Skills,
 *   Projects, Certifications/Achievements, Contact Info, and Resume PDF
 * - Handles secure logout
 */

document.addEventListener("DOMContentLoaded", () => {
  "use strict";

  const PANEL_TITLES = {
    overview: ["Dashboard Overview", "Manage your resume content, projects, and PDF document."],
    profile: ["Edit Profile", "Update your hero introduction, summary bio, and academic details."],
    education: ["Manage Education", "Add, edit, or remove academic qualifications."],
    skills: ["Technical Skills", "Update skill proficiency bars and category items."],
    projects: ["Manage Projects", "Edit project cards, tech tags, and GitHub links."],
    certifications: ["Certifications & Achievements", "Maintain verified credentials and milestones."],
    contact: ["Contact Information", "Update public email, GitHub, LinkedIn, and availability note."],
    resume: ["Upload Resume PDF", "Replace assets/resume.pdf used on the public portfolio."]
  };

  let portfolioState = null;

  const sidebar = document.getElementById("dashboardSidebar");
  const openSidebarBtn = document.getElementById("openSidebarBtn");
  const closeSidebarBtn = document.getElementById("closeSidebarBtn");
  const panelHeading = document.getElementById("panelHeading");
  const panelSubheading = document.getElementById("panelSubheading");
  const dashboardToast = document.getElementById("dashboardToast");

  /* ------------------------------------------------------------------------
     Helpers: Toast, Escaping, API Request Wrapper
     ------------------------------------------------------------------------ */
  const showToast = (type, message) => {
    dashboardToast.className = `alert alert-${type} mb-0 py-2 small`;
    dashboardToast.textContent = message;
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const escapeAttr = (str) =>
    String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/"/g, "&quot;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");

  const apiFetch = async (url, options = {}) => {
    const response = await fetch(url, {
      credentials: "same-origin",
      ...options
    });

    if (response.status === 401) {
      window.location.replace("admin-login.html?reason=auth_required");
      throw new Error("Unauthorized");
    }

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data.error || "Request failed.");
    }
    return data;
  };

  /* ------------------------------------------------------------------------
     1. Panel Navigation & Mobile Sidebar
     ------------------------------------------------------------------------ */
  const switchPanel = (panelName) => {
    document.querySelectorAll(".dashboard-panel").forEach((el) => {
      el.classList.toggle("d-none", el.id !== `panel-${panelName}`);
    });

    document.querySelectorAll(".sidebar-link").forEach((btn) => {
      btn.classList.toggle("active", btn.getAttribute("data-panel") === panelName);
    });

    const [title, subtitle] = PANEL_TITLES[panelName] || PANEL_TITLES.overview;
    panelHeading.textContent = title;
    panelSubheading.textContent = subtitle;

    if (sidebar) sidebar.classList.remove("is-open");
  };

  document.querySelectorAll(".sidebar-link, .js-jump-panel").forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = btn.getAttribute("data-panel");
      if (target) switchPanel(target);
    });
  });

  if (openSidebarBtn && sidebar) {
    openSidebarBtn.addEventListener("click", () => sidebar.classList.add("is-open"));
  }
  if (closeSidebarBtn && sidebar) {
    closeSidebarBtn.addEventListener("click", () => sidebar.classList.remove("is-open"));
  }

  /* ------------------------------------------------------------------------
     2. Render Dashboard Data into Forms & Lists
     ------------------------------------------------------------------------ */
  const updateOverviewStats = (data) => {
    const p = data.portfolio;
    document.getElementById("statProjectsCount").textContent = String(p.projects.length);
    document.getElementById("statSkillsCount").textContent = String(p.skills.length);
    document.getElementById("statEducationCount").textContent = String(p.education.length);
    document.getElementById("statCertsCount").textContent = String(p.certifications.length);

    const resumeText = data.resume?.exists
      ? `${(data.resume.sizeBytes / 1024).toFixed(1)} KB (Updated ${new Date(data.resume.updatedAt).toLocaleDateString()})`
      : "Not uploaded";
    document.getElementById("overviewResumeStatus").textContent = resumeText;
    document.getElementById("resumeMetaDetails").textContent = resumeText;
  };

  const populateProfileForm = (profile) => {
    document.getElementById("profName").value = profile.name || "";
    document.getElementById("profInitials").value = profile.initials || "";
    document.getElementById("profGreeting").value = profile.greeting || "";
    document.getElementById("profTitle").value = profile.title || "";
    document.getElementById("profAvailability").value = profile.availability || "";
    document.getElementById("profHeroSummary").value = profile.heroSummary || "";
    document.getElementById("profAbout1").value = profile.aboutParagraph1 || "";
    document.getElementById("profAbout2").value = profile.aboutParagraph2 || "";
    document.getElementById("profLocation").value = profile.location || "";
    document.getElementById("profDegree").value = profile.degree || "";
    document.getElementById("profFocus").value = profile.focus || "";
  };

  const populateContactForm = (contact) => {
    document.getElementById("cfgEmail").value = contact.email || "";
    document.getElementById("cfgGithub").value = contact.github || "";
    document.getElementById("cfgLinkedin").value = contact.linkedin || "";
    document.getElementById("cfgAvailabilityNote").value = contact.availabilityNote || "";
  };

  const renderEducationEditor = () => {
    const container = document.getElementById("educationListContainer");
    container.innerHTML = "";
    portfolioState.education.forEach((edu, index) => {
      const card = document.createElement("div");
      card.className = "dash-card p-3";
      card.innerHTML = `
        <div class="d-flex justify-content-between align-items-center mb-2">
          <strong class="text-navy small">Education Entry #${index + 1}</strong>
          <button type="button" class="btn btn-sm btn-outline-danger js-remove-edu" data-idx="${index}">
            <i class="bi bi-trash" aria-hidden="true"></i> Remove
          </button>
        </div>
        <div class="row g-2">
          <div class="col-md-6">
            <label class="form-label small fw-semibold mb-1">Degree Name</label>
            <input type="text" class="form-control form-control-sm edu-degree" value="${escapeAttr(edu.degree)}" />
          </div>
          <div class="col-md-6">
            <label class="form-label small fw-semibold mb-1">Institution</label>
            <input type="text" class="form-control form-control-sm edu-inst" value="${escapeAttr(edu.institution)}" />
          </div>
          <div class="col-md-4">
            <label class="form-label small fw-semibold mb-1">Years</label>
            <input type="text" class="form-control form-control-sm edu-years" value="${escapeAttr(edu.years)}" />
          </div>
          <div class="col-md-4">
            <label class="form-label small fw-semibold mb-1">CGPA / Percentage</label>
            <input type="text" class="form-control form-control-sm edu-score" value="${escapeAttr(edu.score)}" />
          </div>
          <div class="col-md-4">
            <label class="form-label small fw-semibold mb-1">Coursework (comma separated)</label>
            <input type="text" class="form-control form-control-sm edu-coursework" value="${escapeAttr((edu.coursework || []).join(", "))}" />
          </div>
          <div class="col-12">
            <label class="form-label small fw-semibold mb-1">Description</label>
            <textarea class="form-control form-control-sm edu-desc" rows="2">${escapeAttr(edu.description)}</textarea>
          </div>
        </div>
      `;
      container.appendChild(card);
    });

    container.querySelectorAll(".js-remove-edu").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.getAttribute("data-idx"));
        portfolioState.education.splice(idx, 1);
        renderEducationEditor();
      });
    });
  };

  const renderSkillsEditor = () => {
    const container = document.getElementById("skillsListContainer");
    container.innerHTML = "";
    portfolioState.skills.forEach((cat, catIdx) => {
      const col = document.createElement("div");
      col.className = "col-lg-6";
      const itemsHtml = cat.items
        .map(
          (sk, skIdx) => `
          <div class="d-flex gap-2 align-items-center mb-2 skill-row" data-cat="${catIdx}" data-sk="${skIdx}">
            <input type="text" class="form-control form-control-sm skill-item-name" value="${escapeAttr(sk.name)}" placeholder="Skill" />
            <input type="number" min="10" max="100" class="form-control form-control-sm skill-item-level" style="max-width: 85px;" value="${escapeAttr(sk.level)}" />
            <button type="button" class="btn btn-sm btn-outline-danger js-remove-skill" data-cat="${catIdx}" data-sk="${skIdx}" aria-label="Remove skill">
              <i class="bi bi-x-lg" aria-hidden="true"></i>
            </button>
          </div>`
        )
        .join("");

      col.innerHTML = `
        <div class="dash-card p-3 h-100" data-cat-idx="${catIdx}">
          <div class="d-flex justify-content-between align-items-center mb-2">
            <strong class="text-navy">${escapeAttr(cat.category)}</strong>
            <button type="button" class="btn btn-sm btn-outline-navy js-add-skill" data-cat="${catIdx}">
              <i class="bi bi-plus" aria-hidden="true"></i> Add Skill
            </button>
          </div>
          <div class="skill-rows-wrap">${itemsHtml}</div>
        </div>
      `;
      container.appendChild(col);
    });

    container.querySelectorAll(".js-add-skill").forEach((btn) => {
      btn.addEventListener("click", () => {
        syncSkillsFromDom();
        const catIdx = Number(btn.getAttribute("data-cat"));
        portfolioState.skills[catIdx].items.push({ name: "New Skill", level: 80 });
        renderSkillsEditor();
      });
    });

    container.querySelectorAll(".js-remove-skill").forEach((btn) => {
      btn.addEventListener("click", () => {
        syncSkillsFromDom();
        const catIdx = Number(btn.getAttribute("data-cat"));
        const skIdx = Number(btn.getAttribute("data-sk"));
        portfolioState.skills[catIdx].items.splice(skIdx, 1);
        renderSkillsEditor();
      });
    });
  };

  const syncSkillsFromDom = () => {
    const cards = document.querySelectorAll("#skillsListContainer [data-cat-idx]");
    cards.forEach((card) => {
      const catIdx = Number(card.getAttribute("data-cat-idx"));
      const rows = card.querySelectorAll(".skill-row");
      portfolioState.skills[catIdx].items = Array.from(rows).map((row) => ({
        name: row.querySelector(".skill-item-name").value.trim(),
        level: Number(row.querySelector(".skill-item-level").value) || 75
      }));
    });
  };

  const renderProjectsEditor = () => {
    const container = document.getElementById("projectsListContainer");
    container.innerHTML = "";
    portfolioState.projects.forEach((proj, idx) => {
      const card = document.createElement("div");
      card.className = "dash-card p-3";
      card.innerHTML = `
        <div class="d-flex justify-content-between align-items-center mb-2">
          <strong class="text-navy small">Project #${idx + 1}</strong>
          <button type="button" class="btn btn-sm btn-outline-danger js-remove-proj" data-idx="${idx}">
            <i class="bi bi-trash" aria-hidden="true"></i> Remove
          </button>
        </div>
        <div class="row g-2">
          <div class="col-md-8">
            <label class="form-label small fw-semibold mb-1">Project Title</label>
            <input type="text" class="form-control form-control-sm proj-title" value="${escapeAttr(proj.title)}" />
          </div>
          <div class="col-md-4">
            <label class="form-label small fw-semibold mb-1">Category</label>
            <input type="text" class="form-control form-control-sm proj-cat" value="${escapeAttr(proj.category)}" />
          </div>
          <div class="col-12">
            <label class="form-label small fw-semibold mb-1">Description</label>
            <textarea class="form-control form-control-sm proj-desc" rows="2">${escapeAttr(proj.description)}</textarea>
          </div>
          <div class="col-md-6">
            <label class="form-label small fw-semibold mb-1">Technologies (comma separated)</label>
            <input type="text" class="form-control form-control-sm proj-tech" value="${escapeAttr((proj.tech || []).join(", "))}" />
          </div>
          <div class="col-md-6">
            <label class="form-label small fw-semibold mb-1">GitHub URL</label>
            <input type="url" class="form-control form-control-sm proj-github" value="${escapeAttr(proj.github)}" />
          </div>
        </div>
      `;
      container.appendChild(card);
    });

    container.querySelectorAll(".js-remove-proj").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.getAttribute("data-idx"));
        portfolioState.projects.splice(idx, 1);
        renderProjectsEditor();
      });
    });
  };

  const renderCertsEditor = () => {
    const certsContainer = document.getElementById("certsListContainer");
    const achContainer = document.getElementById("achievementsListContainer");
    certsContainer.innerHTML = "";
    achContainer.innerHTML = "";

    portfolioState.certifications.forEach((cert, idx) => {
      const card = document.createElement("div");
      card.className = "dash-card p-3";
      card.innerHTML = `
        <div class="d-flex justify-content-between align-items-center mb-2">
          <strong class="text-navy small">Certification #${idx + 1}</strong>
          <button type="button" class="btn btn-sm btn-outline-danger js-remove-cert" data-idx="${idx}">Remove</button>
        </div>
        <div class="row g-2">
          <div class="col-md-5">
            <input type="text" class="form-control form-control-sm cert-title" placeholder="Title" value="${escapeAttr(cert.title)}" />
          </div>
          <div class="col-md-3">
            <input type="text" class="form-control form-control-sm cert-issuer" placeholder="Issuer" value="${escapeAttr(cert.issuer)}" />
          </div>
          <div class="col-md-2">
            <input type="text" class="form-control form-control-sm cert-year" placeholder="Year" value="${escapeAttr(cert.year)}" />
          </div>
          <div class="col-md-2">
            <input type="text" class="form-control form-control-sm cert-id" placeholder="Credential ID" value="${escapeAttr(cert.credentialId)}" />
          </div>
          <div class="col-12">
            <input type="text" class="form-control form-control-sm cert-desc" placeholder="Description" value="${escapeAttr(cert.description)}" />
          </div>
        </div>
      `;
      certsContainer.appendChild(card);
    });

    portfolioState.achievements.forEach((ach, idx) => {
      const card = document.createElement("div");
      card.className = "dash-card p-3";
      card.innerHTML = `
        <div class="d-flex justify-content-between align-items-center mb-2">
          <strong class="text-navy small">Achievement #${idx + 1}</strong>
          <button type="button" class="btn btn-sm btn-outline-danger js-remove-ach" data-idx="${idx}">Remove</button>
        </div>
        <div class="row g-2">
          <div class="col-md-4">
            <input type="text" class="form-control form-control-sm ach-title" placeholder="Title" value="${escapeAttr(ach.title)}" />
          </div>
          <div class="col-md-8">
            <input type="text" class="form-control form-control-sm ach-desc" placeholder="Description" value="${escapeAttr(ach.description)}" />
          </div>
        </div>
      `;
      achContainer.appendChild(card);
    });

    certsContainer.querySelectorAll(".js-remove-cert").forEach((btn) => {
      btn.addEventListener("click", () => {
        portfolioState.certifications.splice(Number(btn.getAttribute("data-idx")), 1);
        renderCertsEditor();
      });
    });

    achContainer.querySelectorAll(".js-remove-ach").forEach((btn) => {
      btn.addEventListener("click", () => {
        portfolioState.achievements.splice(Number(btn.getAttribute("data-idx")), 1);
        renderCertsEditor();
      });
    });
  };

  /* ------------------------------------------------------------------------
     3. Save Handlers
     ------------------------------------------------------------------------ */
  document.getElementById("profileForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      const res = await apiFetch("/api/admin/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: document.getElementById("profName").value,
          initials: document.getElementById("profInitials").value,
          greeting: document.getElementById("profGreeting").value,
          title: document.getElementById("profTitle").value,
          availability: document.getElementById("profAvailability").value,
          heroSummary: document.getElementById("profHeroSummary").value,
          aboutParagraph1: document.getElementById("profAbout1").value,
          aboutParagraph2: document.getElementById("profAbout2").value,
          location: document.getElementById("profLocation").value,
          degree: document.getElementById("profDegree").value,
          focus: document.getElementById("profFocus").value
        })
      });
      portfolioState.profile = res.profile;
      showToast("success", res.message);
    } catch (err) {
      showToast("danger", err.message);
    }
  });

  document.getElementById("addEducationBtn").addEventListener("click", () => {
    portfolioState.education.push({
      id: `edu-${Date.now()}`,
      degree: "New Degree / Certificate",
      institution: "Institution Name",
      years: "2024 – 2026",
      score: "CGPA / %",
      description: "",
      coursework: [],
      featured: false
    });
    renderEducationEditor();
  });

  document.getElementById("saveEducationBtn").addEventListener("click", async () => {
    const cards = document.querySelectorAll("#educationListContainer .dash-card");
    const updated = Array.from(cards).map((card, idx) => ({
      id: portfolioState.education[idx]?.id || `edu-${idx}`,
      degree: card.querySelector(".edu-degree").value,
      institution: card.querySelector(".edu-inst").value,
      years: card.querySelector(".edu-years").value,
      score: card.querySelector(".edu-score").value,
      coursework: card
        .querySelector(".edu-coursework")
        .value.split(",")
        .map((s) => s.trim())
        .filter(Boolean),
      description: card.querySelector(".edu-desc").value,
      featured: idx === 0
    }));

    try {
      const res = await apiFetch("/api/admin/education", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ education: updated })
      });
      portfolioState.education = res.education;
      document.getElementById("statEducationCount").textContent = String(res.education.length);
      showToast("success", res.message);
    } catch (err) {
      showToast("danger", err.message);
    }
  });

  document.getElementById("saveSkillsBtn").addEventListener("click", async () => {
    syncSkillsFromDom();
    try {
      const res = await apiFetch("/api/admin/skills", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ skills: portfolioState.skills })
      });
      portfolioState.skills = res.skills;
      showToast("success", res.message);
    } catch (err) {
      showToast("danger", err.message);
    }
  });

  document.getElementById("addProjectBtn").addEventListener("click", () => {
    portfolioState.projects.push({
      id: `proj-${Date.now()}`,
      category: "Software Engineering",
      title: "New Project",
      description: "Project summary...",
      image: "assets/images/project-code-arena.svg",
      tech: ["JavaScript", "HTML5"],
      github: "https://github.com/ajithc-dev",
      highlights: []
    });
    renderProjectsEditor();
  });

  document.getElementById("saveProjectsBtn").addEventListener("click", async () => {
    const cards = document.querySelectorAll("#projectsListContainer .dash-card");
    const updated = Array.from(cards).map((card, idx) => ({
      ...(portfolioState.projects[idx] || {}),
      id: portfolioState.projects[idx]?.id || `proj-${idx}`,
      title: card.querySelector(".proj-title").value,
      category: card.querySelector(".proj-cat").value,
      description: card.querySelector(".proj-desc").value,
      tech: card
        .querySelector(".proj-tech")
        .value.split(",")
        .map((t) => t.trim())
        .filter(Boolean),
      github: card.querySelector(".proj-github").value
    }));

    try {
      const res = await apiFetch("/api/admin/projects", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projects: updated })
      });
      portfolioState.projects = res.projects;
      document.getElementById("statProjectsCount").textContent = String(res.projects.length);
      showToast("success", res.message);
    } catch (err) {
      showToast("danger", err.message);
    }
  });

  document.getElementById("addCertBtn").addEventListener("click", () => {
    portfolioState.certifications.push({
      id: `cert-${Date.now()}`,
      title: "New Certification",
      issuer: "Issuer",
      year: "2026",
      credentialId: "CERT-NEW",
      description: "",
      icon: "bi-patch-check-fill"
    });
    renderCertsEditor();
  });

  document.getElementById("addAchievementBtn").addEventListener("click", () => {
    portfolioState.achievements.push({
      id: `ach-${Date.now()}`,
      title: "New Achievement",
      description: "",
      icon: "bi-award-fill"
    });
    renderCertsEditor();
  });

  document.getElementById("saveCertsBtn").addEventListener("click", async () => {
    const certCards = document.querySelectorAll("#certsListContainer .dash-card");
    const certs = Array.from(certCards).map((card, idx) => ({
      ...(portfolioState.certifications[idx] || {}),
      title: card.querySelector(".cert-title").value,
      issuer: card.querySelector(".cert-issuer").value,
      year: card.querySelector(".cert-year").value,
      credentialId: card.querySelector(".cert-id").value,
      description: card.querySelector(".cert-desc").value
    }));

    const achCards = document.querySelectorAll("#achievementsListContainer .dash-card");
    const achs = Array.from(achCards).map((card, idx) => ({
      ...(portfolioState.achievements[idx] || {}),
      title: card.querySelector(".ach-title").value,
      description: card.querySelector(".ach-desc").value
    }));

    try {
      const res = await apiFetch("/api/admin/certifications", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ certifications: certs, achievements: achs })
      });
      portfolioState.certifications = res.certifications;
      portfolioState.achievements = res.achievements;
      document.getElementById("statCertsCount").textContent = String(res.certifications.length);
      showToast("success", res.message);
    } catch (err) {
      showToast("danger", err.message);
    }
  });

  document.getElementById("contactInfoForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      const res = await apiFetch("/api/admin/contact", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: document.getElementById("cfgEmail").value,
          github: document.getElementById("cfgGithub").value,
          linkedin: document.getElementById("cfgLinkedin").value,
          availabilityNote: document.getElementById("cfgAvailabilityNote").value
        })
      });
      portfolioState.contact = res.contact;
      showToast("success", res.message);
    } catch (err) {
      showToast("danger", err.message);
    }
  });

  document.getElementById("resumeUploadForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const fileInput = document.getElementById("resumeFileInput");
    const file = fileInput.files?.[0];
    if (!file) {
      showToast("warning", "Please select a PDF file first.");
      return;
    }

    const formData = new FormData();
    formData.append("resume", file);

    try {
      const res = await apiFetch("/api/admin/resume", {
        method: "POST",
        body: formData
      });
      const resumeText = `${(res.resume.sizeBytes / 1024).toFixed(1)} KB (Updated ${new Date(res.resume.updatedAt).toLocaleDateString()})`;
      document.getElementById("overviewResumeStatus").textContent = resumeText;
      document.getElementById("resumeMetaDetails").textContent = resumeText;
      fileInput.value = "";
      showToast("success", res.message);
    } catch (err) {
      showToast("danger", err.message);
    }
  });

  /* ------------------------------------------------------------------------
     4. Logout Handler
     ------------------------------------------------------------------------ */
  document.querySelectorAll(".js-logout-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      try {
        await fetch("/api/auth/logout", {
          method: "POST",
          credentials: "same-origin"
        });
      } finally {
        window.location.replace("admin-login.html?loggedOut=1");
      }
    });
  });

  /* ------------------------------------------------------------------------
     5. Bootstrap Session Gate & Load Initial Dashboard Data
     ------------------------------------------------------------------------ */
  const initDashboard = async () => {
    if (!window.location.protocol.startsWith("http")) {
      window.location.replace("admin-login.html?reason=auth_required");
      return;
    }

    try {
      const data = await apiFetch("/api/admin/dashboard");
      portfolioState = data.portfolio;

      const userLabel = data.user?.username || data.user?.email || "admin";
      document.getElementById("adminUserLabel").textContent = userLabel;
      document.getElementById("sessionUserDisplay").textContent = userLabel;

      updateOverviewStats(data);
      populateProfileForm(portfolioState.profile);
      populateContactForm(portfolioState.contact);
      renderEducationEditor();
      renderSkillsEditor();
      renderProjectsEditor();
      renderCertsEditor();

      document.body.classList.remove("is-auth-checking");
    } catch {
      window.location.replace("admin-login.html?reason=auth_required");
    }
  };

  initDashboard();
});
