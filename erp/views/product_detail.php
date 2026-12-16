<?php
declare(strict_types=1);

$pid = (int)($_GET['id'] ?? 0);
$stmt = $pdo->prepare("SELECT * FROM products WHERE product_id = ?");
$stmt->execute([$pid]);
$product = $stmt->fetch();

if (!$product) {
    echo '<div class="card card-pad">Product not found. <a href="' . app_url('products') . '">Back to catalog</a></div>';
    return;
}

$rankBy = ($_GET['rank'] ?? 'value') === 'cost' ? 'cost' : 'value';
$offers = get_best_value_offers($pdo, $product, $rankBy);
$allDealers = $pdo->query("SELECT id, name, city, hub_city, credit_days FROM dealers ORDER BY name ASC")->fetchAll();

$histStmt = $pdo->prepare("
    SELECT h.*, d.name AS dealer_name
    FROM quote_history h
    JOIN dealers d ON d.id = h.dealer_id
    WHERE h.product_id = ?
    ORDER BY h.changed_at DESC
    LIMIT 15
");
$histStmt->execute([$pid]);
$history = $histStmt->fetchAll();

$gstPct = (float)($product['gst_pct'] ?: 5);
$netDk = compute_margin_metrics((float)$product['selling_price'], $gstPct, 0)['net_rev'];
?>
<div class="mb-3">
  <a href="<?= app_url('products') ?>" class="muted text-sky">← Back to Best Value &amp; SKUs</a>
</div>

<div class="card card-pad">
  <div style="display:flex;flex-wrap:wrap;justify-content:space-between;gap:16px;align-items:flex-start;">
    <div>
      <div class="flex-row mb-2">
        <span class="badge mono"><?= h($product['sku']) ?></span>
        <span class="badge badge-blue"><?= h($product['brand_name'] ?: 'No Brand') ?></span>
        <span class="badge"><?= h($product['l1_category']) ?><?= $product['l2_category'] ? ' › ' . h($product['l2_category']) : '' ?></span>
        <?php if ((int)$product['is_inhouse'] === 1): ?>
          <span class="badge badge-amber">Competitor Own-Brand (Source OEM Equivalent)</span>
        <?php endif; ?>
      </div>
      <h1 class="page-title" style="font-size:20px;"><?= h($product['name']) ?></h1>
      <?php if ($product['url']): ?>
        <a href="<?= h($product['url']) ?>" target="_blank" class="muted text-sky mt-1" style="display:inline-block;">View Dentalkart Reference Page ↗</a>
      <?php endif; ?>
    </div>
    <div class="stat-mini-grid">
      <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:8px 12px;">
        <div class="muted">MRP</div>
        <div style="font-weight:700;font-size:15px;"><?= inr($product['mrp']) ?></div>
      </div>
      <div style="background:#f0f9ff;border:1px solid #bae6fd;border-radius:8px;padding:8px 12px;">
        <div class="muted" style="color:#0369a1;">Dentalkart</div>
        <div style="font-weight:700;font-size:15px;color:#0c4a6e;"><?= inr($product['selling_price']) ?></div>
      </div>
      <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:8px 12px;">
        <div class="muted">GST / Net Rev</div>
        <div style="font-weight:700;font-size:15px;"><?= $gstPct ?>% · <?= inr($netDk) ?></div>
      </div>
      <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:8px 12px;">
        <div class="muted">DK Discount</div>
        <div style="font-weight:700;font-size:15px;"><?= (float)$product['discount_pct'] ?>%</div>
      </div>
    </div>
  </div>
</div>

<div class="card">
  <div class="card-head">
    <div>
      <h2 class="sec-title">Multi-Dealer Best Value Comparison</h2>
      <div class="muted">Combines exact SKU quotes + Brand/Category trade discount agreements for <?= h($product['brand_name'] ?: $product['l1_category']) ?>.</div>
    </div>
    <div class="flex-row">
      <span class="muted">Rank by:</span>
      <a href="<?= app_url('product', ['id' => $pid, 'rank' => 'value']) ?>" class="btn btn-sm <?= $rankBy === 'value' ? 'btn-primary' : 'btn-light' ?>">Best Value Score</a>
      <a href="<?= app_url('product', ['id' => $pid, 'rank' => 'cost']) ?>" class="btn btn-sm <?= $rankBy === 'cost' ? 'btn-primary' : 'btn-light' ?>">Lowest Landed Cost (L1)</a>
    </div>
  </div>

  <?php if (empty($offers)): ?>
    <div class="card-pad muted" style="text-align:center;">
      No dealers mapped to this SKU, Brand, or Category yet. Add a quote below or map a dealer under <a href="<?= app_url('dealers') ?>">Dealers CRM</a>!
    </div>
  <?php else: ?>
    <div class="tbl-wrap">
      <table class="tbl tbl-mob">
        <thead>
          <tr>
            <th>Rank</th>
            <th>Dealer &amp; Source</th>
            <th class="num">Base Cost</th>
            <th class="num">Freight</th>
            <th class="num">Landed (Ex-GST)</th>
            <th class="num">Margin vs DK</th>
            <th>Terms (MOQ / Credit / SLA)</th>
            <th class="num">Quick Action</th>
          </tr>
        </thead>
        <tbody>
          <?php foreach ($offers as $idx => $o):
            $isBest = $idx === 0 && $o['landed_cost'] !== null;
            $wa = wa_link($o['phone'], "Hello {$o['dealer_name']}, please share your best wholesale rate & MOQ for {$product['name']} (SKU: {$product['sku']}).");
          ?>
          <tr class="<?= $isBest ? 'best-row' : '' ?>">
            <td>
              <?php if ($isBest): ?>
                <span class="badge badge-l1">#1 BEST VALUE</span>
              <?php elseif ($o['landed_cost'] !== null): ?>
                <strong>#<?= $idx + 1 ?></strong>
              <?php else: ?>
                <span class="muted">Mapped</span>
              <?php endif; ?>
            </td>
            <td data-label="Dealer">
              <div>
                <a href="<?= app_url('dealer', ['id' => $o['dealer_id']]) ?>" style="font-weight:600;color:#0f172a;"><?= h($o['dealer_name']) ?></a>
                <div class="muted"><?= h($o['hub_city']) ?> · <span class="text-sky"><?= h($o['source']) ?></span></div>
              </div>
            </td>
            <td data-label="Base Cost" class="num"><?= $o['base_cost'] !== null ? inr($o['base_cost'], 2) : '-' ?></td>
            <td data-label="Freight" class="num"><?= $o['landed_cost'] !== null ? inr($o['freight'], 2) : '-' ?></td>
            <td data-label="Landed" class="num" style="font-weight:700;"><?= $o['landed_cost'] !== null ? inr($o['landed_cost'], 2) : 'Pending' ?></td>
            <td data-label="Margin" class="num">
              <div>
                <?php if ($o['margin_pct'] !== null): ?>
                  <span class="<?= $o['margin_pct'] >= 15 ? 'text-green' : ($o['margin_pct'] > 0 ? 'text-amber' : 'text-red') ?>"><?= $o['margin_pct'] ?>%</span>
                  <div class="muted"><?= inr($o['margin_rs'], 2) ?>/unit</div>
                <?php else: ?>-<?php endif; ?>
              </div>
            </td>
            <td data-label="Terms" class="muted">
              <div>
                MOQ: <?= $o['moq'] ?> · Credit: <?= $o['credit_days'] ?>d · SLA: <?= $o['lead_time_days'] ?>d
                <?= $o['valid_until'] ? '<div>Valid: ' . h($o['valid_until']) . '</div>' : '' ?>
              </div>
            </td>
            <td class="num mob-actions" style="white-space:nowrap;">
              <?php if ($wa): ?><a href="<?= h($wa) ?>" target="_blank" class="btn btn-wa btn-sm">WhatsApp</a><?php endif; ?>
              <?php if ($o['landed_cost'] !== null): ?>
                <form method="post" action="<?= app_url('action') ?>" style="display:inline;">
                  <input type="hidden" name="csrf_token" value="<?= h(csrf_token()) ?>" />
                  <input type="hidden" name="act" value="quick_po" />
                  <input type="hidden" name="dealer_id" value="<?= $o['dealer_id'] ?>" />
                  <input type="hidden" name="product_id" value="<?= $pid ?>" />
                  <input type="hidden" name="unit_cost" value="<?= $o['base_cost'] ?>" />
                  <input type="hidden" name="qty" value="<?= max(1, (int)$o['moq']) ?>" />
                  <button class="btn btn-primary btn-sm">+ Draft PO</button>
                </form>
              <?php endif; ?>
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
    <h3 class="sec-title mb-3">Add or Update Dealer Quote for this SKU</h3>
    <form method="post" action="<?= app_url('action') ?>" class="form-grid">
      <input type="hidden" name="csrf_token" value="<?= h(csrf_token()) ?>" />
      <input type="hidden" name="act" value="save_quote" />
      <input type="hidden" name="product_id" value="<?= $pid ?>" />
      <div class="col-span-2">
        <label class="lbl">Select Dealer *</label>
        <select name="dealer_id" required class="inp">
          <option value="">-- Choose Dealer --</option>
          <?php foreach ($allDealers as $ad): ?>
            <option value="<?= $ad['id'] ?>"><?= h($ad['name']) ?> (<?= h($ad['city'] ?: $ad['hub_city']) ?>)</option>
          <?php endforeach; ?>
        </select>
      </div>
      <div>
        <label class="lbl">Dealer Base Cost Ex-GST (₹) *</label>
        <input type="number" step="0.01" min="0" name="base_cost" required class="inp" />
      </div>
      <div>
        <label class="lbl">Inbound Freight / Unit (₹)</label>
        <input type="number" step="0.01" min="0" name="freight_per_unit" value="0" class="inp" />
      </div>
      <div>
        <label class="lbl">GST %</label>
        <input type="number" step="0.1" name="gst_pct" value="<?= $gstPct ?>" class="inp" />
      </div>
      <div>
        <label class="lbl">Target Sell Price Incl-GST (₹)</label>
        <input type="number" step="0.01" name="target_selling_price" value="<?= (float)$product['selling_price'] ?>" class="inp" />
      </div>
      <div>
        <label class="lbl">MOQ (Units)</label>
        <input type="number" min="1" name="moq" value="1" class="inp" />
      </div>
      <div>
        <label class="lbl">Credit Days / Lead Time</label>
        <div class="flex-row" style="flex-wrap:nowrap;">
          <input type="number" min="0" name="credit_days" value="15" placeholder="Credit" class="inp" />
          <input type="number" min="0" name="lead_time_days" value="2" placeholder="Lead" class="inp" />
        </div>
      </div>
      <div>
        <label class="lbl">Valid Until</label>
        <input type="date" name="valid_until" class="inp" />
      </div>
      <div>
        <label class="lbl">Dealer SKU / Note</label>
        <input name="notes" placeholder="e.g., 10+ pack slab" class="inp" />
      </div>
      <div class="col-span-2">
        <button class="btn btn-primary btn-block">Save Dealer Quote</button>
      </div>
    </form>
  </div>

  <div class="card card-pad">
    <h3 class="sec-title mb-3">Quote Revision History</h3>
    <?php if (empty($history)): ?>
      <p class="muted">Price updates for this SKU will automatically be logged here.</p>
    <?php else: ?>
      <div>
        <?php foreach ($history as $hi): ?>
          <div class="list-item">
            <div>
              <div style="font-weight:600;"><?= h($hi['dealer_name']) ?></div>
              <div class="muted"><?= h(substr((string)$hi['changed_at'], 0, 16)) ?> <?= $hi['note'] ? '· ' . h($hi['note']) : '' ?></div>
            </div>
            <div class="mono" style="font-size:12px;">
              <?= $hi['old_landed_cost'] !== null ? inr($hi['old_landed_cost'], 2) . ' → ' : 'New: ' ?>
              <strong><?= inr($hi['new_landed_cost'], 2) ?></strong>
            </div>
          </div>
        <?php endforeach; ?>
      </div>
    <?php endif; ?>
  </div>
</div>
