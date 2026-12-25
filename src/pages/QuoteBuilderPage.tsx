import React, { useEffect, useMemo, useState } from 'react';
import {
  Plus,
  Save,
  Image as ImageIcon,
  Zap,
  FileSpreadsheet,
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Calculator,
  GitBranch,
  Trash2,
  EyeOff,
  Layers,
  X,
} from 'lucide-react';
import { createBlankQuoteItem, createQuoteItemFromTemplate, useApp } from '../context/AppContext';
import {
  DiscountType,
  ExtraFee,
  ExtraFeeCalcMode,
  ExtraFeeType,
  INDUSTRY_LABELS,
  IndustryCategory,
  Quote,
  QuoteItem,
  TaxMode,
} from '../types/models';
import { calculateQuote, calculateTargetPriceByMargin } from '../engine/pricingEngine';
import { formatArea, formatMoney, formatPercent } from '../engine/decimal';
import { addDaysToDateStr, getTodayStr } from '../utils/fileHelpers';
import { generateId } from '../db/storage';
import { QuoteItemCard } from '../components/QuoteItemCard';
import { QuickQuotePanel } from '../components/QuickQuotePanel';
import { DEFAULT_PRICING_RULE } from '../data/demoData';

const EXTRA_FEE_PRESETS: Array<{ type: ExtraFeeType; name: string; calcMode: ExtraFeeCalcMode; sale: number; cost: number }> = [
  { type: 'installation', name: '专业安装施工费', calcMode: 'per_sqm', sale: 80, cost: 45 },
  { type: 'shipping', name: '专车物流运输费', calcMode: 'fixed', sale: 400, cost: 250 },
  { type: 'upstairs', name: '高楼上楼搬运费', calcMode: 'fixed', sale: 300, cost: 180 },
  { type: 'measurement', name: '上门精准测量费', calcMode: 'fixed', sale: 200, cost: 100 },
  { type: 'packaging', name: '木架防震包装费', calcMode: 'fixed', sale: 250, cost: 140 },
];

export const QuoteBuilderPage: React.FC = () => {
  const {
    db,
    activeCompany,
    editingQuote,
    setEditingQuote,
    builderInitialMode,
    startNewQuote,
    saveQuote,
    openQuoteInDesigner,
    showToast,
  } = useApp();

  const [mode, setMode] = useState<'full' | 'quick'>(builderInitialMode);
  const [customerExpanded, setCustomerExpanded] = useState(true);
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const [targetMarginInput, setTargetMarginInput] = useState(String(db.settings.targetGrossMargin || 35));
  const [versionModalOpen, setVersionModalOpen] = useState(false);
  const [versionNote, setVersionNote] = useState('');
  const [templatePickerOpen, setTemplatePickerOpen] = useState(false);

  useEffect(() => {
    setMode(builderInitialMode);
  }, [builderInitialMode]);

  useEffect(() => {
    if (!editingQuote) {
      startNewQuote({ mode: builderInitialMode });
    }
  }, [editingQuote, startNewQuote, builderInitialMode]);

  const quote = editingQuote;

  const calc = useMemo(() => {
    if (!quote) return null;
    return calculateQuote(quote, db.settings);
  }, [quote, db.settings]);

  const targetCalc = useMemo(() => {
    if (!calc) return null;
    return calculateTargetPriceByMargin(calc.costBreakdown.totalCost, Number(targetMarginInput));
  }, [calc, targetMarginInput]);

  if (!quote || !calc) {
    return <div className="p-8 text-center text-sm text-slate-500">正在初始化报价工作台...</div>;
  }

  const updateQuote = (updater: (prev: Quote) => Quote) => {
    setEditingQuote((prev) => (prev ? updater(prev) : prev));
  };

  const handleSelectExistingCustomer = (customerId: string) => {
    const c = db.customers.find((x) => x.id === customerId);
    if (!c) return;
    updateQuote((prev) => ({
      ...prev,
      customerId: c.id,
      customerName: c.name,
      customerPhone: c.phone,
      customerWechat: c.wechatId,
      projectName: c.projectName || prev.projectName,
      projectAddress: c.address || prev.projectAddress,
    }));
  };

  const handleAddItemFromIndustry = (industry: IndustryCategory) => {
    updateQuote((prev) => ({
      ...prev,
      primaryIndustry: prev.items.length === 0 ? industry : prev.primaryIndustry,
      items: [...prev.items, createBlankQuoteItem(industry, prev.items.length + 1)],
    }));
  };

  const handleAddItemFromTemplate = (tplId: string) => {
    const tpl = db.templates.find((t) => t.id === tplId);
    if (!tpl) return;
    updateQuote((prev) => ({
      ...prev,
      items: [...prev.items, createQuoteItemFromTemplate(tpl, prev.items.length + 1)],
    }));
    setTemplatePickerOpen(false);
    showToast(`已从模板添加「${tpl.name}」`, 'info');
  };

  const handleUpdateItem = (idx: number, updated: QuoteItem) => {
    updateQuote((prev) => {
      const next = [...prev.items];
      next[idx] = updated;
      return { ...prev, items: next };
    });
  };

  const handleDuplicateItem = (idx: number) => {
    updateQuote((prev) => {
      const orig = prev.items[idx];
      const prefix = orig.code.replace(/[0-9]+$/, '') || 'P';
      const nextCode = `${prefix}${String(prev.items.length + 1).padStart(2, '0')}`;
      const copy: QuoteItem = {
        ...structuredClone(orig),
        id: generateId('qi'),
        code: nextCode,
      };
      if (copy.windowConfig) copy.windowConfig.windowCode = nextCode;
      if (copy.cabinetConfig) copy.cabinetConfig.cabinetCode = nextCode;
      const list = [...prev.items];
      list.splice(idx + 1, 0, copy);
      return { ...prev, items: list };
    });
    showToast('已复制产品配置，直接修改尺寸和数量即可', 'info');
  };

  const handleDeleteItem = (idx: number) => {
    updateQuote((prev) => ({
      ...prev,
      items: prev.items.filter((_, i) => i !== idx),
    }));
  };

  const handleAddExtraFee = (preset?: (typeof EXTRA_FEE_PRESETS)[number]) => {
    const fee: ExtraFee = {
      id: generateId('fee'),
      type: preset?.type || 'custom',
      name: preset?.name || '其他附加费',
      calcMode: preset?.calcMode || 'fixed',
      quantity: 1,
      costAmount: preset?.cost ?? 0,
      saleAmount: preset?.sale ?? 0,
    };
    updateQuote((prev) => ({ ...prev, extraFees: [...prev.extraFees, fee] }));
  };

  const handleSaveAndGenerateImage = async () => {
    const saved = await saveQuote(quote, {
      statusOverride: quote.status === 'draft' ? 'quoted' : quote.status,
    });
    openQuoteInDesigner(saved.id);
  };

  const isExistingSavedQuote = db.quotes.some((q) => q.id === quote.id);

  return (
    <div className="space-y-4">
      {/* Top Mode Switcher & Action Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-bold text-[#0F294A] tracking-tight">
              {mode === 'quick' ? '快速报价模式' : '新建 / 编辑报价单'}
            </h1>
            {mode === 'full' && (
              <span className="font-mono text-xs px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 font-semibold">
                {quote.quoteNo} · V{quote.version}
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            草稿自动本地保存，刷新页面不丢失；修改任意尺寸与配置实时重算
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="inline-flex rounded-xl bg-slate-200/80 p-1 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setMode('full')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                mode === 'full' ? 'bg-white text-[#0F294A] shadow-xs' : 'text-slate-600'
              }`}
            >
              <FileSpreadsheet className="w-3.5 h-3.5" /> 完整专业报价
            </button>
            <button
              type="button"
              onClick={() => setMode('quick')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                mode === 'quick' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600'
              }`}
            >
              <Zap className="w-3.5 h-3.5" /> 微信快速报价
            </button>
          </div>
          {mode === 'full' && (
            <button
              type="button"
              onClick={() => startNewQuote({ mode: 'full' })}
              className="px-3 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              + 空白新单
            </button>
          )}
        </div>
      </div>

      {/* QUICK QUOTE MODE */}
      {mode === 'quick' ? (
        <QuickQuotePanel
          onUpgradeToFullQuote={(data) => {
            const today = getTodayStr();
            const item = createBlankQuoteItem(data.industry, 1);
            item.name = data.productName;
            item.pricingMethod = 'area';
            item.width = data.width;
            item.height = data.height;
            item.quantity = data.quantity;
            item.unitPrice = data.unitPrice;
            item.unitCost = Math.round(data.unitPrice * 0.58);
            item.pricingRule = { ...DEFAULT_PRICING_RULE, unit: data.unit };
            if (data.accessoryFee > 0) {
              item.accessories = [
                {
                  id: generateId('acc'),
                  name: '配套五金与配件',
                  unit: '套',
                  quantity: 1,
                  costPrice: Math.round(data.accessoryFee * 0.55),
                  salePrice: data.accessoryFee,
                  pricingBasis: 'fixed_total',
                },
              ];
            }
            const extraFees: ExtraFee[] = [];
            if (data.installFee > 0) {
              extraFees.push({
                id: generateId('fee'),
                type: 'installation',
                name: '安装费',
                calcMode: 'fixed',
                quantity: 1,
                costAmount: Math.round(data.installFee * 0.6),
                saleAmount: data.installFee,
              });
            }
            if (data.otherFee > 0) {
              extraFees.push({
                id: generateId('fee'),
                type: 'custom',
                name: '其他费用',
                calcMode: 'fixed',
                quantity: 1,
                costAmount: Math.round(data.otherFee * 0.5),
                saleAmount: data.otherFee,
              });
            }
            setEditingQuote({
              ...quote,
              id: generateId('quote'),
              primaryIndustry: data.industry,
              quoteDate: today,
              validityDays: data.validityDays,
              validUntil: addDaysToDateStr(today, data.validityDays),
              items: [item],
              extraFees,
              discount: { type: 'none', value: 0 },
              tax: { mode: 'excluded', rate: 0 },
              versions: [],
              isDemo: false,
            });
            setMode('full');
            showToast('已升级为正式报价单，可继续完善配置并导出高清长图', 'success');
          }}
        />
      ) : (
        /* FULL QUOTE WORKBENCH */
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          {/* LEFT MAIN EDITOR (8 cols on xl) */}
          <div className="xl:col-span-8 space-y-4">
            {/* Validation Errors */}
            {calc.validationErrors.length > 0 && (
              <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 space-y-1">
                <div className="font-bold flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4" /> 输入数据存在异常，请核对：
                </div>
                {calc.validationErrors.map((err, i) => (
                  <div key={i}>• {err}</div>
                ))}
              </div>
            )}

            {/* STEP 1: CUSTOMER & ORDER INFO */}
            <section className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
              <div
                onClick={() => setCustomerExpanded((v) => !v)}
                className="px-4 py-3.5 bg-slate-50/70 flex items-center justify-between cursor-pointer select-none border-b border-slate-100"
              >
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded-md bg-blue-600 text-white text-[11px] font-bold">
                    第一步
                  </span>
                  <h2 className="text-sm font-bold text-slate-900">客户与订单信息（允许留空）</h2>
                  {quote.customerName && (
                    <span className="text-xs text-slate-500 hidden sm:inline">
                      — {quote.customerName} {quote.projectName ? `· ${quote.projectName}` : ''}
                    </span>
                  )}
                </div>
                {customerExpanded ? (
                  <ChevronUp className="w-4 h-4 text-slate-400" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-slate-400" />
                )}
              </div>

              {customerExpanded && (
                <div className="p-4 space-y-3.5">
                  {db.customers.length > 0 && (
                    <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                      <span className="text-xs font-semibold text-slate-600 shrink-0">快速关联已有客户：</span>
                      <select
                        value={quote.customerId || ''}
                        onChange={(e) => handleSelectExistingCustomer(e.target.value)}
                        className="flex-1 px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs"
                      >
                        <option value="">-- 新客户（直接下方输入或留空）--</option>
                        {db.customers.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name} {c.phone ? `(${c.phone})` : ''} {c.projectName ? `· ${c.projectName}` : ''}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">客户名称</label>
                      <input
                        type="text"
                        value={quote.customerName}
                        onChange={(e) => updateQuote((p) => ({ ...p, customerName: e.target.value, customerId: undefined }))}
                        placeholder="选填，如：张先生"
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">联系电话</label>
                      <input
                        type="tel"
                        value={quote.customerPhone}
                        onChange={(e) => updateQuote((p) => ({ ...p, customerPhone: e.target.value }))}
                        placeholder="选填"
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">微信号码</label>
                      <input
                        type="text"
                        value={quote.customerWechat}
                        onChange={(e) => updateQuote((p) => ({ ...p, customerWechat: e.target.value }))}
                        placeholder="选填"
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">项目名称</label>
                      <input
                        type="text"
                        value={quote.projectName}
                        onChange={(e) => updateQuote((p) => ({ ...p, projectName: e.target.value }))}
                        placeholder="如：保利天悦 3栋 1802 全屋封窗"
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">项目地址</label>
                      <input
                        type="text"
                        value={quote.projectAddress}
                        onChange={(e) => updateQuote((p) => ({ ...p, projectAddress: e.target.value }))}
                        placeholder="选填，安装或送货地址"
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">报价单号</label>
                      <input
                        type="text"
                        value={quote.quoteNo}
                        onChange={(e) => updateQuote((p) => ({ ...p, quoteNo: e.target.value }))}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm font-mono bg-slate-50"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">报价日期</label>
                      <input
                        type="date"
                        value={quote.quoteDate}
                        onChange={(e) =>
                          updateQuote((p) => ({
                            ...p,
                            quoteDate: e.target.value,
                            validUntil: addDaysToDateStr(e.target.value, p.validityDays),
                          }))
                        }
                        className="w-full px-2.5 py-2 rounded-lg border border-slate-200 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">有效期 (天)</label>
                      <input
                        type="number"
                        inputMode="numeric"
                        min="1"
                        value={quote.validityDays}
                        onChange={(e) => {
                          const days = Math.max(1, Number(e.target.value) || 15);
                          updateQuote((p) => ({
                            ...p,
                            validityDays: days,
                            validUntil: addDaysToDateStr(p.quoteDate, days),
                          }));
                        }}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">业务员</label>
                      <input
                        type="text"
                        value={quote.salesperson}
                        onChange={(e) => updateQuote((p) => ({ ...p, salesperson: e.target.value }))}
                        placeholder={activeCompany.contactName || '姓名'}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
                      />
                    </div>
                  </div>
                </div>
              )}
            </section>

            {/* STEP 2: MULTI-PRODUCT LIST */}
            <section className="space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded-md bg-blue-600 text-white text-[11px] font-bold">
                    第二步
                  </span>
                  <h2 className="text-sm font-bold text-slate-900">
                    产品明细清单（共 {quote.items.length} 项 / {calc.totalItemCount} 件）
                  </h2>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setTemplatePickerOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-semibold cursor-pointer"
                  >
                    <Layers className="w-3.5 h-3.5" /> 从产品模板添加
                  </button>
                  <select
                    defaultValue=""
                    onChange={(e) => {
                      if (e.target.value) {
                        handleAddItemFromIndustry(e.target.value as IndustryCategory);
                        e.target.value = '';
                      }
                    }}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 cursor-pointer"
                  >
                    <option value="">+ 新增空白产品（按行业）</option>
                    {Object.entries(INDUSTRY_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        + {v}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {quote.items.map((item, idx) => (
                <QuoteItemCard
                  key={item.id}
                  item={item}
                  index={idx}
                  calc={calc.items[idx]}
                  materials={db.materials}
                  accessories={db.accessories}
                  canDelete={quote.items.length > 1}
                  onChange={(updated) => handleUpdateItem(idx, updated)}
                  onDuplicate={() => handleDuplicateItem(idx)}
                  onDelete={() => handleDeleteItem(idx)}
                />
              ))}

              <button
                type="button"
                onClick={() => handleAddItemFromIndustry(quote.primaryIndustry)}
                className="w-full py-3 rounded-xl border-2 border-dashed border-slate-300 hover:border-blue-500 hover:bg-blue-50/30 text-slate-600 hover:text-blue-700 text-sm font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                再添加一项产品（支持多樘门窗 / 多组柜体整单汇总）
              </button>
            </section>

            {/* STEP 3: EXTRA FEES, DISCOUNT, TAX & NOTES */}
            <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-xs space-y-5">
              <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
                <span className="px-2 py-0.5 rounded-md bg-blue-600 text-white text-[11px] font-bold">
                  第三步
                </span>
                <h2 className="text-sm font-bold text-slate-900">附加费用、整单优惠、税费与备注</h2>
              </div>

              {/* Extra Fees */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-700">安装、运输与特殊附加费用</span>
                  <div className="flex flex-wrap gap-1.5">
                    {EXTRA_FEE_PRESETS.map((p) => (
                      <button
                        key={p.type}
                        type="button"
                        onClick={() => handleAddExtraFee(p)}
                        className="px-2 py-1 rounded-md bg-slate-100 hover:bg-blue-50 hover:text-blue-700 text-[11px] font-medium text-slate-700 cursor-pointer"
                      >
                        + {p.name.replace('专业', '').replace('专车', '')}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => handleAddExtraFee()}
                      className="px-2 py-1 rounded-md border border-slate-200 hover:bg-slate-50 text-[11px] font-medium text-slate-700 cursor-pointer"
                    >
                      + 自定义费用
                    </button>
                  </div>
                </div>

                {quote.extraFees.length === 0 ? (
                  <div className="text-xs text-slate-400 py-2">暂无安装或运输等附加费，点击上方按钮一键添加</div>
                ) : (
                  <div className="space-y-2">
                    {quote.extraFees.map((fee, fIdx) => (
                      <div
                        key={fee.id}
                        className="grid grid-cols-12 gap-2 items-center p-2.5 rounded-xl bg-slate-50 border border-slate-200/70 text-xs"
                      >
                        <input
                          type="text"
                          value={fee.name}
                          onChange={(e) => {
                            const next = [...quote.extraFees];
                            next[fIdx] = { ...fee, name: e.target.value };
                            updateQuote((p) => ({ ...p, extraFees: next }));
                          }}
                          className="col-span-12 sm:col-span-4 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white"
                        />
                        <select
                          value={fee.calcMode}
                          onChange={(e) => {
                            const next = [...quote.extraFees];
                            next[fIdx] = { ...fee, calcMode: e.target.value as ExtraFeeCalcMode };
                            updateQuote((p) => ({ ...p, extraFees: next }));
                          }}
                          className="col-span-4 sm:col-span-3 px-2 py-1.5 rounded-lg border border-slate-200 bg-white"
                        >
                          <option value="fixed">固定金额</option>
                          <option value="per_sqm">按㎡计费</option>
                          <option value="per_item">按件计费</option>
                        </select>
                        <div className="col-span-3 sm:col-span-2">
                          <input
                            type="number"
                            inputMode="decimal"
                            min="0"
                            value={fee.saleAmount}
                            placeholder="售价"
                            title="对外收取单价"
                            onChange={(e) => {
                              const next = [...quote.extraFees];
                              next[fIdx] = { ...fee, saleAmount: Number(e.target.value) };
                              updateQuote((p) => ({ ...p, extraFees: next }));
                            }}
                            className="w-full px-2 py-1.5 rounded-lg border border-blue-200 bg-white tabular-nums"
                          />
                        </div>
                        <div className="col-span-3 sm:col-span-2">
                          <input
                            type="number"
                            inputMode="decimal"
                            min="0"
                            value={fee.costAmount}
                            placeholder="成本"
                            title="内部成本单价"
                            onChange={(e) => {
                              const next = [...quote.extraFees];
                              next[fIdx] = { ...fee, costAmount: Number(e.target.value) };
                              updateQuote((p) => ({ ...p, extraFees: next }));
                            }}
                            className="w-full px-2 py-1.5 rounded-lg border border-emerald-200 bg-white tabular-nums"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            updateQuote((p) => ({
                              ...p,
                              extraFees: p.extraFees.filter((_, i) => i !== fIdx),
                            }))
                          }
                          className="col-span-2 sm:col-span-1 flex justify-center text-slate-400 hover:text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Discount & Tax */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-slate-100">
                <div className="space-y-2">
                  <label className="block text-xs font-bold text-slate-700">整单优惠与调价</label>
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={quote.discount.type}
                      onChange={(e) => {
                        const type = e.target.value as DiscountType;
                        updateQuote((p) => ({
                          ...p,
                          discount: {
                            type,
                            value:
                              type === 'discount_rate'
                                ? 95
                                : type === 'manual_override'
                                  ? calc.originalTotal
                                  : 0,
                          },
                        }));
                      }}
                      className="px-2.5 py-2 rounded-lg border border-slate-200 bg-white text-sm"
                    >
                      <option value="none">无优惠</option>
                      <option value="fixed">固定减免 (元)</option>
                      <option value="percent_off">百分比直减 (%)</option>
                      <option value="discount_rate">整单折扣 (如95折)</option>
                      <option value="manual_override">手动指定最终价</option>
                    </select>
                    {quote.discount.type !== 'none' && (
                      <input
                        type="number"
                        inputMode="decimal"
                        min="0"
                        value={quote.discount.value}
                        onChange={(e) =>
                          updateQuote((p) => ({
                            ...p,
                            discount: { ...p.discount, value: Number(e.target.value) },
                          }))
                        }
                        className="px-3 py-2 rounded-lg border border-slate-200 text-sm tabular-nums"
                      />
                    )}
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="block text-xs font-bold text-slate-700">税费设置（防重复计税）</label>
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={quote.tax.mode}
                      onChange={(e) =>
                        updateQuote((p) => ({ ...p, tax: { ...p.tax, mode: e.target.value as TaxMode } }))
                      }
                      className="px-2.5 py-2 rounded-lg border border-slate-200 bg-white text-sm"
                    >
                      <option value="excluded">不含税（外加税点）</option>
                      <option value="included">含税价（反算税额）</option>
                    </select>
                    <div className="relative">
                      <input
                        type="number"
                        inputMode="decimal"
                        min="0"
                        max="100"
                        value={quote.tax.rate}
                        onChange={(e) =>
                          updateQuote((p) => ({ ...p, tax: { ...p.tax, rate: Number(e.target.value) } }))
                        }
                        className="w-full px-3 py-2 pr-8 rounded-lg border border-slate-200 text-sm tabular-nums"
                      />
                      <span className="absolute right-3 top-2.5 text-xs text-slate-400">%</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Order-level Min Area & Notes */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-slate-100">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    客户报价备注（显示在长图报价单）
                  </label>
                  <textarea
                    rows={2}
                    value={quote.customerNotes}
                    onChange={(e) => updateQuote((p) => ({ ...p, customerNotes: e.target.value }))}
                    placeholder="如：包含免费测量与常规送货安装，高空吊装另计"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-amber-700 mb-1">
                    整单内部备注（仅内部留档，绝不向客户展示）
                  </label>
                  <textarea
                    rows={2}
                    value={quote.internalNotes}
                    onChange={(e) => updateQuote((p) => ({ ...p, internalNotes: e.target.value }))}
                    placeholder="如：客户底线预算 2.5 万，已预留谈判空间"
                    className="w-full px-3 py-2 rounded-lg border border-amber-200 bg-amber-50/40 text-sm"
                  />
                </div>
              </div>
            </section>

            {/* INTERNAL COST & PROFIT ANALYSIS PANEL (Strictly internal) */}
            <section className="bg-white border border-emerald-200/80 rounded-2xl p-4 sm:p-5 shadow-xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-emerald-100">
                <div className="flex items-center gap-2">
                  <EyeOff className="w-4 h-4 text-emerald-700" />
                  <h2 className="text-sm font-bold text-emerald-950">内部成本与利润核算</h2>
                  <span className="text-[11px] px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-semibold">
                    仅销售内部可见 · 绝不导出给客户
                  </span>
                </div>
              </div>

              {/* Profit Alerts */}
              {calc.profitAlerts.length > 0 && (
                <div className="space-y-1.5">
                  {calc.profitAlerts.map((al, i) => (
                    <div
                      key={i}
                      className={`p-3 rounded-xl text-xs font-medium flex items-center gap-2 ${
                        al.level === 'danger'
                          ? 'bg-rose-50 border border-rose-200 text-rose-800'
                          : 'bg-amber-50 border border-amber-200 text-amber-800'
                      }`}
                    >
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      <span>{al.message}</span>
                    </div>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70">
                  <div className="text-[11px] text-slate-500">内部总成本</div>
                  <div className="text-base font-bold text-slate-900 tabular-nums mt-0.5">
                    {formatMoney(calc.costBreakdown.totalCost)}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200/70">
                  <div className="text-[11px] text-emerald-700">预计毛利润</div>
                  <div
                    className={`text-base font-bold tabular-nums mt-0.5 ${
                      calc.grossProfit >= 0 ? 'text-emerald-700' : 'text-rose-600'
                    }`}
                  >
                    {formatMoney(calc.grossProfit)}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70">
                  <div className="text-[11px] text-slate-500">毛利率 (毛利÷收入)</div>
                  <div className="text-base font-bold text-[#0F294A] tabular-nums mt-0.5">
                    {formatPercent(calc.grossMarginRate)}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70">
                  <div className="text-[11px] text-slate-500">成本加价率 (毛利÷成本)</div>
                  <div className="text-base font-bold text-blue-700 tabular-nums mt-0.5">
                    {formatPercent(calc.markupRate)}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">额外内部人工成本(元)</label>
                  <input
                    type="number"
                    inputMode="decimal"
                    min="0"
                    value={quote.internalCosts.laborCost}
                    onChange={(e) =>
                      updateQuote((p) => ({
                        ...p,
                        internalCosts: { ...p.internalCosts, laborCost: Number(e.target.value) },
                      }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">其他隐性内部成本(元)</label>
                  <input
                    type="number"
                    inputMode="decimal"
                    min="0"
                    value={quote.internalCosts.otherCost}
                    onChange={(e) =>
                      updateQuote((p) => ({
                        ...p,
                        internalCosts: { ...p.internalCosts, otherCost: Number(e.target.value) },
                      }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm tabular-nums"
                  />
                </div>
              </div>

              {/* Target Margin Reverse Calculator */}
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Calculator className="w-4 h-4 text-blue-600 shrink-0" />
                  <div className="text-xs">
                    <div className="font-bold text-slate-800">目标毛利率反推建议报价</div>
                    <div className="text-slate-500">公式：总成本 ÷ (1 - 目标毛利率)</div>
                  </div>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <div className="relative w-24">
                    <input
                      type="number"
                      inputMode="decimal"
                      min="1"
                      max="99"
                      value={targetMarginInput}
                      onChange={(e) => setTargetMarginInput(e.target.value)}
                      className="w-full px-2.5 py-1.5 pr-6 rounded-lg border border-slate-200 bg-white text-sm tabular-nums"
                    />
                    <span className="absolute right-2.5 top-2 text-xs text-slate-400">%</span>
                  </div>
                  {targetCalc?.ok ? (
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-blue-700 tabular-nums">
                        建议价：{formatMoney(targetCalc.suggestedPrice)}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          updateQuote((p) => ({
                            ...p,
                            discount: { type: 'manual_override', value: targetCalc.suggestedPrice },
                          }))
                        }
                        className="px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
                      >
                        一键套用
                      </button>
                    </div>
                  ) : (
                    <span className="text-xs text-rose-600">{targetCalc?.error}</span>
                  )}
                </div>
              </div>
            </section>
          </div>

          {/* RIGHT STICKY REAL-TIME BREAKDOWN PANEL (Desktop) */}
          <aside className="hidden xl:block xl:col-span-4 sticky top-6 space-y-3">
            <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
              <div className="p-4 bg-[#0F294A] text-white">
                <div className="text-xs text-blue-200">实时最终报价总额</div>
                <div className="text-3xl font-extrabold tabular-nums tracking-tight mt-1">
                  {formatMoney(calc.finalQuoteTotal)}
                </div>
                <div className="mt-2 flex items-center justify-between text-xs text-blue-100/90">
                  <span>共 {quote.items.length} 项 / {calc.totalItemCount} 件</span>
                  <span>
                    计费 {formatArea(calc.billingTotalArea)}㎡
                    {Math.abs(calc.billingTotalArea - calc.actualTotalArea) > 0.005 &&
                      ` (实 ${formatArea(calc.actualTotalArea)}㎡)`}
                  </span>
                </div>
              </div>

              <div className="p-4 space-y-2.5 text-sm">
                <div className="flex justify-between text-slate-600">
                  <span>主材费用</span>
                  <span className="font-semibold text-slate-900 tabular-nums">
                    {formatMoney(calc.materialSaleTotal)}
                  </span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>配件及升级费用</span>
                  <span className="font-semibold text-slate-900 tabular-nums">
                    {formatMoney(calc.accessorySaleTotal)}
                  </span>
                </div>
                {calc.wasteSaleTotal > 0 && (
                  <div className="flex justify-between text-slate-600">
                    <span>材料损耗费</span>
                    <span className="font-semibold text-slate-900 tabular-nums">
                      {formatMoney(calc.wasteSaleTotal)}
                    </span>
                  </div>
                )}
                {calc.processingSaleTotal > 0 && (
                  <div className="flex justify-between text-slate-600">
                    <span>加工费用</span>
                    <span className="font-semibold text-slate-900 tabular-nums">
                      {formatMoney(calc.processingSaleTotal)}
                    </span>
                  </div>
                )}
                {calc.installationSale > 0 && (
                  <div className="flex justify-between text-slate-600">
                    <span>安装费用</span>
                    <span className="font-semibold text-slate-900 tabular-nums">
                      {formatMoney(calc.installationSale)}
                    </span>
                  </div>
                )}
                {calc.shippingSale > 0 && (
                  <div className="flex justify-between text-slate-600">
                    <span>运输费用</span>
                    <span className="font-semibold text-slate-900 tabular-nums">
                      {formatMoney(calc.shippingSale)}
                    </span>
                  </div>
                )}
                {calc.otherFeesSale > 0 && (
                  <div className="flex justify-between text-slate-600">
                    <span>其他附加费</span>
                    <span className="font-semibold text-slate-900 tabular-nums">
                      {formatMoney(calc.otherFeesSale)}
                    </span>
                  </div>
                )}
                {calc.discountAmount !== 0 && (
                  <div className="flex justify-between text-emerald-700 font-medium">
                    <span>整单优惠 / 调价</span>
                    <span className="tabular-nums">
                      {calc.discountAmount > 0 ? '-' : '+'}
                      {formatMoney(Math.abs(calc.discountAmount))}
                    </span>
                  </div>
                )}
                {calc.taxAmount > 0 && (
                  <div className="flex justify-between text-slate-600">
                    <span>税费 ({quote.tax.rate}%)</span>
                    <span className="font-semibold text-slate-900 tabular-nums">
                      {formatMoney(calc.taxAmount)}
                    </span>
                  </div>
                )}

                <div className="pt-2.5 border-t border-slate-100 flex justify-between text-xs">
                  <span className="text-emerald-700 font-medium">内部预计毛利 ({formatPercent(calc.grossMarginRate)})</span>
                  <span className="font-bold text-emerald-700 tabular-nums">{formatMoney(calc.grossProfit)}</span>
                </div>
              </div>

              <div className="p-4 pt-0 space-y-2">
                <button
                  type="button"
                  onClick={handleSaveAndGenerateImage}
                  className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold flex items-center justify-center gap-2 shadow-xs cursor-pointer"
                >
                  <ImageIcon className="w-4 h-4" />
                  保存并生成高清报价长图
                </button>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => saveQuote(quote)}
                    className="py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" /> 保存报价单
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (isExistingSavedQuote) {
                        setVersionNote(`第 ${quote.version + 1} 版改价方案`);
                        setVersionModalOpen(true);
                      } else {
                        saveQuote(quote, { statusOverride: 'draft' });
                      }
                    }}
                    className="py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#0F294A] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <GitBranch className="w-3.5 h-3.5" />
                    {isExistingSavedQuote ? '存为新版本' : '存为草稿'}
                  </button>
                </div>
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* MOBILE STICKY BOTTOM TOTAL BAR (above bottom nav) */}
      {mode === 'full' && (
        <div
          className="xl:hidden fixed inset-x-0 z-20 bg-white border-t border-slate-200 shadow-lg px-4 py-2.5 flex items-center justify-between gap-3"
          style={{ bottom: 'calc(3.75rem + env(safe-area-inset-bottom, 0px))' }}
        >
          <button
            type="button"
            onClick={() => setMobileSheetOpen(true)}
            className="text-left min-w-0"
          >
            <div className="text-[11px] text-slate-500 flex items-center gap-1">
              <span>最终报价</span>
              <span className="text-blue-600 font-semibold">明细 ▲</span>
            </div>
            <div className="text-lg font-extrabold text-[#0F294A] tabular-nums leading-tight">
              {formatMoney(calc.finalQuoteTotal)}
            </div>
          </button>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => saveQuote(quote)}
              className="px-3 py-2.5 rounded-xl bg-slate-100 text-slate-800 text-xs font-bold"
            >
              保存
            </button>
            <button
              type="button"
              onClick={handleSaveAndGenerateImage}
              className="px-4 py-2.5 rounded-xl bg-blue-600 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs"
            >
              <ImageIcon className="w-4 h-4" />
              生成长图
            </button>
          </div>
        </div>
      )}

      {/* MOBILE EXPANDABLE BREAKDOWN SHEET */}
      {mobileSheetOpen && (
        <div
          className="xl:hidden fixed inset-0 z-40 bg-slate-900/50 flex items-end"
          onClick={() => setMobileSheetOpen(false)}
        >
          <div
            className="w-full bg-white rounded-t-2xl p-5 pb-safe space-y-3 max-h-[80vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <h3 className="text-base font-bold text-slate-900">实时报价明细</h3>
              <button type="button" onClick={() => setMobileSheetOpen(false)} className="p-1 text-slate-400">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-2 text-sm">
              <div className="flex justify-between"><span className="text-slate-500">产品数量 / 计费面积</span><span className="font-semibold tabular-nums">{calc.totalItemCount} 件 / {formatArea(calc.billingTotalArea)}㎡</span></div>
              <div className="flex justify-between"><span className="text-slate-500">主材费用</span><span className="font-semibold tabular-nums">{formatMoney(calc.materialSaleTotal)}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">配件与升级</span><span className="font-semibold tabular-nums">{formatMoney(calc.accessorySaleTotal)}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">损耗 / 加工费</span><span className="font-semibold tabular-nums">{formatMoney(calc.wasteSaleTotal + calc.processingSaleTotal)}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">安装 / 运输 / 其他</span><span className="font-semibold tabular-nums">{formatMoney(calc.extraFeesTotal)}</span></div>
              {calc.discountAmount !== 0 && (
                <div className="flex justify-between text-emerald-700"><span>整单优惠</span><span className="font-semibold tabular-nums">-{formatMoney(calc.discountAmount)}</span></div>
              )}
              {calc.taxAmount > 0 && (
                <div className="flex justify-between"><span className="text-slate-500">税费 ({quote.tax.rate}%)</span><span className="font-semibold tabular-nums">{formatMoney(calc.taxAmount)}</span></div>
              )}
              <div className="pt-2 border-t border-slate-200 flex justify-between text-base font-bold text-[#0F294A]">
                <span>最终报价总额</span>
                <span className="tabular-nums">{formatMoney(calc.finalQuoteTotal)}</span>
              </div>
              <div className="flex justify-between text-xs text-emerald-700 bg-emerald-50 p-2.5 rounded-lg">
                <span>内部预计毛利（不显示给客户）</span>
                <span className="font-bold tabular-nums">{formatMoney(calc.grossProfit)} ({formatPercent(calc.grossMarginRate)})</span>
              </div>
            </div>
            {isExistingSavedQuote && (
              <button
                type="button"
                onClick={() => {
                  setMobileSheetOpen(false);
                  setVersionNote(`第 ${quote.version + 1} 版改价方案`);
                  setVersionModalOpen(true);
                }}
                className="w-full py-2.5 rounded-xl bg-slate-100 text-[#0F294A] text-sm font-semibold"
              >
                保存为新版本（保留 V{quote.version} 历史）
              </button>
            )}
          </div>
        </div>
      )}

      {/* TEMPLATE PICKER MODAL */}
      {templatePickerOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          onClick={() => setTemplatePickerOpen(false)}
        >
          <div
            className="bg-white rounded-2xl max-w-xl w-full max-h-[80vh] overflow-hidden flex flex-col shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">选择产品模板快速添加</h3>
              <button type="button" onClick={() => setTemplatePickerOpen(false)} className="p-1 text-slate-400 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 overflow-y-auto space-y-2.5">
              {db.templates.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => handleAddItemFromTemplate(tpl.id)}
                  className="w-full p-3.5 rounded-xl border border-slate-200 hover:border-blue-500 hover:bg-blue-50/40 text-left transition-colors cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-sm text-slate-900">{tpl.name}</span>
                    <span className="text-xs font-bold text-blue-700 tabular-nums">
                      参考价 ¥{tpl.defaultUnitPrice}
                    </span>
                  </div>
                  <div className="text-xs text-slate-500 mt-1">{tpl.materialSpecSummary || tpl.notes}</div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* SAVE AS NEW VERSION MODAL */}
      {versionModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          onClick={() => setVersionModalOpen(false)}
        >
          <div
            className="bg-white rounded-2xl max-w-md w-full p-5 space-y-4 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <h3 className="text-base font-bold text-slate-900">保存为新报价版本（V{quote.version + 1}）</h3>
              <p className="text-xs text-slate-500 mt-1">
                旧版本 V{quote.version} 的尺寸、价格与毛利快照将被完整保留，可在报价记录中随时对比。
              </p>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">版本变更说明</label>
              <input
                type="text"
                value={versionNote}
                onChange={(e) => setVersionNote(e.target.value)}
                placeholder="例如：主卧改Low-E玻璃并给予95折"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setVersionModalOpen(false)}
                className="px-4 py-2 rounded-lg bg-slate-100 text-slate-700 text-xs font-semibold cursor-pointer"
              >
                取消
              </button>
              <button
                type="button"
                onClick={async () => {
                  await saveQuote(quote, { asNewVersion: true, versionNote });
                  setVersionModalOpen(false);
                }}
                className="px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold cursor-pointer"
              >
                确认保存 V{quote.version + 1}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
