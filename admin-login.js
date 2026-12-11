/**
 * Admin Login Page Controller
 * - Validates inputs (non-empty fields + email syntax when email login is used)
 * - Toggles password visibility
 * - Prevents duplicate concurrent login requests
 * - Authenticates via backend API using HTTP-only session cookies
 */

document.addEventListener("DOMContentLoaded", () => {
  "use strict";

  const EMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;

  const form = document.getElementById("adminLoginForm");
  const identifierInput = document.getElementById("identifier");
  const passwordInput = document.getElementById("password");
  const rememberMeCheckbox = document.getElementById("rememberMe");
  const togglePasswordBtn = document.getElementById("togglePasswordBtn");
  const togglePasswordIcon = document.getElementById("togglePasswordIcon");
  const loginBtn = document.getElementById("loginBtn");
  const loginSpinner = document.getElementById("loginSpinner");
  const loginBtnIcon = document.getElementById("loginBtnIcon");
  const loginBtnText = document.getElementById("loginBtnText");
  const loginAlert = document.getElementById("loginAlert");
  const identifierError = document.getElementById("identifierError");
  const passwordError = document.getElementById("passwordError");
  const authYearEl = document.getElementById("authYear");

  let isSubmitting = false;

  if (authYearEl) {
    authYearEl.textContent = String(new Date().getFullYear());
  }

  /* ------------------------------------------------------------------------
     Helper: Alerts & Field Errors
     ------------------------------------------------------------------------ */
  const showAlert = (type, message) => {
    loginAlert.className = `alert alert-${type} mb-3 py-2 small`;
    loginAlert.textContent = message;
  };

  const clearAlert = () => {
    loginAlert.className = "alert d-none mb-3";
    loginAlert.textContent = "";
  };

  const setFieldError = (inputEl, errorEl, message) => {
    const group = inputEl.closest(".input-group-clean");
    if (message) {
      if (group) group.classList.add("is-invalid-group");
      inputEl.setAttribute("aria-invalid", "true");
      errorEl.textContent = message;
      errorEl.classList.remove("d-none");
    } else {
      if (group) group.classList.remove("is-invalid-group");
      inputEl.removeAttribute("aria-invalid");
      errorEl.textContent = "";
      errorEl.classList.add("d-none");
    }
  };

  const setLoadingState = (loading) => {
    isSubmitting = loading;
    loginBtn.disabled = loading;
    loginSpinner.classList.toggle("d-none", !loading);
    loginBtnIcon.classList.toggle("d-none", loading);
    loginBtnText.textContent = loading ? "Authenticating..." : "Sign In to Portal";
  };

  /* ------------------------------------------------------------------------
     1. Check Existing Session & Query Parameters
     ------------------------------------------------------------------------ */
  const params = new URLSearchParams(window.location.search);
  const reason = params.get("reason");
  const loggedOut = params.get("loggedOut");

  if (reason === "auth_required") {
    showAlert("warning", "Your session has expired or you are not signed in. Please log in to access the Admin Dashboard.");
  } else if (loggedOut === "1") {
    showAlert("success", "You have been signed out securely.");
  }

  // Redirect already-authenticated admins directly to the dashboard
  if (window.location.protocol.startsWith("http")) {
    fetch("/api/auth/session", { credentials: "same-origin" })
      .then((res) => {
        if (res.ok) {
          window.location.replace("admin-dashboard.html");
        }
      })
      .catch(() => {
        // Ignore network errors when backend isn't running yet
      });
  }

  /* ------------------------------------------------------------------------
     2. Show / Hide Password Toggle
     ------------------------------------------------------------------------ */
  togglePasswordBtn.addEventListener("click", () => {
    const isPassword = passwordInput.type === "password";
    passwordInput.type = isPassword ? "text" : "password";
    togglePasswordIcon.className = isPassword ? "bi bi-eye-slash" : "bi bi-eye";
    togglePasswordBtn.setAttribute("aria-pressed", String(isPassword));
    togglePasswordBtn.setAttribute("aria-label", isPassword ? "Hide password" : "Show password");
  });

  /* ------------------------------------------------------------------------
     3. Input Validation
     ------------------------------------------------------------------------ */
  const validateIdentifier = () => {
    const val = identifierInput.value.trim();
    if (!val) {
      setFieldError(identifierInput, identifierError, "Please enter your username or email address.");
      return false;
    }
    if (val.includes("@") && !EMAIL_REGEX.test(val)) {
      setFieldError(identifierInput, identifierError, "Please enter a valid email address.");
      return false;
    }
    setFieldError(identifierInput, identifierError, "");
    return true;
  };

  const validatePassword = () => {
    const val = passwordInput.value;
    if (!val.trim()) {
      setFieldError(passwordInput, passwordError, "Please enter your password.");
      return false;
    }
    setFieldError(passwordInput, passwordError, "");
    return true;
  };

  identifierInput.addEventListener("input", () => {
    if (!identifierError.classList.contains("d-none")) validateIdentifier();
  });

  passwordInput.addEventListener("input", () => {
    if (!passwordError.classList.contains("d-none")) validatePassword();
  });

  /* ------------------------------------------------------------------------
     4. Submit Login Request
     ------------------------------------------------------------------------ */
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (isSubmitting) return;

    clearAlert();
    const isIdValid = validateIdentifier();
    const isPwdValid = validatePassword();

    if (!isIdValid || !isPwdValid) {
      if (!isIdValid) identifierInput.focus();
      else passwordInput.focus();
      return;
    }

    if (!window.location.protocol.startsWith("http")) {
      showAlert(
        "danger",
        "Backend server required. Start the Node.js server (`cd server && npm start`) and open http://localhost:3000/admin-login.html."
      );
      return;
    }

    setLoadingState(true);

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          identifier: identifierInput.value.trim(),
          password: passwordInput.value,
          rememberMe: Boolean(rememberMeCheckbox.checked)
        })
      });

      const payload = await response.json().catch(() => ({}));

      if (!response.ok) {
        showAlert(
          "danger",
          payload.error || "Authentication failed. Please check your credentials."
        );
        passwordInput.value = "";
        passwordInput.focus();
        setLoadingState(false);
        return;
      }

      // Redirect to protected Admin Dashboard
      window.location.replace("admin-dashboard.html");
    } catch {
      showAlert(
        "danger",
        "Unable to reach the authentication server. Please verify the Express backend is running."
      );
      setLoadingState(false);
    }
  });
});
