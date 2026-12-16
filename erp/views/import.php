<?php
declare(strict_types=1);

$allDealers = $pdo->query("SELECT id, name, city, hub_city FROM dealers ORDER BY name ASC")->fetchAll();
$allBrands = $pdo->query("SELECT brand_name, sku_count FROM brands ORDER BY sku_count DESC LIMIT 120")->fetchAll();
?>
<div class="page-head">
  <div>
    <h1 class="page-title">Bulk Dealer Price Catalogue Import &amp; Export</h1>
    <p class="page-sub">Download SKU templates by Brand, get dealer rates filled in Excel/CSV, upload to auto-compare margins, and export Best-Value (L1) reports.</p>
  </div>
</div>

<div class="grid-2">
  <div class="card card-pad">
    <h2 class="sec-title mb-2">1. Download Price Request Sheet (CSV)</h2>
    <p class="muted mb-3">Send this CSV (opens cleanly in Excel) to any dealer so they fill in their wholesale rates, MOQ, and validity.</p>
    <form method="get" action="" style="display:flex;flex-direction:column;gap:12px;">
      <input type="hidden" name="page" value="export_template" />
      <div>
        <label class="lbl">Filter by Brand (Recommended)</label>
        <select name="brand" class="inp">
          <option value="">Top 200 Popular SKUs (All Brands)</option>
          <?php foreach ($allBrands as $b): ?>
            <option value="<?= h($b['brand_name']) ?>"><?= h($b['brand_name']) ?> (<?= $b['sku_count'] ?> SKUs)</option>
          <?php endforeach; ?>
        </select>
      </div>
      <button class="btn btn-dark btn-block">Download Dealer Quote CSV Template ↓</button>
    </form>

    <hr style="border:none;border-top:1px solid #e2e8f0;margin:20px 0;" />
    <h2 class="sec-title mb-2">3. Export Best-Value (L1) Comparison Report</h2>
    <p class="muted mb-3">Exports all quoted SKUs with #1 Best-Value Dealer, Landed Cost, Dentalkart Price, and Est. Margin %.</p>
    <a href="<?= app_url('export_best_value') ?>" class="btn btn-success btn-block">Download Best-Value Report CSV ↓</a>
  </div>

  <div class="card card-pad">
    <h2 class="sec-title mb-2">2. Bulk Import Dealer Price Sheet (CSV)</h2>
    <p class="muted mb-3">
      CSV columns supported: <code class="mono">sku</code>, <code class="mono">base_cost</code>, <code class="mono">gst_pct</code>, <code class="mono">freight</code>, <code class="mono">moq</code>, <code class="mono">credit_days</code>, <code class="mono">valid_until</code>, <code class="mono">notes</code>.
    </p>
    <form method="post" action="<?= app_url('action') ?>" enctype="multipart/form-data" style="display:flex;flex-direction:column;gap:14px;">
      <input type="hidden" name="csrf_token" value="<?= h(csrf_token()) ?>" />
      <input type="hidden" name="act" value="import_quotes_csv" />
      <div>
        <label class="lbl">Select Dealer *</label>
        <select name="dealer_id" required class="inp">
          <option value="">-- Choose Dealer --</option>
          <?php foreach ($allDealers as $d): ?>
            <option value="<?= $d['id'] ?>"><?= h($d['name']) ?> (<?= h($d['city'] ?: $d['hub_city']) ?>)</option>
          <?php endforeach; ?>
        </select>
      </div>
      <div>
        <label class="lbl">Upload Filled CSV File *</label>
        <input type="file" name="csv_file" accept=".csv" required class="inp" />
      </div>
      <button class="btn btn-primary btn-block">Import &amp; Update Price Catalogue ↑</button>
    </form>
  </div>
</div>
