/* Where2Open foundation — local accounts.
 *
 * HONEST LIMIT: this is a browser-only prototype. Credentials live in this browser's storage,
 * so this protects against mistakes (wrong password, a second person picking the wrong account),
 * not against someone with access to the device. A real deployment replaces this module with an
 * API client (same surface: register / login) and server-side sessions.
 *
 * Passwords are never stored: PBKDF2-SHA256 (100k iterations, random salt) when WebCrypto is
 * available. Where it is not (very old browser, insecure context) registration is refused rather
 * than silently storing something weak.
 */
(function (root) {
  "use strict";
  var US = root.US = root.US || {};
  var KEY = "us:credentials";
  var ITER = 100000;
  var MIN_PW = 8;
  var MAX_TRIES = 5, LOCK_MS = 30000;
  var tries = {};      // slug -> { n, until }  (memory only: a reload resets it; fine for a local prototype)

  function store() { return US.storage.driver; }
  function all() { try { return JSON.parse(store().get(KEY) || "{}") || {}; } catch (e) { return {}; } }
  function save(v) { store().set(KEY, JSON.stringify(v)); }
  function slug(email) { return US.util.slug(email); }
  function subtle() { return root.crypto && root.crypto.subtle ? root.crypto.subtle : null; }
  function hex(buf) { return Array.prototype.map.call(new Uint8Array(buf), function (b) { return ("0" + b.toString(16)).slice(-2); }).join(""); }
  function unhex(s) { var a = new Uint8Array(s.length / 2); for (var i = 0; i < a.length; i++) a[i] = parseInt(s.substr(i * 2, 2), 16); return a; }

  function derive(password, saltBytes) {
    var s = subtle();
    return s.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]).then(function (key) {
      return s.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: saltBytes, iterations: ITER }, key, 256);
    }).then(hex);
  }
  function equalHex(a, b) {              // constant-time-ish compare
    if (a.length !== b.length) return false;
    var d = 0; for (var i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
    return d === 0;
  }

  function validateEmail(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(email || "").trim());
  }
  /** Returns a list of problems (empty = fine). Kept simple on purpose: length matters more than rules. */
  function validatePassword(pw) {
    pw = String(pw || "");
    var errors = [];
    if (pw.length < MIN_PW) errors.push("Use at least " + MIN_PW + " characters.");
    if (/^\s+$/.test(pw)) errors.push("Password cannot be only spaces.");
    if (pw.length >= MIN_PW && /^(.)\1+$/.test(pw)) errors.push("Password is too repetitive.");
    return errors;
  }

  /** An account that has saved data in this browser but no password (created before passwords existed). */
  function isLegacyAccount(email) {
    var id = slug(email);
    if (!id || all()[id]) return false;
    if (US.storage.accounts.exists(email)) return true;
    return store().keys().some(function (k) { return k.indexOf("us:" + id + ":") === 0; });
  }
  function hasAccount(email) { return !!all()[slug(email)] || isLegacyAccount(email); }

  function lockedFor(id) {
    var t = tries[id];
    return t && t.until && t.until > Date.now() ? Math.ceil((t.until - Date.now()) / 1000) : 0;
  }
  function fail(id) {
    var t = tries[id] = tries[id] || { n: 0, until: 0 };
    t.n++;
    if (t.n >= MAX_TRIES) { t.n = 0; t.until = Date.now() + LOCK_MS; }
  }

  function writeCredential(email, name, password) {
    if (!subtle()) return Promise.resolve({ ok: false, error: "This browser cannot hash passwords securely (WebCrypto unavailable). Open the app in a current browser." });
    var salt = new Uint8Array(16);
    root.crypto.getRandomValues(salt);
    return derive(password, salt).then(function (h) {
      var creds = all(), id = slug(email);
      creds[id] = { id: id, email: String(email).trim(), name: name, salt: hex(salt), hash: h, iter: ITER, alg: "pbkdf2-sha256", createdAt: (creds[id] && creds[id].createdAt) || US.util.now() };
      save(creds);
      return { ok: true, email: creds[id].email, name: name };
    });
  }

  /** Create an account. Resolves { ok } or { ok:false, error, field }. */
  function register(input) {
    input = input || {};
    var email = String(input.email || "").trim(), name = String(input.name || "").trim();
    if (!validateEmail(email)) return Promise.resolve({ ok: false, field: "email", error: "Enter a valid email address." });
    if (name.length < 2) return Promise.resolve({ ok: false, field: "name", error: "Enter your name (at least 2 characters)." });
    if (name.length > 60) return Promise.resolve({ ok: false, field: "name", error: "Name is too long (60 max)." });
    var pwErr = validatePassword(input.password);
    if (pwErr.length) return Promise.resolve({ ok: false, field: "password", error: pwErr[0] });
    if (input.confirm !== undefined && input.confirm !== input.password) return Promise.resolve({ ok: false, field: "confirm", error: "The two passwords do not match." });
    if (all()[slug(email)]) return Promise.resolve({ ok: false, field: "email", error: "An account with this email already exists. Sign in instead." });
    if (isLegacyAccount(email)) return Promise.resolve({ ok: false, field: "email", legacy: true, error: "This browser already has saved work for this email. Sign in to set a password and keep it." });
    return writeCredential(email, name, input.password);
  }

  /**
   * Sign in. Resolves { ok, email, name } or { ok:false, error, field, setup? }.
   * A legacy account (data but no password) is claimed by the first sign-in, which sets its password.
   */
  function login(input) {
    input = input || {};
    var email = String(input.email || "").trim(), pw = String(input.password || ""), id = slug(email);
    if (!validateEmail(email)) return Promise.resolve({ ok: false, field: "email", error: "Enter a valid email address." });
    if (!pw) return Promise.resolve({ ok: false, field: "password", error: "Enter your password." });
    var wait = lockedFor(id);
    if (wait) return Promise.resolve({ ok: false, field: "password", error: "Too many attempts. Try again in " + wait + " s." });
    var rec = all()[id];
    if (!rec) {
      if (isLegacyAccount(email)) {
        var pwErr = validatePassword(pw);
        if (pwErr.length) return Promise.resolve({ ok: false, field: "password", setup: true, error: "This account has no password yet. Choose one to protect it. " + pwErr[0] });
        return writeCredential(email, String(email).split("@")[0], pw);
      }
      return Promise.resolve({ ok: false, field: "email", noAccount: true, error: "No account found for this email. Create one to get started." });
    }
    if (!subtle()) return Promise.resolve({ ok: false, error: "This browser cannot verify passwords (WebCrypto unavailable)." });
    return derive(pw, unhex(rec.salt)).then(function (h) {
      if (!equalHex(h, rec.hash)) { fail(id); return { ok: false, field: "password", error: "Incorrect password." }; }
      delete tries[id];
      return { ok: true, email: rec.email, name: rec.name };
    });
  }

  US.auth = {
    MIN_PASSWORD: MIN_PW, validateEmail: validateEmail, validatePassword: validatePassword,
    hasAccount: hasAccount, isLegacyAccount: isLegacyAccount, register: register, login: login
  };
})(typeof window !== "undefined" ? window : globalThis);
