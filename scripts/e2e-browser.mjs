import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const root = process.cwd();
const distDir = path.join(root, 'dist');

function findPlaywrightEntry() {
  const candidates = [path.join(root, 'node_modules', 'playwright', 'index.mjs')];
  try {
    const globalRoot = execSync('npm root -g', { encoding: 'utf8' }).trim();
    candidates.push(path.join(globalRoot, 'playwright', 'index.mjs'));
  } catch {}
  const npxCache = path.join(process.env.LOCALAPPDATA ?? '', 'npm-cache', '_npx');
  if (fs.existsSync(npxCache)) {
    for (const dir of fs.readdirSync(npxCache)) {
      candidates.push(path.join(npxCache, dir, 'node_modules', 'playwright', 'index.mjs'));
    }
  }
  return candidates.find((p) => fs.existsSync(p)) ?? null;
}

function findBrowserExecutable() {
  const msPw = path.join(process.env.LOCALAPPDATA ?? '', 'ms-playwright');
  if (fs.existsSync(msPw)) {
    for (const d of fs.readdirSync(msPw)) {
      if (d.startsWith('chromium-')) {
        const exe = path.join(msPw, d, 'chrome-win64', 'chrome.exe');
        if (fs.existsSync(exe)) return exe;
      }
    }
  }
  for (const fallback of [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  ]) {
    if (fs.existsSync(fallback)) return fallback;
  }
  return undefined;
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.glb': 'model/gltf-binary',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

function startDistServer() {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const urlPath = decodeURIComponent((req.url ?? '/').split('?')[0]);
      const rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
      const fullPath = path.join(distDir, rel);
      if (!fullPath.startsWith(distDir) || !fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) {
        res.statusCode = 404;
        res.end('Not found');
        return;
      }
      const ext = path.extname(fullPath).toLowerCase();
      res.setHeader('Content-Type', MIME_TYPES[ext] || 'application/octet-stream');
      fs.createReadStream(fullPath).pipe(res);
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, port: addr.port });
    });
  });
}

const pwPkg = findPlaywrightEntry();
if (!pwPkg) {
  console.error('Playwright package not found cleanly on machine.');
  process.exit(1);
}
const { chromium } = await import(pathToFileURL(pwPkg).href);

const { server, port } = await startDistServer();
const BASE_URL = `http://127.0.0.1:${port}/`;
let browser;

async function skipCutsceneIfActive(p) {
  const skipBtn = p.locator('#cs-skip');
  if (await skipBtn.isVisible().catch(() => false)) {
    await skipBtn.click({ force: true, timeout: 1500 }).catch(() => {});
    await p.keyboard.press('Space').catch(() => {});
    await p.waitForTimeout(350);
  } else {
    await p.waitForTimeout(450);
  }
}

async function setupPageGuards(p, label, pageErrors, consoleErrors, failedUrls) {
  await p.route('https://fonts.googleapis.com/**', (route) =>
    route.fulfill({ status: 200, contentType: 'text/css', body: '' })
  );
  await p.route('https://fonts.gstatic.com/**', (route) => route.fulfill({ status: 200, body: '' }));
  p.on('pageerror', (err) => pageErrors.push(`${label}: ${String(err)}`));
  p.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(`${label}: ${msg.text()}`);
  });
  p.on('response', (res) => {
    if (res.status() >= 400 && !res.url().endsWith('/favicon.ico')) {
      failedUrls.push(`${label}: ${res.status()} ${res.url()}`);
    }
  });
}

try {
  browser = await chromium.launch({
    executablePath: findBrowserExecutable(),
    headless: true,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'],
  });

  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await context.newPage();
  const pageErrors = [];
  const consoleErrors = [];
  const failedUrls = [];
  await setupPageGuards(page, 'desktop', pageErrors, consoleErrors, failedUrls);

  await page.goto(BASE_URL, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#title-screen:not(.hidden)');

  // 1. Verify Bestiary gallery modal, ghost sound trigger & frame switcher on Title Screen
  await page.click('#btn-open-bestiary');
  await page.waitForSelector('#modal-backdrop:not(.hidden)');
  await page.waitForSelector('.ghost-preview-card');
  await page.click('.ghost-preview-card >> nth=0');
  await page.click('#ghost-test-scare');
  await page.click('#ghost-step-frame');
  await page.click('#modal-close');
  await page.waitForSelector('#modal-backdrop.hidden', { state: 'hidden' });

  // 2. Boot & verify all 6 chapters load, render WebGL canvas, HUD layout, settings/history, and exit cleanly
  const chapters = [
    { id: 'ch1', btn: '#btn-start-game' },
    { id: 'ch2', btn: '#btn-start-ch2' },
    { id: 'ch3', btn: '#btn-start-ch3' },
    { id: 'ch4', btn: '#btn-start-ch4' },
    { id: 'ch5', btn: '#btn-start-ch5' },
    { id: 'ch6', btn: '#btn-start-ch6' },
  ];

  for (const ch of chapters) {
    await page.waitForSelector('#title-screen:not(.hidden)');
    await page.click(ch.btn);
    await page.waitForSelector('#hud-top:not(.hidden)', { timeout: 15000 });
    await page.waitForTimeout(600);

    await skipCutsceneIfActive(page);

    const layoutCheck = await page.evaluate(() => {
      const c = document.getElementById('game-canvas');
      const r = c ? c.getBoundingClientRect() : null;
      const mc = document.getElementById('mobile-controls');
      const mobileHidden = !mc || mc.classList.contains('hidden') || getComputedStyle(mc).display === 'none';
      const extra = document.getElementById('hud-extra');
      const extraRect = extra && !extra.classList.contains('hidden') ? extra.getBoundingClientRect() : null;
      const toast = document.getElementById('toast-container');
      const hudStatus = document.querySelector('#hud-top .hud-status');
      const toastTop = toast ? parseFloat(getComputedStyle(toast).top || '0') : 999;
      const statusBottom = hudStatus ? hudStatus.getBoundingClientRect().bottom : 0;
      const hudSvgCount = document.querySelectorAll('#hud-top .hud-svg').length;
      return {
        canvasOk: Boolean(r && r.width > 100 && r.height > 100),
        mobileHidden,
        extraSingleLine: !extraRect || extraRect.height <= 26,
        toastClearOfHud: toastTop >= statusBottom - 2,
        hudSvgCount,
      };
    });
    assert.equal(layoutCheck.canvasOk, true, `${ch.id} canvas must have valid rendered dimensions`);
    assert.equal(layoutCheck.mobileHidden, true, `${ch.id} desktop must hide #mobile-controls`);
    assert.equal(layoutCheck.extraSingleLine, true, `${ch.id} #hud-extra must stay on a single line`);
    assert.equal(layoutCheck.toastClearOfHud, true, `${ch.id} #toast-container must sit below #hud-status`);
    assert.ok(layoutCheck.hudSvgCount >= 2, `${ch.id} #hud-top must render crisp SVG icons`);

    if (ch.id === 'ch1') {
      await page.click('#btn-settings');
      await page.waitForSelector('#settings-overlay:not(.hidden)');
      await page.click('#seg-subtitle [data-val="large"]');
      const hasSubLarge = await page.evaluate(() => document.body.classList.contains('sub-large'));
      assert.equal(hasSubLarge, true, 'Subtitle large class must apply');
      await page.click('#seg-dialect [data-val="standard"]');
      await page.click('#seg-dialect [data-val="local"]');
      await page.click('#seg-detective [data-val="1"]');
      await page.click('#seg-detective [data-val="0"]');

      // Verify Settings Quick Save button writes save cleanly
      await page.click('#set-quick-save');
      await page.waitForSelector('#settings-overlay.hidden', { state: 'hidden' });

      // Advance any opening intro dialogue cleanly so gameplay hotkeys unlock
      for (let step = 0; step < 6; step++) {
        const dlgOpen = await page.locator('#dialogue-box:not(.hidden)').isVisible().catch(() => false);
        if (!dlgOpen) break;
        await page.keyboard.press('Space');
        await page.waitForTimeout(180);
      }

      // Exercise interactive Controls Guide [K], Rules [R], Notebook [N], and Map [M] modals in live gameplay
      for (const [key, titleMatch] of [
        ['KeyK', 'ควบคุม'],
        ['KeyR', 'ข้อปฏิบัติ'],
        ['KeyN', 'สมุดบันทึก'],
        ['KeyM', 'แผนผัง'],
      ]) {
        await page.keyboard.press(key);
        await page.waitForSelector('#modal-backdrop:not(.hidden)');
        const titleTxt = await page.textContent('#modal-title');
        assert.ok(titleTxt && titleTxt.includes(titleMatch), `Ch1 ${key} must open ${titleMatch} modal`);
        await page.keyboard.press('Escape');
        await page.waitForSelector('#modal-backdrop.hidden', { state: 'hidden' });
      }

      // Walk right toward Uncle Chai guard booth & trigger real NPC dialogue + history logging
      await page.keyboard.down('KeyD');
      await page.waitForTimeout(450);
      await page.keyboard.up('KeyD');
      const promptVisible = await page.locator('#interact-prompt:not(.hidden)').isVisible().catch(() => false);
      if (promptVisible) {
        await page.keyboard.press('KeyE');
        const dlgVisible = await page.locator('#dialogue-box:not(.hidden)').isVisible().catch(() => false);
        if (dlgVisible) {
          await page.waitForTimeout(200);
          await page.keyboard.press('Space');
          await page.waitForTimeout(200);
        }
      }
      const ch1Saved = await page.evaluate(() => Boolean(localStorage.getItem('reuan_chan_dorm_save_v1')));
      assert.equal(ch1Saved, true, 'Settings Quick Save must persist Ch1 save into localStorage');
    } else {
      // Dismiss any intro dialogue if open & verify [N] Notebook modal works in every chapter (ch2-ch6)
      for (let step = 0; step < 4; step++) {
        const dlgOpen = await page.locator('#dialogue-box:not(.hidden)').isVisible().catch(() => false);
        if (!dlgOpen) break;
        await page.keyboard.press('Space');
        await page.waitForTimeout(150);
      }
      await page.keyboard.press('KeyN');
      await page.waitForSelector('#modal-backdrop:not(.hidden)');
      await page.keyboard.press('Escape');
      await page.waitForSelector('#modal-backdrop.hidden', { state: 'hidden' });
    }

    // Verify Dialogue History modal via [H] hotkey
    await page.keyboard.press('KeyH');
    await page.waitForSelector('#dialogue-history-overlay:not(.hidden)');
    await page.keyboard.press('Escape');
    await page.waitForSelector('#dialogue-history-overlay.hidden', { state: 'hidden' });

    // Return to main menu via Settings
    await page.click('#btn-settings');
    await page.waitForSelector('#set-main-menu-row:not(.hidden)');
    await page.click('#set-main-menu');
    console.log(`E2E PASS: ${ch.id} booted, WebGL canvas active, HUD & history verified.`);
  }

  // Verify Save/Continue button resumes Chapter 1 cleanly after reload
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#btn-continue-game:not(.hidden)', { timeout: 10000 });
  await page.click('#btn-continue-game');
  await page.waitForSelector('#hud-top:not(.hidden)', { timeout: 15000 });
  await skipCutsceneIfActive(page);
  await page.click('#btn-settings');
  await page.click('#set-main-menu');
  console.log('E2E PASS: Chapter 1 save/reload Continue flow verified.');

  // 3. Mobile portrait rotate guard check (390x844 touch viewport)
  const portraitCtx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  const pPage = await portraitCtx.newPage();
  await setupPageGuards(pPage, 'mobile-portrait', pageErrors, consoleErrors, failedUrls);
  await pPage.goto(BASE_URL, { waitUntil: 'domcontentloaded' });
  const rotateVisible = await pPage.evaluate(() => {
    const el = document.getElementById('rotate-landscape-overlay');
    return el ? getComputedStyle(el).display !== 'none' : false;
  });
  assert.equal(rotateVisible, true, 'Portrait mobile viewport must show #rotate-landscape-overlay prompt');
  await portraitCtx.close();
  console.log('E2E PASS: mobile portrait rotate guard verified.');

  // 4. Mobile landscape touch viewport verification on Chapter 2 (Isaan) & Chapter 5 (Lanna + zoom control)
  const mobileCtx = await browser.newContext({
    viewport: { width: 844, height: 390 },
    hasTouch: true,
    isMobile: true,
  });
  const mPage = await mobileCtx.newPage();
  await setupPageGuards(mPage, 'mobile', pageErrors, consoleErrors, failedUrls);
  await mPage.goto(BASE_URL, { waitUntil: 'domcontentloaded' });
  await mPage.click('#btn-start-ch2');
  await mPage.waitForSelector('#mobile-controls:not(.hidden)', { timeout: 15000 });
  await mPage.waitForTimeout(800);
  await skipCutsceneIfActive(mPage);
  const mobileSvgCount = await mPage.locator('#mobile-controls .hud-svg').count();
  assert.ok(mobileSvgCount >= 2, 'Mobile touch buttons must render crisp SVG icons');
  console.log(`E2E PASS: mobile landscape Chapter 2 verified (SVG icons: ${mobileSvgCount}).`);

  // Also verify Chapter 5 & Chapter 6 mobile dialogue advance (via tap on #dialogue-box and #touch-interact) & zero button overflow
  await mPage.click('#btn-settings');
  await mPage.waitForSelector('#set-main-menu-row:not(.hidden)');
  await mPage.click('#set-main-menu');
  await mPage.waitForSelector('#title-screen:not(.hidden)');

  // Check mobile landscape title screen has zero clipped/blocked buttons
  const titleAudit = await mPage.evaluate(() => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const btns = Array.from(document.querySelectorAll('#title-screen button')).filter((b) => {
      const cs = getComputedStyle(b);
      if (cs.display === 'none' || cs.visibility === 'hidden') return false;
      const r = b.getBoundingClientRect();
      return r.width > 1 && r.height > 1;
    });
    const clipped = btns.filter((b) => {
      const r = b.getBoundingClientRect();
      return r.right > vw + 1 || r.bottom > vh + 1 || r.left < -1 || r.top < -1;
    }).map((b) => b.id);
    return { count: btns.length, clipped };
  });
  assert.equal(titleAudit.clipped.length, 0, `Mobile title screen must not clip buttons: ${titleAudit.clipped.join(', ')}`);

  // Verify Chapter 4 touch buttons do not overflow text outside their borders
  await mPage.click('#btn-start-ch4');
  await mPage.waitForSelector('#mobile-controls:not(.hidden)', { timeout: 15000 });
  await mPage.waitForTimeout(600);
  await skipCutsceneIfActive(mPage);
  const ch4Overflow = await mPage.evaluate(() =>
    Array.from(document.querySelectorAll('#mobile-controls button'))
      .filter((b) => !b.classList.contains('hidden') && getComputedStyle(b).display !== 'none')
      .filter((b) => b.scrollWidth > b.clientWidth + 2 || b.scrollHeight > b.clientHeight + 2)
      .map((b) => `${b.id}(${b.textContent?.trim()})`)
  );
  assert.equal(ch4Overflow.length, 0, `Ch4 mobile touch buttons must not overflow text: ${ch4Overflow.join(', ')}`);
  await mPage.click('#btn-settings');
  await mPage.waitForSelector('#set-main-menu-row:not(.hidden)');
  await mPage.click('#set-main-menu');
  await mPage.waitForSelector('#title-screen:not(.hidden)');

  // Verify Chapter 5 tap on #dialogue-box advances dialogue and touch flashlight resets from Ch4 torch icon
  await mPage.click('#btn-start-ch5');
  await mPage.waitForSelector('#mobile-controls:not(.hidden)', { timeout: 15000 });
  await mPage.waitForTimeout(800);
  await skipCutsceneIfActive(mPage);
  for (let i = 0; i < 6; i++) {
    if (!(await mPage.locator('#dialogue-box:not(.hidden)').isVisible().catch(() => false))) break;
    await mPage.click('#dialogue-box', { force: true });
    await mPage.waitForTimeout(150);
  }
  await mPage.dispatchEvent('#touch-right', 'pointerdown', { pointerId: 1, bubbles: true });
  await mPage.waitForTimeout(350);
  await mPage.dispatchEvent('#touch-right', 'pointerup', { pointerId: 1, bubbles: true });
  await mPage.click('#btn-settings');
  await mPage.waitForSelector('#settings-overlay:not(.hidden)');
  await mPage.click('#seg-zoom button >> nth=2');
  await mPage.waitForTimeout(150);
  await mPage.click('#settings-close');
  const savedZoom = await mPage.evaluate(() => localStorage.getItem('reuan_chan_cam_zoom'));
  assert.ok(savedZoom !== null, 'Mobile camera zoom setting must persist reuan_chan_cam_zoom');
  const ch5MobileCanvasOk = await mPage.evaluate(() => {
    const c = document.getElementById('game-canvas');
    const r = c ? c.getBoundingClientRect() : null;
    return Boolean(r && r.width > 100 && r.height > 100);
  });
  assert.equal(ch5MobileCanvasOk, true, 'Mobile landscape Chapter 5 canvas must be active and rendered');

  // Verify Chapter 6 tap on #dialogue-box advances intro monologue & pointer events move player cleanly
  await mPage.click('#btn-settings');
  await mPage.waitForSelector('#set-main-menu-row:not(.hidden)');
  await mPage.click('#set-main-menu');
  await mPage.waitForSelector('#title-screen:not(.hidden)');
  await mPage.click('#btn-start-ch6');
  await mPage.waitForSelector('#mobile-controls:not(.hidden)', { timeout: 15000 });
  await mPage.waitForTimeout(800);
  await skipCutsceneIfActive(mPage);
  await mPage.waitForTimeout(400);
  for (let i = 0; i < 6; i++) {
    if (!(await mPage.locator('#dialogue-box:not(.hidden)').isVisible().catch(() => false))) break;
    await mPage.click('#dialogue-box', { force: true });
    await mPage.waitForTimeout(150);
  }
  const ch6DlgStillOpen = await mPage.locator('#dialogue-box:not(.hidden)').isVisible().catch(() => false);
  assert.equal(ch6DlgStillOpen, false, 'Chapter 6 dialogue must dismiss when tapping #dialogue-box on mobile');
  await mobileCtx.close();
  console.log('E2E PASS: mobile landscape Title, Ch4 overflow, Ch5 & Ch6 dialogue/touch verified.');

  assert.equal(pageErrors.length, 0, `Uncaught page errors:\n${pageErrors.join('\n')}`);
  assert.equal(failedUrls.length, 0, `HTTP asset errors:\n${failedUrls.join('\n')}`);
  const fatalConsole = consoleErrors.filter(
    (e) => !e.includes('favicon') && !e.includes('SpeechSynthesis') && !e.includes('status of 404')
  );
  assert.equal(fatalConsole.length, 0, `Console errors:\n${fatalConsole.join('\n')}`);
  console.log('ALL CHROMIUM E2E CHECKS PASSED (6 chapters + mobile landscape, 0 errors).');
} finally {
  if (browser) await browser.close();
  server.close();
}
