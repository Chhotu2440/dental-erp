<?php
declare(strict_types=1);

$q = trim((string)($_GET['q'] ?? ''));
$selCities = get_multi_param('city');
$selStates = get_multi_param('state');
$selStages = get_multi_param('stage');
$selTypes  = get_multi_param('dtype');

$where = ['1=1'];
$params = [];
if ($q !== '') {
    $where[] = '(d.name LIKE ? OR d.hub_city LIKE ? OR d.city LIKE ? OR d.state LIKE ? OR d.brands_handled LIKE ? OR d.categories_handled LIKE ? OR d.phone LIKE ?)';
    $like = '%' . $q . '%';
    array_push($params, $like, $like, $like, $like, $like, $like, $like);
}
sql_in_filter('d.city', $selCities, $where, $params);
sql_in_filter('d.state', $selStates, $where, $params);
sql_in_filter('d.deal_stage', $selStages, $where, $params);
sql_in_filter('d.dealer_type', $selTypes, $where, $params);

$stmt = $pdo->prepare("
    SELECT d.*,
      (SELECT COUNT(*) FROM dealer_quotes dq WHERE dq.dealer_id = d.id) AS quote_cnt,
      (SELECT COUNT(*) FROM dealer_brand_terms dbt WHERE dbt.dealer_id = d.id) AS term_cnt
    FROM dealers d
    WHERE " . implode(' AND ', $where) . "
    ORDER BY
      CASE WHEN d.city IN ('New Delhi','Gurugram','Noida','Faridabad','Ghaziabad') THEN 0 ELSE 1 END,
      CASE d.deal_stage WHEN 'Active Supplier' THEN 1 WHEN 'Negotiating' THEN 2 WHEN 'Quote Requested' THEN 3 WHEN 'Contacted' THEN 4 WHEN 'Prospected' THEN 5 ELSE 6 END,
      d.reliability_rating DESC, d.name ASC
");
$stmt->execute($params);
$dealers = $stmt->fetchAll();

$totalDealers = (int)$pdo->query("SELECT COUNT(*) FROM dealers")->fetchColumn();
$cities = $pdo->query("SELECT city, COUNT(*) AS c FROM dealers WHERE city != '' GROUP BY city ORDER BY c DESC, city ASC")->fetchAll();
$states = $pdo->query("SELECT state, COUNT(*) AS c FROM dealers WHERE state != '' GROUP BY state ORDER BY c DESC, state ASC")->fetchAll();
$dtypes = $pdo->query("SELECT dealer_type, COUNT(*) AS c FROM dealers WHERE dealer_type != '' GROUP BY dealer_type ORDER BY c DESC, dealer_type ASC")->fetchAll();
$stages = ['Prospected', 'Contacted', 'Quote Requested', 'Negotiating', 'Active Supplier', 'Paused'];

$cityOpts  = array_map(fn($c) => ['value' => $c['city'], 'label' => "{$c['city']} ({$c['c']})"], $cities);
$stateOpts = array_map(fn($s) => ['value' => $s['state'], 'label' => "{$s['state']} ({$s['c']})"], $states);
$typeOpts  = array_map(fn($t) => ['value' => $t['dealer_type'], 'label' => "{$t['dealer_type']} ({$t['c']})"], $dtypes);
$activeFilters = ($q !== '' ? 1 : 0) + count($selCities) + count($selStates) + count($selStages) + count($selTypes);
?>
<div class="page-head">
  <div>
    <h1 class="page-title">Pan-India Dealers CRM &amp; Outreach Tracker</h1>
    <p class="page-sub">Showing <?= count($dealers) ?> of <?= $totalDealers ?> verified dealers across <?= count($cities) ?> Indian cities (Delhi NCR prioritized first). Multi-select cities, states, stages, or types below.</p>
  </div>
  <button onclick="document.getElementById('addDealerModal').classList.toggle('hidden')" class="btn btn-primary">
    + Add New Dealer
  </button>
</div>

<div id="addDealerModal" class="hidden card card-pad">
  <h2 class="sec-title mb-3">Add New Dealer / Brand Distributor</h2>
  <form method="post" action="<?= app_url('action') ?>" class="form-grid cols-4">
    <input type="hidden" name="csrf_token" value="<?= h(csrf_token()) ?>" />
    <input type="hidden" name="act" value="add_dealer" />
    <input name="name" required placeholder="Dealer / Company Name *" class="inp" />
    <input name="city" required placeholder="City * (e.g., New Delhi, Mumbai)" class="inp" />
    <input name="state" placeholder="State (e.g., Delhi, Maharashtra)" class="inp" />
    <input name="hub_city" placeholder="Area / Hub (e.g., Daryaganj, Princess St)" class="inp" />
    <input name="dealer_type" placeholder="Type (Wholesaler / Direct Brand)" class="inp" />
    <input name="contact_person" placeholder="Contact Person" class="inp" />
    <input name="phone" placeholder="Phone / WhatsApp" class="inp" />
    <input name="email" placeholder="Email" class="inp" />
    <input name="gstin" placeholder="GSTIN" class="inp" />
    <select name="deal_stage" class="inp">
      <?php foreach ($stages as $st): ?><option value="<?= h($st) ?>"><?= h($st) ?></option><?php endforeach; ?>
    </select>
    <input type="number" name="credit_days" value="15" placeholder="Credit Days" class="inp" />
    <input type="number" name="min_order_value" value="5000" placeholder="Min Order Value ₹" class="inp" />
    <input name="brands_handled" placeholder="Brands (e.g., Mani, GDC, 3M ESPE)" class="inp col-span-2" />
    <input name="categories_handled" placeholder="Categories (e.g., Endodontics, Restorative)" class="inp col-span-2" />
    <input name="address" placeholder="Full Street Address" class="inp col-span-2" />
    <input name="notes" placeholder="Notes" class="inp" />
    <button class="btn btn-primary">Save Dealer</button>
  </form>
</div>

<?= render_mob_filter_toggle('dealersFilterForm', $activeFilters, app_url('dealers')) ?>

<form method="get" id="dealersFilterForm" class="filter-bar <?= $activeFilters > 0 ? '' : 'mob-collapsed' ?>">
  <input type="hidden" name="page" value="dealers" />
  <input name="q" value="<?= h($q) ?>" placeholder="Search dealer, brand, category, phone..." class="inp" />
  <?= render_multiselect('city', 'All Cities (' . count($cities) . ')', $cityOpts, $selCities, true) ?>
  <?= render_multiselect('state', 'All States (' . count($states) . ')', $stateOpts, $selStates, true) ?>
  <?= render_multiselect('stage', 'All Stages', $stages, $selStages, false) ?>
  <?= render_multiselect('dtype', 'All Dealer Types', $typeOpts, $selTypes, true) ?>
  <div class="flex-row filter-actions" style="flex-wrap:nowrap;">
    <button class="btn btn-primary" style="flex:1;">Apply Filters</button>
    <?php if ($activeFilters > 0): ?>
      <a href="<?= app_url('dealers') ?>" class="btn btn-light">Reset</a>
    <?php endif; ?>
  </div>
</form>

<?= render_filter_chips('dealers', [
    ['key' => 'city', 'label' => 'City', 'values' => $selCities],
    ['key' => 'state', 'label' => 'State', 'values' => $selStates],
    ['key' => 'stage', 'label' => 'Stage', 'values' => $selStages],
    ['key' => 'dtype', 'label' => 'Type', 'values' => $selTypes],
], ['q' => $q]) ?>

<div class="card">
  <div class="tbl-wrap">
    <table class="tbl tbl-mob">
      <thead>
        <tr>
          <th>Dealer &amp; Type</th>
          <th>City / State</th>
          <th>Contact</th>
          <th>Brands &amp; Categories</th>
          <th>Terms</th>
          <th>Stage &amp; Follow-up</th>
          <th class="num">Actions</th>
        </tr>
      </thead>
      <tbody>
        <?php if (empty($dealers)): ?>
          <tr><td colspan="7" class="muted tbl-empty">No dealers matched the selected filters.</td></tr>
        <?php endif; ?>
        <?php foreach ($dealers as $d):
          $wa = wa_link($d['phone'], "Hello {$d['name']}, we are a dental procurement desk looking for wholesale rates & price catalogue for {$d['brands_handled']}. Please share your latest rate sheet.");
          $badgeClass = match ($d['deal_stage']) {
            'Active Supplier' => 'badge-green',
            'Negotiating', 'Quote Requested' => 'badge-blue',
            'Contacted' => 'badge-amber',
            'Paused' => 'badge-red',
            default => '',
          };
        ?>
        <tr>
          <td>
            <a href="<?= app_url('dealer', ['id' => $d['id']]) ?>" style="font-weight:600;color:#0f172a;display:block;"><?= h($d['name']) ?></a>
            <div class="muted"><?= h($d['dealer_type']) ?></div>
          </td>
          <td data-label="Location">
            <div><span style="font-weight:600;"><?= h($d['city'] ?: '-') ?></span><?= $d['state'] ? ', ' . h($d['state']) : '' ?></div>
            <?php if ($d['hub_city']): ?><div class="muted"><?= h($d['hub_city']) ?></div><?php endif; ?>
          </td>
          <td data-label="Contact">
            <div>
              <div style="font-weight:600;"><?= h($d['phone'] ?: $d['alt_phone'] ?: '-') ?></div>
              <?php if ($d['email']): ?><div class="muted"><?= h($d['email']) ?></div><?php endif; ?>
            </div>
          </td>
          <td data-label="Brands" style="max-width:260px;">
            <div>
              <div style="font-weight:500;"><?= h($d['brands_handled'] ?: '-') ?></div>
              <div class="muted"><?= h($d['categories_handled']) ?></div>
            </div>
          </td>
          <td data-label="Terms" class="muted">
            <div>
              <div>Credit: <?= (int)$d['credit_days'] ?>d · <?= (float)$d['reliability_rating'] ?>★</div>
              <div class="text-sky"><?= (int)$d['term_cnt'] ?> brand terms · <?= (int)$d['quote_cnt'] ?> quotes</div>
            </div>
          </td>
          <td data-label="Stage">
            <div>
              <span class="badge <?= $badgeClass ?>"><?= h($d['deal_stage']) ?></span>
              <?php if ($d['next_followup_date']): ?>
                <div class="muted mt-1">Due: <?= h($d['next_followup_date']) ?></div>
              <?php endif; ?>
            </div>
          </td>
          <td class="num mob-actions" style="white-space:nowrap;">
            <?php if ($wa): ?><a href="<?= h($wa) ?>" target="_blank" class="btn btn-wa btn-sm">WhatsApp</a><?php endif; ?>
            <a href="<?= app_url('dealer', ['id' => $d['id']]) ?>" class="btn btn-primary btn-sm">Manage</a>
          </td>
        </tr>
        <?php endforeach; ?>
      </tbody>
    </table>
  </div>
</div>
