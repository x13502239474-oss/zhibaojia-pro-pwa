import React, { useMemo, useState } from 'react';
import { Plus, Star, Copy, Trash2, Edit3, ArrowRight, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  INDUSTRY_LABELS,
  IndustryCategory,
  PRICING_METHOD_LABELS,
  PricingMethod,
  ProductTemplate,
} from '../types/models';
import { DEFAULT_PRICING_RULE } from '../data/demoData';
import { generateId } from '../db/storage';
import { formatMoney } from '../engine/decimal';

export const TemplatesPage: React.FC = () => {
  const { db, startNewQuote, saveTemplate, deleteTemplate } = useApp();
  const [industryFilter, setIndustryFilter] = useState<string>('all');
  const [favOnly, setFavOnly] = useState(false);
  const [editing, setEditing] = useState<ProductTemplate | null>(null);

  const filtered = useMemo(() => {
    return db.templates.filter((t) => {
      if (industryFilter !== 'all' && t.industry !== industryFilter) return false;
      if (favOnly && !t.isFavorite) return false;
      return true;
    });
  }, [db.templates, industryFilter, favOnly]);

  const openNewTemplate = () => {
    setEditing({
      id: generateId('tpl'),
      name: '',
      industry: 'doors_windows',
      pricingMethod: 'area',
      defaultWidth: 1800,
      defaultHeight: 1500,
      defaultDepth: 0,
      defaultLength: 0,
      defaultQuantity: 1,
      defaultUnitCost: 350,
      defaultUnitPrice: 650,
      pricingRule: { ...DEFAULT_PRICING_RULE },
      materialSpecSummary: '',
      defaultAccessories: [],
      defaultInstallFeePerUnit: 80,
      defaultInstallCostPerUnit: 45,
      notes: '',
      isFavorite: false,
      isDemo: false,
      updatedAt: new Date().toISOString(),
    });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#0F294A] tracking-tight">产品模板库</h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            预置门窗、全屋定制、橱柜、窗帘等行业模板，支持自定义新建与一键套用报价
          </p>
        </div>
        <button
          type="button"
          onClick={openNewTemplate}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold shadow-xs cursor-pointer"
        >
          <Plus className="w-4 h-4" /> 新建产品模板
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setIndustryFilter('all')}
          className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
            industryFilter === 'all' ? 'bg-[#0F294A] text-white' : 'bg-white border border-slate-200 text-slate-600'
          }`}
        >
          全部 ({db.templates.length})
        </button>
        {Object.entries(INDUSTRY_LABELS).map(([k, v]) => (
          <button
            key={k}
            type="button"
            onClick={() => setIndustryFilter(k)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
              industryFilter === k ? 'bg-blue-600 text-white' : 'bg-white border border-slate-200 text-slate-600'
            }`}
          >
            {v}
          </button>
        ))}
        <button
          type="button"
          onClick={() => setFavOnly((v) => !v)}
          className={`ml-auto inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
            favOnly ? 'bg-amber-100 text-amber-800 border border-amber-300' : 'bg-white border border-slate-200 text-slate-600'
          }`}
        >
          <Star className={`w-3.5 h-3.5 ${favOnly ? 'fill-amber-500 text-amber-500' : ''}`} /> 仅看收藏
        </button>
      </div>

      {/* Template Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {filtered.map((tpl) => (
          <div
            key={tpl.id}
            className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs flex flex-col justify-between gap-4 hover:border-blue-300 transition-colors"
          >
            <div className="space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-[11px] px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 font-semibold">
                      {INDUSTRY_LABELS[tpl.industry]}
                    </span>
                    <span className="text-[11px] px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                      {PRICING_METHOD_LABELS[tpl.pricingMethod]}
                    </span>
                    {tpl.isDemo && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-50 text-amber-700">示例</span>
                    )}
                  </div>
                  <h3 className="text-base font-bold text-slate-900 mt-1.5">{tpl.name}</h3>
                </div>
                <button
                  type="button"
                  onClick={() => saveTemplate({ ...tpl, isFavorite: !tpl.isFavorite })}
                  className="p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer"
                >
                  <Star className={`w-4 h-4 ${tpl.isFavorite ? 'fill-amber-400 text-amber-400' : 'text-slate-300'}`} />
                </button>
              </div>
              <p className="text-xs text-slate-500 line-clamp-2">{tpl.materialSpecSummary || tpl.notes || '标准非标定制模板'}</p>
              <div className="grid grid-cols-2 gap-2 pt-1 text-xs">
                <div className="p-2 rounded-lg bg-slate-50">
                  <span className="text-slate-400">对外参考价</span>
                  <div className="font-bold text-[#0F294A] tabular-nums mt-0.5">{formatMoney(tpl.defaultUnitPrice)}</div>
                </div>
                <div className="p-2 rounded-lg bg-emerald-50/60">
                  <span className="text-emerald-700/80">内部参考成本</span>
                  <div className="font-bold text-emerald-800 tabular-nums mt-0.5">{formatMoney(tpl.defaultUnitCost)}</div>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  title="编辑模板"
                  onClick={() => setEditing(structuredClone(tpl))}
                  className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 cursor-pointer"
                >
                  <Edit3 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  title="复制模板"
                  onClick={() =>
                    saveTemplate({
                      ...structuredClone(tpl),
                      id: generateId('tpl'),
                      name: `${tpl.name} (副本)`,
                      isDemo: false,
                    })
                  }
                  className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 cursor-pointer"
                >
                  <Copy className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  title="删除模板"
                  onClick={() => deleteTemplate(tpl.id)}
                  className="p-2 rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
              <button
                type="button"
                onClick={() => startNewQuote({ template: tpl })}
                className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer"
              >
                用此模板报价 <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Create / Edit Template Modal */}
      {editing && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          onClick={() => setEditing(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-lg w-full p-5 space-y-4 max-h-[85vh] overflow-y-auto shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <h3 className="text-base font-bold text-slate-900">编辑产品模板</h3>
              <button type="button" onClick={() => setEditing(null)} className="p-1 text-slate-400 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-sm">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">模板名称 *</label>
                <input
                  type="text"
                  value={editing.name}
                  onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                  placeholder="例如：108断桥铝系统窗"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">所属行业</label>
                  <select
                    value={editing.industry}
                    onChange={(e) => setEditing({ ...editing, industry: e.target.value as IndustryCategory })}
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-200 bg-white"
                  >
                    {Object.entries(INDUSTRY_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">计价方式</label>
                  <select
                    value={editing.pricingMethod}
                    onChange={(e) => setEditing({ ...editing, pricingMethod: e.target.value as PricingMethod })}
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-200 bg-white"
                  >
                    {Object.entries(PRICING_METHOD_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">默认宽(mm)</label>
                  <input
                    type="number"
                    inputMode="decimal"
                    value={editing.defaultWidth}
                    onChange={(e) => setEditing({ ...editing, defaultWidth: Number(e.target.value) })}
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-200 tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">默认高(mm)</label>
                  <input
                    type="number"
                    inputMode="decimal"
                    value={editing.defaultHeight}
                    onChange={(e) => setEditing({ ...editing, defaultHeight: Number(e.target.value) })}
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-200 tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">默认损耗(%)</label>
                  <input
                    type="number"
                    inputMode="decimal"
                    value={editing.pricingRule.wasteRate}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        pricingRule: { ...editing.pricingRule, wasteRate: Number(e.target.value) },
                      })
                    }
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-200 tabular-nums"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-blue-700 mb-1">默认销售单价(元)</label>
                  <input
                    type="number"
                    inputMode="decimal"
                    value={editing.defaultUnitPrice}
                    onChange={(e) => setEditing({ ...editing, defaultUnitPrice: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-lg border border-blue-200 tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-emerald-700 mb-1">默认采购成本(元)</label>
                  <input
                    type="number"
                    inputMode="decimal"
                    value={editing.defaultUnitCost}
                    onChange={(e) => setEditing({ ...editing, defaultUnitCost: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-lg border border-emerald-200 tabular-nums"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">材质配置摘要</label>
                <input
                  type="text"
                  value={editing.materialSpecSummary}
                  onChange={(e) => setEditing({ ...editing, materialSpecSummary: e.target.value })}
                  placeholder="如：108断桥铝 1.8mm + 双层钢化中空玻璃"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="px-4 py-2 rounded-lg bg-slate-100 text-slate-700 text-xs font-semibold cursor-pointer"
              >
                取消
              </button>
              <button
                type="button"
                disabled={!editing.name.trim()}
                onClick={async () => {
                  await saveTemplate({ ...editing, isDemo: false });
                  setEditing(null);
                }}
                className="px-4 py-2 rounded-lg bg-blue-600 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
              >
                保存模板
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
