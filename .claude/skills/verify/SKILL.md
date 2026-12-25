---
name: verify
description: Verify built 智报价 Pro PWA locally via preview server, checking primary quote flows, Canvas long-image export, and edge/empty states.
---

# Verification Procedure

1. Run `bash scripts/check.sh` and confirm exit code `0`.
2. Start local preview server: `npm run preview -- --port 4173`.
3. Open `http://localhost:4173/` and verify:
   - Dashboard loads with zero console errors, displaying KPI cards and demo quotes.
   - New Quote Builder calculates 1800×1500mm × 3 @ ¥680/㎡ accurately (`8.10㎡ / ¥5,508.00`), switches Door/Window Mode A vs Mode B without double charging, and never displays `NaN` on negative/zero/empty inputs.
   - HD Quote Designer renders PNG/JPEG on HTML5 Canvas across all 6 templates without displaying internal cost or margin.
   - Data Management exports full JSON backup, clears demo data cleanly, and restores via validated JSON import.
4. Simulate offline mode in DevTools Network tab, reload the page, and confirm quote calculation and Canvas image generation continue to work offline.
