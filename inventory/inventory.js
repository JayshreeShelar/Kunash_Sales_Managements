/* Inventory page.
   APIs: GET /api/products (stock levels, lowStock filter), GET /api/inventory/history (productId, movementType),
         POST /api/inventory/stock-adjustments (ADMIN), GET /api/categories.
   Stock is never changed locally: the table is reloaded from the API after every adjustment. */
(function () {
  'use strict';
  var $ = UI.$, isAdmin = false, lPage = 0, hPage = 0, hProduct = null;

  Shell.ready.then(async function (user) {
    isAdmin = user.role === 'ADMIN';
    if (isAdmin) { var b = $('#adjust-btn'); b.classList.remove('hidden'); b.innerHTML = UI.icon('sliders') + ' Stock adjustment'; b.onclick = function () { openAdjust(null); }; }

    try {
      var cats = await Api.categories.list();
      $('#l-cat').insertAdjacentHTML('beforeend', cats.map(function (c) { return '<option value="' + c.id + '">' + UI.esc(c.name) + '</option>'; }).join(''));
    } catch (e) { UI.err(e); }

    $('#tabs').addEventListener('click', function (e) { var t = e.target.closest('.tab'); if (t) showTab(t.getAttribute('data-tab')); });
    var lReload = function () { lPage = 0; loadLevels(); };
    $('#l-search').addEventListener('input', UI.debounce(lReload, 350));
    ['#l-cat', '#l-low', '#l-sort', '#l-dir'].forEach(function (s) { $(s).addEventListener('change', lReload); });
    $('#l-body').addEventListener('click', function (e) {
      var b = e.target.closest('button[data-act]'); if (!b) return;
      var tr = b.closest('tr'), prod = { id: Number(tr.getAttribute('data-id')), sku: tr.getAttribute('data-sku'), name: tr.getAttribute('data-name'), stockQuantity: Number(tr.getAttribute('data-stock')) };
      if (b.getAttribute('data-act') === 'adjust') openAdjust(prod);
      if (b.getAttribute('data-act') === 'history') { showTab('history'); hProductPicker.set(prod); hProduct = prod; hPage = 0; loadHistory(); }
    });

    var hProductPicker = Pickers.product($('#h-product'), { activeOnly: false, placeholder: 'Filter by product…', onChange: function (p) { hProduct = p; hPage = 0; loadHistory(); } });
    $('#h-type').addEventListener('change', function () { hPage = 0; loadHistory(); });
    $('#h-reset').onclick = function () { hProductPicker.clear(); hProduct = null; $('#h-type').value = ''; hPage = 0; loadHistory(); };
    loadLevels();
  });

  var historyLoaded = false;
  function showTab(name) {
    UI.$$('.tab').forEach(function (t) { t.classList.toggle('active', t.getAttribute('data-tab') === name); });
    $('#tab-levels').classList.toggle('hidden', name !== 'levels');
    $('#tab-history').classList.toggle('hidden', name !== 'history');
    if (name === 'history' && !historyLoaded) { historyLoaded = true; loadHistory(); }
  }

  async function loadLevels() {
    var tb = $('#l-body'); tb.innerHTML = UI.loadingRow(8);
    try {
      var d = UI.normPage(await Api.products.list({
        search: $('#l-search').value.trim(), categoryId: $('#l-cat').value, lowStock: $('#l-low').value,
        sortBy: $('#l-sort').value, sortDir: $('#l-dir').value, page: lPage, size: 10
      }));
      tb.innerHTML = d.content.length ? d.content.map(function (p) {
        return '<tr data-id="' + p.id + '" data-sku="' + UI.esc(p.sku) + '" data-name="' + UI.esc(p.name) + '" data-stock="' + p.stockQuantity + '"' + (p.lowStock ? ' class="row-hl"' : '') + '>' +
          '<td class="mono"><b>' + UI.esc(p.sku) + '</b></td><td>' + UI.esc(p.name) + '</td><td>' + UI.esc(p.categoryName) + '</td>' +
          '<td class="r mono"><b>' + UI.num(p.stockQuantity) + '</b></td><td class="r mono">' + UI.num(p.minStockLevel) + '</td>' +
          '<td>' + (p.lowStock ? '<span class="badge b-danger">Low stock</span>' : '<span class="badge b-success">In stock</span>') + '</td><td>' + UI.activeBadge(p.active) + '</td>' +
          '<td><div class="row-actions">' + (isAdmin ? '<button class="btn btn-sm" data-act="adjust">' + UI.icon('sliders') + ' Adjust</button>' : '') +
          '<button type="button" class="btn btn-sm btn-icon" data-act="history" title="View stock history" aria-label="View stock history">' + UI.icon('history') + '</button></div></td></tr>';
      }).join('') : UI.emptyRow(8, 'No products match your filters');
      UI.pager($('#l-pager'), d, function (p) { lPage = p; loadLevels(); });
    } catch (e) { tb.innerHTML = UI.errorRow(8, e.message); }
  }

  async function loadHistory() {
    var tb = $('#h-body'); tb.innerHTML = UI.loadingRow(7);
    try {
      var d = UI.normPage(await Api.inventory.history({ productId: hProduct ? hProduct.id : '', movementType: $('#h-type').value, page: hPage, size: 10 }));
      tb.innerHTML = d.content.length ? d.content.map(function (h) {
        return '<tr><td>' + UI.dateTime(h.createdAt) + '</td><td class="mono">' + UI.esc(h.sku) + '</td><td>' + UI.esc(h.productName) + '</td><td>' + UI.badge(h.movementType) +
          '</td><td class="r mono">' + (h.movementType === 'STOCK_OUT' ? '−' : '+') + UI.num(h.quantity) + '</td><td class="r mono">' + UI.num(h.balanceAfter) + '</td><td>' + (UI.esc(h.remarks) || '<span class="muted">—</span>') + '</td></tr>';
      }).join('') : UI.emptyRow(7, 'No stock movements found');
      UI.pager($('#h-pager'), d, function (p) { hPage = p; loadHistory(); });
    } catch (e) { tb.innerHTML = UI.errorRow(7, e.message); }
  }

  function openAdjust(prefill) {
    var m = UI.modal({
      title: 'Stock adjustment', size: 'sm',
      body: '<form id="aform" novalidate><div data-alert class="alert alert-danger hidden"></div>' +
        UI.field('productId', 'Product', '<div id="a-product"></div><input type="hidden" name="productId">', { req: true }) +
        '<div style="height:12px"></div>' +
        UI.field('movementType', 'Movement type', '<select class="inp" name="movementType"><option value="STOCK_IN">Stock in (add stock)</option><option value="STOCK_OUT">Stock out (remove stock)</option></select>', { req: true }) +
        '<div style="height:12px"></div>' +
        UI.field('quantity', 'Quantity', '<input class="inp" name="quantity" type="number" min="1" max="1000000" step="1">', { req: true, hint: 'The system rejects any adjustment that would make stock negative.' }) +
        '<div style="height:12px"></div>' +
        UI.field('remarks', 'Remarks', '<input class="inp" name="remarks" maxlength="255" placeholder="Reason for adjustment (optional)">') + '</form>',
      footer: '<button class="btn" data-close>Cancel</button><button class="btn btn-primary" id="save">Update stock</button>'
    });
    var f = m.el.querySelector('#aform');
    var picker = Pickers.product(m.el.querySelector('#a-product'), { activeOnly: false });
    if (prefill) picker.set(prefill);
    var save = function (btn) {
      UI.busy(btn, async function () {
        UI.clearErrors(f);
        var prod = picker.value(), q = f.quantity.value === '' ? null : Number(f.quantity.value), er = {};
        if (!prod) er.productId = 'Product is required';
        if (q === null) er.quantity = 'Quantity is required'; else if (!Number.isInteger(q) || q < 1) er.quantity = 'Quantity must be at least 1'; else if (q > 1000000) er.quantity = 'Quantity cannot exceed 1000000';
        if (Object.keys(er).length) return UI.formError(f, { fieldErrors: er });
        try {
          var r = await Api.inventory.adjust({ productId: prod.id, movementType: f.movementType.value, quantity: q, remarks: f.remarks.value.trim() || null });
          UI.ok(r.message || 'Stock updated successfully'); m.close(); loadLevels(); if (historyLoaded) loadHistory();
        } catch (e) { UI.formError(f, e); }
      });
    };
    m.el.querySelector('#save').onclick = function (e) { save(e.currentTarget); };
    f.addEventListener('submit', function (e) { e.preventDefault(); save(m.el.querySelector('#save')); });
  }
})();
