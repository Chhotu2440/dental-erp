<?php declare(strict_types=1); ?>
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
  <meta name="theme-color" content="#0f172a" />
  <title>Sign In · Dental Procurement ERP</title>
  <link rel="stylesheet" href="assets/app.css" />
</head>
<body class="login-bg">
  <div class="login-box">
    <div class="login-logo">Dental<span>ERP</span></div>
    <p class="muted mb-4">Sign in to manage dealers, price catalogues &amp; growth trackers.</p>

    <?php if (!empty($loginError)): ?>
      <div class="flash flash-err"><?= h($loginError) ?></div>
    <?php endif; ?>

    <form method="post" action="<?= app_url('login') ?>" style="display:flex;flex-direction:column;gap:14px;">
      <input type="hidden" name="csrf_token" value="<?= h(csrf_token()) ?>" />
      <div>
        <label class="lbl" for="username">Username</label>
        <input id="username" name="username" required autocomplete="username" placeholder="Enter username"
               value="<?= h($_POST['username'] ?? '') ?>" class="inp" />
      </div>
      <div>
        <label class="lbl" for="password">Password</label>
        <input id="password" type="password" name="password" required autocomplete="current-password"
               placeholder="Enter password" class="inp" />
      </div>
      <button type="submit" class="btn btn-primary btn-block" style="padding:10px 14px;margin-top:4px;">
        Sign In
      </button>
    </form>
  </div>
</body>
</html>
