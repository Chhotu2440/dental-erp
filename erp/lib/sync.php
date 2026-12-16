<?php
declare(strict_types=1);

/**
 * Exports all mutable user tables (dealers, brand terms, quotes, history, logs, POs, roadmap, growth metrics)
 * into a compact JSON snapshot. Static 16,820-SKU library comes from seed_bundle.json.gz.
 */
function export_user_snapshot(PDO $pdo): array {
    $tables = [
        'dealers',
        'dealer_brand_terms',
        'dealer_quotes',
        'quote_history',
        'dealer_logs',
        'purchase_orders',
        'po_items',
        'roadmap_tasks',
        'growth_metrics',
    ];
    $data = ['exported_at' => date('c'), 'tables' => []];
    foreach ($tables as $t) {
        $data['tables'][$t] = $pdo->query("SELECT * FROM {$t}")->fetchAll();
    }
    return $data;
}

function restore_user_snapshot(PDO $pdo, array $snap): void {
    if (empty($snap['tables']) || !is_array($snap['tables'])) {
        throw new RuntimeException('Invalid snapshot format.');
    }
    $order = [
        'po_items',
        'purchase_orders',
        'dealer_logs',
        'quote_history',
        'dealer_quotes',
        'dealer_brand_terms',
        'dealers',
        'roadmap_tasks',
        'growth_metrics',
    ];
    $pdo->beginTransaction();
    try {
        foreach ($order as $t) {
            $pdo->exec("DELETE FROM {$t}");
        }
        $insertOrder = array_reverse($order);
        foreach ($insertOrder as $t) {
            $rows = $snap['tables'][$t] ?? [];
            if (empty($rows)) continue;
            $cols = array_keys($rows[0]);
            $placeholders = implode(',', array_fill(0, count($cols), '?'));
            $colList = implode(',', $cols);
            $stmt = $pdo->prepare("INSERT INTO {$t} ({$colList}) VALUES ({$placeholders})");
            foreach ($rows as $r) {
                $stmt->execute(array_values($r));
            }
        }
        $pdo->prepare("INSERT OR REPLACE INTO app_meta (key, value) VALUES ('last_restored_at', ?)")
            ->execute([date('c')]);
        $pdo->commit();
    } catch (Throwable $e) {
        $pdo->rollBack();
        throw $e;
    }
}

function gist_config(): array {
    $tok = trim((string)(getenv('GITHUB_TOKEN') ?: ''));
    $gid = trim((string)(getenv('GITHUB_GIST_ID') ?: ''));
    $skip = ['', 'none', 'skip', 'disabled', 'null', '-'];
    return [
        'token' => in_array(strtolower($tok), $skip, true) ? '' : $tok,
        'gist_id' => in_array(strtolower($gid), $skip, true) ? '' : $gid,
    ];
}

function push_snapshot_to_gist(PDO $pdo): array {
    $cfg = gist_config();
    if ($cfg['token'] === '' || $cfg['gist_id'] === '') {
        return ['ok' => false, 'msg' => 'GITHUB_TOKEN or GITHUB_GIST_ID env var not configured.'];
    }
    if (!function_exists('curl_init')) {
        return ['ok' => false, 'msg' => 'PHP cURL extension unavailable.'];
    }
    $snap = export_user_snapshot($pdo);
    $payload = json_encode([
        'description' => 'Dental ERP Auto-Backup Snapshot',
        'files' => [
            'dental_erp_snapshot.json' => [
                'content' => json_encode($snap, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT),
            ],
        ],
    ]);

    $ch = curl_init("https://api.github.com/gists/{$cfg['gist_id']}");
    curl_setopt_array($ch, [
        CURLOPT_CUSTOMREQUEST => 'PATCH',
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 12,
        CURLOPT_POSTFIELDS => $payload,
        CURLOPT_HTTPHEADER => [
            'Accept: application/vnd.github+json',
            'Authorization: Bearer ' . $cfg['token'],
            'User-Agent: Dental-ERP-Render-Sync',
            'Content-Type: application/json',
        ],
    ]);
    $resp = curl_exec($ch);
    $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $err = curl_error($ch);
    curl_close($ch);

    if ($code >= 200 && $code < 300) {
        $pdo->prepare("INSERT OR REPLACE INTO app_meta (key, value) VALUES ('last_gist_push', ?)")
            ->execute([date('c')]);
        return ['ok' => true, 'msg' => 'Snapshot synced to GitHub Gist at ' . date('H:i:s')];
    }
    return ['ok' => false, 'msg' => "Gist sync failed (HTTP {$code}): {$err} " . substr((string)$resp, 0, 160)];
}

function pull_snapshot_from_gist(PDO $pdo): array {
    $cfg = gist_config();
    if ($cfg['token'] === '' || $cfg['gist_id'] === '') {
        return ['ok' => false, 'msg' => 'GITHUB_TOKEN or GITHUB_GIST_ID env var not configured.'];
    }
    if (!function_exists('curl_init')) {
        return ['ok' => false, 'msg' => 'PHP cURL extension unavailable.'];
    }
    $ch = curl_init("https://api.github.com/gists/{$cfg['gist_id']}");
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 12,
        CURLOPT_HTTPHEADER => [
            'Accept: application/vnd.github+json',
            'Authorization: Bearer ' . $cfg['token'],
            'User-Agent: Dental-ERP-Render-Sync',
        ],
    ]);
    $resp = curl_exec($ch);
    $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);
    if ($code !== 200 || !$resp) {
        return ['ok' => false, 'msg' => "Could not fetch Gist (HTTP {$code})."];
    }
    $json = json_decode((string)$resp, true);
    $content = $json['files']['dental_erp_snapshot.json']['content'] ?? '';
    if (!$content) {
        return ['ok' => false, 'msg' => 'No dental_erp_snapshot.json found in Gist yet.'];
    }
    $snap = json_decode($content, true);
    if (!is_array($snap) || empty($snap['tables'])) {
        return ['ok' => false, 'msg' => 'Snapshot in Gist was invalid.'];
    }
    restore_user_snapshot($pdo, $snap);
    return ['ok' => true, 'msg' => 'Restored snapshot from GitHub Gist (' . ($snap['exported_at'] ?? '') . ').'];
}

function maybe_auto_restore_from_gist(PDO $pdo): void {
    $cfg = gist_config();
    if ($cfg['token'] !== '' && $cfg['gist_id'] !== '') {
        @pull_snapshot_from_gist($pdo);
    }
}

function maybe_auto_push_gist(PDO $pdo): void {
    $cfg = gist_config();
    if ($cfg['token'] !== '' && $cfg['gist_id'] !== '') {
        @push_snapshot_to_gist($pdo);
    }
}
