/* Invoices page.
   APIs: GET /api/invoices (search, paymentStatus, customerId, fromDate, toDate, sort), GET /api/invoices/{id},
         POST /api/invoices/sales-orders/{salesOrderId}, GET /api/sales-orders?status=CONFIRMED (picker),
         GET /api/payments?invoiceId (payments on an invoice).
   Invoice preview/print renders the API response only (see documents.js). */
(function () {
  'use strict';
  var $ = UI.$, page = 0, customerFilter = null;

  Shell.ready.then(function () {
    $('#gen-btn').innerHTML = UI.icon('plus') + ' Generate Invoice';
    $('#gen-btn').onclick = openGenerate;
    customerFilter = Pickers.customer($('#f-customer'), { activeOnly: false, placeholder: 'Any customer', onChange: reload });
    $('#f-search').addEventListener('input', UI.debounce(reload, 350));
    ['#f-status', '#f-from', '#f-to', '#f-sort', '#f-dir'].forEach(function (s) { $(s).addEventListener('change', reload); });
    $('#f-reset').onclick = function () {
      $('#f-search').value = ''; $('#f-status').value = ''; $('#f-from').value = ''; $('#f-to').value = '';
      $('#f-sort').value = 'invoiceDate'; $('#f-dir').value = 'desc'; customerFilter.clear(); reload();
    };
    $('#tbody').addEventListener('click', function (e) {
      var b = e.target.closest('button[data-act]'); if (!b) return;
      var id = b.closest('tr').getAttribute('data-id');
      if (b.getAttribute('data-act') === 'view') openPreview(id, false);
      if (b.getAttribute('data-act') === 'print') openPreview(id, true);
    });
    var v = new URLSearchParams(location.search).get('view');   // set after "Generate invoice" on the Sales Orders page
    if (v) openPreview(v, false);
    load();
  });

  function reload() { page = 0; load(); }

  async function load() {
    var tb = $('#tbody'); tb.innerHTML = UI.loadingRow(9);
    var from = $('#f-from').value, to = $('#f-to').value;
    if (from && to && from > to) { tb.innerHTML = UI.errorRow(9, 'From date cannot be after To date'); return; }
    try {
      var c = customerFilter.value();
      var d = UI.normPage(await Api.invoices.list({
        search: $('#f-search').value.trim(), paymentStatus: $('#f-status').value, customerId: c ? c.id : '', fromDate: from, toDate: to,
        sortBy: $('#f-sort').value, sortDir: $('#f-dir').value, page: page, size: 10
      }));
      tb.innerHTML = d.content.length ? d.content.map(function (i) {
        return '<tr data-id="' + i.id + '"><td class="mono"><b>' + UI.esc(i.invoiceNumber) + '</b></td><td class="mono">' + UI.esc(i.orderNumber) + '</td><td>' + UI.esc(i.customerName) +
          '</td><td>' + UI.date(i.invoiceDate) + '</td><td class="r mono">' + UI.inr(i.totalAmount) + '</td><td class="r mono">' + UI.inr(i.amountPaid) + '</td><td class="r mono"><b>' + UI.inr(i.outstandingAmount) +
          '</b></td><td>' + UI.badge(i.paymentStatus) + '</td><td><div class="row-actions"><button class="btn btn-sm" data-act="view">' + UI.icon('eye') + ' Preview</button>' +
          '<button class="btn btn-sm" data-act="print">' + UI.icon('printer') + ' Print</button></div></td></tr>';
      }).join('') : UI.emptyRow(9, 'No invoices match your filters');
      UI.pager($('#pager'), d, function (p) { page = p; load(); });
    } catch (e) { tb.innerHTML = UI.errorRow(9, e.message); }
  }

  async function openPreview(id, printNow) {
    var m = UI.modal({ title: 'Invoice preview', size: 'lg', body: '<div class="loading"><span class="spinner"></span> Loading…</div>' });
    try {
      var inv = await Api.invoices.get(id);
      m.title('Invoice · ' + inv.invoiceNumber);
      m.body.innerHTML = Documents.invoice(inv) + '<div class="section-t">Payments received</div><div id="inv-pay"><div class="loading"><span class="spinner"></span></div></div>';
      var f = document.createElement('div'); f.className = 'modal-f';
      f.innerHTML = '<button class="btn" data-close>Close</button><a class="btn" href="' + Api.root + 'payments/payments.html?invoiceId=' + inv.id + '">Open payments</a><button class="btn btn-primary" id="print">' + UI.icon('printer') + ' Print invoice</button>';
      m.el.querySelector('.modal').appendChild(f);
      f.querySelector('#print').onclick = function () { UI.print(Documents.invoice(inv), 'Invoice ' + inv.invoiceNumber); };
      if (printNow) UI.print(Documents.invoice(inv), 'Invoice ' + inv.invoiceNumber);
      try {
        var pays = UI.normPage(await Api.payments.list({ invoiceId: inv.id, size: 50, sortBy: 'paymentDate', sortDir: 'asc' })).content;
        m.el.querySelector('#inv-pay').innerHTML = pays.length ? '<div class="card"><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Receipt</th><th>Date</th><th>Method</th><th class="r">Amount</th></tr></thead><tbody>' +
          pays.map(function (p) { return '<tr><td class="mono">' + UI.esc(p.receiptNumber) + '</td><td>' + UI.dateTime(p.paymentDate) + '</td><td>' + UI.badge(p.paymentMethod) + '</td><td class="r mono">' + UI.inr(p.amount) + '</td></tr>'; }).join('') + '</tbody></table></div></div>'
          : '<div class="muted">No payments recorded yet.</div>';
      } catch (e) { m.el.querySelector('#inv-pay').innerHTML = '<div class="muted">' + UI.esc(e.message) + '</div>'; }
    } catch (e) { m.body.innerHTML = '<div class="alert alert-danger">' + UI.esc(e.message) + '</div>'; }
  }

  function openGenerate() {
    var m = UI.modal({
      title: 'Generate invoice', size: 'sm',
      body: '<div data-alert class="alert alert-danger hidden" id="g-alert"></div><label class="lbl">Confirmed sales order <span class="req">*</span></label><div id="g-order"></div>' +
        '<div class="hint">Invoices can be generated only for confirmed orders, and only once per order.</div>',
      footer: '<button class="btn" data-close>Cancel</button><button class="btn btn-primary" id="gen">Generate invoice</button>'
    });
    var pick = Pickers.confirmedOrder(m.el.querySelector('#g-order'));
    m.el.querySelector('#gen').onclick = function (ev) {
      UI.busy(ev.currentTarget, async function () {
        var al = m.el.querySelector('#g-alert'); al.classList.add('hidden');
        var o = pick.value();
        if (!o) { al.textContent = 'Select a confirmed sales order'; al.classList.remove('hidden'); return; }
        try {
          var r = await Api.invoices.generate(o.id);
          UI.ok(r.message || 'Invoice generated successfully'); m.close(); load();
          if (r.data && r.data.id) openPreview(r.data.id, false);
        } catch (e) { al.textContent = e.message; al.classList.remove('hidden'); }
      });
    };
  }
})();
