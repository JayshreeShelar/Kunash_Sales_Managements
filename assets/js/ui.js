/* =====================================================================
   ui.js - shared UI helpers (formatting, toast, modal, confirm, pager,
   async select, form-error mapping, printing). No business logic here.
   ===================================================================== */
(function () {
  'use strict';

  var ICONS = {
    grid: '<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/>',
    users: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
    user: '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
    package: '<path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><polyline points="3.27 6.96 12 12.01 20.73 6.96"/><line x1="12" y1="22.08" x2="12" y2="12"/>',
    tag: '<path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/>',
    layers: '<polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/>',
    cart: '<circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/>',
    file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/>',
    card: '<rect x="1" y="4" width="22" height="16" rx="2" ry="2"/><line x1="1" y1="10" x2="23" y2="10"/>',
    undo: '<polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/>',
    chart: '<line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/>',
    clipboard: '<path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><rect x="8" y="2" width="8" height="4" rx="1" ry="1"/>',
    plus: '<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>',
    edit: '<path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>',
    eye: '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>',
    x: '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>',
    search: '<circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>',
    printer: '<polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>',
    check: '<polyline points="20 6 9 17 4 12"/>',
    logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/>',
    menu: '<line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="18" x2="21" y2="18"/>',
    slash: '<circle cx="12" cy="12" r="10"/><line x1="4.93" y1="4.93" x2="19.07" y2="19.07"/>',
    alert: '<path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>',
    left: '<polyline points="15 18 9 12 15 6"/>',
    right: '<polyline points="9 18 15 12 9 6"/>',
    refresh: '<polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/>',
    sliders: '<line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/>',
    rupee: '<path d="M6 3h12"/><path d="M6 8h12"/><path d="M6 13l8.5 8"/><path d="M6 13h3a4 4 0 0 0 0-10"/>',
    down: '<polyline points="6 9 12 15 18 9"/>',
    home: '<path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/>',
    inbox: '<polyline points="22 12 16 12 14 15 10 15 8 12 2 12"/><path d="M5.45 5.11L2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/>',
    history: '<path d="M3 12a9 9 0 1 0 2.64-6.36L3 8"/><polyline points="3 3 3 8 8 8"/><path d="M12 7v5l3 2"/>'
  };

  var UI = {};
  UI.icon = function (name, cls) { return '<svg class="svg-i ' + (cls || '') + '" viewBox="0 0 24 24" aria-hidden="true">' + (ICONS[name] || '') + '</svg>'; };

  /* Give icon-only row actions accessible names and native hover tooltips. */
  var ACTION_TITLES = { view: 'View', edit: 'Edit', delete: 'Delete', deactivate: 'Deactivate', activate: 'Activate',
    confirm: 'Confirm', cancel: 'Cancel', invoice: 'Generate invoice', receipt: 'View receipt', print: 'Print',
    adjust: 'Adjust stock', history: 'View stock history', 'stock-in': 'Stock in', 'stock-out': 'Stock out', download: 'Download', restore: 'Restore' };
  function labelRowActions(root) {
    (root || document).querySelectorAll('.row-actions button[data-act]').forEach(function (button) {
      var label = ACTION_TITLES[button.getAttribute('data-act')];
      if (!label) return;
      if (!button.getAttribute('title')) button.setAttribute('title', label);
      if (!button.getAttribute('aria-label')) button.setAttribute('aria-label', label);
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { labelRowActions(document); });
  else labelRowActions(document);
  var actionObserver = new MutationObserver(function (records) {
    records.forEach(function (record) { record.addedNodes.forEach(function (node) {
      if (node.nodeType === 1) labelRowActions(node);
    }); });
  });
  actionObserver.observe(document.documentElement, { childList: true, subtree: true });

  /* ---------- Formatting ---------- */
  UI.esc = function (s) {
    return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  var inrFmt = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2, maximumFractionDigits: 2 });
  UI.inr = function (n) { return n === null || n === undefined || n === '' || isNaN(Number(n)) ? '—' : inrFmt.format(Number(n)); };
  var numFmt = new Intl.NumberFormat('en-IN');
  UI.num = function (n) { return n === null || n === undefined || n === '' ? '—' : numFmt.format(Number(n)); };
  UI.pct = function (n) { return n === null || n === undefined ? '—' : Number(n) + '%'; };
  function parseDate(s) {
    if (!s) return null;
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
    return m ? new Date(+m[1], +m[2] - 1, +m[3]) : new Date(s);
  }
  UI.date = function (s) { var d = parseDate(s); return d && !isNaN(d) ? d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'; };
  UI.dateTime = function (s) {
    var d = parseDate(s);
    return d && !isNaN(d) ? d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) + ', ' + d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : '—';
  };
  UI.title = function (s) { return String(s || '').toLowerCase().replace(/_/g, ' ').replace(/\b\w/g, function (c) { return c.toUpperCase(); }); };
  UI.camelLabel = function (s) { return String(s).replace(/([A-Z])/g, ' $1').replace(/^./, function (c) { return c.toUpperCase(); }); };
  UI.today = function () { var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };

  var BADGE = {
    PAID: 'success', PARTIALLY_PAID: 'warning', UNPAID: 'danger',
    DRAFT: 'gold', CONFIRMED: 'success', CANCELLED: 'danger',
    STOCK_IN: 'success', STOCK_OUT: 'warning', GST: 'info', NON_GST: 'gray',
    CASH: 'gray', UPI: 'info', BANK_TRANSFER: 'info', CHEQUE: 'gold',
    INVOICE: 'info', PAYMENT: 'success', SALES_ORDER: 'gold', SALES_RETURN: 'warning', RETURN: 'warning',
    ADMIN: 'gold', SALES_EXECUTIVE: 'info'
  };
  UI.badge = function (value, label) {
    if (value === null || value === undefined || value === '') return '<span class="muted">—</span>';
    return '<span class="badge b-' + (BADGE[value] || 'gray') + '">' + UI.esc(label || UI.title(value)) + '</span>';
  };
  UI.activeBadge = function (a) { return '<span class="badge b-' + (a ? 'success' : 'gray') + '">' + (a ? 'Active' : 'Inactive') + '</span>'; };

  UI.debounce = function (fn, ms) { var t; return function () { var a = arguments, c = this; clearTimeout(t); t = setTimeout(function () { fn.apply(c, a); }, ms || 300); }; };
  UI.$ = function (sel, root) { return (root || document).querySelector(sel); };
  UI.$$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  /* ---------- Top progress bar (driven by api.js events) ---------- */
  document.addEventListener('api:loading', function (e) {
    var bar = document.getElementById('progress-bar');
    if (!bar) { bar = document.createElement('div'); bar.id = 'progress-bar'; bar.className = 'progress-bar'; document.body.appendChild(bar); }
    bar.classList.toggle('on', e.detail > 0);
  });

  /* ---------- Toast ---------- */
  UI.toast = function (message, type) {
    var root = document.getElementById('toast-root');
    if (!root) { root = document.createElement('div'); root.id = 'toast-root'; root.className = 'toast-root'; document.body.appendChild(root); }
    var t = document.createElement('div');
    t.className = 'toast ' + (type || '');
    t.setAttribute('role', 'status');
    t.innerHTML = '<div>' + UI.esc(message) + '</div>';
    root.appendChild(t);
    setTimeout(function () { t.remove(); }, type === 'error' ? 7000 : 4000);
  };
  UI.ok = function (m) { UI.toast(m, ''); };
  UI.err = function (e) { UI.toast(e && e.message ? e.message : String(e), 'error'); };

  /* ---------- Modal ---------- */
  var stack = [];
  UI.modal = function (o) {
    var ov = document.createElement('div');
    ov.className = 'overlay';
    ov.innerHTML =
      '<div class="modal ' + (o.size || '') + '" role="dialog" aria-modal="true">' +
      '<div class="modal-h"><h3>' + UI.esc(o.title || '') + '</h3><button class="btn btn-icon" data-close aria-label="Close">' + UI.icon('x') + '</button></div>' +
      '<div class="modal-b"></div>' + (o.footer !== undefined ? '<div class="modal-f"></div>' : '') + '</div>';
    var body = ov.querySelector('.modal-b');
    if (typeof o.body === 'string') body.innerHTML = o.body; else if (o.body) body.appendChild(o.body);
    var foot = ov.querySelector('.modal-f');
    if (foot && o.footer) foot.innerHTML = o.footer;
    var api = {
      el: ov, body: body, foot: foot,
      close: function () { ov.remove(); stack = stack.filter(function (x) { return x !== api; }); if (!stack.length) document.documentElement.classList.remove('modal-open'); if (o.onClose) o.onClose(); },
      title: function (t) { ov.querySelector('.modal-h h3').textContent = t; }
    };
    ov.addEventListener('click', function (e) { if (e.target.closest('[data-close]')) api.close(); });
    document.body.appendChild(ov);
    stack.push(api);
    document.documentElement.classList.add('modal-open');   // page behind the overlay does not scroll
    var first = ov.querySelector('input:not([type=hidden]), select, textarea');
    if (first && !o.noFocus) setTimeout(function () { first.focus(); }, 30);
    return api;
  };
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && stack.length) { stack[stack.length - 1].close(); }
  });

  // Confirmation dialog -> Promise<boolean>
  UI.confirm = function (o) {
    return new Promise(function (resolve) {
      var done = false;
      var m = UI.modal({
        title: o.title || 'Please confirm', size: 'sm',
        body: '<p style="margin:0">' + UI.esc(o.message || 'Are you sure?') + '</p>' + (o.note ? '<p class="hint">' + UI.esc(o.note) + '</p>' : ''),
        footer: '<button class="btn" data-no>Cancel</button><button class="btn ' + (o.danger ? 'btn-danger solid' : 'btn-primary') + '" data-yes>' + UI.esc(o.confirmText || 'Confirm') + '</button>',
        noFocus: true,
        onClose: function () { if (!done) { done = true; resolve(false); } }
      });
      m.el.querySelector('[data-no]').onclick = function () { done = true; m.close(); resolve(false); };
      m.el.querySelector('[data-yes]').onclick = function () { done = true; m.close(); resolve(true); };
    });
  };

  /* ---------- Busy buttons (prevents duplicate submissions) ---------- */
  UI.busy = async function (btn, fn) {
    if (btn) { if (btn.classList.contains('busy')) return; btn.classList.add('busy'); btn.setAttribute('aria-busy', 'true'); }
    try { return await fn(); }
    finally { if (btn) { btn.classList.remove('busy'); btn.removeAttribute('aria-busy'); } }
  };

  /* ---------- Tables & pagination ---------- */
  UI.loadingRow = function (cols) { return '<tr><td colspan="' + cols + '" class="loading"><span class="spinner"></span> Loading…</td></tr>'; };
  UI.emptyRow = function (cols, msg) { return '<tr><td colspan="' + cols + '"><div class="empty">' + UI.icon('inbox') + '<div>' + UI.esc(msg || 'No records found') + '</div></div></td></tr>'; };
  UI.errorRow = function (cols, msg) { return '<tr><td colspan="' + cols + '"><div class="empty">' + UI.icon('alert') + '<div>' + UI.esc(msg) + '</div></div></td></tr>'; };

  // Spring PagedModel: {content, page:{size,number,totalElements,totalPages}}  (also accepts flat Page)
  UI.normPage = function (d) {
    d = d || {};
    var p = d.page || d;
    var content = d.content || [];
    return {
      content: content,
      number: p.number !== undefined ? p.number : 0,
      size: p.size !== undefined ? p.size : content.length,
      totalElements: p.totalElements !== undefined ? p.totalElements : content.length,
      totalPages: p.totalPages !== undefined ? p.totalPages : 1
    };
  };

  UI.pager = function (el, page, onGo) {
    if (!el) return;
    var n = page.number, tp = Math.max(page.totalPages, 1), te = page.totalElements;
    var from = te === 0 ? 0 : n * page.size + 1, to = Math.min((n + 1) * page.size, te);
    var start = Math.max(0, Math.min(n - 2, tp - 5)), end = Math.min(tp, start + 5), btns = '';
    for (var i = start; i < end; i++) btns += '<button data-p="' + i + '" class="' + (i === n ? 'cur' : '') + '">' + (i + 1) + '</button>';
    el.innerHTML = '<div class="muted">' + (te ? 'Showing ' + from + '–' + to + ' of ' + UI.num(te) : 'No records') + '</div>' +
      '<div class="pager"><button data-p="' + (n - 1) + '" ' + (n <= 0 ? 'disabled' : '') + ' aria-label="Previous page">' + UI.icon('left') + '</button>' + btns +
      '<button data-p="' + (n + 1) + '" ' + (n >= tp - 1 ? 'disabled' : '') + ' aria-label="Next page">' + UI.icon('right') + '</button></div>';
    el.onclick = function (e) {
      var b = e.target.closest('button[data-p]');
      if (b && !b.disabled) onGo(parseInt(b.getAttribute('data-p'), 10));
    };
  };

  /* ---------- Async search select (calls backend `search` param) ---------- */
  // cfg: {placeholder, fetch(q)->Promise<items>, label(item)->html, sub(item)->html, disabled(item)->bool, onChange(item|null)}
  UI.asyncSelect = function (container, cfg) {
    var current = null, seq = 0, hl = -1, items = [];
    container.classList.add('asel');
    container.innerHTML =
      '<div class="asel-input"><input class="inp" type="text" autocomplete="off" placeholder="' + UI.esc(cfg.placeholder || 'Search…') + '"></div>' +
      '<div class="asel-sel hidden"><div data-sel></div><button type="button" class="btn btn-sm btn-icon" data-clear aria-label="Clear">' + UI.icon('x') + '</button></div>' +
      '<div class="asel-list hidden"></div>';
    var inputWrap = container.querySelector('.asel-input'), input = inputWrap.querySelector('input');
    var selBox = container.querySelector('.asel-sel'), list = container.querySelector('.asel-list');

    // The list is positioned against the viewport (fixed) so a scrolling modal body can never clip it;
    // it flips above the input when there is no room below.
    function place() {
      if (list.classList.contains('hidden')) return;
      var r = input.getBoundingClientRect(), below = window.innerHeight - r.bottom - 12, above = r.top - 12;
      var up = below < 180 && above > below, mh = Math.max(120, Math.min(260, up ? above : below));
      list.style.position = 'fixed'; list.style.left = r.left + 'px'; list.style.width = r.width + 'px'; list.style.right = 'auto';
      list.style.maxHeight = mh + 'px';
      list.style.top = up ? 'auto' : (r.bottom + 4) + 'px'; list.style.bottom = up ? (window.innerHeight - r.top + 4) + 'px' : 'auto';
    }
    window.addEventListener('resize', place); window.addEventListener('scroll', place, true);
    function render() {
      if (!items.length) { list.innerHTML = '<div class="asel-item dis">No results</div>'; place(); return; }
      list.innerHTML = items.map(function (it, i) {
        var dis = cfg.disabled && cfg.disabled(it);
        return '<div class="asel-item ' + (dis ? 'dis' : '') + (i === hl ? ' hl' : '') + '" data-i="' + i + '">' + cfg.label(it) + (cfg.sub ? '<small>' + cfg.sub(it) + '</small>' : '') + '</div>';
      }).join('');
      place();
    }
    async function load(q) {
      var my = ++seq;
      list.classList.remove('hidden');
      list.innerHTML = '<div class="asel-item dis"><span class="spinner"></span> Searching…</div>'; place();
      try {
        var res = await cfg.fetch(q);
        if (my !== seq) return;
        items = res || []; hl = -1; render();
      } catch (e) { if (my === seq) list.innerHTML = '<div class="asel-item dis">' + UI.esc(e.message) + '</div>'; }
    }
    var deb = UI.debounce(function () { load(input.value.trim()); }, 250);
    input.addEventListener('focus', function () { load(input.value.trim()); });
    input.addEventListener('input', deb);
    input.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault(); if (!items.length) return;
        hl = (hl + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length; render();
      } else if (e.key === 'Enter' && hl >= 0) { e.preventDefault(); pick(hl); }
    });
    list.addEventListener('mousedown', function (e) {
      var el = e.target.closest('.asel-item[data-i]'); if (el) { e.preventDefault(); pick(+el.getAttribute('data-i')); }
    });
    function pick(i) {
      var it = items[i]; if (!it || (cfg.disabled && cfg.disabled(it))) return;
      set(it); if (cfg.onChange) cfg.onChange(it);
    }
    function set(it) {
      current = it;
      list.classList.add('hidden'); input.value = '';
      if (it) { selBox.classList.remove('hidden'); inputWrap.classList.add('hidden'); selBox.querySelector('[data-sel]').innerHTML = cfg.label(it) + (cfg.sub ? '<small class="muted" style="display:block">' + cfg.sub(it) + '</small>' : ''); }
      else { selBox.classList.add('hidden'); inputWrap.classList.remove('hidden'); }
    }
    selBox.querySelector('[data-clear]').onclick = function () { set(null); if (cfg.onChange) cfg.onChange(null); input.focus(); };
    input.addEventListener('blur', function () { setTimeout(function () { list.classList.add('hidden'); }, 120); });
    return { value: function () { return current; }, set: set, clear: function () { set(null); }, el: container };
  };

  /* ---------- Forms: map backend validation errors onto fields ---------- */
  UI.clearErrors = function (form) {
    UI.$$('.field-err', form).forEach(function (e) { e.textContent = ''; });
    UI.$$('.invalid', form).forEach(function (e) { e.classList.remove('invalid'); });
    var a = form.querySelector('[data-alert]'); if (a) { a.classList.add('hidden'); a.textContent = ''; }
  };
  UI.formError = function (form, err) {
    var alertEl = form.querySelector('[data-alert]');
    if (!alertEl) { alertEl = document.createElement('div'); alertEl.setAttribute('data-alert', ''); alertEl.className = 'alert alert-danger hidden'; form.insertBefore(alertEl, form.firstChild); }
    var leftovers = [];
    if (err && err.fieldErrors) {
      Object.keys(err.fieldErrors).forEach(function (k) {
        var slot = form.querySelector('[data-err="' + k + '"]');
        if (slot) {
          slot.textContent = err.fieldErrors[k];
          var inp = form.querySelector('[name="' + k + '"]'); if (inp) inp.classList.add('invalid');
        } else leftovers.push(err.fieldErrors[k]);
      });
    }
    var msg = leftovers.length ? leftovers.join(' · ') : ((err && err.fieldErrors) ? 'Please correct the highlighted fields.' : (err && err.message) || 'Request failed');
    alertEl.textContent = msg; alertEl.classList.remove('hidden');
  };
  UI.field = function (name, label, inner, opts) {
    opts = opts || {};
    return '<div class="' + (opts.full ? 'full' : '') + '"><label class="lbl">' + UI.esc(label) + (opts.req ? ' <span class="req">*</span>' : '') + '</label>' + inner +
      '<div class="field-err" data-err="' + name + '"></div>' + (opts.hint ? '<div class="hint">' + opts.hint + '</div>' : '') + '</div>';
  };

  /* ---------- Printing (invoice / receipt) via hidden iframe ---------- */
  UI.print = function (html, title) {
    var f = document.createElement('iframe');
    f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
    f.srcdoc = '<!doctype html><html><head><meta charset="utf-8"><title>' + UI.esc(title || 'Print') + '</title><link rel="stylesheet" href="' + Api.root + 'assets/css/theme.css"><style>body{background:#fff;padding:28px}.tbl th{-webkit-print-color-adjust:exact;print-color-adjust:exact}</style></head><body>' + html + '</body></html>';
    f.onload = function () { setTimeout(function () { try { f.contentWindow.focus(); f.contentWindow.print(); } catch (e) { UI.err(e); } }, 200); };
    document.body.appendChild(f);
    setTimeout(function () { f.remove(); }, 120000);
  };

  /* ---------- Table action icon labels / hover tooltips ---------- */
  function initTableActionTooltips(root) {
    (root || document).querySelectorAll('.row-actions button, .row-actions a').forEach(function (el) {
      var label = (el.getAttribute('aria-label') || el.getAttribute('title') || el.textContent || '').replace(/\s+/g, ' ').trim();
      if (!label) return;
      if (!el.hasAttribute('title')) el.setAttribute('title', label);
      if (!el.hasAttribute('aria-label')) el.setAttribute('aria-label', label);
    });
  }
  initTableActionTooltips();
  var actionTooltipObserver = new MutationObserver(function (records) {
    records.forEach(function (record) {
      Array.prototype.slice.call(record.addedNodes).forEach(function (node) {
        if (node.nodeType === 1) initTableActionTooltips(node);
      });
    });
  });
  actionTooltipObserver.observe(document.body, { childList: true, subtree: true });

  window.UI = UI;
})();
