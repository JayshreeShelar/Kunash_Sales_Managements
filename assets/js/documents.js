/* =====================================================================
   documents.js - printable invoice and payment receipt layouts.
   Every figure is printed exactly as returned by the API
   (GET /api/invoices/{id}, GET /api/payments/{id}); nothing is recalculated here.
   ===================================================================== */
(function () {
  'use strict';
  var e = function (s) { return UI.esc(s); };

  window.Documents = {
    invoice: function (i) {
      var rows = (i.items || []).map(function (l, n) {
        return '<tr><td>' + (n + 1) + '</td><td><b>' + e(l.productName) + '</b><div class="muted mono" style="font-size:11.5px">' + e(l.sku) + '</div></td><td class="r mono">' + UI.num(l.quantity) +
          '</td><td class="r mono">' + UI.inr(l.unitPrice) + '</td><td class="r mono">' + UI.pct(l.discountPercent) + '<div class="muted" style="font-size:11.5px">' + UI.inr(l.discountAmount) + '</div></td>' +
          '<td class="r mono">' + UI.pct(l.gstPercentage) + '<div class="muted" style="font-size:11.5px">' + UI.inr(l.taxAmount) + '</div></td><td class="r mono"><b>' + UI.inr(l.lineTotal) + '</b></td></tr>';
      }).join('');
      var ret = Number(i.returnedAmount || 0) > 0, refund = Number(i.refundDueAmount || 0) > 0;
      return '<div class="doc">' +
        '<div class="doc-h"><div><div class="brand-logo doc-logo"><img src="' + Api.root + 'assets/img/kunash-logo.png" alt="Kunash Media"></div><h2 style="margin-top:8px">INVOICE</h2><b>' + e(i.sellerCompanyName || 'Kunash Sales') + '</b><div class="muted" style="white-space:pre-line">' + e(i.sellerAddress || '') + '</div><div class="muted">Contact: ' + e(i.sellerContactNumber || '') + ' · GSTIN: ' + e(i.sellerGstin || '—') + (i.sellerDetailsAreDemo ? ' · DEMO DETAILS' : '') + '</div></div>' +
        '<div style="text-align:right"><div class="mono" style="font-size:16px"><b>' + e(i.invoiceNumber) + '</b></div><div>Date: ' + UI.date(i.invoiceDate) + '</div><div>Sales order: <span class="mono">' + e(i.orderNumber) + '</span></div><div style="margin-top:6px">' + UI.badge(i.paymentStatus) + '</div></div></div>' +
        '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:24px;margin-bottom:18px">' +
        '<div><div class="section-t" style="margin-top:0">Bill to</div><b>' + e(i.customerName) + '</b> <span class="muted mono">(' + e(i.customerCode) + ')</span><div style="white-space:pre-line">' + e(i.billingAddress) + '</div>' +
        '<div class="muted">' + e(i.customerPhone) + (i.customerEmail ? ' · ' + e(i.customerEmail) : '') + '</div>' +
        '<div>' + (i.gstType === 'GST' ? 'GSTIN: <span class="mono">' + e(i.gstin) + '</span>' : 'Non-GST customer') + '</div></div>' +
        '<div><div class="section-t" style="margin-top:0">Ship to</div><div style="white-space:pre-line">' + e(i.shippingAddress) + '</div></div></div>' +
        '<div class="card"><div class="tbl-wrap"><table class="tbl"><thead><tr><th>#</th><th>Product</th><th class="r">Qty</th><th class="r">Unit price</th><th class="r">Discount</th><th class="r">GST</th><th class="r">Line total</th></tr></thead><tbody>' + rows + '</tbody></table></div></div>' +
        '<div class="totals" style="margin-top:16px">' +
        '<div><span class="muted">Subtotal</span><span class="mono">' + UI.inr(i.subtotal) + '</span></div>' +
        '<div><span class="muted">Discount</span><span class="mono">− ' + UI.inr(i.discountAmount) + '</span></div>' +
        '<div><span class="muted">GST</span><span class="mono">' + UI.inr(i.taxAmount) + '</span></div>' +
        '<div class="grand"><span>Invoice total</span><span class="mono">' + UI.inr(i.totalAmount) + '</span></div>' +
        (ret ? '<div><span class="muted">Returned</span><span class="mono">− ' + UI.inr(i.returnedAmount) + '</span></div>' : '') +
        '<div><span class="muted">Amount paid</span><span class="mono">' + UI.inr(i.amountPaid) + '</span></div>' +
        '<div><b>Outstanding</b><b class="mono">' + UI.inr(i.outstandingAmount) + '</b></div>' +
        (refund ? '<div><span class="muted">Refund due to customer</span><span class="mono">' + UI.inr(i.refundDueAmount) + '</span></div>' : '') + '</div></div>';
    },

    receipt: function (p) {
      return '<div class="doc">' +
        '<div class="doc-h"><div><div class="brand-logo doc-logo"><img src="' + Api.root + 'assets/img/kunash-logo.png" alt="Kunash Media"></div><h2 style="margin-top:8px">PAYMENT RECEIPT</h2></div>' +
        '<div style="text-align:right"><div class="mono" style="font-size:16px"><b>' + e(p.receiptNumber) + '</b></div><div>Date: ' + UI.dateTime(p.paymentDate) + '</div></div></div>' +
        '<dl class="dl" style="margin-bottom:18px"><div><dt>Received from</dt><dd>' + e(p.customerName) + ' <span class="muted mono">(' + e(p.customerCode) + ')</span></dd></div>' +
        '<div><dt>Against invoice</dt><dd class="mono">' + e(p.invoiceNumber) + '</dd></div><div><dt>Payment method</dt><dd>' + UI.badge(p.paymentMethod) + '</dd></div></dl>' +
        '<div class="card" style="padding:16px;text-align:center;margin-bottom:16px;background:var(--soft-orange);border-color:#FFD9B8"><div class="muted">Amount received</div><div style="font-size:28px;font-weight:700" class="mono">' + UI.inr(p.amount) + '</div></div>' +
        '<div class="totals"><div><span class="muted">Invoice total</span><span class="mono">' + UI.inr(p.invoiceTotalAmount) + '</span></div>' +
        '<div><span class="muted">Total paid on invoice</span><span class="mono">' + UI.inr(p.invoiceAmountPaid) + '</span></div>' +
        '<div class="grand"><span>Outstanding</span><span class="mono">' + UI.inr(p.invoiceOutstandingAmount) + '</span></div>' +
        '<div><span class="muted">Invoice status</span><span>' + UI.badge(p.invoicePaymentStatus) + '</span></div></div></div>';
    }
  };
})();
