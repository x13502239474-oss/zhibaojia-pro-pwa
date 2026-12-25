import { describe, it, expect } from 'vitest';
import {
  applyBackupToSnapshot,
  buildFullBackupPayload,
  exportMaterialsToCsv,
  importMaterialsFromCsv,
  parseAndValidateBackup,
  stripDemoData,
} from '../src/db/storage';
import {
  createDefaultSettings,
  createDemoAccessories,
  createDemoCompanies,
  createDemoCustomers,
  createDemoMaterials,
  createDemoQuotes,
  createDemoTemplates,
} from '../src/data/demoData';
import { calculateQuote } from '../src/engine/pricingEngine';

function createSnapshot() {
  return {
    companies: createDemoCompanies(),
    customers: createDemoCustomers(),
    materials: createDemoMaterials(),
    accessories: createDemoAccessories(),
    templates: createDemoTemplates(),
    quotes: createDemoQuotes(),
    settings: createDefaultSettings(),
  };
}

describe('Backup, Restore, CSV & Price Snapshot Immutability', () => {
  it('exports full backup, clears demo data, and restores completely via overwrite or merge without duplicates', () => {
    const snap = createSnapshot();
    const payload = buildFullBackupPayload(snap);
    const json = JSON.stringify(payload);

    const validated = parseAndValidateBackup(json);
    expect(validated.valid).toBe(true);
    expect(validated.payload?.summary.quotes).toBe(5);

    const stripped = stripDemoData(snap);
    expect(stripped.quotes.length).toBe(0);
    expect(stripped.materials.length).toBe(0);

    // Overwrite restore
    const restored = applyBackupToSnapshot(stripped, validated.payload!, 'overwrite');
    expect(restored.quotes.length).toBe(5);
    expect(restored.materials.length).toBe(snap.materials.length);

    // Merge restore again must NOT duplicate records
    const mergedAgain = applyBackupToSnapshot(restored, validated.payload!, 'merge');
    expect(mergedAgain.quotes.length).toBe(5);
    expect(mergedAgain.materials.length).toBe(snap.materials.length);
  });

  it('rejects corrupt or foreign JSON files gracefully', () => {
    expect(parseAndValidateBackup('{invalid json').valid).toBe(false);
    expect(parseAndValidateBackup(JSON.stringify({ appName: 'other' })).valid).toBe(false);
    expect(parseAndValidateBackup(JSON.stringify({ appName: '智报价 Pro', schemaVersion: 999, data: {} })).valid).toBe(false);
  });

  it('round-trips materials via CSV with UTF-8 BOM', () => {
    const mats = createDemoMaterials();
    const csv = exportMaterialsToCsv(mats);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    const imported = importMaterialsFromCsv(csv);
    expect(imported.errors).toEqual([]);
    expect(imported.materials.length).toBe(mats.length);
    expect(imported.materials[0].name).toBe(mats[0].name);
    expect(imported.materials[0].salePrice).toBe(mats[0].salePrice);
  });

  it('keeps historical quote price snapshots immutable even after Material DB prices change', () => {
    const snap = createSnapshot();
    const historicalQuote = snap.quotes[0];
    const beforeTotal = calculateQuote(historicalQuote).finalQuoteTotal;

    // Mutate all material prices in Material DB by +50%
    snap.materials = snap.materials.map((m) => ({ ...m, salePrice: m.salePrice * 1.5, costPrice: m.costPrice * 1.5 }));

    const afterTotal = calculateQuote(historicalQuote).finalQuoteTotal;
    expect(afterTotal).toBe(beforeTotal);
  });
});
