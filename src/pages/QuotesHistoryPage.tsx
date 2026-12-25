import React, { useMemo, useState } from 'react';
import {
  Search,
  Copy,
  Image as ImageIcon,
  Trash2,
  Edit3,
  GitBranch,
  Layers,
  X,
  PlusCircle,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  INDUSTRY_LABELS,
  QUOTE_STATUS_LABELS,
  Quote,
  QuoteStatus,
  QuoteVersionSnapshot,
} from '../types/models';
import { calculateQuote } from '../engine/pricingEngine';
import { formatMoney, formatPercent } from '../engine/decimal';
import { generateId } from '../db/storage';

const STATUS_STYLE: Record<QuoteStatus, string> = {
  draft: 'bg-slate-100 text-slate-700',
  quoted: 'bg-blue-50 text-blue-700',
  following: 'bg-amber-50 text-amber-700',
  won: 'bg-emerald-50 text-emerald-700',
  lost: 'bg-rose-50 text-rose-700',
  expired: 'bg-slate-200 text-slate-500',
};

export const QuotesHistoryPage: React.FC = () => {
  const {
    db,
    startNewQuote,
    openQuoteInBuilder,
    openQuoteInDesigner,
    duplicateQuote,
    updateQuoteStatus,
    deleteQuote,
    saveTemplate,
    showToast,
  } = useApp();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [industryFilter, setIndustryFilter] = useState<string>('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [minAmount, setMinAmount] = useState('');
  const [maxAmount, setMaxAmount] = useState('');
  const [versionModalQuote, setVersionModalQuote] = useState<Quote | null>(null);

  const enrichedQuotes = useMemo(() => {
    return db.quotes.map((q) => ({ quote: q, calc: calculateQuote(q, db.settings) }));
  }, [db.quotes, db.settings]);

  const filtered = useMemo(() => {
    const kw = search.trim().toLowerCase();
    const minA = minAmount ? Number(minAmount) : null;
    const maxA = maxAmount ? Number(maxAmount) : null;

    return enrichedQuotes.filter(({ quote: q, calc }) => {
      if (statusFilter !== 'all' && q.status !== statusFilter) return false;
      if (industryFilter !== 'all' && q.primaryIndustry !== industryFilter) return false;
      if (dateFrom && q.quoteDate < dateFrom) return false;
      if (dateTo && q.quoteDate > dateTo) return false;
      if (minA !== null && calc.finalQuoteTotal < minA) return false;
      if (maxA !== null && calc.finalQuoteTotal > maxA) return false;
      if (kw) {
        const hay = `${q.quoteNo} ${q.customerName} ${q.customerPhone} ${q.projectName}`.toLowerCase();
        if (!hay.includes(kw)) return false;
      }
      return true;
    });
  }, [enrichedQuotes, search, statusFilter, industryFilter, dateFrom, dateTo, minAmount, maxAmount]);

  const handleSaveAsTemplate = async (quote: Quote) => {
    const first = quote.items[0];
    if (!first) return;
    await saveTemplate({
      id: generateId('tpl'),
      name: `${first.name}（源自 ${quote.quoteNo}）`,
      industry: first.industry,
      pricingMethod: first.pricingMethod,
      defaultWidth: first.width,
      defaultHeight: first.height,
      defaultDepth: first.depth,
      defaultLength: first.length,
      defaultQuantity: first.quantity,
      defaultUnitCost: first.unitCost,
      defaultUnitPrice: first.unitPrice,
      customFormula: first.customFormula,
      pricingRule: structuredClone(first.pricingRule),
      materialSpecSummary: first.materialSnapshotName,
      windowConfig: first.windowConfig ? structuredClone(first.windowConfig) : undefined,
      cabinetConfig: first.cabinetConfig ? structuredClone(first.cabinetConfig) : undefined,
      defaultAccessories: structuredClone(first.accessories),
      defaultInstallFeePerUnit: 0,
      defaultInstallCostPerUnit: 0,
      notes: `从历史报价单 ${quote.quoteNo} 提取`,
      isFavorite: false,
      isDemo: false,
      updatedAt: new Date().toISOString(),
    });
    showToast('已将该报价首项产品保存为可复用模板', 'success');
  };

  const handleLoadVersion = (quote: Quote, ver: QuoteVersionSnapshot) => {
    openQuoteInBuilder({
      ...structuredClone(quote),
      items: structuredClone(ver.items),
      extraFees: structuredClone(ver.extraFees),
      discount: structuredClone(ver.discount),
      tax: structuredClone(ver.tax),
      internalCosts: structuredClone(ver.internalCosts),
    });
    setVersionModalQuote(null);
    showToast(`已载入 V${ver.versionNumber} 版本配置到编辑器，可修改后另存为新版本`, 'info');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#0F294A] tracking-tight">历史报价记录</h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            支持多维度筛选、状态跟进、多版本金额对比与一键重新导出长图
          </p>
        </div>
        <button
          type="button"
          onClick={() => startNewQuote()}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold cursor-pointer"
        >
          <PlusCircle className="w-4 h-4" /> 新建报价单
        </button>
      </div>

      {/* Filter Bar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="搜客户、项目或单号 BJ-..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-sm"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm"
          >
            <option value="all">全部报价状态</option>
            {Object.entries(QUOTE_STATUS_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
          <select
            value={industryFilter}
            onChange={(e) => setIndustryFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm"
          >
            <option value="all">全部产品行业</option>
            {Object.entries(INDUSTRY_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
          <div className="grid grid-cols-2 gap-2">
            <input
              type="number"
              inputMode="decimal"
              value={minAmount}
              onChange={(e) => setMinAmount(e.target.value)}
              placeholder="最低金额"
              className="px-2.5 py-2 rounded-xl border border-slate-200 text-xs tabular-nums"
            />
            <input
              type="number"
              inputMode="decimal"
              value={maxAmount}
              onChange={(e) => setMaxAmount(e.target.value)}
              placeholder="最高金额"
              className="px-2.5 py-2 rounded-xl border border-slate-200 text-xs tabular-nums"
            />
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
          <span>日期范围：</span>
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="px-2.5 py-1.5 rounded-lg border border-slate-200"
          />
          <span>至</span>
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="px-2.5 py-1.5 rounded-lg border border-slate-200"
          />
          {(search || statusFilter !== 'all' || industryFilter !== 'all' || dateFrom || dateTo || minAmount || maxAmount) && (
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setStatusFilter('all');
                setIndustryFilter('all');
                setDateFrom('');
                setDateTo('');
                setMinAmount('');
                setMaxAmount('');
              }}
              className="text-blue-600 font-semibold hover:underline ml-auto cursor-pointer"
            >
              重置筛选
            </button>
          )}
        </div>
      </div>

      {/* Quotes List */}
      <div className="space-y-3">
        {filtered.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-sm text-slate-500">
            没有符合条件的报价单
          </div>
        ) : (
          filtered.map(({ quote: q, calc }) => (
            <div
              key={q.id}
              className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs hover:border-blue-300 transition-colors space-y-3"
            >
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono text-sm font-bold text-[#0F294A]">{q.quoteNo}</span>
                    <button
                      type="button"
                      onClick={() => setVersionModalQuote(q)}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 text-xs font-semibold hover:bg-indigo-100 cursor-pointer"
                    >
                      <GitBranch className="w-3 h-3" /> V{q.version}（{Math.max(1, q.versions.length)}版）
                    </button>
                    <span className="text-xs px-2 py-0.5 rounded-md bg-slate-100 text-slate-600">
                      {INDUSTRY_LABELS[q.primaryIndustry]}
                    </span>
                    {q.isDemo && (
                      <span className="text-[11px] px-1.5 py-0.5 rounded bg-blue-50 text-blue-600">示例</span>
                    )}
                  </div>
                  <div className="text-sm font-bold text-slate-900">
                    {q.customerName || '未填客户'}
                    {q.projectName ? ` · ${q.projectName}` : ''}
                  </div>
                  <div className="text-xs text-slate-500 flex flex-wrap gap-x-3 gap-y-1">
                    <span>日期：{q.quoteDate}</span>
                    <span>有效期至：{q.validUntil}</span>
                    <span>产品：{q.items.length} 项 / {calc.totalItemCount} 件</span>
                    <span className="text-emerald-700 font-medium">
                      内部毛利：{formatMoney(calc.grossProfit)} ({formatPercent(calc.grossMarginRate)})
                    </span>
                  </div>
                </div>

                <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
                  <div className="text-xl font-extrabold text-[#0F294A] tabular-nums">
                    {formatMoney(calc.finalQuoteTotal)}
                  </div>
                  <select
                    value={q.status}
                    onChange={(e) => updateQuoteStatus(q.id, e.target.value as QuoteStatus)}
                    className={`px-2.5 py-1 rounded-full text-xs font-semibold border-0 cursor-pointer ${STATUS_STYLE[q.status]}`}
                  >
                    {Object.entries(QUOTE_STATUS_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-slate-100">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => openQuoteInBuilder(q)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-700 cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" /> 打开编辑
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const copy = await duplicateQuote(q);
                      openQuoteInBuilder(copy);
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-700 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" /> 复制新单
                  </button>
                  <button
                    type="button"
                    onClick={() => setVersionModalQuote(q)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-700 cursor-pointer"
                  >
                    <GitBranch className="w-3.5 h-3.5" /> 版本对比
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSaveAsTemplate(q)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-700 cursor-pointer"
                  >
                    <Layers className="w-3.5 h-3.5" /> 存为模板
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (window.confirm(`确认删除报价单 ${q.quoteNo} 吗？`)) {
                        deleteQuote(q.id);
                      }
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-rose-600 hover:bg-rose-50 text-xs font-semibold cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> 删除
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => openQuoteInDesigner(q.id)}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer"
                >
                  <ImageIcon className="w-3.5 h-3.5" /> 生成高清长图
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* VERSION HISTORY COMPARISON MODAL */}
      {versionModalQuote && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          onClick={() => setVersionModalQuote(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-2xl w-full max-h-[85vh] overflow-hidden flex flex-col shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  报价版本历史 · {versionModalQuote.quoteNo}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  每次保存新版本均保留独立价格与配置快照，绝不覆盖旧报价记录
                </p>
              </div>
              <button
                type="button"
                onClick={() => setVersionModalQuote(null)}
                className="p-1 text-slate-400 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto space-y-3">
              {(versionModalQuote.versions || []).length === 0 ? (
                <div className="text-sm text-slate-500 text-center py-6">
                  当前报价单尚未生成多版本历史；在编辑页点击「存为新版本」即可保留版本对比。
                </div>
              ) : (
                versionModalQuote.versions.map((ver, idx) => {
                  const prev = idx > 0 ? versionModalQuote.versions[idx - 1] : null;
                  const diff = prev ? ver.finalQuoteTotal - prev.finalQuoteTotal : 0;
                  return (
                    <div
                      key={ver.versionNumber}
                      className="p-4 rounded-xl border border-slate-200 bg-slate-50/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 rounded-md bg-[#0F294A] text-white text-xs font-bold">
                            第 {ver.versionNumber} 版 (V{ver.versionNumber})
                          </span>
                          <span className="text-xs text-slate-500">
                            {new Date(ver.savedAt).toLocaleString('zh-CN')}
                          </span>
                        </div>
                        <div className="text-sm font-medium text-slate-800">{ver.note || '常规保存'}</div>
                        <div className="text-xs text-slate-500 tabular-nums">
                          产品数：{ver.itemCount}件 · 内部成本：{formatMoney(ver.totalCost)} · 毛利率：{formatPercent(ver.grossMarginRate)}
                        </div>
                      </div>

                      <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
                        <div className="text-right">
                          <div className="text-lg font-extrabold text-[#0F294A] tabular-nums">
                            {formatMoney(ver.finalQuoteTotal)}
                          </div>
                          {prev && diff !== 0 && (
                            <div
                              className={`text-xs font-semibold tabular-nums ${
                                diff > 0 ? 'text-amber-600' : 'text-emerald-600'
                              }`}
                            >
                              较 V{prev.versionNumber} {diff > 0 ? `+${formatMoney(diff)}` : formatMoney(diff)}
                            </div>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => handleLoadVersion(versionModalQuote, ver)}
                          className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 hover:border-blue-500 text-xs font-semibold text-blue-700 cursor-pointer"
                        >
                          载入此版本
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
