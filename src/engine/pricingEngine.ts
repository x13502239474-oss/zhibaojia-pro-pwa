import {
  DimensionUnit,
  ExtraFee,
  Quote,
  QuoteCalculationResult,
  QuoteItem,
  QuoteItemCalculation,
  AppSettings,
} from '../types/models';
import {
  addMoney,
  ceilAreaStep,
  clampNonNegative,
  divSafe,
  formatArea,
  formatMoney,
  mulMoney,
  roundArea,
  roundMoney,
  roundTo,
  sanitizeNumber,
  subMoney,
} from './decimal';
import { evaluateCustomFormula, FormulaVariables } from './formulaParser';

/** Convert dimension in mm/cm/m to meters safely */
export function toMeters(value: number, unit: DimensionUnit): number {
  const safe = clampNonNegative(value);
  switch (unit) {
    case 'mm':
      return safe / 1000;
    case 'cm':
      return safe / 100;
    case 'm':
      return safe;
  }
}

/** Format dimension string for display */
export function formatDimensions(item: QuoteItem): string {
  const u = item.pricingRule.unit;
  switch (item.pricingMethod) {
    case 'area':
      return `${clampNonNegative(item.width)} × ${clampNonNegative(item.height)}${u}`;
    case 'expanded_area':
      return `展开 ${clampNonNegative(item.length)} × ${clampNonNegative(item.expandedWidth)}${u}`;
    case 'linear':
      return `长 ${clampNonNegative(item.length)}${u}`;
    case 'volume':
      return `${clampNonNegative(item.width)} × ${clampNonNegative(item.height)} × ${clampNonNegative(item.depth)}${u}`;
    case 'weight':
      return `${clampNonNegative(item.weight)}${item.weightUnit === 'ton' ? '吨' : 'kg'}`;
    case 'piece':
      return item.width > 0 && item.height > 0
        ? `${clampNonNegative(item.width)} × ${clampNonNegative(item.height)}${u}`
        : '按件计价';
    case 'fixed':
      return '固定费用';
    case 'custom_formula':
      return item.width > 0 && item.height > 0
        ? `${clampNonNegative(item.width)} × ${clampNonNegative(item.height)}${u}`
        : '自定义公式';
  }
}

/** Build readable human config summary for customer quote sheet & long image */
export function buildItemConfigSummary(item: QuoteItem): string {
  const parts: string[] = [];

  if (item.industry === 'doors_windows' && item.windowConfig) {
    const wc = item.windowConfig;
    parts.push(`窗型：${wc.windowType}`);
    const profileDesc = [wc.profileBrand, wc.profileSeries, wc.profileSpec, wc.profileColor, wc.wallThickness]
      .filter(Boolean)
      .join(' ');
    if (profileDesc) parts.push(`型材：${profileDesc}`);
    const glassDesc = [wc.glassType, wc.glassSpec].filter(Boolean).join(' ');
    if (glassDesc) parts.push(`玻璃：${glassDesc}`);
    if (wc.sashCount > 0) {
      parts.push(`开启扇：${wc.sashCount}扇（${wc.sashOpenType || '平开'}）`);
    }
    if (wc.hardwareSetName) parts.push(`五金：${wc.hardwareSetName}`);
    const activeAcc = wc.accessories.filter((a) => clampNonNegative(a.quantity) > 0);
    if (activeAcc.length > 0) {
      parts.push(`配件：${activeAcc.map((a) => `${a.name}×${a.quantity}`).join('、')}`);
    }
    parts.push(wc.pricingMode === 'package' ? '计价模式：套餐价' : '计价模式：分项拆分价');
  } else if (
    (item.industry === 'whole_house' || item.industry === 'wardrobe' || item.industry === 'cabinet') &&
    item.cabinetConfig
  ) {
    const cc = item.cabinetConfig;
    parts.push(`柜体：${cc.cabinetType}`);
    if (cc.carcassBoard) parts.push(`柜体板：${cc.carcassBoard}`);
    if (cc.doorMaterial) parts.push(`门板：${cc.doorMaterial}`);
    if (cc.backBoard) parts.push(`背板：${cc.backBoard}`);
    if (cc.hardwareBrand) parts.push(`五金：${cc.hardwareBrand}`);
    if (cc.edgeBanding) parts.push(`封边：${cc.edgeBanding}`);
    if (cc.countertopMaterial && clampNonNegative(cc.countertopLengthM) > 0) {
      parts.push(`台面：${cc.countertopMaterial}（${cc.countertopLengthM}m）`);
    }
    const activeUpgrades = cc.upgrades.filter((u) => clampNonNegative(u.quantity) > 0);
    if (activeUpgrades.length > 0) {
      parts.push(`配置/升级：${activeUpgrades.map((u) => `${u.name}×${u.quantity}`).join('、')}`);
    }
    if (cc.specialProcessingNote) parts.push(`工艺：${cc.specialProcessingNote}`);
  } else {
    if (item.materialSnapshotName) parts.push(`材质：${item.materialSnapshotName}`);
    if (item.materialSnapshotSpec) parts.push(`规格：${item.materialSnapshotSpec}`);
    const activeAcc = item.accessories.filter((a) => clampNonNegative(a.quantity) > 0);
    if (activeAcc.length > 0) {
      parts.push(`配件：${activeAcc.map((a) => `${a.name}×${a.quantity}${a.unit}`).join('、')}`);
    }
  }

  if (item.customerNotes.trim()) {
    parts.push(`说明：${item.customerNotes.trim()}`);
  }

  return parts.join(' ｜ ');
}

/** Validate item input values and return user-friendly Chinese warnings/errors */
export function validateQuoteItem(item: QuoteItem): string[] {
  const errors: string[] = [];
  const label = item.code ? `${item.code} ${item.name || '未命名产品'}` : item.name || '未命名产品';

  if (sanitizeNumber(item.quantity, -1) < 0) {
    errors.push(`「${label}」数量不能为负数`);
  }
  if (sanitizeNumber(item.width, 0) < 0 || sanitizeNumber(item.height, 0) < 0 || sanitizeNumber(item.length, 0) < 0) {
    errors.push(`「${label}」尺寸不能为负数`);
  }
  if (sanitizeNumber(item.unitPrice, 0) < 0 || sanitizeNumber(item.unitCost, 0) < 0) {
    errors.push(`「${label}」单价或成本不能为负数`);
  }
  if (sanitizeNumber(item.pricingRule.wasteRate, 0) < 0 || sanitizeNumber(item.pricingRule.wasteRate, 0) > 100) {
    errors.push(`「${label}」损耗率应在 0% ~ 100% 之间`);
  }
  const widthM = toMeters(item.width, item.pricingRule.unit);
  const heightM = toMeters(item.height, item.pricingRule.unit);
  if (widthM > 500 || heightM > 500) {
    errors.push(`「${label}」尺寸超过 500 米，请确认单位（mm/cm/m）是否选择正确`);
  }
  return errors;
}

/** Calculate a single QuoteItem cleanly without side effects */
export function calculateQuoteItem(item: QuoteItem): QuoteItemCalculation {
  const warnings: string[] = [];
  const rule = item.pricingRule;
  const qty = clampNonNegative(item.quantity);
  const unit = rule.unit;

  const widthM = toMeters(item.width, unit);
  const heightM = toMeters(item.height, unit);
  const depthM = toMeters(item.depth, unit);
  const lengthM = toMeters(item.length, unit);
  const expandedWidthM = toMeters(item.expandedWidth, unit);

  // 1. Physical measurements
  let actualUnitArea = 0;
  if (item.pricingMethod === 'expanded_area') {
    actualUnitArea = roundArea(lengthM * expandedWidthM, 4);
  } else {
    actualUnitArea = roundArea(widthM * heightM, 4);
  }
  const actualTotalArea = roundArea(actualUnitArea * qty, 4);

  // 2. Billing area: apply area rounding step and per-item min billing area
  let billingUnitArea = actualUnitArea;
  if (actualUnitArea > 0) {
    billingUnitArea = ceilAreaStep(actualUnitArea, clampNonNegative(rule.areaRoundingStep));
    if (rule.minAreaScope === 'per_item' && clampNonNegative(rule.minBillingArea) > 0) {
      billingUnitArea = Math.max(billingUnitArea, clampNonNegative(rule.minBillingArea));
    }
  }
  billingUnitArea = roundArea(billingUnitArea, 4);
  const billingTotalArea = roundArea(billingUnitArea * qty, 4);

  const totalLinearMeters = roundArea(lengthM * qty, 4);
  const unitWeightKg =
    item.weightUnit === 'ton' ? clampNonNegative(item.weight) * 1000 : clampNonNegative(item.weight);
  const totalWeightKg = roundArea(unitWeightKg * qty, 4);
  const totalVolumeM3 = roundArea(widthM * heightM * depthM * qty, 4);

  // 3. Waste area (applied cleanly once on billingTotalArea or actualTotalArea)
  const wasteRateDecimal = clampNonNegative(rule.wasteRate) / 100;
  const baseAreaForWaste = billingTotalArea > 0 ? billingTotalArea : actualTotalArea;
  const wasteArea = roundArea(baseAreaForWaste * wasteRateDecimal, 4);
  const materialUsageArea = roundArea(baseAreaForWaste + wasteArea, 4);

  // 4. Calculate accessories (generic)
  let accessorySale = 0;
  let accessoryCost = 0;

  for (const acc of item.accessories) {
    const accQty = clampNonNegative(acc.quantity);
    if (accQty <= 0) continue;
    let multiplier = accQty * (qty > 0 ? qty : 0);
    if (acc.pricingBasis === 'fixed_total') {
      multiplier = accQty;
    } else if (acc.pricingBasis === 'per_sqm') {
      multiplier = billingTotalArea * accQty;
    } else if (acc.pricingBasis === 'per_m') {
      multiplier = totalLinearMeters * accQty;
    }
    accessorySale = addMoney(accessorySale, mulMoney(multiplier, clampNonNegative(acc.salePrice)));
    accessoryCost = addMoney(accessoryCost, mulMoney(multiplier, clampNonNegative(acc.costPrice)));
  }

  // 5. Calculate processing fee
  let processingSale = 0;
  let processingCost = 0;
  const procPrice = clampNonNegative(rule.processingFeePrice);
  const procCost = clampNonNegative(rule.processingCostPrice);
  switch (rule.processingFeeMethod) {
    case 'per_sqm':
      processingSale = mulMoney(billingTotalArea, procPrice);
      processingCost = mulMoney(billingTotalArea, procCost);
      break;
    case 'per_m':
      processingSale = mulMoney(totalLinearMeters, procPrice);
      processingCost = mulMoney(totalLinearMeters, procCost);
      break;
    case 'per_piece':
      processingSale = mulMoney(qty, procPrice);
      processingCost = mulMoney(qty, procCost);
      break;
    case 'fixed':
      processingSale = qty > 0 ? roundMoney(procPrice) : 0;
      processingCost = qty > 0 ? roundMoney(procCost) : 0;
      break;
    case 'none':
    default:
      break;
  }

  // 6. Base Material Sale & Cost (with Specialist Templates + Universal 8 Methods)
  let baseMaterialSale = 0;
  let baseMaterialCost = 0;

  if (item.industry === 'doors_windows' && item.windowConfig && item.pricingMethod === 'area') {
    const wc = item.windowConfig;
    if (wc.pricingMode === 'package') {
      // Mode A: Package Pricing — Base unit price already includes profile + base glass + base hardware.
      // Only charge extra upgrades so there is ZERO double-charging.
      baseMaterialSale = mulMoney(billingTotalArea, clampNonNegative(item.unitPrice));
      baseMaterialCost = mulMoney(billingTotalArea, clampNonNegative(item.unitCost));

      // Optional glass upgrade surcharge
      if (wc.glassIndependentPricing) {
        baseMaterialSale = addMoney(baseMaterialSale, mulMoney(billingTotalArea, clampNonNegative(wc.glassSalePrice)));
        baseMaterialCost = addMoney(baseMaterialCost, mulMoney(billingTotalArea, clampNonNegative(wc.glassCostPrice)));
      }
      // Opening sash charged only if NOT included in base
      if (!wc.sashIncludedInBase && clampNonNegative(wc.sashCount) > 0) {
        const totalSashes = clampNonNegative(wc.sashCount) * qty;
        accessorySale = addMoney(accessorySale, mulMoney(totalSashes, clampNonNegative(wc.sashSalePrice)));
        accessoryCost = addMoney(accessoryCost, mulMoney(totalSashes, clampNonNegative(wc.sashCostPrice)));
      }
      // Hardware set charged only if NOT included in base
      if (!wc.hardwareIncludedInBase && qty > 0) {
        accessorySale = addMoney(accessorySale, mulMoney(qty, clampNonNegative(wc.hardwareSalePrice)));
        accessoryCost = addMoney(accessoryCost, mulMoney(qty, clampNonNegative(wc.hardwareCostPrice)));
      }
      // Window accessories: skip those marked includedInPackage for sale price (still track cost if >0 and not in base)
      for (const acc of wc.accessories) {
        const q = clampNonNegative(acc.quantity);
        if (q <= 0 || qty <= 0) continue;
        const totalAccQty = q * qty;
        if (!acc.includedInPackage) {
          accessorySale = addMoney(accessorySale, mulMoney(totalAccQty, clampNonNegative(acc.salePrice)));
          accessoryCost = addMoney(accessoryCost, mulMoney(totalAccQty, clampNonNegative(acc.costPrice)));
        }
      }
    } else {
      // Mode B: Split Pricing — Profile + Glass + Sash + Hardware + Accessories separately, NEVER add package unitPrice
      const profileSale = mulMoney(billingTotalArea, clampNonNegative(wc.profileSalePrice));
      const profileCost = mulMoney(billingTotalArea, clampNonNegative(wc.profileCostPrice));
      const glassSale = mulMoney(billingTotalArea, clampNonNegative(wc.glassSalePrice));
      const glassCost = mulMoney(billingTotalArea, clampNonNegative(wc.glassCostPrice));

      baseMaterialSale = addMoney(profileSale, glassSale);
      baseMaterialCost = addMoney(profileCost, glassCost);

      if (clampNonNegative(wc.sashCount) > 0) {
        const totalSashes = clampNonNegative(wc.sashCount) * qty;
        accessorySale = addMoney(accessorySale, mulMoney(totalSashes, clampNonNegative(wc.sashSalePrice)));
        accessoryCost = addMoney(accessoryCost, mulMoney(totalSashes, clampNonNegative(wc.sashCostPrice)));
      }
      if (qty > 0) {
        accessorySale = addMoney(accessorySale, mulMoney(qty, clampNonNegative(wc.hardwareSalePrice)));
        accessoryCost = addMoney(accessoryCost, mulMoney(qty, clampNonNegative(wc.hardwareCostPrice)));
      }
      for (const acc of wc.accessories) {
        const q = clampNonNegative(acc.quantity);
        if (q <= 0 || qty <= 0) continue;
        const totalAccQty = q * qty;
        accessorySale = addMoney(accessorySale, mulMoney(totalAccQty, clampNonNegative(acc.salePrice)));
        accessoryCost = addMoney(accessoryCost, mulMoney(totalAccQty, clampNonNegative(acc.costPrice)));
      }
    }
  } else {
    // Universal 8 pricing methods (also used by Whole-House Cabinet base + upgrades below)
    switch (item.pricingMethod) {
      case 'area':
      case 'expanded_area':
        baseMaterialSale = mulMoney(billingTotalArea, clampNonNegative(item.unitPrice));
        baseMaterialCost = mulMoney(billingTotalArea, clampNonNegative(item.unitCost));
        break;
      case 'linear':
        baseMaterialSale = mulMoney(totalLinearMeters, clampNonNegative(item.unitPrice));
        baseMaterialCost = mulMoney(totalLinearMeters, clampNonNegative(item.unitCost));
        break;
      case 'piece':
        baseMaterialSale = mulMoney(qty, clampNonNegative(item.unitPrice));
        baseMaterialCost = mulMoney(qty, clampNonNegative(item.unitCost));
        break;
      case 'weight': {
        const weightInSelectedUnit =
          item.weightUnit === 'ton' ? divSafe(totalWeightKg, 1000) : totalWeightKg;
        baseMaterialSale = mulMoney(weightInSelectedUnit, clampNonNegative(item.unitPrice));
        baseMaterialCost = mulMoney(weightInSelectedUnit, clampNonNegative(item.unitCost));
        break;
      }
      case 'volume':
        baseMaterialSale = mulMoney(totalVolumeM3, clampNonNegative(item.unitPrice));
        baseMaterialCost = mulMoney(totalVolumeM3, clampNonNegative(item.unitCost));
        break;
      case 'fixed':
        baseMaterialSale = qty > 0 ? roundMoney(clampNonNegative(item.fixedPrice)) : 0;
        baseMaterialCost = qty > 0 ? roundMoney(clampNonNegative(item.fixedCost)) : 0;
        break;
      case 'custom_formula': {
        const vars: FormulaVariables = {
          width: widthM,
          height: heightM,
          length: lengthM,
          depth: depthM,
          qty,
          area: actualTotalArea,
          billingArea: billingTotalArea,
          unitPrice: clampNonNegative(item.unitPrice),
          accessoryTotal: accessorySale,
          processingFee: processingSale,
          wasteRate: wasteRateDecimal,
          weight: totalWeightKg,
          volume: totalVolumeM3,
        };
        const res = evaluateCustomFormula(item.customFormula, vars);
        if (!res.ok) {
          warnings.push(`自定义公式错误：${res.error}`);
          baseMaterialSale = 0;
        } else {
          // If formula already incorporates accessoryTotal/processingFee, we avoid double adding below by returning total directly
          baseMaterialSale = roundMoney(clampNonNegative(res.value));
        }
        // Cost estimate for custom formula uses unitCost against billingArea or qty
        const costDriver = billingTotalArea > 0 ? billingTotalArea : qty;
        baseMaterialCost = mulMoney(costDriver, clampNonNegative(item.unitCost));
        break;
      }
    }

    // Whole-house cabinet extra upgrades & countertop (strictly separating base included vs upgrade charges)
    if (
      (item.industry === 'whole_house' || item.industry === 'wardrobe' || item.industry === 'cabinet') &&
      item.cabinetConfig &&
      qty > 0
    ) {
      const cc = item.cabinetConfig;
      if (clampNonNegative(cc.countertopLengthM) > 0) {
        const totalCtM = roundArea(clampNonNegative(cc.countertopLengthM) * qty, 4);
        accessorySale = addMoney(accessorySale, mulMoney(totalCtM, clampNonNegative(cc.countertopSalePrice)));
        accessoryCost = addMoney(accessoryCost, mulMoney(totalCtM, clampNonNegative(cc.countertopCostPrice)));
      }
      for (const upg of cc.upgrades) {
        const q = clampNonNegative(upg.quantity);
        if (q <= 0) continue;
        const totalUpgQty = q * qty;
        // Only add sale price if marked as upgrade (isUpgrade=true). Base items are included in base price.
        if (upg.isUpgrade) {
          accessorySale = addMoney(accessorySale, mulMoney(totalUpgQty, clampNonNegative(upg.salePrice)));
          accessoryCost = addMoney(accessoryCost, mulMoney(totalUpgQty, clampNonNegative(upg.costPrice)));
        }
      }
    }
  }

  // 7. Waste Cost & Waste Sale (Strictly NEVER double-counted)
  let wasteSale = 0;
  let wasteCost = 0;
  if (wasteRateDecimal > 0 && rule.wasteScope !== 'none' && item.pricingMethod !== 'custom_formula') {
    wasteCost = mulMoney(baseMaterialCost, wasteRateDecimal);
    if (rule.wasteScope === 'material_and_sale') {
      wasteSale = mulMoney(baseMaterialSale, wasteRateDecimal);
    }
  }

  // 8. Subtotal & Minimum Charge per item
  // For custom_formula: if user wrote accessoryTotal / processingFee inside formula, don't double-add them
  const formulaUsesAccessories =
    item.pricingMethod === 'custom_formula' &&
    /(accessoryTotal|配件费用|配件费)/i.test(item.customFormula);
  const formulaUsesProcessing =
    item.pricingMethod === 'custom_formula' &&
    /(processingFee|加工费用|加工费)/i.test(item.customFormula);

  const effectiveAccessorySale = formulaUsesAccessories ? 0 : accessorySale;
  const effectiveProcessingSale = formulaUsesProcessing ? 0 : processingSale;

  const subtotalBeforeMinCharge = addMoney(
    baseMaterialSale,
    wasteSale,
    effectiveAccessorySale,
    effectiveProcessingSale,
  );

  let finalItemSale = subtotalBeforeMinCharge;
  let minChargeApplied = false;
  const minChargeTotal = mulMoney(qty, clampNonNegative(rule.minChargePerItem));
  if (qty > 0 && minChargeTotal > 0 && finalItemSale < minChargeTotal) {
    finalItemSale = minChargeTotal;
    minChargeApplied = true;
  }

  const finalItemCost = addMoney(baseMaterialCost, wasteCost, accessoryCost, processingCost);
  const itemProfit = subMoney(finalItemSale, finalItemCost);
  const itemMarginRate = finalItemSale > 0 ? roundTo(divSafe(itemProfit, finalItemSale) * 100, 2) : 0;

  if (qty === 0) {
    warnings.push('数量为 0，当前产品不计入报价金额');
  }

  return {
    itemId: item.id,
    actualUnitArea,
    actualTotalArea,
    billingUnitArea,
    billingTotalArea,
    totalLinearMeters,
    totalWeightKg,
    totalVolumeM3,
    wasteArea,
    materialUsageArea,
    baseMaterialSale,
    baseMaterialCost,
    wasteSale,
    wasteCost,
    accessorySale,
    accessoryCost,
    processingSale,
    processingCost,
    subtotalBeforeMinCharge,
    minChargeApplied,
    finalItemSale,
    finalItemCost,
    itemProfit,
    itemMarginRate,
    configSummary: buildItemConfigSummary(item),
    warnings,
  };
}

/** Calculate a single ExtraFee against total billing area and total item count */
export function calculateExtraFeeAmount(
  fee: ExtraFee,
  billingTotalArea: number,
  totalItemCount: number,
): { sale: number; cost: number } {
  const unitSale = clampNonNegative(fee.saleAmount);
  const unitCost = clampNonNegative(fee.costAmount);
  const qty = clampNonNegative(fee.quantity);

  switch (fee.calcMode) {
    case 'per_sqm':
      return {
        sale: mulMoney(billingTotalArea, unitSale),
        cost: mulMoney(billingTotalArea, unitCost),
      };
    case 'per_item':
      return {
        sale: mulMoney(totalItemCount, unitSale),
        cost: mulMoney(totalItemCount, unitCost),
      };
    case 'fixed':
    default: {
      const m = qty > 0 ? qty : 1;
      return {
        sale: mulMoney(m, unitSale),
        cost: mulMoney(m, unitCost),
      };
    }
  }
}

/** Reverse-calculate suggested sale price from Total Cost and Target Gross Margin % */
export function calculateTargetPriceByMargin(
  totalCost: number,
  targetMarginPercent: number,
): { ok: boolean; suggestedPrice: number; expectedProfit: number; error?: string } {
  const cost = sanitizeNumber(totalCost, NaN);
  const margin = sanitizeNumber(targetMarginPercent, NaN);

  if (!Number.isFinite(cost) || cost <= 0) {
    return { ok: false, suggestedPrice: 0, expectedProfit: 0, error: '总成本必须大于 0 才能反推建议售价' };
  }
  if (!Number.isFinite(margin) || margin < 0 || margin >= 100) {
    return {
      ok: false,
      suggestedPrice: 0,
      expectedProfit: 0,
      error: '目标毛利率必须在 0% ~ 99.9% 之间（不能大于等于 100%）',
    };
  }

  const ratio = 1 - margin / 100;
  const suggestedPrice = roundMoney(cost / ratio);
  const expectedProfit = subMoney(suggestedPrice, cost);
  return { ok: true, suggestedPrice, expectedProfit };
}

/** Master Quote Calculation Engine */
export function calculateQuote(
  quote: Quote,
  alertSettings?: Pick<AppSettings, 'minGrossMarginAlert' | 'targetGrossMargin' | 'minOrderSaleAlert'>,
): QuoteCalculationResult {
  const validationErrors: string[] = [];
  const itemResults: QuoteItemCalculation[] = [];

  for (const item of quote.items) {
    validationErrors.push(...validateQuoteItem(item));
    const res = calculateQuoteItem(item);
    itemResults.push(res);
  }

  const totalItemCount = quote.items.reduce((acc, it) => acc + clampNonNegative(it.quantity), 0);
  const actualTotalArea = roundArea(
    itemResults.reduce((acc, r) => acc + r.actualTotalArea, 0),
    4,
  );
  let billingTotalArea = roundArea(
    itemResults.reduce((acc, r) => acc + r.billingTotalArea, 0),
    4,
  );

  // Order-level minimum billing area check
  let orderMinAreaApplied = false;
  const orderMinArea = clampNonNegative(quote.orderMinBillingArea);
  if (orderMinArea > 0 && billingTotalArea > 0 && billingTotalArea < orderMinArea) {
    billingTotalArea = orderMinArea;
    orderMinAreaApplied = true;
  }

  const materialSaleTotal = addMoney(...itemResults.map((r) => r.baseMaterialSale));
  const accessorySaleTotal = addMoney(...itemResults.map((r) => r.accessorySale));
  const wasteSaleTotal = addMoney(...itemResults.map((r) => r.wasteSale));
  const processingSaleTotal = addMoney(...itemResults.map((r) => r.processingSale));
  const productsSubtotal = addMoney(...itemResults.map((r) => r.finalItemSale));

  // Extra fees
  let installationSale = 0;
  let installationCost = 0;
  let shippingSale = 0;
  let shippingCost = 0;
  let otherFeesSale = 0;
  let otherFeesCost = 0;

  for (const fee of quote.extraFees) {
    const { sale, cost } = calculateExtraFeeAmount(fee, billingTotalArea, totalItemCount);
    if (fee.type === 'installation') {
      installationSale = addMoney(installationSale, sale);
      installationCost = addMoney(installationCost, cost);
    } else if (fee.type === 'shipping') {
      shippingSale = addMoney(shippingSale, sale);
      shippingCost = addMoney(shippingCost, cost);
    } else {
      otherFeesSale = addMoney(otherFeesSale, sale);
      otherFeesCost = addMoney(otherFeesCost, cost);
    }
  }

  const extraFeesTotal = addMoney(installationSale, shippingSale, otherFeesSale);
  const originalTotal = addMoney(productsSubtotal, extraFeesTotal);

  // Discount calculation (preserves originalTotal and discountAmount)
  let discountAmount = 0;
  const discVal = clampNonNegative(quote.discount.value);
  switch (quote.discount.type) {
    case 'fixed':
      discountAmount = Math.min(roundMoney(discVal), originalTotal);
      break;
    case 'percent_off': {
      const pct = Math.min(discVal, 100);
      discountAmount = roundMoney((originalTotal * pct) / 100);
      break;
    }
    case 'discount_rate': {
      // e.g. 95 means 95折 (pay 95%, discount 5%)
      const rate = Math.min(Math.max(discVal, 0), 100);
      const discounted = roundMoney((originalTotal * rate) / 100);
      discountAmount = Math.max(0, subMoney(originalTotal, discounted));
      break;
    }
    case 'manual_override': {
      const target = roundMoney(discVal);
      discountAmount = subMoney(originalTotal, target);
      break;
    }
    case 'none':
    default:
      discountAmount = 0;
      break;
  }

  const afterDiscountTotal = Math.max(0, subMoney(originalTotal, discountAmount));

  // Tax calculation (explicit, non-duplicating)
  const taxRate = Math.min(clampNonNegative(quote.tax.rate), 100);
  let taxAmount = 0;
  let finalQuoteTotal = afterDiscountTotal;
  let revenueExclTax = afterDiscountTotal;

  if (taxRate > 0) {
    if (quote.tax.mode === 'excluded') {
      // Exclusive tax: added on top of afterDiscountTotal
      taxAmount = roundMoney((afterDiscountTotal * taxRate) / 100);
      finalQuoteTotal = addMoney(afterDiscountTotal, taxAmount);
      revenueExclTax = afterDiscountTotal;
    } else {
      // Inclusive tax: finalQuoteTotal already includes tax; extract tax cleanly
      finalQuoteTotal = afterDiscountTotal;
      revenueExclTax = roundMoney(finalQuoteTotal / (1 + taxRate / 100));
      taxAmount = subMoney(finalQuoteTotal, revenueExclTax);
    }
  }

  // Cost breakdown
  const materialCost = addMoney(...itemResults.map((r) => r.baseMaterialCost));
  const accessoryCost = addMoney(...itemResults.map((r) => r.accessoryCost));
  const wasteCost = addMoney(...itemResults.map((r) => r.wasteCost));
  const processingCost = addMoney(...itemResults.map((r) => r.processingCost));
  const laborCost = roundMoney(clampNonNegative(quote.internalCosts.laborCost));
  const otherInternalCost = roundMoney(clampNonNegative(quote.internalCosts.otherCost));

  const totalCost = addMoney(
    materialCost,
    accessoryCost,
    wasteCost,
    processingCost,
    installationCost,
    shippingCost,
    otherFeesCost,
    laborCost,
    otherInternalCost,
  );

  // Profit metrics: Gross Profit = Sales Revenue (excl. tax) - Total Cost
  const grossProfit = subMoney(revenueExclTax, totalCost);
  const grossMarginRate =
    revenueExclTax > 0 ? roundTo(divSafe(grossProfit, revenueExclTax) * 100, 2) : 0;
  const markupRate = totalCost > 0 ? roundTo(divSafe(grossProfit, totalCost) * 100, 2) : 0;

  // Profit Alerts
  const profitAlerts: Array<{ level: 'warning' | 'danger'; message: string }> = [];
  if (finalQuoteTotal > 0) {
    if (grossProfit < 0) {
      profitAlerts.push({
        level: 'danger',
        message: `当前报价处于亏损状态！预计亏损 ${formatMoney(Math.abs(grossProfit))}，请核对成本与售价。`,
      });
    } else if (alertSettings) {
      if (grossMarginRate < alertSettings.minGrossMarginAlert) {
        profitAlerts.push({
          level: 'danger',
          message: `毛利率（${grossMarginRate.toFixed(1)}%）低于最低毛利率预警线（${alertSettings.minGrossMarginAlert}%）`,
        });
      } else if (grossMarginRate < alertSettings.targetGrossMargin) {
        profitAlerts.push({
          level: 'warning',
          message: `毛利率（${grossMarginRate.toFixed(1)}%）未达到目标毛利率（${alertSettings.targetGrossMargin}%）`,
        });
      }
      if (alertSettings.minOrderSaleAlert > 0 && finalQuoteTotal < alertSettings.minOrderSaleAlert) {
        profitAlerts.push({
          level: 'warning',
          message: `整单报价（${formatMoney(finalQuoteTotal)}）低于最低接单参考金额（${formatMoney(alertSettings.minOrderSaleAlert)}）`,
        });
      }
    }
  }

  return {
    items: itemResults,
    totalItemCount,
    actualTotalArea,
    billingTotalArea,
    orderMinAreaApplied,
    materialSaleTotal,
    accessorySaleTotal,
    wasteSaleTotal,
    processingSaleTotal,
    productsSubtotal,
    installationSale,
    shippingSale,
    otherFeesSale,
    extraFeesTotal,
    originalTotal,
    discountAmount,
    afterDiscountTotal,
    taxAmount,
    finalQuoteTotal,
    revenueExclTax,
    costBreakdown: {
      materialCost,
      accessoryCost,
      wasteCost,
      processingCost,
      installationCost,
      shippingCost,
      otherFeesCost,
      laborCost,
      otherInternalCost,
      totalCost,
    },
    grossProfit,
    grossMarginRate,
    markupRate,
    profitAlerts,
    validationErrors,
  };
}

export interface QuickQuoteInput {
  productName: string;
  unit: DimensionUnit;
  width: number;
  height: number;
  quantity: number;
  unitPrice: number;
  accessoryFee: number;
  installFee: number;
  otherFee: number;
  validityDays: number;
  unitLabel?: string; // e.g. 樘 / 套 / 件
}

export interface QuickQuoteResult {
  unitArea: number;
  totalArea: number;
  baseAmount: number;
  unitTotalPrice: number;
  finalTotal: number;
  wechatText: string;
}

export function calculateQuickQuote(input: QuickQuoteInput): QuickQuoteResult {
  const widthM = toMeters(input.width, input.unit);
  const heightM = toMeters(input.height, input.unit);
  const qty = clampNonNegative(input.quantity);
  const unitPrice = clampNonNegative(input.unitPrice);
  const accessoryFee = roundMoney(clampNonNegative(input.accessoryFee));
  const installFee = roundMoney(clampNonNegative(input.installFee));
  const otherFee = roundMoney(clampNonNegative(input.otherFee));

  const unitArea = roundArea(widthM * heightM, 4);
  const totalArea = roundArea(unitArea * qty, 4);
  const baseAmount = mulMoney(totalArea, unitPrice);
  const finalTotal = addMoney(baseAmount, accessoryFee, installFee, otherFee);
  const unitTotalPrice = qty > 0 ? roundMoney(divSafe(finalTotal, qty)) : 0;

  const lines = [
    '【产品报价】',
    `产品：${input.productName || '定制非标产品'}`,
    `尺寸：${clampNonNegative(input.width)} × ${clampNonNegative(input.height)}${input.unit}`,
    `数量：${qty}${input.unitLabel || '樘'}`,
    `单件面积：${formatArea(unitArea)}㎡`,
    `总面积：${formatArea(totalArea)}㎡`,
    `基础单价：${roundMoney(unitPrice)}元/㎡`,
    `基础金额：${roundMoney(baseAmount)}元`,
  ];

  if (accessoryFee > 0) lines.push(`配件费用：${accessoryFee}元`);
  if (installFee > 0) lines.push(`安装费用：${installFee}元`);
  if (otherFee > 0) lines.push(`其他费用：${otherFee}元`);

  lines.push(`合计报价：${roundMoney(finalTotal)}元`);
  lines.push(`报价有效期：${Math.max(1, Math.round(clampNonNegative(input.validityDays) || 15))}天`);

  return {
    unitArea,
    totalArea,
    baseAmount,
    unitTotalPrice,
    finalTotal,
    wechatText: lines.join('\n'),
  };
}
