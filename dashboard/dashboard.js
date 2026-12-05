/* Dashboard page (ADMIN).
   API: GET /api/admin/dashboard  with either  financialYear=2026-27  OR  fromDate & toDate (yyyy-MM-dd)  -
   the backend rejects a request that sends both. Every card, chart and table is drawn from that response only.
   (UI redesign: markup/charts only - the request, parameters and filters below are unchanged.) */
(function () {
  'use strict';
  var $ = UI.$;
  // Invoice-status colours follow the orange / grey / light-orange palette of the design.
  var STATUS_COLOR = { PAID: '#F58220', PARTIALLY_PAID: '#8A8A8A', UNPAID: '#FAC08F' };
  var compact = new Intl.NumberFormat('en-IN', { notation: 'compact', maximumFractionDigits: 1 });
  var inr0 = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var monthly = [];            // monthlySales from the last API response (for the Sales Overview tabs)
  var lineMode = 'cumulative';

  document.documentElement.classList.add('dash-noscroll');   // hide the page scrollbar, scrolling still works

  Shell.ready.then(function (user) {
    $('#greeting').textContent = 'Welcome Back, ' + Auth.roleLabel(user.role) + '!';
    // Financial year choices (Apr-Mar). The backend validates the value; the list only offers recent years.
    var now = new Date(), startYear = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1, opts = '';
    for (var y = startYear + 1; y >= startYear - 6; y--) {
      var label = y + '-' + String((y + 1) % 100).padStart(2, '0');
      opts += '<option value="' + label + '"' + (y === startYear ? ' selected' : '') + '>FY ' + label + '</option>';
    }
    $('#fy').innerHTML = opts;

    $('#mode').onchange = syncMode;
    $('#apply').onclick = function (e) { UI.busy(e.currentTarget, load); };
    $('#refresh').onclick = function (e) { UI.busy(e.currentTarget, load); };
    UI.$$('#line-tabs button').forEach(function (b) {
      b.onclick = function () {
        lineMode = b.getAttribute('data-mode');
        UI.$$('#line-tabs button').forEach(function (x) { var on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-selected', String(on)); });
        drawLine();
      };
    });
    syncMode(); load();
  });

  function syncMode() {
    var m = $('#mode').value;
    $('#fy-wrap').classList.toggle('hidden', m !== 'fy');
    $('#from-wrap').classList.toggle('hidden', m !== 'range');
    $('#to-wrap').classList.toggle('hidden', m !== 'range');
  }

  function params() {
    var m = $('#mode').value;
    if (m === 'fy') return { financialYear: $('#fy').value };
    if (m === 'range') return { fromDate: $('#from').value, toDate: $('#to').value };
    return {};
  }

  async function load() {
    $('#err').innerHTML = '';
    var p = params();
    if (p.fromDate && p.toDate && p.fromDate > p.toDate) { $('#err').innerHTML = '<div class="alert alert-danger">From date cannot be after To date</div>'; return; }
    try {
      var d = await Api.dashboard.get(p);
      render(d);
    } catch (e) {
      $('#err').innerHTML = '<div class="alert alert-danger">' + UI.esc(e.message) + '</div>';
      $('#kpis').innerHTML = '';
    }
  }

  /* ---------- small helpers ---------- */
  function niceMax(v) {            // axis maximum = 4 even, round steps (1 / 2 / 2.5 / 5 x 10^k)
    if (!(v > 0)) return 4;
    var raw = v / 4, p = Math.pow(10, Math.floor(Math.log10(raw))), n = raw / p;
    return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p * 4;
  }
  function esc(s) { return UI.esc(s); }
  function monthPoints(list) {
    var multi = list.length && list.some(function (m) { return String(m.month).slice(0, 4) !== String(list[0].month).slice(0, 4); });
    return list.map(function (m) {
      var x = /^(\d{4})-(\d{2})/.exec(m.month), nm = x ? MONTHS[+x[2] - 1] : String(m.month);
      return { label: multi && x ? nm + " '" + x[1].slice(2) : nm, value: Number(m.salesAmount) || 0, count: m.invoiceCount,
        tip: Charts.monthLabel(m.month) + ': ' + UI.inr(m.salesAmount) + ' · ' + m.invoiceCount + ' invoice(s)' };
    });
  }
  // Re-draw a chart whenever its box changes width (sidebar collapse, window resize).
  function responsive(el, draw) {
    el._draw = draw;
    if (!el._ro && window.ResizeObserver) {
      el._ro = new ResizeObserver(function () {
        var w = Math.round(el.clientWidth);
        if (w && w !== el._w && el._draw) { el._w = w; el._draw(w); }
      });
      el._ro.observe(el);
    }
    el._w = Math.round(el.clientWidth); draw(el._w || 320);
  }
  function empty(el, message) {
    el._draw = null;
    el.innerHTML = '<div class="dk-empty"><span>' + esc(message || 'No data for the selected period') + '</span></div>';
  }

  // Empty chart states retain the chart's visual structure without inventing values.
  function emptyAxisChart(el, label) {
    el._draw = null;
    var W = Math.max(Math.round(el.clientWidth) || 320, 260), H = 205, L = 38, R = 10, T = 14, B = 28;
    var iw = W - L - R, ih = H - T - B, svg = '';
    for (var i = 0; i <= 4; i++) {
      var y = T + ih - ih * i / 4;
      svg += '<line class="grid" x1="' + L + '" x2="' + (W - R) + '" y1="' + y + '" y2="' + y + '"/>';
      svg += '<text x="' + (L - 8) + '" y="' + (y + 4) + '" text-anchor="end">' + (i === 0 ? '0' : '—') + '</text>';
    }
    svg += '<text x="' + (L + iw / 2) + '" y="' + (T + ih / 2 + 4) + '" text-anchor="middle" class="empty-chart-label">' + esc(label) + '</text>';
    el.innerHTML = '<svg width="100%" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(label) + '">' + svg + '</svg>';
  }

  /* ---------- KPI cards ---------- */
  function spark(values, color, id) {
    if (!values || values.length < 2) return '';
    var W = 200, H = 70, max = Math.max.apply(null, values), min = Math.min.apply(null, values), rng = (max - min) || 1, pts = values.map(function (v, i) {
      return [i * W / (values.length - 1), H - 6 - (v - min) / rng * (H - 20)];
    }), line = 'M' + pts[0][0] + ' ' + pts[0][1];
    for (var i = 1; i < pts.length; i++) { var cx = (pts[i - 1][0] + pts[i][0]) / 2; line += ' C' + cx + ' ' + pts[i - 1][1] + ',' + cx + ' ' + pts[i][1] + ',' + pts[i][0] + ' ' + pts[i][1]; }
    return '<svg class="dk-spark" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="' + id + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + color + '" stop-opacity=".22"/><stop offset="1" stop-color="' + color + '" stop-opacity="0"/></linearGradient></defs>' +
      '<path d="' + line + ' L' + W + ' ' + H + ' L0 ' + H + 'Z" fill="url(#' + id + ')"/><path d="' + line + '" fill="none" stroke="' + color + '" stroke-width="2.4" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg>';
  }
  function kpi(variant, icon, label, value, title, sub, subCls, sparkSvg) {
    return '<div class="dk-card dk-kpi ' + variant + '"><div class="dk-ic">' + UI.icon(icon) + '</div><div class="dk-kb"><div class="dk-kl">' + label + '</div><div class="dk-kv mono" title="' + esc(title || '') + '">' + value + '</div>' +
      (sub ? '<div class="dk-ks ' + (subCls || '') + '">' + sub + '</div>' : '') + '</div>' + (sparkSvg || '') + '</div>';
  }

  function render(d) {
    $('#range-note').textContent = d.fromDate || d.toDate
      ? 'Showing data from ' + (d.fromDate ? UI.date(d.fromDate) : 'the beginning') + ' to ' + (d.toDate ? UI.date(d.toDate) : 'today / latest') + '.'
      : 'Here’s your business overview (all-time data).';

    monthly = monthPoints(d.monthlySales || []);
    var salesSpark = spark(monthly.map(function (m) { return m.value; }), '#F58220', 'sp1');
    var invSpark = spark(monthly.map(function (m) { return Number(m.count) || 0; }), '#8A8A8A', 'sp2');
    var low = Number(d.lowStockCount) || 0;

    $('#kpis').innerHTML =
      kpi('k-orange', 'cart', 'Total Sales', inr0.format(Number(d.totalSalesAmount) || 0), UI.inr(d.totalSalesAmount), UI.icon('check') + ' ₹' + compact.format(Number(d.totalReceivedAmount) || 0) + ' received', 'good', salesSpark) +
      kpi('k-grey', 'file', 'Total Invoices', UI.num(d.totalInvoices), '', '₹' + compact.format(Number(d.totalOutstandingAmount) || 0) + ' outstanding', 'warn', invSpark) +
      kpi('k-orange', 'users', 'Total Customers', UI.num(d.totalCustomers), '', 'Customer records', '', '') +
      kpi('k-grey', 'package', 'Total Products', UI.num(d.totalProducts), '', low ? UI.icon('alert') + ' ' + UI.num(low) + ' low stock' : UI.icon('check') + ' All stocked', low ? 'bad' : 'good', '');

    drawLine();
    drawBars($('#c-monthly'), monthly);
    drawDonut(d);

    // Top selling products
    Charts.hbars($('#c-top'), (d.topSellingProducts || []).map(function (p) {
      return { label: p.productName, sub: p.sku + ' · ' + UI.num(p.quantitySold) + ' sold', value: Number(p.salesAmount), display: UI.inr(p.salesAmount) };
    }));

    // Low stock
    var lows = d.lowStockProducts || [];
    $('#low-count').innerHTML = d.lowStockCount ? '<span class="badge b-danger">' + UI.num(d.lowStockCount) + ' product(s)</span>' : '<span class="badge b-success">All stocked</span>';
    $('#t-low').innerHTML = lows.length ? lows.map(function (p) {
      return '<tr class="row-hl"><td class="mono">' + UI.esc(p.sku) + '</td><td>' + UI.esc(p.name) + '</td><td>' + UI.esc(p.categoryName) + '</td><td class="r mono"><b>' + UI.num(p.stockQuantity) + '</b></td><td class="r mono">' + UI.num(p.minStockLevel) + '</td></tr>';
    }).join('') : UI.emptyRow(5, 'No products are below their minimum stock level');

    // Recent transactions: show only records whose transaction date is today
    // in the browser's local timezone (the same timezone used by the UI date helpers).
    function localDateKey(value) {
      if (!value) return '';
      var date = new Date(value);
      if (isNaN(date.getTime())) {
        var dateOnly = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value));
        return dateOnly ? dateOnly[1] + '-' + dateOnly[2] + '-' + dateOnly[3] : '';
      }
      return date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0') + '-' + String(date.getDate()).padStart(2, '0');
    }
    var today = UI.today();
    var rt = (d.recentTransactions || []).filter(function (t) { return localDateKey(t.transactionDate) === today; });
    $('#t-recent').innerHTML = rt.length ? rt.map(function (t) {
      return '<tr><td class="nowrap" title="' + esc(UI.dateTime(t.transactionDate)) + '">' + UI.date(t.transactionDate) + '</td><td>' + UI.badge(t.transactionType) + '</td>' +
        '<td class="mono">' + (UI.esc(t.referenceNumber) || '—') + (t.relatedReference ? '<div class="dk-sub">' + UI.esc(t.relatedReference) + '</div>' : '') + '</td>' +
        '<td>' + UI.esc(t.customerName) + '</td><td class="r mono"><b style="font-weight:600">' + UI.inr(t.amount) + '</b></td></tr>';
    }).join('') : UI.emptyRow(5, 'No transactions added today');
  }

  /* ---------- Sales Overview: smooth area line (cumulative or monthly) ---------- */
  function drawLine() {
    var el = $('#c-line');
    if (!monthly.length) { emptyAxisChart(el, 'No sales data yet'); return; }
    var run = 0, pts = monthly.map(function (m) { run += m.value; return { label: m.label, value: lineMode === 'cumulative' ? run : m.value }; });
    responsive(el, function (W) {
      var H = 250, L = 44, R = 18, T = 38, B = 30, iw = Math.max(W - L - R, 40), ih = H - T - B;
      var max = niceMax(Math.max.apply(null, pts.map(function (p) { return p.value; }))), s = '';
      for (var i = 0; i <= 4; i++) {
        var y = T + ih - ih * i / 4;
        s += '<line class="grid" x1="' + L + '" x2="' + (W - R) + '" y1="' + y + '" y2="' + y + '"/><text x="' + (L - 10) + '" y="' + (y + 4) + '" text-anchor="end">' + (i ? compact.format(max * i / 4) : '0') + '</text>';
      }
      var n = pts.length, xs = pts.map(function (p, i) { return n === 1 ? L + iw / 2 : L + iw * i / (n - 1); });
      var ys = pts.map(function (p) { return T + ih - ih * p.value / max; });
      var path = 'M' + xs[0] + ' ' + ys[0];
      for (var k = 1; k < n; k++) { var cx = (xs[k - 1] + xs[k]) / 2; path += ' C' + cx + ' ' + ys[k - 1] + ',' + cx + ' ' + ys[k] + ',' + xs[k] + ' ' + ys[k]; }
      var every = Math.ceil(n / Math.max(Math.floor(iw / 56), 1));
      s += '<defs><linearGradient id="lg-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F58220" stop-opacity=".28"/><stop offset="1" stop-color="#F58220" stop-opacity="0"/></linearGradient></defs>';
      if (n > 1) s += '<path class="area" d="' + path + ' L' + xs[n - 1] + ' ' + (T + ih) + ' L' + xs[0] + ' ' + (T + ih) + 'Z"/><path class="ln" d="' + path + '"/>';
      pts.forEach(function (p, i) {
        if (i % every === 0 || i === n - 1) s += '<text x="' + xs[i] + '" y="' + (H - 8) + '" text-anchor="middle">' + esc(p.label) + '</text>';
        var val = UI.inr(p.value), tw = Math.max(val.length * 7.4 + 22, 84), tx = Math.min(Math.max(xs[i] - tw / 2, 0), W - tw), ty = ys[i] - 54;
        if (ty < 0) ty = ys[i] + 12;
        s += '<g class="pt' + (i === n - 1 ? ' on' : '') + '"><circle r="16" cx="' + xs[i] + '" cy="' + ys[i] + '" fill="transparent"/><circle class="dot" r="' + (n > 18 ? 3 : 5) + '" cx="' + xs[i] + '" cy="' + ys[i] + '"/>' +
          '<g class="tt"><rect x="' + tx + '" y="' + ty + '" width="' + tw + '" height="42" rx="9"/><text x="' + (tx + tw / 2) + '" y="' + (ty + 18) + '" text-anchor="middle">' + esc(val) + '</text><text class="s" x="' + (tx + tw / 2) + '" y="' + (ty + 34) + '" text-anchor="middle">' + esc(p.label) + '</text></g></g>';
      });
      el.innerHTML = '<svg width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Sales overview">' + s + '</svg>';
    });
  }

  /* ---------- Monthly Sales: gradient bars ---------- */
  function drawBars(el, pts) {
    if (!pts.length) { emptyAxisChart(el, 'No monthly sales to display'); return; }
    responsive(el, function (W) {
      var H = 250, L = 40, R = 6, T = 14, B = 30, iw = Math.max(W - L - R, 40), ih = H - T - B, n = pts.length, step = iw / n, bw = Math.min(34, step * .62);
      var max = niceMax(Math.max.apply(null, pts.map(function (p) { return p.value; }))), s = '<defs><linearGradient id="bg-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F9964A"/><stop offset="1" stop-color="#F26F0C"/></linearGradient></defs>';
      for (var i = 0; i <= 4; i++) {
        var y = T + ih - ih * i / 4;
        s += '<line class="grid" x1="' + L + '" x2="' + (W - R) + '" y1="' + y + '" y2="' + y + '"/><text x="' + (L - 8) + '" y="' + (y + 4) + '" text-anchor="end">' + (i ? compact.format(max * i / 4) : '0K') + '</text>';
      }
      var every = Math.ceil(n / Math.max(Math.floor(iw / 34), 1));
      pts.forEach(function (p, i) {
        var h = ih * p.value / max, x = L + step * i + (step - bw) / 2, y = T + ih - h, r = Math.min(6, bw / 2, h);
        s += '<path class="bar" d="M' + x + ' ' + (T + ih) + 'V' + (y + r) + 'Q' + x + ' ' + y + ' ' + (x + r) + ' ' + y + 'H' + (x + bw - r) + 'Q' + (x + bw) + ' ' + y + ' ' + (x + bw) + ' ' + (y + r) + 'V' + (T + ih) + 'Z"><title>' + esc(p.tip) + '</title></path>';
        if (i % every === 0) s += '<text x="' + (x + bw / 2) + '" y="' + (H - 8) + '" text-anchor="middle">' + esc(p.label) + '</text>';
      });
      el.innerHTML = '<svg width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Monthly sales">' + s + '</svg>';
    });
  }

  /* ---------- Invoice Status: doughnut + percentage legend ---------- */
  function drawDonut(d) {
    var el = $('#c-status'), stats = d.invoiceStatusStats || [], total = stats.reduce(function (a, s) { return a + (Number(s.invoiceCount) || 0); }, 0);
    if (!total) {
      el._draw = null;
      el.innerHTML = '<div class="dk-donut dk-donut-empty"><svg viewBox="0 0 160 160" role="img" aria-label="No invoices yet">' +
        '<circle cx="80" cy="80" r="54" fill="none" stroke="#ECEDEF" stroke-width="24"/>' +
        '<text class="ctr-v" x="80" y="82" text-anchor="middle">0</text>' +
        '<text class="ctr-l" x="80" y="102" text-anchor="middle">Invoices</text></svg>' +
        '<div class="dk-legend"><div><i style="background:#F58220"></i>Paid<b>0%</b></div>' +
        '<div><i style="background:#8A8A8A"></i>Partially Paid<b>0%</b></div>' +
        '<div><i style="background:#FAC08F"></i>Unpaid<b>0%</b></div></div></div>' +
        '<div class="dk-foot"><span>Outstanding</span><b>' + UI.inr(d.totalOutstandingAmount) + '</b></div>';
      return;
    }
    el._draw = null;
    var r = 54, c = 2 * Math.PI * r, off = 0, arcs = '';
    stats.forEach(function (s) {
      var v = Number(s.invoiceCount) || 0; if (!v) return;
      var len = c * v / total, tip = UI.title(s.status) + ': ' + v + ' invoice(s), total ' + UI.inr(s.totalAmount) + ', outstanding ' + UI.inr(s.outstandingAmount);
      arcs += '<circle r="' + r + '" cx="80" cy="80" fill="none" stroke="' + (STATUS_COLOR[s.status] || '#B5B5B5') + '" stroke-width="24" stroke-dasharray="' + len + ' ' + (c - len) + '" stroke-dashoffset="' + (-off) + '" transform="rotate(-90 80 80)"><title>' + esc(tip) + '</title></circle>';
      off += len;
    });
    var legend = stats.map(function (s) {
      var v = Number(s.invoiceCount) || 0, tip = UI.title(s.status) + ': ' + v + ' invoice(s), total ' + UI.inr(s.totalAmount) + ', outstanding ' + UI.inr(s.outstandingAmount);
      return '<div title="' + esc(tip) + '"><i style="background:' + (STATUS_COLOR[s.status] || '#B5B5B5') + '"></i>' + esc(UI.title(s.status)) + '<b>' + Math.round(v / total * 100) + '%</b></div>';
    }).join('');
    el.innerHTML = '<div class="dk-donut"><svg viewBox="0 0 160 160" role="img" aria-label="Invoice payment status">' + arcs +
      '<text class="ctr-v" x="80" y="82" text-anchor="middle">' + UI.num(total) + '</text><text class="ctr-l" x="80" y="102" text-anchor="middle">Invoices</text></svg><div class="dk-legend">' + legend + '</div></div>' +
      '<div class="dk-foot"><span>Outstanding</span><b>' + UI.inr(d.totalOutstandingAmount) + '</b></div>';
  }
})();
