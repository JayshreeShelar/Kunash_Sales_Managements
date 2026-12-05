/* Sales Orders page.
   APIs: GET /api/sales-orders (history, filters), GET /api/sales-orders/{id}, POST /api/sales-orders,
         PUT /api/sales-orders/{id} (DRAFT only), PATCH /api/sales-orders/{id}/confirm, PATCH /api/sales-orders/{id}/cancel,
         POST /api/invoices/sales-orders/{id}, GET /api/customers, GET /api/products.
   Prices, discounts, GST, totals and all stock effects are calculated by the backend; this page only displays them. */
(function () {
  'use strict';
  var $ = UI.$, page = 0, customerFilter = null;

  Shell.ready.then(function () {
    $('#add-btn').innerHTML = UI.icon('plus') + ' New Sales Order';
    $('#add-btn').onclick = function () { openForm(null); };
    customerFilter = Pickers.customer($('#f-customer'), { activeOnly: false, placeholder: 'Any customer', onChange: reload });
    $('#f-search').addEventListener('input', UI.debounce(reload, 350));
    ['#f-status', '#f-from', '#f-to', '#f-sort', '#f-dir'].forEach(function (s) { $(s).addEventListener('change', reload); });
    $('#f-reset').onclick = function () {
      $('#f-search').value = ''; $('#f-status').value = ''; $('#f-from').value = ''; $('#f-to').value = '';
      $('#f-sort').value = 'createdAt'; $('#f-dir').value = 'desc'; customerFilter.clear(); reload();
    };
    $('#tbody').addEventListener('click', onRowClick);
    load();
  });

  function reload() { page = 0; load(); }

  async function load() {
    var tb = $('#tbody'); tb.innerHTML = UI.loadingRow(7);
    var from = $('#f-from').value, to = $('#f-to').value;
    if (from && to && from > to) { tb.innerHTML = UI.errorRow(7, 'From date cannot be after To date'); return; }
    try {
      var c = customerFilter.value();
      var d = UI.normPage(await Api.salesOrders.list({
        search: $('#f-search').value.trim(), status: $('#f-status').value, customerId: c ? c.id : '', fromDate: from, toDate: to,
        sortBy: $('#f-sort').value, sortDir: $('#f-dir').value, page: page, size: 10
      }));
      tb.innerHTML = d.content.length ? d.content.map(row).join('') : UI.emptyRow(7, 'No sales orders match your filters');
      UI.pager($('#pager'), d, function (p) { page = p; load(); });
    } catch (e) { tb.innerHTML = UI.errorRow(7, e.message); }
  }

  function actions(o) {
    var a = '<button class="btn btn-sm" data-act="view">' + UI.icon('eye') + ' View</button>';
    if (o.status === 'DRAFT') a += '<button class="btn btn-sm" data-act="edit">' + UI.icon('edit') + ' Edit</button><button class="btn btn-sm btn-primary" data-act="confirm">' + UI.icon('check') + ' Confirm</button>';
    if (o.status === 'CONFIRMED') a += '<button class="btn btn-sm btn-gold" data-act="invoice">' + UI.icon('file') + ' Generate invoice</button>';
    if (o.status !== 'CANCELLED') a += '<button class="btn btn-sm btn-danger" data-act="cancel">' + UI.icon('x') + ' Cancel</button>';
    return a;
  }
  function row(o) {
    return '<tr data-id="' + o.id + '"><td class="mono"><b>' + UI.esc(o.orderNumber) + '</b></td><td>' + UI.esc(o.customerName) + '<div class="muted mono" style="font-size:11.5px">' + UI.esc(o.customerCode) + '</div></td>' +
      '<td>' + UI.dateTime(o.createdAt) + '</td><td class="r mono">' + (o.items ? o.items.length : '—') + '</td><td class="r mono"><b>' + UI.inr(o.totalPayable) + '</b></td><td>' + UI.badge(o.status) +
      '</td><td><div class="row-actions">' + actions(o) + '</div></td></tr>';
  }

  function onRowClick(e) {
    var b = e.target.closest('button[data-act]'); if (!b) return;
    var id = b.closest('tr').getAttribute('data-id');
    doAction(b.getAttribute('data-act'), id, b);
  }

  /* One handler for row and modal buttons. Buttons are locked while a request is running (no duplicate submits). */
  async function doAction(act, id, btn, afterDone) {
    if (act === 'view') return openView(id);
    if (act === 'edit') return openForm(id);
    var cfg = {
      confirm: { title: 'Confirm sales order', message: 'Confirm this order? Stock is validated and deducted by the system on confirmation. This cannot be repeated.', ok: 'Confirm order', call: Api.salesOrders.confirm, danger: false },
      cancel: { title: 'Cancel sales order', message: 'Cancel this sales order?', note: 'If the order was confirmed, the system restores the deducted stock. A confirmed order that already has an invoice cannot be cancelled.', ok: 'Cancel order', call: Api.salesOrders.cancel, danger: true },
      invoice: { title: 'Generate invoice', message: 'Generate an invoice for this confirmed sales order?', note: 'Only one invoice can exist per sales order.', ok: 'Generate invoice', call: Api.invoices.generate, danger: false }
    }[act];
    if (!cfg) return;
    var yes = await UI.confirm({ title: cfg.title, message: cfg.message, note: cfg.note, confirmText: cfg.ok, danger: cfg.danger });
    if (!yes) return;
    await UI.busy(btn, async function () {
      var row = btn.closest('tr'); var others = row ? UI.$$('button', row) : [];
      others.forEach(function (x) { x.disabled = true; });
      try {
        var r = await cfg.call(id);
        UI.ok(r.message || 'Done');
        if (act === 'invoice' && r.data && r.data.id) { window.location.href = Api.root + 'invoices/invoices.html?view=' + r.data.id; return; }
        if (afterDone) afterDone();
        load();
      } catch (e) { UI.err(e); others.forEach(function (x) { x.disabled = false; }); }
    });
  }

  /* ---------- View ---------- */
  async function openView(id) {
    var m = UI.modal({ title: 'Sales order', size: 'lg', body: '<div class="loading"><span class="spinner"></span> Loading…</div>' });
    try {
      var o = await Api.salesOrders.get(id);
      m.title('Sales order · ' + o.orderNumber);
      m.body.innerHTML =
        '<dl class="dl"><div><dt>Status</dt><dd>' + UI.badge(o.status) + '</dd></div><div><dt>Customer</dt><dd>' + UI.esc(o.customerName) + '</dd></div>' +
        '<div><dt>Customer code</dt><dd class="mono">' + UI.esc(o.customerCode) + '</dd></div><div><dt>Created</dt><dd>' + UI.dateTime(o.createdAt) + '</dd></div></dl>' +
        '<div class="section-t">Items</div><div class="card"><div class="tbl-wrap"><table class="tbl"><thead><tr><th>SKU</th><th>Product</th><th class="r">Qty</th><th class="r">Unit price</th><th class="r">Disc %</th><th class="r">Discount</th><th class="r">GST %</th><th class="r">GST</th><th class="r">Line total</th></tr></thead><tbody>' +
        (o.items || []).map(function (i) {
          return '<tr><td class="mono">' + UI.esc(i.sku) + '</td><td>' + UI.esc(i.productName) + '</td><td class="r mono">' + UI.num(i.quantity) + '</td><td class="r mono">' + UI.inr(i.unitPrice) + '</td><td class="r mono">' + UI.pct(i.discountPercent) +
            '</td><td class="r mono">' + UI.inr(i.discountAmount) + '</td><td class="r mono">' + UI.pct(i.gstPercentage) + '</td><td class="r mono">' + UI.inr(i.taxAmount) + '</td><td class="r mono"><b>' + UI.inr(i.lineTotal) + '</b></td></tr>';
        }).join('') + '</tbody></table></div></div>' +
        '<div class="totals" style="margin-top:14px"><div><span class="muted">Subtotal</span><span class="mono">' + UI.inr(o.subtotal) + '</span></div><div><span class="muted">Discount</span><span class="mono">− ' + UI.inr(o.discountAmount) + '</span></div>' +
        '<div><span class="muted">GST</span><span class="mono">' + UI.inr(o.taxAmount) + '</span></div><div class="grand"><span>Total payable</span><span class="mono">' + UI.inr(o.totalPayable) + '</span></div></div>';
      var f = '';
      if (o.status === 'DRAFT') f += '<button class="btn" data-a="edit">' + UI.icon('edit') + ' Edit</button><button class="btn btn-primary" data-a="confirm">' + UI.icon('check') + ' Confirm order</button>';
      if (o.status === 'CONFIRMED') f += '<button class="btn btn-gold" data-a="invoice">' + UI.icon('file') + ' Generate invoice</button>';
      if (o.status !== 'CANCELLED') f += '<button class="btn btn-danger" data-a="cancel">Cancel order</button>';
      m.foot = document.createElement('div'); m.foot.className = 'modal-f'; m.foot.innerHTML = f + '<button class="btn" data-close>Close</button>';
      m.el.querySelector('.modal').appendChild(m.foot);
      m.foot.addEventListener('click', function (e) {
        var b = e.target.closest('[data-a]'); if (!b) return;
        var a = b.getAttribute('data-a');
        if (a === 'edit') { m.close(); return openForm(id); }
        doAction(a, id, b, m.close);
      });
    } catch (e) { m.body.innerHTML = '<div class="alert alert-danger">' + UI.esc(e.message) + '</div>'; }
  }

  /* ---------- Create / Edit (DRAFT) ---------- */
  async function openForm(id) {
    var order = null;
    if (id) { try { order = await Api.salesOrders.get(id); } catch (e) { return UI.err(e); } if (order.status !== 'DRAFT') return UI.toast('Only DRAFT sales orders can be edited', 'error'); }
    var m = UI.modal({
      title: id ? 'Edit sales order · ' + order.orderNumber : 'New sales order', size: 'lg',
      body: '<form id="oform" novalidate><div data-alert class="alert alert-danger hidden"></div>' +
        UI.field('customerId', 'Customer', '<div id="o-customer"></div>', { req: true }) +
        '<div class="section-t">Products</div>' +
        '<div class="tbl-wrap"><table class="tbl"><thead><tr><th style="min-width:300px">Product</th><th style="width:110px">Quantity</th><th style="width:130px">Discount %</th><th style="width:50px"></th></tr></thead><tbody id="o-items"></tbody></table></div>' +
        '<div class="field-err" data-err="items"></div>' +
        '<div style="margin-top:10px"><button type="button" class="btn btn-sm" id="o-add">' + UI.icon('plus') + ' Add product</button></div>' +
        '<div class="alert alert-info" style="margin-top:16px">Unit price, discount, GST and totals are calculated by the system when the order is saved. Stock is only deducted when the order is confirmed.</div></form>',
      footer: '<button class="btn" data-close>Cancel</button><button class="btn btn-primary" id="save">' + (id ? 'Save changes' : 'Save as draft') + '</button>'
    });
    var f = m.el.querySelector('#oform'), tbody = m.el.querySelector('#o-items'), lines = [];
    var cust = Pickers.customer(m.el.querySelector('#o-customer'), { activeOnly: true });
    if (order) cust.set({ id: order.customerId, name: order.customerName, customerCode: order.customerCode, phone: '', gstType: null });

    function addLine(item) {
      var tr = document.createElement('tr');
      tr.innerHTML = '<td><div class="p"></div></td><td><input class="inp" type="number" min="1" max="1000000" step="1" value="' + (item ? item.quantity : 1) + '"></td>' +
        '<td><input class="inp" type="number" min="0" max="100" step="0.01" value="' + (item && item.discountPercent ? item.discountPercent : '') + '" placeholder="0"></td>' +
        '<td><button type="button" class="btn btn-sm btn-icon btn-danger" aria-label="Remove line">' + UI.icon('x') + '</button></td>';
      tbody.appendChild(tr);
      var picker = Pickers.product(tr.querySelector('.p'), { activeOnly: true });
      if (item) picker.set({ id: item.productId, sku: item.sku, name: item.productName, stockQuantity: null, sellingPrice: item.unitPrice, gstPercentage: item.gstPercentage });
      var line = { tr: tr, picker: picker, qty: tr.querySelectorAll('input.inp')[1], disc: tr.querySelectorAll('input.inp')[2] };
      // the first input in the row belongs to the picker; qty/disc are the last two inputs
      var inputs = tr.querySelectorAll('input[type=number]'); line.qty = inputs[0]; line.disc = inputs[1];
      lines.push(line);
      tr.querySelector('button').onclick = function () { if (lines.length > 1) { lines.splice(lines.indexOf(line), 1); tr.remove(); } else UI.toast('At least one product is required', 'warn'); };
    }
    if (order && order.items && order.items.length) order.items.forEach(addLine); else addLine();
    m.el.querySelector('#o-add').onclick = function () { addLine(); };

    var save = function (btn) {
      UI.busy(btn, async function () {
        UI.clearErrors(f);
        var er = {}, c = cust.value(), items = [];
        if (!c) er.customerId = 'Customer is required';
        lines.forEach(function (l, i) {
          var p = l.picker.value(), q = l.qty.value === '' ? null : Number(l.qty.value), d = l.disc.value === '' ? null : Number(l.disc.value);
          if (!p) { er.items = 'Select a product on every line'; return; }
          if (q === null || !Number.isInteger(q) || q < 1) { er.items = 'Quantity must be a whole number, at least 1 (line ' + (i + 1) + ')'; return; }
          if (q > 1000000) { er.items = 'Quantity cannot exceed 1000000 (line ' + (i + 1) + ')'; return; }
          if (d !== null && (d < 0 || d > 100)) { er.items = 'Discount must be between 0 and 100 (line ' + (i + 1) + ')'; return; }
          items.push({ productId: p.id, quantity: q, discountPercent: d });
        });
        if (Object.keys(er).length) return UI.formError(f, { fieldErrors: er });
        try {
          var body = { customerId: c.id, items: items };
          var r = id ? await Api.salesOrders.update(id, body) : await Api.salesOrders.create(body);
          UI.ok(r.message || 'Sales order saved'); m.close(); load();
        } catch (e) { UI.formError(f, e); }
      });
    };
    m.el.querySelector('#save').onclick = function (e) { save(e.currentTarget); };
  }
})();
