/* =====================================================================
   api.js - single, centralized API layer for the Kunash Sales frontend.
   Every endpoint below exists in the backend controllers (see
   docs/REQUIREMENT_MAPPING.md). No page talks to fetch() directly.

   DEMO MODE: USE_MOCK = true (below) answers every call from the in-browser
   demo backend in assets/js/mock-backend.js (dummy data, no server needed).
   Set USE_MOCK = false to talk to the real Spring Boot backend again.
   ===================================================================== */
(function () {
  'use strict';

  /* ------------------------------------------------------------------
     ONE configurable backend base URL.
       ''                      -> same origin. Use this with `node serve.js`,
                                  which serves this frontend and proxies /api/*
                                  to the Spring Boot backend (no CORS needed).
       'http://localhost:9093' -> call the backend directly (only works if the
                                  backend allows CORS for this origin).
     Quick override without editing code (browser console):
       localStorage.setItem('kunash_api_base', 'http://localhost:9093')
     ------------------------------------------------------------------ */
  var API_BASE_URL = '';

  /* true  -> demo mode: dummy data from assets/js/mock-backend.js, no backend required
     false -> real backend (API_BASE_URL / serve.js proxy) */
  var USE_MOCK = true;

  // App root URL (folder that contains login.html), derived from this script's own URL.
  var me = document.currentScript && document.currentScript.src;
  var APP_ROOT = me ? me.replace(/assets\/js\/api\.js.*$/, '') : '/';

  function baseUrl() {
    try { var o = localStorage.getItem('kunash_api_base'); if (o !== null && o !== '') return o.replace(/\/+$/, ''); } catch (e) { /* ignore */ }
    return API_BASE_URL.replace(/\/+$/, '');
  }

  /* ---------- Error type ---------- */
  function ApiError(message, status, fieldErrors, body) {
    this.name = 'ApiError';
    this.message = message || 'Something went wrong';
    this.status = status || 0;
    this.fieldErrors = fieldErrors || null;   // {field: message} from "Validation failed" (HTTP 400)
    this.body = body || null;
  }
  ApiError.prototype = Object.create(Error.prototype);

  /* ---------- Loading indicator hook (top progress bar) ---------- */
  var inflight = 0;
  function trackStart() { inflight++; document.dispatchEvent(new CustomEvent('api:loading', { detail: inflight })); }
  function trackEnd() { inflight = Math.max(0, inflight - 1); document.dispatchEvent(new CustomEvent('api:loading', { detail: inflight })); }

  function qs(params) {
    if (!params) return '';
    var p = new URLSearchParams();
    Object.keys(params).forEach(function (k) {
      var v = params[k];
      if (v !== undefined && v !== null && v !== '') p.append(k, v);
    });
    var s = p.toString();
    return s ? '?' + s : '';
  }

  /* ---------- Core request ---------- */
  // opts: {params, body, auth(default true), blob(bool), noUnauthorizedRedirect}
  async function request(method, path, opts) {
    opts = opts || {};
    var headers = { 'Accept': opts.blob ? 'text/csv, application/json' : 'application/json' };
    if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
    if (opts.auth !== false && window.Auth && Auth.token()) {
      headers['Authorization'] = (Auth.tokenType() || 'Bearer') + ' ' + Auth.token();
    }
    var res;

    /* ---- DEMO MODE: answered by the in-browser mock backend ---- */
    if (USE_MOCK && window.MockBackend) {
      trackStart();
      try {
        var mr = await MockBackend.handle(method, path, { params: opts.params, body: opts.body, token: opts.auth !== false && window.Auth ? Auth.token() : null });
        if (mr.status >= 400) {
          var mb = mr.body || {}, mfe = (mb.data && typeof mb.data === 'object' && !Array.isArray(mb.data)) ? mb.data : null;
          var mmsg = mb.message || defaultMessage(mr.status);
          if (mr.status === 401 && opts.auth !== false && !opts.noUnauthorizedRedirect && window.Auth) Auth.handleUnauthorized(mmsg);
          throw new ApiError(mmsg, mr.status, mfe, mb);
        }
        if (opts.blob) return { blob: mr.blob, filename: mr.filename || null };
        return mr.status === 204 ? null : mr.body;
      } finally { trackEnd(); }
    }

    trackStart();
    try {
      res = await fetch(baseUrl() + path + qs(opts.params), {
        method: method,
        headers: headers,
        body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined
      });
    } catch (e) {
      trackEnd();
      throw new ApiError('Cannot reach the server. Check that the backend is running and the base URL / proxy is configured.', 0);
    }

    try {
      var ctype = (res.headers.get('content-type') || '').toLowerCase();
      var isJson = ctype.indexOf('json') !== -1;

      if (!res.ok) {
        var errBody = null;
        if (isJson) { try { errBody = await res.json(); } catch (e) { /* empty body */ } }
        var msg = (errBody && errBody.message) || defaultMessage(res.status);
        // A non-JSON 404/405 on /api/* means a plain static server (e.g. VS Code Live Server) answered, not the backend.
        if (!isJson && baseUrl() === '' && (res.status === 404 || res.status === 405)) {
          msg = 'The API is not reachable from this server. Start the frontend with "node serve.js" and open http://localhost:3000 (it forwards /api to the backend). Do not use Live Server.';
        }
        var fe = (errBody && errBody.data && typeof errBody.data === 'object' && !Array.isArray(errBody.data)) ? errBody.data : null;
        if (res.status === 401 && opts.auth !== false && !opts.noUnauthorizedRedirect && window.Auth) {
          Auth.handleUnauthorized(msg);
        }
        throw new ApiError(msg, res.status, fe, errBody);
      }

      if (opts.blob) {
        var blob = await res.blob();
        var cd = res.headers.get('content-disposition') || '';
        var m = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(cd);
        return { blob: blob, filename: m ? decodeURIComponent(m[1]) : null };
      }
      if (res.status === 204) return null;
      return isJson ? await res.json() : null;
    } finally {
      trackEnd();
    }
  }

  function defaultMessage(status) {
    if (status === 401) return 'Your session has expired. Please log in again.';
    if (status === 403) return 'Access denied. You do not have permission to perform this action.';
    if (status === 404) return 'The requested record was not found.';
    if (status >= 500) return 'The server reported an error. Please try again.';
    return 'The request could not be completed.';
  }

  // Standard backend envelope is {success, message, data}. The Users endpoints return raw JSON; handle both.
  function unwrap(body) {
    if (body && typeof body === 'object' && !Array.isArray(body) && 'success' in body && 'data' in body) return body.data;
    return body;
  }
  var get = function (p, params, o) { return request('GET', p, Object.assign({ params: params }, o)).then(unwrap); };
  var send = function (m, p, body) { return request(m, p, { body: body === undefined ? undefined : body }).then(function (b) { return { data: unwrap(b), message: b && b.message }; }); };

  /* ---------- Endpoint catalogue (one place) ---------- */
  var Api = {
    base: baseUrl, root: APP_ROOT, ApiError: ApiError, request: request,

    auth: {
      // POST /api/auth/login  (public)
      login: function (email, password) {
        return request('POST', '/api/auth/login', { body: { email: email, password: password }, auth: false, noUnauthorizedRedirect: true }).then(function (b) { return b.data; });
      },
      // POST /api/auth/logout
      logout: function () { return request('POST', '/api/auth/logout', { noUnauthorizedRedirect: true }); }
    },

    dashboard: {   // GET /api/admin/dashboard?fromDate&toDate | financialYear   (ADMIN)
      get: function (params) { return get('/api/admin/dashboard', params); }
    },

    customers: {
      list: function (p) { return get('/api/customers', p); },                       // GET    /api/customers
      get: function (id) { return get('/api/customers/' + id); },                    // GET    /api/customers/{id}
      create: function (b) { return send('POST', '/api/customers', b); },            // POST   /api/customers
      update: function (id, b) { return send('PUT', '/api/customers/' + id, b); },   // PUT    /api/customers/{id}
      deactivate: function (id) { return send('PATCH', '/api/customers/' + id + '/deactivate'); }, // ADMIN
      reactivate: function (id) { return send('PATCH', '/api/customers/' + id + '/reactivate'); },
      summary: function (id) { return get('/api/customers/' + id + '/summary'); },
      transactions: function (id, p) { return get('/api/customers/' + id + '/transactions', p); }
    },

    categories: {
      list: function () { return get('/api/categories'); },                          // GET  /api/categories
      create: function (b) { return send('POST', '/api/categories', b); }            // POST /api/categories (ADMIN)
    },

    products: {
      list: function (p) { return get('/api/products', p); },
      get: function (id) { return get('/api/products/' + id); },
      create: function (b) { return send('POST', '/api/products', b); },             // ADMIN
      update: function (id, b) { return send('PUT', '/api/products/' + id, b); },    // ADMIN
      deactivate: function (id) { return send('PATCH', '/api/products/' + id + '/deactivate'); }, // ADMIN
      reactivate: function (id) { return send('PATCH', '/api/products/' + id + '/reactivate'); }
    },

    inventory: {
      history: function (p) { return get('/api/inventory/history', p); },            // productId, movementType, page, size
      adjust: function (b) { return send('POST', '/api/inventory/stock-adjustments', b); } // ADMIN
    },

    salesOrders: {
      list: function (p) { return get('/api/sales-orders', p); },
      confirmedWithoutInvoice: function () { return get('/api/sales-orders/confirmed-without-invoice'); },
      get: function (id) { return get('/api/sales-orders/' + id); },
      create: function (b) { return send('POST', '/api/sales-orders', b); },
      update: function (id, b) { return send('PUT', '/api/sales-orders/' + id, b); }, // DRAFT only (backend rule)
      confirm: function (id) { return send('PATCH', '/api/sales-orders/' + id + '/confirm'); },
      cancel: function (id) { return send('PATCH', '/api/sales-orders/' + id + '/cancel'); }
    },

    invoices: {
      list: function (p) { return get('/api/invoices', p); },
      get: function (id) { return get('/api/invoices/' + id); },
      generate: function (salesOrderId) { return send('POST', '/api/invoices/sales-orders/' + salesOrderId); }
    },

    payments: {
      list: function (p) { return get('/api/payments', p); },
      get: function (id) { return get('/api/payments/' + id); },
      create: function (b) { return send('POST', '/api/payments', b); }
    },

    salesReturns: {
      list: function (p) { return get('/api/sales-returns', p); },                   // invoiceId, page, size
      get: function (id) { return get('/api/sales-returns/' + id); },
      create: function (b) { return send('POST', '/api/sales-returns', b); }
    },

    reports: {   // all ADMIN. key -> path segment
      paths: { sales: 'sales', inventory: 'inventory', outstanding: 'outstanding', payments: 'payments', salesReturns: 'sales-returns', lowStock: 'low-stock' },
      get: function (key, p) { return get('/api/admin/reports/' + Api.reports.paths[key], p); },
      exportCsv: function (key, p) {
        return request('GET', '/api/admin/reports/' + Api.reports.paths[key] + '/export', { params: p, blob: true });
      }
    },

    auditLogs: { list: function (p) { return get('/api/admin/audit-logs', p); } },   // ADMIN

    users: {
      list: function () { return get('/api/admin/users'); },
      create: function (b) { return send('POST', '/api/admin/users', b); },
      update: function (id, b) { return send('PUT', '/api/admin/users/' + id, b); },
      deactivate: function (id) { return send('PATCH', '/api/admin/users/' + id + '/deactivate'); },
      resetPassword: function (id, newPassword) { return send('PATCH', '/api/admin/users/' + id + '/reset-password', { newPassword: newPassword }); }
    },

    // Saves a blob returned by exportCsv() as a file download.
    saveBlob: function (res, fallbackName) {
      var url = URL.createObjectURL(res.blob);
      var a = document.createElement('a');
      a.href = url; a.download = res.filename || fallbackName || 'export.csv';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
    }
  };

  window.Api = Api;
})();
