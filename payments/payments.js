/* Payments page.
   APIs: GET /api/payments (invoiceId, customerId, paymentMethod, fromDate, toDate, sort), GET /api/payments/{id} (receipt),
         POST /api/payments {invoiceId, amount, paymentMethod}, GET /api/invoices (+ /{id}) for the invoice picker.
   Received / outstanding amounts and the Paid / Partially Paid status come from the backend response. The backend
   rejects overpayment; the page only pre-fills the outstanding amount it received from the API. */
(function () {
  'use strict';
  var $ = UI.$, page = 0, invoiceFilter = null, customerFilter = null;

  Shell.ready.then(async function () {
    $('#add-btn').innerHTML = UI.icon('plus') + ' Record Payment';
    $('#add-btn').onclick = function () { openForm(null); };
    invoiceFilter = Pickers.invoice($('#f-invoice'), { placeholder: 'Any invoice', onChange: reload });
    customerFilter = Pickers.customer($('#f-customer'), { activeOnly: false, placeholder: 'Any customer', onChange: reload });
    ['#f-method', '#f-from', '#f-to', '#f-sort', '#f-dir'].forEach(function (s) { $(s).addEventListener('change', reload); });
    $('#f-reset').onclick = function () {
      $('#f-method').value = ''; $('#f-from').value = ''; $('#f-to').value = ''; $('#f-sort').value = 'paymentDate'; $('#f-dir').value = 'desc';
      invoiceFilter.clear(); customerFilter.clear(); reload();
    };
    $('#tbody').addEventListener('click', function (e) {
      var b = e.target.closest('button[data-act]'); if (b) openReceipt(b.closest('tr').getAttribute('data-id'));
    });
    var inv = new URLSearchParams(location.search).get('invoiceId');   // link from the invoice preview
    if (inv) { try { invoiceFilter.set(await Api.invoices.get(inv)); } catch (e) { UI.err(e); } }
    load();
  });

  function reload() { page = 0; load(); }

  async function load() {
    var tb = $('#tbody'); tb.innerHTML = UI.loadingRow(8);
    var from = $('#f-from').value, to = $('#f-to').value;
    if (from && to && from > to) { tb.innerHTML = UI.errorRow(8, 'From date cannot be after To date'); return; }
    try {
      var i = invoiceFilter.value(), c = customerFilter.value();
      var d = UI.normPage(await Api.payments.list({
        invoiceId: i ? i.id : '', customerId: c ? c.id : '', paymentMethod: $('#f-method').value, fromDate: from, toDate: to,
        sortBy: $('#f-sort').value, sortDir: $('#f-dir').value, page: page, size: 10
      }));
      tb.innerHTML = d.content.length ? d.content.map(function (p) {
        return '<tr data-id="' + p.id + '"><td class="mono"><b>' + UI.esc(p.receiptNumber) + '</b></td><td>' + UI.dateTime(p.paymentDate) + '</td><td class="mono">' + UI.esc(p.invoiceNumber) + '</td><td>' + UI.esc(p.customerName) +
          '</td><td>' + UI.badge(p.paymentMethod) + '</td><td class="r mono"><b>' + UI.inr(p.amount) + '</b></td><td>' + UI.badge(p.invoicePaymentStatus) +
          '</td><td><div class="row-actions"><button class="btn btn-sm" data-act="receipt">' + UI.icon('printer') + ' Receipt</button></div></td></tr>';
      }).join('') : UI.emptyRow(8, 'No payments match your filters');
      UI.pager($('#pager'), d, function (p) { page = p; load(); });
    } catch (e) { tb.innerHTML = UI.errorRow(8, e.message); }
  }

  async function openReceipt(id) {
    var m = UI.modal({ title: 'Payment receipt', body: '<div class="loading"><span class="spinner"></span> Loading…</div>' });
    try {
      var p = await Api.payments.get(id);
      m.title('Receipt · ' + p.receiptNumber);
      m.body.innerHTML = Documents.receipt(p);
      var f = document.createElement('div'); f.className = 'modal-f';
      f.innerHTML = '<button class="btn" data-close>Close</button><button class="btn btn-primary">' + UI.icon('printer') + ' Print receipt</button>';
      m.el.querySelector('.modal').appendChild(f);
      f.querySelector('.btn-primary').onclick = function () { UI.print(Documents.receipt(p), 'Receipt ' + p.receiptNumber); };
    } catch (e) { m.body.innerHTML = '<div class="alert alert-danger">' + UI.esc(e.message) + '</div>'; }
  }

  function openForm(prefillInvoice) {
    var m = UI.modal({
      title: 'Record payment', size: 'sm',
      body: '<form id="pform" novalidate><div data-alert class="alert alert-danger hidden"></div>' +
        UI.field('invoiceId', 'Invoice', '<div id="p-invoice"></div>', { req: true, hint: 'Fully paid invoices cannot be selected.' }) +
        '<div id="p-info" style="margin-top:12px"></div><div style="height:12px"></div>' +
        UI.field('amount', 'Amount (₹)', '<div style="display:flex;gap:8px"><input class="inp" name="amount" type="number" min="0.01" step="0.01"><button type="button" class="btn" id="p-full">Full outstanding</button></div>', { req: true }) +
        '<div style="height:12px"></div>' +
        UI.field('paymentMethod', 'Payment method', '<select class="inp" name="paymentMethod"><option value="">Select method</option><option value="CASH">Cash</option><option value="UPI">UPI</option><option value="BANK_TRANSFER">Bank transfer</option><option value="CHEQUE">Cheque</option></select>', { req: true }) +
        '</form>',
      footer: '<button class="btn" data-close>Cancel</button><button class="btn btn-primary" id="save">Record payment</button>'
    });
    var f = m.el.querySelector('#pform'), selected = null;

    async function showInvoice(i) {
      selected = null; var box = m.el.querySelector('#p-info'); box.innerHTML = '';
      if (!i) return;
      box.innerHTML = '<div class="loading" style="padding:10px"><span class="spinner"></span></div>';
      try {
        selected = await Api.invoices.get(i.id);   // fresh figures straight from the backend
        box.innerHTML = '<div class="alert alert-info" style="margin:0"><div style="display:flex;justify-content:space-between"><span>Invoice total</span><b class="mono">' + UI.inr(selected.totalAmount) + '</b></div>' +
          '<div style="display:flex;justify-content:space-between"><span>Already paid</span><b class="mono">' + UI.inr(selected.amountPaid) + '</b></div>' +
          '<div style="display:flex;justify-content:space-between"><span>Outstanding</span><b class="mono">' + UI.inr(selected.outstandingAmount) + '</b></div>' +
          '<div style="margin-top:4px">' + UI.badge(selected.paymentStatus) + '</div></div>';
      } catch (e) { box.innerHTML = '<div class="alert alert-danger" style="margin:0">' + UI.esc(e.message) + '</div>'; }
    }
    var picker = Pickers.invoice(m.el.querySelector('#p-invoice'), {
      disabled: function (i) { return i.paymentStatus === 'PAID'; }, onChange: showInvoice
    });
    if (prefillInvoice) { picker.set(prefillInvoice); showInvoice(prefillInvoice); }

    m.el.querySelector('#p-full').onclick = function () {
      if (!selected) return UI.toast('Select an invoice first', 'warn');
      f.amount.value = selected.outstandingAmount;
    };
    var save = function (btn) {
      UI.busy(btn, async function () {
        UI.clearErrors(f);
        var inv = picker.value(), er = {}, amt = f.amount.value === '' ? null : Number(f.amount.value);
        if (!inv) er.invoiceId = 'Invoice is required';
        if (amt === null) er.amount = 'Amount is required'; else if (amt < 0.01) er.amount = 'Amount must be greater than zero'; else if (Math.abs(amt * 100 - Math.round(amt * 100)) > 1e-6) er.amount = 'Amount can have at most 2 decimal places';
        if (!f.paymentMethod.value) er.paymentMethod = 'Payment method is required';
        if (Object.keys(er).length) return UI.formError(f, { fieldErrors: er });
        try {
          var r = await Api.payments.create({ invoiceId: inv.id, amount: amt, paymentMethod: f.paymentMethod.value });
          UI.ok(r.message || 'Payment recorded successfully'); m.close(); load();
          if (r.data && r.data.id) openReceipt(r.data.id);
        } catch (e) { UI.formError(f, e); showInvoice(inv); }
      });
    };
    m.el.querySelector('#save').onclick = function (e) { save(e.currentTarget); };
    f.addEventListener('submit', function (e) { e.preventDefault(); save(m.el.querySelector('#save')); });
  }
})();
