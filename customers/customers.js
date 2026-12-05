/* Customers page.
   APIs: GET /api/customers, GET /api/customers/{id}, POST /api/customers, PUT /api/customers/{id},
         PATCH /api/customers/{id}/deactivate (ADMIN), GET /api/customers/{id}/summary,
         GET /api/customers/{id}/transactions */
(function () {
  'use strict';
  var isAdmin = false, page = 0;
  var $ = UI.$;

  Shell.ready.then(function (user) {
    isAdmin = user.role === 'ADMIN';
    $('#add-btn').innerHTML = UI.icon('plus') + ' Add Customer';
    $('#add-btn').onclick = function () { openForm(null); };
    var reload = function () { page = 0; load(); };
    $('#f-search').addEventListener('input', UI.debounce(reload, 350));
    ['#f-gst', '#f-active', '#f-sort', '#f-dir', '#f-size'].forEach(function (s) { $(s).addEventListener('change', reload); });
    $('#f-reset').onclick = function () {
      $('#f-search').value = ''; $('#f-gst').value = ''; $('#f-active').value = ''; $('#f-sort').value = 'createdAt'; $('#f-dir').value = 'desc'; $('#f-size').value = '10'; reload();
    };
    $('#tbody').addEventListener('click', onRowClick);
    load();
  });

  async function load() {
    var tb = $('#tbody'); tb.innerHTML = UI.loadingRow(7);
    try {
      var d = UI.normPage(await Api.customers.list({
        search: $('#f-search').value.trim(), gstType: $('#f-gst').value, active: $('#f-active').value,
        sortBy: $('#f-sort').value, sortDir: $('#f-dir').value, page: page, size: $('#f-size').value
      }));
      tb.innerHTML = d.content.length ? d.content.map(row).join('') : UI.emptyRow(7, 'No customers match your filters');
      UI.pager($('#pager'), d, function (p) { page = p; load(); });
    } catch (e) { tb.innerHTML = UI.errorRow(7, e.message); }
  }

  function row(c) {
    return '<tr data-id="' + c.id + '"><td class="mono"><b>' + UI.esc(c.customerCode) + '</b></td><td>' + UI.esc(c.name) + '</td><td>' + UI.esc(c.phone) +
      '</td><td>' + (UI.esc(c.email) || '<span class="muted">—</span>') + '</td><td>' + UI.badge(c.gstType, c.gstType === 'GST' ? 'GST' : 'Non-GST') +
      (c.gstin ? '<div class="muted mono" style="font-size:11.5px">' + UI.esc(c.gstin) + '</div>' : '') + '</td><td>' + UI.activeBadge(c.active) + '</td>' +
      '<td><div class="row-actions"><button class="btn btn-sm" data-act="view">' + UI.icon('eye') + ' View</button>' +
      '<button class="btn btn-sm" data-act="edit">' + UI.icon('edit') + ' Edit</button>' +
      (isAdmin && c.active ? '<button class="btn btn-sm btn-danger" data-act="deactivate">' + UI.icon('slash') + ' Deactivate</button>' : (isAdmin ? '<button class="btn btn-sm" data-act="reactivate">' + UI.icon('refresh') + ' Reactivate</button>' : '')) + '</div></td></tr>';
  }

  function onRowClick(e) {
    var b = e.target.closest('button[data-act]'); if (!b) return;
    var id = b.closest('tr').getAttribute('data-id'), act = b.getAttribute('data-act');
    if (act === 'view') openView(id);
    if (act === 'edit') openForm(id);
    if (act === 'deactivate') deactivate(id, b);
    if (act === 'reactivate') reactivate(id, b);
  }

  async function reactivate(id, btn) {
    var ok = await UI.confirm({ title: 'Reactivate customer', message: 'Allow this customer to be selected for new sales orders again?', confirmText: 'Reactivate' });
    if (!ok) return;
    await UI.busy(btn, async function () {
      try { var r = await Api.customers.reactivate(id); UI.ok(r.message || 'Customer reactivated successfully'); load(); } catch (e) { UI.err(e); }
    });
  }

  async function deactivate(id, btn) {
    var ok = await UI.confirm({ title: 'Deactivate customer', message: 'Deactivate this customer? Inactive customers cannot be used for new sales orders.', confirmText: 'Deactivate', danger: true });
    if (!ok) return;
    await UI.busy(btn, async function () {
      try { var r = await Api.customers.deactivate(id); UI.ok(r.message || 'Customer deactivated successfully'); load(); } catch (e) { UI.err(e); }
    });
  }

  /* ---------- Add / Edit ---------- */
  async function openForm(id) {
    var c = null;
    if (id) { try { c = await Api.customers.get(id); } catch (e) { return UI.err(e); } }
    var v = function (k) { return c && c[k] !== null && c[k] !== undefined ? UI.esc(c[k]) : ''; };
    var body = '<form id="cform" novalidate><div data-alert class="alert alert-danger hidden"></div><div class="form-grid">' +
      UI.field('name', 'Customer name', '<input class="inp" name="name" maxlength="100" value="' + v('name') + '">', { req: true }) +
      UI.field('phone', 'Phone', '<input class="inp" name="phone" maxlength="10" inputmode="numeric" value="' + v('phone') + '">', { req: true, hint: '10 digits' }) +
      UI.field('email', 'Email', '<input class="inp" name="email" type="email" maxlength="150" value="' + v('email') + '">') +
      UI.field('gstType', 'GST type', '<select class="inp" name="gstType"><option value="NON_GST">Non-GST</option><option value="GST">GST</option></select>', { req: true }) +
      UI.field('gstin', 'GSTIN', '<input class="inp mono" name="gstin" maxlength="15" style="text-transform:uppercase" value="' + v('gstin') + '">', { full: true, hint: '15-character GSTIN. Required for GST customers.' }) +
      UI.field('billingAddress', 'Billing address', '<textarea class="inp" name="billingAddress" maxlength="500">' + v('billingAddress') + '</textarea>', { req: true, full: true }) +
      '<div class="full"><label class="chk"><input type="checkbox" id="same"> Shipping address same as billing</label></div>' +
      UI.field('shippingAddress', 'Shipping address', '<textarea class="inp" name="shippingAddress" maxlength="500">' + v('shippingAddress') + '</textarea>', { req: true, full: true }) +
      '</div></form>';
    var m = UI.modal({
      title: id ? 'Edit customer · ' + (c.customerCode || '') : 'Add customer', body: body,
      footer: '<button class="btn" data-close>Cancel</button><button class="btn btn-primary" id="save">' + (id ? 'Save changes' : 'Create customer') + '</button>'
    });
    var f = m.el.querySelector('#cform');
    if (c) f.gstType.value = c.gstType;
    var toggleGst = function () { f.gstin.disabled = f.gstType.value !== 'GST'; if (f.gstin.disabled) f.gstin.value = ''; };
    f.gstType.onchange = toggleGst; toggleGst();
    var same = m.el.querySelector('#same');
    same.onchange = function () { f.shippingAddress.disabled = same.checked; if (same.checked) f.shippingAddress.value = f.billingAddress.value; };
    f.billingAddress.addEventListener('input', function () { if (same.checked) f.shippingAddress.value = f.billingAddress.value; });

    f.addEventListener('submit', function (ev) { ev.preventDefault(); m.el.querySelector('#save').click(); });
    m.el.querySelector('#save').onclick = function (ev) {
      UI.busy(ev.currentTarget, async function () {
        UI.clearErrors(f);
        var body = {
          name: f.name.value.trim(), phone: f.phone.value.trim(), email: f.email.value.trim() || null,
          billingAddress: f.billingAddress.value.trim(), shippingAddress: f.shippingAddress.value.trim(),
          gstType: f.gstType.value, gstin: f.gstin.value.trim().toUpperCase() || null
        };
        var errs = validate(body);
        if (Object.keys(errs).length) return UI.formError(f, { fieldErrors: errs });
        try {
          var r = id ? await Api.customers.update(id, body) : await Api.customers.create(body);
          UI.ok(r.message || 'Customer saved'); m.close(); load();
        } catch (e) { UI.formError(f, e); }
      });
    };
  }

  // Mirrors CustomerRequestDto constraints for instant feedback. The backend remains the authority.
  function validate(b) {
    var e = {};
    if (!b.name) e.name = 'Name is required';
    if (!/^[0-9]{10}$/.test(b.phone)) e.phone = b.phone ? 'Phone must be exactly 10 digits' : 'Phone is required';
    if (b.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(b.email)) e.email = 'Please enter a valid email';
    if (!b.billingAddress) e.billingAddress = 'Billing address is required';
    if (!b.shippingAddress) e.shippingAddress = 'Shipping address is required';
    if (b.gstType === 'GST') {
      if (!b.gstin) e.gstin = 'GSTIN is required for GST customers';
      else if (!/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(b.gstin)) e.gstin = 'Please enter a valid 15-character GSTIN';
    }
    return e;
  }

  /* ---------- View (details + summary + transaction history) ---------- */
  async function openView(id) {
    var m = UI.modal({ title: 'Customer details', size: 'lg', body: '<div class="loading"><span class="spinner"></span> Loading…</div>' });
    try {
      var r = await Promise.all([Api.customers.get(id), Api.customers.summary(id)]);
      var c = r[0], s = r[1];
      m.title(c.name + ' · ' + c.customerCode);
      var kpi = function (l, v, cls) { return '<div class="card kpi"><div class="kpi-ic ' + (cls || '') + '">' + UI.icon('rupee') + '</div><div><div class="kpi-l">' + l + '</div><div class="kpi-v" style="font-size:18px">' + UI.inr(v) + '</div></div></div>'; };
      m.body.innerHTML =
        '<dl class="dl">' +
        '<div><dt>Status</dt><dd>' + UI.activeBadge(c.active) + '</dd></div>' +
        '<div><dt>Phone</dt><dd>' + UI.esc(c.phone) + '</dd></div>' +
        '<div><dt>Email</dt><dd>' + (UI.esc(c.email) || '—') + '</dd></div>' +
        '<div><dt>GST type</dt><dd>' + UI.badge(c.gstType, c.gstType === 'GST' ? 'GST' : 'Non-GST') + '</dd></div>' +
        '<div><dt>GSTIN</dt><dd class="mono">' + (UI.esc(c.gstin) || '—') + '</dd></div>' +
        '<div><dt>Created</dt><dd>' + UI.dateTime(c.createdAt) + '</dd></div>' +
        '<div style="grid-column:1/-1;display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:20px"><div><dt>Billing address</dt><dd>' + UI.esc(c.billingAddress) + '</dd></div><div><dt>Shipping address</dt><dd>' + UI.esc(c.shippingAddress) + '</dd></div></div></dl>' +
        '<div class="section-t">Financial summary</div>' +
        '<div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(200px,1fr))">' +
        kpi('Total purchases', s.totalPurchaseAmount) + kpi('Total amount due', s.totalAmountDue, 'gold') + kpi('Received payments', s.totalReceivedAmount) +
        kpi('Returned', s.totalReturnedAmount, 'gold') + kpi('Outstanding balance', s.outstandingBalance, 'red') + '</div>' +
        '<div class="section-t">Transaction history</div>' +
        '<div class="card"><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Type</th><th>Reference</th><th>Related</th><th>Date</th><th class="r">Amount</th><th>Status</th><th>Method</th></tr></thead><tbody id="tx-body"></tbody></table></div><div class="tbl-foot" id="tx-pager"></div></div>';
      loadTx(m, id, 0);
    } catch (e) { m.body.innerHTML = '<div class="alert alert-danger">' + UI.esc(e.message) + '</div>'; }
  }

  async function loadTx(m, id, p) {
    var tb = m.el.querySelector('#tx-body'); tb.innerHTML = UI.loadingRow(7);
    try {
      var d = UI.normPage(await Api.customers.transactions(id, { page: p, size: 10 }));
      tb.innerHTML = d.content.length ? d.content.map(function (t) {
        return '<tr><td>' + UI.badge(t.transactionType) + '</td><td class="mono">' + UI.esc(t.referenceNumber) + '</td><td class="mono">' + (UI.esc(t.relatedReference) || '—') + '</td><td>' + UI.dateTime(t.transactionDate) +
          '</td><td class="r mono">' + UI.inr(t.amount) + '</td><td>' + UI.badge(t.status) + '</td><td>' + UI.badge(t.paymentMethod) + '</td></tr>';
      }).join('') : UI.emptyRow(7, 'No transactions yet');
      UI.pager(m.el.querySelector('#tx-pager'), d, function (n) { loadTx(m, id, n); });
    } catch (e) { tb.innerHTML = UI.errorRow(7, e.message); }
  }
})();
