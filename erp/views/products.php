<?php
declare(strict_types=1);

$q = trim((string)($_GET['q'] ?? ''));
$selCats   = get_multi_param('cat');
$selBrands = get_multi_param('brand');
$selTypes  = get_multi_param('btype');
$selStatus = get_multi_param('qstatus');
$pg = max(1, (int)($_GET['pg'] ?? 1));
$perPage = 30;
$offset = ($pg - 1) * $perPage;

$where = ['1=1'];
$params = [];
if ($q !== '') {
    $where[] = '(p.name LIKE ? OR p.sku LIKE ? OR p.brand_name LIKE ? OR p.product_group LIKE ?)';
    $like = '%' . $q . '%';
    array_push($params, $like, $like, $like, $like);
}
sql_in_filter('p.l1_category', $selCats, $where, $params);
sql_in_filter('p.brand_name', $selBrands, $where, $params);

if (!empty($selTypes)) {
    $typeOr = [];
    if (in_array('tradeable', $selTypes, true)) {
        $typeOr[] = 'p.is_inhouse = 0';
    }
    if (in_array('own', $selTypes, true)) {
        $typeOr[] = 'p.is_inhouse = 1';
    }
    if ($typeOr) {
        $where[] = '(' . implode(' OR ', $typeOr) . ')';
    }
}
if (!empty($selStatus)) {
    $stOr = [];
    if (in_array('quoted', $selStatus, true)) {
        $stOr[] = 'EXISTS (SELECT 1 FROM dealer_quotes dq WHERE dq.product_id = p.product_id)';
    }
    if (in_array('mapped', $selStatus, true)) {
        $stOr[] = 'EXISTS (SELECT 1 FROM dealer_brand_terms t WHERE LOWER(t.brand_name) = LOWER(p.brand_name) OR LOWER(t.category_l1) = LOWER(p.l1_category))';
    }
    if (in_array('anchor', $selStatus, true)) {
        $stOr[] = 'p.is_anchor = 1';
    }
    if (in_array('oem_top100', $selStatus, true)) {
        $stOr[] = 'p.is_oem_target = 1';
    }
    if ($stOr) {
        $where[] = '(' . implode(' OR ', $stOr) . ')';
    }
}

$whereSql = implode(' AND ', $where);
$cntStmt = $pdo->prepare("SELECT COUNT(*) FROM products p WHERE {$whereSql}");
$cntStmt->execute($params);
$totalMatches = (int)$cntStmt->fetchColumn();
$totalPages = max(1, (int)ceil($totalMatches / $perPage));

$sql = "
    SELECT p.*,
      (SELECT COUNT(*) FROM dealer_quotes dq WHERE dq.product_id = p.product_id) AS quote_cnt,
      (SELECT MIN(dq.landed_cost) FROM dealer_quotes dq WHERE dq.product_id = p.product_id) AS min_landed,
      (SELECT d.name FROM dealer_quotes dq JOIN dealers d ON d.id = dq.dealer_id WHERE dq.product_id = p.product_id ORDER BY dq.landed_cost ASC LIMIT 1) AS l1_dealer,
      (SELECT COUNT(DISTINCT t.dealer_id) FROM dealer_brand_terms t WHERE (LOWER(t.brand_name)=LOWER(p.brand_name) AND p.brand_name!='') OR (LOWER(t.category_l1)=LOWER(p.l1_category) AND p.l1_category!='')) AS mapped_dealers
    FROM products p
    WHERE {$whereSql}
    ORDER BY quote_cnt DESC, p.is_in_stock DESC, p.product_id ASC
    LIMIT {$perPage} OFFSET {$offset}
";
$stmt = $pdo->prepare($sql);
$stmt->execute($params);
$items = $stmt->fetchAll();

$cats = $pdo->query("SELECT l1_category, COUNT(*) AS c FROM products WHERE l1_category != '' GROUP BY l1_category ORDER BY c DESC")->fetchAll();
$brands = $pdo->query("SELECT brand_name, sku_count FROM brands ORDER BY sku_count DESC")->fetchAll();

$catOpts = array_map(fn($c) => ['value' => $c['l1_category'], 'label' => "{$c['l1_category']} ({$c['c']})"], $cats);
$brandOpts = array_map(fn($b) => ['value' => $b['brand_name'], 'label' => "{$b['brand_name']} ({$b['sku_count']})"], $brands);
$typeOpts = [
    ['value' => 'tradeable', 'label' => 'Tradeable (MNC / Domestic)'],
    ['value' => 'own', 'label' => 'Competitor Own-Brand (OEM)'],
];
$statusOpts = [
    ['value' => 'anchor', 'label' => 'Anchor 1,500 Fast-Moving'],
    ['value' => 'oem_top100', 'label' => 'Own-Brand OEM Top 100'],
    ['value' => 'quoted', 'label' => 'Has SKU Quotes'],
    ['value' => 'mapped', 'label' => 'Has Brand Dealers'],
];
$activeFilters = ($q !== '' ? 1 : 0) + count($selCats) + count($selBrands) + count($selTypes) + count($selStatus);
?>
<div class="page-head">
  <div>
    <h1 class="page-title">Product Library &amp; Best-Value Sourcing Finder</h1>
    <p class="page-sub">Search across <?= number_format($totalMatches) ?> matching SKUs, multi-select categories or any of <?= count($brands) ?> brands, and find your L1 supplier.</p>
  </div>
  <div class="flex-row">
    <a href="<?= app_url('products', ['qstatus' => ['anchor']]) ?>" class="btn btn-light btn-sm">Anchor 1,500 SKUs</a>
    <a href="<?= app_url('products', ['qstatus' => ['oem_top100']]) ?>" class="btn btn-light btn-sm">OEM Top 100 (P3-01)</a>
    <a href="<?= app_url('export_anchor_rfq') ?>" class="btn btn-primary btn-sm">Export Anchor RFQ ↓</a>
    <a href="<?= app_url('export_oem_top100') ?>" class="btn btn-primary btn-sm">Export OEM Top 100 ↓</a>
  </div>
</div>

<?= render_mob_filter_toggle('productsFilterForm', $activeFilters, app_url('products')) ?>

<form method="get" id="productsFilterForm" class="filter-bar <?= $activeFilters > 0 ? '' : 'mob-collapsed' ?>">
  <input type="hidden" name="page" value="products" />
  <input name="q" value="<?= h($q) ?>" placeholder="Search name, SKU, brand..." class="inp" />
  <?= render_multiselect('cat', 'All Categories (' . count($cats) . ')', $catOpts, $selCats, true) ?>
  <?= render_multiselect('brand', 'All Brands (' . count($brands) . ')', $brandOpts, $selBrands, true) ?>
  <?= render_multiselect('btype', 'All Brand Types', $typeOpts, $selTypes, false) ?>
  <?= render_multiselect('qstatus', 'All Quote Status', $statusOpts, $selStatus, false) ?>
  <div class="flex-row filter-actions" style="flex-wrap:nowrap;">
    <button class="btn btn-primary" style="flex:1;">Apply Filters</button>
    <?php if ($activeFilters > 0): ?>
      <a href="<?= app_url('products') ?>" class="btn btn-light">Reset</a>
    <?php endif; ?>
  </div>
</form>

<?= render_filter_chips('products', [
    ['key' => 'cat', 'label' => 'Category', 'values' => $selCats],
    ['key' => 'brand', 'label' => 'Brand', 'values' => $selBrands],
    ['key' => 'btype', 'label' => 'Type', 'values' => $selTypes, 'labels' => ['tradeable' => 'Tradeable', 'own' => 'OEM Own-Brand']],
    ['key' => 'qstatus', 'label' => 'Status', 'values' => $selStatus, 'labels' => ['anchor' => 'Anchor 1,500 SKUs', 'oem_top100' => 'Own-Brand OEM Top 100', 'quoted' => 'Has SKU Quotes', 'mapped' => 'Has Brand Dealers']],
], ['q' => $q]) ?>

<div class="card">
  <div class="tbl-wrap">
    <table class="tbl tbl-mob">
      <thead>
        <tr>
          <th>SKU / Product</th>
          <th>Category / Brand</th>
          <th class="num">MRP</th>
          <th class="num">Dentalkart</th>
          <th class="num">Best Landed (L1)</th>
          <th class="num">Est. Margin</th>
          <th>Dealer Coverage</th>
          <th class="num">Action</th>
        </tr>
      </thead>
      <tbody>
        <?php if (empty($items)): ?>
          <tr><td colspan="8" class="muted tbl-empty">No products matched the selected filters.</td></tr>
        <?php endif; ?>
        <?php foreach ($items as $p):
          $minLanded = $p['min_landed'] !== null ? (float)$p['min_landed'] : null;
          $m = $minLanded !== null ? compute_margin_metrics((float)$p['selling_price'], (float)($p['gst_pct'] ?: 5), $minLanded) : null;
        ?>
        <tr>
          <td style="max-width:340px;">
            <a href="<?= app_url('product', ['id' => $p['product_id']]) ?>" style="font-weight:600;color:#0f172a;display:block;"><?= h($p['name']) ?></a>
            <div class="muted">
              <span class="mono"><?= h($p['sku']) ?></span> · GST <?= (float)$p['gst_pct'] ?>%
              <?php if ((int)($p['is_anchor'] ?? 0) === 1): ?>
                <span class="badge badge-green">Anchor 1500</span>
              <?php endif; ?>
              <?php if ((int)($p['is_oem_target'] ?? 0) === 1): ?>
                <span class="badge badge-sky">OEM Top 100</span>
              <?php endif; ?>
              <?php if ((int)$p['is_inhouse'] === 1): ?>
                <span class="badge badge-amber">OEM Equiv</span>
              <?php endif; ?>
            </div>
          </td>
          <td data-label="Brand / Cat">
            <div>
              <div style="font-weight:600;"><?= h($p['brand_name'] ?: '-') ?></div>
              <div class="muted"><?= h($p['l1_category']) ?></div>
            </div>
          </td>
          <td data-label="MRP" class="num muted"><?= inr($p['mrp']) ?></td>
          <td data-label="Dentalkart" class="num" style="font-weight:600;"><?= inr($p['selling_price']) ?></td>
          <td data-label="Best L1" class="num">
            <div>
              <?php if ($minLanded !== null): ?>
                <span class="text-sky"><?= inr($minLanded, 2) ?></span>
                <?php if ($p['l1_dealer']): ?><div class="muted"><?= h($p['l1_dealer']) ?></div><?php endif; ?>
              <?php else: ?>
                <span class="muted">No quote</span>
              <?php endif; ?>
            </div>
          </td>
          <td data-label="Margin" class="num">
            <div>
              <?php if ($m): ?>
                <span class="<?= $m['margin_pct'] >= 15 ? 'text-green' : ($m['margin_pct'] > 0 ? 'text-amber' : 'text-red') ?>"><?= $m['margin_pct'] ?>%</span>
                <div class="muted"><?= inr($m['margin_rs']) ?></div>
              <?php else: ?>
                <span class="muted">-</span>
              <?php endif; ?>
            </div>
          </td>
          <td data-label="Coverage">
            <div>
              <span class="badge"><?= (int)$p['quote_cnt'] ?> SKU quotes</span>
              <?php if ((int)$p['mapped_dealers'] > 0): ?>
                <div class="muted text-sky mt-1"><?= (int)$p['mapped_dealers'] ?> brand/cat dealers</div>
              <?php endif; ?>
            </div>
          </td>
          <td class="num mob-actions">
            <a href="<?= app_url('product', ['id' => $p['product_id']]) ?>" class="btn btn-primary btn-sm">Compare / Quote</a>
          </td>
        </tr>
        <?php endforeach; ?>
      </tbody>
    </table>
  </div>

  <div class="card-head" style="background:#f8fafc;border-top:1px solid #e2e8f0;border-bottom:none;">
    <div class="muted">Page <?= $pg ?> of <?= $totalPages ?> (<?= number_format($totalMatches) ?> SKUs)</div>
    <div class="flex-row">
      <?php if ($pg > 1): ?>
        <a href="<?= app_url('products', array_merge($_GET, ['pg' => $pg - 1])) ?>" class="btn btn-light btn-sm">← Prev</a>
      <?php endif; ?>
      <?php if ($pg < $totalPages): ?>
        <a href="<?= app_url('products', array_merge($_GET, ['pg' => $pg + 1])) ?>" class="btn btn-light btn-sm">Next →</a>
      <?php endif; ?>
    </div>
  </div>
</div>
