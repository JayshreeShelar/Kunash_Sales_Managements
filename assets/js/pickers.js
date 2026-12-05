/* =====================================================================
   pickers.js - searchable pickers that query the backend `search` parameter
   (customers, products, invoices, sales orders). Requires api.js + ui.js.
   ===================================================================== */
(function () {
  'use strict';
  function content(p) { return UI.normPage(p).content; }

  window.Pickers = {
    // GET /api/products?search&active
    product: function (el, o) {
      o = o || {};
      return UI.asyncSelect(el, {
        placeholder: o.placeholder || 'Search product by name or SKU…',
        fetch: async function (q) { return content(await Api.products.list({ search: q, active: o.activeOnly === false ? '' : true, size: 20, sortBy: 'name', sortDir: 'asc' })); },
        label: function (p) { return '<b class="mono">' + UI.esc(p.sku) + '</b> · ' + UI.esc(p.name); },
        sub: function (p) { return 'Stock ' + UI.num(p.stockQuantity) + ' · ' + UI.inr(p.sellingPrice) + ' · GST ' + UI.pct(p.gstPercentage); },
        onChange: o.onChange
      });
    },
    // GET /api/customers?search&active=true
    customer: function (el, o) {
      o = o || {};
      return UI.asyncSelect(el, {
        placeholder: o.placeholder || 'Search customer by name, code or phone…',
        fetch: async function (q) { return content(await Api.customers.list({ search: q, active: o.activeOnly === false ? '' : true, size: 20, sortBy: 'name', sortDir: 'asc' })); },
        label: function (c) { return UI.esc(c.name); },
        sub: function (c) { return UI.esc(c.customerCode) + ' · ' + UI.esc(c.phone) + ' · ' + (c.gstType === 'GST' ? 'GST' : 'Non-GST'); },
        onChange: o.onChange
      });
    },
    // GET /api/invoices?search
    invoice: function (el, o) {
      o = o || {};
      return UI.asyncSelect(el, {
        placeholder: o.placeholder || 'Search invoice number or customer…',
        fetch: async function (q) { return content(await Api.invoices.list({ search: q, size: 20 })); },
        label: function (i) { return '<b class="mono">' + UI.esc(i.invoiceNumber) + '</b> · ' + UI.esc(i.customerName); },
        sub: function (i) { return UI.title(i.paymentStatus) + ' · Total ' + UI.inr(i.totalAmount) + ' · Outstanding ' + UI.inr(i.outstandingAmount); },
        disabled: o.disabled,
        onChange: o.onChange
      });
    },
    // GET /api/sales-orders/confirmed-without-invoice
    confirmedOrder: function (el, o) {
      o = o || {};
      return UI.asyncSelect(el, {
        placeholder: o.placeholder || 'Search confirmed sales order…',
        fetch: async function (q) { var all = await Api.salesOrders.confirmedWithoutInvoice(); var term = (q || '').toLowerCase(); return (Array.isArray(all) ? all : []).filter(function (x) { return !term || (x.orderNumber || '').toLowerCase().includes(term) || (x.customerName || '').toLowerCase().includes(term); }).slice(0, 20); },
        label: function (s) { return '<b class="mono">' + UI.esc(s.orderNumber) + '</b> · ' + UI.esc(s.customerName); },
        sub: function (s) { return 'Total payable ' + UI.inr(s.totalPayable) + ' · ' + UI.date(s.createdAt); },
        onChange: o.onChange
      });
    }
  };
})();
