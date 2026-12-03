// Player-journey checks for Pop & Scoop (single moving balloon).
// Run `npm run build && npm run preview`, then `npm run qa`.
import { chromium } from 'playwright';
const URL = process.env.QA_URL || 'http://localhost:4173/';
const DEST = 'https://dairypill.com/products/starter-kit';
const b = await chromium.launch(); const results = [];
const ok = (name, cond, extra = '') => results.push(`${cond ? 'PASS' : 'FAIL'}  ${name} ${extra}`);

async function open(vp, opts = {}) {
  const ctx = await b.newContext({ viewport: vp, deviceScaleFactor: 2, hasTouch: vp.width < 500, isMobile: vp.width < 500, reducedMotion: opts.reduced ? 'reduce' : 'no-preference' });
  const p = await ctx.newPage(); const navs = []; const errs = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text()));
  await ctx.route('https://dairypill.com/**', r => { navs.push(r.request().url()); r.fulfill({ status: 200, contentType: 'text/html', body: '<h1>PDP stub</h1>' }) });
  await p.goto(URL); await p.waitForTimeout(300); return { p, ctx, navs, errs, touch: vp.width < 500 };
}
const balloonBox = p => p.evaluate(() => { const r = document.querySelector('#balloon > path').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, cx: r.x + r.width / 2, cy: r.y + r.height * 0.45 } });
const cowBox = p => p.evaluate(() => { const r = document.querySelector('#cow svg').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, cx: r.x + r.width / 2 } });
const tap = async (o, x, y) => (o.touch ? o.p.touchscreen.tap(x, y) : o.p.mouse.click(x, y));
const marks = (p, n) => p.evaluate(n => performance.getEntriesByName(n).length, n);
/** Wait for the balloon to reach the left or right end of its swing (within 3 px). */
async function waitForEnd(p, side) {
  const xs = []; for (let i = 0; i < 26; i++) { xs.push((await balloonBox(p)).cx); await p.waitForTimeout(80) }
  const target = side === 'right' ? Math.max(...xs) : Math.min(...xs);
  for (let i = 0; i < 400; i++) { const bb = await balloonBox(p); if (Math.abs(bb.cx - target) < 3) return bb; await p.waitForTimeout(8) }
  return balloonBox(p);
}

for (const vp of [{ width: 390, height: 844 }, { width: 390, height: 664 }, { width: 375, height: 553 }, { width: 320, height: 568 }, { width: 1280, height: 800 }, { width: 1920, height: 1080 }]) {
  const tag = `${vp.width}x${vp.height}`;
  const o = await open(vp); const { p, ctx, navs, errs } = o;

  // ── Opening screen
  ok(`${tag} opening line promises 20% off the first Starter Kit`, (await p.locator('.tease').textContent()) === 'Win 20% off your first Starter Kit.' && await p.locator('.tease').isVisible());
  ok(`${tag} headline + supporting copy`, (await p.locator('.headline').textContent()) === 'Pop the lactose balloon.' && (await p.locator('.sub').textContent()) === 'DairyPill contains lactase, the enzyme that breaks down lactose.');
  const fonts = await p.evaluate(() => [getComputedStyle(document.querySelector('.headline')).fontFamily, getComputedStyle(document.querySelector('.sub')).fontFamily, getComputedStyle(document.querySelector('.sub strong')).fontWeight]);
  ok(`${tag} Notion typography (Instrument Serif / Geist Mono 600 highlights)`, /Instrument Serif/.test(fonts[0]) && /Geist Mono/.test(fonts[1]) && fonts[2] === '600', fonts.join(' / '));
  ok(`${tag} inline rig with #floating-rig #balloon #string #cow`, await p.evaluate(() => ['#floating-rig', '#balloon', '#string', '#cow'].every(s => document.querySelectorAll(s).length === 1)));
  ok(`${tag} single balloon, no three-tap counter`, (await p.locator('#balloon').count()) === 1 && (await p.locator('.balloon, .progress, .corner-tablet').count()) === 0);
  const bb0 = await balloonBox(p);
  if (vp.width === 390) ok(`${tag} balloon ≈ 80 px wide`, Math.abs(bb0.w - 80) <= 4, `${bb0.w.toFixed(1)}px`);
  // Swing: ~80 px turn to turn (on 390), ~1 s per traverse, always fully visible
  const xs = []; const t0 = Date.now();
  for (let i = 0; i < 40; i++) { const bb = await balloonBox(p); xs.push(bb); await p.waitForTimeout(50) }
  const span = Math.max(...xs.map(b => b.cx)) - Math.min(...xs.map(b => b.cx));
  if (vp.width === 390) ok(`${tag} swing ≈ 80 px turn to turn`, Math.abs(span - 80) <= 8, `${span.toFixed(1)}px over ${Date.now() - t0}ms`);
  else ok(`${tag} swing present`, span > 40, `${span.toFixed(1)}px`);
  ok(`${tag} full balloon visible through the swing`, xs.every(b => b.x >= 0 && b.x + b.w <= vp.width && b.y >= 0 && b.y + b.h <= vp.height));
  const center = await p.evaluate(() => { const r = document.querySelector('.scoop').getBoundingClientRect(); return r.x + r.width / 2 });
  ok(`${tag} swing centred above the cone`, Math.abs((Math.max(...xs.map(b => b.cx)) + Math.min(...xs.map(b => b.cx))) / 2 - center) < 6);
  const sw = await p.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.scrollHeight]);
  ok(`${tag} no scrolling`, sw[0] <= vp.width && sw[1] <= vp.height, JSON.stringify(sw));

  // ── Spacing: breathing room under the logo and between the hanging cow and the scoop
  const sp = await p.evaluate(() => { const r = s => document.querySelector(s).getBoundingClientRect(); return { logoGap: r('.headline').top - r('.wordmark').bottom, cowGap: r('.scoop').top - r('#cow svg').bottom } });
  ok(`${tag} vertical spacing (logo→copy, cow→scoop)`, sp.logoGap >= 8 && sp.cowGap >= (vp.height < 600 ? 30 : vp.height < 700 ? 50 : 70), `logo→headline ${sp.logoGap.toFixed(0)}px, cow→scoop ${sp.cowGap.toFixed(0)}px`);
  ok(`${tag} sound toggle visible and not over the copy`, await p.evaluate(() => { const a = document.querySelector('.sound-toggle').getBoundingClientRect(), b = document.querySelector('.headline').getBoundingClientRect(), w = document.querySelector('.wordmark').getBoundingClientRect(); const ov = (x, y) => !(x.right <= y.left || y.right <= x.left || x.bottom <= y.top || y.bottom <= x.top); return a.width > 0 && !ov(a, b) && !ov(a, w) }));

  // ── Misses: sky, cow and string do nothing, the swing continues, immediate retry possible
  const c1 = await cowBox(p);
  await tap(o, c1.cx, c1.y + c1.h * 0.6); // cow
  const sb = await p.evaluate(() => { const r = document.querySelector('#string').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 } });
  await tap(o, sb.x, sb.y); // string
  await tap(o, 12, vp.height * 0.5); // sky
  const after = []; for (let i = 0; i < 8; i++) { after.push((await balloonBox(p)).cx); await p.waitForTimeout(80) }
  ok(`${tag} sound is off by default`, (await p.locator('.sound-toggle').getAttribute('aria-pressed')) === 'false');
  await p.locator('.sound-toggle').click(); await p.waitForTimeout(150);
  ok(`${tag} turning sound on starts the soft background music; a miss makes no effect sound`, await p.evaluate(() => window.__lbMusic?.()) === true && (await marks(p, 'lb:sfx:pop')) === 0);
  ok(`${tag} misses (cow, string, sky) don't pop and the swing continues`, (await marks(p, 'lb:hit')) === 0 && Math.max(...after) - Math.min(...after) > 10 && (await p.locator('#string').count()) === 1);

  // ── Hit at one end of the swing (alternate sides per viewport), with a double tap
  const side = ['390x844', '320x568', '1280x800'].includes(tag) ? 'right' : 'left';
  const end = await waitForEnd(p, side);
  const cowBefore = await cowBox(p);
  await tap(o, end.cx, end.cy); await tap(o, end.cx, end.cy);
  await p.waitForTimeout(40);
  const cowJust = await cowBox(p);
  ok(`${tag} hit at the ${side} end registers once (double tap guarded)`, (await marks(p, 'lb:hit')) === 1);
  ok(`${tag} rig stops; cow does not snap to centre before falling`, Math.abs(cowJust.cx - cowBefore.cx) < 6, `Δ=${(cowJust.cx - cowBefore.cx).toFixed(1)}px`);
  await p.waitForFunction(() => !document.querySelector('#string'), null, { timeout: 1500 }).catch(() => {});
  ok(`${tag} string removed when the tablet bursts the balloon`, (await p.locator('#string').count()) === 0);
  await p.waitForSelector('.splat svg', { state: 'attached', timeout: 4000 });
  const m = await p.evaluate(() => ({ impact: performance.getEntriesByName('lb:impact')[0]?.startTime, reveal: performance.getEntriesByName('lb:reveal')[0]?.startTime }));
  ok(`${tag} splash triggered on impact`, m.impact != null && Math.abs(m.reveal - m.impact) < 20);
  await p.waitForTimeout(1600);
  const cow = await cowBox(p); const scoop = await p.evaluate(() => { const r = document.querySelector('.scoop').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height } });
  const sfx = await p.evaluate(() => ['pop', 'fall', 'land'].map(n => performance.getEntriesByName('lb:sfx:' + n).length));
  ok(`${tag} sounds: pop → fall (whistle + landing thud), once each`, sfx.every(n => n === 1), sfx.join(','));
  ok(`${tag} cow lands centred on the scoop`, Math.abs(cow.cx - (scoop.x + scoop.w / 2)) < 0.08 * scoop.w && Math.abs(cow.y + cow.h - (scoop.y + 0.17 * scoop.h)) < 0.2 * scoop.h, `cowCx=${cow.cx.toFixed(0)} scoopCx=${(scoop.x + scoop.w / 2).toFixed(0)}`);

  // ── Victory: copy inside the stain, cow visible, CTA works
  const geo = await p.evaluate(() => {
    const r = e => { const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height } };
    const cta = document.querySelector('a.cta'); const cr = r(cta);
    const hit = document.elementFromPoint(cr.x + cr.w / 2, cr.y + cr.h / 2);
    return { stain: r(document.querySelector('#sp-animated use') || document.querySelector('#sp-still use')), title: r(document.querySelector('.win-title')), offer: r(document.querySelector('.win-offer')), cta: cr, win: r(document.querySelector('.win')), cow: r(document.querySelector('#cow svg')), ctaHit: !!hit && cta.contains(hit) };
  });
  const inside = (a, b, mm = 2) => a.x >= b.x - mm && a.y >= b.y - mm && a.x + a.w <= b.x + b.w + mm && a.y + a.h <= b.y + b.h + mm;
  const overlap = (a, b) => !(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y);
  ok(`${tag} headline, offer and CTA inside the stain`, inside(geo.title, geo.stain) && inside(geo.offer, geo.stain) && inside(geo.cta, geo.stain, 6));
  ok(`${tag} cow stays visible`, !overlap(geo.cow, geo.stain) && !overlap(geo.cow, geo.win));
  ok(`${tag} instructions and the opening 20% line removed at victory`, !(await p.locator('.headline').isVisible()) && !(await p.locator('.tease').isVisible()));
  ok(`${tag} CTA visible and clickable`, geo.ctaHit && geo.cta.y + geo.cta.h <= vp.height && (await p.locator('a.cta').getAttribute('href')) === DEST);
  await p.waitForTimeout(2500);
  ok(`${tag} final state holds`, navs.length === 0);
  await p.locator('a.cta').click({ force: true }); await p.waitForTimeout(400);
  ok(`${tag} CTA navigates once to the Starter Kit`, navs.length === 1 && navs[0] === DEST, JSON.stringify(navs));
  ok(`${tag} no console errors`, errs.length === 0, errs.join('|'));
  await ctx.close();
}

// ── Keyboard: focus is visible, Enter pops, Space after that does nothing more
{ const o = await open({ width: 390, height: 664 }); const { p, ctx, navs } = o;
  await p.keyboard.press('Tab');
  const f = await p.evaluate(() => { const a = document.activeElement; return { id: a?.id, outline: getComputedStyle(a).outlineStyle, dash: getComputedStyle(a.querySelector('path')).strokeDasharray } });
  ok('keyboard: Tab focuses the balloon with a visible focus style', f.id === 'balloon' && f.outline !== 'none' && f.dash !== 'none', JSON.stringify(f));
  await p.keyboard.press('Enter'); await p.keyboard.press(' ');
  await p.waitForSelector('.splat svg', { state: 'attached', timeout: 4000 }); await p.waitForTimeout(1200);
  ok('keyboard: Enter pops once and reaches the splash', (await marks(p, 'lb:hit')) === 1 && (await p.locator('a.cta').isVisible()));
  ok('keyboard: focus moves to the CTA', await p.evaluate(() => document.activeElement?.classList.contains('cta')));
  await p.keyboard.press('Enter'); await p.waitForTimeout(400);
  ok('keyboard: Enter on the CTA navigates once', navs.length === 1 && navs[0] === DEST);
  await ctx.close(); }

// ── Sound is off by default: a full run is silent; turning it on persists
{ const o = await open({ width: 390, height: 844 }); const { p, ctx } = o;
  ok('sound toggle: off by default (aria-pressed=false, labelled "Sound off")', (await p.locator('.sound-toggle').getAttribute('aria-pressed')) === 'false' && (await p.locator('.sound-toggle').getAttribute('aria-label')) === 'Sound off');
  const bb = await balloonBox(p); await tap(o, bb.cx, bb.cy);
  await p.waitForTimeout(2200);
  ok('sound toggle: default run plays nothing', (await p.evaluate(() => performance.getEntriesByType('mark').filter(m => m.name.startsWith('lb:sfx:')).length)) === 0);
  ok('sound toggle: still reachable over the victory splash', await p.evaluate(() => { const r = document.querySelector('.sound-toggle').getBoundingClientRect(); return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.closest('.sound-toggle') != null }));
  await p.locator('.sound-toggle').click();
  ok('sound toggle: turning it on is reflected', (await p.locator('.sound-toggle').getAttribute('aria-pressed')) === 'true');
  await p.reload(); await p.waitForTimeout(300);
  ok('sound toggle: choice persists across reloads', (await p.locator('.sound-toggle').getAttribute('aria-pressed')) === 'true');
  await ctx.close(); }

// ── No thanks at the start → DairyPill homepage, once
{ const o = await open({ width: 320, height: 568 }); const { p, ctx, navs } = o;
  const g = await p.evaluate(() => { const r = s => document.querySelector(s).getBoundingClientRect(); const ov = (x, y) => !(x.right <= y.left || y.right <= x.left || x.bottom <= y.top || y.bottom <= x.top); return { vis: r('.skip').width > 0, clear: !ov(r('.skip'), r('.wordmark')) && !ov(r('.skip'), r('.headline')) && !ov(r('.skip'), r('.sound-toggle')), text: document.querySelector('.skip').textContent.trim() } });
  ok('no thanks (start): visible, labelled, clear of logo/headline/sound at 320 px', g.vis && g.clear && g.text === 'No thanks', JSON.stringify(g));
  await p.locator('.skip').click(); await p.waitForTimeout(500);
  ok('no thanks (start): goes to the DairyPill homepage once', navs.length === 1 && navs[0] === 'https://dairypill.com/', JSON.stringify(navs));
  await ctx.close(); }

// ── Victory: no second "No thanks"; the start link is hidden; the demo note is fine print
{ const o = await open({ width: 390, height: 844 }); const { p, ctx } = o;
  const bb = await balloonBox(p); await tap(o, bb.cx, bb.cy);
  await p.waitForTimeout(2600);
  ok('victory: no "No thanks" under the CTA, start link hidden', (await p.locator('.no-thanks').count()) === 0 && (await p.evaluate(() => getComputedStyle(document.querySelector('.skip')).opacity)) === '0');
  const n = await p.evaluate(() => { const e = document.querySelector('.win-note'), cs = getComputedStyle(e); return { text: e.textContent, size: parseFloat(cs.fontSize), bg: cs.backgroundColor, star: document.querySelector('.win-offer strong').textContent } });
  ok('victory: "*Demo offer only." is quiet fine print tied to "20% off*"', n.text === '*Demo offer only.' && n.size <= 10 && n.bg === 'rgba(0, 0, 0, 0)' && n.star === '20% off*', JSON.stringify(n));
  await ctx.close(); }

// ── The tablet: tapping fires a DairyPill tablet that flies to the balloon before it bursts
{ const o = await open({ width: 390, height: 844 }); const { p, ctx } = o;
  const rest = await p.evaluate(() => { const r = document.querySelector('.shots .tablet').getBoundingClientRect(), c = document.querySelector('.scoop').getBoundingClientRect(); return { visible: r.width > 20, beside: r.right < c.left + c.width * 0.35 && r.top > c.top } });
  ok('tablet: waits beside the ice cream before the tap', rest.visible && rest.beside, JSON.stringify(rest));
  const bb = await balloonBox(p);
  await tap(o, bb.cx, bb.cy);
  await p.waitForTimeout(120);
  const mid = await p.evaluate(() => { const t = document.querySelector('.shots .tablet .tablet-body'); if (!t) return null; const r = t.getBoundingClientRect(); return { w: r.width, cx: r.x + r.width / 2, cy: r.y + r.height / 2 } });
  ok('tablet: in flight shortly after the tap, ≈35 px', !!mid && mid.w > 22 && mid.w < 52, JSON.stringify(mid));
  ok('tablet: balloon still intact while the tablet flies', (await marks(p, 'lb:pop')) === 0);
  await p.waitForTimeout(400);
  const d = await p.evaluate(() => { const f = performance.getEntriesByName('lb:fire')[0], q = performance.getEntriesByName('lb:pop')[0]; return q && f ? q.startTime - f.startTime : -1 });
  ok('tablet: balloon bursts when the tablet arrives (~340 ms), tablet removed', d > 300 && d < 450 && (await p.locator('.shots .tablet').count()) === 0, `${d.toFixed(0)} ms`);
  await ctx.close(); }

// ── Tapping the tablet also fires it and pops the balloon (once, double tap guarded)
{ const o = await open({ width: 390, height: 664 }); const { p, ctx } = o;
  const t = await p.evaluate(() => { const r = document.querySelector('.shots .tablet').getBoundingClientRect(); return { cx: r.x + r.width / 2, cy: r.y + r.height / 2 } });
  await tap(o, t.cx, t.cy); await tap(o, t.cx, t.cy);
  await p.waitForSelector('.splat svg', { state: 'attached', timeout: 4000 });
  ok('tablet tap: fires the tablet and pops the balloon once', (await marks(p, 'lb:hit')) === 1 && (await marks(p, 'lb:fire')) === 1 && (await marks(p, 'lb:pop')) === 1);
  await ctx.close(); }

// ── Studio look: flat blue, no clouds, cone contact shadow, no balloon glow, chewing cow at the end
for (const vp of [{ width: 390, height: 844 }, { width: 375, height: 553 }]) {
  const o = await open(vp); const { p, ctx } = o; const tag = `${vp.width}x${vp.height}`;
  const g = await p.evaluate(() => {
    const sh = document.querySelector('.cone-shadow').getBoundingClientRect();
    const cone = document.querySelector('.ice-cream').getBoundingClientRect();
    return { bg: getComputedStyle(document.body).backgroundColor, bgImg: getComputedStyle(document.body).backgroundImage, clouds: document.querySelectorAll('.clouds').length,
      sw: sh.width, sh: sh.height, shBottom: sh.bottom, shCx: sh.x + sh.width / 2, coneCx: cone.x + cone.width / 2, coneBottom: cone.bottom,
      glow: getComputedStyle(document.querySelector('#balloon > path')).animationName, scroll: document.documentElement.scrollHeight > innerHeight };
  });
  ok(`${tag} studio backdrop: flat #B8D8EE, no clouds`, g.bg === 'rgb(184, 216, 238)' && g.bgImg === 'none' && g.clouds === 0, JSON.stringify({ bg: g.bg, img: g.bgImg }));
  ok(`${tag} contact shadow under the cone tip, centred, fits without scrolling`, Math.abs(g.shCx - g.coneCx) < 2 && g.shBottom <= vp.height && !g.scroll && (vp.width !== 390 || (g.sw > 45 && g.sw < 65 && g.sh > 4 && g.sh < 8)), `${g.sw.toFixed(0)}×${g.sh.toFixed(1)} px`);
  ok(`${tag} balloon has no decorative glow`, g.glow === 'none');
  const bb = await balloonBox(p); await tap(o, bb.cx, bb.cy);
  await p.waitForTimeout(2600);
  ok(`${tag} settled cow is the happy chewing cow`, await p.evaluate(() => !!document.querySelector('#cow svg.is-chewing .jaw') && getComputedStyle(document.querySelector('#cow .jaw')).animationName === 'chew'));
  await ctx.close();
}

// ── Space activation
{ const o = await open({ width: 1280, height: 800 }); const { p, ctx } = o;
  await p.keyboard.press('Tab'); await p.keyboard.press(' ');
  await p.waitForTimeout(150);
  ok('keyboard: Space pops the balloon', (await marks(p, 'lb:hit')) === 1);
  await ctx.close(); }

// ── Reduced motion: stationary target, brief transition, splash still state
{ const o = await open({ width: 390, height: 664 }, { reduced: true }); const { p, ctx } = o;
  const x1 = (await balloonBox(p)).cx; await p.waitForTimeout(700); const x2 = (await balloonBox(p)).cx;
  ok('reduced motion: balloon stays still', Math.abs(x2 - x1) < 0.5);
  const bb = await balloonBox(p); await tap(o, bb.cx, bb.cy);
  await p.waitForSelector('.splat svg', { state: 'attached', timeout: 2000 });
  const dt = await p.evaluate(() => performance.getEntriesByName('lb:reveal')[0].startTime - performance.getEntriesByName('lb:hit')[0].startTime);
  ok('reduced motion: brief transition to the splash', dt < 600, `${Math.round(dt)}ms`);
  await p.waitForTimeout(600);
  ok('reduced motion: still stain + CTA', (await p.locator('a.cta').isVisible()) && (await p.evaluate(() => getComputedStyle(document.querySelector('#sp-still')).display)) !== 'none');
  await ctx.close(); }

console.log(results.join('\n'));
console.log(`\n${results.filter(r => r.startsWith('PASS')).length}/${results.length} passed`);
await b.close();
