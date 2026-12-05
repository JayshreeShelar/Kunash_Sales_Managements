/* Admin Sales Executive management: list, create, edit, deactivate and password reset. */
(function () {
  'use strict';
  var $ = UI.$, rows = [];
  Shell.ready.then(function () {
    $('#add-btn').innerHTML = UI.icon('plus') + ' Add Sales Executive';
    $('#add-btn').onclick = function () { openForm(null); };
    $('#f-search').addEventListener('input', render);
    $('#tbody').addEventListener('click', onAction);
    load();
  });
  async function load() {
    $('#tbody').innerHTML = UI.loadingRow(7);
    try { rows = await Api.users.list(); render(); }
    catch (e) { $('#tbody').innerHTML = UI.errorRow(7, e.message); }
  }
  function render() {
    var q = $('#f-search').value.trim().toLowerCase();
    var list = rows.filter(function (u) { return !q || (u.fullName || '').toLowerCase().includes(q) || (u.email || '').toLowerCase().includes(q); });
    $('#tbody').innerHTML = list.length ? list.map(function (u) {
      return '<tr data-id="' + u.id + '"><td class="mono">' + u.id + '</td><td><b>' + UI.esc(u.fullName) + '</b></td><td>' + UI.esc(u.email) + '</td><td>' + UI.badge(u.role, Auth.roleLabel(u.role)) + '</td><td>' + UI.activeBadge(u.active) + '</td><td>' + UI.dateTime(u.createdAt) + '</td><td><div class="row-actions">' +
        '<button class="btn btn-sm" data-act="edit">' + UI.icon('edit') + ' Edit</button>' +
        '<button class="btn btn-sm" data-act="reset">Reset password</button>' +
        (u.active ? '<button class="btn btn-sm btn-danger" data-act="deactivate">Deactivate</button>' : '') + '</div></td></tr>';
    }).join('') : UI.emptyRow(7, 'No Sales Executives match your filter');
    $('#count').textContent = list.length + ' of ' + rows.length + ' users';
  }
  function onAction(e) {
    var b = e.target.closest('button[data-act]'); if (!b) return;
    var id = Number(b.closest('tr').getAttribute('data-id')), act = b.dataset.act;
    var u = rows.find(function (x) { return x.id === id; });
    if (act === 'edit') openForm(u);
    if (act === 'reset') resetPassword(u, b);
    if (act === 'deactivate') deactivate(u, b);
  }
  function openForm(user) {
    var edit = !!user;
    var m = UI.modal({ title: edit ? 'Edit Sales Executive' : 'Add Sales Executive', size: 'sm',
      body: '<form id="uform" novalidate autocomplete="off"><div data-alert class="alert alert-danger hidden"></div>' +
        UI.field('fullName', 'Full name', '<input class="inp" name="fullName" maxlength="100" value="' + (edit ? UI.esc(user.fullName) : '') + '">', { req: true }) + '<div style="height:12px"></div>' +
        UI.field('email', 'Email', '<input class="inp" name="email" type="email" maxlength="150" value="' + (edit ? UI.esc(user.email) : '') + '">', { req: true }) + '<div style="height:12px"></div>' +
        (edit ? '' : UI.field('password', 'Password', '<input class="inp" name="password" type="password" maxlength="72" autocomplete="new-password">', { req: true, hint: '8 to 72 characters' })) + '</form>',
      footer: '<button class="btn" data-close>Cancel</button><button class="btn btn-primary" id="save">' + (edit ? 'Save changes' : 'Create user') + '</button>' });
    var f = m.el.querySelector('#uform');
    m.el.querySelector('#save').onclick = function (ev) { UI.busy(ev.currentTarget, async function () {
      UI.clearErrors(f);
      var body = { fullName: f.fullName.value.trim(), email: f.email.value.trim() }, er = {};
      if (!body.fullName) er.fullName = 'Full name is required';
      if (!body.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email)) er.email = 'Enter a valid email';
      if (!edit) { body.password = f.password.value; if (body.password.length < 8 || body.password.length > 72) er.password = 'Password must be 8 to 72 characters'; }
      if (Object.keys(er).length) return UI.formError(f, { fieldErrors: er });
      try { var r = edit ? await Api.users.update(user.id, body) : await Api.users.create(body); UI.ok(r.message || 'Sales Executive saved'); m.close(); load(); }
      catch (err) { UI.formError(f, err); }
    }); };
    f.addEventListener('submit', function (ev) { ev.preventDefault(); m.el.querySelector('#save').click(); });
  }
  async function deactivate(user, btn) {
    var ok = await UI.confirm({ title: 'Deactivate Sales Executive', message: 'This user will no longer be able to access the system.', confirmText: 'Deactivate', danger: true });
    if (!ok) return;
    await UI.busy(btn, async function () { try { var r = await Api.users.deactivate(user.id); UI.ok(r.message || 'User deactivated'); load(); } catch (e) { UI.err(e); } });
  }
  async function resetPassword(user, btn) {
    var m = UI.modal({ title: 'Reset password · ' + user.fullName, size: 'sm',
      body: '<form id="rpform"><div data-alert class="alert alert-danger hidden"></div>' + UI.field('newPassword', 'New password', '<input class="inp" name="newPassword" type="password" minlength="8" maxlength="72" autocomplete="new-password">', { req: true, hint: '8 to 72 characters. Password is stored as a BCrypt hash.' }) + '</form>',
      footer: '<button class="btn" data-close>Cancel</button><button class="btn btn-primary" id="reset-save">Reset password</button>' });
    var f = m.el.querySelector('#rpform');
    m.el.querySelector('#reset-save').onclick = function (ev) { UI.busy(ev.currentTarget, async function () {
      UI.clearErrors(f); var pw = f.newPassword.value;
      if (pw.length < 8 || pw.length > 72) return UI.formError(f, { fieldErrors: { newPassword: 'Password must be 8 to 72 characters' } });
      try { var r = await Api.users.resetPassword(user.id, pw); UI.ok(r.message || 'Password reset successfully'); m.close(); } catch (e) { UI.formError(f, e); }
    }); };
  }
})();
