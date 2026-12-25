import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Copy,
  Trash2,
  Plus,
  Settings2,
  Sparkles,
  ImagePlus,
  X,
  AlertCircle,
} from 'lucide-react';
import {
  Accessory,
  AreaRoundingStep,
  CabinetPricingBasis,
  DimensionUnit,
  INDUSTRY_LABELS,
  IndustryCategory,
  Material,
  PRICING_METHOD_LABELS,
  PricingMethod,
  ProcessingFeeMethod,
  QuoteItem,
  QuoteItemCalculation,
  WasteScope,
  WeightUnit,
} from '../types/models';
import { formatArea, formatMoney } from '../engine/decimal';
import { FORMULA_VARIABLE_LIST } from '../engine/formulaParser';
import { generateId } from '../db/storage';
import { readAndCompressImageFile } from '../utils/fileHelpers';

const WINDOW_TYPES = ['固定窗', '平开窗', '推拉窗', '内开内倒窗', '阳光房', '推拉门', '平开门', '折叠门', '自定义窗型'];
const GLASS_TYPES = ['单层玻璃', '双层中空玻璃', '三层中空玻璃', '钢化玻璃', '夹胶玻璃', 'Low-E玻璃', '自定义玻璃配置'];
const CABINET_TYPES = ['衣柜', '橱柜', '书柜', '电视柜', '鞋柜', '榻榻米', '餐边柜', '浴室柜', '自定义柜体'];
const WASTE_PRESETS = [0, 3, 5, 8, 10];

interface QuoteItemCardProps {
  item: QuoteItem;
  index: number;
  calc: QuoteItemCalculation;
  materials: Material[];
  accessories: Accessory[];
  canDelete: boolean;
  onChange: (updated: QuoteItem) => void;
  onDuplicate: () => void;
  onDelete: () => void;
}

export const QuoteItemCard: React.FC<QuoteItemCardProps> = ({
  item,
  index,
  calc,
  materials,
  accessories,
  canDelete,
  onChange,
  onDuplicate,
  onDelete,
}) => {
  const [expanded, setExpanded] = useState(index === 0);
  const [showRules, setShowRules] = useState(false);

  const updateField = <K extends keyof QuoteItem>(key: K, val: QuoteItem[K]) => {
    onChange({ ...item, [key]: val });
  };

  const updateRule = <K extends keyof QuoteItem['pricingRule']>(
    key: K,
    val: QuoteItem['pricingRule'][K],
  ) => {
    onChange({ ...item, pricingRule: { ...item.pricingRule, [key]: val } });
  };

  const handleIndustryChange = (nextIndustry: IndustryCategory) => {
    const next: QuoteItem = { ...item, industry: nextIndustry };
    if (nextIndustry === 'doors_windows' && !next.windowConfig) {
      next.pricingMethod = 'area';
      next.windowConfig = {
        windowCode: item.code || `C0${index + 1}`,
        windowType: '平开窗',
        pricingMode: 'package',
        profileBrand: '',
        profileSeries: '108系列断桥铝',
        profileSpec: '窗纱一体',
        profileColor: '星空灰',
        wallThickness: '1.8mm',
        profileCostPrice: 260,
        profileSalePrice: 460,
        glassType: '双层中空玻璃',
        glassSpec: '5+20A+5 3C钢化',
        glassIndependentPricing: false,
        glassCostPrice: 120,
        glassSalePrice: 220,
        sashCount: 1,
        sashOpenType: '外开',
        sashIncludedInBase: false,
        sashCostPrice: 180,
        sashSalePrice: 360,
        hardwareSetName: '国标多锁点五金',
        hardwareIncludedInBase: true,
        hardwareCostPrice: 120,
        hardwareSalePrice: 260,
        accessories: [],
      };
    }
    if (
      (nextIndustry === 'whole_house' || nextIndustry === 'wardrobe' || nextIndustry === 'cabinet') &&
      !next.cabinetConfig
    ) {
      next.cabinetConfig = {
        cabinetCode: item.code || `G0${index + 1}`,
        cabinetType: nextIndustry === 'cabinet' ? '橱柜' : '衣柜',
        pricingBasis: nextIndustry === 'cabinet' ? 'linear' : 'projection',
        carcassBoard: 'ENF级 18mm 实木多层板',
        doorMaterial: '18mm 肤感PET门板',
        backBoard: '9mm 多层背板',
        hardwareBrand: '阻尼静音铰链',
        edgeBanding: 'PUR封边',
        countertopMaterial: nextIndustry === 'cabinet' ? '20mm 石英石台面' : '',
        countertopLengthM: nextIndustry === 'cabinet' ? 3 : 0,
        countertopCostPrice: nextIndustry === 'cabinet' ? 380 : 0,
        countertopSalePrice: nextIndustry === 'cabinet' ? 780 : 0,
        specialProcessingNote: '',
        upgrades: [],
      };
    }
    onChange(next);
  };

  const applyMaterialSnapshot = (matId: string) => {
    const mat = materials.find((m) => m.id === matId);
    if (!mat) return;
    onChange({
      ...item,
      unitCost: mat.costPrice,
      unitPrice: mat.salePrice,
      materialSnapshotName: `${mat.brand ? `${mat.brand} ` : ''}${mat.name}`,
      materialSnapshotSpec: [mat.model, mat.spec, mat.color].filter(Boolean).join(' / '),
      pricingRule: {
        ...item.pricingRule,
        wasteRate: mat.defaultWasteRate,
      },
    });
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await readAndCompressImageFile(file, 480);
      updateField('productImageDataUrl', dataUrl);
    } catch {
      // ignore invalid image
    }
    e.target.value = '';
  };

  const isDoorWindow = item.industry === 'doors_windows' && Boolean(item.windowConfig);
  const isCabinet =
    (item.industry === 'whole_house' || item.industry === 'wardrobe' || item.industry === 'cabinet') &&
    Boolean(item.cabinetConfig);

  return (
    <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
      {/* Collapsible Card Header */}
      <div
        onClick={() => setExpanded((v) => !v)}
        className="px-4 py-3.5 bg-slate-50/70 hover:bg-slate-50 flex items-center justify-between gap-3 cursor-pointer select-none border-b border-slate-100"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-7 h-7 rounded-lg bg-[#0F294A] text-white text-xs font-bold flex items-center justify-center shrink-0">
            {index + 1}
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              {item.code && (
                <span className="font-mono text-xs font-bold px-1.5 py-0.5 rounded bg-blue-50 text-blue-700">
                  {item.code}
                </span>
              )}
              <span className="font-bold text-sm text-slate-900 truncate">
                {item.name || '未命名产品'}
              </span>
              <span className="text-[11px] px-2 py-0.5 rounded-full bg-slate-200/70 text-slate-600">
                {INDUSTRY_LABELS[item.industry]}
              </span>
            </div>
            <div className="text-xs text-slate-500 mt-0.5 flex items-center gap-2 flex-wrap tabular-nums">
              <span>数量：{item.quantity}</span>
              {calc.billingTotalArea > 0 && (
                <span>
                  计费：{formatArea(calc.billingTotalArea)}㎡
                  {Math.abs(calc.billingTotalArea - calc.actualTotalArea) > 0.005 &&
                    `（实 ${formatArea(calc.actualTotalArea)}㎡）`}
                </span>
              )}
              {calc.totalLinearMeters > 0 && item.pricingMethod === 'linear' && (
                <span>总长：{calc.totalLinearMeters.toFixed(2)}m</span>
              )}
              {calc.minChargeApplied && (
                <span className="text-amber-600 font-medium">已触发最低收费</span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="text-right mr-1">
            <div className="text-sm sm:text-base font-bold text-[#0F294A] tabular-nums">
              {formatMoney(calc.finalItemSale)}
            </div>
            <div className="text-[11px] text-emerald-700 tabular-nums hidden sm:block">
              毛利 {formatMoney(calc.itemProfit)} ({calc.itemMarginRate.toFixed(1)}%)
            </div>
          </div>
          <button
            type="button"
            title="复制该产品（只需改尺寸）"
            onClick={(e) => {
              e.stopPropagation();
              onDuplicate();
            }}
            className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50 cursor-pointer"
          >
            <Copy className="w-4 h-4" />
          </button>
          {canDelete && (
            <button
              type="button"
              title="删除该产品"
              onClick={(e) => {
                e.stopPropagation();
                onDelete();
              }}
              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
          <div className="p-1 text-slate-400">
            {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </div>
        </div>
      </div>

      {/* Expanded Body */}
      {expanded && (
        <div className="p-4 sm:p-5 space-y-5">
          {/* Warnings */}
          {calc.warnings.length > 0 && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800 space-y-1">
              {calc.warnings.map((w, i) => (
                <div key={i} className="flex items-center gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{w}</span>
                </div>
              ))}
            </div>
          )}

          {/* Row 1: Basic Identification */}
          <div className="grid grid-cols-2 sm:grid-cols-12 gap-3">
            <div className="col-span-1 sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 mb-1">编号</label>
              <input
                type="text"
                value={item.code}
                onChange={(e) => updateField('code', e.target.value)}
                placeholder="C01"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm font-mono"
              />
            </div>
            <div className="col-span-1 sm:col-span-4">
              <label className="block text-xs font-semibold text-slate-600 mb-1">产品名称</label>
              <input
                type="text"
                value={item.name}
                onChange={(e) => updateField('name', e.target.value)}
                placeholder="如：客厅阳台断桥窗"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
              />
            </div>
            <div className="col-span-1 sm:col-span-3">
              <label className="block text-xs font-semibold text-slate-600 mb-1">行业类型</label>
              <select
                value={item.industry}
                onChange={(e) => handleIndustryChange(e.target.value as IndustryCategory)}
                className="w-full px-2.5 py-2 rounded-lg border border-slate-200 bg-white text-sm"
              >
                {Object.entries(INDUSTRY_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
            <div className="col-span-1 sm:col-span-3">
              <label className="block text-xs font-semibold text-slate-600 mb-1">计价方式</label>
              <select
                value={item.pricingMethod}
                onChange={(e) => updateField('pricingMethod', e.target.value as PricingMethod)}
                className="w-full px-2.5 py-2 rounded-lg border border-slate-200 bg-white text-sm"
              >
                {Object.entries(PRICING_METHOD_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Material DB Quick Picker (Price Snapshot) */}
          {materials.length > 0 && (
            <div className="flex flex-col sm:flex-row sm:items-center gap-2 p-2.5 rounded-xl bg-blue-50/60 border border-blue-100">
              <span className="text-xs font-semibold text-blue-900 shrink-0">从材料库选材（写入价格快照）：</span>
              <select
                defaultValue=""
                onChange={(e) => {
                  if (e.target.value) applyMaterialSnapshot(e.target.value);
                  e.target.value = '';
                }}
                className="flex-1 px-2.5 py-1.5 rounded-lg border border-blue-200 bg-white text-xs text-slate-700"
              >
                <option value="">选择材料自动填入成本、售价与默认损耗...</option>
                {materials.map((m) => (
                  <option key={m.id} value={m.id}>
                    [{m.category}] {m.name} {m.brand ? `(${m.brand})` : ''} — 售 ¥{m.salePrice}/{m.unit} (成本 ¥{m.costPrice})
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Row 2: Dynamic Dimensions & Unit Price based on PricingMethod */}
          <div className="grid grid-cols-2 sm:grid-cols-6 gap-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200/70">
            {(item.pricingMethod === 'area' ||
              item.pricingMethod === 'volume' ||
              item.pricingMethod === 'custom_formula' ||
              item.pricingMethod === 'piece') && (
              <>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    宽度 ({item.pricingRule.unit})
                  </label>
                  <input
                    type="number"
                    inputMode="decimal"
                    min="0"
                    value={item.width}
                    onChange={(e) => updateField('width', Number(e.target.value))}
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-200 bg-white text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    高度 ({item.pricingRule.unit})
                  </label>
                  <input
                    type="number"
                    inputMode="decimal"
                    min="0"
                    value={item.height}
                    onChange={(e) => updateField('height', Number(e.target.value))}
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-200 bg-white text-sm tabular-nums"
                  />
                </div>
              </>
            )}

            {item.pricingMethod === 'volume' && (
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  深度/厚 ({item.pricingRule.unit})
                </label>
                <input
                  type="number"
                  inputMode="decimal"
                  min="0"
                  value={item.depth}
                  onChange={(e) => updateField('depth', Number(e.target.value))}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-200 bg-white text-sm tabular-nums"
                />
              </div>
            )}

            {(item.pricingMethod === 'linear' || item.pricingMethod === 'expanded_area') && (
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  {item.pricingMethod === 'expanded_area' ? '展开长度' : '长度'} ({item.pricingRule.unit})
                </label>
                <input
                  type="number"
                  inputMode="decimal"
                  min="0"
                  value={item.length}
                  onChange={(e) => updateField('length', Number(e.target.value))}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-200 bg-white text-sm tabular-nums"
                />
              </div>
            )}

            {item.pricingMethod === 'expanded_area' && (
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  展开宽度 ({item.pricingRule.unit})
                </label>
                <input
                  type="number"
                  inputMode="decimal"
                  min="0"
                  value={item.expandedWidth}
                  onChange={(e) => updateField('expandedWidth', Number(e.target.value))}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-200 bg-white text-sm tabular-nums"
                />
              </div>
            )}

            {item.pricingMethod === 'weight' && (
              <>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">单件重量</label>
                  <input
                    type="number"
                    inputMode="decimal"
                    min="0"
                    value={item.weight}
                    onChange={(e) => updateField('weight', Number(e.target.value))}
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-200 bg-white text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">重量单位</label>
                  <select
                    value={item.weightUnit}
                    onChange={(e) => updateField('weightUnit', e.target.value as WeightUnit)}
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-200 bg-white text-sm"
                  >
                    <option value="kg">公斤 (kg)</option>
                    <option value="ton">吨 (ton)</option>
                  </select>
                </div>
              </>
            )}

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">数量</label>
              <input
                type="number"
                inputMode="numeric"
                min="0"
                value={item.quantity}
                onChange={(e) => updateField('quantity', Number(e.target.value))}
                className="w-full px-2.5 py-2 rounded-lg border border-slate-200 bg-white text-sm tabular-nums font-semibold"
              />
            </div>

            {item.pricingMethod === 'fixed' ? (
              <>
                <div>
                  <label className="block text-[11px] font-semibold text-blue-700 mb-1">固定销售价(元)</label>
                  <input
                    type="number"
                    inputMode="decimal"
                    min="0"
                    value={item.fixedPrice}
                    onChange={(e) => updateField('fixedPrice', Number(e.target.value))}
                    className="w-full px-2.5 py-2 rounded-lg border border-blue-200 bg-white text-sm tabular-nums font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-emerald-700 mb-1">内部成本(元)</label>
                  <input
                    type="number"
                    inputMode="decimal"
                    min="0"
                    value={item.fixedCost}
                    onChange={(e) => updateField('fixedCost', Number(e.target.value))}
                    className="w-full px-2.5 py-2 rounded-lg border border-emerald-200 bg-white text-sm tabular-nums"
                  />
                </div>
              </>
            ) : !(isDoorWindow && item.windowConfig?.pricingMode === 'split') ? (
              <>
                <div>
                  <label className="block text-[11px] font-semibold text-blue-700 mb-1">对外销售单价</label>
                  <input
                    type="number"
                    inputMode="decimal"
                    min="0"
                    value={item.unitPrice}
                    onChange={(e) => updateField('unitPrice', Number(e.target.value))}
                    className="w-full px-2.5 py-2 rounded-lg border border-blue-200 bg-white text-sm tabular-nums font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-emerald-700 mb-1">采购成本单价</label>
                  <input
                    type="number"
                    inputMode="decimal"
                    min="0"
                    value={item.unitCost}
                    onChange={(e) => updateField('unitCost', Number(e.target.value))}
                    className="w-full px-2.5 py-2 rounded-lg border border-emerald-200 bg-white text-sm tabular-nums"
                  />
                </div>
              </>
            ) : (
              <div className="col-span-2 flex items-center text-xs text-blue-700 bg-blue-50 rounded-lg px-3 py-2">
                当前为门窗「分项拆分报价」，请在下方型材与玻璃栏分别定价
              </div>
            )}

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">单位切换</label>
              <select
                value={item.pricingRule.unit}
                onChange={(e) => updateRule('unit', e.target.value as DimensionUnit)}
                className="w-full px-2 py-2 rounded-lg border border-slate-200 bg-white text-sm"
              >
                <option value="mm">毫米 mm</option>
                <option value="cm">厘米 cm</option>
                <option value="m">米 m</option>
              </select>
            </div>
          </div>

          {/* CUSTOM FORMULA EDITOR (Safe AST Parser) */}
          {item.pricingMethod === 'custom_formula' && (
            <div className="p-3.5 rounded-xl bg-indigo-50/60 border border-indigo-200 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-indigo-900 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" /> 自定义安全计价公式（支持中文变量与 min/max/ceil/round）
                </span>
                <span className="text-xs font-bold text-indigo-700 tabular-nums">
                  公式计算结果：{formatMoney(calc.baseMaterialSale)}
                </span>
              </div>
              <input
                type="text"
                value={item.customFormula}
                onChange={(e) => updateField('customFormula', e.target.value)}
                placeholder="例如：计费面积 * 单价 + 配件费用 + 加工费用"
                className="w-full px-3 py-2 rounded-lg border border-indigo-200 bg-white text-sm font-mono"
              />
              <div className="flex flex-wrap gap-1.5">
                {FORMULA_VARIABLE_LIST.map((v) => (
                  <button
                    key={v.key}
                    type="button"
                    title={v.description}
                    onClick={() => updateField('customFormula', `${item.customFormula}${item.customFormula ? ' ' : ''}${v.alias}`)}
                    className="px-2 py-1 rounded-md bg-white border border-indigo-200 hover:bg-indigo-100 text-[11px] font-medium text-indigo-800 cursor-pointer"
                  >
                    + {v.alias}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* SPECIALIST 1: DOOR & WINDOW CONFIGURATION */}
          {isDoorWindow && item.windowConfig && (
            <div className="p-4 rounded-xl border border-blue-200/80 bg-blue-50/25 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2.5 border-b border-blue-100">
                <div className="text-xs font-bold text-[#0F294A]">门窗专项配置（型材 · 玻璃 · 开启扇 · 五金）</div>
                <div className="inline-flex rounded-lg bg-slate-200/80 p-0.5 text-xs font-semibold">
                  <button
                    type="button"
                    onClick={() =>
                      updateField('windowConfig', { ...item.windowConfig!, pricingMode: 'package' })
                    }
                    className={`px-3 py-1 rounded-md transition-colors cursor-pointer ${
                      item.windowConfig.pricingMode === 'package'
                        ? 'bg-[#0F294A] text-white'
                        : 'text-slate-600'
                    }`}
                  >
                    模式A：套餐报价
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateField('windowConfig', { ...item.windowConfig!, pricingMode: 'split' })
                    }
                    className={`px-3 py-1 rounded-md transition-colors cursor-pointer ${
                      item.windowConfig.pricingMode === 'split'
                        ? 'bg-[#0F294A] text-white'
                        : 'text-slate-600'
                    }`}
                  >
                    模式B：拆分报价
                  </button>
                </div>
              </div>

              <div className="text-[11px] text-slate-500">
                {item.windowConfig.pricingMode === 'package'
                  ? '套餐模式说明：上方基础单价已含标配型材/玻璃/五金，仅对勾选为“额外收费”的升级项计费，杜绝重复收费。'
                  : '拆分模式说明：分别按面积计算型材费与玻璃费，并叠加开启扇、五金与配件费，自动停用上方套餐单价，避免重复计价。'}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">窗型选择</label>
                  <select
                    value={item.windowConfig.windowType}
                    onChange={(e) =>
                      updateField('windowConfig', { ...item.windowConfig!, windowType: e.target.value })
                    }
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-200 bg-white text-sm"
                  >
                    {WINDOW_TYPES.map((wt) => (
                      <option key={wt} value={wt}>
                        {wt}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">型材品牌/系列</label>
                  <input
                    type="text"
                    value={item.windowConfig.profileSeries}
                    onChange={(e) =>
                      updateField('windowConfig', { ...item.windowConfig!, profileSeries: e.target.value })
                    }
                    placeholder="如：108断桥铝"
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-200 bg-white text-sm"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">颜色 / 壁厚</label>
                  <div className="grid grid-cols-2 gap-1.5">
                    <input
                      type="text"
                      value={item.windowConfig.profileColor}
                      onChange={(e) =>
                        updateField('windowConfig', { ...item.windowConfig!, profileColor: e.target.value })
                      }
                      placeholder="颜色"
                      className="w-full px-2 py-2 rounded-lg border border-slate-200 bg-white text-xs"
                    />
                    <input
                      type="text"
                      value={item.windowConfig.wallThickness}
                      onChange={(e) =>
                        updateField('windowConfig', { ...item.windowConfig!, wallThickness: e.target.value })
                      }
                      placeholder="1.8mm"
                      className="w-full px-2 py-2 rounded-lg border border-slate-200 bg-white text-xs"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">玻璃配置</label>
                  <select
                    value={item.windowConfig.glassType}
                    onChange={(e) =>
                      updateField('windowConfig', { ...item.windowConfig!, glassType: e.target.value })
                    }
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-200 bg-white text-sm"
                  >
                    {GLASS_TYPES.map((gt) => (
                      <option key={gt} value={gt}>
                        {gt}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Split pricing inputs OR Package glass upgrade */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {item.windowConfig.pricingMode === 'split' && (
                  <>
                    <div>
                      <label className="block text-[11px] font-semibold text-blue-700 mb-1">型材售价(元/㎡)</label>
                      <input
                        type="number"
                        inputMode="decimal"
                        value={item.windowConfig.profileSalePrice}
                        onChange={(e) =>
                          updateField('windowConfig', {
                            ...item.windowConfig!,
                            profileSalePrice: Number(e.target.value),
                          })
                        }
                        className="w-full px-2.5 py-2 rounded-lg border border-blue-200 bg-white text-sm tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-emerald-700 mb-1">型材成本(元/㎡)</label>
                      <input
                        type="number"
                        inputMode="decimal"
                        value={item.windowConfig.profileCostPrice}
                        onChange={(e) =>
                          updateField('windowConfig', {
                            ...item.windowConfig!,
                            profileCostPrice: Number(e.target.value),
                          })
                        }
                        className="w-full px-2.5 py-2 rounded-lg border border-emerald-200 bg-white text-sm tabular-nums"
                      />
                    </div>
                  </>
                )}

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">玻璃规格备注</label>
                  <input
                    type="text"
                    value={item.windowConfig.glassSpec}
                    onChange={(e) =>
                      updateField('windowConfig', { ...item.windowConfig!, glassSpec: e.target.value })
                    }
                    placeholder="5+20A+5 钢化"
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-200 bg-white text-sm"
                  />
                </div>

                {item.windowConfig.pricingMode === 'package' && (
                  <div className="flex items-end pb-2">
                    <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={item.windowConfig.glassIndependentPricing}
                        onChange={(e) =>
                          updateField('windowConfig', {
                            ...item.windowConfig!,
                            glassIndependentPricing: e.target.checked,
                          })
                        }
                        className="rounded border-slate-300 text-blue-600"
                      />
                      玻璃升级按㎡另加价
                    </label>
                  </div>
                )}

                {(item.windowConfig.pricingMode === 'split' || item.windowConfig.glassIndependentPricing) && (
                  <>
                    <div>
                      <label className="block text-[11px] font-semibold text-blue-700 mb-1">
                        {item.windowConfig.pricingMode === 'split' ? '玻璃售价(元/㎡)' : '玻璃加价(元/㎡)'}
                      </label>
                      <input
                        type="number"
                        inputMode="decimal"
                        value={item.windowConfig.glassSalePrice}
                        onChange={(e) =>
                          updateField('windowConfig', {
                            ...item.windowConfig!,
                            glassSalePrice: Number(e.target.value),
                          })
                        }
                        className="w-full px-2.5 py-2 rounded-lg border border-blue-200 bg-white text-sm tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-emerald-700 mb-1">
                        {item.windowConfig.pricingMode === 'split' ? '玻璃成本(元/㎡)' : '玻璃加价成本'}
                      </label>
                      <input
                        type="number"
                        inputMode="decimal"
                        value={item.windowConfig.glassCostPrice}
                        onChange={(e) =>
                          updateField('windowConfig', {
                            ...item.windowConfig!,
                            glassCostPrice: Number(e.target.value),
                          })
                        }
                        className="w-full px-2.5 py-2 rounded-lg border border-emerald-200 bg-white text-sm tabular-nums"
                      />
                    </div>
                  </>
                )}
              </div>

              {/* Opening Sash & Hardware */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 pt-2 border-t border-blue-100">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">开启扇数(每樘)</label>
                  <input
                    type="number"
                    inputMode="numeric"
                    min="0"
                    value={item.windowConfig.sashCount}
                    onChange={(e) =>
                      updateField('windowConfig', { ...item.windowConfig!, sashCount: Number(e.target.value) })
                    }
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-200 bg-white text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">开启方式</label>
                  <input
                    type="text"
                    value={item.windowConfig.sashOpenType}
                    onChange={(e) =>
                      updateField('windowConfig', { ...item.windowConfig!, sashOpenType: e.target.value })
                    }
                    placeholder="外开/内开内倒"
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-200 bg-white text-sm"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-blue-700 mb-1">单扇售价(元)</label>
                  <input
                    type="number"
                    inputMode="decimal"
                    min="0"
                    disabled={
                      item.windowConfig.pricingMode === 'package' && item.windowConfig.sashIncludedInBase
                    }
                    value={item.windowConfig.sashSalePrice}
                    onChange={(e) =>
                      updateField('windowConfig', {
                        ...item.windowConfig!,
                        sashSalePrice: Number(e.target.value),
                      })
                    }
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-200 bg-white text-sm tabular-nums disabled:bg-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-emerald-700 mb-1">单扇成本(元)</label>
                  <input
                    type="number"
                    inputMode="decimal"
                    min="0"
                    disabled={
                      item.windowConfig.pricingMode === 'package' && item.windowConfig.sashIncludedInBase
                    }
                    value={item.windowConfig.sashCostPrice}
                    onChange={(e) =>
                      updateField('windowConfig', {
                        ...item.windowConfig!,
                        sashCostPrice: Number(e.target.value),
                      })
                    }
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-200 bg-white text-sm tabular-nums disabled:bg-slate-100"
                  />
                </div>
                {item.windowConfig.pricingMode === 'package' && (
                  <div className="flex items-end pb-2">
                    <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={item.windowConfig.sashIncludedInBase}
                        onChange={(e) =>
                          updateField('windowConfig', {
                            ...item.windowConfig!,
                            sashIncludedInBase: e.target.checked,
                          })
                        }
                        className="rounded border-slate-300 text-blue-600"
                      />
                      开启扇已含在套餐内
                    </label>
                  </div>
                )}
              </div>

              {/* Hardware Set */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="col-span-2 sm:col-span-1">
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">五金套件</label>
                  <input
                    type="text"
                    value={item.windowConfig.hardwareSetName}
                    onChange={(e) =>
                      updateField('windowConfig', { ...item.windowConfig!, hardwareSetName: e.target.value })
                    }
                    placeholder="如：好博/希美克五金"
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-200 bg-white text-sm"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-blue-700 mb-1">五金售价(元/樘)</label>
                  <input
                    type="number"
                    inputMode="decimal"
                    min="0"
                    disabled={
                      item.windowConfig.pricingMode === 'package' && item.windowConfig.hardwareIncludedInBase
                    }
                    value={item.windowConfig.hardwareSalePrice}
                    onChange={(e) =>
                      updateField('windowConfig', {
                        ...item.windowConfig!,
                        hardwareSalePrice: Number(e.target.value),
                      })
                    }
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-200 bg-white text-sm tabular-nums disabled:bg-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-emerald-700 mb-1">五金成本(元/樘)</label>
                  <input
                    type="number"
                    inputMode="decimal"
                    min="0"
                    disabled={
                      item.windowConfig.pricingMode === 'package' && item.windowConfig.hardwareIncludedInBase
                    }
                    value={item.windowConfig.hardwareCostPrice}
                    onChange={(e) =>
                      updateField('windowConfig', {
                        ...item.windowConfig!,
                        hardwareCostPrice: Number(e.target.value),
                      })
                    }
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-200 bg-white text-sm tabular-nums disabled:bg-slate-100"
                  />
                </div>
                {item.windowConfig.pricingMode === 'package' && (
                  <div className="flex items-end pb-2">
                    <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={item.windowConfig.hardwareIncludedInBase}
                        onChange={(e) =>
                          updateField('windowConfig', {
                            ...item.windowConfig!,
                            hardwareIncludedInBase: e.target.checked,
                          })
                        }
                        className="rounded border-slate-300 text-blue-600"
                      />
                      五金已含在套餐内
                    </label>
                  </div>
                )}
              </div>

              {/* Window Accessories Quick Multi-Select */}
              <div className="space-y-2 pt-2 border-t border-blue-100">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-700">门窗配件（纱窗/执手/滑轮/密封条等，按每樘配置）</span>
                  <div className="flex items-center gap-2">
                    <select
                      defaultValue=""
                      onChange={(e) => {
                        const acc = accessories.find((a) => a.id === e.target.value);
                        if (!acc) return;
                        updateField('windowConfig', {
                          ...item.windowConfig!,
                          accessories: [
                            ...item.windowConfig!.accessories,
                            {
                              id: generateId('wa'),
                              accessoryId: acc.id,
                              name: acc.name,
                              unit: acc.unit,
                              quantity: 1,
                              costPrice: acc.costPrice,
                              salePrice: acc.salePrice,
                              includedInPackage: false,
                            },
                          ],
                        });
                        e.target.value = '';
                      }}
                      className="px-2 py-1 rounded-lg border border-blue-200 bg-white text-xs"
                    >
                      <option value="">+ 从配件库快选</option>
                      {accessories.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name} (¥{a.salePrice}/{a.unit})
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() =>
                        updateField('windowConfig', {
                          ...item.windowConfig!,
                          accessories: [
                            ...item.windowConfig!.accessories,
                            {
                              id: generateId('wa'),
                              name: '自定义配件',
                              unit: '套',
                              quantity: 1,
                              costPrice: 50,
                              salePrice: 120,
                              includedInPackage: false,
                            },
                          ],
                        })
                      }
                      className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer"
                    >
                      + 手动添加
                    </button>
                  </div>
                </div>

                {item.windowConfig.accessories.map((wa, waIdx) => (
                  <div
                    key={wa.id}
                    className="grid grid-cols-12 gap-2 items-center bg-white p-2 rounded-lg border border-slate-200/80 text-xs"
                  >
                    <input
                      type="text"
                      value={wa.name}
                      onChange={(e) => {
                        const list = [...item.windowConfig!.accessories];
                        list[waIdx] = { ...wa, name: e.target.value };
                        updateField('windowConfig', { ...item.windowConfig!, accessories: list });
                      }}
                      className="col-span-4 px-2 py-1.5 rounded border border-slate-200"
                    />
                    <input
                      type="number"
                      inputMode="decimal"
                      min="0"
                      value={wa.quantity}
                      title="每樘数量"
                      onChange={(e) => {
                        const list = [...item.windowConfig!.accessories];
                        list[waIdx] = { ...wa, quantity: Number(e.target.value) };
                        updateField('windowConfig', { ...item.windowConfig!, accessories: list });
                      }}
                      className="col-span-2 px-2 py-1.5 rounded border border-slate-200 tabular-nums"
                    />
                    <input
                      type="number"
                      inputMode="decimal"
                      min="0"
                      value={wa.salePrice}
                      title="销售单价"
                      onChange={(e) => {
                        const list = [...item.windowConfig!.accessories];
                        list[waIdx] = { ...wa, salePrice: Number(e.target.value) };
                        updateField('windowConfig', { ...item.windowConfig!, accessories: list });
                      }}
                      className="col-span-2 px-2 py-1.5 rounded border border-blue-200 tabular-nums"
                    />
                    <input
                      type="number"
                      inputMode="decimal"
                      min="0"
                      value={wa.costPrice}
                      title="采购成本"
                      onChange={(e) => {
                        const list = [...item.windowConfig!.accessories];
                        list[waIdx] = { ...wa, costPrice: Number(e.target.value) };
                        updateField('windowConfig', { ...item.windowConfig!, accessories: list });
                      }}
                      className="col-span-2 px-2 py-1.5 rounded border border-emerald-200 tabular-nums"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const list = item.windowConfig!.accessories.filter((_, i) => i !== waIdx);
                        updateField('windowConfig', { ...item.windowConfig!, accessories: list });
                      }}
                      className="col-span-2 flex justify-center text-slate-400 hover:text-rose-600 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* SPECIALIST 2: WHOLE-HOUSE CUSTOMIZATION CONFIGURATION */}
          {isCabinet && item.cabinetConfig && (
            <div className="p-4 rounded-xl border border-amber-200/80 bg-amber-50/25 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-amber-100">
                <div className="text-xs font-bold text-amber-950">全屋定制专项配置（板材 · 门板 · 台面 · 升级项）</div>
                <select
                  value={item.cabinetConfig.pricingBasis}
                  onChange={(e) => {
                    const basis = e.target.value as CabinetPricingBasis;
                    const methodMap: Record<CabinetPricingBasis, PricingMethod> = {
                      projection: 'area',
                      expanded: 'expanded_area',
                      linear: 'linear',
                      piece: 'piece',
                      package: 'fixed',
                    };
                    onChange({
                      ...item,
                      pricingMethod: methodMap[basis],
                      cabinetConfig: { ...item.cabinetConfig!, pricingBasis: basis },
                    });
                  }}
                  className="px-2.5 py-1 rounded-lg border border-amber-200 bg-white text-xs font-semibold"
                >
                  <option value="projection">按投影面积计价</option>
                  <option value="expanded">按展开面积计价</option>
                  <option value="linear">按延米计价</option>
                  <option value="piece">按件计价</option>
                  <option value="package">按整套套餐计价</option>
                </select>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">柜体产品类型</label>
                  <select
                    value={item.cabinetConfig.cabinetType}
                    onChange={(e) =>
                      updateField('cabinetConfig', { ...item.cabinetConfig!, cabinetType: e.target.value })
                    }
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-200 bg-white text-sm"
                  >
                    {CABINET_TYPES.map((ct) => (
                      <option key={ct} value={ct}>
                        {ct}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">柜体板材</label>
                  <input
                    type="text"
                    value={item.cabinetConfig.carcassBoard}
                    onChange={(e) =>
                      updateField('cabinetConfig', { ...item.cabinetConfig!, carcassBoard: e.target.value })
                    }
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-200 bg-white text-sm"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">柜门材质</label>
                  <input
                    type="text"
                    value={item.cabinetConfig.doorMaterial}
                    onChange={(e) =>
                      updateField('cabinetConfig', { ...item.cabinetConfig!, doorMaterial: e.target.value })
                    }
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-200 bg-white text-sm"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">背板 / 封边工艺</label>
                  <input
                    type="text"
                    value={item.cabinetConfig.edgeBanding}
                    onChange={(e) =>
                      updateField('cabinetConfig', { ...item.cabinetConfig!, edgeBanding: e.target.value })
                    }
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-200 bg-white text-sm"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">五金品牌</label>
                  <input
                    type="text"
                    value={item.cabinetConfig.hardwareBrand}
                    onChange={(e) =>
                      updateField('cabinetConfig', { ...item.cabinetConfig!, hardwareBrand: e.target.value })
                    }
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-200 bg-white text-sm"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">特殊工艺说明</label>
                  <input
                    type="text"
                    value={item.cabinetConfig.specialProcessingNote}
                    onChange={(e) =>
                      updateField('cabinetConfig', {
                        ...item.cabinetConfig!,
                        specialProcessingNote: e.target.value,
                      })
                    }
                    placeholder="如：一门到顶/见光板"
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-200 bg-white text-sm"
                  />
                </div>
              </div>

              {/* Countertop */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-amber-100">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">台面材质（选填）</label>
                  <input
                    type="text"
                    value={item.cabinetConfig.countertopMaterial}
                    onChange={(e) =>
                      updateField('cabinetConfig', {
                        ...item.cabinetConfig!,
                        countertopMaterial: e.target.value,
                      })
                    }
                    placeholder="20mm石英石台面"
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-200 bg-white text-sm"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">台面延米 (m)</label>
                  <input
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="0.1"
                    value={item.cabinetConfig.countertopLengthM}
                    onChange={(e) =>
                      updateField('cabinetConfig', {
                        ...item.cabinetConfig!,
                        countertopLengthM: Number(e.target.value),
                      })
                    }
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-200 bg-white text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-blue-700 mb-1">台面售价(元/m)</label>
                  <input
                    type="number"
                    inputMode="decimal"
                    min="0"
                    value={item.cabinetConfig.countertopSalePrice}
                    onChange={(e) =>
                      updateField('cabinetConfig', {
                        ...item.cabinetConfig!,
                        countertopSalePrice: Number(e.target.value),
                      })
                    }
                    className="w-full px-2.5 py-2 rounded-lg border border-blue-200 bg-white text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-emerald-700 mb-1">台面成本(元/m)</label>
                  <input
                    type="number"
                    inputMode="decimal"
                    min="0"
                    value={item.cabinetConfig.countertopCostPrice}
                    onChange={(e) =>
                      updateField('cabinetConfig', {
                        ...item.cabinetConfig!,
                        countertopCostPrice: Number(e.target.value),
                      })
                    }
                    className="w-full px-2.5 py-2 rounded-lg border border-emerald-200 bg-white text-sm tabular-nums"
                  />
                </div>
              </div>

              {/* Cabinet Upgrades (Drawer, Basket, LED, Handles) */}
              <div className="space-y-2 pt-2 border-t border-amber-100">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-700">功能升级项（抽屉 / 拉篮 / 灯带 / 拉手 / 铰链）</span>
                  <div className="flex items-center gap-2">
                    <select
                      defaultValue=""
                      onChange={(e) => {
                        const acc = accessories.find((a) => a.id === e.target.value);
                        if (!acc) return;
                        updateField('cabinetConfig', {
                          ...item.cabinetConfig!,
                          upgrades: [
                            ...item.cabinetConfig!.upgrades,
                            {
                              id: generateId('cu'),
                              name: acc.name,
                              category: acc.category,
                              unit: acc.unit,
                              quantity: 1,
                              costPrice: acc.costPrice,
                              salePrice: acc.salePrice,
                              isUpgrade: true,
                            },
                          ],
                        });
                        e.target.value = '';
                      }}
                      className="px-2 py-1 rounded-lg border border-amber-200 bg-white text-xs"
                    >
                      <option value="">+ 从配件库选升级件</option>
                      {accessories.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name} (¥{a.salePrice}/{a.unit})
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() =>
                        updateField('cabinetConfig', {
                          ...item.cabinetConfig!,
                          upgrades: [
                            ...item.cabinetConfig!.upgrades,
                            {
                              id: generateId('cu'),
                              name: '加配阻尼抽屉',
                              category: '抽屉',
                              unit: '件',
                              quantity: 1,
                              costPrice: 140,
                              salePrice: 300,
                              isUpgrade: true,
                            },
                          ],
                        })
                      }
                      className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-xs font-medium cursor-pointer"
                    >
                      + 新增项
                    </button>
                  </div>
                </div>
                {item.cabinetConfig.upgrades.map((u, uIdx) => (
                  <div
                    key={u.id}
                    className="grid grid-cols-12 gap-2 items-center bg-white p-2 rounded-lg border border-slate-200/80 text-xs"
                  >
                    <input
                      type="text"
                      value={u.name}
                      onChange={(e) => {
                        const list = [...item.cabinetConfig!.upgrades];
                        list[uIdx] = { ...u, name: e.target.value };
                        updateField('cabinetConfig', { ...item.cabinetConfig!, upgrades: list });
                      }}
                      className="col-span-3 px-2 py-1.5 rounded border border-slate-200"
                    />
                    <input
                      type="number"
                      inputMode="decimal"
                      min="0"
                      value={u.quantity}
                      onChange={(e) => {
                        const list = [...item.cabinetConfig!.upgrades];
                        list[uIdx] = { ...u, quantity: Number(e.target.value) };
                        updateField('cabinetConfig', { ...item.cabinetConfig!, upgrades: list });
                      }}
                      className="col-span-2 px-2 py-1.5 rounded border border-slate-200 tabular-nums"
                    />
                    <input
                      type="number"
                      inputMode="decimal"
                      min="0"
                      value={u.salePrice}
                      title="售价"
                      onChange={(e) => {
                        const list = [...item.cabinetConfig!.upgrades];
                        list[uIdx] = { ...u, salePrice: Number(e.target.value) };
                        updateField('cabinetConfig', { ...item.cabinetConfig!, upgrades: list });
                      }}
                      className="col-span-2 px-2 py-1.5 rounded border border-blue-200 tabular-nums"
                    />
                    <input
                      type="number"
                      inputMode="decimal"
                      min="0"
                      value={u.costPrice}
                      title="成本"
                      onChange={(e) => {
                        const list = [...item.cabinetConfig!.upgrades];
                        list[uIdx] = { ...u, costPrice: Number(e.target.value) };
                        updateField('cabinetConfig', { ...item.cabinetConfig!, upgrades: list });
                      }}
                      className="col-span-2 px-2 py-1.5 rounded border border-emerald-200 tabular-nums"
                    />
                    <label className="col-span-2 inline-flex items-center gap-1 text-[11px] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={u.isUpgrade}
                        onChange={(e) => {
                          const list = [...item.cabinetConfig!.upgrades];
                          list[uIdx] = { ...u, isUpgrade: e.target.checked };
                          updateField('cabinetConfig', { ...item.cabinetConfig!, upgrades: list });
                        }}
                      />
                      另收费
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        const list = item.cabinetConfig!.upgrades.filter((_, i) => i !== uIdx);
                        updateField('cabinetConfig', { ...item.cabinetConfig!, upgrades: list });
                      }}
                      className="col-span-1 flex justify-center text-slate-400 hover:text-rose-600 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* GENERIC ACCESSORIES FOR NON-SPECIALIST OR EXTRA ACCESSORIES */}
          {!isDoorWindow && !isCabinet && (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-700">材料说明与附加配件</span>
                <button
                  type="button"
                  onClick={() =>
                    updateField('accessories', [
                      ...item.accessories,
                      {
                        id: generateId('acc'),
                        name: '配套五金配件',
                        unit: '套',
                        quantity: 1,
                        costPrice: 40,
                        salePrice: 90,
                        pricingBasis: 'per_item',
                      },
                    ])
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-medium text-slate-700 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> 添加配件
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  value={item.materialSnapshotName}
                  onChange={(e) => updateField('materialSnapshotName', e.target.value)}
                  placeholder="材质/品牌说明"
                  className="px-3 py-2 rounded-lg border border-slate-200 text-sm"
                />
                <input
                  type="text"
                  value={item.materialSnapshotSpec}
                  onChange={(e) => updateField('materialSnapshotSpec', e.target.value)}
                  placeholder="规格/颜色/工艺说明"
                  className="px-3 py-2 rounded-lg border border-slate-200 text-sm"
                />
              </div>
              {item.accessories.map((acc, aIdx) => (
                <div key={acc.id} className="grid grid-cols-12 gap-2 items-center bg-slate-50 p-2 rounded-lg text-xs">
                  <input
                    type="text"
                    value={acc.name}
                    onChange={(e) => {
                      const list = [...item.accessories];
                      list[aIdx] = { ...acc, name: e.target.value };
                      updateField('accessories', list);
                    }}
                    className="col-span-4 px-2 py-1.5 rounded border border-slate-200 bg-white"
                  />
                  <input
                    type="number"
                    inputMode="decimal"
                    min="0"
                    value={acc.quantity}
                    onChange={(e) => {
                      const list = [...item.accessories];
                      list[aIdx] = { ...acc, quantity: Number(e.target.value) };
                      updateField('accessories', list);
                    }}
                    className="col-span-2 px-2 py-1.5 rounded border border-slate-200 bg-white tabular-nums"
                  />
                  <input
                    type="number"
                    inputMode="decimal"
                    min="0"
                    value={acc.salePrice}
                    title="售价"
                    onChange={(e) => {
                      const list = [...item.accessories];
                      list[aIdx] = { ...acc, salePrice: Number(e.target.value) };
                      updateField('accessories', list);
                    }}
                    className="col-span-2 px-2 py-1.5 rounded border border-blue-200 bg-white tabular-nums"
                  />
                  <input
                    type="number"
                    inputMode="decimal"
                    min="0"
                    value={acc.costPrice}
                    title="成本"
                    onChange={(e) => {
                      const list = [...item.accessories];
                      list[aIdx] = { ...acc, costPrice: Number(e.target.value) };
                      updateField('accessories', list);
                    }}
                    className="col-span-2 px-2 py-1.5 rounded border border-emerald-200 bg-white tabular-nums"
                  />
                  <button
                    type="button"
                    onClick={() => updateField('accessories', item.accessories.filter((_, i) => i !== aIdx))}
                    className="col-span-2 flex justify-center text-slate-400 hover:text-rose-600 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* SPECIAL COMMERCIAL RULES (Collapsible Accordion) */}
          <div className="border border-slate-200 rounded-xl overflow-hidden">
            <button
              type="button"
              onClick={() => setShowRules((v) => !v)}
              className="w-full px-3.5 py-2.5 bg-slate-50 hover:bg-slate-100/80 flex items-center justify-between text-xs font-semibold text-slate-700 cursor-pointer"
            >
              <span className="flex items-center gap-1.5">
                <Settings2 className="w-3.5 h-3.5 text-blue-600" />
                计价规则（最低面积 {item.pricingRule.minBillingArea}㎡ · 进位 {item.pricingRule.areaRoundingStep || '无'} · 损耗 {item.pricingRule.wasteRate}% · 加工费）
              </span>
              {showRules ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
            {showRules && (
              <div className="p-3.5 grid grid-cols-2 sm:grid-cols-4 gap-3 bg-white text-xs">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">单件最低计价面积(㎡)</label>
                  <input
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="0.1"
                    value={item.pricingRule.minBillingArea}
                    onChange={(e) => updateRule('minBillingArea', Number(e.target.value))}
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-200 tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">面积进位规则</label>
                  <select
                    value={item.pricingRule.areaRoundingStep}
                    onChange={(e) => updateRule('areaRoundingStep', Number(e.target.value) as AreaRoundingStep)}
                    className="w-full px-2 py-2 rounded-lg border border-slate-200 bg-white"
                  >
                    <option value={0}>不进位</option>
                    <option value={0.01}>0.01㎡ 进位</option>
                    <option value={0.05}>0.05㎡ 进位</option>
                    <option value={0.1}>0.1㎡ 进位</option>
                    <option value={0.5}>0.5㎡ 进位</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">单件最低消费(元)</label>
                  <input
                    type="number"
                    inputMode="decimal"
                    min="0"
                    value={item.pricingRule.minChargePerItem}
                    onChange={(e) => updateRule('minChargePerItem', Number(e.target.value))}
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-200 tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">损耗作用范围</label>
                  <select
                    value={item.pricingRule.wasteScope}
                    onChange={(e) => updateRule('wasteScope', e.target.value as WasteScope)}
                    className="w-full px-2 py-2 rounded-lg border border-slate-200 bg-white"
                  >
                    <option value="material_only">仅计入材料成本（不加客户价）</option>
                    <option value="material_and_sale">同时计入材料成本与客户损耗费</option>
                    <option value="none">不计算损耗</option>
                  </select>
                </div>
                <div className="col-span-2">
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    损耗率 (%) — 预计损耗面积 {formatArea(calc.wasteArea)}㎡ / 总用料 {formatArea(calc.materialUsageArea)}㎡
                  </label>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {WASTE_PRESETS.map((wp) => (
                      <button
                        key={wp}
                        type="button"
                        onClick={() => updateRule('wasteRate', wp)}
                        className={`px-2 py-1 rounded-md border text-xs cursor-pointer ${
                          item.pricingRule.wasteRate === wp
                            ? 'bg-blue-600 text-white border-blue-600'
                            : 'bg-slate-50 border-slate-200 text-slate-700'
                        }`}
                      >
                        {wp}%
                      </button>
                    ))}
                    <input
                      type="number"
                      inputMode="decimal"
                      min="0"
                      max="100"
                      value={item.pricingRule.wasteRate}
                      onChange={(e) => updateRule('wasteRate', Number(e.target.value))}
                      className="w-20 px-2 py-1 rounded-md border border-slate-200 tabular-nums"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">加工费计价方式</label>
                  <select
                    value={item.pricingRule.processingFeeMethod}
                    onChange={(e) => updateRule('processingFeeMethod', e.target.value as ProcessingFeeMethod)}
                    className="w-full px-2 py-2 rounded-lg border border-slate-200 bg-white"
                  >
                    <option value="none">无单独加工费</option>
                    <option value="per_sqm">按平方米 (元/㎡)</option>
                    <option value="per_m">按延米 (元/m)</option>
                    <option value="per_piece">按件 (元/件)</option>
                    <option value="fixed">固定金额 (元)</option>
                  </select>
                </div>
                {item.pricingRule.processingFeeMethod !== 'none' && (
                  <div className="grid grid-cols-2 gap-1.5">
                    <div>
                      <label className="block text-[11px] font-semibold text-blue-700 mb-1">加工售价</label>
                      <input
                        type="number"
                        inputMode="decimal"
                        min="0"
                        value={item.pricingRule.processingFeePrice}
                        onChange={(e) => updateRule('processingFeePrice', Number(e.target.value))}
                        className="w-full px-2 py-2 rounded-lg border border-blue-200 tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-emerald-700 mb-1">加工成本</label>
                      <input
                        type="number"
                        inputMode="decimal"
                        min="0"
                        value={item.pricingRule.processingCostPrice}
                        onChange={(e) => updateRule('processingCostPrice', Number(e.target.value))}
                        className="w-full px-2 py-2 rounded-lg border border-emerald-200 tabular-nums"
                      />
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Notes & Product Thumbnail */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-start">
            <div className="sm:col-span-5">
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                对外说明（将显示在客户报价长图）
              </label>
              <input
                type="text"
                value={item.customerNotes}
                onChange={(e) => updateField('customerNotes', e.target.value)}
                placeholder="如：含防坠绳与儿童安全锁"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
              />
            </div>
            <div className="sm:col-span-4">
              <label className="block text-[11px] font-semibold text-amber-700 mb-1">
                内部备注（仅销售可见，绝不导出）
              </label>
              <input
                type="text"
                value={item.internalNotes}
                onChange={(e) => updateField('internalNotes', e.target.value)}
                placeholder="如：需核实电梯吊装高度"
                className="w-full px-3 py-2 rounded-lg border border-amber-200 bg-amber-50/40 text-sm"
              />
            </div>
            <div className="sm:col-span-3">
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">产品示意图（选填）</label>
              <div className="flex items-center gap-2">
                {item.productImageDataUrl ? (
                  <div className="relative w-10 h-10 rounded-lg overflow-hidden border border-slate-200 shrink-0">
                    <img src={item.productImageDataUrl} alt="产品图" className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={() => updateField('productImageDataUrl', undefined)}
                      className="absolute top-0 right-0 bg-slate-900/70 text-white p-0.5 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ) : null}
                <label className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg border border-dashed border-slate-300 hover:border-blue-500 text-xs text-slate-600 cursor-pointer">
                  <ImagePlus className="w-3.5 h-3.5" />
                  <span>{item.productImageDataUrl ? '更换' : '上传图片'}</span>
                  <input type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
                </label>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
