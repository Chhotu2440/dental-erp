<?php
declare(strict_types=1);
$flash = consume_flash();
$nav = [
    ['dashboard', 'Dashboard', 'M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6'],
    ['products', 'Best Value & SKUs', 'M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4'],
    ['dealers', 'Dealers CRM', 'M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z'],
    ['institutions', 'Clinics & Colleges', 'M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4'],
    ['compare', 'Quote Matrix (L1)', 'M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z'],
    ['import', 'Import / Export CSV', 'M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12'],
    ['orders', 'POs & Growth Plan', 'M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01'],
    ['backup', 'Backup & Hosting', 'M4 7v10c0 2.21 3.582 4 8 4s8-1.79 8-4V7M4 7c0 2.21 3.582 4 8 4s8-1.79 8-4M4 7c0-2.21 3.582-4 8-4s8 1.79 8 4'],
];
?>
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
  <meta name="theme-color" content="#0f172a" />
  <title><?= h($pageTitle ?? 'Dental Procurement ERP') ?></title>
  <link rel="stylesheet" href="assets/app.css" />
</head>
<body>
<div class="erp-shell">
  <aside class="erp-sidebar">
    <div class="erp-brand">
      <div>
        <div class="erp-brand-title">Dental<span>ERP</span></div>
        <div class="erp-brand-sub">Dealers · Catalog · Growth</div>
      </div>
      <a href="<?= app_url('logout') ?>" class="btn btn-dark btn-sm" style="display:inline-flex;" id="mobLogout">Logout</a>
    </div>
    <nav class="erp-nav">
      <?php foreach ($nav as [$slug, $label, $iconPath]):
        $active = ($currentPage === $slug) || ($currentPage === 'product' && $slug === 'products') || ($currentPage === 'dealer' && $slug === 'dealers');
      ?>
        <a href="<?= app_url($slug) ?>" class="erp-nav-link <?= $active ? 'active' : '' ?>">
          <svg fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="<?= h($iconPath) ?>" />
          </svg>
          <span><?= h($label) ?></span>
        </a>
      <?php endforeach; ?>
    </nav>
    <div class="erp-sidebar-footer">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
        <span>User: <strong style="color:#fff;"><?= h($_SESSION['erp_user'] ?? 'admin') ?></strong></span>
        <a href="<?= app_url('logout') ?>" style="color:#fda4af;">Logout</a>
      </div>
      <div>SQLite Local DB · Zero External DB</div>
    </div>
  </aside>

  <main class="erp-main">
    <?php if ($flash): ?>
      <div class="flash <?= $flash['type'] === 'error' ? 'flash-err' : 'flash-ok' ?>">
        <span><?= h($flash['msg']) ?></span>
        <button onclick="this.parentElement.remove()" style="background:none;border:none;cursor:pointer;font-size:14px;opacity:0.7;">✕</button>
      </div>
    <?php endif; ?>

    <?= $contentHtml ?>
  </main>
</div>
<div id="msBackdrop" class="ms-backdrop" onclick="msCloseAll(null)"></div>
<style>
  @media (min-width: 768px) { #mobLogout { display: none !important; } }
</style>
<script>
function msCloseAll(except) {
  document.querySelectorAll('.ms-wrap.open').forEach(function(w) {
    if (w !== except) w.classList.remove('open');
  });
  var bd = document.getElementById('msBackdrop');
  if (bd && (!except || !document.querySelector('.ms-wrap.open'))) bd.classList.remove('open');
}
function msToggle(btn) {
  var wrap = btn.closest('.ms-wrap');
  var wasOpen = wrap.classList.contains('open');
  msCloseAll(wrap);
  var bd = document.getElementById('msBackdrop');
  if (!wasOpen) {
    wrap.classList.add('open');
    if (bd && window.innerWidth < 640) bd.classList.add('open');
    var s = wrap.querySelector('.ms-search');
    if (s && window.innerWidth >= 640) setTimeout(function(){ s.focus(); }, 10);
  } else {
    wrap.classList.remove('open');
    if (bd) bd.classList.remove('open');
  }
}
function toggleMobFilter(btn, formId) {
  var f = document.getElementById(formId);
  if (!f) return;
  var collapsed = f.classList.toggle('mob-collapsed');
  btn.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
  var arrow = btn.querySelector('.mob-f-arrow');
  if (arrow) arrow.textContent = collapsed ? '▾' : '▴';
}
function msFilter(inp) {
  var q = inp.value.toLowerCase().trim();
  inp.closest('.ms-panel').querySelectorAll('.ms-opt').forEach(function(opt) {
    var txt = opt.getAttribute('data-lbl') || '';
    opt.style.display = (!q || txt.indexOf(q) !== -1) ? 'flex' : 'none';
  });
}
function msUpdate(chk) {
  var wrap = chk.closest('.ms-wrap');
  var allLbl = wrap.getAttribute('data-all') || 'All';
  var checked = Array.from(wrap.querySelectorAll('input[type="checkbox"]:checked')).map(function(c){ return c.value; });
  var btn = wrap.querySelector('.ms-btn');
  var txt = wrap.querySelector('.ms-btn-txt');
  if (checked.length === 0) {
    txt.textContent = allLbl;
    btn.classList.remove('has-val');
  } else if (checked.length <= 2) {
    txt.textContent = checked.join(', ');
    btn.classList.add('has-val');
  } else {
    txt.textContent = checked.length + ' selected';
    btn.classList.add('has-val');
  }
}
function msClear(btn) {
  var wrap = btn.closest('.ms-wrap');
  wrap.querySelectorAll('input[type="checkbox"]').forEach(function(c){ c.checked = false; });
  msUpdate(btn);
}
function msSelectVisible(btn) {
  var wrap = btn.closest('.ms-wrap');
  wrap.querySelectorAll('.ms-opt').forEach(function(opt) {
    if (opt.style.display !== 'none') {
      opt.querySelector('input[type="checkbox"]').checked = true;
    }
  });
  msUpdate(btn);
}
document.addEventListener('click', function(e) {
  if (!e.target.closest('.ms-wrap')) msCloseAll(null);
});
</script>
</body>
</html>
