/* =====================================================================
   auth.js - JWT storage, session expiry, role guards, logout.
   Backend: POST /api/auth/login returns
     {accessToken, tokenType, expiresInMs, userId, fullName, email, role}
   Roles: ADMIN | SALES_EXECUTIVE. The backend always enforces roles;
   the checks here only hide/redirect so users are not shown actions that
   would be answered with HTTP 403.
   ===================================================================== */
(function () {
  'use strict';
  var KEY = 'kunash_auth';
  var NOTICE = 'kunash_login_notice';
  var expiryTimer = null;

  function read() {
    try { return JSON.parse(localStorage.getItem(KEY)); } catch (e) { return null; }
  }

  var Auth = {
    save: function (login) {
      var s = {
        token: login.accessToken,
        tokenType: login.tokenType || 'Bearer',
        expiresAt: Date.now() + Number(login.expiresInMs || 0),
        user: { id: login.userId, fullName: login.fullName, email: login.email, role: login.role }
      };
      localStorage.setItem(KEY, JSON.stringify(s));
    },
    session: function () { return read(); },
    token: function () { var s = read(); return s ? s.token : null; },
    tokenType: function () { var s = read(); return s ? s.tokenType : null; },
    user: function () { var s = read(); return s ? s.user : null; },
    isExpired: function () { var s = read(); return !s || !s.token || (s.expiresAt && Date.now() >= s.expiresAt); },
    isAdmin: function () { var u = Auth.user(); return !!u && u.role === 'ADMIN'; },
    roleLabel: function (r) { return r === 'ADMIN' ? 'Admin' : r === 'SALES_EXECUTIVE' ? 'Sales Executive' : (r || ''); },
    homePage: function (role) {
      role = role || (Auth.user() || {}).role;
      return Api.root + (role === 'ADMIN' ? 'dashboard/dashboard.html' : 'sales-orders/sales-orders.html');
    },
    loginPage: function () { return Api.root + 'login.html'; },

    // Pop a one-time message that login.html displays.
    takeNotice: function () {
      var n = null;
      try { n = sessionStorage.getItem(NOTICE); sessionStorage.removeItem(NOTICE); } catch (e) { /* ignore */ }
      return n;
    },
    setNotice: function (m) { try { sessionStorage.setItem(NOTICE, m); } catch (e) { /* ignore */ } },

    clear: function () { try { localStorage.removeItem(KEY); } catch (e) { /* ignore */ } if (expiryTimer) clearTimeout(expiryTimer); },

    redirectToLogin: function (message) {
      Auth.clear();
      if (message) Auth.setNotice(message);
      window.location.replace(Auth.loginPage());
    },

    // Called by api.js on any HTTP 401 from a protected call (invalid/expired token).
    handleUnauthorized: function (message) {
      Auth.redirectToLogin(message || 'Your session has expired. Please log in again.');
    },

    // Guard used by every protected page. roles = ['ADMIN', ...] or empty for any signed-in user.
    // Returns the user, or null after triggering a redirect.
    requireAuth: function (roles) {
      if (Auth.isExpired()) {
        Auth.redirectToLogin(read() ? 'Your session has expired. Please log in again.' : null);
        return null;
      }
      var u = Auth.user();
      if (roles && roles.length && roles.indexOf(u.role) === -1) {
        Auth.setNotice('Access denied. You do not have permission to open that page.');
        window.location.replace(Auth.homePage(u.role));
        return null;
      }
      // auto-logout at token expiry
      var s = read();
      if (s && s.expiresAt) {
        var ms = Math.min(s.expiresAt - Date.now(), 2147000000);
        if (expiryTimer) clearTimeout(expiryTimer);
        expiryTimer = setTimeout(function () { Auth.handleUnauthorized('Your session has expired. Please log in again.'); }, Math.max(ms, 0));
      }
      return u;
    },

    // Logout uses the existing endpoint, then always clears the local token.
    logout: async function () {
      var note = 'You have been logged out successfully.';
      try { await Api.auth.logout(); }
      catch (e) { note = 'Logged out on this device. The server could not confirm the logout: ' + e.message; }
      Auth.clear();
      Auth.setNotice(note);
      window.location.replace(Auth.loginPage());
    }
  };

  window.Auth = Auth;
})();
