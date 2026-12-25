# Project Rules

Run `bash scripts/check.sh` to verify changes. CI runs the exact same script on every PR.

## What you cannot see from the code

- This app supports GitHub Pages hosting under any repository subpath (`/<repo-name>/`), so keep `vite.config.ts` base relative (`./` or `VITE_BASE`) and never hardcode root `/assets/` URLs in `index.html`, `manifest.webmanifest`, or `public/sw.js`.
- Customer quote exports (`src/engine/canvasQuoteRenderer.ts`) must never render internal cost, gross profit, margin rate, or `internalNotes`.
- Custom formulas in `src/engine/formulaParser.ts` must never use `eval` or `new Function`.
- Keep IndexedDB (`zhibaojia_pro_db`) and JSON backup (`schemaVersion`) backwards-compatible, because all user data lives exclusively on the local device with no backend database.
