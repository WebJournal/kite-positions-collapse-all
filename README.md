# Kite Positions – Collapse All Groups

A small userscript for [Zerodha Kite](https://kite.zerodha.com)'s **Positions** page.

By default, Kite groups positions by underlying + expiry and shows every group
**expanded**. On a busy day with many positions, that means a lot of scrolling
just to see the underlyings you actually care about.

This script adds two floating buttons — **Collapse All** and **Expand All** —
to the bottom-right of the Positions page, and automatically collapses every
group as soon as the page loads. From there you can expand only the groups
you want to check.

## Requirements

A userscript manager extension in your browser:

- [Tampermonkey](https://www.tampermonkey.net/) (Chrome, Edge, Firefox, Safari, Brave) — recommended
- [Violentmonkey](https://violentmonkey.github.io/) — also works
- Greasemonkey (Firefox) — also works

## Installation

1. Install Tampermonkey (or another userscript manager) from your browser's extension store.
2. Open the Tampermonkey dashboard → **Create a new script**.
3. Delete the placeholder content and paste in the contents of
   [`kite-positions-collapse-all.user.js`](./kite-positions-collapse-all.user.js).
4. Save (`Ctrl+S` / `Cmd+S`).
5. Open or refresh https://kite.zerodha.com/positions.

Alternatively, if your userscript manager is set up to auto-detect `.user.js`
files, just open the raw file in your browser and it'll prompt you to install it.

## Usage

- Open the **Positions** page — all groups collapse automatically.
- Click a group's row to expand just that one, same as before.
- Use the **Collapse All** / **Expand All** buttons (bottom-right corner) at
  any time, e.g. after opening a new position or switching between the
  **Day** / **Net** tabs (switching tabs doesn't re-trigger auto-collapse,
  since it's a local UI toggle rather than a page navigation).
- Drag the **⋮⋮** grip on the left of the buttons to move them anywhere on
  screen. The position is remembered. Double-click the grip to put them back
  in the bottom-right corner.
- Click **Rules** to open a small notes panel for your trading rules (e.g.
  "max 3 trades a day", "no averaging losers"). It saves as you type. If you
  leave it open, it stays open the next time you visit Positions. Click
  **Rules** again to hide it. The notes are stored in your browser's
  `localStorage` for kite.zerodha.com, so they stay on this browser only, and
  clearing site data deletes them.

## How it works

Kite renders each group header as:

```html
<tr role="button" aria-expanded="true" class="group-header-cell">
  ...
</tr>
```

Clicking the row toggles `aria-expanded` between `true`/`false`. The script
simply finds all `tr.group-header-cell[role="button"]` elements and
`.click()`s the ones that aren't already in the desired state — the same
thing your mouse would do, just for every group at once.

It also hooks `history.pushState`/`replaceState`/`popstate` to detect
in-app navigation to `/positions` (Kite is a single-page app, so navigating
there from another tab doesn't reload the document), and uses a short bounded
poll (not a persistent DOM observer) to wait for the table to render before
collapsing — this avoids adding any overhead to a page that's already
redrawing constantly from live price ticks.

## Known limitations

- It relies on Kite's current DOM structure (`tr.group-header-cell[role="button"]`
  with an `aria-expanded` attribute). If Zerodha changes their markup, the
  selector in the script may need updating.
- Switching between the **Day** and **Net** tabs doesn't re-trigger
  auto-collapse (it's an in-page state change, not a navigation) — just click
  **Collapse All** again if needed.
- This is an unofficial, community script and isn't affiliated with or
  endorsed by Zerodha.

## License

MIT — see [LICENSE](./LICENSE).
