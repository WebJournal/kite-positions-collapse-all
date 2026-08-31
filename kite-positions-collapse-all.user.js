// ==UserScript==
// @name         Kite Positions - Collapse All Groups
// @namespace    kite-positions-collapse-all
// @version      1.0.0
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
      'position:fixed;right:20px;bottom:20px;z-index:99999;display:flex;gap:8px;font-family:inherit;';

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

    bar.appendChild(collapseBtn);
    bar.appendChild(expandBtn);
    document.body.appendChild(bar);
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
