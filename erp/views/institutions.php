<?php
declare(strict_types=1);

$tab = (string)($_GET['tab'] ?? 'clinics');
if (!in_array($tab, ['clinics', 'hospitals', 'colleges', 'councils'], true)) {
    $tab = 'clinics';
}

$q = trim((string)($_GET['q'] ?? ''));
$selCities   = get_multi_param('city');
$selStates   = get_multi_param('state');
$selStages   = get_multi_param('stage');
$selTypes    = get_multi_param('itype');
$selContact  = get_multi_param('hasc');
$stages      = ['Prospected', 'Contacted', 'Sample Sent', 'Active Buyer', 'Paused'];

$hospCond = "LOWER(name || ' ' || clinic_type || ' ' || coalesce(notes,'')) LIKE '%hospital%'";
$clinicCnt  = (int)$pdo->query("SELECT COUNT(*) FROM dental_clinics")->fetchColumn();
$hospitalCnt = (int)$pdo->query("SELECT COUNT(*) FROM dental_clinics WHERE {$hospCond}")->fetchColumn();
$collegeCnt = (int)$pdo->query("SELECT COUNT(*) FROM dental_colleges")->fetchColumn();
$councilCnt = (int)$pdo->query("SELECT COUNT(*) FROM dental_councils")->fetchColumn();

$activeFilters = ($q !== '' ? 1 : 0) + count($selCities) + count($selStates) + count($selStages) + count($selTypes) + count($selContact);
$returnUrl = app_url('institutions', array_filter(array_merge($_GET, ['tab' => $tab]), fn($k) => $k !== 'page', ARRAY_FILTER_USE_KEY));

$items = [];
$cities = [];
$states = [];
$types = [];
$totalTableCnt = 0;

if ($tab === 'clinics' || $tab === 'hospitals') {
    $isHosp = ($tab === 'hospitals');
    $baseCond = $isHosp ? $hospCond : '1=1';
    $totalTableCnt = $isHosp ? $hospitalCnt : $clinicCnt;
    $pg = max(1, (int)($_GET['pg'] ?? 1));
    $perPage = 40;
    $offset = ($pg - 1) * $perPage;

    $where = [$baseCond];
    $params = [];
    if ($q !== '') {
        $where[] = '(name LIKE ? OR city LIKE ? OR state LIKE ? OR phone LIKE ? OR email LIKE ? OR address LIKE ? OR notes LIKE ?)';
        $like = '%' . $q . '%';
        array_push($params, $like, $like, $like, $like, $like, $like, $like);
    }
    sql_in_filter('city', $selCities, $where, $params);
    sql_in_filter('state', $selStates, $where, $params);
    sql_in_filter('deal_stage', $selStages, $where, $params);
    sql_in_filter('clinic_type', $selTypes, $where, $params);
    if (!empty($selContact)) {
        $cOr = [];
        if (in_array('phone', $selContact, true)) $cOr[] = "phone != ''";
        if (in_array('email', $selContact, true)) $cOr[] = "email != ''";
        if ($cOr) $where[] = '(' . implode(' OR ', $cOr) . ')';
    }
    $wSql = implode(' AND ', $where);
    $cntSt = $pdo->prepare("SELECT COUNT(*) FROM dental_clinics WHERE {$wSql}");
    $cntSt->execute($params);
    $totalMatches = (int)$cntSt->fetchColumn();
    $totalPages = max(1, (int)ceil($totalMatches / $perPage));
    if ($pg > $totalPages) {
        $pg = $totalPages;
        $offset = ($pg - 1) * $perPage;
    }

    $stmt = $pdo->prepare("SELECT * FROM dental_clinics WHERE {$wSql} ORDER BY CASE WHEN phone!='' THEN 0 ELSE 1 END, state ASC, city ASC, name ASC LIMIT {$perPage} OFFSET {$offset}");
    $stmt->execute($params);
    $items = $stmt->fetchAll();

    $cities = $pdo->query("SELECT city, COUNT(*) AS c FROM dental_clinics WHERE {$baseCond} AND city!='' GROUP BY city ORDER BY c DESC, city ASC")->fetchAll();
    $states = $pdo->query("SELECT state, COUNT(*) AS c FROM dental_clinics WHERE {$baseCond} AND state!='' GROUP BY state ORDER BY c DESC, state ASC")->fetchAll();
    $types  = $pdo->query("SELECT clinic_type AS t, COUNT(*) AS c FROM dental_clinics WHERE {$baseCond} AND clinic_type!='' GROUP BY clinic_type ORDER BY c DESC, t ASC")->fetchAll();
} elseif ($tab === 'colleges') {
    $totalTableCnt = $collegeCnt;
    $pg = max(1, (int)($_GET['pg'] ?? 1));
    $perPage = 40;
    $offset = ($pg - 1) * $perPage;

    $where = ['1=1'];
    $params = [];
    if ($q !== '') {
        $where[] = '(name LIKE ? OR city LIKE ? OR state LIKE ? OR dci_id LIKE ? OR phone LIKE ? OR email LIKE ? OR notes LIKE ?)';
        $like = '%' . $q . '%';
        array_push($params, $like, $like, $like, $like, $like, $like, $like);
    }
    sql_in_filter('city', $selCities, $where, $params);
    sql_in_filter('state', $selStates, $where, $params);
    sql_in_filter('deal_stage', $selStages, $where, $params);
    sql_in_filter('mgmt_type', $selTypes, $where, $params);
    if (!empty($selContact)) {
        $cOr = [];
        if (in_array('phone', $selContact, true)) $cOr[] = "phone != ''";
        if (in_array('email', $selContact, true)) $cOr[] = "email != ''";
        if ($cOr) $where[] = '(' . implode(' OR ', $cOr) . ')';
    }
    $wSql = implode(' AND ', $where);
    $cntSt = $pdo->prepare("SELECT COUNT(*) FROM dental_colleges WHERE {$wSql}");
    $cntSt->execute($params);
    $totalMatches = (int)$cntSt->fetchColumn();
    $totalPages = max(1, (int)ceil($totalMatches / $perPage));

    $stmt = $pdo->prepare("SELECT * FROM dental_colleges WHERE {$wSql} ORDER BY CASE WHEN phone!='' OR email!='' THEN 0 ELSE 1 END, state ASC, city ASC, name ASC LIMIT {$perPage} OFFSET {$offset}");
    $stmt->execute($params);
    $items = $stmt->fetchAll();

    $cities = $pdo->query("SELECT city, COUNT(*) AS c FROM dental_colleges WHERE city!='' GROUP BY city ORDER BY c DESC, city ASC")->fetchAll();
    $states = $pdo->query("SELECT state, COUNT(*) AS c FROM dental_colleges WHERE state!='' GROUP BY state ORDER BY c DESC, state ASC")->fetchAll();
    $types  = $pdo->query("SELECT mgmt_type AS t, COUNT(*) AS c FROM dental_colleges WHERE mgmt_type!='' GROUP BY mgmt_type ORDER BY c DESC, t ASC")->fetchAll();
} else {
    $items = $pdo->query("SELECT * FROM dental_councils ORDER BY id ASC")->fetchAll();
}

$cityOpts  = array_map(fn($c) => ['value' => $c['city'], 'label' => "{$c['city']} ({$c['c']})"], $cities);
$stateOpts = array_map(fn($s) => ['value' => $s['state'], 'label' => "{$s['state']} ({$s['c']})"], $states);
$typeOpts  = array_map(fn($t) => ['value' => $t['t'], 'label' => "{$t['t']} ({$t['c']})"], $types);
$contactOpts = [['value' => 'phone', 'label' => 'Has Direct Phone'], ['value' => 'email', 'label' => 'Has Direct Email']];
?>
<div class="page-head">
  <div>
    <h1 class="page-title">Pan-India Dental Clinics &amp; Medical/Dental Colleges (B2B Buyers)</h1>
    <p class="page-sub">Target dental chains, multi-specialty clinics, and all <?= $collegeCnt ?> DCI-recognized full-time BDS/MDS dental colleges across India for clinic consumables &amp; student bulk kits.</p>
  </div>
  <div class="flex-row">
    <?php if ($tab === 'clinics'): ?>
      <a href="<?= app_url('institutions', ['tab' => 'clinics', 'city' => ['New Delhi', 'Gurugram', 'Noida', 'Greater Noida', 'Faridabad', 'Ghaziabad', 'Delhi'], 'hasc' => ['phone']]) ?>" class="btn btn-light btn-sm">NCR Blitz (245)</a>
      <a href="<?= app_url('export_ncr_clinics', ['segment' => 'ncr']) ?>" class="btn btn-primary btn-sm">Export NCR Outreach CSV ↓</a>
      <a href="<?= app_url('export_ncr_clinics', ['segment' => 'tier1']) ?>" class="btn btn-light btn-sm">Export Tier-1 Phone CSV ↓</a>
      <a href="<?= app_url('export_clinics') ?>" class="btn btn-light btn-sm">All Clinics CSV ↓</a>
      <button onclick="document.getElementById('addInstModal').classList.toggle('hidden')" class="btn btn-primary btn-sm">+ Add Clinic</button>
    <?php elseif ($tab === 'hospitals'): ?>
      <a href="<?= app_url('export_hospitals') ?>" class="btn btn-primary btn-sm">Export All-India Hospitals CSV ↓</a>
      <button onclick="document.getElementById('addInstModal').classList.toggle('hidden')" class="btn btn-primary btn-sm">+ Add Hospital / Unit</button>
    <?php elseif ($tab === 'colleges'): ?>
      <a href="<?= app_url('institutions', ['tab' => 'colleges', 'city' => ['New Delhi', 'Delhi', 'Gurugram', 'Faridabad', 'Ghaziabad', 'Greater Noida', 'Modinagar', 'Meerut', 'Rohtak', 'Bahadurgarh']]) ?>" class="btn btn-light btn-sm">NCR Student Kits (21)</a>
      <a href="<?= app_url('export_ncr_colleges') ?>" class="btn btn-primary btn-sm">Export NCR Colleges CSV ↓</a>
      <a href="<?= app_url('export_colleges') ?>" class="btn btn-light btn-sm">All Colleges CSV ↓</a>
      <button onclick="document.getElementById('addInstModal').classList.toggle('hidden')" class="btn btn-primary btn-sm">+ Add College</button>
    <?php endif; ?>
  </div>
</div>

<div class="flex-row mb-3">
  <a href="<?= app_url('institutions', ['tab' => 'clinics']) ?>" class="btn btn-sm <?= $tab === 'clinics' ? 'btn-primary' : 'btn-light' ?>">
    Dental Clinics &amp; Chains (<?= number_format($clinicCnt) ?>)
  </a>
  <a href="<?= app_url('institutions', ['tab' => 'hospitals']) ?>" class="btn btn-sm <?= $tab === 'hospitals' ? 'btn-primary' : 'btn-light' ?>">
    Hospitals &amp; Dental Units (<?= number_format($hospitalCnt) ?>)
  </a>
  <a href="<?= app_url('institutions', ['tab' => 'colleges']) ?>" class="btn btn-sm <?= $tab === 'colleges' ? 'btn-primary' : 'btn-light' ?>">
    Dental Colleges BDS/MDS (<?= $collegeCnt ?>)
  </a>
  <a href="<?= app_url('institutions', ['tab' => 'councils']) ?>" class="btn btn-sm <?= $tab === 'councils' ? 'btn-primary' : 'btn-light' ?>">
    State Dental Councils (<?= $councilCnt ?>)
  </a>
</div>

<?php if ($tab === 'clinics'): ?>
  <div class="flash flash-ok" style="background:#f0f9ff;border-color:#bae6fd;color:#0c4a6e;">
    <span><strong>Pan-India Clinics Coverage:</strong> <?= number_format($clinicCnt) ?> verified clinics, chains &amp; hospital dental units across all 35 States/UTs &amp; 822 cities (2,730 with direct phone).</span>
  </div>
<?php elseif ($tab === 'hospitals'): ?>
  <div class="flash flash-ok" style="background:#f0f9ff;border-color:#bae6fd;color:#0c4a6e;">
    <span><strong>Hospitals &amp; Dental Departments:</strong> Showing all <?= number_format($hospitalCnt) ?> multi-specialty hospitals, dental hospitals, and hospital dental departments across India for institutional consumables &amp; equipment supply.</span>
  </div>
<?php elseif ($tab === 'colleges'): ?>
  <div class="flash flash-ok" style="background:#ecfdf5;border-color:#a7f3d0;color:#065f46;">
    <span><strong>Full National Directory:</strong> Includes all <?= $collegeCnt ?> DCI-recognized full-time BDS/MDS dental colleges &amp; AIIMS CDER across India. Filter <strong>Has Direct Phone / Email</strong> for verified dean/admin direct lines, or check official DCI state councils under the third tab.</span>
  </div>
<?php endif; ?>

<?php if ($tab !== 'councils'): ?>
  <div id="addInstModal" class="hidden card card-pad">
    <h2 class="sec-title mb-3"><?= $tab === 'colleges' ? 'Add Dental College' : 'Add Dental Clinic / Chain' ?></h2>
    <form method="post" action="<?= app_url('action') ?>" class="form-grid cols-4">
      <input type="hidden" name="csrf_token" value="<?= h(csrf_token()) ?>" />
      <input type="hidden" name="act" value="<?= $tab === 'colleges' ? 'add_college' : 'add_clinic' ?>" />
      <input name="name" required placeholder="<?= $tab === 'colleges' ? 'College / Institute Name *' : 'Clinic / Chain Name *' ?>" class="inp col-span-2" />
      <input name="city" required placeholder="City *" class="inp" />
      <input name="state" required placeholder="State *" class="inp" />
      <?php if ($tab === 'colleges'): ?>
        <input name="mgmt_type" placeholder="Type (Govt / Private / Deemed)" class="inp" />
        <input name="courses" value="BDS & MDS (Full-Time)" placeholder="Courses (BDS / MDS)" class="inp" />
      <?php else: ?>
        <input name="clinic_type" placeholder="Type (Chain / Multi-Specialty)" class="inp" />
      <?php endif; ?>
      <input name="phone" placeholder="Phone / WhatsApp" class="inp" />
      <input name="email" placeholder="Email" class="inp" />
      <input name="website" placeholder="Website URL" class="inp" />
      <input name="address" placeholder="Street Address" class="inp col-span-2" />
      <input name="notes" placeholder="Notes / Seats / Branches" class="inp" />
      <button class="btn btn-primary">Save Entry</button>
    </form>
  </div>

  <?= render_mob_filter_toggle('instFilterForm', $activeFilters, app_url('institutions', ['tab' => $tab])) ?>

  <form method="get" id="instFilterForm" class="filter-bar <?= $activeFilters > 0 ? '' : 'mob-collapsed' ?>">
    <input type="hidden" name="page" value="institutions" />
    <input type="hidden" name="tab" value="<?= h($tab) ?>" />
    <input name="q" value="<?= h($q) ?>" placeholder="Search name, city, phone, email..." class="inp" />
    <?= render_multiselect('city', 'All Cities (' . count($cities) . ')', $cityOpts, $selCities, true) ?>
    <?= render_multiselect('state', 'All States (' . count($states) . ')', $stateOpts, $selStates, true) ?>
    <?= render_multiselect('itype', $tab === 'colleges' ? 'All Management' : 'All Clinic Types', $typeOpts, $selTypes, true) ?>
    <?= render_multiselect('hasc', 'Contact Availability', $contactOpts, $selContact, false) ?>
    <div class="flex-row filter-actions" style="flex-wrap:nowrap;">
      <button class="btn btn-primary" style="flex:1;">Apply Filters</button>
      <?php if ($activeFilters > 0): ?>
        <a href="<?= app_url('institutions', ['tab' => $tab]) ?>" class="btn btn-light">Reset</a>
      <?php endif; ?>
    </div>
  </form>

  <?= render_filter_chips('institutions', [
      ['key' => 'city', 'label' => 'City', 'values' => $selCities],
      ['key' => 'state', 'label' => 'State', 'values' => $selStates],
      ['key' => 'itype', 'label' => 'Type', 'values' => $selTypes],
      ['key' => 'hasc', 'label' => 'Contact', 'values' => $selContact, 'labels' => ['phone' => 'Has Phone', 'email' => 'Has Email']],
  ], ['q' => $q, 'tab' => $tab]) ?>
<?php endif; ?>

<?php if ($tab === 'clinics' || $tab === 'hospitals'): ?>
<div class="card">
  <div class="card-head">
    <h2 class="sec-title">Showing <?= count($items) ?> of <?= number_format($totalMatches) ?> Matching <?= $tab === 'hospitals' ? 'Hospitals' : 'Clinics' ?> (<?= number_format($totalTableCnt) ?> Total)</h2>
  </div>
  <div class="tbl-wrap">
    <table class="tbl tbl-mob">
      <thead>
        <tr>
          <th>Clinic / Network &amp; Type</th>
          <th>City / State</th>
          <th>Phone &amp; Email</th>
          <th>Address &amp; Coverage</th>
          <th>Outreach Stage</th>
          <th class="num">WhatsApp</th>
        </tr>
      </thead>
      <tbody>
        <?php if (empty($items)): ?>
          <tr><td colspan="6" class="muted tbl-empty">No clinics matched the selected filters.</td></tr>
        <?php endif; ?>
        <?php foreach ($items as $c):
          $wa = wa_link($c['phone'], "Hello {$c['name']}, we supply dental consumables, endo files, composites, and equipment at pan-India wholesale rates. Can we connect with your procurement team?");
        ?>
        <tr>
          <td>
            <div style="font-weight:600;color:#0f172a;"><?= h($c['name']) ?></div>
            <div class="muted"><?= h($c['clinic_type']) ?><?= $c['website'] ? ' · <a href="' . h($c['website']) . '" target="_blank">Website ↗</a>' : '' ?></div>
          </td>
          <td data-label="Location">
            <div><span style="font-weight:600;"><?= h($c['city']) ?></span><?= $c['state'] ? ', ' . h($c['state']) : '' ?></div>
          </td>
          <td data-label="Contact">
            <div>
              <div style="font-weight:600;"><?= h($c['phone'] ?: '-') ?></div>
              <?php if ($c['email']): ?><div class="muted"><?= h($c['email']) ?></div><?php endif; ?>
            </div>
          </td>
          <td data-label="Address" style="max-width:290px;">
            <div>
              <div><?= h($c['address'] ?: '-') ?></div>
              <?php if ($c['notes']): ?><div class="muted mt-1"><?= h($c['notes']) ?></div><?php endif; ?>
            </div>
          </td>
          <td data-label="Stage">
            <form method="post" action="<?= app_url('action') ?>" style="display:inline;">
              <input type="hidden" name="csrf_token" value="<?= h(csrf_token()) ?>" />
              <input type="hidden" name="act" value="update_clinic_stage" />
              <input type="hidden" name="id" value="<?= $c['id'] ?>" />
              <input type="hidden" name="return_url" value="<?= h($returnUrl) ?>" />
              <select name="deal_stage" onchange="this.form.submit()" class="inp" style="width:auto;padding:4px 8px;font-size:12px;">
                <?php foreach ($stages as $st): ?>
                  <option value="<?= h($st) ?>" <?= $c['deal_stage'] === $st ? 'selected' : '' ?>><?= h($st) ?></option>
                <?php endforeach; ?>
              </select>
            </form>
          </td>
          <td class="num mob-actions">
            <?php if ($wa): ?><a href="<?= h($wa) ?>" target="_blank" class="btn btn-wa btn-sm">WhatsApp</a><?php endif; ?>
          </td>
        </tr>
        <?php endforeach; ?>
      </tbody>
    </table>
  </div>
  <div class="card-head" style="background:#f8fafc;border-top:1px solid #e2e8f0;border-bottom:none;">
    <div class="muted">Page <?= $pg ?> of <?= $totalPages ?> (<?= number_format($totalMatches) ?> Clinics)</div>
    <div class="flex-row">
      <?php if ($pg > 1): ?>
        <a href="<?= app_url('institutions', array_merge($_GET, ['tab' => 'clinics', 'pg' => $pg - 1])) ?>" class="btn btn-light btn-sm">← Prev</a>
      <?php endif; ?>
      <?php if ($pg < $totalPages): ?>
        <a href="<?= app_url('institutions', array_merge($_GET, ['tab' => 'clinics', 'pg' => $pg + 1])) ?>" class="btn btn-light btn-sm">Next →</a>
      <?php endif; ?>
    </div>
  </div>
</div>

<?php elseif ($tab === 'colleges'): ?>
<div class="card">
  <div class="card-head">
    <h2 class="sec-title">Showing <?= count($items) ?> of <?= number_format($totalMatches) ?> Matching Dental Colleges (<?= $totalTableCnt ?> Total DCI/Apex)</h2>
  </div>
  <div class="tbl-wrap">
    <table class="tbl tbl-mob">
      <thead>
        <tr>
          <th>Dental College &amp; Course</th>
          <th>City / State</th>
          <th>Phone &amp; Email</th>
          <th>Address / Seats</th>
          <th>Outreach Stage</th>
          <th class="num">Actions</th>
        </tr>
      </thead>
      <tbody>
        <?php if (empty($items)): ?>
          <tr><td colspan="6" class="muted tbl-empty">No dental colleges matched the selected filters.</td></tr>
        <?php endif; ?>
        <?php foreach ($items as $co):
          $wa = wa_link($co['phone'], "Hello {$co['name']}, we supply wholesale BDS/MDS student kits, endodontic files, instruments, and consumables for dental colleges. May we share our institutional rate card?");
        ?>
        <tr>
          <td style="max-width:300px;">
            <div style="font-weight:600;color:#0f172a;"><?= h($co['name']) ?></div>
            <div class="muted">
              <span class="badge <?= str_contains($co['mgmt_type'], 'Govt') || str_contains($co['mgmt_type'], 'Government') || str_contains($co['mgmt_type'], 'Central') ? 'badge-green' : 'badge-blue' ?>"><?= h($co['mgmt_type']) ?></span>
              · <?= h($co['courses']) ?> · DCI #<?= h($co['dci_id']) ?>
            </div>
          </td>
          <td data-label="Location">
            <div><span style="font-weight:600;"><?= h($co['city'] ?: '-') ?></span><?= $co['state'] ? ', ' . h($co['state']) : '' ?></div>
          </td>
          <td data-label="Contact">
            <div>
              <div style="font-weight:600;"><?= h($co['phone'] ?: 'Via DCI / College Site') ?></div>
              <?php if ($co['email']): ?><div class="muted"><?= h($co['email']) ?></div><?php endif; ?>
              <?php if ($co['website']): ?><div class="muted"><a href="<?= h($co['website']) ?>" target="_blank"><?= h(preg_replace('#^https?://#', '', $co['website'])) ?> ↗</a></div><?php endif; ?>
            </div>
          </td>
          <td data-label="Details" style="max-width:250px;">
            <div>
              <div class="muted"><?= h($co['address']) ?></div>
              <?php if ($co['notes']): ?><div class="muted mt-1"><?= h($co['notes']) ?></div><?php endif; ?>
            </div>
          </td>
          <td data-label="Stage">
            <form method="post" action="<?= app_url('action') ?>" style="display:inline;">
              <input type="hidden" name="csrf_token" value="<?= h(csrf_token()) ?>" />
              <input type="hidden" name="act" value="update_college_stage" />
              <input type="hidden" name="id" value="<?= $co['id'] ?>" />
              <input type="hidden" name="return_url" value="<?= h($returnUrl) ?>" />
              <select name="deal_stage" onchange="this.form.submit()" class="inp" style="width:auto;padding:4px 8px;font-size:12px;">
                <?php foreach ($stages as $st): ?>
                  <option value="<?= h($st) ?>" <?= $co['deal_stage'] === $st ? 'selected' : '' ?>><?= h($st) ?></option>
                <?php endforeach; ?>
              </select>
            </form>
          </td>
          <td class="num mob-actions">
            <?php if ($wa): ?><a href="<?= h($wa) ?>" target="_blank" class="btn btn-wa btn-sm">WhatsApp</a><?php endif; ?>
            <?php if ($co['website']): ?><a href="<?= h($co['website']) ?>" target="_blank" class="btn btn-light btn-sm">Site ↗</a><?php endif; ?>
          </td>
        </tr>
        <?php endforeach; ?>
      </tbody>
    </table>
  </div>
  <div class="card-head" style="background:#f8fafc;border-top:1px solid #e2e8f0;border-bottom:none;">
    <div class="muted">Page <?= $pg ?> of <?= $totalPages ?> (<?= number_format($totalMatches) ?> Colleges)</div>
    <div class="flex-row">
      <?php if ($pg > 1): ?>
        <a href="<?= app_url('institutions', array_merge($_GET, ['tab' => 'colleges', 'pg' => $pg - 1])) ?>" class="btn btn-light btn-sm">← Prev</a>
      <?php endif; ?>
      <?php if ($pg < $totalPages): ?>
        <a href="<?= app_url('institutions', array_merge($_GET, ['tab' => 'colleges', 'pg' => $pg + 1])) ?>" class="btn btn-light btn-sm">Next →</a>
      <?php endif; ?>
    </div>
  </div>
</div>

<?php else: ?>
<div class="card">
  <div class="card-head">
    <h2 class="sec-title">Official National &amp; State Dental Councils Directory</h2>
  </div>
  <div class="tbl-wrap">
    <table class="tbl tbl-mob">
      <thead>
        <tr>
          <th>Dental Council</th>
          <th>City / State</th>
          <th>Phone &amp; Email</th>
          <th>Address</th>
          <th class="num">Portal</th>
        </tr>
      </thead>
      <tbody>
        <?php foreach ($items as $cn): ?>
        <tr>
          <td style="font-weight:600;color:#0f172a;"><?= h($cn['name']) ?></td>
          <td data-label="Location"><?= h($cn['city']) ?>, <?= h($cn['state']) ?></td>
          <td data-label="Contact">
            <div>
              <div style="font-weight:600;"><?= h($cn['phone']) ?></div>
              <div class="muted"><?= h($cn['email']) ?></div>
            </div>
          </td>
          <td data-label="Address" class="muted"><?= h($cn['address']) ?></td>
          <td class="num mob-actions">
            <?php if ($cn['website']): ?><a href="<?= h($cn['website']) ?>" target="_blank" class="btn btn-primary btn-sm">Open Portal ↗</a><?php endif; ?>
          </td>
        </tr>
        <?php endforeach; ?>
      </tbody>
    </table>
  </div>
</div>
<?php endif; ?>
