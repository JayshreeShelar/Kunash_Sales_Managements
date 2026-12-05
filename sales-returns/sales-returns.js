/* Sales Returns page.
   APIs: GET /api/sales-returns (invoiceId), GET /api/sales-returns/{id}, POST /api/sales-returns
         {invoiceId, items:[{productId, quantity, restoreStock}]}, GET /api/invoices (+ /{id}) for invoice/product selection.
   Return amount, tax/discount adjustment, balance adjustment, refund and stock restoration are all computed by the
   backend. "Already returned" per product is derived from the return history returned by the API, for guidance only;
   the backend validates every quantity. */
(function () {
  'use strict';
  var $ = UI.$, page = 0, invoiceFilter = null;

  Shell.ready.then(function () {
    $('#add-btn').innerHTML = UI.icon('plus') + ' New Sales Return';
    $('#add-btn').onclick = openForm;
    invoiceFilter = Pickers.invoice($('#f-invoice'), { placeholder: 'Filter by invoice…', onChange: reload });
    $('#f-reset').onclick = function () { invoiceFilter.clear(); reload(); };
    $('#tbody').addEventListener('click', function (e) {
      var b = e.target.closest('button[data-act]'); if (b) openView(b.closest('tr').getAttribute('data-id'));
    });
    load();
  });

  function reload() { page = 0; load(); }

  async function load() {
    var tb = $('#tbody'); tb.innerHTML = UI.loadingRow(9);
    try {
      var i = invoiceFilter.value();
      var d = UI.normPage(await Api.salesReturns.list({ invoiceId: i ? i.id : '', page: page, size: 10 }));
      tb.innerHTML = d.content.length ? d.content.map(function (r) {
        return '<tr data-id="' + r.id + '"><td class="mono"><b>' + UI.esc(r.returnNumber) + '</b></td><td>' + UI.dateTime(r.returnDate) + '</td><td class="mono">' + UI.esc(r.invoiceNumber) + '</td><td>' + UI.esc(r.customerName) +
          '</td><td class="r mono"><b>' + UI.inr(r.totalAmount) + '</b></td><td class="r mono">' + UI.inr(r.balanceAdjustment) + '</td><td class="r mono">' + UI.inr(r.refundAmount) + '</td><td>' + UI.badge(r.invoicePaymentStatus) +
          '</td><td><div class="row-actions"><button class="btn btn-sm" data-act="view">' + UI.icon('eye') + ' View</button></div></td></tr>';
      }).join('') : UI.emptyRow(9, 'No sales returns found');
      UI.pager($('#pager'), d, function (p) { page = p; load(); });
    } catch (e) { tb.innerHTML = UI.errorRow(9, e.message); }
  }

  async function openView(id) {
    var m = UI.modal({ title: 'Sales return', size: 'lg', body: '<div class="loading"><span class="spinner"></span> Loading…</div>' });
    try {
      var r = await Api.salesReturns.get(id);
      m.title('Sales return · ' + r.returnNumber);
      m.body.innerHTML =
        '<dl class="dl"><div><dt>Return date</dt><dd>' + UI.dateTime(r.returnDate) + '</dd></div><div><dt>Invoice</dt><dd class="mono">' + UI.esc(r.invoiceNumber) + '</dd></div>' +
        '<div><dt>Customer</dt><dd>' + UI.esc(r.customerName) + ' <span class="muted mono">' + UI.esc(r.customerCode) + '</span></dd></div><div><dt>Invoice status after return</dt><dd>' + UI.badge(r.invoicePaymentStatus) + '</dd></div></dl>' +
        '<div class="section-t">Returned items</div><div class="card"><div class="tbl-wrap"><table class="tbl"><thead><tr><th>SKU</th><th>Product</th><th class="r">Qty</th><th class="r">Unit price</th><th class="r">Discount</th><th class="r">GST %</th><th class="r">GST</th><th class="r">Line total</th><th>Stock</th></tr></thead><tbody>' +
        (r.items || []).map(function (i) {
          return '<tr><td class="mono">' + UI.esc(i.sku) + '</td><td>' + UI.esc(i.productName) + '</td><td class="r mono">' + UI.num(i.quantity) + '</td><td class="r mono">' + UI.inr(i.unitPrice) + '</td><td class="r mono">' + UI.inr(i.discountAmount) +
            '</td><td class="r mono">' + UI.pct(i.gstPercentage) + '</td><td class="r mono">' + UI.inr(i.taxAmount) + '</td><td class="r mono"><b>' + UI.inr(i.lineTotal) + '</b></td><td>' + (i.stockRestored ? '<span class="badge b-success">Restored</span>' : '<span class="badge b-gray">Not restored</span>') + '</td></tr>';
        }).join('') + '</tbody></table></div></div>' +
        '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:24px;margin-top:16px">' +
        '<div class="totals" style="margin:0"><div><span class="muted">Subtotal</span><span class="mono">' + UI.inr(r.subtotal) + '</span></div><div><span class="muted">Discount</span><span class="mono">− ' + UI.inr(r.discountAmount) + '</span></div>' +
        '<div><span class="muted">GST</span><span class="mono">' + UI.inr(r.taxAmount) + '</span></div><div class="grand"><span>Return amount</span><span class="mono">' + UI.inr(r.totalAmount) + '</span></div>' +
        '<div><span class="muted">Adjusted against balance</span><span class="mono">' + UI.inr(r.balanceAdjustment) + '</span></div><div><span class="muted">Refund</span><span class="mono">' + UI.inr(r.refundAmount) + '</span></div></div>' +
        '<div class="totals" style="margin:0"><div class="muted" style="font-weight:600">Invoice after this return</div><div><span class="muted">Invoice total</span><span class="mono">' + UI.inr(r.invoiceTotalAmount) + '</span></div>' +
        '<div><span class="muted">Total returned</span><span class="mono">' + UI.inr(r.invoiceReturnedAmount) + '</span></div><div><span class="muted">Amount paid</span><span class="mono">' + UI.inr(r.invoiceAmountPaid) + '</span></div>' +
        '<div><b>Outstanding</b><b class="mono">' + UI.inr(r.invoiceOutstandingAmount) + '</b></div><div><span class="muted">Refund due</span><span class="mono">' + UI.inr(r.invoiceRefundDueAmount) + '</span></div></div></div>';
    } catch (e) { m.body.innerHTML = '<div class="alert alert-danger">' + UI.esc(e.message) + '</div>'; }
  }

  /* ---------- Create ---------- */
  function openForm() {
    var m = UI.modal({
      title: 'New sales return', size: 'lg',
      body: '<form id="rform" novalidate><div data-alert class="alert alert-danger hidden"></div>' + UI.field('invoiceId', 'Invoice', '<div id="r-invoice"></div>', { req: true }) +
        '<div id="r-items" style="margin-top:16px"></div><div class="field-err" data-err="items"></div></form>',
      footer: '<button class="btn" data-close>Cancel</button><button class="btn btn-primary" id="save" disabled>Record return</button>'
    });
    var f = m.el.querySelector('#rform'), lines = [], invoice = null, saveBtn = m.el.querySelector('#save');

    async function onInvoice(i) {
      var box = m.el.querySelector('#r-items'); lines = []; invoice = null; saveBtn.disabled = true;
      if (!i) { box.innerHTML = ''; return; }
      box.innerHTML = '<div class="loading"><span class="spinner"></span> Loading invoice items…</div>';
      try {
        var res = await Promise.all([Api.invoices.get(i.id), Api.salesReturns.list({ invoiceId: i.id, size: 100 })]);
        invoice = res[0];
        var returned = {};
        UI.normPage(res[1]).content.forEach(function (r) { (r.items || []).forEach(function (it) { returned[it.productId] = (returned[it.productId] || 0) + it.quantity; }); });
        box.innerHTML = '<div class="alert alert-info">Enter the quantity to return for each product. Amounts, tax and discount adjustments, refunds and stock restoration are calculated by the system.</div>' +
          '<div class="card"><div class="tbl-wrap"><table class="tbl"><thead><tr><th>SKU</th><th>Product</th><th class="r">Sold</th><th class="r">Already returned</th><th class="r">Returnable</th><th style="width:120px">Return qty</th><th>Restore stock</th></tr></thead><tbody></tbody></table></div></div>';
        var tb = box.querySelector('tbody');
        (invoice.items || []).forEach(function (it) {
          var done = returned[it.productId] || 0, left = Math.max(it.quantity - done, 0);
          var tr = document.createElement('tr');
          tr.innerHTML = '<td class="mono">' + UI.esc(it.sku) + '</td><td>' + UI.esc(it.productName) + '</td><td class="r mono">' + UI.num(it.quantity) + '</td><td class="r mono">' + UI.num(done) + '</td><td class="r mono"><b>' + UI.num(left) + '</b></td>' +
            '<td><input class="inp" type="number" min="0" max="' + left + '" step="1" value="" placeholder="0" ' + (left === 0 ? 'disabled' : '') + '></td>' +
            '<td><label class="chk"><input type="checkbox" checked ' + (left === 0 ? 'disabled' : '') + '> Yes</label></td>';
          tb.appendChild(tr);
          lines.push({ productId: it.productId, sku: it.sku, left: left, qty: tr.querySelector('input[type=number]'), restore: tr.querySelector('input[type=checkbox]') });
        });
        saveBtn.disabled = false;
      } catch (e) { box.innerHTML = '<div class="alert alert-danger">' + UI.esc(e.message) + '</div>'; }
    }
    var picker = Pickers.invoice(m.el.querySelector('#r-invoice'), { onChange: onInvoice });

    saveBtn.onclick = function (ev) {
      UI.busy(ev.currentTarget, async function () {
        UI.clearErrors(f);
        if (!invoice) return UI.formError(f, { fieldErrors: { invoiceId: 'Invoice is required' } });
        var items = [], err = null;
        lines.forEach(function (l) {
          if (l.qty.value === '' || Number(l.qty.value) === 0) return;
          var q = Number(l.qty.value);
          if (!Number.isInteger(q) || q < 1) { err = 'Quantity must be a whole number, at least 1 (' + l.sku + ')'; return; }
          if (q > l.left) { err = 'Cannot return ' + q + ' of ' + l.sku + '. Returnable: ' + l.left; return; }
          items.push({ productId: l.productId, quantity: q, restoreStock: l.restore.checked });
        });
        if (err) return UI.formError(f, { fieldErrors: { items: err } });
        if (!items.length) return UI.formError(f, { fieldErrors: { items: 'Enter a return quantity for at least one product' } });
        try {
          var r = await Api.salesReturns.create({ invoiceId: invoice.id, items: items });
          UI.ok(r.message || 'Sales return recorded successfully'); m.close(); load();
          if (r.data && r.data.id) openView(r.data.id);
        } catch (e) { UI.formError(f, e); }
      });
    };
  }
})();
