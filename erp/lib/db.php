<?php
declare(strict_types=1);

define('ERP_ROOT', dirname(__DIR__));
define('STORAGE_DIR', getenv('ERP_STORAGE_DIR') ?: (ERP_ROOT . DIRECTORY_SEPARATOR . 'storage'));
define('DB_PATH', STORAGE_DIR . DIRECTORY_SEPARATOR . 'dental_erp.db');
define('SEED_PATH', ERP_ROOT . DIRECTORY_SEPARATOR . 'seed' . DIRECTORY_SEPARATOR . 'seed_bundle.json.gz');

function get_db(): PDO {
    static $pdo = null;
    if ($pdo instanceof PDO) {
        return $pdo;
    }

    if (!is_dir(STORAGE_DIR)) {
        @mkdir(STORAGE_DIR, 0755, true);
    }

    $isNew = !file_exists(DB_PATH) || filesize(DB_PATH) === 0;
    $pdo = new PDO('sqlite:' . DB_PATH);
    $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    $pdo->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE, PDO::FETCH_ASSOC);
    $pdo->exec('PRAGMA journal_mode = WAL;');
    $pdo->exec('PRAGMA synchronous = NORMAL;');
    $pdo->exec('PRAGMA foreign_keys = ON;');
    $pdo->exec('PRAGMA busy_timeout = 5000;');

    ensure_schema($pdo);

    if ($isNew || !is_seeded($pdo)) {
        seed_database($pdo);
        // If running on Render Free ephemeral disk and GitHub Gist backup is configured, auto-restore user data
        if (function_exists('maybe_auto_restore_from_gist')) {
            maybe_auto_restore_from_gist($pdo);
        }
    } else {
        sync_seed_dealers_v2($pdo);
    }
    sync_seed_institutions($pdo);

    return $pdo;
}

function ensure_schema(PDO $pdo): void {
    $pdo->exec("
        CREATE TABLE IF NOT EXISTS app_meta (
            key TEXT PRIMARY KEY,
            value TEXT
        );

        CREATE TABLE IF NOT EXISTS products (
            product_id INTEGER PRIMARY KEY,
            sku TEXT,
            parent_id INTEGER,
            product_type TEXT,
            name TEXT,
            url TEXT,
            master_category TEXT,
            clinical_activity TEXT,
            product_group TEXT,
            l1_category TEXT,
            l2_category TEXT,
            brand_name TEXT,
            brand_label TEXT,
            is_inhouse INTEGER DEFAULT 0,
            mrp REAL DEFAULT 0,
            selling_price REAL DEFAULT 0,
            discount_pct REAL DEFAULT 0,
            gst_pct REAL DEFAULT 5,
            is_in_stock INTEGER DEFAULT 1,
            has_tier INTEGER DEFAULT 0,
            is_institute INTEGER DEFAULT 0,
            is_anchor INTEGER DEFAULT 0,
            is_oem_target INTEGER DEFAULT 0,
            image_url TEXT
        );
        CREATE INDEX IF NOT EXISTS idx_prod_brand ON products(brand_name);
        CREATE INDEX IF NOT EXISTS idx_prod_l1 ON products(l1_category);
        CREATE INDEX IF NOT EXISTS idx_prod_sku ON products(sku);
        CREATE INDEX IF NOT EXISTS idx_prod_name ON products(name);

        CREATE TABLE IF NOT EXISTS brands (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            brand_name TEXT UNIQUE,
            sku_count INTEGER DEFAULT 0,
            brand_label TEXT,
            is_inhouse INTEGER DEFAULT 0,
            is_international INTEGER DEFAULT 0,
            top_category TEXT,
            sourcing_strategy TEXT
        );

        CREATE TABLE IF NOT EXISTS dealers (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            city TEXT,
            state TEXT,
            hub_city TEXT,
            dealer_type TEXT,
            contact_person TEXT,
            phone TEXT,
            alt_phone TEXT,
            email TEXT,
            website TEXT,
            gstin TEXT,
            address TEXT,
            brands_handled TEXT,
            categories_handled TEXT,
            credit_days INTEGER DEFAULT 0,
            min_order_value REAL DEFAULT 0,
            reliability_rating REAL DEFAULT 4.0,
            deal_stage TEXT DEFAULT 'Prospected',
            next_followup_date TEXT,
            notes TEXT,
            created_at TEXT DEFAULT CURRENT_TIMESTAMP,
            updated_at TEXT DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS dealer_brand_terms (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            dealer_id INTEGER NOT NULL,
            brand_name TEXT,
            category_l1 TEXT,
            discount_off_mrp_pct REAL DEFAULT 0,
            freight_pct REAL DEFAULT 0,
            credit_days INTEGER DEFAULT 0,
            lead_time_days INTEGER DEFAULT 2,
            moq_amount REAL DEFAULT 0,
            status TEXT DEFAULT 'Pending Quote',
            notes TEXT,
            updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY(dealer_id) REFERENCES dealers(id) ON DELETE CASCADE
        );
        CREATE INDEX IF NOT EXISTS idx_dbt_brand ON dealer_brand_terms(brand_name);
        CREATE INDEX IF NOT EXISTS idx_dbt_cat ON dealer_brand_terms(category_l1);

        CREATE TABLE IF NOT EXISTS dealer_quotes (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            dealer_id INTEGER NOT NULL,
            product_id INTEGER NOT NULL,
            dealer_sku TEXT,
            base_cost REAL NOT NULL DEFAULT 0,
            gst_pct REAL DEFAULT 5,
            freight_per_unit REAL DEFAULT 0,
            landed_cost REAL NOT NULL DEFAULT 0,
            target_selling_price REAL DEFAULT 0,
            moq INTEGER DEFAULT 1,
            lead_time_days INTEGER DEFAULT 2,
            credit_days INTEGER DEFAULT 0,
            stock_status TEXT DEFAULT 'In Stock',
            valid_until TEXT,
            notes TEXT,
            updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
            UNIQUE(dealer_id, product_id),
            FOREIGN KEY(dealer_id) REFERENCES dealers(id) ON DELETE CASCADE,
            FOREIGN KEY(product_id) REFERENCES products(product_id) ON DELETE CASCADE
        );
        CREATE INDEX IF NOT EXISTS idx_dq_prod ON dealer_quotes(product_id);
        CREATE INDEX IF NOT EXISTS idx_dq_dealer ON dealer_quotes(dealer_id);

        CREATE TABLE IF NOT EXISTS quote_history (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            dealer_id INTEGER NOT NULL,
            product_id INTEGER NOT NULL,
            old_landed_cost REAL,
            new_landed_cost REAL NOT NULL,
            note TEXT,
            changed_at TEXT DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS dealer_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            dealer_id INTEGER NOT NULL,
            log_type TEXT DEFAULT 'Call',
            summary TEXT NOT NULL,
            outcome TEXT,
            followup_date TEXT,
            created_at TEXT DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY(dealer_id) REFERENCES dealers(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS purchase_orders (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            po_number TEXT NOT NULL,
            dealer_id INTEGER NOT NULL,
            status TEXT DEFAULT 'Draft',
            po_date TEXT,
            expected_date TEXT,
            payment_due_date TEXT,
            total_amount REAL DEFAULT 0,
            notes TEXT,
            created_at TEXT DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY(dealer_id) REFERENCES dealers(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS po_items (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            po_id INTEGER NOT NULL,
            product_id INTEGER,
            sku TEXT,
            product_name TEXT NOT NULL,
            qty INTEGER DEFAULT 1,
            unit_cost REAL DEFAULT 0,
            gst_pct REAL DEFAULT 5,
            line_total REAL DEFAULT 0,
            FOREIGN KEY(po_id) REFERENCES purchase_orders(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS roadmap_tasks (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            task_code TEXT UNIQUE,
            phase TEXT,
            workstream TEXT,
            action_step TEXT,
            owner TEXT,
            timeline TEXT,
            priority TEXT,
            status TEXT DEFAULT 'Not Started',
            exit_criteria TEXT,
            notes TEXT,
            updated_at TEXT DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS growth_metrics (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            entry_date TEXT NOT NULL,
            metric_type TEXT DEFAULT 'Sales',
            channel TEXT,
            orders_count INTEGER DEFAULT 0,
            gmv_amount REAL DEFAULT 0,
            cogs_amount REAL DEFAULT 0,
            marketing_spend REAL DEFAULT 0,
            notes TEXT,
            created_at TEXT DEFAULT CURRENT_TIMESTAMP
        );
    ");

    // Migrate existing DBs to include city & state on dealers and is_anchor on products
    $cols = $pdo->query("PRAGMA table_info(dealers)")->fetchAll(PDO::FETCH_COLUMN, 1);
    if (!in_array('city', $cols, true)) {
        $pdo->exec("ALTER TABLE dealers ADD COLUMN city TEXT DEFAULT ''");
    }
    if (!in_array('state', $cols, true)) {
        $pdo->exec("ALTER TABLE dealers ADD COLUMN state TEXT DEFAULT ''");
    }
    $pdo->exec("CREATE INDEX IF NOT EXISTS idx_dealers_city ON dealers(city)");
    $pdo->exec("CREATE INDEX IF NOT EXISTS idx_dealers_state ON dealers(state)");

    $pCols = $pdo->query("PRAGMA table_info(products)")->fetchAll(PDO::FETCH_COLUMN, 1);
    if (!in_array('is_anchor', $pCols, true)) {
        $pdo->exec("ALTER TABLE products ADD COLUMN is_anchor INTEGER DEFAULT 0");
    }
    if (!in_array('is_oem_target', $pCols, true)) {
        $pdo->exec("ALTER TABLE products ADD COLUMN is_oem_target INTEGER DEFAULT 0");
    }
    $pdo->exec("CREATE INDEX IF NOT EXISTS idx_prod_anchor ON products(is_anchor)");
    $pdo->exec("CREATE INDEX IF NOT EXISTS idx_prod_oem ON products(is_oem_target)");

    $pdo->exec("
        CREATE TABLE IF NOT EXISTS dental_clinics (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            city TEXT DEFAULT '',
            state TEXT DEFAULT '',
            clinic_type TEXT DEFAULT '',
            phone TEXT DEFAULT '',
            email TEXT DEFAULT '',
            website TEXT DEFAULT '',
            address TEXT DEFAULT '',
            deal_stage TEXT DEFAULT 'Prospected',
            notes TEXT DEFAULT '',
            created_at TEXT DEFAULT CURRENT_TIMESTAMP
        );
        CREATE INDEX IF NOT EXISTS idx_clinics_city ON dental_clinics(city);
        CREATE INDEX IF NOT EXISTS idx_clinics_state ON dental_clinics(state);

        CREATE TABLE IF NOT EXISTS dental_colleges (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            dci_id TEXT UNIQUE,
            name TEXT NOT NULL,
            city TEXT DEFAULT '',
            state TEXT DEFAULT '',
            mgmt_type TEXT DEFAULT '',
            courses TEXT DEFAULT '',
            phone TEXT DEFAULT '',
            email TEXT DEFAULT '',
            website TEXT DEFAULT '',
            address TEXT DEFAULT '',
            deal_stage TEXT DEFAULT 'Prospected',
            notes TEXT DEFAULT '',
            created_at TEXT DEFAULT CURRENT_TIMESTAMP
        );
        CREATE INDEX IF NOT EXISTS idx_colleges_city ON dental_colleges(city);
        CREATE INDEX IF NOT EXISTS idx_colleges_state ON dental_colleges(state);

        CREATE TABLE IF NOT EXISTS dental_councils (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            city TEXT DEFAULT '',
            state TEXT DEFAULT '',
            phone TEXT DEFAULT '',
            email TEXT DEFAULT '',
            website TEXT DEFAULT '',
            address TEXT DEFAULT ''
        );
    ");
}

function is_seeded(PDO $pdo): bool {
    $cnt = (int)$pdo->query('SELECT COUNT(*) FROM products')->fetchColumn();
    return $cnt > 0;
}

function seed_database(PDO $pdo): void {
    if (!file_exists(SEED_PATH)) {
        return;
    }
    @set_time_limit(180);
    @ini_set('memory_limit', '256M');
    $raw = gzdecode((string)file_get_contents(SEED_PATH));
    if (!$raw) return;
    $bundle = json_decode($raw, true);
    if (!is_array($bundle)) return;

    $pdo->beginTransaction();
    try {
        if ((int)$pdo->query('SELECT COUNT(*) FROM products')->fetchColumn() === 0) {
            $stmtP = $pdo->prepare("
                INSERT OR IGNORE INTO products (
                    product_id, sku, parent_id, product_type, name, url, master_category,
                    clinical_activity, product_group, l1_category, l2_category, brand_name,
                    brand_label, is_inhouse, mrp, selling_price, discount_pct, gst_pct,
                    is_in_stock, has_tier, is_institute, is_anchor, is_oem_target, image_url
                ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
            ");
            foreach ($bundle['products'] ?? [] as $p) {
                $stmtP->execute([
                    $p['product_id'], $p['sku'], $p['parent_id'], $p['product_type'],
                    $p['name'], $p['url'], $p['master_category'], $p['clinical_activity'],
                    $p['product_group'], $p['l1_category'], $p['l2_category'], $p['brand_name'],
                    $p['brand_label'], $p['is_inhouse'], $p['mrp'], $p['selling_price'],
                    $p['discount_pct'], $p['gst_pct'], $p['is_in_stock'], $p['has_tier'],
                    $p['is_institute'], (int)($p['is_anchor'] ?? 0), (int)($p['is_oem_target'] ?? 0), $p['image_url'],
                ]);
            }
        }

        if ((int)$pdo->query('SELECT COUNT(*) FROM brands')->fetchColumn() === 0) {
            $stmtB = $pdo->prepare("
                INSERT OR IGNORE INTO brands (brand_name, sku_count, brand_label, is_inhouse, is_international, top_category, sourcing_strategy)
                VALUES (?,?,?,?,?,?,?)
            ");
            foreach ($bundle['brands'] ?? [] as $b) {
                $stmtB->execute([
                    $b['brand_name'], $b['sku_count'], $b['brand_label'],
                    $b['is_inhouse'], $b['is_international'], $b['top_category'], $b['sourcing_strategy'],
                ]);
            }
        }

        if ((int)$pdo->query('SELECT COUNT(*) FROM dealers')->fetchColumn() === 0) {
            $stmtD = $pdo->prepare("
                INSERT INTO dealers (
                    name, city, state, hub_city, dealer_type, contact_person, phone, alt_phone, email, website,
                    address, brands_handled, categories_handled, credit_days, min_order_value,
                    reliability_rating, deal_stage, notes
                ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
            ");
            foreach ($bundle['dealers'] ?? [] as $d) {
                $stmtD->execute([
                    $d['name'], $d['city'] ?? '', $d['state'] ?? '', $d['hub_city'], $d['dealer_type'], $d['contact_person'],
                    $d['phone'], $d['alt_phone'], $d['email'], $d['website'],
                    $d['address'], $d['brands_handled'], $d['categories_handled'],
                    $d['credit_days'], $d['min_order_value'], $d['reliability_rating'],
                    $d['deal_stage'], $d['notes'],
                ]);
            }

            // Seed initial brand-to-dealer relationship mappings (0% discount = Pending Quote until negotiated)
            $dealerIds = $pdo->query("SELECT id, name FROM dealers")->fetchAll();
            $dMap = [];
            foreach ($dealerIds as $di) $dMap[$di['name']] = (int)$di['id'];
            $initTerms = [
                ['Libral Traders Pvt. Ltd.', 'Mani', 'Endodontics', 0, 15, 2, 'Pending Quote', 'Verify wholesale slab'],
                ['Libral Traders Pvt. Ltd.', 'DPI', 'Prosthodontics', 0, 15, 2, 'Pending Quote', 'Verify wholesale slab'],
                ['Libral Traders Pvt. Ltd.', 'Prime Dental Products', 'Restorative', 0, 15, 2, 'Pending Quote', 'Verify wholesale slab'],
                ['Libral Traders Pvt. Ltd.', 'MAARC', 'Restorative', 0, 15, 2, 'Pending Quote', 'Verify wholesale slab'],
                ['Ruby Dental Pvt. Ltd.', 'GDC', 'Instruments', 0, 7, 1, 'Pending Quote', 'Paiwalan wholesale counter'],
                ['Ruby Dental Pvt. Ltd.', 'Oracraft', 'Instruments', 0, 7, 1, 'Pending Quote', 'Paiwalan wholesale counter'],
                ['Ruby Dental Pvt. Ltd.', 'GC', 'Restorative', 0, 7, 1, 'Pending Quote', 'Check batch & expiry'],
                ['Unicorn Denmart Ltd.', 'NSK', 'Equipments', 0, 0, 3, 'Pending Quote', 'Official India partner'],
                ['Orikam Healthcare India Pvt. Ltd.', 'Woodpecker', 'Equipments', 0, 15, 2, 'Pending Quote', 'Gurugram importer'],
                ['Ashoosons (API Dental Products)', 'API', 'Instruments', 0, 21, 2, 'Pending Quote', 'Direct Wazirpur factory'],
                ['GDC Fine Crafted Dental', 'GDC', 'Instruments', 0, 30, 4, 'Pending Quote', 'Direct Hoshiarpur factory'],
                ['Pyrax Polymers', 'Pyrax', 'Restorative', 0, 30, 3, 'Pending Quote', 'Roorkee direct factory'],
                ['Prevest DenPro Ltd.', 'Prevest DenPro', 'Restorative', 0, 30, 4, 'Pending Quote', 'Jammu manufacturer'],
                ['Dental Avenue India Pvt. Ltd.', 'Hu-Friedy', 'Implantology', 0, 15, 2, 'Pending Quote', 'Gurugram corporate dealer'],
                ['Hyderabad Dental Depot', 'Dentsply', 'Endodontics', 0, 15, 3, 'Pending Quote', 'Authorized Hyderabad stockist'],
                ['Hyderabad Dental Depot', 'GC', 'Restorative', 0, 15, 3, 'Pending Quote', 'Authorized Hyderabad stockist'],
                ['KCK Dental Pvt. Ltd.', '3M ESPE', 'Restorative', 0, 15, 4, 'Pending Quote', 'Pan-India distributor'],
                ['KCK Dental Pvt. Ltd.', 'Ivoclar Vivadent', 'Restorative', 0, 15, 4, 'Pending Quote', 'Pan-India distributor'],
            ];
            $stmtT = $pdo->prepare("
                INSERT INTO dealer_brand_terms (dealer_id, brand_name, category_l1, discount_off_mrp_pct, credit_days, lead_time_days, status, notes)
                VALUES (?,?,?,?,?,?,?,?)
            ");
            foreach ($initTerms as $it) {
                if (isset($dMap[$it[0]])) {
                    $stmtT->execute([$dMap[$it[0]], $it[1], $it[2], $it[3], $it[4], $it[5], $it[6], $it[7]]);
                }
            }
        }

        if ((int)$pdo->query('SELECT COUNT(*) FROM roadmap_tasks')->fetchColumn() === 0) {
            $stmtR = $pdo->prepare("
                INSERT OR IGNORE INTO roadmap_tasks (task_code, phase, workstream, action_step, owner, timeline, priority, status, exit_criteria)
                VALUES (?,?,?,?,?,?,?,?,?)
            ");
            foreach ($bundle['roadmap'] ?? [] as $r) {
                $stmtR->execute($r);
            }
        }

        $pdo->prepare("INSERT OR REPLACE INTO app_meta (key, value) VALUES ('seeded_at', ?)")
            ->execute([date('c')]);
        $pdo->prepare("INSERT OR REPLACE INTO app_meta (key, value) VALUES ('dealer_seed_v', '5')")
            ->execute();
        $pdo->commit();
    } catch (Throwable $e) {
        $pdo->rollBack();
        throw $e;
    }
}

function sync_seed_dealers_v2(PDO $pdo): void {
    $v = (string)($pdo->query("SELECT value FROM app_meta WHERE key = 'dealer_seed_v'")->fetchColumn() ?: '');
    if ($v === '5' || !file_exists(SEED_PATH)) {
        return;
    }
    $raw = gzdecode((string)file_get_contents(SEED_PATH));
    if (!$raw) return;
    $bundle = json_decode($raw, true);
    if (!is_array($bundle)) return;

    $existing = [];
    foreach ($pdo->query("SELECT id, name FROM dealers")->fetchAll() as $r) {
        $existing[strtolower(trim((string)$r['name']))] = (int)$r['id'];
    }
    $updCity = $pdo->prepare("UPDATE dealers SET city=?, state=? WHERE id=? AND (city IS NULL OR city='')");
    $insD = $pdo->prepare("
        INSERT INTO dealers (
            name, city, state, hub_city, dealer_type, contact_person, phone, alt_phone, email, website,
            address, brands_handled, categories_handled, credit_days, min_order_value,
            reliability_rating, deal_stage, notes
        ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
    ");
    $pdo->beginTransaction();
    try {
        foreach ($bundle['dealers'] ?? [] as $d) {
            $key = strtolower(trim((string)$d['name']));
            if (isset($existing[$key])) {
                $updCity->execute([$d['city'] ?? '', $d['state'] ?? '', $existing[$key]]);
            } else {
                $insD->execute([
                    $d['name'], $d['city'] ?? '', $d['state'] ?? '', $d['hub_city'], $d['dealer_type'], $d['contact_person'],
                    $d['phone'], $d['alt_phone'], $d['email'], $d['website'],
                    $d['address'], $d['brands_handled'], $d['categories_handled'],
                    $d['credit_days'], $d['min_order_value'], $d['reliability_rating'],
                    $d['deal_stage'], $d['notes'],
                ]);
            }
        }
        $pdo->prepare("INSERT OR REPLACE INTO app_meta (key, value) VALUES ('dealer_seed_v', '5')")->execute();
        $pdo->commit();
    } catch (Throwable $e) {
        $pdo->rollBack();
    }
}

function sync_seed_institutions(PDO $pdo): void {
    $v = (string)($pdo->query("SELECT value FROM app_meta WHERE key = 'inst_seed_v'")->fetchColumn() ?: '');
    $cCnt = (int)$pdo->query("SELECT COUNT(*) FROM dental_colleges")->fetchColumn();
    if (($v === '19' && $cCnt > 0) || !file_exists(SEED_PATH)) {
        return;
    }
    @set_time_limit(180);
    @ini_set('memory_limit', '256M');
    $raw = gzdecode((string)file_get_contents(SEED_PATH));
    if (!$raw) return;
    $bundle = json_decode($raw, true);
    if (!is_array($bundle)) return;

    $pdo->beginTransaction();
    try {
        $existingCl = [];
        foreach ($pdo->query("SELECT id, name, city FROM dental_clinics")->fetchAll() as $clRow) {
            $ck = strtolower(trim((string)$clRow['name'])) . '|' . strtolower(trim((string)$clRow['city']));
            $existingCl[$ck] = (int)$clRow['id'];
        }
        $insCl = $pdo->prepare("
            INSERT INTO dental_clinics (name, city, state, clinic_type, phone, email, website, address, deal_stage, notes)
            VALUES (?,?,?,?,?,?,?,?,?,?)
        ");
        $updCl = $pdo->prepare("
            UPDATE dental_clinics SET
              phone = CASE WHEN ? != '' THEN ? ELSE phone END,
              email = CASE WHEN ? != '' THEN ? ELSE email END,
              website = CASE WHEN ? != '' THEN ? ELSE website END,
              address = CASE WHEN ? != '' THEN ? ELSE address END
            WHERE id = ?
        ");
        foreach ($bundle['clinics'] ?? [] as $c) {
            $k = strtolower(trim((string)$c['name'])) . '|' . strtolower(trim((string)($c['city'] ?? '')));
            $ph = (string)($c['phone'] ?? '');
            $em = (string)($c['email'] ?? '');
            $wb = (string)($c['website'] ?? '');
            $ad = (string)($c['address'] ?? '');
            if (!isset($existingCl[$k])) {
                $existingCl[$k] = -1;
                $insCl->execute([
                    $c['name'], $c['city'] ?? '', $c['state'] ?? '', $c['clinic_type'] ?? '',
                    $ph, $em, $wb, $ad,
                    $c['deal_stage'] ?? 'Prospected', $c['notes'] ?? '',
                ]);
            } elseif ($existingCl[$k] > 0) {
                $updCl->execute([$ph, $ph, $em, $em, $wb, $wb, $ad, $ad, $existingCl[$k]]);
            }
        }
        $insCo = $pdo->prepare("
            INSERT INTO dental_colleges (dci_id, name, city, state, mgmt_type, courses, phone, email, website, address, deal_stage, notes)
            VALUES (?,?,?,?,?,?,?,?,?,?,?,?)
            ON CONFLICT(dci_id) DO UPDATE SET
              name=excluded.name, city=excluded.city, state=excluded.state,
              mgmt_type=excluded.mgmt_type, courses=excluded.courses,
              phone=excluded.phone, email=excluded.email, website=excluded.website,
              address=excluded.address, notes=excluded.notes
        ");
        foreach ($bundle['colleges'] ?? [] as $co) {
            $insCo->execute([
                $co['dci_id'] ?? '', $co['name'], $co['city'] ?? '', $co['state'] ?? '',
                $co['mgmt_type'] ?? '', $co['courses'] ?? '', $co['phone'] ?? '', $co['email'] ?? '',
                $co['website'] ?? '', $co['address'] ?? '', $co['deal_stage'] ?? 'Prospected', $co['notes'] ?? '',
            ]);
        }
        $existingCn = [];
        foreach ($pdo->query("SELECT id, name FROM dental_councils")->fetchAll() as $cnRow) {
            $existingCn[strtolower(trim((string)$cnRow['name']))] = (int)$cnRow['id'];
        }
        $insCn = $pdo->prepare("
            INSERT INTO dental_councils (name, city, state, phone, email, website, address)
            VALUES (?,?,?,?,?,?,?)
        ");
        foreach ($bundle['councils'] ?? [] as $cn) {
            if (!isset($existingCn[strtolower(trim((string)$cn['name']))])) {
                $insCn->execute([
                    $cn['name'], $cn['city'] ?? '', $cn['state'] ?? '', $cn['phone'] ?? '',
                    $cn['email'] ?? '', $cn['website'] ?? '', $cn['address'] ?? '',
                ]);
            }
        }
        $insRm = $pdo->prepare("
            INSERT INTO roadmap_tasks (task_code, phase, workstream, action_step, owner, timeline, priority, status, exit_criteria)
            VALUES (?,?,?,?,?,?,?,?,?)
            ON CONFLICT(task_code) DO UPDATE SET
              status=CASE WHEN task_code LIKE 'DC-%' OR task_code IN ('P1-01','P1-02','P1-03','P2-02','P3-01') THEN excluded.status ELSE roadmap_tasks.status END,
              exit_criteria=CASE WHEN task_code LIKE 'DC-%' OR task_code IN ('P1-01','P1-02','P1-03','P2-02','P3-01') THEN excluded.exit_criteria ELSE roadmap_tasks.exit_criteria END
        ");
        foreach ($bundle['roadmap'] ?? [] as $r) {
            $insRm->execute($r);
        }
        $anchorIds = $bundle['anchor_ids'] ?? [];
        if (!empty($anchorIds)) {
            $pdo->exec("UPDATE products SET is_anchor = 0");
            $updAnchor = $pdo->prepare("UPDATE products SET is_anchor = 1 WHERE product_id = ?");
            foreach ($anchorIds as $aid) {
                $updAnchor->execute([(int)$aid]);
            }
        }
        $oemIds = $bundle['oem_target_ids'] ?? [];
        if (!empty($oemIds)) {
            $pdo->exec("UPDATE products SET is_oem_target = 0");
            $updOem = $pdo->prepare("UPDATE products SET is_oem_target = 1 WHERE product_id = ?");
            foreach ($oemIds as $oid) {
                $updOem->execute([(int)$oid]);
            }
        }
        $dIdByName = [];
        foreach ($pdo->query("SELECT id, name FROM dealers")->fetchAll() as $dr) {
            $dIdByName[strtolower(trim((string)$dr['name']))] = (int)$dr['id'];
        }
        $existingBt = [];
        foreach ($pdo->query("SELECT dealer_id, brand_name, category_l1 FROM dealer_brand_terms")->fetchAll() as $bt) {
            $existingBt[(int)$bt['dealer_id'] . '|' . strtolower(trim((string)$bt['brand_name'])) . '|' . strtolower(trim((string)$bt['category_l1']))] = true;
        }
        $insBt = $pdo->prepare("
            INSERT INTO dealer_brand_terms (dealer_id, brand_name, category_l1, discount_off_mrp_pct, credit_days, lead_time_days, status, notes)
            VALUES (?,?,?,?,?,?,?,?)
        ");
        foreach ($bundle['brand_terms'] ?? [] as $bt) {
            $did = $dIdByName[strtolower(trim((string)($bt['dealer_name'] ?? '')))] ?? 0;
            if ($did <= 0) continue;
            $tk = $did . '|' . strtolower(trim((string)($bt['brand_name'] ?? ''))) . '|' . strtolower(trim((string)($bt['category_l1'] ?? '')));
            if (!isset($existingBt[$tk])) {
                $existingBt[$tk] = true;
                $insBt->execute([
                    $did, $bt['brand_name'] ?? '', $bt['category_l1'] ?? '',
                    (float)($bt['discount_off_mrp_pct'] ?? 0), (int)($bt['credit_days'] ?? 15),
                    (int)($bt['lead_time_days'] ?? 3), $bt['status'] ?? 'Pending Quote', $bt['notes'] ?? '',
                ]);
            }
        }
        $pdo->prepare("INSERT OR REPLACE INTO app_meta (key, value) VALUES ('inst_seed_v', '19')")->execute();
        $pdo->commit();
    } catch (Throwable $e) {
        $pdo->rollBack();
    }
}

/**
 * Best-Value Comparator for any product:
 * Combines exact SKU quotes (dealer_quotes) AND active Brand/Category discount terms (dealer_brand_terms)
 * and ranks all candidate dealers by either Lowest Landed Cost (L1) or Best Value Score.
 */
function get_best_value_offers(PDO $pdo, array $product, string $rankBy = 'value'): array {
    $pid = (int)$product['product_id'];
    $mrp = (float)$product['mrp'];
    $sellPrice = (float)$product['selling_price'];
    $gstPct = (float)($product['gst_pct'] ?: 5);
    $brand = (string)$product['brand_name'];
    $catL1 = (string)$product['l1_category'];

    $offers = [];

    // 1. Exact SKU Quotes
    $stmt = $pdo->prepare("
        SELECT q.*, d.name AS dealer_name, d.hub_city, d.phone, d.reliability_rating, d.deal_stage, d.credit_days AS dealer_credit_days
        FROM dealer_quotes q
        JOIN dealers d ON d.id = q.dealer_id
        WHERE q.product_id = ?
    ");
    $stmt->execute([$pid]);
    $exactDealerIds = [];
    foreach ($stmt->fetchAll() as $q) {
        $exactDealerIds[(int)$q['dealer_id']] = true;
        $target = (float)$q['target_selling_price'] > 0 ? (float)$q['target_selling_price'] : $sellPrice;
        $qGst = (float)($q['gst_pct'] ?: $gstPct);
        $landed = (float)$q['landed_cost'];
        $m = compute_margin_metrics($target, $qGst, $landed);
        $credit = (int)($q['credit_days'] ?: $q['dealer_credit_days']);
        $lead = max(1, (int)$q['lead_time_days']);
        $rel = (float)($q['reliability_rating'] ?: 4.0);

        // Value Score: Margin% bonus + credit liquidity bonus + reliability - delivery delay penalty
        $valueScore = $m['margin_pct'] + ($credit * 0.12) + ($rel * 1.5) - ($lead * 0.4);

        $offers[] = [
            'source' => 'Exact SKU Quote',
            'quote_id' => (int)$q['id'],
            'dealer_id' => (int)$q['dealer_id'],
            'dealer_name' => $q['dealer_name'],
            'hub_city' => $q['hub_city'],
            'phone' => $q['phone'],
            'deal_stage' => $q['deal_stage'],
            'reliability' => $rel,
            'base_cost' => (float)$q['base_cost'],
            'freight' => (float)$q['freight_per_unit'],
            'landed_cost' => $landed,
            'gst_pct' => $qGst,
            'moq' => (int)$q['moq'],
            'credit_days' => $credit,
            'lead_time_days' => $lead,
            'stock_status' => $q['stock_status'],
            'valid_until' => $q['valid_until'],
            'margin_rs' => $m['margin_rs'],
            'margin_pct' => $m['margin_pct'],
            'value_score' => round($valueScore, 2),
            'notes' => $q['notes'],
        ];
    }

    // 2. Brand / Category Agreement Estimates (for dealers with agreed discount_off_mrp_pct > 0)
    $stmtT = $pdo->prepare("
        SELECT t.*, d.name AS dealer_name, d.hub_city, d.phone, d.reliability_rating, d.deal_stage
        FROM dealer_brand_terms t
        JOIN dealers d ON d.id = t.dealer_id
        WHERE (LOWER(t.brand_name) = LOWER(?) AND ? != '')
           OR (LOWER(t.category_l1) = LOWER(?) AND ? != '')
    ");
    $stmtT->execute([$brand, $brand, $catL1, $catL1]);
    foreach ($stmtT->fetchAll() as $t) {
        $did = (int)$t['dealer_id'];
        if (isset($exactDealerIds[$did])) {
            continue; // Exact SKU quote supersedes general brand/category estimate for same dealer
        }
        $disc = (float)$t['discount_off_mrp_pct'];
        if ($disc <= 0 || $mrp <= 0) {
            // Still surface mapped dealer as "Mapped (Quote Pending)"
            $offers[] = [
                'source' => 'Brand/Cat Mapped (Pending %)',
                'quote_id' => null,
                'dealer_id' => $did,
                'dealer_name' => $t['dealer_name'],
                'hub_city' => $t['hub_city'],
                'phone' => $t['phone'],
                'deal_stage' => $t['deal_stage'],
                'reliability' => (float)$t['reliability_rating'],
                'base_cost' => null,
                'freight' => 0.0,
                'landed_cost' => null,
                'gst_pct' => $gstPct,
                'moq' => 1,
                'credit_days' => (int)$t['credit_days'],
                'lead_time_days' => (int)$t['lead_time_days'],
                'stock_status' => $t['status'],
                'valid_until' => '',
                'margin_rs' => null,
                'margin_pct' => null,
                'value_score' => -9999.0,
                'notes' => ($t['brand_name'] ?: $t['category_l1']) . ' | ' . ($t['notes'] ?? ''),
            ];
            continue;
        }
        // Estimate ex-GST landed cost from MRP discount
        $estIncl = $mrp * (1.0 - $disc / 100.0);
        $estBaseEx = $estIncl / (1.0 + $gstPct / 100.0);
        $estFreight = $estBaseEx * ((float)$t['freight_pct'] / 100.0);
        $landed = round($estBaseEx + $estFreight, 2);
        $m = compute_margin_metrics($sellPrice, $gstPct, $landed);
        $credit = (int)$t['credit_days'];
        $lead = max(1, (int)$t['lead_time_days']);
        $rel = (float)($t['reliability_rating'] ?: 4.0);
        $valueScore = $m['margin_pct'] + ($credit * 0.12) + ($rel * 1.5) - ($lead * 0.4) - 1.0; // slight preference to exact quote

        $offers[] = [
            'source' => 'Est. via ' . ($t['brand_name'] ? "Brand ({$disc}% off MRP)" : "Category ({$disc}% off MRP)"),
            'quote_id' => null,
            'dealer_id' => $did,
            'dealer_name' => $t['dealer_name'],
            'hub_city' => $t['hub_city'],
            'phone' => $t['phone'],
            'deal_stage' => $t['deal_stage'],
            'reliability' => $rel,
            'base_cost' => round($estBaseEx, 2),
            'freight' => round($estFreight, 2),
            'landed_cost' => $landed,
            'gst_pct' => $gstPct,
            'moq' => 1,
            'credit_days' => $credit,
            'lead_time_days' => $lead,
            'stock_status' => $t['status'],
            'valid_until' => '',
            'margin_rs' => $m['margin_rs'],
            'margin_pct' => $m['margin_pct'],
            'value_score' => round($valueScore, 2),
            'notes' => $t['notes'] ?? '',
        ];
    }

    usort($offers, function (array $a, array $b) use ($rankBy): int {
        $aHas = $a['landed_cost'] !== null;
        $bHas = $b['landed_cost'] !== null;
        if ($aHas !== $bHas) return $bHas <=> $aHas;
        if (!$aHas && !$bHas) return strcmp($a['dealer_name'], $b['dealer_name']);
        if ($rankBy === 'cost') {
            return $a['landed_cost'] <=> $b['landed_cost'];
        }
        return $b['value_score'] <=> $a['value_score'];
    });

    return $offers;
}
