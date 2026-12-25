# Review instructions

Failure in this repo means: pricing miscalculation (floating-point drift, double-charging between Mode A/B, double taxation, or `NaN`), leaking internal costs/margins into customer-facing Canvas/print exports, unsafe `eval` in formula evaluation, broken GitHub Pages relative paths, lost local IndexedDB/backup data, or weakened verification checks. Those are always Important.

- Every claim about behavior must cite a `file:line` reference as evidence.
- If a bug is part of a repeated pattern, call out the pattern so every instance gets fixed.
- When `vite.config.ts`, `manifest.webmanifest`, or `public/sw.js` change, verify subpath hosting (`./`) and offline caching still resolve all assets.
- Skip lockfiles and checks already covered by `scripts/check.sh` / CI.
- Style and naming suggestions are a Nit. Report at most 5 Nits per review.
