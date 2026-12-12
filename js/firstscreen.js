/* LIVLOCH · first screen: says, beside Walk in and on the "Change the match" fold, what is chosen right now.
   DESIGN: the title used to open on every choice at once (five hero cards with their kits, three rows of chips,
   five buttons and thirteen paragraphs of rules): at 1920x1080 a first visitor met a page of small text before a
   button. The owner's own gate for this phase is "would he finish a match and start another"; a stranger's gate
   starts earlier, at "do they press Walk in". So Walk in comes first, the chosen hero is told under the five names,
   and the rest folds away. Nothing was removed: every chip and button is the same element with the same id,
   wired by ui.js as before. This file only reads what they say (their aria-pressed), writes two lines of text and copies the chosen hero's
   story and kit into #heroCard.
   It is presentation only: it touches no model state and nothing here is read by sim.js or core.js. */
(function () {
  'use strict';
  const $ = function (id) { return document.getElementById(id); }, title = $('title'), go = $('goLine'), fold = $('foldLine');
  if (!title || !go || !fold) return;
  const text = function (sel) { const e = title.querySelector(sel); return e ? e.textContent.trim() : ''; };
  const pressed = function (id) { const e = $(id); return e && e.getAttribute('aria-pressed') === 'true'; };
  function say() {
    const hero = text('.hero[aria-pressed="true"] h4'), mode = text('[data-mode][aria-pressed="true"]'), diff = text('[data-diff][aria-pressed="true"]'),
      look = text('#looks [aria-pressed="true"]'), extra = (pressed('cLean') ? ', leaning back' : '') + (pressed('cDream') ? ', as a Dreamwalk' : '');
    const a = (mode || 'A match') + (hero ? ' as ' + hero : '') + extra + '.', b = [mode, diff, look].filter(Boolean).join(' · ') + extra;
    if (go.textContent !== a) go.textContent = a; if (fold.textContent !== b) fold.textContent = b;
    // the chosen hero, told once under the row of names: the card's own story and kit, copied, never rewritten
    const chosen = title.querySelector('.hero[aria-pressed="true"]'), card = $('heroCard');
    if (card && chosen) { const p = chosen.querySelector('p'), ul = chosen.querySelector('ul'), html = (p ? p.outerHTML : '') + (ul ? ul.outerHTML : '');
      if (card.dataset.for !== chosen.textContent) { card.dataset.for = chosen.textContent; card.innerHTML = html; card.style.setProperty('--hc', chosen.style.getPropertyValue('--hc')); } }
  }
  // ui.js flips aria-pressed on the chips and cards and fills #looks after load; watch rather than hook each handler.
  new MutationObserver(say).observe(title, { subtree: true, attributes: true, attributeFilter: ['aria-pressed'], childList: true });
  say();
  // Whoever opened a fold last visit meant to: keep it as they left it (a small courtesy, never a rule).
  ['fold', 'foldHow'].forEach(function (id) {
    const d = $(id); if (!d) return;
    try { if (sessionStorage.getItem('ll.' + id) === '1') d.open = true; } catch (e) { /* private mode: folds start closed */ }
    d.addEventListener('toggle', function () { try { sessionStorage.setItem('ll.' + id, d.open ? '1' : '0'); } catch (e) { /* same */ } });
  });
})();
