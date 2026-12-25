import React, { useMemo, useState } from 'react';
import { EyeOff, AlertTriangle, Calculator, ExternalLink } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { calculateQuote, calculateTargetPriceByMargin } from '../engine/pricingEngine';
import { divSafe, formatMoney, formatPercent, roundTo } from '../engine/decimal';
import { QUOTE_STATUS_LABELS } from '../types/models';

export const ProfitAnalysisPage: React.FC = () => {
  const { db, updateSettings, openQuoteInBuilder } = useApp();
  const [simCost, setSimCost] = useState('12000');
  const [simMargin, setSimMargin] = useState(String(db.settings.targetGrossMargin || 35));

  const activeQuotes = useMemo(() => {
    const list = db.settings.includeDemoInStats ? db.quotes : db.quotes.filter((q) => !q.isDemo);
    return list.map((q) => ({ quote: q, calc: calculateQuote(q, db.settings) }));
  }, [db.quotes, db.settings]);

  const summary = useMemo(() => {
    let totalRevenue = 0;
    let totalCost = 0;
    let totalProfit = 0;
    let alertCount = 0;
    let wonRevenue = 0;
    let wonProfit = 0;

    for (const { quote, calc } of activeQuotes) {
      totalRevenue += calc.revenueExclTax;
      totalCost += calc.costBreakdown.totalCost;
      totalProfit += calc.grossProfit;
      if (calc.profitAlerts.length > 0) alertCount++;
      if (quote.status === 'won') {
        wonRevenue += calc.revenueExclTax;
        wonProfit += calc.grossProfit;
      }
    }

    const avgMargin = totalRevenue > 0 ? roundTo(divSafe(totalProfit, totalRevenue) * 100, 2) : 0;
    const avgMarkup = totalCost > 0 ? roundTo(divSafe(totalProfit, totalCost) * 100, 2) : 0;

    return { totalRevenue, totalCost, totalProfit, avgMargin, avgMarkup, alertCount, wonRevenue, wonProfit };
  }, [activeQuotes]);

  const simResult = useMemo(
    () => calculateTargetPriceByMargin(Number(simCost), Number(simMargin)),
    [simCost, simMargin],
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-xl sm:text-2xl font-bold text-[#0F294A] tracking-tight">内部成本与利润分析</h1>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800">
              <EyeOff className="w-3.5 h-3.5" /> 仅供内部查看 · 严格隔离客户报价单
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            精确区分「毛利率 = 毛利 ÷ 销售收入」与「成本加价率 = 毛利 ÷ 总成本」，及时预警低利润订单
          </p>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
          <div className="text-xs text-slate-500">累计不含税报价收入</div>
          <div className="text-lg font-bold text-[#0F294A] tabular-nums mt-1">{formatMoney(summary.totalRevenue)}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
          <div className="text-xs text-slate-500">累计内部总成本</div>
          <div className="text-lg font-bold text-slate-800 tabular-nums mt-1">{formatMoney(summary.totalCost)}</div>
        </div>
        <div className="bg-white border border-emerald-200 rounded-xl p-4 shadow-xs">
          <div className="text-xs text-emerald-700 font-medium">累计预计毛利润</div>
          <div className="text-lg font-bold text-emerald-700 tabular-nums mt-1">{formatMoney(summary.totalProfit)}</div>
          <div className="text-[11px] text-emerald-600/80 mt-0.5">已成交毛利 {formatMoney(summary.wonProfit)}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
          <div className="text-xs text-slate-500">综合毛利率 / 加价率</div>
          <div className="text-lg font-bold text-blue-700 tabular-nums mt-1">
            {formatPercent(summary.avgMargin)} / {formatPercent(summary.avgMarkup)}
          </div>
        </div>
        <div className="bg-white border border-amber-200 rounded-xl p-4 shadow-xs">
          <div className="text-xs text-amber-700 font-medium">利润预警单数</div>
          <div className="text-lg font-bold text-amber-600 tabular-nums mt-1">{summary.alertCount} 单</div>
        </div>
      </div>

      {/* Alert Threshold Settings + Target Margin Reverse Pricing Tool */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-xs space-y-3">
          <h2 className="text-sm font-bold text-slate-900">利润红线预警设置</h2>
          <div className="grid grid-cols-3 gap-3 text-sm">
            <div>
              <label className="block text-xs font-semibold text-rose-700 mb-1">最低毛利率(%)</label>
              <input
                type="number"
                inputMode="decimal"
                min="0"
                max="99"
                value={db.settings.minGrossMarginAlert}
                onChange={(e) =>
                  updateSettings((p) => ({ ...p, minGrossMarginAlert: Number(e.target.value) }))
                }
                className="w-full px-3 py-2 rounded-lg border border-rose-200 tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-blue-700 mb-1">目标毛利率(%)</label>
              <input
                type="number"
                inputMode="decimal"
                min="0"
                max="99"
                value={db.settings.targetGrossMargin}
                onChange={(e) =>
                  updateSettings((p) => ({ ...p, targetGrossMargin: Number(e.target.value) }))
                }
                className="w-full px-3 py-2 rounded-lg border border-blue-200 tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">最低接单额(元)</label>
              <input
                type="number"
                inputMode="decimal"
                min="0"
                value={db.settings.minOrderSaleAlert}
                onChange={(e) =>
                  updateSettings((p) => ({ ...p, minOrderSaleAlert: Number(e.target.value) }))
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-200 tabular-nums"
              />
            </div>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-xs space-y-3">
          <div className="flex items-center gap-2">
            <Calculator className="w-4 h-4 text-blue-600" />
            <h2 className="text-sm font-bold text-slate-900">目标毛利率快速反推器</h2>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 items-end">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">预估总成本 (元)</label>
              <input
                type="number"
                inputMode="decimal"
                value={simCost}
                onChange={(e) => setSimCost(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">目标毛利率 (%)</label>
              <input
                type="number"
                inputMode="decimal"
                value={simMargin}
                onChange={(e) => setSimMargin(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm tabular-nums"
              />
            </div>
            <div className="col-span-2 sm:col-span-1 p-2.5 rounded-xl bg-[#0F294A] text-white">
              <div className="text-[10px] text-blue-200">建议销售价格</div>
              <div className="text-base font-bold tabular-nums">
                {simResult.ok ? formatMoney(simResult.suggestedPrice) : '—'}
              </div>
            </div>
          </div>
          {!simResult.ok ? (
            <div className="text-xs text-rose-600">{simResult.error}</div>
          ) : (
            <div className="text-xs text-slate-500">
              按建议价成交预计毛利 <strong className="text-emerald-700">{formatMoney(simResult.expectedProfit)}</strong>，对应成本加价率{' '}
              <strong className="text-blue-700">
                {formatPercent(divSafe(simResult.expectedProfit, Number(simCost)) * 100)}
              </strong>
            </div>
          )}
        </div>
      </div>

      {/* Quote-by-quote Profitability Table */}
      <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
        <div className="px-4 py-3.5 border-b border-slate-100">
          <h2 className="text-sm font-bold text-slate-900">逐单成本与毛利明细</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500">
                <th className="py-3 px-4">单号 / 客户</th>
                <th className="py-3 px-4">状态</th>
                <th className="py-3 px-4 text-right">销售收入(不含税)</th>
                <th className="py-3 px-4 text-right">总成本</th>
                <th className="py-3 px-4 text-right">预计毛利</th>
                <th className="py-3 px-4 text-right">毛利率</th>
                <th className="py-3 px-4 text-right">成本加价率</th>
                <th className="py-3 px-4 text-right">调整</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {activeQuotes.map(({ quote: q, calc }) => {
                const low = calc.grossMarginRate < db.settings.minGrossMarginAlert;
                return (
                  <tr key={q.id} className={low ? 'bg-rose-50/40' : 'hover:bg-slate-50/70'}>
                    <td className="py-3 px-4">
                      <div className="font-mono text-xs font-bold text-[#0F294A] flex items-center gap-1.5">
                        {q.quoteNo}
                        {low && <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />}
                      </div>
                      <div className="text-xs text-slate-500">{q.customerName || '未填客户'}</div>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600">{QUOTE_STATUS_LABELS[q.status]}</td>
                    <td className="py-3 px-4 text-right font-semibold tabular-nums">{formatMoney(calc.revenueExclTax)}</td>
                    <td className="py-3 px-4 text-right text-slate-600 tabular-nums">{formatMoney(calc.costBreakdown.totalCost)}</td>
                    <td className={`py-3 px-4 text-right font-bold tabular-nums ${calc.grossProfit >= 0 ? 'text-emerald-700' : 'text-rose-600'}`}>
                      {formatMoney(calc.grossProfit)}
                    </td>
                    <td className={`py-3 px-4 text-right font-bold tabular-nums ${low ? 'text-rose-600' : 'text-[#0F294A]'}`}>
                      {formatPercent(calc.grossMarginRate)}
                    </td>
                    <td className="py-3 px-4 text-right text-blue-700 font-semibold tabular-nums">
                      {formatPercent(calc.markupRate)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => openQuoteInBuilder(q)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline cursor-pointer"
                      >
                        调价 <ExternalLink className="w-3 h-3" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
