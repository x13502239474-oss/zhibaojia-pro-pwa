import React, { useMemo } from 'react';
import {
  PlusCircle,
  Layers,
  FileEdit,
  Image as ImageIcon,
  Zap,
  Copy,
  ExternalLink,
  AlertTriangle,
  Database,
  TrendingUp,
  CheckCircle2,
  Clock,
  FileText,
  Sparkles,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { calculateQuote } from '../engine/pricingEngine';
import { formatMoney } from '../engine/decimal';
import { INDUSTRY_LABELS, QUOTE_STATUS_LABELS, QuoteStatus } from '../types/models';
import { getTodayStr } from '../utils/fileHelpers';

const STATUS_BADGE: Record<QuoteStatus, string> = {
  draft: 'bg-slate-100 text-slate-700',
  quoted: 'bg-blue-50 text-blue-700',
  following: 'bg-amber-50 text-amber-700',
  won: 'bg-emerald-50 text-emerald-700',
  lost: 'bg-rose-50 text-rose-700',
  expired: 'bg-slate-200 text-slate-500',
};

export const DashboardPage: React.FC = () => {
  const {
    db,
    activeCompany,
    hasSavedDraft,
    startNewQuote,
    resumeSavedDraft,
    openQuoteInBuilder,
    openQuoteInDesigner,
    duplicateQuote,
    setActiveTab,
    updateSettings,
  } = useApp();

  const today = getTodayStr();
  const currentMonth = today.slice(0, 7); // YYYY-MM

  const hasDemoRecords = useMemo(() => db.quotes.some((q) => q.isDemo), [db.quotes]);

  // Filter quotes according to demo inclusion switch so demo never silently pollutes real stats
  const statsQuotes = useMemo(() => {
    return db.settings.includeDemoInStats ? db.quotes : db.quotes.filter((q) => !q.isDemo);
  }, [db.quotes, db.settings.includeDemoInStats]);

  const metrics = useMemo(() => {
    let todayCount = 0;
    let monthCount = 0;
    let monthQuotedAmount = 0;
    let monthEstProfit = 0;
    let wonAmount = 0;
    let wonCount = 0;
    let unwonQuotedAmount = 0;
    const followCustomerSet = new Set<string>();

    for (const q of statsQuotes) {
      const calc = calculateQuote(q, db.settings);
      if (q.quoteDate === today) todayCount++;
      if (q.quoteDate.startsWith(currentMonth)) {
        monthCount++;
        monthQuotedAmount += calc.finalQuoteTotal;
        monthEstProfit += calc.grossProfit;
      }
      if (q.status === 'won') {
        wonAmount += calc.finalQuoteTotal;
        wonCount++;
      } else if (q.status === 'quoted' || q.status === 'following') {
        unwonQuotedAmount += calc.finalQuoteTotal;
        followCustomerSet.add(q.customerId || q.customerName || q.quoteNo);
      }
    }

    return {
      todayCount,
      monthCount,
      monthQuotedAmount,
      monthEstProfit,
      wonAmount,
      wonCount,
      unwonQuotedAmount,
      followCustomerCount: followCustomerSet.size,
    };
  }, [statsQuotes, db.settings, today, currentMonth]);

  // Check if backup reminder is due
  const backupOverdue = useMemo(() => {
    const reminderDays = db.settings.backupReminderDays || 7;
    if (!db.settings.lastBackupAt) {
      // Only nag if user has real (non-demo) quotes
      return db.quotes.some((q) => !q.isDemo);
    }
    const diffDays = (Date.now() - new Date(db.settings.lastBackupAt).getTime()) / (1000 * 60 * 60 * 24);
    return diffDays >= reminderDays;
  }, [db.quotes, db.settings.backupReminderDays, db.settings.lastBackupAt]);

  const recentQuotes = useMemo(() => db.quotes.slice(0, 8), [db.quotes]);

  return (
    <div className="space-y-5">
      {/* Top Header & Demo Toggle */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#0F294A] tracking-tight">报价工作台</h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            当前企业：{activeCompany.name} · 纯本地高速运算与离线数据保护
          </p>
        </div>
        {hasDemoRecords && (
          <div className="flex items-center gap-2 self-start sm:self-auto bg-white border border-slate-200 rounded-xl px-3 py-1.5 text-xs">
            <label className="inline-flex items-center gap-2 cursor-pointer text-slate-600">
              <input
                type="checkbox"
                checked={db.settings.includeDemoInStats}
                onChange={(e) =>
                  updateSettings((prev) => ({ ...prev, includeDemoInStats: e.target.checked }))
                }
                className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
              />
              <span>统计包含示例数据</span>
            </label>
            <span className="text-slate-300">|</span>
            <button
              type="button"
              onClick={() => setActiveTab('data')}
              className="text-blue-600 hover:underline font-medium cursor-pointer"
            >
              管理/清除示例
            </button>
          </div>
        )}
      </div>

      {/* Backup Reminder Banner */}
      {backupOverdue && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-amber-900">
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div className="text-xs sm:text-sm">
              <span className="font-semibold">建议备份本地数据：</span>
              所有报价单、客户与材料价格均保存在当前设备浏览器中，清理缓存或换机可能导致数据丢失，建议定期导出 JSON 备份文件。
            </div>
          </div>
          <button
            type="button"
            onClick={() => setActiveTab('data')}
            className="shrink-0 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold cursor-pointer"
          >
            <Database className="w-3.5 h-3.5" />
            立即备份
          </button>
        </div>
      )}

      {/* QUICK ACTIONS */}
      <section className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 sm:gap-3">
        <button
          type="button"
          onClick={() => startNewQuote({ mode: 'full' })}
          className="flex flex-col sm:flex-row items-start sm:items-center gap-2.5 p-3.5 rounded-xl bg-[#0F294A] hover:bg-[#163966] text-white shadow-sm transition-colors text-left cursor-pointer"
        >
          <div className="w-9 h-9 rounded-lg bg-blue-500/30 flex items-center justify-center shrink-0">
            <PlusCircle className="w-5 h-5 text-blue-100" />
          </div>
          <div>
            <div className="text-sm font-bold">新建报价</div>
            <div className="text-[11px] text-blue-200/80">多产品专业报价</div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => startNewQuote({ mode: 'quick' })}
          className="flex flex-col sm:flex-row items-start sm:items-center gap-2.5 p-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white shadow-sm transition-colors text-left cursor-pointer"
        >
          <div className="w-9 h-9 rounded-lg bg-white/15 flex items-center justify-center shrink-0">
            <Zap className="w-5 h-5" />
          </div>
          <div>
            <div className="text-sm font-bold">微信快速报价</div>
            <div className="text-[11px] text-blue-100">极速算价一键复制</div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('templates')}
          className="flex flex-col sm:flex-row items-start sm:items-center gap-2.5 p-3.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-800 shadow-xs transition-colors text-left cursor-pointer"
        >
          <div className="w-9 h-9 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
            <Layers className="w-5 h-5" />
          </div>
          <div>
            <div className="text-sm font-bold">从模板报价</div>
            <div className="text-[11px] text-slate-500">{db.templates.length} 套行业模板</div>
          </div>
        </button>

        <button
          type="button"
          onClick={resumeSavedDraft}
          className="flex flex-col sm:flex-row items-start sm:items-center gap-2.5 p-3.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-800 shadow-xs transition-colors text-left cursor-pointer"
        >
          <div className="w-9 h-9 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
            <FileEdit className="w-5 h-5" />
          </div>
          <div>
            <div className="text-sm font-bold">继续编辑草稿</div>
            <div className="text-[11px] text-slate-500">
              {hasSavedDraft ? '已有自动保存草稿' : '打开最近草稿'}
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('designer')}
          className="col-span-2 sm:col-span-1 flex flex-row items-center gap-2.5 p-3.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-800 shadow-xs transition-colors text-left cursor-pointer"
        >
          <div className="w-9 h-9 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
            <ImageIcon className="w-5 h-5" />
          </div>
          <div>
            <div className="text-sm font-bold">生成报价长图</div>
            <div className="text-[11px] text-slate-500">6 套高清模板直出</div>
          </div>
        </button>
      </section>

      {/* BUSINESS METRICS (Explicitly distinguishing Quoted vs Won vs Pending) */}
      <section className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
        <div className="bg-white border border-slate-200/90 rounded-xl p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>今日报价数量</span>
            <FileText className="w-4 h-4 text-blue-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
            {metrics.todayCount} <span className="text-xs font-normal text-slate-500">单</span>
          </div>
          <div className="mt-1 text-[11px] text-slate-400">日期：{today}</div>
        </div>

        <div className="bg-white border border-slate-200/90 rounded-xl p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>本月报价数量</span>
            <Sparkles className="w-4 h-4 text-blue-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
            {metrics.monthCount} <span className="text-xs font-normal text-slate-500">单</span>
          </div>
          <div className="mt-1 text-[11px] text-slate-400">本月（{currentMonth}）</div>
        </div>

        <div className="bg-white border border-slate-200/90 rounded-xl p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>本月报价总金额</span>
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 font-medium">
              含未成交
            </span>
          </div>
          <div className="mt-2 text-lg sm:text-xl font-bold text-[#0F294A] tabular-nums truncate">
            {formatMoney(metrics.monthQuotedAmount)}
          </div>
          <div className="mt-1 text-[11px] text-slate-400">
            跟进中待成交 {formatMoney(metrics.unwonQuotedAmount)}
          </div>
        </div>

        <div className="bg-white border border-slate-200/90 rounded-xl p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>本月预计毛利润</span>
            <TrendingUp className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="mt-2 text-lg sm:text-xl font-bold text-emerald-700 tabular-nums truncate">
            {formatMoney(metrics.monthEstProfit)}
          </div>
          <div className="mt-1 text-[11px] text-slate-400">仅内部可见估算毛利</div>
        </div>

        <div className="bg-white border border-emerald-200/80 rounded-xl p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs text-emerald-700 font-medium">
            <span>已成交订单金额</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="mt-2 text-lg sm:text-xl font-bold text-emerald-700 tabular-nums truncate">
            {formatMoney(metrics.wonAmount)}
          </div>
          <div className="mt-1 text-[11px] text-emerald-600/80">
            实际成交 {metrics.wonCount} 单（区别于报价额）
          </div>
        </div>

        <div className="bg-white border border-slate-200/90 rounded-xl p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>待跟进客户数量</span>
            <Clock className="w-4 h-4 text-amber-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-amber-600 tabular-nums">
            {metrics.followCustomerCount} <span className="text-xs font-normal text-slate-500">位</span>
          </div>
          <div className="mt-1 text-[11px] text-slate-400">状态为已报价/跟进中</div>
        </div>
      </section>

      {/* RECENT QUOTES */}
      <section className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
        <div className="px-4 sm:px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900">最近报价记录</h2>
            <p className="text-xs text-slate-500 mt-0.5">支持直接打开编辑、复制改价或一键输出高清报价单长图</p>
          </div>
          <button
            type="button"
            onClick={() => setActiveTab('quotes')}
            className="text-xs font-semibold text-blue-600 hover:text-blue-700 cursor-pointer"
          >
            查看全部 ({db.quotes.length}) →
          </button>
        </div>

        {recentQuotes.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm text-slate-500 mb-3">暂无报价记录，立即创建您的第一份专业报价单</p>
            <button
              type="button"
              onClick={() => startNewQuote()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium cursor-pointer"
            >
              <PlusCircle className="w-4 h-4" />
              新建报价单
            </button>
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50/80 border-b border-slate-200/80 text-xs font-semibold text-slate-500">
                    <th className="py-3 px-4">报价单编号</th>
                    <th className="py-3 px-4">客户与项目</th>
                    <th className="py-3 px-4">产品类型</th>
                    <th className="py-3 px-4 text-right">报价金额</th>
                    <th className="py-3 px-4">报价日期</th>
                    <th className="py-3 px-4">状态</th>
                    <th className="py-3 px-4 text-right">快捷操作</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {recentQuotes.map((q) => {
                    const calc = calculateQuote(q, db.settings);
                    return (
                      <tr key={q.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3.5 px-4 font-mono text-xs font-semibold text-[#0F294A] whitespace-nowrap">
                          {q.quoteNo}
                          <span className="ml-1.5 text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-sans">
                            V{q.version}
                          </span>
                          {q.isDemo && (
                            <span className="ml-1 text-[10px] px-1.5 py-0.5 rounded bg-blue-50 text-blue-600 font-sans">
                              示例
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="font-semibold text-slate-900">{q.customerName || '未填写客户'}</div>
                          <div className="text-xs text-slate-500 truncate max-w-xs">{q.projectName || '—'}</div>
                        </td>
                        <td className="py-3.5 px-4 text-xs text-slate-600 whitespace-nowrap">
                          {INDUSTRY_LABELS[q.primaryIndustry]} · {calc.totalItemCount}件
                        </td>
                        <td className="py-3.5 px-4 text-right font-bold text-slate-900 tabular-nums whitespace-nowrap">
                          {formatMoney(calc.finalQuoteTotal)}
                        </td>
                        <td className="py-3.5 px-4 text-xs text-slate-500 whitespace-nowrap tabular-nums">
                          {q.quoteDate}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium ${STATUS_BADGE[q.status]}`}>
                            {QUOTE_STATUS_LABELS[q.status]}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openQuoteInBuilder(q)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 cursor-pointer"
                            >
                              <ExternalLink className="w-3.5 h-3.5" /> 编辑
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                const copy = await duplicateQuote(q);
                                openQuoteInBuilder(copy);
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 cursor-pointer"
                            >
                              <Copy className="w-3.5 h-3.5" /> 复制
                            </button>
                            <button
                              type="button"
                              onClick={() => openQuoteInDesigner(q.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 cursor-pointer"
                            >
                              <ImageIcon className="w-3.5 h-3.5" /> 长图
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Card List (No cramped table on phone) */}
            <div className="md:hidden divide-y divide-slate-100">
              {recentQuotes.map((q) => {
                const calc = calculateQuote(q, db.settings);
                return (
                  <div key={q.id} className="p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-mono text-xs font-bold text-[#0F294A]">{q.quoteNo}</span>
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                            V{q.version}
                          </span>
                          <span className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${STATUS_BADGE[q.status]}`}>
                            {QUOTE_STATUS_LABELS[q.status]}
                          </span>
                        </div>
                        <div className="font-semibold text-slate-900 mt-1 truncate">
                          {q.customerName || '未填写客户'}
                        </div>
                        <div className="text-xs text-slate-500 truncate">
                          {INDUSTRY_LABELS[q.primaryIndustry]} · {q.projectName || q.quoteDate}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-base font-bold text-[#0F294A] tabular-nums">
                          {formatMoney(calc.finalQuoteTotal)}
                        </div>
                        <div className="text-[11px] text-slate-400">{q.quoteDate}</div>
                      </div>
                    </div>
                    <div className="grid grid-cols-3 gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => openQuoteInBuilder(q)}
                        className="py-1.5 rounded-lg bg-slate-100 text-slate-700 text-xs font-medium text-center"
                      >
                        打开修改
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          const copy = await duplicateQuote(q);
                          openQuoteInBuilder(copy);
                        }}
                        className="py-1.5 rounded-lg bg-slate-100 text-slate-700 text-xs font-medium text-center"
                      >
                        复制报价
                      </button>
                      <button
                        type="button"
                        onClick={() => openQuoteInDesigner(q.id)}
                        className="py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold text-center"
                      >
                        生成长图
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </section>
    </div>
  );
};
