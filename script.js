/**
 * Personal Resume Website - Interactive Behavior
 * Handles navigation scroll-spy, mobile menu auto-close, scroll reveal,
 * skill bar animation, project demo previews, and contact form validation.
 */

document.addEventListener("DOMContentLoaded", () => {
  "use strict";

  /* ------------------------------------------------------------------------
     1. CUSTOMIZABLE PROJECT DEMO METADATA
     ------------------------------------------------------------------------ */
  const PROJECTS_DATA = {
    "code-arena": {
      category: "Full-Stack Web Platform",
      title: "CODE ARENA – Online Programming Practice Platform",
      image: "assets/images/project-code-arena.svg",
      summary:
        "A competitive programming and coding practice platform enabling students to solve structured DSA problems, test solutions against automated edge-case suites, and monitor ranking progress.",
      highlights: [
        "Split-pane problem statement and code workspace designed for distraction-free practice.",
        "Automated test-case evaluation workflow reporting execution latency and pass/fail breakdown.",
        "Relational MySQL schema storing user submissions, problem difficulty tags, and leaderboard metrics."
      ],
      tech: ["HTML5", "CSS3", "JavaScript", "Bootstrap 5", "MySQL", "C++"],
      github: "https://github.com/ajithc-dev/code-arena"
    },
    "traffic-ai": {
      category: "AI & Computer Vision",
      title: "Intelligent Urban Traffic Analytics – AI-Based Adaptive Traffic Signal System",
      image: "assets/images/project-traffic-ai.svg",
      summary:
        "An AI-assisted urban intersection controller that detects multi-class vehicle counts across lanes and dynamically allocates green-signal durations to minimize average queue wait time.",
      highlights: [
        "Real-time vehicle detection and lane density scoring using Python and OpenCV.",
        "Adaptive signal timing algorithm prioritizing high-congestion lanes over static timers.",
        "Live telemetry dashboard summarizing intersection throughput and congestion trends."
      ],
      tech: ["Python", "OpenCV", "Machine Learning", "SQL", "JavaScript"],
      github: "https://github.com/ajithc-dev/intelligent-urban-traffic-analytics"
    },
    "hevc-system": {
      category: "Multimedia Systems",
      title: "HEVC-Based Video Compression and Quality Analysis System",
      image: "assets/images/project-hevc.svg",
      summary:
        "A video compression benchmarking tool that encodes sequences with H.265/HEVC and quantifies rate-distortion tradeoffs using PSNR and SSIM perceptual quality metrics.",
      highlights: [
        "Automated encoding pipelines across varying Quantization Parameters (QP 22–37).",
        "Objective quality evaluation computing frame-level PSNR and Structural Similarity (SSIM).",
        "Comparative bitrate reduction plots demonstrating ~40% bandwidth savings over legacy codecs."
      ],
      tech: ["C++", "Python", "H.265 / HEVC", "FFmpeg"],
      github: "https://github.com/ajithc-dev/hevc-video-quality-analysis"
    }
  };

  /* ------------------------------------------------------------------------
     2. DOM REFERENCES
     ------------------------------------------------------------------------ */
  const siteHeader = document.getElementById("siteHeader");
  const navLinks = document.querySelectorAll(".navbar-nav .nav-link");
  const navbarCollapseEl = document.getElementById("primaryNavbar");
  const sections = document.querySelectorAll("main section[id]");
  const floatingTopBtn = document.getElementById("floatingTopBtn");
  const backToTopButtons = document.querySelectorAll(".js-back-to-top");
  const currentYearEl = document.getElementById("currentYear");

  /* ------------------------------------------------------------------------
     3. DYNAMIC COPYRIGHT YEAR
     ------------------------------------------------------------------------ */
  if (currentYearEl) {
    currentYearEl.textContent = String(new Date().getFullYear());
  }

  /* ------------------------------------------------------------------------
     4. NAVBAR SCROLL STATE, BACK-TO-TOP VISIBILITY & SCROLL-SPY
     ------------------------------------------------------------------------ */
  const updateScrollUI = () => {
    const scrollY = window.scrollY || window.pageYOffset;

    if (siteHeader) {
      siteHeader.classList.toggle("is-scrolled", scrollY > 24);
    }

    if (floatingTopBtn) {
      floatingTopBtn.classList.toggle("is-visible", scrollY > 420);
    }

    // Highlight active section in navbar
    let activeId = "home";
    const offset = 120;

    sections.forEach((section) => {
      const top = section.offsetTop - offset;
      const bottom = top + section.offsetHeight;
      if (scrollY >= top && scrollY < bottom) {
        activeId = section.id;
      }
    });

    navLinks.forEach((link) => {
      const targetId = link.getAttribute("href")?.replace("#", "");
      link.classList.toggle("active", targetId === activeId);
    });
  };

  window.addEventListener("scroll", updateScrollUI, { passive: true });
  updateScrollUI();

  /* ------------------------------------------------------------------------
     5. MOBILE MENU AUTO-COLLAPSE & SMOOTH BACK-TO-TOP
     ------------------------------------------------------------------------ */
  navLinks.forEach((link) => {
    link.addEventListener("click", () => {
      if (
        navbarCollapseEl &&
        navbarCollapseEl.classList.contains("show") &&
        typeof bootstrap !== "undefined"
      ) {
        const bsCollapse = bootstrap.Collapse.getOrCreateInstance(navbarCollapseEl);
        bsCollapse.hide();
      }
    });
  });

  backToTopButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  });

  /* ------------------------------------------------------------------------
     6. SCROLL REVEAL & SKILL PROGRESS BAR ANIMATION
     ------------------------------------------------------------------------ */
  const revealElements = document.querySelectorAll(".reveal");
  const skillProgressBars = document.querySelectorAll(".skill-progress .progress-bar");
  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const fillSkillBars = () => {
    skillProgressBars.forEach((bar) => {
      const targetWidth = bar.getAttribute("data-width");
      if (targetWidth) {
        bar.style.width = targetWidth;
      }
    });
  };

  if (prefersReducedMotion || !("IntersectionObserver" in window)) {
    revealElements.forEach((el) => el.classList.add("is-visible"));
    fillSkillBars();
  } else {
    const revealObserver = new IntersectionObserver(
      (entries, observer) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12, rootMargin: "0px 0px -30px 0px" }
    );

    revealElements.forEach((el) => revealObserver.observe(el));

    const skillsSection = document.getElementById("skills");
    if (skillsSection) {
      const skillsObserver = new IntersectionObserver(
        (entries, observer) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              fillSkillBars();
              observer.unobserve(entry.target);
            }
          });
        },
        { threshold: 0.2 }
      );
      skillsObserver.observe(skillsSection);
    }
  }

  /* ------------------------------------------------------------------------
     7. INTERACTIVE LIVE DEMO MODAL FOR PROJECTS
     ------------------------------------------------------------------------ */
  const demoModalEl = document.getElementById("projectDemoModal");
  const demoButtons = document.querySelectorAll(".js-demo-btn");

  if (demoModalEl && demoButtons.length > 0) {
    const modalCategory = document.getElementById("modalCategory");
    const modalTitle = document.getElementById("projectDemoModalLabel");
    const modalImage = document.getElementById("modalImage");
    const modalSummary = document.getElementById("modalSummary");
    const modalHighlights = document.getElementById("modalHighlights");
    const modalTechTags = document.getElementById("modalTechTags");
    const modalGithubLink = document.getElementById("modalGithubLink");

    demoButtons.forEach((button) => {
      button.addEventListener("click", () => {
        const key = button.getAttribute("data-project");
        const project = PROJECTS_DATA[key];
        if (!project || typeof bootstrap === "undefined") return;

        modalCategory.textContent = project.category;
        modalTitle.textContent = project.title;
        modalImage.src = project.image;
        modalImage.alt = `${project.title} preview`;
        modalSummary.textContent = project.summary;

        // Populate highlights cleanly
        modalHighlights.innerHTML = "";
        project.highlights.forEach((item) => {
          const li = document.createElement("li");
          li.className = "mb-1";
          li.textContent = item;
          modalHighlights.appendChild(li);
        });

        // Populate tech stack badges
        modalTechTags.innerHTML = "";
        project.tech.forEach((techName) => {
          const span = document.createElement("span");
          span.className = "tech-tag";
          span.textContent = techName;
          modalTechTags.appendChild(span);
        });

        modalGithubLink.href = project.github;

        const modalInstance = bootstrap.Modal.getOrCreateInstance(demoModalEl);
        modalInstance.show();
      });
    });
  }

  /* ------------------------------------------------------------------------
     8. COPY EMAIL TO CLIPBOARD
     ------------------------------------------------------------------------ */
  const copyEmailBtn = document.getElementById("copyEmailBtn");
  const contactEmailText = document.getElementById("contactEmailText");

  if (copyEmailBtn && contactEmailText) {
    copyEmailBtn.addEventListener("click", async () => {
      const emailAddress = contactEmailText.textContent.trim();
      try {
        if (navigator.clipboard && window.isSecureContext) {
          await navigator.clipboard.writeText(emailAddress);
        }
        copyEmailBtn.innerHTML = '<i class="bi bi-check-lg" aria-hidden="true"></i>';
        copyEmailBtn.setAttribute("aria-label", "Email copied to clipboard");
        setTimeout(() => {
          copyEmailBtn.innerHTML = '<i class="bi bi-clipboard" aria-hidden="true"></i>';
          copyEmailBtn.setAttribute("aria-label", "Copy email address");
        }, 2000);
      } catch {
        // Fallback: select link text quietly without throwing console errors
        copyEmailBtn.setAttribute("title", emailAddress);
      }
    });
  }

  /* ------------------------------------------------------------------------
     9. CONTACT FORM VALIDATION
     ------------------------------------------------------------------------ */
  const contactForm = document.getElementById("contactForm");
  const nameInput = document.getElementById("contactName");
  const emailInput = document.getElementById("contactEmail");
  const subjectInput = document.getElementById("contactSubject");
  const messageInput = document.getElementById("contactMessage");
  const formFeedback = document.getElementById("formFeedback");

  const EMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;

  const setFieldValidity = (input, isValid) => {
    if (!input) return;
    input.classList.toggle("is-valid", isValid);
    input.classList.toggle("is-invalid", !isValid);
    input.setAttribute("aria-invalid", String(!isValid));
  };

  const validateName = () => {
    const valid = nameInput.value.trim().length >= 2;
    setFieldValidity(nameInput, valid);
    return valid;
  };

  const validateEmail = () => {
    const valid = EMAIL_REGEX.test(emailInput.value.trim());
    setFieldValidity(emailInput, valid);
    return valid;
  };

  const validateSubject = () => {
    const valid = subjectInput.value.trim().length >= 3;
    setFieldValidity(subjectInput, valid);
    return valid;
  };

  const validateMessage = () => {
    const valid = messageInput.value.trim().length >= 10;
    setFieldValidity(messageInput, valid);
    return valid;
  };

  const showFormFeedback = (type, text) => {
    if (!formFeedback) return;
    formFeedback.className = `alert alert-${type} mt-3 mb-0`;
    formFeedback.textContent = text;
  };

  if (contactForm) {
    // Real-time validation once a user interacts with a field
    nameInput.addEventListener("input", () => {
      if (nameInput.classList.contains("is-invalid") || nameInput.value.trim().length > 0) {
        validateName();
      }
    });
    emailInput.addEventListener("input", () => {
      if (emailInput.classList.contains("is-invalid") || emailInput.value.trim().length > 0) {
        validateEmail();
      }
    });
    subjectInput.addEventListener("input", () => {
      if (subjectInput.classList.contains("is-invalid") || subjectInput.value.trim().length > 0) {
        validateSubject();
      }
    });
    messageInput.addEventListener("input", () => {
      if (messageInput.classList.contains("is-invalid") || messageInput.value.trim().length > 0) {
        validateMessage();
      }
    });

    contactForm.addEventListener("submit", (event) => {
      event.preventDefault();

      const isNameValid = validateName();
      const isEmailValid = validateEmail();
      const isSubjectValid = validateSubject();
      const isMessageValid = validateMessage();

      if (!isNameValid || !isEmailValid || !isSubjectValid || !isMessageValid) {
        showFormFeedback(
          "danger",
          "Please fix the highlighted fields before submitting your message."
        );
        const firstInvalid = contactForm.querySelector(".is-invalid");
        if (firstInvalid) firstInvalid.focus();
        return;
      }

      const senderName = nameInput.value.trim();
      showFormFeedback(
        "success",
        `Thank you, ${senderName}! Your message has been validated and prepared successfully. Feel free to also reach out directly at ajith.c@example.edu.`
      );

      contactForm.reset();
      [nameInput, emailInput, subjectInput, messageInput].forEach((field) => {
        field.classList.remove("is-valid", "is-invalid");
        field.removeAttribute("aria-invalid");
      });
    });
  }

  /* ------------------------------------------------------------------------
     10. OPTIONAL SERVER PORTFOLIO SYNC (Progressive Enhancement)
     ------------------------------------------------------------------------ */
  if (window.location.protocol.startsWith("http")) {
    fetch("/api/portfolio")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!data || !data.profile) return;

        // Update hero & brand text from server-saved profile
        const brandMark = document.querySelector(".brand-mark");
        const brandText = document.querySelector(".brand-text");
        const heroName = document.querySelector(".hero-name");
        const heroTitle = document.querySelector(".hero-title");
        const heroGreeting = document.querySelector(".hero-greeting");
        const heroSummary = document.querySelector(".hero-summary");

        if (brandMark && data.profile.initials) brandMark.textContent = data.profile.initials;
        if (brandText && data.profile.name) brandText.textContent = data.profile.name;
        if (heroName && data.profile.name) heroName.textContent = data.profile.name;
        if (heroTitle && data.profile.title) heroTitle.textContent = data.profile.title;
        if (heroGreeting && data.profile.greeting) heroGreeting.textContent = data.profile.greeting;
        if (heroSummary && data.profile.heroSummary) heroSummary.textContent = data.profile.heroSummary;

        if (data.contact?.email) {
          const emailEl = document.getElementById("contactEmailText");
          if (emailEl) {
            emailEl.textContent = data.contact.email;
            emailEl.href = `mailto:${data.contact.email}`;
          }
        }

        // Sync project modal metadata if projects array is available
        if (Array.isArray(data.projects)) {
          data.projects.forEach((proj) => {
            if (proj.id) {
              PROJECTS_DATA[proj.id] = {
                category: proj.category,
                title: proj.title,
                image: proj.image,
                summary: proj.description,
                highlights: proj.highlights || [],
                tech: proj.tech || [],
                github: proj.github
              };
            }
          });
        }
      })
      .catch(() => {
        // Silent no-op when running without the Express backend
      });
  }
});
