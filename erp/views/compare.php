<?php
declare(strict_types=1);

$rankBy = ($_GET['rank'] ?? 'value') === 'cost' ? 'cost' : 'value';
$q = trim((string)($_GET['q'] ?? ''));
$selBrands  = get_multi_param('brand');
$selCats    = get_multi_param('cat');
$selDealers = get_multi_param('dealer');

$qWhere = ['1=1'];
$qParams = [];
if ($q !== '') {
    $qWhere[] = '(p.name LIKE ? OR p.sku LIKE ? OR p.brand_name LIKE ?)';
    $like = '%' . $q . '%';
    array_push($qParams, $like, $like, $like);
}
sql_in_filter('p.brand_name', $selBrands, $qWhere, $qParams);
sql_in_filter('p.l1_category', $selCats, $qWhere, $qParams);
if (!empty($selDealers)) {
    $ph = implode(',', array_fill(0, count($selDealers), '?'));
    $qWhere[] = "EXISTS (SELECT 1 FROM dealer_quotes dq WHERE dq.product_id = p.product_id AND dq.dealer_id IN ({$ph}))";
    array_push($qParams, ...$selDealers);
}

$qStmt = $pdo->prepare("
    SELECT DISTINCT p.*
    FROM products p
    JOIN dealer_quotes q ON q.product_id = p.product_id
    WHERE " . implode(' AND ', $qWhere) . "
    ORDER BY p.brand_name ASC, p.name ASC
    LIMIT 200
");
$qStmt->execute($qParams);
$quotedProducts = $qStmt->fetchAll();

$tWhere = ['1=1'];
$tParams = [];
if ($q !== '') {
    $tWhere[] = '(t.brand_name LIKE ? OR t.category_l1 LIKE ? OR d.name LIKE ? OR t.notes LIKE ?)';
    $like = '%' . $q . '%';
    array_push($tParams, $like, $like, $like, $like);
}
sql_in_filter('t.brand_name', $selBrands, $tWhere, $tParams);
sql_in_filter('t.category_l1', $selCats, $tWhere, $tParams);
sql_in_filter('t.dealer_id', $selDealers, $tWhere, $tParams);

$tStmt = $pdo->prepare("
    SELECT t.*, d.name AS dealer_name, d.city, d.hub_city
    FROM dealer_brand_terms t
    JOIN dealers d ON d.id = t.dealer_id
    WHERE " . implode(' AND ', $tWhere) . "
    ORDER BY t.brand_name ASC, t.category_l1 ASC, t.discount_off_mrp_pct DESC
");
$tStmt->execute($tParams);
$brandTerms = $tStmt->fetchAll();

$brandList = $pdo->query("
    SELECT DISTINCT brand_name FROM (
        SELECT p.brand_name FROM products p JOIN dealer_quotes q ON q.product_id = p.product_id WHERE p.brand_name != ''
        UNION
        SELECT brand_name FROM dealer_brand_terms WHERE brand_name != ''
    ) ORDER BY brand_name ASC
")->fetchAll(PDO::FETCH_COLUMN);

$catList = $pdo->query("
    SELECT DISTINCT cat FROM (
        SELECT p.l1_category AS cat FROM products p JOIN dealer_quotes q ON q.product_id = p.product_id WHERE p.l1_category != ''
        UNION
        SELECT category_l1 AS cat FROM dealer_brand_terms WHERE category_l1 != ''
    ) ORDER BY cat ASC
")->fetchAll(PDO::FETCH_COLUMN);

$dealerRows = $pdo->query("
    SELECT DISTINCT d.id, d.name, d.city
    FROM dealers d
    WHERE d.id IN (SELECT dealer_id FROM dealer_quotes UNION SELECT dealer_id FROM dealer_brand_terms)
    ORDER BY d.name ASC
")->fetchAll();
$dealerOpts = array_map(fn($d) => ['value' => (string)$d['id'], 'label' => "{$d['name']} ({$d['city']})"], $dealerRows);
$dealerLabelMap = [];
foreach ($dealerRows as $d) {
    $dealerLabelMap[(string)$d['id']] = $d['name'];
}
$activeFilters = ($q !== '' ? 1 : 0) + count($selBrands) + count($selCats) + count($selDealers);
?>
<div class="page-head">
  <div>
    <h1 class="page-title">Best Value Matrix (L1 Supplier Comparator)</h1>
    <p class="page-sub">Compare multi-dealer quotes side-by-side and multi-filter by brands, categories, or dealers to see who wins #1 Best Value.</p>
  </div>
  <div class="flex-row">
    <a href="<?= app_url('compare', array_merge($_GET, ['rank' => 'value'])) ?>" class="btn btn-sm <?= $rankBy === 'value' ? 'btn-primary' : 'btn-light' ?>">Rank by Value Score</a>
    <a href="<?= app_url('compare', array_merge($_GET, ['rank' => 'cost'])) ?>" class="btn btn-sm <?= $rankBy === 'cost' ? 'btn-primary' : 'btn-light' ?>">Rank by Lowest Cost (L1)</a>
  </div>
</div>

<?= render_mob_filter_toggle('compareFilterForm', $activeFilters, app_url('compare', ['rank' => $rankBy])) ?>

<form method="get" id="compareFilterForm" class="filter-bar <?= $activeFilters > 0 ? '' : 'mob-collapsed' ?>">
  <input type="hidden" name="page" value="compare" />
  <input type="hidden" name="rank" value="<?= h($rankBy) ?>" />
  <input name="q" value="<?= h($q) ?>" placeholder="Search SKU, brand, dealer..." class="inp col-span-2" />
  <?= render_multiselect('brand', 'All Brands (' . count($brandList) . ')', $brandList, $selBrands, true) ?>
  <?= render_multiselect('cat', 'All Categories (' . count($catList) . ')', $catList, $selCats, true) ?>
  <?= render_multiselect('dealer', 'All Quoted Dealers (' . count($dealerOpts) . ')', $dealerOpts, $selDealers, true) ?>
  <div class="flex-row filter-actions" style="flex-wrap:nowrap;">
    <button class="btn btn-primary" style="flex:1;">Apply Filters</button>
    <?php if ($activeFilters > 0): ?>
      <a href="<?= app_url('compare', ['rank' => $rankBy]) ?>" class="btn btn-light">Reset</a>
    <?php endif; ?>
  </div>
</form>

<?= render_filter_chips('compare', [
    ['key' => 'brand', 'label' => 'Brand', 'values' => $selBrands],
    ['key' => 'cat', 'label' => 'Category', 'values' => $selCats],
    ['key' => 'dealer', 'label' => 'Dealer', 'values' => $selDealers, 'labels' => $dealerLabelMap],
], ['q' => $q, 'rank' => $rankBy]) ?>

<div class="card">
  <div class="card-head">
    <h2 class="sec-title">Quoted SKUs — #1 Best Value vs Runner-up (<?= count($quotedProducts) ?>)</h2>
    <a href="<?= app_url('import') ?>" class="muted text-sky">Bulk Upload Quotes (CSV) →</a>
  </div>
  <?php if (empty($quotedProducts)): ?>
    <div class="card-pad muted" style="text-align:center;">
      No matching SKU quotes found. Adjust filters, open any SKU under <a href="<?= app_url('products') ?>">Best Value &amp; SKUs</a>, or upload a CSV under <a href="<?= app_url('import') ?>">Import / Export CSV</a>.
    </div>
  <?php else: ?>
    <div class="tbl-wrap">
      <table class="tbl tbl-mob">
        <thead>
          <tr>
            <th>SKU / Product</th>
            <th class="num">Dentalkart</th>
            <th>#1 Best Value Dealer</th>
            <th class="num">L1 Landed</th>
            <th class="num">Margin %</th>
            <th>#2 Runner-Up</th>
            <th class="num">Offers</th>
          </tr>
        </thead>
        <tbody>
          <?php foreach ($quotedProducts as $p):
            $offers = get_best_value_offers($pdo, $p, $rankBy);
            $valid = array_values(array_filter($offers, fn($x) => $x['landed_cost'] !== null));
            $l1 = $valid[0] ?? null;
            $l2 = $valid[1] ?? null;
          ?>
          <tr>
            <td>
              <a href="<?= app_url('product', ['id' => $p['product_id'], 'rank' => $rankBy]) ?>" style="font-weight:600;color:#0f172a;"><?= h($p['name']) ?></a>
              <div class="muted"><?= h($p['sku']) ?> · <?= h($p['brand_name']) ?></div>
            </td>
            <td data-label="Dentalkart" class="num"><?= inr($p['selling_price']) ?></td>
            <td data-label="#1 Dealer">
              <div>
                <?php if ($l1): ?>
                  <span class="text-green"><?= h($l1['dealer_name']) ?></span>
                  <div class="muted"><?= h($l1['hub_city']) ?> · Credit <?= $l1['credit_days'] ?>d</div>
                <?php else: ?>-<?php endif; ?>
              </div>
            </td>
            <td data-label="L1 Landed" class="num" style="font-weight:700;"><?= $l1 ? inr($l1['landed_cost'], 2) : '-' ?></td>
            <td data-label="Margin" class="num <?= ($l1 && $l1['margin_pct'] >= 15) ? 'text-green' : 'text-amber' ?>">
              <?= $l1 ? $l1['margin_pct'] . '%' : '-' ?>
            </td>
            <td data-label="#2 Runner-Up" class="muted"><?= $l2 ? h($l2['dealer_name']) . ' (' . inr($l2['landed_cost'], 2) . ')' : 'Only 1 quote' ?></td>
            <td class="num mob-actions"><a href="<?= app_url('product', ['id' => $p['product_id'], 'rank' => $rankBy]) ?>" class="btn btn-light btn-sm"><?= count($valid) ?> offers →</a></td>
          </tr>
          <?php endforeach; ?>
        </tbody>
      </table>
    </div>
  <?php endif; ?>
</div>

<div class="card">
  <div class="card-head">
    <h2 class="sec-title">Brand &amp; Category Dealer Agreements</h2>
    <span class="muted"><?= count($brandTerms) ?> dealer-brand/category links</span>
  </div>
  <div class="tbl-wrap">
    <table class="tbl tbl-mob">
      <thead>
        <tr>
          <th>Brand</th>
          <th>Category</th>
          <th>Dealer</th>
          <th>City</th>
          <th class="num">Discount off MRP %</th>
          <th class="num">Credit</th>
          <th>Status</th>
          <th>Notes</th>
        </tr>
      </thead>
      <tbody>
        <?php if (empty($brandTerms)): ?>
          <tr><td colspan="8" class="muted tbl-empty">No brand/category agreements matched the selected filters.</td></tr>
        <?php endif; ?>
        <?php foreach ($brandTerms as $t): ?>
        <tr>
          <td style="font-weight:600;">
            <?= $t['brand_name'] ? '<a href="' . app_url('products', ['brand' => [$t['brand_name']]]) . '">' . h($t['brand_name']) . '</a>' : '-' ?>
          </td>
          <td data-label="Category" class="muted"><?= h($t['category_l1'] ?: '-') ?></td>
          <td data-label="Dealer"><a href="<?= app_url('dealer', ['id' => $t['dealer_id']]) ?>" style="font-weight:600;color:#0f172a;"><?= h($t['dealer_name']) ?></a></td>
          <td data-label="City" class="muted"><?= h($t['city'] ?: $t['hub_city']) ?></td>
          <td data-label="Off MRP %" class="num <?= (float)$t['discount_off_mrp_pct'] > 0 ? 'text-green' : 'muted' ?>">
            <?= (float)$t['discount_off_mrp_pct'] > 0 ? (float)$t['discount_off_mrp_pct'] . '%' : 'Pending' ?>
          </td>
          <td data-label="Credit" class="num"><?= (int)$t['credit_days'] ?>d</td>
          <td data-label="Status"><span class="badge"><?= h($t['status']) ?></span></td>
          <td data-label="Notes" class="muted"><?= h($t['notes']) ?></td>
        </tr>
        <?php endforeach; ?>
      </tbody>
    </table>
  </div>
</div>
