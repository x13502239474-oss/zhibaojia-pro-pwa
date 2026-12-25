import React, { useMemo, useState } from 'react';
import {
  Plus,
  Search,
  Phone,
  MessageSquare,
  MapPin,
  Download,
  Edit3,
  Trash2,
  PlusCircle,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { Customer, QUOTE_STATUS_LABELS } from '../types/models';
import { calculateQuote } from '../engine/pricingEngine';
import { exportCustomersToCsv, generateId } from '../db/storage';
import { formatMoney } from '../engine/decimal';
import { downloadTextFile } from '../utils/fileHelpers';

export const CustomersPage: React.FC = () => {
  const {
    db,
    saveCustomer,
    deleteCustomer,
    startNewQuote,
    openQuoteInBuilder,
    showToast,
  } = useApp();

  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(db.customers[0]?.id || null);
  const [editing, setEditing] = useState<Customer | null>(null);

  const enrichedCustomers = useMemo(() => {
    const kw = search.trim().toLowerCase();
    return db.customers
      .filter((c) => {
        if (!kw) return true;
        return `${c.name} ${c.phone} ${c.wechatId} ${c.projectName} ${c.region}`.toLowerCase().includes(kw);
      })
      .map((c) => {
        const quotes = db.quotes.filter(
          (q) => q.customerId === c.id || (q.customerName && q.customerName === c.name),
        );
        let totalQuoted = 0;
        let totalWon = 0;
        let wonCount = 0;
        for (const q of quotes) {
          const amt = calculateQuote(q, db.settings).finalQuoteTotal;
          totalQuoted += amt;
          if (q.status === 'won') {
            totalWon += amt;
            wonCount++;
          }
        }
        return { customer: c, quotes, totalQuoted, totalWon, wonCount };
      });
  }, [db.customers, db.quotes, db.settings, search]);

  const activeEntry = useMemo(() => {
    return (
      enrichedCustomers.find((x) => x.customer.id === selectedId) || enrichedCustomers[0] || null
    );
  }, [enrichedCustomers, selectedId]);

  const openNewCustomer = () => {
    const now = new Date().toISOString();
    setEditing({
      id: generateId('cust'),
      name: '',
      phone: '',
      wechatId: '',
      projectName: '',
      region: '',
      address: '',
      notes: '',
      isDemo: false,
      createdAt: now,
      updatedAt: now,
    });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#0F294A] tracking-tight">客户管理</h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            轻量级销售客户档案，自动关联历史报价单与成交汇总
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              const csv = exportCustomersToCsv(db.customers, db.quotes);
              downloadTextFile(csv, `智报价Pro-客户资料-${new Date().toISOString().slice(0, 10)}.csv`, 'text/csv;charset=utf-8');
              showToast('已导出客户资料 CSV', 'success');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> 导出 CSV
          </button>
          <button
            type="button"
            onClick={openNewCustomer}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer"
          >
            <Plus className="w-4 h-4" /> 新增客户
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left List */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
          <div className="p-3 border-b border-slate-100">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="搜索客户姓名、电话、微信、楼盘..."
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>
          </div>

          <div className="divide-y divide-slate-100 max-h-[600px] overflow-y-auto">
            {enrichedCustomers.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">暂无客户记录</div>
            ) : (
              enrichedCustomers.map(({ customer: c, quotes, totalQuoted, wonCount }) => {
                const isSel = activeEntry?.customer.id === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setSelectedId(c.id)}
                    className={`w-full p-4 text-left transition-colors cursor-pointer ${
                      isSel ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-bold text-sm text-slate-900 flex items-center gap-1.5">
                          <span className="truncate">{c.name}</span>
                          {wonCount > 0 && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-emerald-100 text-emerald-700 font-semibold shrink-0">
                              已成交 {wonCount} 单
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-500 truncate mt-0.5">
                          {c.projectName || c.region || '未填项目名称'}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-xs font-bold text-[#0F294A] tabular-nums">
                          {formatMoney(totalQuoted)}
                        </div>
                        <div className="text-[11px] text-slate-400">{quotes.length} 份报价</div>
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right Detail Panel */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-5">
          {!activeEntry ? (
            <div className="py-12 text-center text-sm text-slate-500">请从左侧选择客户或新增客户</div>
          ) : (
            <>
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-4 border-b border-slate-100">
                <div>
                  <h2 className="text-lg font-bold text-[#0F294A]">{activeEntry.customer.name}</h2>
                  <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-slate-600">
                    {activeEntry.customer.phone && (
                      <span className="inline-flex items-center gap-1">
                        <Phone className="w-3.5 h-3.5 text-blue-600" /> {activeEntry.customer.phone}
                      </span>
                    )}
                    {activeEntry.customer.wechatId && (
                      <span className="inline-flex items-center gap-1">
                        <MessageSquare className="w-3.5 h-3.5 text-emerald-600" /> 微信：{activeEntry.customer.wechatId}
                      </span>
                    )}
                    {(activeEntry.customer.region || activeEntry.customer.address) && (
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 text-slate-400" />
                        {activeEntry.customer.address || activeEntry.customer.region}
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setEditing(structuredClone(activeEntry.customer))}
                    className="p-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (window.confirm(`确认删除客户「${activeEntry.customer.name}」吗？`)) {
                        deleteCustomer(activeEntry.customer.id);
                      }
                    }}
                    className="p-2 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => startNewQuote({ customer: activeEntry.customer })}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer"
                  >
                    <PlusCircle className="w-4 h-4" /> 为此客户报价
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70">
                  <div className="text-[11px] text-slate-500">历史报价数</div>
                  <div className="text-lg font-bold text-slate-900 tabular-nums mt-0.5">
                    {activeEntry.quotes.length} 单
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-blue-50/60 border border-blue-200/70">
                  <div className="text-[11px] text-blue-700">累计报价金额</div>
                  <div className="text-base sm:text-lg font-bold text-[#0F294A] tabular-nums mt-0.5">
                    {formatMoney(activeEntry.totalQuoted)}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200/70">
                  <div className="text-[11px] text-emerald-700">实际已成交额</div>
                  <div className="text-base sm:text-lg font-bold text-emerald-700 tabular-nums mt-0.5">
                    {formatMoney(activeEntry.totalWon)}
                  </div>
                </div>
              </div>

              {activeEntry.customer.notes && (
                <div className="p-3.5 rounded-xl bg-amber-50/60 border border-amber-200/70 text-xs text-amber-950">
                  <strong>客户跟进备注：</strong>
                  {activeEntry.customer.notes}
                </div>
              )}

              <div className="space-y-2.5">
                <h3 className="text-xs font-bold text-slate-700">关联历史报价单 ({activeEntry.quotes.length})</h3>
                {activeEntry.quotes.length === 0 ? (
                  <div className="text-xs text-slate-400 py-4 text-center">该客户暂无报价记录</div>
                ) : (
                  <div className="space-y-2">
                    {activeEntry.quotes.map((q) => {
                      const calc = calculateQuote(q, db.settings);
                      return (
                        <div
                          key={q.id}
                          onClick={() => openQuoteInBuilder(q)}
                          className="p-3 rounded-xl border border-slate-200 hover:border-blue-400 flex items-center justify-between gap-2 cursor-pointer"
                        >
                          <div className="min-w-0">
                            <div className="font-mono text-xs font-bold text-[#0F294A]">
                              {q.quoteNo} · V{q.version}
                            </div>
                            <div className="text-xs text-slate-600 truncate mt-0.5">
                              {q.projectName || q.quoteDate}
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <div className="text-sm font-bold text-slate-900 tabular-nums">
                              {formatMoney(calc.finalQuoteTotal)}
                            </div>
                            <div className="text-[11px] text-slate-500">{QUOTE_STATUS_LABELS[q.status]}</div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Edit Customer Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4" onClick={() => setEditing(null)}>
          <div className="bg-white rounded-2xl max-w-lg w-full p-5 space-y-3.5 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <h3 className="text-base font-bold text-slate-900">编辑客户资料</h3>
              <button type="button" onClick={() => setEditing(null)} className="p-1 text-slate-400 cursor-pointer"><X className="w-5 h-5" /></button>
            </div>
            <div className="grid grid-cols-2 gap-3 text-sm">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">客户名称 *</label>
                <input type="text" value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">联系电话</label>
                <input type="tel" value={editing.phone} onChange={(e) => setEditing({ ...editing, phone: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">微信号码</label>
                <input type="text" value={editing.wechatId} onChange={(e) => setEditing({ ...editing, wechatId: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">所在地区</label>
                <input type="text" value={editing.region} onChange={(e) => setEditing({ ...editing, region: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200" />
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-semibold text-slate-600 mb-1">项目名称</label>
                <input type="text" value={editing.projectName} onChange={(e) => setEditing({ ...editing, projectName: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200" />
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-semibold text-slate-600 mb-1">详细地址</label>
                <input type="text" value={editing.address} onChange={(e) => setEditing({ ...editing, address: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200" />
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-semibold text-slate-600 mb-1">客户备注</label>
                <textarea rows={2} value={editing.notes} onChange={(e) => setEditing({ ...editing, notes: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200" />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditing(null)} className="px-4 py-2 rounded-lg bg-slate-100 text-xs font-semibold cursor-pointer">取消</button>
              <button type="button" disabled={!editing.name.trim()} onClick={async () => { await saveCustomer(editing); setSelectedId(editing.id); setEditing(null); }} className="px-4 py-2 rounded-lg bg-blue-600 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer">保存客户</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
