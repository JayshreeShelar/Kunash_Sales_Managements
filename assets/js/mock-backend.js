/* =====================================================================
   mock-backend.js - in-browser DEMO backend (no server needed).

   Replaces the Spring Boot API with an in-memory database that is saved in
   localStorage, so every page works offline with realistic dummy data:
   login, customers, categories, products, inventory, sales orders, invoices,
   payments, sales returns, reports, audit logs, users and the dashboard.

   It speaks the same URLs / response shapes as the real backend, and the
   business rules (GST, discount, stock deduction/restore, payment status,
   refunds, role checks) are executed here, so the UI behaves like the real app.

   Demo logins (also shown on the login page):
       Admin             admin@kunash.com   /  Admin@123
       Sales Executive   sales@kunash.com   /  Sales@123

   Reset the demo data any time:  MockBackend.reset()   (or the link on the login page)
   Switch back to the real backend: set USE_MOCK = false at the top of api.js.
   ===================================================================== */
(function (root) {
  'use strict';

  var KEY = 'kunash_demo_db_v1';
  var DB_VERSION = 1;
  var TOKEN_TTL_MS = 8 * 60 * 60 * 1000;
  var LATENCY_MS = 120;
  var db = null;

  var DEMO_ACCOUNTS = [
    { role: 'ADMIN', label: 'Admin', email: 'admin@kunash.com', password: 'Admin@123' },
    { role: 'SALES_EXECUTIVE', label: 'Sales Executive', email: 'sales@kunash.com', password: 'Sales@123' }
  ];
  var SELLER = {
    sellerCompanyName: 'Kunash Media Solutions',
    sellerAddress: 'Office 12, Business Hub, Baner Road\nPune, Maharashtra 411045',
    sellerContactNumber: '020 4100 5500',
    sellerGstin: '27AAKCK1234A1Z5',
    sellerDetailsAreDemo: true
  };

  /* ------------------------------------------------------------------ helpers */
  function r2(n) { return Math.round((Number(n) + Number.EPSILON) * 100) / 100; }
  function pad(n, w) { return String(n).padStart(w, '0'); }
  function sum(list) { return list.reduce(function (a, b) { return a + (Number(b) || 0); }, 0); }
  function dkey(iso) { var d = new Date(iso); return d.getFullYear() + '-' + pad(d.getMonth() + 1, 2) + '-' + pad(d.getDate(), 2); }
  function mkey(iso) { return dkey(iso).slice(0, 7); }
  function inRange(iso, from, to) { var k = dkey(iso); return (!from || k >= from) && (!to || k <= to); }
  function clone(o) { return o === undefined ? undefined : JSON.parse(JSON.stringify(o)); }
  function nextId(name) { db.seq[name] = (db.seq[name] || 0) + 1; return db.seq[name]; }
  function yearOf(iso) { return new Date(iso).getFullYear(); }
  function numberFor(prefix, name, iso) { return prefix + '-' + yearOf(iso) + '-' + pad(nextId(name), 4); }
  function has(q, fields) { q = (q || '').trim().toLowerCase(); if (!q) return true; return fields.some(function (f) { return String(f === null || f === undefined ? '' : f).toLowerCase().indexOf(q) !== -1; }); }
  function isDec2(n) { return Math.abs(n * 100 - Math.round(n * 100)) < 1e-6; }

  function HttpError(status, message, data) { this.status = status; this.message = message; this.data = data || null; }
  function fail(status, message, data) { throw new HttpError(status, message, data); }
  function invalid(map) { fail(400, 'Validation failed', map); }

  function paged(list, params, defSize) {
    var size = Math.max(parseInt(params.size, 10) || defSize || 10, 1);
    var page = Math.max(parseInt(params.page, 10) || 0, 0);
    var total = list.length, pages = Math.max(Math.ceil(total / size), 1);
    return { content: list.slice(page * size, page * size + size), page: { size: size, number: page, totalElements: total, totalPages: pages } };
  }
  function sortBy(list, by, dir, allowed, fallback) {
    var key = allowed.indexOf(by) !== -1 ? by : fallback, mul = String(dir).toLowerCase() === 'asc' ? 1 : -1;
    return list.slice().sort(function (a, b) {
      var x = a[key], y = b[key], c;
      if (typeof x === 'number' && typeof y === 'number') c = x - y;
      else c = String(x === null || x === undefined ? '' : x).toLowerCase().localeCompare(String(y === null || y === undefined ? '' : y).toLowerCase());
      return c !== 0 ? c * mul : (a.id - b.id) * mul;
    });
  }

  /* ------------------------------------------------------------------ storage */
  var store = (function () { try { return root.localStorage || null; } catch (e) { return null; } })();
  function save() { if (!store) return; try { store.setItem(KEY, JSON.stringify(db)); } catch (e) { /* quota / private mode: keep in memory */ } }
  function load() {
    if (store) {
      try { var s = JSON.parse(store.getItem(KEY)); if (s && s.version === DB_VERSION) { db = s; return; } } catch (e) { /* reseed */ }
    }
    seed(); save();
  }

  /* ------------------------------------------------------------------ views */
  function find(list, id) { id = Number(id); for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i]; return null; }
  function need(list, id, what) { var x = find(list, id); if (!x) fail(404, what + ' not found with id ' + id); return x; }

  function prodView(p) {
    var c = find(db.categories, p.categoryId);
    return { id: p.id, sku: p.sku, name: p.name, categoryId: p.categoryId, categoryName: c ? c.name : '', purchasePrice: p.purchasePrice, sellingPrice: p.sellingPrice,
      gstPercentage: p.gstPercentage, stockQuantity: p.stockQuantity, minStockLevel: p.minStockLevel, lowStock: p.stockQuantity <= p.minStockLevel, active: p.active, createdAt: p.createdAt };
  }
  function custView(c) { return clone(c); }
  function userView(u) { return { id: u.id, fullName: u.fullName, email: u.email, role: u.role, active: u.active, createdAt: u.createdAt }; }

  function orderView(o) {
    var c = find(db.customers, o.customerId) || {};
    var inv = db.invoices.filter(function (i) { return i.salesOrderId === o.id; })[0];
    var v = clone(o);
    v.customerName = c.name; v.customerCode = c.customerCode; v.invoiceId = inv ? inv.id : null; v.invoiced = !!inv;
    return v;
  }

  function invFin(inv) {
    var paid = r2(sum(db.payments.filter(function (p) { return p.invoiceId === inv.id; }).map(function (p) { return p.amount; })));
    var returned = r2(sum(db.returns.filter(function (r) { return r.invoiceId === inv.id; }).map(function (r) { return r.totalAmount; })));
    var net = r2(inv.totalAmount - returned);
    var status = paid <= 0 ? (net <= 0 ? 'PAID' : 'UNPAID') : (paid >= net ? 'PAID' : 'PARTIALLY_PAID');
    return { paid: paid, returned: returned, net: net, outstanding: r2(Math.max(net - paid, 0)), refundDue: r2(Math.max(paid - net, 0)), status: status };
  }
  function invView(inv) {
    var f = invFin(inv), v = clone(inv);
    v.returnedAmount = f.returned; v.amountPaid = f.paid; v.outstandingAmount = f.outstanding; v.refundDueAmount = f.refundDue; v.netAmount = f.net; v.paymentStatus = f.status;
    Object.keys(SELLER).forEach(function (k) { v[k] = SELLER[k]; });
    return v;
  }
  function payView(p) {
    var inv = find(db.invoices, p.invoiceId), f = invFin(inv), v = clone(p);
    v.invoiceNumber = inv.invoiceNumber; v.customerId = inv.customerId; v.customerName = inv.customerName; v.customerCode = inv.customerCode;
    v.invoiceTotalAmount = inv.totalAmount; v.invoiceAmountPaid = f.paid; v.invoiceOutstandingAmount = f.outstanding; v.invoicePaymentStatus = f.status;
    return v;
  }
  function retView(r) { return clone(r); }

  /* ------------------------------------------------------------------ audit + stock */
  function audit(action, entityType, ref, description, ctx) {
    db.audit.push({ id: nextId('audit'), createdAt: ctx.at.toISOString(), action: action, entityType: entityType, referenceNumber: ref || null, description: description, performedBy: ctx.actor });
  }
  function moveStock(p, type, qty, remarks, ctx) {
    if (type === 'STOCK_OUT' && qty > p.stockQuantity) fail(400, 'Insufficient stock for "' + p.name + '". Available: ' + p.stockQuantity + ', requested: ' + qty);
    p.stockQuantity += type === 'STOCK_IN' ? qty : -qty;
    db.moves.push({ id: nextId('move'), productId: p.id, sku: p.sku, productName: p.name, movementType: type, quantity: qty, balanceAfter: p.stockQuantity, remarks: remarks || null, createdAt: ctx.at.toISOString() });
  }

  /* ------------------------------------------------------------------ business operations */
  var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  var GSTIN_RE = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

  function customerInput(b, selfId) {
    var e = {}, name = String(b.name || '').trim(), phone = String(b.phone || '').trim(), email = b.email ? String(b.email).trim() : null;
    var bill = String(b.billingAddress || '').trim(), ship = String(b.shippingAddress || '').trim();
    var gstType = b.gstType === 'GST' ? 'GST' : (b.gstType === 'NON_GST' ? 'NON_GST' : null), gstin = b.gstin ? String(b.gstin).trim().toUpperCase() : null;
    if (!name) e.name = 'Name is required';
    if (!/^[0-9]{10}$/.test(phone)) e.phone = phone ? 'Phone must be exactly 10 digits' : 'Phone is required';
    if (email && !EMAIL_RE.test(email)) e.email = 'Please enter a valid email';
    if (!bill) e.billingAddress = 'Billing address is required';
    if (!ship) e.shippingAddress = 'Shipping address is required';
    if (!gstType) e.gstType = 'GST type is required';
    if (gstType === 'GST') { if (!gstin) e.gstin = 'GSTIN is required for GST customers'; else if (!GSTIN_RE.test(gstin)) e.gstin = 'Please enter a valid 15-character GSTIN'; }
    if (Object.keys(e).length) invalid(e);
    db.customers.forEach(function (c) {
      if (c.id === selfId) return;
      if (c.phone === phone) e.phone = 'A customer with this phone number already exists';
      if (email && c.email && c.email.toLowerCase() === email.toLowerCase()) e.email = 'A customer with this email already exists';
      if (gstType === 'GST' && gstin && c.gstin === gstin) e.gstin = 'A customer with this GSTIN already exists';
    });
    if (Object.keys(e).length) invalid(e);
    return { name: name, phone: phone, email: email, billingAddress: bill, shippingAddress: ship, gstType: gstType, gstin: gstType === 'GST' ? gstin : null };
  }
  function createCustomer(b, ctx) {
    var d = customerInput(b), id = nextId('customer');
    var c = Object.assign({ id: id, customerCode: 'CUST-' + pad(id, 4) }, d, { active: true, createdAt: ctx.at.toISOString() });
    db.customers.push(c); return c;
  }

  function createCategory(b, ctx) {
    var name = String(b.name || '').trim();
    if (!name) invalid({ name: 'Category name is required' });
    if (db.categories.some(function (c) { return c.name.toLowerCase() === name.toLowerCase(); })) invalid({ name: 'Category already exists' });
    var c = { id: nextId('category'), name: name, createdAt: ctx.at.toISOString() };
    db.categories.push(c); return c;
  }

  function productInput(b, selfId) {
    var e = {}, name = String(b.name || '').trim(), cat = b.categoryId ? find(db.categories, b.categoryId) : null;
    var pp = b.purchasePrice, sp = b.sellingPrice, gst = b.gstPercentage, min = b.minStockLevel;
    if (!name) e.name = 'Product name is required';
    if (!cat) e.categoryId = b.categoryId ? 'Category not found' : 'Category is required';
    if (pp === null || pp === undefined || pp === '') e.purchasePrice = 'Purchase price is required'; else if (Number(pp) < 0) e.purchasePrice = 'Purchase price cannot be negative'; else if (!isDec2(Number(pp))) e.purchasePrice = 'At most 2 decimal places';
    if (sp === null || sp === undefined || sp === '') e.sellingPrice = 'Selling price is required'; else if (Number(sp) < 0.01) e.sellingPrice = 'Selling price must be greater than zero'; else if (!isDec2(Number(sp))) e.sellingPrice = 'At most 2 decimal places';
    if (gst === null || gst === undefined || gst === '') e.gstPercentage = 'GST percentage is required'; else if (Number(gst) < 0 || Number(gst) > 100) e.gstPercentage = 'GST must be between 0 and 100';
    if (min === null || min === undefined || min === '') e.minStockLevel = 'Minimum stock level is required'; else if (Number(min) < 0 || !Number.isInteger(Number(min))) e.minStockLevel = 'Enter a whole number, 0 or more';
    if (Object.keys(e).length) invalid(e);
    if (db.products.some(function (p) { return p.id !== selfId && p.name.toLowerCase() === name.toLowerCase(); })) invalid({ name: 'A product with this name already exists' });
    return { name: name, categoryId: cat.id, purchasePrice: Number(pp), sellingPrice: Number(sp), gstPercentage: Number(gst), minStockLevel: Number(min) };
  }
  function createProduct(b, ctx) {
    var d = productInput(b), id = nextId('product'), cat = find(db.categories, d.categoryId);
    var prefix = cat.name.replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase() || 'PRD';
    var p = Object.assign({ id: id, sku: prefix + '-' + pad(1000 + id, 4) }, d, { stockQuantity: 0, active: true, createdAt: ctx.at.toISOString() });
    db.products.push(p); return p;
  }

  function adjustStock(b, ctx) {
    var e = {}, p = b.productId ? find(db.products, b.productId) : null, q = Number(b.quantity);
    if (!p) e.productId = b.productId ? 'Product not found' : 'Product is required';
    if (b.movementType !== 'STOCK_IN' && b.movementType !== 'STOCK_OUT') e.movementType = 'Movement type is required';
    if (!Number.isInteger(q) || q < 1) e.quantity = 'Quantity must be at least 1'; else if (q > 1000000) e.quantity = 'Quantity cannot exceed 1000000';
    if (Object.keys(e).length) invalid(e);
    moveStock(p, b.movementType, q, b.remarks, ctx);
    audit('STOCK_ADJUSTED', 'PRODUCT', p.sku, (b.movementType === 'STOCK_IN' ? 'Stock in of ' : 'Stock out of ') + q + ' unit(s) for ' + p.name + ' (balance ' + p.stockQuantity + ')' + (b.remarks ? ' - ' + b.remarks : ''), ctx);
    return db.moves[db.moves.length - 1];
  }

  /* ---- sales orders ---- */
  function orderLines(b) {
    var e = {}, customer = b.customerId ? find(db.customers, b.customerId) : null, lines = [], seen = {};
    if (!customer) e.customerId = b.customerId ? 'Customer not found' : 'Customer is required';
    else if (!customer.active) e.customerId = 'Customer is inactive and cannot be used for new orders';
    if (!Array.isArray(b.items) || !b.items.length) e.items = 'At least one product is required';
    else b.items.forEach(function (it, i) {
      if (e.items) return;
      var p = it.productId ? find(db.products, it.productId) : null, q = Number(it.quantity), d = it.discountPercent === null || it.discountPercent === undefined || it.discountPercent === '' ? 0 : Number(it.discountPercent);
      if (!p) { e.items = 'Product not found (line ' + (i + 1) + ')'; return; }
      if (!p.active) { e.items = '"' + p.name + '" is inactive and cannot be ordered'; return; }
      if (seen[p.id]) { e.items = '"' + p.name + '" is added more than once'; return; }
      if (!Number.isInteger(q) || q < 1) { e.items = 'Quantity must be a whole number, at least 1 (line ' + (i + 1) + ')'; return; }
      if (d < 0 || d > 100) { e.items = 'Discount must be between 0 and 100 (line ' + (i + 1) + ')'; return; }
      seen[p.id] = true;
      var gross = r2(p.sellingPrice * q), disc = r2(gross * d / 100), taxable = r2(gross - disc), tax = r2(taxable * p.gstPercentage / 100);
      lines.push({ productId: p.id, sku: p.sku, productName: p.name, quantity: q, unitPrice: p.sellingPrice, discountPercent: d, discountAmount: disc, gstPercentage: p.gstPercentage, taxAmount: tax, lineTotal: r2(taxable + tax) });
    });
    if (Object.keys(e).length) invalid(e);
    return { customer: customer, items: lines };
  }
  function orderTotals(lines) {
    return { subtotal: r2(sum(lines.map(function (l) { return l.unitPrice * l.quantity; }))), discountAmount: r2(sum(lines.map(function (l) { return l.discountAmount; }))),
      taxAmount: r2(sum(lines.map(function (l) { return l.taxAmount; }))), totalPayable: r2(sum(lines.map(function (l) { return l.lineTotal; }))) };
  }
  function createOrder(b, ctx) {
    var x = orderLines(b), id = nextId('order');
    var o = Object.assign({ id: id, orderNumber: numberFor('SO', 'orderNo', ctx.at.toISOString()), customerId: x.customer.id, status: 'DRAFT', items: x.items }, orderTotals(x.items), { createdAt: ctx.at.toISOString(), createdBy: ctx.actor });
    db.orders.push(o); return o;
  }
  function updateOrder(id, b, ctx) {
    var o = need(db.orders, id, 'Sales order');
    if (o.status !== 'DRAFT') fail(400, 'Only DRAFT sales orders can be edited');
    var x = orderLines(b);
    o.customerId = x.customer.id; o.items = x.items; Object.assign(o, orderTotals(x.items)); o.updatedAt = ctx.at.toISOString();
    return o;
  }
  function confirmOrder(id, ctx) {
    var o = need(db.orders, id, 'Sales order');
    if (o.status === 'CONFIRMED') fail(400, 'Sales order is already confirmed');
    if (o.status === 'CANCELLED') fail(400, 'A cancelled sales order cannot be confirmed');
    o.items.forEach(function (l) {
      var p = find(db.products, l.productId);
      if (p.stockQuantity < l.quantity) fail(400, 'Insufficient stock for "' + p.name + '". Available: ' + p.stockQuantity + ', required: ' + l.quantity);
    });
    o.items.forEach(function (l) { moveStock(find(db.products, l.productId), 'STOCK_OUT', l.quantity, 'Sales order ' + o.orderNumber, ctx); });
    o.status = 'CONFIRMED'; o.confirmedAt = ctx.at.toISOString();
    audit('SALES_ORDER_CONFIRMED', 'SALES_ORDER', o.orderNumber, 'Sales order confirmed and stock deducted (' + o.items.length + ' item(s), total ' + o.totalPayable.toFixed(2) + ')', ctx);
    return o;
  }
  function cancelOrder(id, ctx) {
    var o = need(db.orders, id, 'Sales order');
    if (o.status === 'CANCELLED') fail(400, 'Sales order is already cancelled');
    if (o.status === 'CONFIRMED') {
      if (db.invoices.some(function (i) { return i.salesOrderId === o.id; })) fail(400, 'A confirmed sales order that already has an invoice cannot be cancelled');
      o.items.forEach(function (l) { moveStock(find(db.products, l.productId), 'STOCK_IN', l.quantity, 'Order ' + o.orderNumber + ' cancelled - stock restored', ctx); });
    }
    o.status = 'CANCELLED'; o.cancelledAt = ctx.at.toISOString();
    audit('SALES_ORDER_CANCELLED', 'SALES_ORDER', o.orderNumber, 'Sales order cancelled' + (o.confirmedAt ? ' and stock restored' : ''), ctx);
    return o;
  }

  /* ---- invoices ---- */
  function generateInvoice(orderId, ctx) {
    var o = need(db.orders, orderId, 'Sales order');
    if (o.status !== 'CONFIRMED') fail(400, 'An invoice can be generated only for a confirmed sales order');
    if (db.invoices.some(function (i) { return i.salesOrderId === o.id; })) fail(400, 'An invoice already exists for sales order ' + o.orderNumber);
    var c = find(db.customers, o.customerId), iso = ctx.at.toISOString();
    var inv = { id: nextId('invoice'), invoiceNumber: numberFor('INV', 'invoiceNo', iso), salesOrderId: o.id, orderNumber: o.orderNumber, customerId: c.id, customerName: c.name, customerCode: c.customerCode,
      customerPhone: c.phone, customerEmail: c.email, gstType: c.gstType, gstin: c.gstin, billingAddress: c.billingAddress, shippingAddress: c.shippingAddress,
      invoiceDate: dkey(iso), createdAt: iso, items: clone(o.items), subtotal: o.subtotal, discountAmount: o.discountAmount, taxAmount: o.taxAmount, totalAmount: o.totalPayable };
    db.invoices.push(inv);
    audit('INVOICE_GENERATED', 'INVOICE', inv.invoiceNumber, 'Invoice generated for ' + o.orderNumber + ' (' + c.name + ', total ' + inv.totalAmount.toFixed(2) + ')', ctx);
    return inv;
  }

  /* ---- payments ---- */
  function createPayment(b, ctx) {
    var e = {}, inv = b.invoiceId ? find(db.invoices, b.invoiceId) : null, amt = Number(b.amount);
    if (!inv) e.invoiceId = b.invoiceId ? 'Invoice not found' : 'Invoice is required';
    if (b.amount === null || b.amount === undefined || b.amount === '' || isNaN(amt)) e.amount = 'Amount is required'; else if (amt < 0.01) e.amount = 'Amount must be greater than zero'; else if (!isDec2(amt)) e.amount = 'Amount can have at most 2 decimal places';
    if (['CASH', 'UPI', 'BANK_TRANSFER', 'CHEQUE'].indexOf(b.paymentMethod) === -1) e.paymentMethod = 'Payment method is required';
    if (Object.keys(e).length) invalid(e);
    var f = invFin(inv);
    if (f.outstanding <= 0) fail(400, 'Invoice ' + inv.invoiceNumber + ' is already fully paid');
    if (amt > f.outstanding + 1e-9) invalid({ amount: 'Payment exceeds the outstanding balance of ' + f.outstanding.toFixed(2) });
    var iso = ctx.at.toISOString();
    var p = { id: nextId('payment'), receiptNumber: numberFor('RCPT', 'receiptNo', iso), invoiceId: inv.id, paymentMethod: b.paymentMethod, amount: r2(amt), paymentDate: iso, receivedBy: ctx.actor };
    db.payments.push(p);
    audit('PAYMENT_RECEIVED', 'PAYMENT', p.receiptNumber, 'Payment of ' + p.amount.toFixed(2) + ' received via ' + p.paymentMethod + ' against ' + inv.invoiceNumber, ctx);
    return p;
  }

  /* ---- sales returns ---- */
  function createReturn(b, ctx) {
    var inv = b.invoiceId ? find(db.invoices, b.invoiceId) : null;
    if (!inv) invalid({ invoiceId: b.invoiceId ? 'Invoice not found' : 'Invoice is required' });
    if (!Array.isArray(b.items) || !b.items.length) invalid({ items: 'Enter a return quantity for at least one product' });
    var done = {}, before = invFin(inv);
    db.returns.filter(function (r) { return r.invoiceId === inv.id; }).forEach(function (r) { r.items.forEach(function (it) { done[it.productId] = (done[it.productId] || 0) + it.quantity; }); });
    var lines = [], seen = {};
    b.items.forEach(function (it) {
      var l = inv.items.filter(function (x) { return x.productId === Number(it.productId); })[0], q = Number(it.quantity);
      if (!l) fail(400, 'Product ' + it.productId + ' is not part of invoice ' + inv.invoiceNumber);
      if (seen[l.productId]) fail(400, '"' + l.productName + '" is listed more than once');
      if (!Number.isInteger(q) || q < 1) fail(400, 'Return quantity must be a whole number, at least 1 (' + l.sku + ')');
      var left = l.quantity - (done[l.productId] || 0);
      if (q > left) fail(400, 'Cannot return ' + q + ' of ' + l.sku + '. Returnable quantity: ' + left);
      seen[l.productId] = true;
      lines.push({ productId: l.productId, sku: l.sku, productName: l.productName, quantity: q, unitPrice: l.unitPrice, discountAmount: r2(l.discountAmount * q / l.quantity),
        gstPercentage: l.gstPercentage, taxAmount: r2(l.taxAmount * q / l.quantity), lineTotal: r2(l.lineTotal * q / l.quantity), stockRestored: it.restoreStock !== false });
    });
    var total = r2(sum(lines.map(function (l) { return l.lineTotal; })));
    var adjust = r2(Math.min(total, before.outstanding)), iso = ctx.at.toISOString();
    var r = { id: nextId('return'), returnNumber: numberFor('SR', 'returnNo', iso), returnDate: iso, invoiceId: inv.id, invoiceNumber: inv.invoiceNumber, customerId: inv.customerId, customerName: inv.customerName, customerCode: inv.customerCode,
      items: lines, subtotal: r2(sum(lines.map(function (l) { return l.unitPrice * l.quantity; }))), discountAmount: r2(sum(lines.map(function (l) { return l.discountAmount; }))),
      taxAmount: r2(sum(lines.map(function (l) { return l.taxAmount; }))), totalAmount: total, balanceAdjustment: adjust, refundAmount: r2(total - adjust) };
    lines.forEach(function (l) { if (l.stockRestored) moveStock(find(db.products, l.productId), 'STOCK_IN', l.quantity, 'Sales return ' + r.returnNumber, ctx); });
    db.returns.push(r);
    var after = invFin(inv);
    r.invoicePaymentStatus = after.status; r.invoiceTotalAmount = inv.totalAmount; r.invoiceReturnedAmount = after.returned; r.invoiceAmountPaid = after.paid;
    r.invoiceOutstandingAmount = after.outstanding; r.invoiceRefundDueAmount = after.refundDue;
    audit('SALES_RETURN_CREATED', 'SALES_RETURN', r.returnNumber, 'Sales return of ' + total.toFixed(2) + ' against ' + inv.invoiceNumber + ' (refund ' + r.refundAmount.toFixed(2) + ')', ctx);
    return r;
  }

  /* ---- users ---- */
  function userInput(b, selfId, needPassword) {
    var e = {}, name = String(b.fullName || '').trim(), email = String(b.email || '').trim();
    if (!name) e.fullName = 'Full name is required';
    if (!email || !EMAIL_RE.test(email)) e.email = 'Enter a valid email';
    if (needPassword && (String(b.password || '').length < 8 || String(b.password).length > 72)) e.password = 'Password must be 8 to 72 characters';
    if (Object.keys(e).length) invalid(e);
    if (db.users.some(function (u) { return u.id !== selfId && u.email.toLowerCase() === email.toLowerCase(); })) invalid({ email: 'This email is already registered' });
    return { fullName: name, email: email };
  }

  /* ------------------------------------------------------------------ reports + dashboard */
  function money(n) { return r2(n); }
  function fyRange(fy) {
    var m = /^(\d{4})-(\d{2})$/.exec(fy || '');
    if (!m) fail(400, 'Financial year must look like 2026-27');
    var y = Number(m[1]);
    if ((y + 1) % 100 !== Number(m[2])) fail(400, 'Financial year must look like 2026-27');
    return { from: y + '-04-01', to: (y + 1) + '-03-31' };
  }
  function invoicesIn(from, to) { return db.invoices.filter(function (i) { return inRange(i.invoiceDate, from, to); }); }

  function dashboard(p) {
    var from = p.fromDate || '', to = p.toDate || '';
    if (p.financialYear && (from || to)) fail(400, 'Provide either a financial year or a date range, not both');
    if (p.financialYear) { var r = fyRange(p.financialYear); from = r.from; to = r.to; }
    if (from && to && from > to) fail(400, 'From date cannot be after To date');
    var invs = invoicesIn(from, to), fins = invs.map(invFin);
    var pays = db.payments.filter(function (x) { return inRange(x.paymentDate, from, to); });
    var months = {}, status = { PAID: [0, 0, 0], PARTIALLY_PAID: [0, 0, 0], UNPAID: [0, 0, 0] }, top = {};
    invs.forEach(function (i, k) {
      var m = months[mkey(i.invoiceDate)] = months[mkey(i.invoiceDate)] || { month: mkey(i.invoiceDate), salesAmount: 0, invoiceCount: 0 };
      m.salesAmount = r2(m.salesAmount + i.totalAmount); m.invoiceCount++;
      var s = status[fins[k].status]; s[0]++; s[1] = r2(s[1] + i.totalAmount); s[2] = r2(s[2] + fins[k].outstanding);
      i.items.forEach(function (l) { var t = top[l.productId] = top[l.productId] || { productName: l.productName, sku: l.sku, quantitySold: 0, salesAmount: 0 }; t.quantitySold += l.quantity; t.salesAmount = r2(t.salesAmount + l.lineTotal); });
    });
    var recent = [];
    db.invoices.forEach(function (i) { recent.push({ transactionDate: i.createdAt, transactionType: 'INVOICE', referenceNumber: i.invoiceNumber, relatedReference: i.orderNumber, customerName: i.customerName, amount: i.totalAmount }); });
    db.payments.forEach(function (x) { var i = find(db.invoices, x.invoiceId); recent.push({ transactionDate: x.paymentDate, transactionType: 'PAYMENT', referenceNumber: x.receiptNumber, relatedReference: i.invoiceNumber, customerName: i.customerName, amount: x.amount }); });
    db.returns.forEach(function (x) { recent.push({ transactionDate: x.returnDate, transactionType: 'SALES_RETURN', referenceNumber: x.returnNumber, relatedReference: x.invoiceNumber, customerName: x.customerName, amount: x.totalAmount }); });
    recent.sort(function (a, b) { return a.transactionDate < b.transactionDate ? 1 : -1; });
    var lows = db.products.filter(function (x) { return x.active && x.stockQuantity <= x.minStockLevel; }).map(prodView);
    return {
      fromDate: from || null, toDate: to || null,
      totalCustomers: db.customers.length, totalProducts: db.products.length, totalInvoices: invs.length,
      totalSalesAmount: money(sum(invs.map(function (i) { return i.totalAmount; }))), totalReceivedAmount: money(sum(pays.map(function (x) { return x.amount; }))),
      totalOutstandingAmount: money(sum(fins.map(function (f) { return f.outstanding; }))),
      monthlySales: Object.keys(months).sort().map(function (k) { return months[k]; }),
      invoiceStatusStats: Object.keys(status).map(function (k) { return { status: k, invoiceCount: status[k][0], totalAmount: status[k][1], outstandingAmount: status[k][2] }; }),
      recentTransactions: recent.slice(0, 15),
      lowStockCount: lows.length, lowStockProducts: lows.slice(0, 10),
      topSellingProducts: Object.keys(top).map(function (k) { return top[k]; }).sort(function (a, b) { return b.salesAmount - a.salesAmount; }).slice(0, 5)
    };
  }

  function stockRow(p) {
    var v = prodView(p);
    return { sku: v.sku, productName: v.name, categoryName: v.categoryName, purchasePrice: v.purchasePrice, sellingPrice: v.sellingPrice, stockQuantity: v.stockQuantity, minStockLevel: v.minStockLevel,
      lowStock: v.lowStock, shortfallQuantity: Math.max(v.minStockLevel - v.stockQuantity, 0), stockValue: r2(v.purchasePrice * v.stockQuantity), active: v.active };
  }
  function report(key, p) {
    var from = p.fromDate || '', to = p.toDate || '';
    if (from && to && from > to) fail(400, 'From date cannot be after To date');
    var rows, summary;
    if (key === 'sales') {
      rows = invoicesIn(from, to).map(function (inv) { var f = invFin(inv); return { invoiceNumber: inv.invoiceNumber, orderNumber: inv.orderNumber, customerName: inv.customerName, invoiceDate: inv.createdAt, subtotal: inv.subtotal,
        discountAmount: inv.discountAmount, taxAmount: inv.taxAmount, totalAmount: inv.totalAmount, returnedAmount: f.returned, netAmount: f.net, amountPaid: f.paid, outstandingAmount: f.outstanding, paymentStatus: f.status }; });
      summary = { invoiceCount: rows.length, subtotal: r2(sum(rows.map(function (r) { return r.subtotal; }))), discountAmount: r2(sum(rows.map(function (r) { return r.discountAmount; }))), taxAmount: r2(sum(rows.map(function (r) { return r.taxAmount; }))),
        totalSales: r2(sum(rows.map(function (r) { return r.totalAmount; }))), totalReturned: r2(sum(rows.map(function (r) { return r.returnedAmount; }))), netSales: r2(sum(rows.map(function (r) { return r.netAmount; }))),
        totalPaid: r2(sum(rows.map(function (r) { return r.amountPaid; }))), totalOutstanding: r2(sum(rows.map(function (r) { return r.outstandingAmount; }))) };
    } else if (key === 'inventory' || key === 'lowStock') {
      rows = db.products.filter(function (x) { return inRange(x.createdAt, from, to) && (key === 'inventory' || (x.active && x.stockQuantity <= x.minStockLevel)); }).map(stockRow);
      summary = { totalProducts: rows.length, totalStockQuantity: sum(rows.map(function (r) { return r.stockQuantity; })), lowStockCount: rows.filter(function (r) { return r.lowStock; }).length, stockValueAtPurchasePrice: r2(sum(rows.map(function (r) { return r.stockValue; }))) };
    } else if (key === 'outstanding') {
      rows = [];
      db.customers.forEach(function (c) {
        var invs = invoicesIn(from, to).filter(function (x) { return x.customerId === c.id; }), fins = invs.map(invFin);
        var out = r2(sum(fins.map(function (f) { return f.outstanding; })));
        if (!invs.length || out <= 0) return;
        rows.push({ customerCode: c.customerCode, customerName: c.name, phone: c.phone, invoiceCount: invs.length, totalInvoiced: r2(sum(invs.map(function (x) { return x.totalAmount; }))),
          totalReturned: r2(sum(fins.map(function (f) { return f.returned; }))), totalPaid: r2(sum(fins.map(function (f) { return f.paid; }))), outstandingAmount: out });
      });
      rows.sort(function (a, b) { return b.outstandingAmount - a.outstandingAmount; });
      summary = { customerCount: rows.length, totalSales: r2(sum(rows.map(function (r) { return r.totalInvoiced; }))), totalReturned: r2(sum(rows.map(function (r) { return r.totalReturned; }))),
        totalPaid: r2(sum(rows.map(function (r) { return r.totalPaid; }))), totalOutstanding: r2(sum(rows.map(function (r) { return r.outstandingAmount; }))) };
    } else if (key === 'payments') {
      rows = db.payments.filter(function (x) { return inRange(x.paymentDate, from, to); }).sort(function (a, b) { return a.paymentDate < b.paymentDate ? 1 : -1; }).map(function (x) { var v = payView(x);
        return { receiptNumber: v.receiptNumber, invoiceNumber: v.invoiceNumber, customerName: v.customerName, paymentMethod: v.paymentMethod, amount: v.amount, paymentDate: v.paymentDate }; });
      var by = {}; rows.forEach(function (r) { by[r.paymentMethod] = r2((by[r.paymentMethod] || 0) + r.amount); });
      summary = { paymentCount: rows.length, totalCollected: r2(sum(rows.map(function (r) { return r.amount; }))), byMethod: by };
    } else {
      rows = db.returns.filter(function (x) { return inRange(x.returnDate, from, to); }).sort(function (a, b) { return a.returnDate < b.returnDate ? 1 : -1; }).map(function (r) {
        return { returnNumber: r.returnNumber, invoiceNumber: r.invoiceNumber, customerName: r.customerName, returnDate: r.returnDate, subtotal: r.subtotal, discountAmount: r.discountAmount, taxAmount: r.taxAmount,
          totalAmount: r.totalAmount, balanceAdjustment: r.balanceAdjustment, refundAmount: r.refundAmount }; });
      summary = { returnCount: rows.length, subtotal: r2(sum(rows.map(function (r) { return r.subtotal; }))), discountAmount: r2(sum(rows.map(function (r) { return r.discountAmount; }))), taxAmount: r2(sum(rows.map(function (r) { return r.taxAmount; }))),
        totalReturned: r2(sum(rows.map(function (r) { return r.totalAmount; }))), totalBalanceAdjustment: r2(sum(rows.map(function (r) { return r.balanceAdjustment; }))), totalRefundAmount: r2(sum(rows.map(function (r) { return r.refundAmount; }))) };
    }
    return { fromDate: from || null, toDate: to || null, summary: summary, rows: rows };
  }
  function toCsv(rows) {
    if (!rows.length) return '';
    var keys = Object.keys(rows[0]), esc = function (v) { v = v === null || v === undefined ? '' : String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
    return [keys.join(',')].concat(rows.map(function (r) { return keys.map(function (k) { return esc(r[k]); }).join(','); })).join('\n');
  }

  /* ------------------------------------------------------------------ routes */
  var ADMIN = ['ADMIN'];
  var routes = [];
  function route(method, re, roles, fn) { routes.push({ method: method, re: new RegExp('^' + re + '$'), roles: roles, fn: fn }); }
  function ok(data, message) { return { status: 200, body: { success: true, message: message || 'Success', data: data === undefined ? null : data } }; }
  function created(data, message) { return { status: 201, body: { success: true, message: message, data: data } }; }

  /* auth */
  route('POST', '/api/auth/login', 'public', function (c) {
    var b = c.body || {}, e = {};
    if (!b.email) e.email = 'Email is required'; else if (!EMAIL_RE.test(String(b.email).trim())) e.email = 'Please provide a valid email address';
    if (!b.password) e.password = 'Password is required';
    if (Object.keys(e).length) invalid(e);
    var u = db.users.filter(function (x) { return x.email.toLowerCase() === String(b.email).trim().toLowerCase(); })[0];
    if (!u || u.password !== b.password) fail(401, 'Invalid email or password');
    if (!u.active) fail(401, 'Your account is deactivated. Please contact the administrator.');
    return ok({ accessToken: 'mock.' + u.id + '.' + Date.now().toString(36), tokenType: 'Bearer', expiresInMs: TOKEN_TTL_MS, userId: u.id, fullName: u.fullName, email: u.email, role: u.role }, 'Login successful');
  });
  route('POST', '/api/auth/logout', 'optional', function () { return ok(null, 'Logged out successfully'); });

  /* dashboard + reports + audit */
  route('GET', '/api/admin/dashboard', ADMIN, function (c) { return ok(dashboard(c.q)); });
  route('GET', '/api/admin/reports/([a-z-]+)', ADMIN, function (c, m) {
    var key = { 'sales': 'sales', 'inventory': 'inventory', 'outstanding': 'outstanding', 'payments': 'payments', 'sales-returns': 'salesReturns', 'low-stock': 'lowStock' }[m[1]];
    if (!key) fail(404, 'Report not found');
    return ok(report(key, c.q));
  });
  route('GET', '/api/admin/reports/([a-z-]+)/export', ADMIN, function (c, m) {
    var key = { 'sales': 'sales', 'inventory': 'inventory', 'outstanding': 'outstanding', 'payments': 'payments', 'sales-returns': 'salesReturns', 'low-stock': 'lowStock' }[m[1]];
    if (!key) fail(404, 'Report not found');
    return { status: 200, csv: toCsv(report(key, c.q).rows), filename: m[1] + '-report.csv' };
  });
  route('GET', '/api/admin/audit-logs', ADMIN, function (c) {
    var q = c.q, list = db.audit.filter(function (a) {
      return has(q.search, [a.referenceNumber, a.description, a.performedBy]) && (!q.action || a.action === q.action) && (!q.entityType || a.entityType === q.entityType) && inRange(a.createdAt, q.fromDate, q.toDate);
    }).sort(function (a, b) { return a.createdAt < b.createdAt ? 1 : (a.createdAt > b.createdAt ? -1 : b.id - a.id); });
    return ok(paged(list, q, 20));
  });

  /* customers */
  route('GET', '/api/customers', null, function (c) {
    var q = c.q, list = db.customers.filter(function (x) {
      return has(q.search, [x.name, x.customerCode, x.phone, x.email]) && (!q.gstType || x.gstType === q.gstType) && (q.active === undefined || q.active === '' || String(x.active) === q.active);
    });
    return ok(paged(sortBy(list, q.sortBy, q.sortDir, ['createdAt', 'name', 'customerCode'], 'createdAt'), q));
  });
  route('POST', '/api/customers', null, function (c) { var x = createCustomer(c.body || {}, c.ctx); save(); return created(custView(x), 'Customer created successfully'); });
  route('GET', '/api/customers/(\\d+)', null, function (c, m) { return ok(custView(need(db.customers, m[1], 'Customer'))); });
  route('PUT', '/api/customers/(\\d+)', null, function (c, m) {
    var x = need(db.customers, m[1], 'Customer'); Object.assign(x, customerInput(c.body || {}, x.id)); return ok(custView(x), 'Customer updated successfully');
  });
  route('PATCH', '/api/customers/(\\d+)/deactivate', ADMIN, function (c, m) { need(db.customers, m[1], 'Customer').active = false; return ok(null, 'Customer deactivated successfully'); });
  route('PATCH', '/api/customers/(\\d+)/reactivate', ADMIN, function (c, m) { need(db.customers, m[1], 'Customer').active = true; return ok(null, 'Customer reactivated successfully'); });
  route('GET', '/api/customers/(\\d+)/summary', null, function (c, m) {
    var x = need(db.customers, m[1], 'Customer'), invs = db.invoices.filter(function (i) { return i.customerId === x.id; }), fins = invs.map(invFin);
    var purchases = r2(sum(invs.map(function (i) { return i.totalAmount; }))), returned = r2(sum(fins.map(function (f) { return f.returned; })));
    return ok({ totalPurchaseAmount: purchases, totalAmountDue: r2(purchases - returned), totalReceivedAmount: r2(sum(fins.map(function (f) { return f.paid; }))), totalReturnedAmount: returned, outstandingBalance: r2(sum(fins.map(function (f) { return f.outstanding; }))) });
  });
  route('GET', '/api/customers/(\\d+)/transactions', null, function (c, m) {
    var x = need(db.customers, m[1], 'Customer'), tx = [];
    db.invoices.filter(function (i) { return i.customerId === x.id; }).forEach(function (i) {
      tx.push({ transactionType: 'INVOICE', referenceNumber: i.invoiceNumber, relatedReference: i.orderNumber, transactionDate: i.createdAt, amount: i.totalAmount, status: invFin(i).status, paymentMethod: null });
      db.payments.filter(function (p) { return p.invoiceId === i.id; }).forEach(function (p) { tx.push({ transactionType: 'PAYMENT', referenceNumber: p.receiptNumber, relatedReference: i.invoiceNumber, transactionDate: p.paymentDate, amount: p.amount, status: null, paymentMethod: p.paymentMethod }); });
    });
    db.returns.filter(function (r) { return r.customerId === x.id; }).forEach(function (r) { tx.push({ transactionType: 'SALES_RETURN', referenceNumber: r.returnNumber, relatedReference: r.invoiceNumber, transactionDate: r.returnDate, amount: r.totalAmount, status: null, paymentMethod: null }); });
    tx.sort(function (a, b) { return a.transactionDate < b.transactionDate ? 1 : -1; });
    return ok(paged(tx, c.q));
  });

  /* categories */
  route('GET', '/api/categories', null, function () { return ok(db.categories.slice().sort(function (a, b) { return a.name.localeCompare(b.name); })); });
  route('POST', '/api/categories', ADMIN, function (c) { var x = createCategory(c.body || {}, c.ctx); return created(clone(x), 'Category created successfully'); });

  /* products */
  route('GET', '/api/products', null, function (c) {
    var q = c.q, list = db.products.filter(function (x) {
      var low = x.stockQuantity <= x.minStockLevel;
      return has(q.search, [x.name, x.sku]) && (!q.categoryId || x.categoryId === Number(q.categoryId)) && (q.active === undefined || q.active === '' || String(x.active) === q.active) &&
        (q.lowStock === undefined || q.lowStock === '' || String(low) === q.lowStock);
    });
    var out = paged(sortBy(list, q.sortBy, q.sortDir, ['createdAt', 'name', 'sku', 'sellingPrice', 'stockQuantity'], 'createdAt'), q);
    out.content = out.content.map(prodView);
    return ok(out);
  });
  route('POST', '/api/products', ADMIN, function (c) { var x = createProduct(c.body || {}, c.ctx); return created(prodView(x), 'Product created successfully'); });
  route('GET', '/api/products/(\\d+)', null, function (c, m) { return ok(prodView(need(db.products, m[1], 'Product'))); });
  route('PUT', '/api/products/(\\d+)', ADMIN, function (c, m) { var x = need(db.products, m[1], 'Product'); Object.assign(x, productInput(c.body || {}, x.id)); return ok(prodView(x), 'Product updated successfully'); });
  route('PATCH', '/api/products/(\\d+)/deactivate', ADMIN, function (c, m) { need(db.products, m[1], 'Product').active = false; return ok(null, 'Product deactivated successfully'); });
  route('PATCH', '/api/products/(\\d+)/reactivate', ADMIN, function (c, m) { need(db.products, m[1], 'Product').active = true; return ok(null, 'Product reactivated successfully'); });

  /* inventory */
  route('GET', '/api/inventory/history', null, function (c) {
    var q = c.q, list = db.moves.filter(function (x) { return (!q.productId || x.productId === Number(q.productId)) && (!q.movementType || x.movementType === q.movementType); })
      .sort(function (a, b) { return a.createdAt < b.createdAt ? 1 : (a.createdAt > b.createdAt ? -1 : b.id - a.id); });
    return ok(paged(list, q));
  });
  route('POST', '/api/inventory/stock-adjustments', ADMIN, function (c) { return created(clone(adjustStock(c.body || {}, c.ctx)), 'Stock updated successfully'); });

  /* sales orders */
  route('GET', '/api/sales-orders', null, function (c) {
    var q = c.q, list = db.orders.map(orderView).filter(function (o) {
      return has(q.search, [o.orderNumber, o.customerName, o.customerCode]) && (!q.status || o.status === q.status) && (!q.customerId || o.customerId === Number(q.customerId)) && inRange(o.createdAt, q.fromDate, q.toDate);
    });
    return ok(paged(sortBy(list, q.sortBy, q.sortDir, ['createdAt', 'orderNumber', 'totalPayable'], 'createdAt'), q));
  });
  route('GET', '/api/sales-orders/confirmed-without-invoice', null, function () {
    return ok(db.orders.map(orderView).filter(function (o) { return o.status === 'CONFIRMED' && !o.invoiced; }).sort(function (a, b) { return b.id - a.id; }));
  });
  route('POST', '/api/sales-orders', null, function (c) { var o = createOrder(c.body || {}, c.ctx); return created(orderView(o), 'Sales order saved as draft'); });
  route('GET', '/api/sales-orders/(\\d+)', null, function (c, m) { return ok(orderView(need(db.orders, m[1], 'Sales order'))); });
  route('PUT', '/api/sales-orders/(\\d+)', null, function (c, m) { return ok(orderView(updateOrder(m[1], c.body || {}, c.ctx)), 'Sales order updated successfully'); });
  route('PATCH', '/api/sales-orders/(\\d+)/confirm', null, function (c, m) { return ok(orderView(confirmOrder(m[1], c.ctx)), 'Sales order confirmed successfully'); });
  route('PATCH', '/api/sales-orders/(\\d+)/cancel', null, function (c, m) { return ok(orderView(cancelOrder(m[1], c.ctx)), 'Sales order cancelled successfully'); });

  /* invoices */
  route('GET', '/api/invoices', null, function (c) {
    var q = c.q, list = db.invoices.map(invView).filter(function (i) {
      return has(q.search, [i.invoiceNumber, i.orderNumber, i.customerName, i.customerCode]) && (!q.paymentStatus || i.paymentStatus === q.paymentStatus) && (!q.customerId || i.customerId === Number(q.customerId)) && inRange(i.createdAt, q.fromDate, q.toDate);
    });
    return ok(paged(sortBy(list, q.sortBy, q.sortDir, ['invoiceDate', 'invoiceNumber', 'totalAmount'], 'invoiceDate'), q));
  });
  route('GET', '/api/invoices/(\\d+)', null, function (c, m) { return ok(invView(need(db.invoices, m[1], 'Invoice'))); });
  route('POST', '/api/invoices/sales-orders/(\\d+)', null, function (c, m) { return created(invView(generateInvoice(m[1], c.ctx)), 'Invoice generated successfully'); });

  /* payments */
  route('GET', '/api/payments', null, function (c) {
    var q = c.q, list = db.payments.map(payView).filter(function (p) {
      return (!q.invoiceId || p.invoiceId === Number(q.invoiceId)) && (!q.customerId || p.customerId === Number(q.customerId)) && (!q.paymentMethod || p.paymentMethod === q.paymentMethod) && inRange(p.paymentDate, q.fromDate, q.toDate);
    });
    return ok(paged(sortBy(list, q.sortBy, q.sortDir, ['paymentDate', 'amount', 'receiptNumber'], 'paymentDate'), q));
  });
  route('GET', '/api/payments/(\\d+)', null, function (c, m) { return ok(payView(need(db.payments, m[1], 'Payment'))); });
  route('POST', '/api/payments', null, function (c) { return created(payView(createPayment(c.body || {}, c.ctx)), 'Payment recorded successfully'); });

  /* sales returns */
  route('GET', '/api/sales-returns', null, function (c) {
    var q = c.q, list = db.returns.filter(function (r) { return !q.invoiceId || r.invoiceId === Number(q.invoiceId); }).sort(function (a, b) { return a.returnDate < b.returnDate ? 1 : (a.returnDate > b.returnDate ? -1 : b.id - a.id); });
    return ok(paged(list.map(retView), q));
  });
  route('GET', '/api/sales-returns/(\\d+)', null, function (c, m) { return ok(retView(need(db.returns, m[1], 'Sales return'))); });
  route('POST', '/api/sales-returns', null, function (c) { return created(retView(createReturn(c.body || {}, c.ctx)), 'Sales return recorded successfully'); });

  /* users (Sales Executives) */
  route('GET', '/api/admin/users', ADMIN, function () { return ok(db.users.filter(function (u) { return u.role === 'SALES_EXECUTIVE'; }).sort(function (a, b) { return b.id - a.id; }).map(userView)); });
  route('POST', '/api/admin/users', ADMIN, function (c) {
    var d = userInput(c.body || {}, null, true);
    var u = { id: nextId('user'), fullName: d.fullName, email: d.email, password: c.body.password, role: 'SALES_EXECUTIVE', active: true, createdAt: c.ctx.at.toISOString() };
    db.users.push(u); return created(userView(u), 'Sales Executive created successfully');
  });
  route('PUT', '/api/admin/users/(\\d+)', ADMIN, function (c, m) { var u = need(db.users, m[1], 'User'); Object.assign(u, userInput(c.body || {}, u.id, false)); return ok(userView(u), 'Sales Executive updated successfully'); });
  route('PATCH', '/api/admin/users/(\\d+)/deactivate', ADMIN, function (c, m) { var u = need(db.users, m[1], 'User'); if (u.role === 'ADMIN') fail(400, 'The Admin account cannot be deactivated'); u.active = false; return ok(null, 'User deactivated successfully'); });
  route('PATCH', '/api/admin/users/(\\d+)/reset-password', ADMIN, function (c, m) {
    var u = need(db.users, m[1], 'User'), pw = String((c.body || {}).newPassword || '');
    if (pw.length < 8 || pw.length > 72) invalid({ newPassword: 'Password must be 8 to 72 characters' });
    u.password = pw; return ok(null, 'Password reset successfully');
  });

  /* ------------------------------------------------------------------ request dispatcher */
  function authUser(token) {
    var m = /^mock\.(\d+)\./.exec(token || '');
    return m ? find(db.users, m[1]) : null;
  }
  function parseQuery(params) {
    var q = {}; Object.keys(params || {}).forEach(function (k) { if (params[k] !== undefined && params[k] !== null) q[k] = String(params[k]); }); return q;
  }
  function dispatch(method, path, opts) {
    opts = opts || {};
    try {
      var found = null, m = null;
      for (var i = 0; i < routes.length && !found; i++) {
        if (routes[i].method !== method) continue;
        m = routes[i].re.exec(path);
        if (m) found = routes[i];
      }
      if (!found) fail(404, 'The requested endpoint was not found: ' + method + ' ' + path);

      var user = authUser(opts.token);
      if (found.roles !== 'public' && found.roles !== 'optional') {
        if (!user || !user.active) fail(401, 'Your session has expired. Please log in again.');
        if (found.roles && found.roles.indexOf(user.role) === -1) fail(403, 'Access denied. You do not have permission to perform this action.');
      }
      var ctx = { at: new Date(), actor: user ? user.fullName : 'System' };
      var res = found.fn({ q: parseQuery(opts.params), body: clone(opts.body), ctx: ctx, user: user }, m);
      if (method !== 'GET') save();
      return res;
    } catch (e) {
      if (e instanceof HttpError) return { status: e.status, body: { success: false, message: e.message, data: e.data } };
      if (root.console) root.console.error('[mock-backend]', e);
      return { status: 500, body: { success: false, message: 'Unexpected error in the demo backend: ' + (e && e.message), data: null } };
    }
  }

  /* ------------------------------------------------------------------ seed data */
  function atTime(days, slot) {
    var d = new Date();
    if (days <= 0) { d.setMinutes(d.getMinutes() - (slot + 1) * 2); return d; }
    d.setDate(d.getDate() - days); d.setHours(9 + (slot % 8), 10 + (slot * 7) % 50, 0, 0); return d;
  }

  function seed() {
    db = { version: DB_VERSION, seq: {}, users: [], categories: [], customers: [], products: [], orders: [], invoices: [], payments: [], returns: [], moves: [], audit: [] };

    /* users: 1 admin + 10 sales executives (password of every demo user is printed on the login page) */
    db.users.push({ id: nextId('user'), fullName: 'Kunash Admin', email: 'admin@kunash.com', password: 'Admin@123', role: 'ADMIN', active: true, createdAt: atTime(220, 0).toISOString() });
    var EXEC = [['Rohan Patil', 'sales@kunash.com'], ['Sneha Kulkarni', 'sneha.kulkarni@kunash.com'], ['Amit Deshmukh', 'amit.deshmukh@kunash.com'], ['Pooja Jadhav', 'pooja.jadhav@kunash.com'],
      ['Nikhil More', 'nikhil.more@kunash.com'], ['Kavita Shinde', 'kavita.shinde@kunash.com'], ['Sagar Gaikwad', 'sagar.gaikwad@kunash.com'], ['Neha Bhosale', 'neha.bhosale@kunash.com'],
      ['Akash Kale', 'akash.kale@kunash.com'], ['Madhuri Chavan', 'madhuri.chavan@kunash.com']];
    EXEC.forEach(function (x, i) {
      db.users.push({ id: nextId('user'), fullName: x[0], email: x[1], password: 'Sales@123', role: 'SALES_EXECUTIVE', active: i !== 9, createdAt: atTime(200 - i * 14, i).toISOString() });
    });

    var ADMIN_NAME = 'Kunash Admin', C = [], PR = [], O = [], I = [], EV = [], n = 0;
    function who(i) { return i === 'admin' ? ADMIN_NAME : EXEC[i % 9][0]; }
    function ev(days, slot, actor, fn) { EV.push({ days: days, slot: slot, n: n++, actor: who(actor), fn: fn }); }
    function items(list) { return list.map(function (x) { return { productId: PR[x[0]].id, quantity: x[1], discountPercent: x[2] || 0 }; }); }

    /* categories */
    ['Electronics', 'Computer Accessories', 'Stationery', 'Networking', 'Printing & Ink', 'Lighting', 'Furniture', 'Bags & Luggage', 'Mobile Accessories', 'Audio & Video'].forEach(function (name, i) {
      ev(240 - i, 0, 'admin', function (ctx) { createCategory({ name: name }, ctx); });
    });

    /* customers */
    [
      ['Sahyadri Traders', '9822011101', 'accounts@sahyadritraders.in', 'GST', '27AABCS4521M1Z8', 'Shop 4, Shivaji Nagar Market, Pune 411005'],
      ['Deccan Infotech Pvt Ltd', '9890122202', 'purchase@deccaninfotech.in', 'GST', '27AAGFD7788K1ZV', 'Plot 18, Rajiv Gandhi Infotech Park, Hinjewadi Phase 1, Pune 411057'],
      ['Rajesh Kulkarni', '9763033303', 'rajesh.kulkarni@gmail.com', 'NON_GST', null, 'Flat 302, Shreya Apartments, Kothrud, Pune 411038'],
      ['Maharashtra Stationery Mart', '9422144404', 'orders@msmart.in', 'GST', '27BCDPM3344L1Z2', '112 Laxmi Road, Pune 411030'],
      ['Priya Deshmukh', '9881255505', 'priya.deshmukh@outlook.com', 'NON_GST', null, 'B-12, Park Street Society, Baner, Pune 411045'],
      ['Shree Ganesh Enterprises', '9370366606', 'shreeganesh.ent@gmail.com', 'GST', '27AAHCS9012N1ZQ', 'Gala 7, MIDC Bhosari, Pimpri-Chinchwad 411026'],
      ['Omkar Computers', '9823477707', 'omkarcomputers@yahoo.com', 'GST', '27AEKPO5566R1Z4', '23 College Road, Nashik 422005'],
      ['Anita Joshi', '9028588808', null, 'NON_GST', null, 'Row House 9, Sai Residency, Aundh, Pune 411007'],
      ['Western Ghats Hospitality LLP', '9657699909', 'admin@wghospitality.in', 'GST', '27ABCDW1234F1Z5', 'Hotel Sahyadri Heights, Station Road, Kolhapur 416001'],
      ['Vikram Pawar', '9552700010', 'vikram.pawar@gmail.com', 'NON_GST', null, 'At Post Miraj, Tal Miraj, Sangli 416410']
    ].forEach(function (x, i) {
      ev(230 - i * 3, 1, 'admin', function (ctx) { C[i] = createCustomer({ name: x[0], phone: x[1], email: x[2], gstType: x[3], gstin: x[4], billingAddress: x[5], shippingAddress: x[5] }, ctx); });
    });

    /* products: [name, categoryIdx, purchase, selling, gst, min, openingStock] */
    var OPEN = [12, 44, 210, 36, 52, 136, 9, 47, 75, 20];
    [
      ['LED Monitor 24 inch', 0, 7200, 9490, 18, 5], ['Wireless Keyboard & Mouse Combo', 1, 650, 899, 18, 15], ['A4 Copier Paper (500 sheets)', 2, 210, 285, 12, 50],
      ['Dual Band Wi-Fi Router AC1200', 3, 1450, 1999, 18, 10], ['Inkjet Cartridge Black 805XL', 4, 780, 1090, 18, 20], ['LED Bulb 12W (Pack of 4)', 5, 240, 349, 12, 40],
      ['Ergonomic Office Chair', 6, 4300, 5999, 18, 6], ['Laptop Backpack 15.6 inch', 7, 520, 799, 12, 12], ['Power Bank 20000mAh', 8, 980, 1399, 18, 15], ['Full HD Webcam 1080p', 9, 1100, 1599, 18, 8]
    ].forEach(function (x, i) {
      ev(190 - i, 0, 'admin', function (ctx) { PR[i] = createProduct({ name: x[0], categoryId: db.categories[x[1]].id, purchasePrice: x[2], sellingPrice: x[3], gstPercentage: x[4], minStockLevel: x[5] }, ctx); });
      ev(170, i, 'admin', function (ctx) { adjustStock({ productId: PR[i].id, movementType: 'STOCK_IN', quantity: OPEN[i], remarks: 'Opening stock' }, ctx); });
    });
    ev(80, 0, 'admin', function (ctx) { adjustStock({ productId: PR[1].id, movementType: 'STOCK_IN', quantity: 30, remarks: 'Restock from supplier' }, ctx); });
    ev(50, 0, 'admin', function (ctx) { adjustStock({ productId: PR[4].id, movementType: 'STOCK_OUT', quantity: 2, remarks: 'Damaged in godown' }, ctx); });
    ev(35, 0, 'admin', function (ctx) { adjustStock({ productId: PR[9].id, movementType: 'STOCK_IN', quantity: 10, remarks: 'Restock from supplier' }, ctx); });

    /* orders: [daysAgo, customerIdx, lines[[productIdx, qty, disc%]], actor] - all confirmed unless noted */
    var ORDERS = [
      [150, 0, [[0, 4], [1, 10, 5]], 0], [135, 1, [[2, 60], [3, 5, 2]], 1], [120, 2, [[4, 25], [9, 6]], 2], [105, 3, [[6, 4, 10], [7, 15]], 3], [90, 4, [[5, 50], [8, 20, 3]], 4],
      [75, 5, [[1, 25], [9, 8], [3, 3]], 5], [60, 6, [[0, 3], [2, 40, 5]], 6], [45, 7, [[7, 10], [4, 15]], 7], [30, 8, [[6, 2], [9, 5, 5]], 8], [14, 9, [[1, 12], [5, 20]], 0],
      [3, 0, [[3, 20], [8, 10]], 1], [2, 3, [[0, 2]], 2]
    ];
    ORDERS.forEach(function (x, i) {
      ev(x[0], 2, x[3], function (ctx) { O[i] = createOrder({ customerId: C[x[1]].id, items: items(x[2]) }, ctx); });
      ev(x[0], 3, x[3], function (ctx) { confirmOrder(O[i].id, ctx); });
    });
    /* order 13: draft, order 14: confirmed then cancelled, order 15: confirmed without invoice */
    ev(1, 2, 3, function (ctx) { O[12] = createOrder({ customerId: C[1].id, items: items([[9, 4], [4, 6]]) }, ctx); });
    ev(4, 2, 4, function (ctx) { O[13] = createOrder({ customerId: C[4].id, items: items([[6, 1]]) }, ctx); confirmOrder(O[13].id, ctx); });
    ev(4, 5, 4, function (ctx) { cancelOrder(O[13].id, ctx); });
    ev(1, 4, 5, function (ctx) { O[14] = createOrder({ customerId: C[5].id, items: items([[8, 5]]) }, ctx); confirmOrder(O[14].id, ctx); });

    /* invoices (order idx -> invoice) : orders 1-11 get an invoice the same/next day; order 11's invoice is generated today */
    var INV_DAYS = [149, 134, 119, 104, 89, 74, 59, 44, 29, 13, 0];
    INV_DAYS.forEach(function (d, i) { ev(d, 6, i % 9, function (ctx) { I[i] = generateInvoice(O[i].id, ctx); }); });

    /* payments: [invoiceIdx, 'full' | fraction, method, daysAgo] */
    function pay(i, how, method) {
      return function (ctx) { var f = invFin(I[i]), amt = how === 'full' ? f.outstanding : r2(f.outstanding * how); createPayment({ invoiceId: I[i].id, amount: amt, paymentMethod: method }, ctx); };
    }
    [[0, 'full', 'BANK_TRANSFER', 140], [1, 'full', 'UPI', 130], [2, 0.5, 'CASH', 110], [2, 'full', 'UPI', 95], [3, 0.4, 'BANK_TRANSFER', 100], [4, 'full', 'CHEQUE', 85],
      [6, 0.3, 'CASH', 50], [7, 'full', 'UPI', 40], [8, 0.6, 'BANK_TRANSFER', 25], [9, 0.25, 'UPI', 0]].forEach(function (x, k) { ev(x[3], 7, k, pay(x[0], x[1], x[2])); });

    /* sales returns: [invoiceIdx, [[productIdx, qty, restore]], daysAgo] */
    [[0, [[0, 1, true]], 130], [1, [[2, 5, true]], 125], [2, [[4, 2, true]], 90], [3, [[6, 1, false]], 95], [4, [[5, 5, true]], 80], [5, [[1, 3, true]], 70],
      [6, [[2, 5, true]], 40], [7, [[4, 2, true]], 38], [8, [[9, 1, true]], 20], [9, [[5, 4, true]], 0]].forEach(function (x, k) {
      ev(x[2], 9, k + 1, function (ctx) { createReturn({ invoiceId: I[x[0]].id, items: x[1].map(function (l) { return { productId: PR[l[0]].id, quantity: l[1], restoreStock: l[2] }; }) }, ctx); });
    });

    /* run every event in time order so numbers, stock history and audit logs are consistent */
    EV.sort(function (a, b) { return (b.days - a.days) || (a.slot - b.slot) || (a.n - b.n); });
    EV.forEach(function (e) { e.fn({ at: atTime(e.days, e.slot), actor: e.actor }); });

    /* a few inactive records so Reactivate / filters can be tried */
    C[9].active = false;
    PR[5].active = false;
  }

  /* ------------------------------------------------------------------ public API */
  function handle(method, path, opts) {
    return new Promise(function (resolve) {
      setTimeout(function () {
        var r = dispatch(String(method).toUpperCase(), path, opts);
        if (r.csv !== undefined) {
          var blob = typeof Blob !== 'undefined' ? new Blob([r.csv], { type: 'text/csv;charset=utf-8' }) : r.csv;
          resolve({ status: 200, body: null, blob: blob, filename: r.filename });
        } else resolve(r);
      }, LATENCY_MS);
    });
  }

  load();

  root.MockBackend = {
    handle: handle,
    demoAccounts: DEMO_ACCOUNTS,
    reset: function () { if (store) { try { store.removeItem(KEY); } catch (e) { /* ignore */ } } seed(); save(); return 'Demo data reset'; },
    _dispatch: dispatch, _db: function () { return db; }
  };
})(typeof window !== 'undefined' ? window : globalThis);
