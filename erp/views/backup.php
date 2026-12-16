<?php
declare(strict_types=1);

$gistCfg = gist_config();
$gistActive = $gistCfg['token'] !== '' && $gistCfg['gist_id'] !== '';
$lastPush = $pdo->query("SELECT value FROM app_meta WHERE key = 'last_gist_push'")->fetchColumn() ?: 'Never';
$lastRestored = $pdo->query("SELECT value FROM app_meta WHERE key = 'last_restored_at'")->fetchColumn() ?: 'Never';
$dbSizeKb = file_exists(DB_PATH) ? round(filesize(DB_PATH) / 1024, 1) : 0;
?>
<div class="page-head">
  <div>
    <h1 class="page-title">Zero-External-DB Backup, Restore &amp; Hosting Guide</h1>
    <p class="page-sub">Everything runs on local SQLite (<code class="mono">dental_erp.db</code> · <?= $dbSizeKb ?> KB) with zero external database required.</p>
  </div>
</div>

<div class="grid-2">
  <div class="card card-pad">
    <h2 class="sec-title mb-3">1-Click Local Snapshot Backup &amp; Restore</h2>
    <div class="flex-row mb-4">
      <a href="<?= app_url('download_snapshot') ?>" class="btn btn-primary">Download User Snapshot (.json) ↓</a>
      <a href="<?= app_url('download_db') ?>" class="btn btn-dark">Download Raw SQLite (.db) ↓</a>
    </div>
    <hr style="border:none;border-top:1px solid #e2e8f0;margin:16px 0;" />
    <form method="post" action="<?= app_url('action') ?>" enctype="multipart/form-data" style="display:flex;flex-direction:column;gap:10px;">
      <input type="hidden" name="csrf_token" value="<?= h(csrf_token()) ?>" />
      <input type="hidden" name="act" value="restore_snapshot" />
      <label class="lbl">Restore User Data from Snapshot (.json)</label>
      <input type="file" name="snapshot_file" accept=".json" required class="inp" />
      <button class="btn btn-warn" onclick="return confirm('Replace current dealers/quotes/POs with this snapshot?')">Restore Snapshot ↑</button>
    </form>
  </div>

  <div class="card card-pad">
    <div class="flex-row" style="justify-content:space-between;margin-bottom:10px;">
      <h2 class="sec-title">Render Free ($0) Auto-Persistence (GitHub Gist)</h2>
      <span class="badge <?= $gistActive ? 'badge-green' : '' ?>"><?= $gistActive ? 'Configured' : 'Not Configured' ?></span>
    </div>
    <p class="muted" style="line-height:1.6;">
      Render Free containers reset local disk on sleep/redeploy. To stay <strong>100% free ($0)</strong> on Render with zero external DB and zero data loss, create one <strong>private GitHub Gist</strong> and add <code class="mono">GITHUB_TOKEN</code> + <code class="mono">GITHUB_GIST_ID</code> in Render Environment Variables.
    </p>
    <div class="muted mt-3">Last Gist Sync: <strong><?= h($lastPush) ?></strong> · Last Restore: <strong><?= h($lastRestored) ?></strong></div>
    <?php if ($gistActive): ?>
      <div class="flex-row mt-3">
        <form method="post" action="<?= app_url('action') ?>">
          <input type="hidden" name="csrf_token" value="<?= h(csrf_token()) ?>" />
          <input type="hidden" name="act" value="gist_push" />
          <button class="btn btn-primary btn-sm">Push Snapshot Now ↑</button>
        </form>
        <form method="post" action="<?= app_url('action') ?>">
          <input type="hidden" name="csrf_token" value="<?= h(csrf_token()) ?>" />
          <input type="hidden" name="act" value="gist_pull" />
          <button class="btn btn-dark btn-sm" onclick="return confirm('Restore from Gist?')">Pull from Gist ↓</button>
        </form>
      </div>
    <?php endif; ?>
  </div>
</div>

<div class="card card-pad">
  <h2 class="sec-title mb-3">Deploying on Hostinger Shared Hosting vs Render Free ($0)</h2>
  <div class="grid-2" style="margin-bottom:0;">
    <div style="padding:14px;border-radius:10px;background:#ecfdf5;border:1px solid #a7f3d0;">
      <strong style="color:#065f46;display:block;margin-bottom:6px;">Option A: Hostinger Web Hosting (Persistent Disk Included)</strong>
      <ul style="margin:0;padding-left:18px;font-size:12.5px;color:#065f46;line-height:1.6;">
        <li>Upload the <code class="mono">erp/</code> folder into <code class="mono">public_html/erp/</code>.</li>
        <li>PHP 8.2 + PDO SQLite run natively on Hostinger Shared Hosting — local SQLite persists permanently with zero extra fees.</li>
        <li>Set custom login credentials in <code class="mono">.htaccess</code> (<code class="mono">SetEnv ERP_PASS ...</code>).</li>
      </ul>
    </div>
    <div style="padding:14px;border-radius:10px;background:#f0f9ff;border:1px solid #bae6fd;">
      <strong style="color:#0c4a6e;display:block;margin-bottom:6px;">Option B: Render Free Web Service ($0/mo via Docker)</strong>
      <ul style="margin:0;padding-left:18px;font-size:12.5px;color:#0c4a6e;line-height:1.6;">
        <li>Push <code class="mono">erp/</code> to GitHub and deploy using <code class="mono">render.yaml</code> + <code class="mono">Dockerfile</code>.</li>
        <li>Set <code class="mono">ERP_USER</code>, <code class="mono">ERP_PASS</code>, <code class="mono">GITHUB_TOKEN</code> &amp; <code class="mono">GITHUB_GIST_ID</code> in Render env vars.</li>
      </ul>
    </div>
  </div>
</div>
