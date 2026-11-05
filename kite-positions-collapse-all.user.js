// ==UserScript==
// @name         Kite Positions - Collapse All Groups
// @namespace    kite-positions-collapse-all
// @version      1.2.0
// @description  Adds "Collapse All" / "Expand All" buttons for the grouped rows on Zerodha Kite's Positions page, and auto-collapses groups whenever you land on the page.
// @author       pankaj
// @match        https://kite.zerodha.com/*
// @icon         https://kite.zerodha.com/favicon.ico
// @grant        none
// @run-at       document-idle
// ==/UserScript==

(function () {
  'use strict';

  // Selector for a group header row on the Positions page, e.g.:
  // <tr role="button" aria-expanded="true" class="group-header-cell">RELIANCE - Sept (1) ...</tr>
  const GROUP_ROW_SELECTOR = 'tr.group-header-cell[role="button"]';

  const BAR_ID = 'kpca-bar';
  const POSITION_KEY = 'kpca-bar-position'; // remembers where you dragged the bar
  const RULES_KEY = 'kpca-rules-text'; // your saved trading rules
  const RULES_OPEN_KEY = 'kpca-rules-open'; // whether the rules panel was left open
  const RULES_PANEL_ID = 'kpca-rules-panel';
  const AUTO_COLLAPSE_ATTEMPTS = 20; // keep polling for ~6s while the table mounts
  const AUTO_COLLAPSE_INTERVAL_MS = 300;

  function isPositionsPage() {
    return location.pathname.startsWith('/positions');
  }

  function getGroupRows() {
    return Array.from(document.querySelectorAll(GROUP_ROW_SELECTOR));
  }

  // Kite toggles a group by handling a click on its header row and flipping
  // aria-expanded. We only click rows that aren't already in the state we want,
  // so this is safe to call repeatedly.
  function setAllGroups(expanded) {
    getGroupRows().forEach((row) => {
      const isExpanded = row.getAttribute('aria-expanded') === 'true';
      if (isExpanded !== expanded) {
        row.click();
      }
    });
  }

  function ensureBar() {
    if (document.getElementById(BAR_ID)) return;

    const bar = document.createElement('div');
    bar.id = BAR_ID;
    bar.style.cssText =
      'position:fixed;right:20px;bottom:20px;z-index:99999;display:flex;align-items:center;gap:8px;font-family:inherit;';

    // Drag handle: grab the grip to move the whole bar. Only the grip starts a
    // drag, so the buttons keep behaving like plain buttons.
    const handle = document.createElement('div');
    handle.textContent = '\u22EE\u22EE';
    handle.title = 'Drag to move';
    handle.style.cssText =
      'padding:6px 4px;font-size:14px;line-height:1;letter-spacing:-3px;color:#888;' +
      'background:rgba(128,128,128,.15);border-radius:4px;cursor:grab;user-select:none;touch-action:none;';

    const buttonStyle = (bg) =>
      `padding:8px 14px;font-size:12px;font-weight:600;border-radius:4px;border:none;` +
      `background:${bg};color:#fff;cursor:pointer;box-shadow:0 2px 6px rgba(0,0,0,.25);`;

    const collapseBtn = document.createElement('button');
    collapseBtn.type = 'button';
    collapseBtn.textContent = 'Collapse All';
    collapseBtn.style.cssText = buttonStyle('#387ed1');
    collapseBtn.addEventListener('click', () => setAllGroups(false));

    const expandBtn = document.createElement('button');
    expandBtn.type = 'button';
    expandBtn.textContent = 'Expand All';
    expandBtn.style.cssText = buttonStyle('#5a5a5a');
    expandBtn.addEventListener('click', () => setAllGroups(true));

    const rulesBtn = document.createElement('button');
    rulesBtn.type = 'button';
    rulesBtn.textContent = 'Rules';
    rulesBtn.title = 'Show / hide your trading rules';
    rulesBtn.style.cssText = buttonStyle('#e07b39');

    bar.appendChild(handle);
    bar.appendChild(collapseBtn);
    bar.appendChild(expandBtn);
    bar.appendChild(rulesBtn);
    document.body.appendChild(bar);

    const panel = createRulesPanel();
    bar.appendChild(panel);
    rulesBtn.addEventListener('click', () => setRulesOpen(bar, panel, panel.style.display === 'none'));

    restorePosition(bar);
    makeDraggable(bar, handle);

    // Re-open the panel if it was open last time, so your rules are in view
    // as soon as you land on Positions.
    if (readStorage(RULES_OPEN_KEY) === '1') setRulesOpen(bar, panel, true);
  }

  function readStorage(key) {
    try {
      return localStorage.getItem(key);
    } catch (e) {
      return null;
    }
  }

  function writeStorage(key, value) {
    try {
      localStorage.setItem(key, value);
      return true;
    } catch (e) {
      return false;
    }
  }

  // A small notes panel for quick trading rules. It saves to localStorage as
  // you type, so there's no Save button to forget.
  function createRulesPanel() {
    const panel = document.createElement('div');
    panel.id = RULES_PANEL_ID;
    panel.style.cssText =
      'display:none;position:absolute;right:0;width:min(480px, calc(100vw - 40px));padding:8px;' +
      'border-radius:6px;background:#1f1f1f;border:1px solid #3a3a3a;' +
      'box-shadow:0 4px 14px rgba(0,0,0,.5);color:#ddd;font-size:12px;';

    const header = document.createElement('div');
    header.style.cssText =
      'display:flex;justify-content:space-between;align-items:center;margin-bottom:5px;' +
      'font-weight:600;color:#e07b39;';
    const title = document.createElement('span');
    title.textContent = 'My trading rules';
    const status = document.createElement('span');
    status.style.cssText = 'font-weight:400;color:#777;font-size:11px;';
    header.appendChild(title);
    header.appendChild(status);

    const textarea = document.createElement('textarea');
    textarea.value = readStorage(RULES_KEY) || '';
    textarea.placeholder = 'e.g.\n1. No new trades in the first 15 min\n2. Exit at max loss — no averaging\n3. Max 3 trades a day';
    textarea.spellcheck = false;
    textarea.style.cssText =
      'display:block;width:100%;box-sizing:border-box;min-height:52px;max-height:50vh;' +
      'resize:vertical;overflow-y:auto;padding:6px 8px;' +
      'font-size:13px;font-weight:700;line-height:1.5;font-family:inherit;' +
      'color:#eee;background:#2a2a2a;border:1px solid #3a3a3a;border-radius:4px;outline:none;';
    textarea.rows = 3;

    // Grow/shrink to fit the text, so a few lines don't leave empty space.
    const fitToContent = () => {
      textarea.style.height = 'auto';
      textarea.style.height = `${textarea.scrollHeight + 2}px`;
    };
    textarea.addEventListener('input', fitToContent);
    panel.addEventListener('kpca:shown', fitToContent);

    let saveTimer = null;
    textarea.addEventListener('input', () => {
      status.textContent = 'Saving…';
      clearTimeout(saveTimer);
      saveTimer = setTimeout(() => {
        status.textContent = writeStorage(RULES_KEY, textarea.value) ? 'Saved' : 'Could not save';
      }, 400);
    });

    // Kite has single-key keyboard shortcuts (B, S, etc.). Keep keystrokes
    // typed into the notes from reaching them.
    ['keydown', 'keyup', 'keypress'].forEach((type) =>
      textarea.addEventListener(type, (e) => e.stopPropagation())
    );

    panel.appendChild(header);
    panel.appendChild(textarea);
    return panel;
  }

  function setRulesOpen(bar, panel, open) {
    if (open) {
      // Open above the bar normally, or below it if the bar has been dragged
      // near the top of the screen.
      panel.style.display = 'block';
      panel.dispatchEvent(new Event('kpca:shown')); // size the textarea now that it's visible
      const roomAbove = bar.getBoundingClientRect().top;
      const below = roomAbove < panel.offsetHeight + 10;
      panel.style.bottom = below ? 'auto' : 'calc(100% + 8px)';
      panel.style.top = below ? 'calc(100% + 8px)' : 'auto';
    } else {
      panel.style.display = 'none';
    }
    writeStorage(RULES_OPEN_KEY, open ? '1' : '0');
  }

  // After the bar moves, flip the open panel above/below as needed.
  function refreshRulesPlacement(bar) {
    const panel = document.getElementById(RULES_PANEL_ID);
    if (panel && panel.style.display !== 'none') setRulesOpen(bar, panel, true);
  }

  // Switch from right/bottom anchoring to explicit left/top, clamped so the
  // bar can never end up off-screen (e.g. after resizing the window).
  function moveBarTo(bar, left, top) {
    const maxLeft = window.innerWidth - bar.offsetWidth;
    const maxTop = window.innerHeight - bar.offsetHeight;
    bar.style.left = `${Math.max(0, Math.min(left, maxLeft))}px`;
    bar.style.top = `${Math.max(0, Math.min(top, maxTop))}px`;
    bar.style.right = 'auto';
    bar.style.bottom = 'auto';
  }

  function restorePosition(bar) {
    try {
      const saved = JSON.parse(localStorage.getItem(POSITION_KEY));
      if (saved && typeof saved.left === 'number' && typeof saved.top === 'number') {
        moveBarTo(bar, saved.left, saved.top);
      }
    } catch (e) {
      // no saved position (or storage blocked) — keep the default corner
    }
  }

  function makeDraggable(bar, handle) {
    let offsetX = 0;
    let offsetY = 0;

    const onMove = (e) => moveBarTo(bar, e.clientX - offsetX, e.clientY - offsetY);

    const onUp = () => {
      handle.style.cursor = 'grab';
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      try {
        const rect = bar.getBoundingClientRect();
        localStorage.setItem(POSITION_KEY, JSON.stringify({ left: rect.left, top: rect.top }));
      } catch (e) {
        // storage blocked — position just won't persist
      }
      refreshRulesPlacement(bar);
    };

    handle.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      const rect = bar.getBoundingClientRect();
      offsetX = e.clientX - rect.left;
      offsetY = e.clientY - rect.top;
      handle.style.cursor = 'grabbing';
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    });

    // Double-click the grip to snap back to the default bottom-right corner.
    handle.addEventListener('dblclick', () => {
      bar.style.left = bar.style.top = '';
      bar.style.right = bar.style.bottom = '20px';
      try {
        localStorage.removeItem(POSITION_KEY);
      } catch (e) {
        // ignore
      }
      refreshRulesPlacement(bar);
    });
  }

  function removeBar() {
    const bar = document.getElementById(BAR_ID);
    if (bar) bar.remove();
  }

  // Bounded polling (not a live MutationObserver) so we don't add overhead on
  // a page that redraws constantly from live price ticks.
  function autoCollapseOnMount() {
    let attempts = 0;
    const timer = setInterval(() => {
      attempts += 1;
      if (!isPositionsPage()) {
        clearInterval(timer);
        return;
      }
      if (getGroupRows().length > 0) {
        clearInterval(timer);
        setAllGroups(false);
      } else if (attempts >= AUTO_COLLAPSE_ATTEMPTS) {
        clearInterval(timer);
      }
    }, AUTO_COLLAPSE_INTERVAL_MS);
  }

  function onRouteChange() {
    if (isPositionsPage()) {
      ensureBar();
      autoCollapseOnMount();
    } else {
      removeBar();
    }
  }

  // Kite is a single-page app: switching to Positions from another page doesn't
  // reload the document, so we hook history.pushState/replaceState + popstate
  // to notice in-app navigation.
  ['pushState', 'replaceState'].forEach((fnName) => {
    const original = history[fnName];
    history[fnName] = function (...args) {
      const result = original.apply(this, args);
      window.dispatchEvent(new Event('kpca:locationchange'));
      return result;
    };
  });
  window.addEventListener('popstate', () => window.dispatchEvent(new Event('kpca:locationchange')));
  window.addEventListener('kpca:locationchange', onRouteChange);

  onRouteChange(); // handle the case where the script loads directly on /positions
})();
