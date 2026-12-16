<?php
declare(strict_types=1);

function h(?string $s): string {
    return htmlspecialchars((string)$s, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

function inr(float|int|null $n, int $dec = 0): string {
    if ($n === null) return '-';
    return '₹' . number_format((float)$n, $dec);
}

function wa_link(?string $phone, string $msg = ''): string {
    $raw = trim((string)$phone);
    if ($raw === '') return '';
    $parts = preg_split('/[\/,;\|\n]+/', $raw) ?: [$raw];
    $picked = '';
    foreach ($parts as $p) {
        $d = preg_replace('/\D+/', '', $p);
        if (strlen($d) === 12 && str_starts_with($d, '91')) {
            $d = substr($d, 2);
        } elseif (strlen($d) === 11 && str_starts_with($d, '0')) {
            $d = substr($d, 1);
        }
        if (strlen($d) === 10 && in_array($d[0], ['6', '7', '8', '9'], true)) {
            $picked = '91' . $d;
            break;
        }
    }
    if ($picked === '') return '';
    return 'https://wa.me/' . $picked . ($msg !== '' ? '?text=' . rawurlencode($msg) : '');
}

function csrf_token(): string {
    if (empty($_SESSION['csrf_token'])) {
        $_SESSION['csrf_token'] = bin2hex(random_bytes(16));
    }
    return $_SESSION['csrf_token'];
}

function verify_csrf(): void {
    $tok = $_POST['csrf_token'] ?? $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '';
    if (!hash_equals($_SESSION['csrf_token'] ?? '', (string)$tok)) {
        http_response_code(403);
        die('Invalid CSRF token. Please refresh and try again.');
    }
}

function flash(string $type, string $msg): void {
    $_SESSION['flash'] = ['type' => $type, 'msg' => $msg];
}

function consume_flash(): ?array {
    if (!empty($_SESSION['flash'])) {
        $f = $_SESSION['flash'];
        unset($_SESSION['flash']);
        return $f;
    }
    return null;
}

function redirect(string $url): never {
    header('Location: ' . $url);
    exit;
}

function app_url(string $page = 'dashboard', array $params = []): string {
    $q = array_merge(['page' => $page], $params);
    return '?' . http_build_query($q);
}

function compute_margin_metrics(float $selling_incl_gst, float $gst_pct, float $landed_ex_gst): array {
    $net_rev = $selling_incl_gst > 0 ? ($selling_incl_gst / (1.0 + ($gst_pct / 100.0))) : 0.0;
    $margin_rs = $net_rev - $landed_ex_gst;
    $margin_pct = $net_rev > 0 ? ($margin_rs / $net_rev) * 100.0 : 0.0;
    return [
        'net_rev' => round($net_rev, 2),
        'margin_rs' => round($margin_rs, 2),
        'margin_pct' => round($margin_pct, 1),
    ];
}

function get_multi_param(string $key): array {
    $raw = $_GET[$key] ?? [];
    if (!is_array($raw)) {
        $raw = $raw !== '' ? [$raw] : [];
    }
    $clean = [];
    foreach ($raw as $v) {
        $s = trim((string)$v);
        if ($s !== '' && !in_array($s, $clean, true)) {
            $clean[] = $s;
        }
    }
    return $clean;
}

/**
 * Render a searchable multi-select checkbox dropdown.
 * $options: array of ['value' => string, 'label' => string] or flat string => string
 */
function render_multiselect(string $name, string $allLabel, array $options, array $selected, bool $searchable = true): string {
    $cnt = count($selected);
    if ($cnt === 0) {
        $btnText = $allLabel;
    } elseif ($cnt <= 2) {
        $btnText = implode(', ', $selected);
    } else {
        $btnText = $cnt . ' selected';
    }
    $hasVal = $cnt > 0 ? ' has-val' : '';
    $html = '<div class="ms-wrap" data-all="' . h($allLabel) . '">';
    $html .= '<button type="button" class="ms-btn' . $hasVal . '" onclick="msToggle(this)">';
    $html .= '<span class="ms-btn-txt">' . h($btnText) . '</span><span style="opacity:.6;">▾</span></button>';
    $html .= '<div class="ms-panel">';
    if ($searchable) {
        $html .= '<input type="text" class="ms-search" placeholder="Search..." oninput="msFilter(this)" />';
    }
    $html .= '<div class="ms-actions"><button type="button" onclick="msSelectVisible(this)">Select visible</button><button type="button" onclick="msClear(this)">Clear</button></div>';
    $html .= '<div class="ms-list">';
    foreach ($options as $opt) {
        $val = is_array($opt) ? (string)$opt['value'] : (string)$opt;
        $lbl = is_array($opt) ? (string)$opt['label'] : (string)$opt;
        $chk = in_array($val, $selected, true) ? ' checked' : '';
        $html .= '<label class="ms-opt" data-lbl="' . h(strtolower($lbl)) . '">';
        $html .= '<input type="checkbox" name="' . h($name) . '[]" value="' . h($val) . '"' . $chk . ' onchange="msUpdate(this)" />';
        $html .= '<span>' . h($lbl) . '</span></label>';
    }
    $html .= '</div><div class="ms-mob-done"><button type="button" class="btn btn-primary btn-block" onclick="msCloseAll(null)">Done</button></div></div></div>';
    return $html;
}

function sql_in_filter(string $col, array $vals, array &$where, array &$params): void {
    if (empty($vals)) {
        return;
    }
    $ph = implode(',', array_fill(0, count($vals), '?'));
    $where[] = "{$col} IN ({$ph})";
    array_push($params, ...$vals);
}

function render_filter_chips(string $page, array $groups, array $extraQuery = []): string {
    $q = trim((string)($extraQuery['q'] ?? ''));
    $hasAny = $q !== '';
    foreach ($groups as $g) {
        if (!empty($g['values'])) {
            $hasAny = true;
            break;
        }
    }
    if (!$hasAny) {
        return '';
    }

    $html = '<div class="chip-bar"><span class="muted" style="font-weight:600;">Active filters:</span>';
    $base = $_GET;
    unset($base['page'], $base['pg']);
    if ($q !== '') {
        $next = $base;
        unset($next['q']);
        $html .= '<span class="chip">Search: ' . h($q) . ' <a href="' . app_url($page, $next) . '" style="color:inherit;margin-left:3px;">&times;</a></span>';
    }
    foreach ($groups as $g) {
        $key = $g['key'];
        $lbl = $g['label'];
        $map = $g['labels'] ?? [];
        foreach ($g['values'] as $val) {
            $next = $base;
            $cur = is_array($next[$key] ?? null) ? $next[$key] : (isset($next[$key]) && $next[$key] !== '' ? [$next[$key]] : []);
            $next[$key] = array_values(array_filter($cur, fn($v) => (string)$v !== (string)$val));
            if (empty($next[$key])) {
                unset($next[$key]);
            }
            $disp = $map[$val] ?? $val;
            $html .= '<span class="chip">' . h($lbl) . ': ' . h((string)$disp) . ' <a href="' . app_url($page, $next) . '" style="color:inherit;margin-left:3px;">&times;</a></span>';
        }
    }
    $resetParams = array_filter($extraQuery, fn($v, $k) => $k !== 'q' && $v !== '', ARRAY_FILTER_USE_BOTH);
    $html .= '<a href="' . app_url($page, $resetParams) . '" class="btn btn-light btn-sm" style="padding:2px 8px;font-size:11.5px;">Clear all</a></div>';
    return $html;
}

function render_mob_filter_toggle(string $formId, int $activeCount, string $resetUrl): string {
    $lbl = $activeCount > 0 ? "Filters ({$activeCount} active)" : 'Filter & Search';
    $expanded = $activeCount > 0 ? 'true' : 'false';
    $arrow = $activeCount > 0 ? '▴' : '▾';
    $html = '<div class="mob-filter-bar">';
    $html .= '<button type="button" class="btn btn-light btn-sm" aria-expanded="' . $expanded . '" onclick="toggleMobFilter(this,\'' . h($formId) . '\')" style="flex:1;justify-content:space-between;">';
    $html .= '<span>' . h($lbl) . '</span><span class="mob-f-arrow">' . $arrow . '</span></button>';
    if ($activeCount > 0) {
        $html .= '<a href="' . h($resetUrl) . '" class="btn btn-light btn-sm">Reset</a>';
    }
    $html .= '</div>';
    return $html;
}
