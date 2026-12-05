/* Reports page (ADMIN).
   APIs: GET /api/admin/reports/{sales|inventory|outstanding|payments|sales-returns|low-stock}[?fromDate&toDate]
         GET /api/admin/reports/{...}/export  (CSV download).
   Inventory and Low-stock reports take no date parameters in the backend. Each report response is
   {fromDate, toDate, summary:{...}, rows:[...]}; the backend returns every row, so rows are shown 25 per page here. */
(function () {
  'use strict';
  var $ = UI.$, current = 'sales', data = null, rowPage = 0, SIZE = 25;

  var M = 'money', I = 'int', T = 'text', D = 'date', DT = 'datetime', B = 'badge', Y = 'yes';
  var invCols = [['sku', 'SKU', T], ['productName', 'Product', T], ['categoryName', 'Category', T], ['purchasePrice', 'Purchase price', M], ['sellingPrice', 'Selling price', M], ['stockQuantity', 'Stock', I],
    ['minStockLevel', 'Min stock', I], ['lowStock', 'Low stock', Y], ['shortfallQuantity', 'Shortfall', I], ['stockValue', 'Stock value', M], ['active', 'Active', Y]];
  var REPORTS = {
    sales: { label: 'Sales', dates: true, cols: [['invoiceNumber', 'Invoice', T], ['orderNumber', 'Order', T], ['customerName', 'Customer', T], ['invoiceDate', 'Date', DT], ['subtotal', 'Subtotal', M], ['discountAmount', 'Discount', M],
      ['taxAmount', 'GST', M], ['totalAmount', 'Total', M], ['returnedAmount', 'Returned', M], ['netAmount', 'Net', M], ['amountPaid', 'Paid', M], ['outstandingAmount', 'Outstanding', M], ['paymentStatus', 'Status', B]] },
    inventory: { label: 'Inventory', dates: true, cols: invCols },
    outstanding: { label: 'Customer outstanding', dates: true, cols: [['customerCode', 'Code', T], ['customerName', 'Customer', T], ['phone', 'Phone', T], ['invoiceCount', 'Invoices', I], ['totalInvoiced', 'Invoiced', M],
      ['totalReturned', 'Returned', M], ['totalPaid', 'Paid', M], ['outstandingAmount', 'Outstanding', M]] },
    payments: { label: 'Payment collection', dates: true, cols: [['receiptNumber', 'Receipt', T], ['invoiceNumber', 'Invoice', T], ['customerName', 'Customer', T], ['paymentMethod', 'Method', B], ['amount', 'Amount', M], ['paymentDate', 'Date', DT]] },
    salesReturns: { label: 'Sales returns', dates: true, cols: [['returnNumber', 'Return', T], ['invoiceNumber', 'Invoice', T], ['customerName', 'Customer', T], ['returnDate', 'Date', DT], ['subtotal', 'Subtotal', M],
      ['discountAmount', 'Discount', M], ['taxAmount', 'GST', M], ['totalAmount', 'Total', M], ['balanceAdjustment', 'Balance adj.', M], ['refundAmount', 'Refund', M]] },
    lowStock: { label: 'Low stock', dates: true, cols: invCols }
  };
  var MONEY_KEYS = ['subtotal', 'discountAmount', 'taxAmount', 'totalSales', 'totalReturned', 'netSales', 'totalPaid', 'totalOutstanding', 'stockValueAtPurchasePrice', 'totalCollected', 'totalBalanceAdjustment', 'totalRefundAmount'];

  Shell.ready.then(function () {
    $('#export-btn').innerHTML = UI.icon('download') + ' Export CSV';
    $('#tabs').innerHTML = Object.keys(REPORTS).map(function (k) { return '<button class="tab' + (k === current ? ' active' : '') + '" data-k="' + k + '">' + REPORTS[k].label + '</button>'; }).join('');
    $('#tabs').addEventListener('click', function (e) {
      var t = e.target.closest('.tab'); if (!t) return;
      current = t.getAttribute('data-k');
      UI.$$('.tab').forEach(function (x) { x.classList.toggle('active', x === t); });
      syncFilters(); run();
    });
    $('#run').onclick = function (e) { UI.busy(e.currentTarget, run); };
    $('#clear').onclick = function () { $('#from').value = ''; $('#to').value = ''; run(); };
    $('#export-btn').onclick = function (e) { UI.busy(e.currentTarget, exportCsv); };
    syncFilters(); run();
  });

  function syncFilters() {
    var d = REPORTS[current].dates;
    ['#from-wrap', '#to-wrap', '#clear'].forEach(function (s) { $(s).classList.toggle('hidden', !d); });
    $('#no-date').textContent = '';
  }

  function params() {
    if (!REPORTS[current].dates) return {};
    return { fromDate: $('#from').value, toDate: $('#to').value };
  }
  function datesOk() {
    var p = params();
    if (p.fromDate && p.toDate && p.fromDate > p.toDate) { UI.toast('From date cannot be after To date', 'error'); return false; }
    return true;
  }

  async function run() {
    if (!datesOk()) return;
    var cols = REPORTS[current].cols.length;
    $('#summary').innerHTML = ''; $('#thead').innerHTML = '';
    $('#tbody').innerHTML = UI.loadingRow(cols); $('#pager').innerHTML = '';
    var key = current;
    try {
      var d = await Api.reports.get(key, params());
      if (key !== current) return;           // user switched tab meanwhile
      data = d; rowPage = 0; render();
    } catch (e) { if (key === current) $('#tbody').innerHTML = UI.errorRow(cols, e.message); }
  }

  function cell(v, type) {
    if (v === null || v === undefined) return '<span class="muted">—</span>';
    switch (type) {
      case 'money': return UI.inr(v);
      case 'int': return UI.num(v);
      case 'date': return UI.date(v);
      case 'datetime': return UI.dateTime(v);
      case 'badge': return UI.badge(v);
      case 'yes': return v ? '<span class="badge b-info">Yes</span>' : '<span class="badge b-gray">No</span>';
      default: return UI.esc(v);
    }
  }

  function render() {
    var cfg = REPORTS[current], s = data.summary || {};
    var tiles = Object.keys(s).map(function (k) {
      var v = s[k];
      if (v && typeof v === 'object') {
        return '<div class="card" style="padding:14px 16px;grid-column:1/-1"><div class="kpi-l">' + UI.camelLabel(k) + '</div><div class="chip-row" style="margin-top:6px">' +
          (Object.keys(v).length ? Object.keys(v).map(function (m) { return '<span class="chip">' + UI.title(m) + ': ' + UI.inr(v[m]) + '</span>'; }).join('') : '<span class="muted">—</span>') + '</div></div>';
      }
      return '<div class="card" style="padding:14px 16px"><div class="kpi-l">' + UI.camelLabel(k) + '</div><div class="kpi-v mono" style="font-size:19px">' + (MONEY_KEYS.indexOf(k) !== -1 ? UI.inr(v) : UI.num(v)) + '</div></div>';
    }).join('');
    var range = cfg.dates && (data.fromDate || data.toDate) ? '<div class="muted" style="margin-bottom:10px">Period: ' + (data.fromDate ? UI.date(data.fromDate) : 'beginning') + ' to ' + (data.toDate ? UI.date(data.toDate) : 'latest') + '</div>' : '';
    $('#summary').innerHTML = range + '<div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(190px,1fr))">' + tiles + '</div>';

    $('#thead').innerHTML = '<tr>' + cfg.cols.map(function (c) { return '<th class="' + (c[2] === M || c[2] === I ? 'r' : '') + '">' + c[1] + '</th>'; }).join('') + '</tr>';
    var rows = data.rows || [], slice = rows.slice(rowPage * SIZE, (rowPage + 1) * SIZE);
    $('#tbody').innerHTML = slice.length ? slice.map(function (r) {
      return '<tr>' + cfg.cols.map(function (c) { return '<td class="' + (c[2] === M || c[2] === I ? 'r mono' : '') + (c[2] === T ? '' : ' nowrap') + '">' + cell(r[c[0]], c[2]) + '</td>'; }).join('') + '</tr>';
    }).join('') : UI.emptyRow(cfg.cols.length, 'No data for the selected filters');
    UI.pager($('#pager'), { content: rows, number: rowPage, size: SIZE, totalElements: rows.length, totalPages: Math.ceil(rows.length / SIZE) }, function (p) { rowPage = p; render(); });
  }

  async function exportCsv() {
    if (!datesOk()) return;
    try {
      var res = await Api.reports.exportCsv(current, params());
      Api.saveBlob(res, current + '-report.csv');
      UI.ok('CSV downloaded');
    } catch (e) { UI.err(e); }
  }
})();
