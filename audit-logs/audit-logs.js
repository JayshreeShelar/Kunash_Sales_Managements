/* Audit Logs page (ADMIN). API: GET /api/admin/audit-logs?page&size  (the backend offers paging only, no filters). */
(function () {
  'use strict';
  var $ = UI.$, page = 0;

  Shell.ready.then(function () {
    $('#refresh').innerHTML = UI.icon('refresh') + ' Refresh';
    $('#refresh').onclick = function (e) { UI.busy(e.currentTarget, load); };
    $('#size').onchange = function () { page = 0; load(); };
    ['#f-action','#f-entity','#f-from','#f-to'].forEach(function (id) { $(id).onchange = function () { page = 0; load(); }; });
    $('#f-search').addEventListener('input', UI.debounce(function () { page = 0; load(); }, 300));
    load();
  });

  async function load() {
    var tb = $('#tbody'); tb.innerHTML = UI.loadingRow(6);
    try {
      var d = UI.normPage(await Api.auditLogs.list({ page: page, size: $('#size').value, search: $('#f-search').value.trim(), action: $('#f-action').value, entityType: $('#f-entity').value, fromDate: $('#f-from').value, toDate: $('#f-to').value }));
      tb.innerHTML = d.content.length ? d.content.map(function (l) {
        return '<tr><td class="nowrap">' + UI.dateTime(l.createdAt) + '</td><td>' + UI.badge(l.action) + '</td><td>' + UI.badge(l.entityType) + '</td><td class="mono">' + (UI.esc(l.referenceNumber) || '—') +
          '</td><td>' + UI.esc(l.description) + '</td><td>' + UI.esc(l.performedBy) + '</td></tr>';
      }).join('') : UI.emptyRow(6, 'No audit entries yet');
      UI.pager($('#pager'), d, function (p) { page = p; load(); });
    } catch (e) { tb.innerHTML = UI.errorRow(6, e.message); }
  }
})();
