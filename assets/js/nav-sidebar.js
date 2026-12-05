/* =====================================================================
   nav-sidebar.js - application shell.
   1. Guards the page (JWT present/unexpired, role allowed).
   2. Loads partials/nav-sidebar.html and mounts sidebar + header.
   3. Sidebar collapse/expand arrow on the sidebar/header intersection (desktop: icon rail, mobile: off-canvas).
   4. Header: menu search, notifications popover, full-screen button, profile dropdown (profile details + Logout)
      and logout confirmation.
   5. Exposes Shell.ready (Promise<user>) - page scripts start from it.
   Page <body> attributes: data-page (menu key), data-title, data-roles ("ADMIN" or empty = any role).
   ===================================================================== */
(function () {
  'use strict';
  var resolveReady, LS_KEY = 'kunash_sidebar_collapsed';
  var mobileMq = window.matchMedia('(max-width: 900px)');
  window.Shell = { ready: new Promise(function (r) { resolveReady = r; }) };

  /* Logout always asks first; the action runs only after Confirm. */
  Shell.confirmLogout = async function (btn) {
    var ok = await UI.confirm({ title: 'Logout', message: 'Are you sure you want to log out?', note: 'You will need to sign in again to continue.', confirmText: 'Logout', danger: true });
    if (!ok) return;
    await UI.busy(btn, Auth.logout);
  };

  function readCollapsed() { try { return localStorage.getItem(LS_KEY) === '1'; } catch (e) { return false; } }
  function saveCollapsed(v) { try { localStorage.setItem(LS_KEY, v ? '1' : '0'); } catch (e) { /* ignore */ } }

  async function boot() {
    var body = document.body;
    var roles = (body.getAttribute('data-roles') || '').split(',').map(function (s) { return s.trim(); }).filter(Boolean);
    var user = Auth.requireAuth(roles);
    if (!user) return;                       // redirecting

    var sideMount = document.getElementById('sidebar-mount');
    var topMount = document.getElementById('topbar-mount');
    try {
      var res = await fetch(Api.root + 'partials/nav-sidebar.html', { cache: 'no-cache' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      var tpl = document.createElement('template');
      tpl.innerHTML = await res.text();
      var aside = tpl.content.querySelector('aside'), header = tpl.content.querySelector('header');

      // role-based visibility + links + active state
      var page = body.getAttribute('data-page');
      UI.$$('[data-roles]', aside).forEach(function (el) {
        if (el.getAttribute('data-roles').split(',').indexOf(user.role) === -1) el.remove();
      });
      UI.$$('.sb-link', aside).forEach(function (a) {
        var label = a.textContent.trim();
        a.href = Api.root + a.getAttribute('data-href');
        a.title = label;
        a.innerHTML = UI.icon(a.getAttribute('data-icon')) + '<span class="sb-txt">' + UI.esc(label) + '</span>';
        if (a.getAttribute('data-key') === page) { a.classList.add('active'); a.setAttribute('aria-current', 'page'); }
      });
      UI.$$('.sb-group', aside).forEach(function (g) {
        var n = g.nextElementSibling;
        if (!n || n.classList.contains('sb-group')) g.remove();
      });

      UI.$$('img[data-logo]', aside).forEach(function (i) { i.src = Api.root + 'assets/img/kunash-logo.png'; });
      var name = user.fullName || user.email || 'User';
      var initial = name.trim().charAt(0).toUpperCase();
      aside.querySelector('#sb-avatar').textContent = initial;
      aside.querySelector('#sb-name').textContent = name;
      aside.querySelector('#sb-role').textContent = Auth.roleLabel(user.role);
      var sbLogout = aside.querySelector('#logout-btn');
      sbLogout.innerHTML = UI.icon('logout') + '<span class="sb-txt">Logout</span>';
      sbLogout.addEventListener('click', function (e) { Shell.confirmLogout(e.currentTarget); });

      header.querySelector('#tb-avatar').textContent = initial;
      header.querySelector('#tb-name').textContent = name;
      header.querySelector('#tb-chev').innerHTML = UI.icon('down');

      sideMount.replaceWith(aside);
      topMount.replaceWith(header);

      buildProfile(header, user, name, initial);
      buildSearch(header, aside);
      buildBell(header);
      buildFullscreen(header);
      buildToggle(aside);
    } catch (e) {
      sideMount.outerHTML = '<div class="alert alert-danger" style="margin:16px">Could not load navigation (' + UI.esc(e.message) + '). Open the app through a web server (Live Server with the proxy setting, or <code>node serve.js</code>) rather than as a file.</div>';
    }

    var notice = Auth.takeNotice();
    if (notice) UI.toast(notice, 'warn');
    resolveReady(user);
  }

  /* ---------- Sidebar toggle arrow: top intersection of sidebar right border and header bottom border ---------- */
  function buildToggle(aside) {
    var body = document.body;
    var btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'sb-toggle no-print'; btn.id = 'sb-toggle';
    document.body.appendChild(btn);
    var scrim = null;

    if (!mobileMq.matches && readCollapsed()) body.classList.add('sb-collapsed');

    function refresh() {
      var open = mobileMq.matches ? body.classList.contains('sb-open') : !body.classList.contains('sb-collapsed');
      btn.innerHTML = UI.icon(open ? 'left' : 'right');
      btn.setAttribute('aria-label', open ? 'Collapse sidebar' : 'Expand sidebar');
      btn.setAttribute('aria-expanded', String(open));
      btn.title = open ? 'Collapse sidebar' : 'Expand sidebar';
    }
    function closeMobile() { body.classList.remove('sb-open'); if (scrim) { scrim.remove(); scrim = null; } refresh(); }
    function openMobile() {
      body.classList.add('sb-open');
      scrim = document.createElement('div'); scrim.className = 'sb-scrim'; scrim.onclick = closeMobile; document.body.appendChild(scrim);
      refresh();
    }
    btn.addEventListener('click', function () {
      if (mobileMq.matches) { body.classList.contains('sb-open') ? closeMobile() : openMobile(); }
      else { var c = body.classList.toggle('sb-collapsed'); saveCollapsed(c); refresh(); }
    });
    UI.$$('.sb-link', aside).forEach(function (a) { a.addEventListener('click', function () { if (mobileMq.matches) closeMobile(); }); });
    var onChange = function () {
      if (mobileMq.matches) { body.classList.remove('sb-collapsed'); closeMobile(); }
      else { closeMobile(); body.classList.toggle('sb-collapsed', readCollapsed()); }
      refresh();
    };
    if (mobileMq.addEventListener) mobileMq.addEventListener('change', onChange); else mobileMq.addListener(onChange);
    refresh();
  }

  /* ---------- Header extras (UI only: no API calls) ---------- */
  var HI = {
    bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/>',
    expand: '<polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/>',
    shrink: '<polyline points="4 14 10 14 10 20"/><polyline points="20 10 14 10 14 4"/><line x1="14" y1="10" x2="21" y2="3"/><line x1="3" y1="21" x2="10" y2="14"/>'
  };
  function hi(name) { return '<svg class="svg-i" viewBox="0 0 24 24" aria-hidden="true">' + HI[name] + '</svg>'; }

  /* Header search: quick-jump over the sidebar menu entries the signed-in role can already see. */
  function buildSearch(header, aside) {
    var wrap = header.querySelector('#tb-search'), input = header.querySelector('#tb-search-input'), box = header.querySelector('#tb-results');
    header.querySelector('#tb-search-ic').outerHTML = UI.icon('search');
    var items = UI.$$('.sb-link', aside).map(function (a) { return { label: a.getAttribute('title') || a.textContent.trim(), href: a.href, icon: a.getAttribute('data-icon') }; });
    var shown = [], hl = -1;
    function close() { box.classList.add('hidden'); hl = -1; }
    function paint() {
      UI.$$('.tb-res', box).forEach(function (el, i) { el.classList.toggle('hl', i === hl); });
    }
    function open() {
      var q = input.value.trim().toLowerCase();
      if (!q) { close(); return; }
      shown = items.filter(function (it) { return it.label.toLowerCase().indexOf(q) !== -1; });
      box.innerHTML = shown.length
        ? shown.map(function (it) { return '<a class="tb-res" role="option" href="' + UI.esc(it.href) + '">' + UI.icon(it.icon) + '<span>' + UI.esc(it.label) + '</span></a>'; }).join('')
        : '<div class="tb-res-none">No matching page</div>';
      hl = shown.length ? 0 : -1; paint();
      box.classList.remove('hidden');
    }
    input.addEventListener('input', open);
    input.addEventListener('focus', open);
    input.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown' && shown.length) { e.preventDefault(); hl = (hl + 1) % shown.length; paint(); }
      else if (e.key === 'ArrowUp' && shown.length) { e.preventDefault(); hl = (hl - 1 + shown.length) % shown.length; paint(); }
      else if (e.key === 'Enter' && hl >= 0 && shown[hl]) { e.preventDefault(); window.location.href = shown[hl].href; }
      else if (e.key === 'Escape') { close(); input.blur(); }
    });
    document.addEventListener('click', function (e) { if (!wrap.contains(e.target)) close(); });
  }

  /* Notifications: the backend has no notification endpoint, so this is an honest empty popover. */
  function buildBell(header) {
    var btn = header.querySelector('#tb-bell'), menu = header.querySelector('#tb-bell-menu');
    btn.innerHTML = hi('bell');
    function close() { menu.classList.add('hidden'); btn.setAttribute('aria-expanded', 'false'); }
    btn.addEventListener('click', function () { var open = menu.classList.toggle('hidden') === false; btn.setAttribute('aria-expanded', String(open)); });
    document.addEventListener('click', function (e) { if (!menu.contains(e.target) && !btn.contains(e.target)) close(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
  }

  function buildFullscreen(header) {
    var btn = header.querySelector('#tb-full');
    if (!document.documentElement.requestFullscreen) { btn.remove(); return; }
    function refresh() { var on = !!document.fullscreenElement; btn.innerHTML = hi(on ? 'shrink' : 'expand'); btn.title = on ? 'Exit full screen' : 'Full screen'; }
    btn.addEventListener('click', function () {
      var p = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
      if (p && p.catch) p.catch(function () { /* ignored: browser refused */ });
    });
    document.addEventListener('fullscreenchange', refresh);
    refresh();
  }

  /* ---------- Profile dropdown ---------- */
  function buildProfile(header, user, name, initial) {
    var btn = header.querySelector('#profile-btn'), menu = header.querySelector('#profile-menu');
    menu.innerHTML =
      '<div class="pm-rows pm-compact">' +
      '<div class="pm-email-row"><span class="muted">Email</span><b class="pm-email-value" title="' + UI.esc(user.email || '') + '">' + UI.esc(user.email || 'Email unavailable') + '</b></div>' +
      '<div><span class="muted">Role</span><span class="role-chip">' + UI.esc(Auth.roleLabel(user.role)) + '</span></div>' +
      '</div>' +
      '<div class="pm-actions">' +
      '<button class="pm-item danger" type="button" role="menuitem" id="pm-logout">' + UI.icon('logout') + ' Logout</button>' +
      '</div>';

    function close() { menu.classList.add('hidden'); btn.setAttribute('aria-expanded', 'false'); }
    function toggle() { var open = menu.classList.toggle('hidden') === false; btn.setAttribute('aria-expanded', String(open)); }
    btn.addEventListener('click', function () { toggle(); });
    document.addEventListener('click', function (e) { if (!menu.contains(e.target) && !btn.contains(e.target)) close(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
    menu.querySelector('#pm-logout').addEventListener('click', function (e) { close(); Shell.confirmLogout(e.currentTarget); });
  }

  document.addEventListener('DOMContentLoaded', boot);
})();
