/* =====================================================================
   charts.js - tiny dependency-free SVG charts (Emerald & Gold theme).
   Charts only render values passed in from API responses.
   ===================================================================== */
(function () {
  'use strict';
  var compact = new Intl.NumberFormat('en-IN', { notation: 'compact', maximumFractionDigits: 1 });
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  function niceMax(v) {
    if (!(v > 0)) return 1;
    var p = Math.pow(10, Math.floor(Math.log10(v))), n = v / p;
    return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p;
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function monthLabel(m) { var x = /^(\d{4})-(\d{2})/.exec(m); return x ? MONTHS[+x[2] - 1] + " '" + x[1].slice(2) : m; }

  var Charts = {
    monthLabel: monthLabel,

    // points: [{label, value, tip}]
    bar: function (el, points, o) {
      o = o || {};
      if (!points.length) { el.innerHTML = '<div class="empty">No data for the selected period</div>'; return; }
      var W = 680, H = 280, L = 56, R = 12, T = 12, B = 34, iw = W - L - R, ih = H - T - B;
      var max = niceMax(Math.max.apply(null, points.map(function (p) { return p.value; })));
      var bw = Math.min(46, iw / points.length * .62), step = iw / points.length, s = '';
      for (var i = 0; i <= 4; i++) {
        var y = T + ih - ih * i / 4;
        s += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y + '" y2="' + y + '" stroke="#E6E8EA"/>' +
          '<text x="' + (L - 8) + '" y="' + (y + 4) + '" text-anchor="end">₹' + compact.format(max * i / 4) + '</text>';
      }
      var every = Math.ceil(points.length / 12);
      points.forEach(function (p, i) {
        var h = ih * p.value / max, x = L + step * i + (step - bw) / 2, y = T + ih - h;
        s += '<rect class="bar" x="' + x + '" y="' + y + '" width="' + bw + '" height="' + Math.max(h, 0) + '" rx="5"><title>' + esc(p.tip || p.label) + '</title></rect>';
        if (points.length <= 8) s += '<text class="val" x="' + (x + bw / 2) + '" y="' + (y - 6) + '" text-anchor="middle">₹' + compact.format(p.value) + '</text>';
        if (i % every === 0) s += '<text x="' + (x + bw / 2) + '" y="' + (H - 12) + '" text-anchor="middle">' + esc(p.label) + '</text>';
      });
      el.innerHTML = '<div class="chart"><svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(o.title || 'Bar chart') + '">' + s + '</svg></div>';
    },

    // slices: [{label, value, color, tip}]
    donut: function (el, slices, o) {
      o = o || {};
      var total = slices.reduce(function (a, s) { return a + s.value; }, 0);
      if (!total) { el.innerHTML = '<div class="empty">No data for the selected period</div>'; return; }
      var r = 70, c = 2 * Math.PI * r, off = 0, arcs = '';
      slices.forEach(function (sl) {
        if (!sl.value) return;
        var len = c * sl.value / total;
        arcs += '<circle r="' + r + '" cx="100" cy="100" fill="none" stroke="' + sl.color + '" stroke-width="28" stroke-dasharray="' + len + ' ' + (c - len) + '" stroke-dashoffset="' + (-off) + '" transform="rotate(-90 100 100)"><title>' + esc(sl.tip || sl.label) + '</title></circle>';
        off += len;
      });
      var legend = slices.map(function (sl) { return '<div><i style="background:' + sl.color + '"></i>' + esc(sl.label) + ' <b style="color:var(--text)">' + sl.value + '</b></div>'; }).join('');
      el.innerHTML = '<div class="donut-wrap"><svg viewBox="0 0 200 200" width="190" height="190" role="img" aria-label="' + esc(o.title || 'Donut chart') + '">' + arcs +
        '<text x="100" y="98" text-anchor="middle" style="font-size:26px;font-weight:700;fill:var(--text)">' + total + '</text>' +
        '<text x="100" y="118" text-anchor="middle" style="font-size:11px">' + esc(o.centerLabel || 'Total') + '</text></svg><div class="legend" style="flex-direction:column;gap:8px">' + legend + '</div></div>';
    },

    // rows: [{label, sub, value, display}]
    hbars: function (el, rows) {
      if (!rows.length) { el.innerHTML = '<div class="empty">No data for the selected period</div>'; return; }
      var max = Math.max.apply(null, rows.map(function (r) { return r.value; })) || 1;
      el.innerHTML = rows.map(function (r) {
        return '<div class="hbar"><div class="hbar-top"><span>' + esc(r.label) + (r.sub ? ' <span class="muted">· ' + esc(r.sub) + '</span>' : '') + '</span><b class="mono">' + esc(r.display) + '</b></div>' +
          '<div class="hbar-track"><div class="hbar-fill" style="width:' + Math.max(r.value / max * 100, 2) + '%"></div></div></div>';
      }).join('');
    }
  };
  window.Charts = Charts;
})();
