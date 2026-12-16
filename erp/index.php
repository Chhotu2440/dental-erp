<?php
declare(strict_types=1);

session_start();

require_once __DIR__ . '/lib/helpers.php';
require_once __DIR__ . '/lib/sync.php';
require_once __DIR__ . '/lib/db.php';

$page = (string)($_GET['page'] ?? 'dashboard');

$authUser = getenv('ERP_USER') ?: 'admin';
$authPass = getenv('ERP_PASS') ?: 'dental2026';

// Logout
if ($page === 'logout') {
    session_destroy();
    redirect(app_url('login'));
}

// Login POST / GET
if ($page === 'login' || empty($_SESSION['erp_logged_in'])) {
    $loginError = '';
    if ($_SERVER['REQUEST_METHOD'] === 'POST' && $page === 'login') {
        verify_csrf();
        $u = trim((string)($_POST['username'] ?? ''));
        $p = (string)($_POST['password'] ?? '');
        if (hash_equals($authUser, $u) && hash_equals($authPass, $p)) {
            $_SESSION['erp_logged_in'] = true;
            $_SESSION['erp_user'] = $u;
            redirect(app_url('dashboard'));
        }
        $loginError = 'Invalid username or password.';
    }
    require __DIR__ . '/views/login.php';
    exit;
}

$pdo = get_db();

// Binary / CSV Downloads
if ($page === 'export_template') {
    $brand = trim((string)($_GET['brand'] ?? ''));
    header('Content-Type: text/csv; charset=utf-8');
    header('Content-Disposition: attachment; filename="dealer_quote_template_' . ($brand ? preg_replace('/[^a-zA-Z0-9_-]+/', '_', $brand) : 'popular') . '.csv"');
    $out = fopen('php://output', 'w');
    fputcsv($out, ['sku', 'product_name', 'brand_name', 'mrp', 'dentalkart_selling_price', 'base_cost', 'gst_pct', 'freight', 'moq', 'credit_days', 'valid_until', 'notes']);
    if ($brand !== '') {
        $st = $pdo->prepare("SELECT sku, name, brand_name, mrp, selling_price, gst_pct FROM products WHERE brand_name = ? ORDER BY is_in_stock DESC, product_id ASC LIMIT 500");
        $st->execute([$brand]);
    } else {
        $st = $pdo->query("SELECT sku, name, brand_name, mrp, selling_price, gst_pct FROM products WHERE is_in_stock = 1 ORDER BY has_tier DESC, product_id ASC LIMIT 200");
    }
    foreach ($st->fetchAll() as $r) {
        fputcsv($out, [$r['sku'], $r['name'], $r['brand_name'], $r['mrp'], $r['selling_price'], '', $r['gst_pct'], 0, 1, 15, '', '']);
    }
    fclose($out);
    exit;
}

if ($page === 'export_anchor_rfq') {
    header('Content-Type: text/csv; charset=utf-8');
    header('Content-Disposition: attachment; filename="anchor_1500_rfq_template_' . date('Ymd') . '.csv"');
    $out = fopen('php://output', 'w');
    fputcsv($out, ['sku', 'product_name', 'brand_name', 'clinical_activity', 'l1_category', 'mrp', 'dentalkart_selling_price', 'base_cost', 'gst_pct', 'freight', 'moq', 'credit_days', 'valid_until', 'notes']);
    $st = $pdo->query("SELECT sku, name, brand_name, clinical_activity, l1_category, mrp, selling_price, gst_pct FROM products WHERE is_anchor = 1 ORDER BY clinical_activity ASC, brand_name ASC, name ASC");
    foreach ($st->fetchAll() as $r) {
        fputcsv($out, [$r['sku'], $r['name'], $r['brand_name'], $r['clinical_activity'], $r['l1_category'], $r['mrp'], $r['selling_price'], '', $r['gst_pct'], 0, 1, 15, '', 'Anchor 1500 RFQ']);
    }
    fclose($out);
    exit;
}

if ($page === 'export_oem_top100') {
    header('Content-Type: text/csv; charset=utf-8');
    header('Content-Disposition: attachment; filename="oem_top_100_own_brand_targets_' . date('Ymd') . '.csv"');
    $out = fopen('php://output', 'w');
    fwrite($out, "\xEF\xBB\xBF");
    fputcsv($out, ['SKU', 'Product Name', 'Benchmark Competitor Brand', 'Clinical Activity', 'L1 Category', 'Product Group', 'MRP', 'Dentalkart Selling Incl GST', 'GST %', 'Benchmark SP Ex-GST', 'Target OEM Cost @ 45% GM', 'Stretch OEM Cost @ 50% GM', 'Suggested Own-Brand SP Ex-GST (-5%)', 'OEM Quote Ex-GST (Fill)', 'Catalog URL']);
    $st = $pdo->query("SELECT sku, name, brand_name, clinical_activity, l1_category, product_group, mrp, selling_price, gst_pct, url FROM products WHERE is_oem_target = 1 ORDER BY clinical_activity ASC, brand_name ASC, product_id ASC");
    foreach ($st->fetchAll() as $r) {
        $sp = (float)$r['selling_price'];
        $gst = (float)($r['gst_pct'] ?: 5);
        $spEx = round($sp / (1.0 + $gst / 100.0), 2);
        fputcsv($out, [
            $r['sku'], $r['name'], $r['brand_name'], $r['clinical_activity'], $r['l1_category'], $r['product_group'],
            $r['mrp'], $sp, $gst, $spEx, round($spEx * 0.55, 2), round($spEx * 0.50, 2), round($spEx * 0.95, 2), '', $r['url']
        ]);
    }
    fclose($out);
    exit;
}

if ($page === 'export_dealer_rfq') {
    $did = (int)($_GET['dealer_id'] ?? 0);
    $dSt = $pdo->prepare("SELECT * FROM dealers WHERE id = ?");
    $dSt->execute([$did]);
    $dl = $dSt->fetch();
    if (!$dl) {
        flash('error', 'Dealer not found.');
        redirect(app_url('dealers'));
    }
    $btSt = $pdo->prepare("SELECT DISTINCT brand_name FROM dealer_brand_terms WHERE dealer_id = ? AND brand_name != ''");
    $btSt->execute([$did]);
    $mappedBrands = $btSt->fetchAll(PDO::FETCH_COLUMN);
    $slug = preg_replace('/[^a-zA-Z0-9_-]+/', '_', (string)$dl['name']);
    header('Content-Type: text/csv; charset=utf-8');
    header('Content-Disposition: attachment; filename="rfq_' . trim($slug, '_') . '_' . date('Ymd') . '.csv"');
    $out = fopen('php://output', 'w');
    fputcsv($out, ['sku', 'product_name', 'brand_name', 'l1_category', 'mrp', 'dentalkart_selling_price', 'base_cost', 'gst_pct', 'freight', 'moq', 'credit_days', 'valid_until', 'notes']);
    if (!empty($mappedBrands)) {
        $ph = implode(',', array_fill(0, count($mappedBrands), '?'));
        $st = $pdo->prepare("SELECT sku, name, brand_name, l1_category, mrp, selling_price, gst_pct FROM products WHERE is_in_stock = 1 AND brand_name IN ({$ph}) ORDER BY is_anchor DESC, has_tier DESC, product_id ASC LIMIT 500");
        $st->execute($mappedBrands);
    } else {
        $st = $pdo->query("SELECT sku, name, brand_name, l1_category, mrp, selling_price, gst_pct FROM products WHERE is_anchor = 1 ORDER BY product_id ASC LIMIT 250");
    }
    $cd = (int)($dl['credit_days'] ?: 15);
    foreach ($st->fetchAll() as $r) {
        fputcsv($out, [$r['sku'], $r['name'], $r['brand_name'], $r['l1_category'], $r['mrp'], $r['selling_price'], '', $r['gst_pct'], 0, 1, $cd, '', 'RFQ for ' . $dl['name']]);
    }
    fclose($out);
    exit;
}

if ($page === 'export_best_value') {
    header('Content-Type: text/csv; charset=utf-8');
    header('Content-Disposition: attachment; filename="best_value_sourcing_report_' . date('Ymd') . '.csv"');
    $out = fopen('php://output', 'w');
    fputcsv($out, ['SKU', 'Product Name', 'Brand', 'Category', 'MRP', 'Dentalkart Price', 'GST %', 'L1 Best Dealer', 'L1 Source', 'L1 Landed Cost (Ex-GST)', 'Est Margin Rs', 'Est Margin %', 'Credit Days', 'L2 Runner Up']);
    $rows = $pdo->query("SELECT DISTINCT p.* FROM products p JOIN dealer_quotes q ON q.product_id = p.product_id ORDER BY p.brand_name, p.name")->fetchAll();
    foreach ($rows as $p) {
        $offers = array_values(array_filter(get_best_value_offers($pdo, $p, 'value'), fn($x) => $x['landed_cost'] !== null));
        $l1 = $offers[0] ?? null;
        $l2 = $offers[1] ?? null;
        if (!$l1) continue;
        fputcsv($out, [
            $p['sku'], $p['name'], $p['brand_name'], $p['l1_category'], $p['mrp'], $p['selling_price'], $p['gst_pct'],
            $l1['dealer_name'], $l1['source'], $l1['landed_cost'], $l1['margin_rs'], $l1['margin_pct'], $l1['credit_days'],
            $l2 ? ($l2['dealer_name'] . ' (' . $l2['landed_cost'] . ')') : '',
        ]);
    }
    fclose($out);
    exit;
}

if ($page === 'download_snapshot') {
    $snap = export_user_snapshot($pdo);
    header('Content-Type: application/json; charset=utf-8');
    header('Content-Disposition: attachment; filename="dental_erp_snapshot_' . date('Ymd_His') . '.json"');
    echo json_encode($snap, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT);
    exit;
}

if ($page === 'export_clinics' || $page === 'export_colleges') {
    $isCol = $page === 'export_colleges';
    $fname = $isCol ? 'india_dci_dental_colleges_' : 'india_dental_clinics_';
    header('Content-Type: text/csv; charset=utf-8');
    header('Content-Disposition: attachment; filename="' . $fname . date('Ymd') . '.csv"');
    $out = fopen('php://output', 'w');
    if ($isCol) {
        fputcsv($out, ['DCI ID', 'College Name', 'City', 'State', 'Management Type', 'Full-Time Courses', 'Phone', 'Email', 'Website', 'Address', 'Outreach Stage', 'Notes']);
        foreach ($pdo->query("SELECT dci_id, name, city, state, mgmt_type, courses, phone, email, website, address, deal_stage, notes FROM dental_colleges ORDER BY CASE WHEN phone!='' OR email!='' THEN 0 ELSE 1 END, state ASC, city ASC, name ASC") as $r) {
            fputcsv($out, array_values($r));
        }
    } else {
        fputcsv($out, ['Clinic / Chain Name', 'City', 'State', 'Type', 'Phone', 'Email', 'Website', 'Address', 'Outreach Stage', 'Notes']);
        foreach ($pdo->query("SELECT name, city, state, clinic_type, phone, email, website, address, deal_stage, notes FROM dental_clinics ORDER BY state ASC, city ASC, name ASC") as $r) {
            fputcsv($out, array_values($r));
        }
    }
    fclose($out);
    exit;
}

if ($page === 'export_ncr_clinics') {
    $seg = (string)($_GET['segment'] ?? 'ncr');
    $cities = $seg === 'tier1'
        ? ['Mumbai', 'Navi Mumbai', 'Thane', 'Pune', 'Bengaluru', 'Hyderabad', 'Secunderabad', 'Chennai']
        : ['New Delhi', 'Delhi', 'Gurugram', 'Noida', 'Greater Noida', 'Faridabad', 'Ghaziabad'];
    $ph = implode(',', array_fill(0, count($cities), '?'));
    $fname = ($seg === 'tier1' ? 'tier1_metro_phone_clinics_' : 'delhi_ncr_outreach_clinics_') . date('Ymd') . '.csv';
    header('Content-Type: text/csv; charset=utf-8');
    header('Content-Disposition: attachment; filename="' . $fname . '"');
    $out = fopen('php://output', 'w');
    fwrite($out, "\xEF\xBB\xBF");
    fputcsv($out, ['Clinic / Chain Name', 'City', 'State', 'Type', 'Phone', 'WhatsApp Pitch URL', 'Email', 'Address', 'Website', 'Outreach Stage']);
    $sql = "SELECT name, city, state, clinic_type, phone, email, address, website, deal_stage FROM dental_clinics WHERE city IN ({$ph}) " . ($seg === 'tier1' ? "AND trim(coalesce(phone,'')) != '' " : '') . "ORDER BY CASE WHEN trim(coalesce(phone,'')) != '' THEN 0 ELSE 1 END, city ASC, name ASC";
    $st = $pdo->prepare($sql);
    $st->execute($cities);
    foreach ($st->fetchAll() as $r) {
        $wa = wa_link($r['phone'], "Namaste {$r['name']}, we supply genuine GST-billed dental consumables & instruments across {$r['city']} at 15-35% off MRP. Can we share our clinic rate card on WhatsApp?");
        fputcsv($out, [$r['name'], $r['city'], $r['state'], $r['clinic_type'], $r['phone'], $wa, $r['email'], $r['address'], $r['website'], $r['deal_stage']]);
    }
    fclose($out);
    exit;
}

if ($page === 'export_hospitals') {
    header('Content-Type: text/csv; charset=utf-8');
    header('Content-Disposition: attachment; filename="all_india_dental_hospitals_' . date('Ymd') . '.csv"');
    $out = fopen('php://output', 'w');
    fwrite($out, "\xEF\xBB\xBF");
    fputcsv($out, ['Hospital / Dental Unit Name', 'City', 'State', 'Type', 'Phone', 'WhatsApp Pitch URL', 'Email', 'Address', 'Website', 'Outreach Stage', 'Notes']);
    $sql = "SELECT name, city, state, clinic_type, phone, email, address, website, deal_stage, notes FROM dental_clinics WHERE LOWER(name || ' ' || clinic_type || ' ' || coalesce(notes,'')) LIKE '%hospital%' ORDER BY CASE WHEN trim(coalesce(phone,'')) != '' THEN 0 ELSE 1 END, state ASC, city ASC, name ASC";
    foreach ($pdo->query($sql) as $r) {
        $wa = wa_link($r['phone'], "Namaste Dental Dept / Procurement at {$r['name']} ({$r['city']}). We supply GST-billed dental consumables, endo files, surgical instruments & sterilization packs at hospital rate-contract pricing. Can we connect?");
        fputcsv($out, [$r['name'], $r['city'], $r['state'], $r['clinic_type'], $r['phone'], $wa, $r['email'], $r['address'], $r['website'], $r['deal_stage'], $r['notes']]);
    }
    fclose($out);
    exit;
}

if ($page === 'export_ncr_colleges') {
    $cities = ['New Delhi', 'Delhi', 'Gurugram', 'Faridabad', 'Ghaziabad', 'Greater Noida', 'Modinagar', 'Meerut', 'Rohtak', 'Bahadurgarh'];
    $ph = implode(',', array_fill(0, count($cities), '?'));
    header('Content-Type: text/csv; charset=utf-8');
    header('Content-Disposition: attachment; filename="ncr_dental_colleges_student_kits_' . date('Ymd') . '.csv"');
    $out = fopen('php://output', 'w');
    fwrite($out, "\xEF\xBB\xBF");
    fputcsv($out, ['DCI ID', 'College Name', 'City', 'State', 'Management Type', 'Courses', 'Phone', 'WhatsApp Pitch URL', 'Email', 'Address', 'Website', 'Outreach Stage']);
    $st = $pdo->prepare("SELECT dci_id, name, city, state, mgmt_type, courses, phone, email, address, website, deal_stage FROM dental_colleges WHERE city IN ({$ph}) ORDER BY city ASC, name ASC");
    $st->execute($cities);
    foreach ($st->fetchAll() as $r) {
        $wa = wa_link($r['phone'], "Greetings Purchase Dept at {$r['name']} ({$r['city']}). We supply pre-packed BDS/MDS Student Clinical Kits & bulk dept consumables with GST invoicing. May we send our kit quote?");
        fputcsv($out, [$r['dci_id'], $r['name'], $r['city'], $r['state'], $r['mgmt_type'], $r['courses'], $r['phone'], $wa, $r['email'], $r['address'], $r['website'], $r['deal_stage']]);
    }
    fclose($out);
    exit;
}

if ($page === 'download_db') {
    if (!file_exists(DB_PATH)) {
        flash('error', 'Database file not found.');
        redirect(app_url('backup'));
    }
    $pdo->exec('PRAGMA wal_checkpoint(TRUNCATE);');
    header('Content-Type: application/octet-stream');
    header('Content-Disposition: attachment; filename="dental_erp_' . date('Ymd_His') . '.db"');
    header('Content-Length: ' . filesize(DB_PATH));
    readfile(DB_PATH);
    exit;
}

// Handle POST Actions
if ($page === 'action' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    verify_csrf();
    $act = (string)($_POST['act'] ?? '');
    $syncAfter = true;

    try {
        if ($act === 'add_dealer') {
            $stmt = $pdo->prepare("
                INSERT INTO dealers (name, city, state, hub_city, dealer_type, contact_person, phone, email, gstin, address, brands_handled, categories_handled, credit_days, min_order_value, deal_stage, notes)
                VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
            ");
            $stmt->execute([
                trim((string)$_POST['name']),
                trim((string)($_POST['city'] ?? '')),
                trim((string)($_POST['state'] ?? '')),
                trim((string)($_POST['hub_city'] ?? '')),
                trim((string)($_POST['dealer_type'] ?? '')),
                trim((string)($_POST['contact_person'] ?? '')),
                trim((string)($_POST['phone'] ?? '')),
                trim((string)($_POST['email'] ?? '')),
                trim((string)($_POST['gstin'] ?? '')),
                trim((string)($_POST['address'] ?? '')),
                trim((string)($_POST['brands_handled'] ?? '')),
                trim((string)($_POST['categories_handled'] ?? '')),
                (int)($_POST['credit_days'] ?? 0),
                (float)($_POST['min_order_value'] ?? 0),
                trim((string)($_POST['deal_stage'] ?? 'Prospected')),
                trim((string)($_POST['notes'] ?? '')),
            ]);
            $newId = (int)$pdo->lastInsertId();
            maybe_auto_push_gist($pdo);
            flash('ok', 'Dealer added successfully.');
            redirect(app_url('dealer', ['id' => $newId]));
        }

        if ($act === 'update_dealer') {
            $did = (int)$_POST['dealer_id'];
            $pdo->prepare("
                UPDATE dealers
                SET deal_stage=?, contact_person=?, phone=?, email=?, gstin=?, credit_days=?, min_order_value=?, reliability_rating=?, next_followup_date=?, city=?, state=?, hub_city=?, brands_handled=?, notes=?, updated_at=CURRENT_TIMESTAMP
                WHERE id=?
            ")->execute([
                trim((string)$_POST['deal_stage']),
                trim((string)$_POST['contact_person']),
                trim((string)$_POST['phone']),
                trim((string)$_POST['email']),
                trim((string)$_POST['gstin']),
                (int)$_POST['credit_days'],
                (float)$_POST['min_order_value'],
                (float)$_POST['reliability_rating'],
                trim((string)$_POST['next_followup_date']),
                trim((string)($_POST['city'] ?? '')),
                trim((string)($_POST['state'] ?? '')),
                trim((string)$_POST['hub_city']),
                trim((string)$_POST['brands_handled']),
                trim((string)$_POST['notes']),
                $did,
            ]);
            maybe_auto_push_gist($pdo);
            flash('ok', 'Dealer profile updated.');
            redirect(app_url('dealer', ['id' => $did]));
        }

        if ($act === 'add_brand_term') {
            $did = (int)$_POST['dealer_id'];
            $disc = (float)($_POST['discount_off_mrp_pct'] ?? 0);
            $status = $disc > 0 ? 'Agreed' : 'Pending Quote';
            $pdo->prepare("
                INSERT INTO dealer_brand_terms (dealer_id, brand_name, category_l1, discount_off_mrp_pct, credit_days, status, notes)
                VALUES (?,?,?,?,?,?,?)
            ")->execute([
                $did,
                trim((string)($_POST['brand_name'] ?? '')),
                trim((string)($_POST['category_l1'] ?? '')),
                $disc,
                (int)($_POST['credit_days'] ?? 0),
                $status,
                trim((string)($_POST['notes'] ?? '')),
            ]);
            maybe_auto_push_gist($pdo);
            flash('ok', 'Brand/Category agreement saved.');
            redirect(app_url('dealer', ['id' => $did]));
        }

        if ($act === 'del_brand_term') {
            $did = (int)$_POST['dealer_id'];
            $pdo->prepare("DELETE FROM dealer_brand_terms WHERE id = ? AND dealer_id = ?")->execute([(int)$_POST['term_id'], $did]);
            maybe_auto_push_gist($pdo);
            flash('ok', 'Agreement removed.');
            redirect(app_url('dealer', ['id' => $did]));
        }

        if ($act === 'add_dealer_log') {
            $did = (int)$_POST['dealer_id'];
            $fdate = trim((string)($_POST['followup_date'] ?? ''));
            $pdo->prepare("INSERT INTO dealer_logs (dealer_id, log_type, summary, outcome, followup_date) VALUES (?,?,?,?,?)")
                ->execute([$did, trim((string)$_POST['log_type']), trim((string)$_POST['summary']), trim((string)($_POST['outcome'] ?? '')), $fdate]);
            if ($fdate !== '') {
                $pdo->prepare("UPDATE dealers SET next_followup_date = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?")->execute([$fdate, $did]);
            }
            maybe_auto_push_gist($pdo);
            flash('ok', 'Outreach log recorded.');
            redirect(app_url('dealer', ['id' => $did]));
        }

        if ($act === 'save_quote') {
            $pid = (int)$_POST['product_id'];
            $did = (int)$_POST['dealer_id'];
            $base = (float)$_POST['base_cost'];
            $freight = (float)($_POST['freight_per_unit'] ?? 0);
            $landed = round($base + $freight, 2);
            $gst = (float)($_POST['gst_pct'] ?? 5);
            $target = (float)($_POST['target_selling_price'] ?? 0);
            $moq = max(1, (int)($_POST['moq'] ?? 1));
            $credit = (int)($_POST['credit_days'] ?? 0);
            $lead = max(1, (int)($_POST['lead_time_days'] ?? 2));
            $valid = trim((string)($_POST['valid_until'] ?? ''));
            $notes = trim((string)($_POST['notes'] ?? ''));

            $oldStmt = $pdo->prepare("SELECT landed_cost FROM dealer_quotes WHERE dealer_id = ? AND product_id = ?");
            $oldStmt->execute([$did, $pid]);
            $old = $oldStmt->fetchColumn();

            $pdo->prepare("
                INSERT INTO dealer_quotes (dealer_id, product_id, base_cost, gst_pct, freight_per_unit, landed_cost, target_selling_price, moq, lead_time_days, credit_days, valid_until, notes, updated_at)
                VALUES (?,?,?,?,?,?,?,?,?,?,?,?,CURRENT_TIMESTAMP)
                ON CONFLICT(dealer_id, product_id) DO UPDATE SET
                  base_cost=excluded.base_cost, gst_pct=excluded.gst_pct, freight_per_unit=excluded.freight_per_unit,
                  landed_cost=excluded.landed_cost, target_selling_price=excluded.target_selling_price, moq=excluded.moq,
                  lead_time_days=excluded.lead_time_days, credit_days=excluded.credit_days, valid_until=excluded.valid_until,
                  notes=excluded.notes, updated_at=CURRENT_TIMESTAMP
            ")->execute([$did, $pid, $base, $gst, $freight, $landed, $target, $moq, $lead, $credit, $valid, $notes]);

            $pdo->prepare("INSERT INTO quote_history (dealer_id, product_id, old_landed_cost, new_landed_cost, note) VALUES (?,?,?,?,?)")
                ->execute([$did, $pid, $old !== false ? (float)$old : null, $landed, $notes]);

            maybe_auto_push_gist($pdo);
            flash('ok', 'Dealer quote saved & Best Value ranking updated.');
            redirect(app_url('product', ['id' => $pid]));
        }

        if ($act === 'import_quotes_csv') {
            $did = (int)$_POST['dealer_id'];
            if (empty($_FILES['csv_file']['tmp_name'])) {
                flash('error', 'Please upload a valid CSV file.');
                redirect(app_url('import'));
            }
            $fh = fopen($_FILES['csv_file']['tmp_name'], 'r');
            $hdr = fgetcsv($fh);
            if (!$hdr) {
                flash('error', 'Empty CSV file.');
                redirect(app_url('import'));
            }
            $cols = array_map(fn($c) => strtolower(trim((string)$c)), $hdr);
            $idx = array_flip($cols);
            if (!isset($idx['sku']) || !isset($idx['base_cost'])) {
                flash('error', 'CSV must contain at least "sku" and "base_cost" columns.');
                redirect(app_url('import'));
            }
            $skuLookup = $pdo->prepare("SELECT product_id, gst_pct, selling_price FROM products WHERE LOWER(sku) = LOWER(?) LIMIT 1");
            $upsert = $pdo->prepare("
                INSERT INTO dealer_quotes (dealer_id, product_id, base_cost, gst_pct, freight_per_unit, landed_cost, target_selling_price, moq, credit_days, valid_until, notes, updated_at)
                VALUES (?,?,?,?,?,?,?,?,?,?,?,CURRENT_TIMESTAMP)
                ON CONFLICT(dealer_id, product_id) DO UPDATE SET
                  base_cost=excluded.base_cost, gst_pct=excluded.gst_pct, freight_per_unit=excluded.freight_per_unit,
                  landed_cost=excluded.landed_cost, moq=excluded.moq, credit_days=excluded.credit_days,
                  valid_until=excluded.valid_until, notes=excluded.notes, updated_at=CURRENT_TIMESTAMP
            ");
            $imported = 0;
            $skipped = 0;
            $pdo->beginTransaction();
            while (($row = fgetcsv($fh)) !== false) {
                $sku = trim((string)($row[$idx['sku']] ?? ''));
                $rawCost = trim((string)($row[$idx['base_cost']] ?? ''));
                if ($sku === '' || $rawCost === '' || !is_numeric($rawCost)) {
                    $skipped++;
                    continue;
                }
                $skuLookup->execute([$sku]);
                $prod = $skuLookup->fetch();
                if (!$prod) {
                    $skipped++;
                    continue;
                }
                $base = (float)$rawCost;
                $freight = isset($idx['freight']) && is_numeric($row[$idx['freight']] ?? '') ? (float)$row[$idx['freight']] : 0.0;
                $gst = isset($idx['gst_pct']) && is_numeric($row[$idx['gst_pct']] ?? '') ? (float)$row[$idx['gst_pct']] : (float)$prod['gst_pct'];
                $moq = isset($idx['moq']) && is_numeric($row[$idx['moq']] ?? '') ? max(1, (int)$row[$idx['moq']]) : 1;
                $cred = isset($idx['credit_days']) && is_numeric($row[$idx['credit_days']] ?? '') ? (int)$row[$idx['credit_days']] : 15;
                $valid = isset($idx['valid_until']) ? trim((string)($row[$idx['valid_until']] ?? '')) : '';
                $note = isset($idx['notes']) ? trim((string)($row[$idx['notes']] ?? '')) : 'CSV import';
                $upsert->execute([$did, (int)$prod['product_id'], $base, $gst, $freight, round($base + $freight, 2), (float)$prod['selling_price'], $moq, $cred, $valid, $note]);
                $imported++;
            }
            $pdo->commit();
            fclose($fh);
            maybe_auto_push_gist($pdo);
            flash('ok', "Imported {$imported} SKU quotes successfully (skipped {$skipped} blank/unmatched rows).");
            redirect(app_url('dealer', ['id' => $did]));
        }

        if ($act === 'quick_po') {
            $did = (int)$_POST['dealer_id'];
            $pid = (int)$_POST['product_id'];
            $qty = max(1, (int)$_POST['qty']);
            $ucost = (float)$_POST['unit_cost'];
            $pStmt = $pdo->prepare("SELECT sku, name, gst_pct FROM products WHERE product_id = ?");
            $pStmt->execute([$pid]);
            $p = $pStmt->fetch();
            $dStmt = $pdo->prepare("SELECT credit_days FROM dealers WHERE id = ?");
            $dStmt->execute([$did]);
            $cd = (int)$dStmt->fetchColumn();
            $poDate = date('Y-m-d');
            $dueDate = date('Y-m-d', strtotime("+{$cd} days"));
            $lineTot = round($qty * $ucost * (1 + ((float)$p['gst_pct'] / 100)), 2);
            $poNum = 'PO-' . date('ymd') . '-' . rand(100, 999);
            $pdo->prepare("INSERT INTO purchase_orders (po_number, dealer_id, status, po_date, payment_due_date, total_amount, notes) VALUES (?,?,?,?,?,?,?)")
                ->execute([$poNum, $did, 'Draft', $poDate, $dueDate, $lineTot, $p['name'] . " x{$qty}"]);
            $poId = (int)$pdo->lastInsertId();
            $pdo->prepare("INSERT INTO po_items (po_id, product_id, sku, product_name, qty, unit_cost, gst_pct, line_total) VALUES (?,?,?,?,?,?,?,?)")
                ->execute([$poId, $pid, $p['sku'], $p['name'], $qty, $ucost, (float)$p['gst_pct'], $lineTot]);
            maybe_auto_push_gist($pdo);
            flash('ok', "Created Draft {$poNum} for " . inr($lineTot, 2) . ".");
            redirect(app_url('orders'));
        }

        if ($act === 'create_po') {
            $did = (int)$_POST['dealer_id'];
            $poDate = trim((string)($_POST['po_date'] ?: date('Y-m-d')));
            $dStmt = $pdo->prepare("SELECT credit_days FROM dealers WHERE id = ?");
            $dStmt->execute([$did]);
            $cd = (int)$dStmt->fetchColumn();
            $due = date('Y-m-d', strtotime($poDate . " +{$cd} days"));
            $poNum = 'PO-' . date('ymd') . '-' . rand(100, 999);
            $pdo->prepare("INSERT INTO purchase_orders (po_number, dealer_id, status, po_date, payment_due_date, total_amount, notes) VALUES (?,?,?,?,?,?,?)")
                ->execute([$poNum, $did, 'Draft', $poDate, $due, (float)$_POST['total_amount'], trim((string)($_POST['notes'] ?? ''))]);
            maybe_auto_push_gist($pdo);
            flash('ok', "Created {$poNum}.");
            redirect(app_url('orders'));
        }

        if ($act === 'update_po_status') {
            $pdo->prepare("UPDATE purchase_orders SET status = ? WHERE id = ?")->execute([$_POST['status'], (int)$_POST['po_id']]);
            maybe_auto_push_gist($pdo);
            flash('ok', 'PO status updated.');
            redirect(app_url('orders'));
        }

        if ($act === 'update_task') {
            $pdo->prepare("UPDATE roadmap_tasks SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?")->execute([$_POST['status'], (int)$_POST['task_id']]);
            maybe_auto_push_gist($pdo);
            flash('ok', 'Roadmap milestone updated.');
            redirect(app_url('orders'));
        }

        if ($act === 'add_growth') {
            $pdo->prepare("INSERT INTO growth_metrics (entry_date, channel, orders_count, gmv_amount, cogs_amount, marketing_spend, notes) VALUES (?,?,?,?,?,?,?)")
                ->execute([
                    $_POST['entry_date'],
                    trim((string)$_POST['channel']),
                    (int)($_POST['orders_count'] ?? 0),
                    (float)($_POST['gmv_amount'] ?? 0),
                    (float)($_POST['cogs_amount'] ?? 0),
                    (float)($_POST['marketing_spend'] ?? 0),
                    trim((string)($_POST['notes'] ?? '')),
                ]);
            maybe_auto_push_gist($pdo);
            flash('ok', 'Growth entry logged.');
            redirect(app_url('orders'));
        }

        if ($act === 'restore_snapshot') {
            if (empty($_FILES['snapshot_file']['tmp_name'])) {
                flash('error', 'Please select a valid .json snapshot file.');
                redirect(app_url('backup'));
            }
            $snap = json_decode((string)file_get_contents($_FILES['snapshot_file']['tmp_name']), true);
            restore_user_snapshot($pdo, $snap ?: []);
            maybe_auto_push_gist($pdo);
            flash('ok', 'Snapshot restored successfully.');
            redirect(app_url('backup'));
        }

        if ($act === 'gist_push') {
            $res = push_snapshot_to_gist($pdo);
            flash($res['ok'] ? 'ok' : 'error', $res['msg']);
            redirect(app_url('backup'));
        }

        if ($act === 'gist_pull') {
            $res = pull_snapshot_from_gist($pdo);
            flash($res['ok'] ? 'ok' : 'error', $res['msg']);
            redirect(app_url('backup'));
        }

        if ($act === 'add_clinic') {
            $pdo->prepare("
                INSERT INTO dental_clinics (name, city, state, clinic_type, phone, email, website, address, deal_stage, notes)
                VALUES (?,?,?,?,?,?,?,?,?,?)
            ")->execute([
                trim((string)$_POST['name']),
                trim((string)($_POST['city'] ?? '')),
                trim((string)($_POST['state'] ?? '')),
                trim((string)($_POST['clinic_type'] ?? 'Dental Clinic')),
                trim((string)($_POST['phone'] ?? '')),
                trim((string)($_POST['email'] ?? '')),
                trim((string)($_POST['website'] ?? '')),
                trim((string)($_POST['address'] ?? '')),
                trim((string)($_POST['deal_stage'] ?? 'Prospected')),
                trim((string)($_POST['notes'] ?? '')),
            ]);
            flash('ok', 'Dental clinic added.');
            redirect(app_url('institutions', ['tab' => 'clinics']));
        }

        if ($act === 'update_clinic_stage') {
            $pdo->prepare("UPDATE dental_clinics SET deal_stage = ? WHERE id = ?")
                ->execute([trim((string)$_POST['deal_stage']), (int)$_POST['id']]);
            flash('ok', 'Clinic outreach stage updated.');
            redirect((string)($_POST['return_url'] ?: app_url('institutions', ['tab' => 'clinics'])));
        }

        if ($act === 'add_college') {
            $dci = trim((string)($_POST['dci_id'] ?? '')) ?: ('CUSTOM-' . time());
            $pdo->prepare("
                INSERT INTO dental_colleges (dci_id, name, city, state, mgmt_type, courses, phone, email, website, address, deal_stage, notes)
                VALUES (?,?,?,?,?,?,?,?,?,?,?,?)
            ")->execute([
                $dci,
                trim((string)$_POST['name']),
                trim((string)($_POST['city'] ?? '')),
                trim((string)($_POST['state'] ?? '')),
                trim((string)($_POST['mgmt_type'] ?? 'Private / Deemed / Trust')),
                trim((string)($_POST['courses'] ?? 'BDS & MDS (Full-Time)')),
                trim((string)($_POST['phone'] ?? '')),
                trim((string)($_POST['email'] ?? '')),
                trim((string)($_POST['website'] ?? '')),
                trim((string)($_POST['address'] ?? '')),
                trim((string)($_POST['deal_stage'] ?? 'Prospected')),
                trim((string)($_POST['notes'] ?? '')),
            ]);
            flash('ok', 'Dental college added.');
            redirect(app_url('institutions', ['tab' => 'colleges']));
        }

        if ($act === 'update_college_stage') {
            $pdo->prepare("UPDATE dental_colleges SET deal_stage = ? WHERE id = ?")
                ->execute([trim((string)$_POST['deal_stage']), (int)$_POST['id']]);
            flash('ok', 'College outreach stage updated.');
            redirect((string)($_POST['return_url'] ?: app_url('institutions', ['tab' => 'colleges'])));
        }
    } catch (Throwable $e) {
        flash('error', 'Action failed: ' . $e->getMessage());
        redirect(app_url('dashboard'));
    }
}

// Render Page View
$viewMap = [
    'dashboard' => ['views/dashboard.php', 'Dashboard · Dental ERP'],
    'products' => ['views/products.php', 'Best Value & SKUs · Dental ERP'],
    'product' => ['views/product_detail.php', 'SKU Best-Value Comparator · Dental ERP'],
    'dealers' => ['views/dealers.php', 'Dealers CRM · Dental ERP'],
    'dealer' => ['views/dealer_detail.php', 'Dealer Cockpit · Dental ERP'],
    'institutions' => ['views/institutions.php', 'Clinics & Dental Colleges · Dental ERP'],
    'compare' => ['views/compare.php', 'Quote Matrix (L1) · Dental ERP'],
    'import' => ['views/import.php', 'Import / Export CSV · Dental ERP'],
    'orders' => ['views/orders.php', 'POs & Growth Plan · Dental ERP'],
    'backup' => ['views/backup.php', 'Backup & Hosting · Dental ERP'],
];

if (!isset($viewMap[$page])) {
    $page = 'dashboard';
}

$currentPage = $page;
[$viewFile, $pageTitle] = $viewMap[$page];

ob_start();
require __DIR__ . '/' . $viewFile;
$contentHtml = ob_get_clean();

require __DIR__ . '/views/layout.php';
