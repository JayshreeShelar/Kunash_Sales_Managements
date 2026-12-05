/* Categories page.
   APIs: GET /api/categories (all roles), POST /api/categories (ADMIN).
   The backend returns the full list (no pagination / search parameters), so the filter box
   only narrows the rows already returned by the API. */
(function () {
  'use strict';
  var $ = UI.$, rows = [];

  Shell.ready.then(function (user) {
    if (user.role === 'ADMIN') {
      var b = $('#add-btn'); b.classList.remove('hidden'); b.innerHTML = UI.icon('plus') + ' Add Category'; b.onclick = openForm;
    }
    $('#f-search').addEventListener('input', render);
    load();
  });

  async function load() {
    $('#tbody').innerHTML = UI.loadingRow(3);
    try { rows = await Api.categories.list(); render(); }
    catch (e) { $('#tbody').innerHTML = UI.errorRow(3, e.message); }
  }

  function render() {
    var q = $('#f-search').value.trim().toLowerCase();
    var list = rows.filter(function (c) { return !q || c.name.toLowerCase().indexOf(q) !== -1; });
    $('#tbody').innerHTML = list.length ? list.map(function (c) {
      return '<tr><td class="mono">' + c.id + '</td><td><b>' + UI.esc(c.name) + '</b></td><td>' + UI.dateTime(c.createdAt) + '</td></tr>';
    }).join('') : UI.emptyRow(3, rows.length ? 'No categories match your filter' : 'No categories yet');
    $('#count').textContent = list.length + ' of ' + rows.length + ' categories';
  }

  function openForm() {
    var m = UI.modal({
      title: 'Add category', size: 'sm',
      body: '<form id="cform" novalidate><div data-alert class="alert alert-danger hidden"></div>' +
        UI.field('name', 'Category name', '<input class="inp" name="name" maxlength="100" placeholder="e.g. Electronics">', { req: true }) + '</form>',
      footer: '<button class="btn" data-close>Cancel</button><button class="btn btn-primary" id="save">Create category</button>'
    });
    var f = m.el.querySelector('#cform');
    var submit = function (btn) {
      UI.busy(btn, async function () {
        UI.clearErrors(f);
        var name = f.name.value.trim();
        if (!name) return UI.formError(f, { fieldErrors: { name: 'Category name is required' } });
        try { var r = await Api.categories.create({ name: name }); UI.ok(r.message || 'Category created successfully'); m.close(); load(); }
        catch (e) { UI.formError(f, e); }
      });
    };
    m.el.querySelector('#save').onclick = function (e) { submit(e.currentTarget); };
    f.addEventListener('submit', function (e) { e.preventDefault(); submit(m.el.querySelector('#save')); });
  }
})();
