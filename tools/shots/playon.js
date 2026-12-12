/* Issue #75, Play On: taking the hero in a Lean Back or a Dreamwalk and giving it back, in a headless browser.

   What it drives, and how:
     desk    1280x720, real key and mouse events from Playwright (W, Space, K, Q, V, P, Escape, clicks on the valley,
             on Play and on Resume), the pause menu's button, focus and pause.
     pad     the same page with navigator.getGamepads replaced by a made-up pad. This runs the game's pad code path;
             it is NOT a controller. No controller hardware was involved.
     phone   390x844 and 844x390 with touch enabled, real touch events sent through Chrome's own input pipeline
             (Input.dispatchTouchEvent), so the page receives pointer events of type "touch". This is NOT a phone.
   Each check prints PASS or FAIL with what was read from the page. Frames go to docs/evidence/playon-*.jpg and the log to
   docs/evidence/playon-checks.txt. The renderer is software (SwiftShader): it shows what is drawn, never how fast.

   Run:  PLAYWRIGHT=/path/to/node_modules/playwright-core THREE_LOCAL=/path/to/three.min.js node tools/shots/playon.js
   Env:  PORT (8793), CHROME (/usr/bin/google-chrome), OUT (docs/evidence), LL_ROOT (the repository). */
'use strict';
const http = require('http'), fs = require('fs'), path = require('path');
const root = process.env.LL_ROOT || path.join(__dirname, '..', '..'), port = +(process.env.PORT || 8793), out = process.env.OUT || path.join(root, 'docs', 'evidence');
const pw = require(process.env.PLAYWRIGHT || 'playwright');
const types = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.mp4': 'video/mp4', '.woff2': 'font/woff2' };
const srv = http.createServer(function (q, r) {
  let u = decodeURIComponent(q.url.split('?')[0]); if (u === '/') u = '/index.html';
  const f = path.join(root, path.normalize(u)); if (f.indexOf(root) !== 0) { r.writeHead(403); r.end(); return; }
  fs.readFile(f, function (e, d) { if (e) { r.writeHead(404); r.end(); } else { r.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }); r.end(d); } });
}).listen(port);

const log = []; let fails = 0, passes = 0;
const say = function (s) { log.push(s); console.log(s); };
const check = function (name, ok, detail) { if (ok) passes++; else fails++; say((ok ? 'PASS  ' : 'FAIL  ') + name + (detail !== undefined ? '\n        ' + (typeof detail === 'string' ? detail : JSON.stringify(detail)) : '')); };

/* What the page says about the match. `id` is a mark put on the world object, so a reload or a new world shows. */
const read = function (pg) {
  return pg.evaluate(function () {
    const W = LL.sim.W, p = W.player, A = LL.audio.state ? LL.audio.state() : null, vis = function (id) { const e = document.getElementById(id); if (!e || e.hidden) return false; const c = getComputedStyle(e); return c.display !== 'none' && c.visibility !== 'hidden'; };
    if (!W.__id) W.__id = Math.random().toString(36).slice(2);
    return { id: W.__id, t: +W.t.toFixed(2), hands: W.hands, useAI: p.useAI, lean: W.lean, dream: W.dream, auto: W.auto, mode: W.mode, over: W.over, hero: p.def.name, lens: W.lens, lane: p.ai.lane,
      fold: W.creases.map(function (c) { return c.n + ':' + (c.t > 0 ? 'on' : 'off'); }).join(' '), goals: Object.keys(W.goals.done).join(','), level: p.level, total: Math.round(p.total),
      x: +p.x.toFixed(1), z: +p.z.toFixed(1), cue: A && A.cue, body: document.body.className, tag: W.hands ? document.getElementById('handTag').textContent : document.getElementById('leanTag').textContent, btn: document.getElementById(W.hands ? 'bHand' : 'lPlay').textContent,
      handShown: vis('hand'), named: vis(W.hands ? 'handTag' : 'leanTag') && vis(W.hands ? 'bHand' : 'lPlay'), leanRow: vis('lean'), cross: vis('cross'), abil: vis('abil'), touch: vis('touch'), pauseShown: vis('pause'), locked: !!document.pointerLockElement, focus: document.activeElement ? document.activeElement.id || document.activeElement.tagName : '' };
  });
};
const kept = function (a, b) { return ['id', 'hero', 'lens', 'lane', 'fold', 'goals', 'level', 'mode', 'lean', 'dream', 'auto', 'cue'].filter(function (k) { return a[k] !== b[k]; }); };
const brief = function (s) { return { t: s.t, hands: s.hands, useAI: s.useAI, lean: s.lean, dream: s.dream, tag: s.tag, btn: s.btn, body: s.body, locked: s.locked }; };

async function open(b, opts, cfg) {
  const ctx = await b.newContext(opts), pg = await ctx.newPage(), errs = [];
  pg.on('pageerror', function (e) { errs.push(String(e && e.message || e)); });
  pg.on('console', function (m) { if (m.type() === 'error' && !/favicon|net::ERR/.test(m.text())) errs.push('console: ' + m.text().slice(0, 200)); });
  await pg.route('**/*', function (rt) { const u = rt.request().url(); if (u.indexOf('three.min.js') >= 0 && process.env.THREE_LOCAL) return rt.fulfill({ path: process.env.THREE_LOCAL, contentType: 'text/javascript' }); if (u.indexOf('http://localhost') === 0) return rt.continue(); return rt.abort(); });
  await pg.goto('http://localhost:' + port + '/', { waitUntil: 'load', timeout: 60000 }); await pg.waitForTimeout(2500);
  await pg.evaluate(function (c) { for (const k in c) LL.cfg[k] = c[k]; }, cfg);
  await pg.evaluate(function () { document.getElementById('bPlay').click(); });
  await pg.waitForFunction(function () { const W = LL.sim.W; return W && W.player && !W.auto === false && !document.getElementById('hud').hidden && W.t > 0.3 && document.getElementById('title').hidden; }, null, { timeout: 60000 });
  await pg.waitForTimeout(1200);
  return { ctx: ctx, pg: pg, errs: errs };
}
const until = function (pg, fn, arg) { return pg.waitForFunction(fn, arg, { timeout: 20000 }).then(function () { return true; }, function () { return false; }); };
const shot = function (pg, name) { return pg.screenshot({ path: path.join(out, 'playon-' + name + '.jpg'), type: 'jpeg', quality: 72 }); };

(async function () {
  const b = await pw.chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
  say('Play On (#75) browser checks · ' + new Date().toISOString().slice(0, 10) + ' · ' + b.version() + ', headless, software renderer');
  say('Not human play, not a phone, not a controller. See the header of tools/shots/playon.js.\n');

  /* ---------- desk: Lean Back, keyboard and mouse ---------- */
  say('== Lean Back, 1280x720, keyboard and mouse');
  let o = await open(b, { viewport: { width: 1280, height: 720 } }, { lean: true, dream: false, mode: 'match', hero: 0 }), pg = o.pg;
  let s0 = await read(pg);
  check('starts sitting back, mode named, chair controls shown', s0.lean && !s0.hands && s0.useAI && s0.named && !s0.handShown && s0.leanRow && !s0.cross && /Lean back/.test(s0.tag) && /Play/.test(s0.btn), brief(s0));
  await shot(pg, 'desk-1-sitting');

  await pg.keyboard.press('KeyB');
  const shop = await until(pg, function () { return LL.ui.screen === 'shop'; });
  await pg.keyboard.press('KeyK');
  await pg.waitForTimeout(300);
  let shopState = await read(pg);
  check('K in the shop does not take the hero behind the menu', shop && !shopState.hands && shopState.useAI && shopState.id === s0.id, brief(shopState));
  await pg.keyboard.down('KeyW');
  await pg.keyboard.press('Escape');
  const closed = await until(pg, function () { return LL.ui.screen === null; });
  await pg.evaluate(function () { return new Promise(function (r) { requestAnimationFrame(function () { requestAnimationFrame(r); }); }); });
  shopState = await read(pg);
  await pg.keyboard.up('KeyW');
  check('closing the shop while watching leaves the pointer free; held movement does not take the hero', closed && !shopState.hands && !shopState.locked && !shopState.pauseShown, brief(shopState));


  await pg.keyboard.press('KeyQ'); await pg.waitForTimeout(400); await pg.keyboard.press('KeyV'); await pg.waitForTimeout(900);
  let s = await read(pg);
  check('the chair\'s own keys still belong to the chair: Q calls a thread, V changes the view, neither takes the hero', !s.hands && s.lane === 0 && s.lens !== s0.lens, { lane: s.lane, lens: s0.lens + ' -> ' + s.lens, hands: s.hands });
  const sit = s;

  await pg.evaluate(function () { // Observe the first sim step after takeover, independent of software-renderer speed.
    window.__firstPlayOnStep = null;
    const S = LL.sim, step = S.step;
    S.step = function (dt) {
      if (S.W.hands) {
        const c = S.W.player.ctl;
        window.__firstPlayOnStep = Math.hypot(c.mx, c.mz);
        S.step = step;
      }
      return step(dt);
    };
  });
  await pg.keyboard.down('KeyW'); const took = await until(pg, function () { return LL.sim.W.hands; });
  const firstMotion = await pg.evaluate(function () { return window.__firstPlayOnStep; });
  await pg.keyboard.up('KeyW');
  s = await read(pg);
  check('W takes the hero at once; same world, no reload', took && s.hands && !s.useAI && kept(sit, s).length === 0 && s.t >= sit.t, { changed: kept(sit, s), now: brief(s) });
  check('the player\'s HUD comes back and the mode is still named, with its way home', s.cross && s.abil && !s.leanRow && s.handShown && s.named && /waits/.test(s.tag) && /Resume Lean back/.test(s.btn), { tag: s.tag, btn: s.btn, body: s.body, cross: s.cross, abil: s.abil, leanRow: s.leanRow });
  check('the first simulation step after takeover receives the held direction', firstMotion > 0.9, { firstMotion: firstMotion });
  say('        pointer lock after the keyboard take: ' + s.locked + ' (headless Chrome; a real browser may ask or refuse)');
  await shot(pg, 'desk-2-hands');
  const held = s; await pg.waitForTimeout(1500); s = await read(pg);
  check('nothing fights for the hero: with no keys down it stands where the player left it', Math.hypot(s.x - held.x, s.z - held.z) < 1.5 && s.hands, { moved: +Math.hypot(s.x - held.x, s.z - held.z).toFixed(2) });

  await pg.keyboard.press('KeyK'); const gave = await until(pg, function () { return !LL.sim.W.hands; }); await pg.waitForTimeout(700);
  let r = await read(pg);
  check('K gives it back; view, hero, thread, fold, clock, progress and music carry on', gave && !r.hands && r.useAI && kept(s, r).length === 0 && r.t >= s.t && r.leanRow && !r.cross && !r.locked, { changed: kept(s, r), t: s.t + ' -> ' + r.t, cue: r.cue, now: brief(r) });

  await pg.keyboard.press('Space'); await until(pg, function () { return LL.sim.W.hands; }); s = await read(pg);
  check('Space (jump) takes it too', s.hands && !s.useAI, brief(s));
  /* giving it back with a direction still held: the held key must not take it straight back, a fresh press must */
  await pg.keyboard.down('KeyA'); await pg.waitForTimeout(500); await pg.keyboard.press('KeyK'); await until(pg, function () { return !LL.sim.W.hands; }); await pg.waitForTimeout(1500); s = await read(pg);
  const stay = !s.hands && !s.pauseShown; await pg.keyboard.up('KeyA'); await pg.waitForTimeout(500); await pg.keyboard.down('KeyA'); const again = await until(pg, function () { return LL.sim.W.hands; }); await pg.keyboard.up('KeyA'); r = await read(pg);
  check('K with A still held gives it back and it stays given; letting go and pressing A again takes it', stay && again && r.hands && !r.pauseShown, { stayedGiven: stay, retaken: again, paused: r.pauseShown });
  /* take, give and take again as fast as the keys go: the pointer being let go must not be read as an Escape */
  await pg.keyboard.press('KeyK'); await pg.keyboard.press('Space'); await pg.keyboard.press('KeyK'); await pg.keyboard.press('Space'); await pg.waitForTimeout(1500); s = await read(pg);
  check('take and give in quick succession never ends in a pause nobody asked for', !s.pauseShown, { hands: s.hands, paused: s.pauseShown, locked: s.locked });
  if (s.hands) { await pg.keyboard.press('KeyK'); await until(pg, function () { return !LL.sim.W.hands; }); }

  await pg.mouse.click(640, 300); const byClick = await until(pg, function () { return LL.sim.W.hands; }); s = await read(pg);
  check('a click on the valley takes it', byClick && s.hands, brief(s));

  await pg.keyboard.press('KeyP'); const paused = await until(pg, function () { return !document.getElementById('pause').hidden; }); const tP = (await read(pg)).t;
  await pg.keyboard.press('KeyW'); await pg.keyboard.press('KeyK'); await pg.waitForTimeout(900); s = await read(pg); /* Space is left out: it presses the menu's focused button, as it should */
  check('P pauses; while paused the clock stands and W and K change nothing', paused && s.pauseShown && s.hands && Math.abs(s.t - tP) < 0.01, { t: tP + ' -> ' + s.t, hands: s.hands, locked: s.locked });
  const lab = await pg.evaluate(function () { return document.getElementById('bAuto').textContent; });
  await pg.evaluate(function () { document.getElementById('bAuto').click(); }); await until(pg, function () { return !LL.sim.W.hands && document.getElementById('pause').hidden; }); r = await read(pg);
  check('the pause menu offers the way back and it works with the mouse alone; the pointer is left free for the chair', /Resume Lean back/.test(lab) && !r.hands && r.lean && !r.pauseShown && !r.locked && r.id === s.id && r.lens === s.lens && r.lane === s.lane && r.t >= s.t, { label: lab, locked: r.locked, t: s.t + ' -> ' + r.t });
  await pg.keyboard.press('KeyP'); await until(pg, function () { return !document.getElementById('pause').hidden; }); const lab2 = await pg.evaluate(function () { return document.getElementById('bAuto').textContent; });
  await pg.evaluate(function () { document.getElementById('bAuto').click(); }); await until(pg, function () { return LL.sim.W.hands && document.getElementById('pause').hidden; }); s = await read(pg);
  check('and the same button takes the hero from a pause, keeping the mode', /Play it yourself/.test(lab2) && s.hands && s.lean && !s.pauseShown, { label: lab2, now: brief(s) });
  await pg.keyboard.press('Escape'); const escP = await until(pg, function () { return !document.getElementById('pause').hidden; }); await pg.waitForTimeout(1200); s = await read(pg);
  check('Escape, with the hero in hand, frees the mouse and pauses, as in a played match', escP && s.pauseShown && !s.locked && s.hands, { paused: s.pauseShown, locked: s.locked });
  await pg.keyboard.press('KeyP'); await until(pg, function () { return document.getElementById('pause').hidden; }); await pg.keyboard.press('KeyK'); await until(pg, function () { return !LL.sim.W.hands; });

  /* the #hand button, pressed as a person would, at its place on the screen */
  let box = await pg.locator('#lPlay').boundingBox();
  await pg.mouse.click(box.x + box.width / 2, box.y + box.height / 2); const byBtn = await until(pg, function () { return LL.sim.W.hands; }); s = await read(pg);
  check('Play, the last button of the chair\'s row, takes the hero with a real click at its place', byBtn && s.hands, { box: box && [Math.round(box.x), Math.round(box.y), Math.round(box.width), Math.round(box.height)], btn: s.btn });
  await pg.keyboard.press('KeyK'); await until(pg, function () { return !LL.sim.W.hands; });
  await pg.focus('#lPlay'); await pg.keyboard.press('Enter'); const byEnter = await until(pg, function () { return LL.sim.W.hands; }); s = await read(pg);
  check('Play is a real button: focus and Enter take the hero', byEnter && s.hands, brief(s));
  await pg.keyboard.press('KeyK');
  await pg.locator('#lPlay').waitFor({ state: 'visible' });
  await pg.evaluate(function () {
    const S = LL.sim, I = LL.input, take = S.takeOver, give = S.resumeAuto, edge = I.take;
    const count = window.__nativeHandoff = { take: 0, give: 0, jumps: 0 };
    S.takeOver = function () { const ok = take(); if (ok) count.take++; return ok; };
    S.resumeAuto = function () { const ok = give(); if (ok) count.give++; return ok; };
    I.take = function (n) { const ok = edge(n); if (n === 'jump' && ok) count.jumps++; return ok; };
  });
  await pg.focus('#lPlay');
  await pg.keyboard.press('Tab');
  const tabbed = await pg.evaluate(function () { return document.activeElement !== document.getElementById('lPlay') && LL.ui.screen === null; });
  await pg.focus('#lPlay');
  await pg.keyboard.press('Space');
  await pg.locator('#bHand').waitFor({ state: 'visible' });
  await pg.focus('#bHand');
  await pg.keyboard.press('Space');
  await pg.locator('#lPlay').waitFor({ state: 'visible' });
  const presses = await pg.evaluate(function () { return window.__nativeHandoff; });
  check('Tab moves focus without opening Shop; focused Space takes and returns once without jumping', tabbed && presses.take === 1 && presses.give === 1 && presses.jumps === 0, { tabbed: tabbed, presses: presses });
  await pg.keyboard.press('KeyK');
  await pg.locator('#bHand').waitFor({ state: 'visible' });
  const aria = await pg.evaluate(function () { const g = document.getElementById('hand'), t = document.getElementById('handTag'), l = document.getElementById('leanTag'), bb = document.getElementById('bHand'); return { group: g.getAttribute('role') + ' "' + g.getAttribute('aria-label') + '"', status: t.getAttribute('role') + ' ' + t.getAttribute('aria-live') + ' / ' + l.getAttribute('role') + ' ' + l.getAttribute('aria-live'), button: bb.tagName + ' "' + bb.textContent + '" keyshortcuts=' + bb.getAttribute('aria-keyshortcuts') }; });
  check('both names of the mode are polite live regions, and Resume is a button that names its key', /status polite \/ status polite/.test(aria.status) && /BUTTON "Resume Lean back · K" keyshortcuts=K/.test(aria.button), aria);
  say('        with the mouse captured for looking, Resume cannot be clicked on a desktop; K and the pause menu are its ways (checked above). Its tap is checked under touch.');
  await pg.keyboard.press('KeyK'); await until(pg, function () { return !LL.sim.W.hands; });

  /* the old way out of the mode */
  await pg.keyboard.press('Space'); await until(pg, function () { return LL.sim.W.hands; });
  await pg.evaluate(function () { LL.sim.setAuto(false); }); await pg.waitForTimeout(500); s = await read(pg);
  check('the model\'s old "end the mode" call still ends it outright', !s.lean && !s.hands && !s.useAI && !s.handShown, brief(s));
  check('no page errors (desk, Lean Back)', o.errs.length === 0, o.errs.length ? o.errs : undefined);
  await o.ctx.close();

  /* ---------- desk: Dreamwalk ---------- */
  say('\n== Dreamwalk, 1280x720');
  o = await open(b, { viewport: { width: 1280, height: 720 } }, { lean: false, dream: true, mode: 'match', hero: 1 }); pg = o.pg;
  await pg.evaluate(function () { document.getElementById('lFast').click(); document.getElementById('lFast').click(); });
  /* Match seconds per second of frame time, as the loop counts it (each frame's step is capped at 0.1 s, and a software
     renderer hits that cap), so 1 is life's pace and 4 is the fastest Dreamwalk whatever the frame rate. */
  await pg.evaluate(function () { let last = performance.now(); window.__acc = 0; const f = function (now) { window.__acc += Math.min(0.1, (now - last) / 1000); last = now; requestAnimationFrame(f); }; requestAnimationFrame(f); });
  const rate = async function () { const a = await pg.evaluate(function () { return [LL.sim.W.t, window.__acc]; }); await pg.waitForTimeout(4000); const c = await pg.evaluate(function () { return [LL.sim.W.t, window.__acc]; }); return (c[0] - a[0]) / (c[1] - a[1]); };
  s0 = await read(pg); const fastLabel = await pg.evaluate(function () { return document.getElementById('lFast').textContent; }); const r4 = await rate();
  check('starts as a Dreamwalk, named, running faster than life', s0.dream && s0.lean && !s0.hands && /Dreamwalk/.test(s0.tag) && r4 > 3.2, { tag: s0.tag, fast: fastLabel, pace: +r4.toFixed(2) });
  await shot(pg, 'dream-1-sitting');
  const before = await read(pg);
  await pg.keyboard.down('KeyD'); await until(pg, function () { return LL.sim.W.hands; }); await pg.waitForTimeout(600); await pg.keyboard.up('KeyD');
  s = await read(pg); const r1 = await rate();
  check('D takes the hero in a Dreamwalk; same world, still a Dreamwalk', s.hands && !s.useAI && s.dream && s.id === before.id && s.hero === before.hero && s.t >= before.t, { tag: s.tag, btn: s.btn });
  check('in the player\'s hands it runs at life\'s pace', r1 > 0.8 && r1 < 1.25, { pace: +r1.toFixed(2), was: +r4.toFixed(2) });
  await pg.keyboard.press('KeyV'); await pg.waitForTimeout(900); const mine = await read(pg);
  await pg.waitForTimeout(6000); s = await read(pg);
  check('the player\'s view stays the player\'s for as long as they hold the hero', s.lens === mine.lens && s.hands, { lens: mine.lens, after6s: s.lens });
  await shot(pg, 'dream-2-hands');
  await pg.keyboard.press('KeyK'); await until(pg, function () { return !LL.sim.W.hands; }); r = await read(pg);
  const home = await pg.evaluate(function () { return LL.sim.W.dreamS.home; }), fast2 = await pg.evaluate(function () { return document.getElementById('lFast').textContent; }), r4b = await rate();
  check('K resumes the Dreamwalk from here: same world, the view it found is its home, its speed comes back', !r.hands && r.useAI && r.dream && r.id === s.id && home === mine.lens && fast2 === fastLabel && r4b > 3.2, { home: home, fast: fast2, pace: +r4b.toFixed(2), tag: r.tag });
  check('no page errors (desk, Dreamwalk)', o.errs.length === 0, o.errs.length ? o.errs : undefined);
  await o.ctx.close();

  /* ---------- pad code path, with a made-up pad ---------- */
  say('\n== Pad code path, with a made-up pad (navigator.getGamepads replaced; no controller hardware)');
  o = await open(b, { viewport: { width: 1280, height: 720 } }, { lean: true, dream: false, mode: 'match', hero: 0 }); pg = o.pg;
  await pg.evaluate(function () { const pad = window.__pad = { connected: true, id: 'made-up pad', axes: [0, 0, 0, 0], buttons: [] }; for (let i = 0; i < 17; i++) pad.buttons.push({ pressed: false, value: 0 }); navigator.getGamepads = function () { return [pad]; }; });
  const padButton = function (i, pressed) {
    // A wall-clock delay can end before the software renderer has yielded a poll.
    return pg.evaluate(function (b) {
      window.__pad.buttons[b.i] = { pressed: b.pressed, value: b.pressed ? 1 : 0 };
      return new Promise(function (r) { requestAnimationFrame(function () { requestAnimationFrame(r); }); });
    }, { i: i, pressed: pressed });
  };
  const press = async function (i) { await padButton(i, true); await padButton(i, false); };
  await press(4); s = await read(pg);
  check('LB still calls a thread from the chair and does not take the hero', !s.hands && s.lane === 0 && /pad/.test(s.body), { lane: s.lane, body: s.body });
  await pg.evaluate(function () { window.__pad.axes[1] = -0.9; }); const padTook = await until(pg, function () { return LL.sim.W.hands; }); await pg.waitForTimeout(500); await pg.evaluate(function () { window.__pad.axes[1] = 0; });
  s = await read(pg);
  check('pushing the left stick takes the hero; the button names L3', padTook && s.hands && /L3/.test(s.btn), { btn: s.btn, tag: s.tag });
  s = await read(pg); await press(10); r = await read(pg);
  check('L3 gives it back', !r.hands && r.useAI && kept(s, r).filter(function (k) { return k !== 'goals' && k !== 'level'; }).length === 0 && r.t >= s.t, { changed: kept(s, r), btn: r.btn });
  await press(10); s = await read(pg);
  check('L3 takes it as well', s.hands, brief(s));
  await press(9); s = await read(pg); await press(9); r = await read(pg);
  check('Start pauses and resumes with the hero still the player\'s', s.pauseShown && !r.pauseShown && r.hands, { paused: s.pauseShown, after: brief(r) });
  check('no page errors (pad path)', o.errs.length === 0, o.errs.length ? o.errs : undefined);
  await o.ctx.close();

  /* ---------- touch ---------- */
  for (const v of [{ name: 'phone-portrait', w: 390, h: 844 }, { name: 'phone-landscape', w: 844, h: 390 }]) {
    say('\n== Touch events, ' + v.w + 'x' + v.h + ' (a desktop Chrome with touch enabled; not a phone)');
    o = await open(b, { viewport: { width: v.w, height: v.h }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }, { lean: true, dream: false, mode: 'match', hero: 2 }); pg = o.pg;
    const cdp = await o.ctx.newCDPSession(pg), touch = function (type, pts) { return cdp.send('Input.dispatchTouchEvent', { type: type, touchPoints: pts }); };
    const tap = async function (x, y) { await touch('touchStart', [{ x: x, y: y, id: 1 }]); await pg.waitForTimeout(60); await touch('touchEnd', []); await pg.waitForTimeout(500); };
    const mid = async function (sel) { const bb = await pg.locator(sel).boundingBox(); return bb && { x: bb.x + bb.width / 2, y: bb.y + bb.height / 2, w: bb.width, h: bb.height }; };
    let c = await mid('#lCall2'); await tap(c.x, c.y); s = await read(pg);
    check('a tap on a chair button still calls a thread and does not take the hero', !s.hands && s.lane === 2 && /touch/.test(s.body), { lane: s.lane, body: s.body });
    await tap(v.w * 0.7, v.h * 0.4); s = await read(pg);
    check('a plain tap on the valley does not take the hero by accident', !s.hands, brief(s));
    const hb = await mid('#lPlay'), row = await pg.evaluate(function () { const q = document.getElementById('lean').getBoundingClientRect(), t = document.getElementById('leanTag').getBoundingClientRect(); return { left: Math.round(q.left), right: Math.round(q.right), top: Math.round(q.top), bottom: Math.round(q.bottom), tagH: Math.round(t.height) }; });
    check('sitting back, the mode is named over the chair\'s row, Play is thumb-sized, and the row is wholly on screen', s.named && hb.h >= 44 && row.left >= 0 && row.right <= v.w && row.bottom <= v.h && row.tagH > 0, { play: [Math.round(hb.w), Math.round(hb.h)], row: row, tag: s.tag });
    await shot(pg, v.name + '-1-sitting');
    const x0 = v.w * 0.2, y0 = v.h * 0.62;
    await touch('touchStart', [{ x: x0, y: y0, id: 1 }]); for (let i = 1; i <= 6; i++) { await touch('touchMove', [{ x: x0, y: y0 - i * 9, id: 1 }]); await pg.waitForTimeout(40); }
    const tTook = await until(pg, function () { return LL.sim.W.hands; }); await pg.waitForTimeout(700); const mv = await read(pg); await touch('touchEnd', []); await pg.waitForTimeout(500);
    r = await read(pg);
    check('dragging the left thumb takes the hero and moves it; the touch buttons appear', tTook && r.hands && r.touch && !r.leanRow && r.id === s.id && r.lens === s.lens && r.lane === s.lane && Math.hypot(mv.x - s.x, mv.z - s.z) > 0.3, { moved: +Math.hypot(mv.x - s.x, mv.z - s.z).toFixed(2), tag: r.tag, btn: r.btn });
    await shot(pg, v.name + '-2-hands');
    c = await mid('#bHand'); const clear = await pg.evaluate(function () { const a = document.getElementById('hand').getBoundingClientRect(); return ['tFire', 'tJump', 'tDash', 'tReload', 'tZip', 'score', 'hpWrap', 'stam', 'bPause', 'ab0', 'ab1', 'ab2', 'mini', 'moons', 'cross', 'topR', 'quest'].filter(function (id) { const e = document.getElementById(id); if (!e || e.hidden) return false; const q = e.getBoundingClientRect(); return q.width > 0 && q.height > 0 && getComputedStyle(e).display !== 'none' && !(q.right <= a.left || q.left >= a.right || q.bottom <= a.top || q.top >= a.bottom); }); });
    check('with the touch HUD up, the waiting mode and its Resume button (thumb-sized) are clear of the play buttons and the top of the HUD', clear.length === 0 && c.h >= 44, { overlaps: clear, button: [Math.round(c.w), Math.round(c.h)] });
    r = await read(pg); await pg.locator('#bHand').tap();
    const tGave = await until(pg, function () { return !LL.sim.W.hands; });
    await pg.locator('#lPlay').waitFor({ state: 'visible' }); s = await read(pg);
    check('a tap on Resume gives it back; same world, chair controls return', tGave && !s.hands && s.useAI && s.leanRow && !s.touch && kept(r, s).filter(function (k) { return k !== 'goals' && k !== 'level'; }).length === 0 && s.t >= r.t, { changed: kept(r, s), tag: s.tag });
    await pg.locator('#lPlay').tap();
    await pg.locator('#bHand').waitFor({ state: 'visible' }); s = await read(pg);
    check('a tap on Play takes it without moving', s.hands, { btn: s.btn });
    check('no page errors (' + v.name + ')', o.errs.length === 0, o.errs.length ? o.errs : undefined);
    await o.ctx.close();
  }

  say('\n== First Rain and Ever Fallen keep their mode through a handoff');
  for (const q of [{ mode: 'short', dream: false }, { mode: 'fallen', dream: true }]) {
    o = await open(b, { viewport: { width: 1120, height: 720 }, reducedMotion: 'reduce' }, { ...q, lean: true, hero: 0, low: true });
    pg = o.pg;
    const before = await read(pg);
    await pg.keyboard.press('KeyK');
    const tookMode = await until(pg, function () { return LL.sim.W.hands; });
    await pg.locator('#bHand').waitFor({ state: 'visible' });
    const during = await read(pg);
    await pg.keyboard.press('KeyK');
    const gaveMode = await until(pg, function () { return !LL.sim.W.hands; });
    await pg.locator('#lPlay').waitFor({ state: 'visible' });
    const after = await read(pg);
    check(q.mode + ' keeps mode and world in Lighter graphics with reduced motion', tookMode && gaveMode && during.handShown && after.leanRow && before.id === during.id && during.id === after.id && before.mode === q.mode && during.mode === q.mode && after.mode === q.mode && during.dream === q.dream && after.dream === q.dream && after.useAI && after.t >= during.t && during.t >= before.t && o.errs.length === 0, { before: brief(before), during: brief(during), after: brief(after), errors: o.errs });
    await o.ctx.close();
  }

  say('\n' + passes + ' passed, ' + fails + ' failed');
  fs.writeFileSync(path.join(out, 'playon-checks.txt'), log.join('\n') + '\n');
  await b.close(); srv.close(); process.exit(fails ? 1 : 0);
})().catch(function (e) { console.error('RUNFAIL', e); try { srv.close(); } catch (x) {} process.exit(2); });
