<?php
declare(strict_types=1);

$did = (int)($_GET['id'] ?? 0);
$stmt = $pdo->prepare("SELECT * FROM dealers WHERE id = ?");
$stmt->execute([$did]);
$dealer = $stmt->fetch();
if (!$dealer) {
    echo '<div class="card card-pad">Dealer not found. <a href="' . app_url('dealers') . '">Back to dealers</a></div>';
    return;
}

$termsStmt = $pdo->prepare("SELECT * FROM dealer_brand_terms WHERE dealer_id = ? ORDER BY brand_name ASC, category_l1 ASC");
$termsStmt->execute([$did]);
$terms = $termsStmt->fetchAll();

$qStmt = $pdo->prepare("
    SELECT q.*, p.name AS product_name, p.sku, p.brand_name, p.selling_price, p.mrp, p.gst_pct AS prod_gst
    FROM dealer_quotes q
    JOIN products p ON p.product_id = q.product_id
    WHERE q.dealer_id = ?
    ORDER BY q.updated_at DESC
");
$qStmt->execute([$did]);
$quotes = $qStmt->fetchAll();

$logsStmt = $pdo->prepare("SELECT * FROM dealer_logs WHERE dealer_id = ? ORDER BY id DESC LIMIT 25");
$logsStmt->execute([$did]);
$logs = $logsStmt->fetchAll();

$allBrands = $pdo->query("SELECT brand_name FROM brands ORDER BY sku_count DESC")->fetchAll(PDO::FETCH_COLUMN);
$allCats = $pdo->query("SELECT DISTINCT l1_category FROM products WHERE l1_category != '' ORDER BY l1_category ASC")->fetchAll(PDO::FETCH_COLUMN);
$stages = ['Prospected', 'Contacted', 'Quote Requested', 'Negotiating', 'Active Supplier', 'Paused'];
$brandSummary = !empty($terms) ? implode(', ', array_unique(array_filter(array_map(fn($x) => $x['brand_name'], $terms)))) : ($dealer['brands_handled'] ?: 'dental consumables');
$wa = wa_link($dealer['phone'], "Hello {$dealer['name']}, we are procuring wholesale dental supplies across {$brandSummary}. Please share your latest dealer rate sheet & credit terms for our Anchor 1500 SKU RFQ.");
?>
<div class="page-head" style="margin-bottom:14px;">
  <a href="<?= app_url('dealers') ?>" class="muted text-sky">← Back to Dealers CRM</a>
  <div class="flex-row">
    <a href="<?= app_url('export_dealer_rfq', ['dealer_id' => $did]) ?>" class="btn btn-primary btn-sm">Download Dealer RFQ CSV ↓</a>
    <?php if ($wa): ?>
      <a href="<?= h($wa) ?>" target="_blank" class="btn btn-success btn-sm">Send RFQ on WhatsApp ↗</a>
    <?php endif; ?>
  </div>
</div>

<div class="card card-pad">
  <div class="flex-row" style="justify-content:space-between;margin-bottom:14px;">
    <div>
      <h1 class="page-title" style="font-size:20px;"><?= h($dealer['name']) ?></h1>
      <p class="muted"><?= h($dealer['city']) ?><?= $dealer['state'] ? ', ' . h($dealer['state']) : '' ?> · <?= h($dealer['address']) ?></p>
    </div>
    <span class="badge badge-blue"><?= h($dealer['deal_stage']) ?></span>
  </div>
  <form method="post" action="<?= app_url('action') ?>" class="form-grid cols-4">
    <input type="hidden" name="csrf_token" value="<?= h(csrf_token()) ?>" />
    <input type="hidden" name="act" value="update_dealer" />
    <input type="hidden" name="dealer_id" value="<?= $did ?>" />
    <div>
      <label class="lbl">Deal Stage</label>
      <select name="deal_stage" class="inp">
        <?php foreach ($stages as $st): ?>
          <option value="<?= h($st) ?>" <?= $dealer['deal_stage'] === $st ? 'selected' : '' ?>><?= h($st) ?></option>
        <?php endforeach; ?>
      </select>
    </div>
    <div>
      <label class="lbl">Contact Person</label>
      <input name="contact_person" value="<?= h($dealer['contact_person']) ?>" class="inp" />
    </div>
    <div>
      <label class="lbl">Phone / WhatsApp</label>
      <input name="phone" value="<?= h($dealer['phone']) ?>" class="inp" />
    </div>
    <div>
      <label class="lbl">Email</label>
      <input name="email" value="<?= h($dealer['email']) ?>" class="inp" />
    </div>
    <div>
      <label class="lbl">City</label>
      <input name="city" value="<?= h($dealer['city']) ?>" class="inp" />
    </div>
    <div>
      <label class="lbl">State</label>
      <input name="state" value="<?= h($dealer['state']) ?>" class="inp" />
    </div>
    <div>
      <label class="lbl">Hub / Area</label>
      <input name="hub_city" value="<?= h($dealer['hub_city']) ?>" class="inp" />
    </div>
    <div>
      <label class="lbl">GSTIN</label>
      <input name="gstin" value="<?= h($dealer['gstin']) ?>" class="inp" />
    </div>
    <div>
      <label class="lbl">Credit Days / Min Order ₹</label>
      <div class="flex-row" style="flex-wrap:nowrap;">
        <input type="number" name="credit_days" value="<?= (int)$dealer['credit_days'] ?>" class="inp" />
        <input type="number" name="min_order_value" value="<?= (float)$dealer['min_order_value'] ?>" class="inp" />
      </div>
    </div>
    <div>
      <label class="lbl">Rating (1-5) / Follow-up</label>
      <div class="flex-row" style="flex-wrap:nowrap;">
        <input type="number" step="0.1" min="1" max="5" name="reliability_rating" value="<?= (float)$dealer['reliability_rating'] ?>" class="inp" style="width:70px;" />
        <input type="date" name="next_followup_date" value="<?= h($dealer['next_followup_date']) ?>" class="inp" />
      </div>
    </div>
    <div class="col-span-2">
      <label class="lbl">Brands Handled</label>
      <input name="brands_handled" value="<?= h($dealer['brands_handled']) ?>" class="inp" />
    </div>
    <div class="col-span-3">
      <label class="lbl">Notes</label>
      <input name="notes" value="<?= h($dealer['notes']) ?>" class="inp" />
    </div>
    <div style="display:flex;align-items:flex-end;">
      <button class="btn btn-primary btn-block">Save Profile</button>
    </div>
  </form>
</div>

<div class="grid-2">
  <div class="card card-pad">
    <h2 class="sec-title mb-3">Brand &amp; Category Discount Agreements</h2>
    <form method="post" action="<?= app_url('action') ?>" class="form-grid mb-3" style="background:#f8fafc;padding:12px;border-radius:8px;border:1px solid #e2e8f0;">
      <input type="hidden" name="csrf_token" value="<?= h(csrf_token()) ?>" />
      <input type="hidden" name="act" value="add_brand_term" />
      <input type="hidden" name="dealer_id" value="<?= $did ?>" />
      <select name="brand_name" class="inp">
        <option value="">-- Brand (Optional) --</option>
        <?php foreach ($allBrands as $bn): ?><option value="<?= h($bn) ?>"><?= h($bn) ?></option><?php endforeach; ?>
      </select>
      <select name="category_l1" class="inp">
        <option value="">-- Category (Optional) --</option>
        <?php foreach ($allCats as $cn): ?><option value="<?= h($cn) ?>"><?= h($cn) ?></option><?php endforeach; ?>
      </select>
      <input type="number" step="0.1" name="discount_off_mrp_pct" placeholder="Discount % off MRP (e.g. 28)" class="inp" />
      <input type="number" name="credit_days" value="<?= (int)$dealer['credit_days'] ?>" placeholder="Credit Days" class="inp" />
      <input name="notes" placeholder="Slab notes / MOQ" class="inp" />
      <button class="btn btn-primary">+ Save Agreement</button>
    </form>

    <div>
      <?php foreach ($terms as $t): ?>
        <div class="list-item">
          <div>
            <strong><?= h($t['brand_name'] ?: 'All Brands') ?></strong>
            <?php if ($t['category_l1']): ?> · <span class="muted"><?= h($t['category_l1']) ?></span><?php endif; ?>
            <div class="muted">Credit: <?= (int)$t['credit_days'] ?>d · <?= h($t['status']) ?> <?= $t['notes'] ? '· ' . h($t['notes']) : '' ?></div>
          </div>
          <div class="flex-row">
            <span class="<?= (float)$t['discount_off_mrp_pct'] > 0 ? 'text-green' : 'muted' ?>">
              <?= (float)$t['discount_off_mrp_pct'] > 0 ? (float)$t['discount_off_mrp_pct'] . '% off MRP' : 'Pending %' ?>
            </span>
            <form method="post" action="<?= app_url('action') ?>" onsubmit="return confirm('Remove this agreement?')">
              <input type="hidden" name="csrf_token" value="<?= h(csrf_token()) ?>" />
              <input type="hidden" name="act" value="del_brand_term" />
              <input type="hidden" name="term_id" value="<?= $t['id'] ?>" />
              <input type="hidden" name="dealer_id" value="<?= $did ?>" />
              <button class="btn btn-light btn-sm">✕</button>
            </form>
          </div>
        </div>
      <?php endforeach; ?>
      <?php if (empty($terms)): ?><p class="muted">No brand or category agreements mapped yet.</p><?php endif; ?>
    </div>
  </div>

  <div class="card card-pad">
    <h2 class="sec-title mb-3">Outreach, Calls &amp; Follow-up Log</h2>
    <form method="post" action="<?= app_url('action') ?>" class="form-grid mb-3" style="background:#f8fafc;padding:12px;border-radius:8px;border:1px solid #e2e8f0;">
      <input type="hidden" name="csrf_token" value="<?= h(csrf_token()) ?>" />
      <input type="hidden" name="act" value="add_dealer_log" />
      <input type="hidden" name="dealer_id" value="<?= $did ?>" />
      <select name="log_type" class="inp">
        <option>Call</option><option>WhatsApp</option><option>Visit</option><option>Email / Rate Sheet</option><option>Sample Check</option>
      </select>
      <input type="date" name="followup_date" title="Next follow-up date" class="inp" />
      <input name="summary" required placeholder="What was discussed / quoted?" class="inp col-span-2" />
      <input name="outcome" placeholder="Outcome (e.g. Sent Mani price list)" class="inp" />
      <button class="btn btn-dark">+ Log Update</button>
    </form>

    <div style="max-height:260px;overflow-y:auto;">
      <?php foreach ($logs as $lg): ?>
        <div class="list-item" style="display:block;">
          <div style="display:flex;justify-content:space-between;" class="muted">
            <strong><?= h($lg['log_type']) ?></strong>
            <span><?= h(substr((string)$lg['created_at'], 0, 16)) ?></span>
          </div>
          <div style="margin-top:3px;"><?= h($lg['summary']) ?></div>
          <?php if ($lg['outcome'] || $lg['followup_date']): ?>
            <div class="muted text-sky mt-1"><?= h($lg['outcome']) ?> <?= $lg['followup_date'] ? '· Next: ' . h($lg['followup_date']) : '' ?></div>
          <?php endif; ?>
        </div>
      <?php endforeach; ?>
      <?php if (empty($logs)): ?><p class="muted">No calls or visits logged yet.</p><?php endif; ?>
    </div>
  </div>
</div>

<div class="card">
  <div class="card-head">
    <h2 class="sec-title">Dealer's SKU Price Catalogue (<?= count($quotes) ?> SKUs)</h2>
    <a href="<?= app_url('import') ?>" class="muted text-sky">Upload CSV Price List →</a>
  </div>
  <?php if (empty($quotes)): ?>
    <div class="card-pad muted" style="text-align:center;">No SKU quotes added for this dealer yet. Search a SKU in <a href="<?= app_url('products') ?>">Best Value &amp; SKUs</a> or upload a CSV.</div>
  <?php else: ?>
    <div class="tbl-wrap">
      <table class="tbl tbl-mob">
        <thead>
          <tr>
            <th>Product / SKU</th>
            <th class="num">Base Cost</th>
            <th class="num">Freight</th>
            <th class="num">Landed (Ex-GST)</th>
            <th class="num">Dentalkart</th>
            <th class="num">Margin %</th>
            <th>MOQ / Valid</th>
          </tr>
        </thead>
        <tbody>
          <?php foreach ($quotes as $q):
            $target = (float)$q['target_selling_price'] > 0 ? (float)$q['target_selling_price'] : (float)$q['selling_price'];
            $m = compute_margin_metrics($target, (float)($q['gst_pct'] ?: $q['prod_gst'] ?: 5), (float)$q['landed_cost']);
          ?>
          <tr>
            <td>
              <a href="<?= app_url('product', ['id' => $q['product_id']]) ?>" style="font-weight:600;color:#0f172a;"><?= h($q['product_name']) ?></a>
              <div class="muted"><?= h($q['sku']) ?> · <?= h($q['brand_name']) ?></div>
            </td>
            <td data-label="Base Cost" class="num"><?= inr($q['base_cost'], 2) ?></td>
            <td data-label="Freight" class="num"><?= inr($q['freight_per_unit'], 2) ?></td>
            <td data-label="Landed" class="num" style="font-weight:700;"><?= inr($q['landed_cost'], 2) ?></td>
            <td data-label="Dentalkart" class="num"><?= inr($target) ?></td>
            <td data-label="Margin" class="num <?= $m['margin_pct'] >= 15 ? 'text-green' : 'text-amber' ?>"><?= $m['margin_pct'] ?>%</td>
            <td data-label="MOQ / Valid" class="muted">MOQ <?= (int)$q['moq'] ?> <?= $q['valid_until'] ? '· ' . h($q['valid_until']) : '' ?></td>
          </tr>
          <?php endforeach; ?>
        </tbody>
      </table>
    </div>
  <?php endif; ?>
</div>
