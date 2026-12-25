import { describe, it, expect } from 'vitest';
import {
  calculateQuickQuote,
  calculateQuote,
  calculateQuoteItem,
  calculateTargetPriceByMargin,
  toMeters,
} from '../src/engine/pricingEngine';
import { evaluateCustomFormula } from '../src/engine/formulaParser';
import { addMoney, ceilAreaStep, subMoney } from '../src/engine/decimal';
import { getSafeLogicalMaxHeight } from '../src/engine/canvasQuoteRenderer';
import { createDefaultSettings, createDemoQuotes, DEFAULT_PRICING_RULE } from '../src/data/demoData';
import { Quote, QuoteItem } from '../src/types/models';

function makeBaseItem(overrides: Partial<QuoteItem> = {}): QuoteItem {
  return {
    id: 'item-1',
    code: 'C01',
    name: '测试断桥铝合金窗',
    industry: 'custom',
    pricingMethod: 'area',
    width: 1800,
    height: 1500,
    depth: 0,
    length: 0,
    expandedWidth: 0,
    weight: 0,
    weightUnit: 'kg',
    quantity: 3,
    unitCost: 380,
    unitPrice: 680,
    fixedCost: 0,
    fixedPrice: 0,
    customFormula: '',
    pricingRule: { ...DEFAULT_PRICING_RULE, minBillingArea: 0, areaRoundingStep: 0, wasteRate: 0, wasteScope: 'none' },
    materialSnapshotName: '108断桥铝',
    materialSnapshotSpec: '',
    accessories: [],
    customerNotes: '',
    internalNotes: '',
    ...overrides,
  };
}

function makeQuote(items: QuoteItem[], overrides: Partial<Quote> = {}): Quote {
  return {
    id: 'q-test',
    quoteNo: 'BJ-20261225-001',
    version: 1,
    status: 'draft',
    companyProfileId: 'demo-company-windows',
    customerName: '测试客户',
    customerPhone: '13800000000',
    customerWechat: '',
    projectName: '测试项目',
    projectAddress: '',
    quoteDate: '2026-12-25',
    validUntil: '2027-01-09',
    validityDays: 15,
    salesperson: '测试业务员',
    customerNotes: '',
    internalNotes: '',
    primaryIndustry: 'doors_windows',
    orderMinBillingArea: 0,
    items,
    extraFees: [],
    discount: { type: 'none', value: 0 },
    tax: { mode: 'excluded', rate: 0 },
    internalCosts: { laborCost: 0, otherCost: 0 },
    themeId: 'tech_blue',
    versions: [],
    createdAt: '2026-12-25T00:00:00Z',
    updatedAt: '2026-12-25T00:00:00Z',
    ...overrides,
  };
}

describe('Decimal precision & unit conversion', () => {
  it('avoids IEEE 754 float drift on currency math', () => {
    expect(addMoney(0.1, 0.2)).toBe(0.3);
    expect(subMoney(100.1, 0.2)).toBe(99.9);
  });

  it('converts mm, cm, m accurately to meters', () => {
    expect(toMeters(1800, 'mm')).toBe(1.8);
    expect(toMeters(180, 'cm')).toBe(1.8);
    expect(toMeters(1.8, 'm')).toBe(1.8);
  });

  it('computes PRD example: 1800x1500mm x 3 @ 680/sqm = 2.7sqm / 8.1sqm / 5508 yuan', () => {
    const res = calculateQuoteItem(makeBaseItem());
    expect(res.actualUnitArea).toBe(2.7);
    expect(res.actualTotalArea).toBe(8.1);
    expect(res.billingTotalArea).toBe(8.1);
    expect(res.finalItemSale).toBe(5508);
  });
});

describe('Commercial pricing rules', () => {
  it('applies minimum billing area per item while showing both actual & billing area', () => {
    const item = makeBaseItem({
      width: 800,
      height: 1000,
      quantity: 2,
      unitPrice: 500,
      pricingRule: { ...DEFAULT_PRICING_RULE, minBillingArea: 1, minAreaScope: 'per_item', areaRoundingStep: 0, wasteRate: 0, wasteScope: 'none' },
    });
    const res = calculateQuoteItem(item);
    expect(res.actualUnitArea).toBe(0.8);
    expect(res.actualTotalArea).toBe(1.6);
    expect(res.billingUnitArea).toBe(1);
    expect(res.billingTotalArea).toBe(2);
    expect(res.finalItemSale).toBe(1000);
  });

  it('applies area ceiling rounding steps (0.01 / 0.05 / 0.1 / 0.5)', () => {
    expect(ceilAreaStep(1.211, 0.01)).toBe(1.22);
    expect(ceilAreaStep(1.21, 0.05)).toBe(1.25);
    expect(ceilAreaStep(1.21, 0.1)).toBe(1.3);
    expect(ceilAreaStep(1.21, 0.5)).toBe(1.5);
  });

  it('applies minimum charge per item when calculated total is lower', () => {
    const item = makeBaseItem({
      width: 500,
      height: 500,
      quantity: 2,
      unitPrice: 400,
      pricingRule: { ...DEFAULT_PRICING_RULE, minBillingArea: 0, areaRoundingStep: 0, minChargePerItem: 200, wasteRate: 0, wasteScope: 'none' },
    });
    const res = calculateQuoteItem(item);
    expect(res.subtotalBeforeMinCharge).toBe(200); // 0.25 * 2 * 400
    expect(res.minChargeApplied).toBe(true);
    expect(res.finalItemSale).toBe(400); // 200 * 2
  });

  it('computes waste cleanly once without double-counting', () => {
    const costOnlyItem = makeBaseItem({
      width: 1000,
      height: 1000,
      quantity: 1,
      unitCost: 400,
      unitPrice: 600,
      pricingRule: { ...DEFAULT_PRICING_RULE, minBillingArea: 0, areaRoundingStep: 0, wasteRate: 5, wasteScope: 'material_only' },
    });
    const r1 = calculateQuoteItem(costOnlyItem);
    expect(r1.wasteArea).toBe(0.05);
    expect(r1.materialUsageArea).toBe(1.05);
    expect(r1.wasteCost).toBe(20); // 400 * 5%
    expect(r1.wasteSale).toBe(0);
    expect(r1.finalItemSale).toBe(600);
    expect(r1.finalItemCost).toBe(420);

    const bothItem = makeBaseItem({
      ...costOnlyItem,
      pricingRule: { ...costOnlyItem.pricingRule, wasteScope: 'material_and_sale' },
    });
    const r2 = calculateQuoteItem(bothItem);
    expect(r2.wasteSale).toBe(30); // 600 * 5%
    expect(r2.finalItemSale).toBe(630);
  });
});

describe('All 8 pricing methods & safe custom formula parser', () => {
  it('calculates linear, piece, weight (kg/ton), volume, expanded_area, fixed correctly', () => {
    expect(calculateQuoteItem(makeBaseItem({ pricingMethod: 'linear', length: 3500, quantity: 2, unitPrice: 100 })).finalItemSale).toBe(700);
    expect(calculateQuoteItem(makeBaseItem({ pricingMethod: 'piece', quantity: 5, unitPrice: 120 })).finalItemSale).toBe(600);
    expect(calculateQuoteItem(makeBaseItem({ pricingMethod: 'weight', weight: 2.5, weightUnit: 'ton', quantity: 2, unitPrice: 4000 })).finalItemSale).toBe(20000);
    expect(calculateQuoteItem(makeBaseItem({ pricingMethod: 'volume', width: 2000, height: 1000, depth: 500, quantity: 2, unitPrice: 300 })).finalItemSale).toBe(600);
    expect(calculateQuoteItem(makeBaseItem({ pricingMethod: 'expanded_area', length: 2000, expandedWidth: 1500, quantity: 2, unitPrice: 200 })).finalItemSale).toBe(1200);
    expect(calculateQuoteItem(makeBaseItem({ pricingMethod: 'fixed', quantity: 1, fixedPrice: 888, fixedCost: 400 })).finalItemSale).toBe(888);
  });

  it('evaluates safe custom formulas with Chinese aliases and functions without eval', () => {
    const res = evaluateCustomFormula('max(计费面积, 2) * 单价 + 配件费用 + 加工费用', {
      width: 1,
      height: 1.5,
      length: 0,
      depth: 0,
      qty: 1,
      area: 1.5,
      billingArea: 1.5,
      unitPrice: 500,
      accessoryTotal: 200,
      processingFee: 100,
      wasteRate: 0.05,
      weight: 0,
      volume: 0,
    });
    expect(res.ok).toBe(true);
    expect(res.value).toBe(1300);

    // Rejects injection / unsafe identifiers and division by zero cleanly
    expect(evaluateCustomFormula('window.alert(1)', { width: 1, height: 1, length: 0, depth: 0, qty: 1, area: 1, billingArea: 1, unitPrice: 1, accessoryTotal: 0, processingFee: 0, wasteRate: 0, weight: 0, volume: 0 }).ok).toBe(false);
    expect(evaluateCustomFormula('100 / 0', { width: 1, height: 1, length: 0, depth: 0, qty: 1, area: 1, billingArea: 1, unitPrice: 1, accessoryTotal: 0, processingFee: 0, wasteRate: 0, weight: 0, volume: 0 }).ok).toBe(false);
  });
});

describe('Door & Window Specialist Mode A vs Mode B (Zero double charging)', () => {
  it('Mode A (Package) charges base price + ONLY unincluded upgrades', () => {
    const item = makeBaseItem({
      industry: 'doors_windows',
      pricingMethod: 'area',
      width: 2000,
      height: 1500,
      quantity: 1,
      unitPrice: 680,
      unitCost: 380,
      windowConfig: {
        windowCode: 'C01',
        windowType: '平开窗',
        pricingMode: 'package',
        profileBrand: '凤铝',
        profileSeries: '108',
        profileSpec: '',
        profileColor: '灰',
        wallThickness: '1.8mm',
        profileCostPrice: 260,
        profileSalePrice: 460, // MUST NOT be added in package mode!
        glassType: '双层中空玻璃',
        glassSpec: '5+20A+5',
        glassIndependentPricing: false, // included in package
        glassCostPrice: 120,
        glassSalePrice: 220, // MUST NOT be added!
        sashCount: 1,
        sashOpenType: '外开',
        sashIncludedInBase: false, // charged separately
        sashCostPrice: 180,
        sashSalePrice: 360,
        hardwareSetName: '标配五金',
        hardwareIncludedInBase: true, // included -> MUST NOT be charged!
        hardwareCostPrice: 100,
        hardwareSalePrice: 260,
        accessories: [
          { id: 'a1', name: '金刚网纱窗', unit: '扇', quantity: 1, costPrice: 110, salePrice: 260, includedInPackage: false },
          { id: 'a2', name: '标配胶条', unit: '套', quantity: 1, costPrice: 20, salePrice: 80, includedInPackage: true },
        ],
      },
    });
    const res = calculateQuoteItem(item);
    // 3sqm * 680 = 2040 + 360 (sash) + 260 (screen) = 2660
    expect(res.baseMaterialSale).toBe(2040);
    expect(res.accessorySale).toBe(620);
    expect(res.finalItemSale).toBe(2660);
  });

  it('Mode B (Split) charges profile + glass + sash + hardware and ignores package unitPrice', () => {
    const item = makeBaseItem({
      industry: 'doors_windows',
      pricingMethod: 'area',
      width: 2000,
      height: 1500,
      quantity: 1,
      unitPrice: 9999, // MUST be ignored in split mode!
      unitCost: 9999,
      windowConfig: {
        windowCode: 'C02',
        windowType: '系统窗',
        pricingMode: 'split',
        profileBrand: '坚美',
        profileSeries: '118',
        profileSpec: '',
        profileColor: '灰',
        wallThickness: '2.0mm',
        profileCostPrice: 300,
        profileSalePrice: 500,
        glassType: 'Low-E玻璃',
        glassSpec: '5+18A+5',
        glassIndependentPricing: true,
        glassCostPrice: 150,
        glassSalePrice: 300,
        sashCount: 2,
        sashOpenType: '内开内倒',
        sashIncludedInBase: false,
        sashCostPrice: 200,
        sashSalePrice: 400,
        hardwareSetName: '好博五金',
        hardwareIncludedInBase: false,
        hardwareCostPrice: 200,
        hardwareSalePrice: 450,
        accessories: [],
      },
    });
    const res = calculateQuoteItem(item);
    // 3sqm * (500+300) = 2400 + 2*400 (sash) + 450 (hardware) = 3650
    expect(res.baseMaterialSale).toBe(2400);
    expect(res.accessorySale).toBe(1250);
    expect(res.finalItemSale).toBe(3650);
  });
});

describe('Discounts, Tax, Gross Margin vs Markup Rate & Target Reverse Pricing', () => {
  it('distinguishes Gross Margin and Markup Rate accurately & handles excluded/included tax without double tax', () => {
    const q = makeQuote([
      makeBaseItem({ width: 2000, height: 2500, quantity: 1, unitCost: 600, unitPrice: 1000 }), // area=5, sale=5000, cost=3000
    ], {
      discount: { type: 'fixed', value: 0 },
      tax: { mode: 'excluded', rate: 10 },
    });
    const res = calculateQuote(q, createDefaultSettings());
    expect(res.originalTotal).toBe(5000);
    expect(res.taxAmount).toBe(500);
    expect(res.finalQuoteTotal).toBe(5500);
    expect(res.revenueExclTax).toBe(5000);
    expect(res.costBreakdown.totalCost).toBe(3000);
    expect(res.grossProfit).toBe(2000);
    expect(res.grossMarginRate).toBe(40); // 2000 / 5000 * 100
    expect(res.markupRate).toBe(66.67); // 2000 / 3000 * 100

    // Inclusive tax: finalQuoteTotal remains 5000, extracted tax = 5000 - 5000/1.1
    const qInc = makeQuote(q.items, { tax: { mode: 'included', rate: 10 } });
    const resInc = calculateQuote(qInc);
    expect(resInc.finalQuoteTotal).toBe(5000);
    expect(resInc.revenueExclTax).toBe(4545.45);
    expect(resInc.taxAmount).toBe(454.55);
  });

  it('reverse-calculates suggested sale price from target margin and rejects invalid inputs', () => {
    const ok = calculateTargetPriceByMargin(6000, 40);
    expect(ok.ok).toBe(true);
    expect(ok.suggestedPrice).toBe(10000);
    expect(ok.expectedProfit).toBe(4000);

    expect(calculateTargetPriceByMargin(0, 40).ok).toBe(false);
    expect(calculateTargetPriceByMargin(1000, 100).ok).toBe(false);
    expect(calculateTargetPriceByMargin(1000, -5).ok).toBe(false);
  });
});

describe('Edge cases, Quick Quote & Canvas segmentation safety', () => {
  it('never produces NaN, Infinity or negative area on invalid/negative/zero inputs', () => {
    const badItem = makeBaseItem({ width: -500, height: Number.NaN, quantity: 0, unitPrice: -100 });
    const res = calculateQuote(makeQuote([badItem]));
    expect(Number.isFinite(res.finalQuoteTotal)).toBe(true);
    expect(res.actualTotalArea).toBe(0);
    expect(res.finalQuoteTotal).toBe(0);
    expect(res.validationErrors.length).toBeGreaterThan(0);
  });

  it('generates accurate Quick Quote WeChat text', () => {
    const qq = calculateQuickQuote({
      productName: '断桥铝合金窗',
      unit: 'mm',
      width: 1800,
      height: 1500,
      quantity: 3,
      unitPrice: 680,
      accessoryFee: 450,
      installFee: 300,
      otherFee: 0,
      validityDays: 15,
    });
    expect(qq.totalArea).toBe(8.1);
    expect(qq.baseAmount).toBe(5508);
    expect(qq.finalTotal).toBe(6258);
    expect(qq.wechatText).toContain('合计报价：6258元');
  });

  it('calculates safe Canvas max height for 1200/1800/2400px to prevent blank images on long quotes', () => {
    expect(getSafeLogicalMaxHeight(1200)).toBeLessThanOrEqual(10000);
    expect(getSafeLogicalMaxHeight(1800)).toBeGreaterThan(3000);
    expect(getSafeLogicalMaxHeight(2400)).toBeGreaterThan(2000);
  });

  it('calculates all built-in demo quotes cleanly with zero errors', () => {
    const demos = createDemoQuotes();
    expect(demos.length).toBe(5);
    for (const q of demos) {
      const r = calculateQuote(q, createDefaultSettings());
      expect(r.validationErrors).toEqual([]);
      expect(r.finalQuoteTotal).toBeGreaterThan(0);
    }
  });
});
