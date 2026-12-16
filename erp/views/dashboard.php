<?php
declare(strict_types=1);

$totalSkus = (int)$pdo->query("SELECT COUNT(*) FROM products")->fetchColumn();
$totalBrands = (int)$pdo->query("SELECT COUNT(*) FROM brands")->fetchColumn();
$totalDealers = (int)$pdo->query("SELECT COUNT(*) FROM dealers")->fetchColumn();
$totalCities = (int)$pdo->query("SELECT COUNT(DISTINCT city) FROM dealers WHERE city != ''")->fetchColumn();
$activeDealers = (int)$pdo->query("SELECT COUNT(*) FROM dealers WHERE deal_stage IN ('Negotiating','Active Supplier')")->fetchColumn();
$totalClinics = (int)$pdo->query("SELECT COUNT(*) FROM dental_clinics")->fetchColumn();
$totalColleges = (int)$pdo->query("SELECT COUNT(*) FROM dental_colleges")->fetchColumn();
$exactQuotes = (int)$pdo->query("SELECT COUNT(*) FROM dealer_quotes")->fetchColumn();
$quotedSkus = (int)$pdo->query("SELECT COUNT(DISTINCT product_id) FROM dealer_quotes")->fetchColumn();
$mappedBrands = (int)$pdo->query("SELECT COUNT(DISTINCT brand_name) FROM dealer_brand_terms WHERE brand_name != ''")->fetchColumn();
$poTotal = (float)$pdo->query("SELECT COALESCE(SUM(total_amount),0) FROM purchase_orders WHERE status != 'Cancelled'")->fetchColumn();
$roadTotal = (int)$pdo->query("SELECT COUNT(*) FROM roadmap_tasks")->fetchColumn();
$roadDone = (int)$pdo->query("SELECT COUNT(*) FROM roadmap_tasks WHERE status = 'Done'")->fetchColumn();
$roadPct = $roadTotal > 0 ? round($roadDone * 100 / $roadTotal) : 0;

$topFollowups = $pdo->query("
    SELECT * FROM dealers
    ORDER BY
      CASE WHEN next_followup_date IS NOT NULL AND next_followup_date != '' THEN 0 ELSE 1 END,
      next_followup_date ASC,
      CASE deal_stage WHEN 'Negotiating' THEN 1 WHEN 'Quote Requested' THEN 2 WHEN 'Contacted' THEN 3 WHEN 'Prospected' THEN 4 ELSE 5 END,
      reliability_rating DESC
    LIMIT 8
")->fetchAll();

$topQuotes = $pdo->query("
    SELECT q.*, d.name AS dealer_name, d.city, p.name AS product_name, p.sku, p.brand_name, p.selling_price, p.gst_pct AS prod_gst
    FROM dealer_quotes q
    JOIN dealers d ON d.id = q.dealer_id
    JOIN products p ON p.product_id = q.product_id
    ORDER BY q.updated_at DESC
    LIMIT 8
")->fetchAll();

$topBrandsUncovered = $pdo->query("
    SELECT b.*
    FROM brands b
    WHERE b.is_inhouse = 0
      AND NOT EXISTS (SELECT 1 FROM dealer_brand_terms t WHERE LOWER(t.brand_name) = LOWER(b.brand_name) AND t.discount_off_mrp_pct > 0)
    ORDER BY b.sku_count DESC
    LIMIT 8
")->fetchAll();
?>
<div class="page-head">
  <div>
    <h1 class="page-title">Procurement &amp; Growth Command Center</h1>
    <p class="page-sub">Manage <?= $totalDealers ?> dealers across <?= $totalCities ?> Indian cities, compare pricing &amp; grow margins across <?= number_format($totalSkus) ?> SKUs.</p>
  </div>
  <form method="get" class="flex-row" style="width:100%;max-width:420px;">
    <input type="hidden" name="page" value="products" />
    <input name="q" placeholder="Quick search SKU, product, or brand..." class="inp" style="flex:1;min-width:180px;" />
    <button class="btn btn-primary">Find Best Value</button>
  </form>
</div>

<div class="kpi-grid">
  <div class="kpi-card">
    <div class="kpi-label">Product Library</div>
    <div class="kpi-val"><?= number_format($totalSkus) ?></div>
    <div class="kpi-sub"><?= number_format($totalBrands) ?> brands indexed</div>
  </div>
  <div class="kpi-card">
    <div class="kpi-label">India Dealers</div>
    <div class="kpi-val text-sky"><?= $totalDealers ?></div>
    <div class="kpi-sub"><?= $totalCities ?> cities · <?= $activeDealers ?> active</div>
  </div>
  <div class="kpi-card">
    <div class="kpi-label">Clinics &amp; Colleges</div>
    <div class="kpi-val"><?= $totalClinics ?> / <?= $totalColleges ?></div>
    <div class="kpi-sub"><a href="<?= app_url('institutions') ?>">B2B buyer directory →</a></div>
  </div>
  <div class="kpi-card">
    <div class="kpi-label">Quotes &amp; Brand Maps</div>
    <div class="kpi-val"><?= $exactQuotes ?></div>
    <div class="kpi-sub"><?= $quotedSkus ?> SKUs · <?= $mappedBrands ?> brands mapped</div>
  </div>
  <div class="kpi-card">
    <div class="kpi-label">POs Placed</div>
    <div class="kpi-val"><?= inr($poTotal) ?></div>
    <div class="kpi-sub"><a href="<?= app_url('orders') ?>">Manage POs →</a></div>
  </div>
  <div class="kpi-card">
    <div class="kpi-label">Stabilization Plan</div>
    <div class="kpi-val text-green"><?= $roadPct ?>%</div>
    <div class="kpi-sub"><?= $roadDone ?>/<?= $roadTotal ?> milestones done</div>
  </div>
</div>

<div class="grid-2">
  <div class="card">
    <div class="card-head">
      <h2 class="sec-title">Dealer Outreach &amp; Follow-up Queue</h2>
      <a href="<?= app_url('dealers') ?>" class="muted text-sky">All Dealers (<?= $totalDealers ?>) →</a>
    </div>
    <div>
      <?php foreach ($topFollowups as $d):
        $wa = wa_link($d['phone'], "Hello {$d['name']}, we are setting up a dental procurement desk and would like to request your wholesale price list & credit terms for {$d['brands_handled']}.");
      ?>
      <div class="list-item">
        <div style="min-width:0;">
          <a href="<?= app_url('dealer', ['id' => $d['id']]) ?>" style="font-weight:600;color:#0f172a;display:block;"><?= h($d['name']) ?></a>
          <div class="muted"><?= h($d['city'] ?: $d['hub_city']) ?><?= $d['state'] ? ', ' . h($d['state']) : '' ?> · <strong><?= h($d['deal_stage']) ?></strong><?= $d['next_followup_date'] ? ' · Due: ' . h($d['next_followup_date']) : '' ?></div>
        </div>
        <div class="flex-row" style="flex-shrink:0;">
          <?php if ($wa): ?>
            <a href="<?= h($wa) ?>" target="_blank" class="btn btn-wa btn-sm">WhatsApp</a>
          <?php endif; ?>
          <a href="<?= app_url('dealer', ['id' => $d['id']]) ?>" class="btn btn-light btn-sm">Update</a>
        </div>
      </div>
      <?php endforeach; ?>
    </div>
  </div>

  <div class="card">
    <div class="card-head">
      <h2 class="sec-title">Top MNC / Domestic Brands Pending Trade Quote</h2>
      <a href="<?= app_url('products') ?>" class="muted text-sky">Browse Brands →</a>
    </div>
    <div>
      <?php foreach ($topBrandsUncovered as $b): ?>
      <div class="list-item">
        <div>
          <a href="<?= app_url('products', ['brand' => $b['brand_name']]) ?>" style="font-weight:600;color:#0f172a;"><?= h($b['brand_name']) ?></a>
          <div class="muted"><?= number_format((int)$b['sku_count']) ?> SKUs · <?= h($b['top_category']) ?> · <?= h($b['sourcing_strategy']) ?></div>
        </div>
        <a href="<?= app_url('products', ['brand' => $b['brand_name']]) ?>" class="btn btn-light btn-sm">View SKUs</a>
      </div>
      <?php endforeach; ?>
    </div>
  </div>
</div>

<div class="card">
  <div class="card-head">
    <h2 class="sec-title">Latest Dealer SKU Quotes</h2>
    <a href="<?= app_url('compare') ?>" class="muted text-sky">Open Best Value Matrix →</a>
  </div>
  <?php if (empty($topQuotes)): ?>
    <div class="card-pad muted" style="text-align:center;">
      No SKU-level quotes entered yet. Open <a href="<?= app_url('products') ?>">Best Value &amp; SKUs</a> or <a href="<?= app_url('import') ?>">Import / Export CSV</a> to start adding dealer quotes!
    </div>
  <?php else: ?>
    <div class="tbl-wrap">
      <table class="tbl tbl-mob">
        <thead>
          <tr>
            <th>Product / SKU</th>
            <th>Dealer</th>
            <th class="num">Landed (Ex-GST)</th>
            <th class="num">Dentalkart</th>
            <th class="num">Est. Margin</th>
            <th>Updated</th>
          </tr>
        </thead>
        <tbody>
          <?php foreach ($topQuotes as $q):
            $target = (float)$q['target_selling_price'] > 0 ? (float)$q['target_selling_price'] : (float)$q['selling_price'];
            $m = compute_margin_metrics($target, (float)($q['gst_pct'] ?: $q['prod_gst'] ?: 5), (float)$q['landed_cost']);
          ?>
          <tr>
            <td>
              <a href="<?= app_url('product', ['id' => $q['product_id']]) ?>" style="font-weight:600;color:#0f172a;"><?= h($q['product_name']) ?></a>
              <div class="muted"><?= h($q['sku']) ?> · <?= h($q['brand_name']) ?></div>
            </td>
            <td data-label="Dealer"><div><a href="<?= app_url('dealer', ['id' => $q['dealer_id']]) ?>"><?= h($q['dealer_name']) ?></a> <span class="muted">(<?= h($q['city']) ?>)</span></div></td>
            <td data-label="Landed" class="num" style="font-weight:700;"><?= inr($q['landed_cost'], 2) ?></td>
            <td data-label="Dentalkart" class="num"><?= inr($target) ?></td>
            <td data-label="Margin" class="num <?= $m['margin_pct'] >= 15 ? 'text-green' : ($m['margin_pct'] > 0 ? 'text-amber' : 'text-red') ?>">
              <?= $m['margin_pct'] ?>% (<?= inr($m['margin_rs']) ?>)
            </td>
            <td data-label="Updated" class="muted"><?= h(substr((string)$q['updated_at'], 0, 16)) ?></td>
          </tr>
          <?php endforeach; ?>
        </tbody>
      </table>
    </div>
  <?php endif; ?>
</div>
