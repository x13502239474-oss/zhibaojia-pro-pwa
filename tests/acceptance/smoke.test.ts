import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const distDir = path.resolve(process.cwd(), 'dist');

describe('Acceptance Smoke Check (Built PWA Artifacts)', () => {
  it('builds dist/index.html with valid relative/subpath asset URLs and zero root-only /assets/ leaks', () => {
    const indexPath = path.join(distDir, 'index.html');
    expect(fs.existsSync(indexPath)).toBe(true);
    const html = fs.readFileSync(indexPath, 'utf-8');
    expect(html).toContain('智报价 Pro');
    expect(html).toContain('manifest.webmanifest');
    expect(html).toContain('viewport-fit=cover');
    // Ensure no unprefixed root "/assets/" breaks GitHub Pages subpath hosting
    expect(html).not.toMatch(/(src|href)="\/assets\//);
  });

  it('ships valid PWA manifest.webmanifest, Service Worker sw.js, and PNG/SVG icons', () => {
    const manifestPath = path.join(distDir, 'manifest.webmanifest');
    const swPath = path.join(distDir, 'sw.js');
    expect(fs.existsSync(manifestPath)).toBe(true);
    expect(fs.existsSync(swPath)).toBe(true);

    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'));
    expect(manifest.name).toContain('智报价 Pro');
    expect(manifest.display).toBe('standalone');
    expect(Array.isArray(manifest.icons)).toBe(true);

    for (const icon of manifest.icons) {
      const rel = String(icon.src).replace(/^\.\//, '');
      expect(fs.existsSync(path.join(distDir, rel))).toBe(true);
    }
    expect(fs.existsSync(path.join(distDir, 'icons/apple-touch-icon.png'))).toBe(true);
  });
});
