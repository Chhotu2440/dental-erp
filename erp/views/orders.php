<?php
declare(strict_types=1);

$q = trim((string)($_GET['q'] ?? ''));
$selPoStatuses  = get_multi_param('po_status');
$selPoDealers   = get_multi_param('po_dealer');
$selTaskPhases  = get_multi_param('task_phase');
$selTaskStatuses = get_multi_param('task_status');

$poWhere = ['1=1'];
$poParams = [];
if ($q !== '') {
    $poWhere[] = '(po.po_number LIKE ? OR d.name LIKE ? OR po.notes LIKE ?)';
    $like = '%' . $q . '%';
    array_push($poParams, $like, $like, $like);
}
sql_in_filter('po.status', $selPoStatuses, $poWhere, $poParams);
sql_in_filter('po.dealer_id', $selPoDealers, $poWhere, $poParams);

$poStmt = $pdo->prepare("
    SELECT po.*, d.name AS dealer_name, d.city
    FROM purchase_orders po
    JOIN dealers d ON d.id = po.dealer_id
    WHERE " . implode(' AND ', $poWhere) . "
    ORDER BY po.id DESC
");
$poStmt->execute($poParams);
$pos = $poStmt->fetchAll();

$tWhere = ['1=1'];
$tParams = [];
if ($q !== '') {
    $tWhere[] = '(task_code LIKE ? OR action_step LIKE ? OR workstream LIKE ? OR exit_criteria LIKE ?)';
    $like = '%' . $q . '%';
    array_push($tParams, $like, $like, $like, $like);
}
sql_in_filter('phase', $selTaskPhases, $tWhere, $tParams);
sql_in_filter('status', $selTaskStatuses, $tWhere, $tParams);

$tStmt = $pdo->prepare("SELECT * FROM roadmap_tasks WHERE " . implode(' AND ', $tWhere) . " ORDER BY task_code ASC");
$tStmt->execute($tParams);
$tasks = $tStmt->fetchAll();

$metrics = $pdo->query("SELECT * FROM growth_metrics ORDER BY entry_date DESC, id DESC LIMIT 20")->fetchAll();
$allDealers = $pdo->query("SELECT id, name, city, credit_days FROM dealers ORDER BY name ASC")->fetchAll();
$poStatuses = ['Draft', 'Sent', 'Confirmed', 'Received', 'Paid', 'Cancelled'];
$taskStatuses = ['Not Started', 'In Progress', 'Blocked', 'Done'];
$taskPhases = $pdo->query("SELECT DISTINCT phase FROM roadmap_tasks WHERE phase != '' ORDER BY phase ASC")->fetchAll(PDO::FETCH_COLUMN);

$dealerOpts = array_map(fn($d) => ['value' => (string)$d['id'], 'label' => "{$d['name']} ({$d['city']})"], $allDealers);
$dealerLabelMap = [];
foreach ($allDealers as $d) {
    $dealerLabelMap[(string)$d['id']] = $d['name'];
}

$mTotals = $pdo->query("
    SELECT COALESCE(SUM(orders_count),0) AS ord, COALESCE(SUM(gmv_amount),0) AS gmv,
           COALESCE(SUM(cogs_amount),0) AS cogs, COALESCE(SUM(marketing_spend),0) AS mkt
    FROM growth_metrics
")->fetch();
$gm = (float)$mTotals['gmv'] - (float)$mTotals['cogs'];
$roas = (float)$mTotals['mkt'] > 0 ? round((float)$mTotals['gmv'] / (float)$mTotals['mkt'], 2) : 0;
$activeFilters = ($q !== '' ? 1 : 0) + count($selPoStatuses) + count($selPoDealers) + count($selTaskPhases) + count($selTaskStatuses);
?>
<div class="page-head">
  <div>
    <h1 class="page-title">Purchase Orders, Growth Tracker &amp; Stabilization Plan</h1>
    <p class="page-sub">Manage supplier POs, multi-filter POs or stabilization milestones, and log daily sales/marketing performance.</p>
  </div>
</div>

<?= render_mob_filter_toggle('ordersFilterForm', $activeFilters, app_url('orders')) ?>

<form method="get" id="ordersFilterForm" class="filter-bar <?= $activeFilters > 0 ? '' : 'mob-collapsed' ?>">
  <input type="hidden" name="page" value="orders" />
  <input name="q" value="<?= h($q) ?>" placeholder="Search PO #, dealer, notes, milestone..." class="inp" />
  <?= render_multiselect('po_status', 'All PO Statuses', $poStatuses, $selPoStatuses, false) ?>
  <?= render_multiselect('po_dealer', 'All PO Dealers', $dealerOpts, $selPoDealers, true) ?>
  <?= render_multiselect('task_phase', 'All Roadmap Phases', $taskPhases, $selTaskPhases, false) ?>
  <?= render_multiselect('task_status', 'All Task Statuses', $taskStatuses, $selTaskStatuses, false) ?>
  <div class="flex-row filter-actions" style="flex-wrap:nowrap;">
    <button class="btn btn-primary" style="flex:1;">Apply Filters</button>
    <?php if ($activeFilters > 0): ?>
      <a href="<?= app_url('orders') ?>" class="btn btn-light">Reset</a>
    <?php endif; ?>
  </div>
</form>

<?= render_filter_chips('orders', [
    ['key' => 'po_status', 'label' => 'PO Status', 'values' => $selPoStatuses],
    ['key' => 'po_dealer', 'label' => 'Dealer', 'values' => $selPoDealers, 'labels' => $dealerLabelMap],
    ['key' => 'task_phase', 'label' => 'Phase', 'values' => $selTaskPhases],
    ['key' => 'task_status', 'label' => 'Task Status', 'values' => $selTaskStatuses],
], ['q' => $q]) ?>

<div class="card">
  <div class="card-head">
    <h2 class="sec-title">Purchase Orders (<?= count($pos) ?>)</h2>
    <button onclick="document.getElementById('newPoBox').classList.toggle('hidden')" class="btn btn-primary btn-sm">+ New PO</button>
  </div>

  <div id="newPoBox" class="hidden card-pad" style="background:#f8fafc;border-bottom:1px solid #e2e8f0;">
    <form method="post" action="<?= app_url('action') ?>" class="form-grid cols-5">
      <input type="hidden" name="csrf_token" value="<?= h(csrf_token()) ?>" />
      <input type="hidden" name="act" value="create_po" />
      <select name="dealer_id" required class="inp">
        <option value="">-- Dealer --</option>
        <?php foreach ($allDealers as $d): ?><option value="<?= $d['id'] ?>"><?= h($d['name']) ?> (<?= h($d['city']) ?>)</option><?php endforeach; ?>
      </select>
      <input type="date" name="po_date" value="<?= date('Y-m-d') ?>" class="inp" />
      <input type="number" step="0.01" name="total_amount" required placeholder="PO Amount ₹" class="inp" />
      <input name="notes" placeholder="Items / Brand summary" class="inp" />
      <button class="btn btn-primary">Create Draft PO</button>
    </form>
  </div>

  <?php if (empty($pos)): ?>
    <div class="card-pad muted" style="text-align:center;">No matching POs found. Create one above or click "+ Draft PO" from any product's Best-Value comparator!</div>
  <?php else: ?>
    <div class="tbl-wrap">
      <table class="tbl tbl-mob">
        <thead>
          <tr>
            <th>PO #</th>
            <th>Dealer</th>
            <th>Date / Due</th>
            <th class="num">Amount (₹)</th>
            <th>Notes</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          <?php foreach ($pos as $po): ?>
          <tr>
            <td class="mono" style="font-weight:700;"><?= h($po['po_number']) ?></td>
            <td data-label="Dealer"><a href="<?= app_url('dealer', ['id' => $po['dealer_id']]) ?>"><?= h($po['dealer_name']) ?></a> <span class="muted">(<?= h($po['city']) ?>)</span></td>
            <td data-label="Date / Due" class="muted"><?= h($po['po_date']) ?> <?= $po['payment_due_date'] ? '· Due: ' . h($po['payment_due_date']) : '' ?></td>
            <td data-label="Amount" class="num" style="font-weight:700;"><?= inr($po['total_amount'], 2) ?></td>
            <td data-label="Notes" class="muted"><?= h($po['notes']) ?></td>
            <td data-label="Status">
              <form method="post" action="<?= app_url('action') ?>" style="display:inline;">
                <input type="hidden" name="csrf_token" value="<?= h(csrf_token()) ?>" />
                <input type="hidden" name="act" value="update_po_status" />
                <input type="hidden" name="po_id" value="<?= $po['id'] ?>" />
                <select name="status" onchange="this.form.submit()" class="inp" style="width:auto;padding:4px 8px;font-size:12px;">
                  <?php foreach ($poStatuses as $st): ?>
                    <option value="<?= $st ?>" <?= $po['status'] === $st ? 'selected' : '' ?>><?= $st ?></option>
                  <?php endforeach; ?>
                </select>
              </form>
            </td>
          </tr>
          <?php endforeach; ?>
        </tbody>
      </table>
    </div>
  <?php endif; ?>
</div>

<div class="grid-2">
  <div class="card card-pad">
    <div class="flex-row" style="justify-content:space-between;margin-bottom:12px;">
      <h2 class="sec-title">Sales &amp; Marketing Growth Log</h2>
      <div class="muted">GMV: <strong><?= inr($mTotals['gmv']) ?></strong> · GP: <strong><?= inr($gm) ?></strong> · ROAS: <strong><?= $roas ?>x</strong></div>
    </div>
    <form method="post" action="<?= app_url('action') ?>" class="form-grid mb-3" style="background:#f8fafc;padding:12px;border-radius:8px;border:1px solid #e2e8f0;">
      <input type="hidden" name="csrf_token" value="<?= h(csrf_token()) ?>" />
      <input type="hidden" name="act" value="add_growth" />
      <input type="date" name="entry_date" value="<?= date('Y-m-d') ?>" required class="inp" />
      <select name="channel" class="inp">
        <option>Website B2C</option><option>Clinic Bulk</option><option>WhatsApp Reorder</option><option>Institute / College</option><option>Field Sales / RFQ</option><option>Google / Meta Ads</option>
      </select>
      <input type="number" name="orders_count" placeholder="Orders #" class="inp" />
      <input type="number" step="0.01" name="gmv_amount" placeholder="Sales GMV ₹" class="inp" />
      <input type="number" step="0.01" name="cogs_amount" placeholder="COGS ₹" class="inp" />
      <input type="number" step="0.01" name="marketing_spend" placeholder="Mkt Spend ₹" class="inp" />
      <input name="notes" placeholder="Campaign / clinic note" class="inp" />
      <button class="btn btn-primary">+ Log Entry</button>
    </form>
    <div style="max-height:280px;overflow-y:auto;">
      <?php foreach ($metrics as $m): ?>
        <div class="list-item">
          <div>
            <strong><?= h($m['entry_date']) ?> · <?= h($m['channel']) ?></strong>
            <div class="muted"><?= (int)$m['orders_count'] ?> orders <?= $m['notes'] ? '· ' . h($m['notes']) : '' ?></div>
          </div>
          <div style="text-align:right;">
            <strong>GMV <?= inr($m['gmv_amount']) ?></strong>
            <div class="muted">COGS <?= inr($m['cogs_amount']) ?> · Mkt <?= inr($m['marketing_spend']) ?></div>
          </div>
        </div>
      <?php endforeach; ?>
      <?php if (empty($metrics)): ?><p class="muted">Log daily or weekly sales, COGS, and ad spend here.</p><?php endif; ?>
    </div>
  </div>

  <div class="card card-pad">
    <h2 class="sec-title mb-3">Business Stabilization Roadmap (<?= count($tasks) ?> tasks)</h2>
    <div style="max-height:380px;overflow-y:auto;">
      <?php if (empty($tasks)): ?>
        <p class="muted">No roadmap tasks matched the selected filters.</p>
      <?php endif; ?>
      <?php foreach ($tasks as $t): ?>
        <div class="list-item">
          <div>
            <strong>[<?= h($t['task_code']) ?>] <?= h($t['action_step']) ?></strong>
            <div class="muted"><?= h($t['phase']) ?> · <?= h($t['workstream']) ?> · <?= h($t['timeline']) ?> · Exit: <?= h($t['exit_criteria']) ?></div>
          </div>
          <form method="post" action="<?= app_url('action') ?>">
            <input type="hidden" name="csrf_token" value="<?= h(csrf_token()) ?>" />
            <input type="hidden" name="act" value="update_task" />
            <input type="hidden" name="task_id" value="<?= $t['id'] ?>" />
            <select name="status" onchange="this.form.submit()" class="inp" style="width:auto;padding:4px 8px;font-size:12px;">
              <?php foreach ($taskStatuses as $st): ?>
                <option value="<?= $st ?>" <?= $t['status'] === $st ? 'selected' : '' ?>><?= $st ?></option>
              <?php endforeach; ?>
            </select>
          </form>
        </div>
      <?php endforeach; ?>
    </div>
  </div>
</div>
