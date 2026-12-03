import { chromium } from 'playwright';
import fs from 'node:fs/promises';

await fs.mkdir('test-results', { recursive: true });
const faults = [];
const assets = [];
let browser;
let success = false;
try {
  browser = await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: ['--enable-webgl', '--use-gl=angle', '--use-angle=swiftshader',
           '--enable-unsafe-swiftshader', '--disable-gpu-sandbox']
  });
  const page = await browser.newPage({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 1 });
  page.on('pageerror', e => faults.push('JS: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') faults.push('Console: ' + m.text()); });
  page.on('requestfailed', r => faults.push('Request: ' + r.url() + ': ' + (r.failure()?.errorText || '?')));
  page.on('response', r => { if (r.url().includes('/assets/') || r.url().endsWith('.glb')) assets.push({status:r.status(),url:r.url()}); });
  await page.goto(process.env.VIRTUAL1210_TEST_URL || 'http://127.0.0.1:8000/', { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.waitForTimeout(14000);
  const loaded = await page.evaluate(() => Boolean(window.__forstLoaded));
  const status = await page.locator('#loadStatus').innerText();
  await page.screenshot({path:'test-results/mobile.png',fullPage:true});
  if (!loaded) throw Error('3D blev ikke indlæst: ' + status);
  const play = page.locator('#play');
  await play.click();
  await page.waitForFunction(() => document.querySelector('#currentTime')?.textContent !== '0:00', { timeout: 18000 });
  const after = await page.locator('#playbackStatus').innerText();
  if (!/visuel demo/i.test(after)) throw Error('Play startede ikke demo: ' + after);
  const position = await page.locator('#currentTime').innerText();
  if (position === '0:00') throw Error('Afspilningstiden rykkede sig ikke');
  const running = await page.evaluate(() => window.__forstInspectMechanics?.());
  if (!running?.loaded || !running.playing || running.recordRevolutions < 0.08) {
    throw Error('Den fysiske 3D-tallerken roterer ikke: ' + JSON.stringify(running));
  }
  await page.screenshot({path:'test-results/mobile_playing.png',fullPage:true});
  await play.click();
  const paused1 = await page.evaluate(() => window.__forstInspectMechanics?.());
  await page.waitForTimeout(1100);
  const paused2 = await page.evaluate(() => window.__forstInspectMechanics?.());
  if (Math.abs(paused2.recordRevolutions - paused1.recordRevolutions) > 0.01) {
    throw Error('Tallerkenen roterer stadig under pause');
  }

  // With a 3-minute single, the midpoint must put the tonearm halfway between
  // the specified outer (-0.40 rad) and inner (-0.78 rad) groove angles.
  await page.locator('#seek').evaluate(el => {
    el.value = '90';
    el.dispatchEvent(new Event('input',{bubbles:true}));
  });
  await page.waitForFunction(() => {
    const m=window.__forstInspectMechanics?.();
    return m && Math.abs(m.armAngle - (-0.59)) < 0.018;
  },null,{timeout:18000});
  const mechanical = await page.evaluate(() => window.__forstInspectMechanics?.());
  await page.getByRole('button',{name:'Undersøg 3D'}).click();
  await page.screenshot({path:'test-results/mobile_inspect.png',fullPage:true});
  await page.getByRole('button',{name:'Direkte ovenfra'}).click();
  success = true;
  await fs.writeFile('test-results/result.json',JSON.stringify({success,loaded,status,after,position,mechanical,assets,faults},null,2));
} catch(e) {
  faults.push('Test: '+String(e.stack || e));
  await fs.writeFile('test-results/result.json',JSON.stringify({success,assets,faults},null,2));
  process.exitCode = 1;
} finally {
  await browser?.close();
}
