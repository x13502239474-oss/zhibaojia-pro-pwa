import React, { useState } from 'react';
import {
  Download,
  Upload,
  Trash2,
  RotateCcw,
  ShieldAlert,
  CheckCircle2,
  FileSpreadsheet,
  AlertTriangle,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  buildFullBackupPayload,
  exportCustomersToCsv,
  exportMaterialsToCsv,
  exportQuotesToCsv,
  parseAndValidateBackup,
} from '../db/storage';
import { FullBackupPayload } from '../types/models';
import { downloadTextFile } from '../utils/fileHelpers';

export const DataManagementPage: React.FC = () => {
  const {
    db,
    clearDemoRecords,
    restoreDemoRecords,
    importFullBackup,
    markBackupCompleted,
    updateSettings,
    showToast,
  } = useApp();

  const [pendingBackup, setPendingBackup] = useState<FullBackupPayload | null>(null);
  const [importMode, setImportMode] = useState<'merge' | 'overwrite'>('merge');
  const [confirmOverwriteChecked, setConfirmOverwriteChecked] = useState(false);

  const demoStats = {
    quotes: db.quotes.filter((q) => q.isDemo).length,
    materials: db.materials.filter((m) => m.isDemo).length,
    customers: db.customers.filter((c) => c.isDemo).length,
    templates: db.templates.filter((t) => t.isDemo).length,
  };
  const totalDemoCount = demoStats.quotes + demoStats.materials + demoStats.customers + demoStats.templates;

  const handleFullJsonExport = async () => {
    const payload = buildFullBackupPayload(db);
    const json = JSON.stringify(payload, null, 2);
    const filename = `智报价Pro-完整数据备份-${new Date().toISOString().slice(0, 10)}.json`;
    downloadTextFile(json, filename, 'application/json;charset=utf-8');
    await markBackupCompleted();
    showToast('已导出完整 JSON 备份（含企业资料、Logo、二维码、材料库与全部报价单）', 'success');
  };

  const handleSelectBackupFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const validation = parseAndValidateBackup(text);
      if (!validation.valid || !validation.payload) {
        showToast(validation.error || '备份文件校验失败', 'error');
      } else {
        setPendingBackup(validation.payload);
        setImportMode('merge');
        setConfirmOverwriteChecked(false);
      }
    } catch {
      showToast('读取备份文件失败', 'error');
    }
    e.target.value = '';
  };

  const handleConfirmImport = async () => {
    if (!pendingBackup) return;
    if (importMode === 'overwrite' && !confirmOverwriteChecked) {
      showToast('覆盖恢复前请勾选二次确认框', 'warning');
      return;
    }
    await importFullBackup(pendingBackup, importMode);
    setPendingBackup(null);
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-[#0F294A] tracking-tight">数据管理、备份与恢复</h1>
        <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
          纯前端 IndexedDB 本地持久化存储 · 完整 JSON 备份（含 Logo 与二维码图片）与多表 CSV 导出
        </p>
      </div>

      {/* Honest Local Storage Safety Warning */}
      <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 flex items-start gap-3 text-amber-950">
        <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
        <div className="text-xs sm:text-sm space-y-1">
          <div className="font-bold">本地数据安全与备份说明（请务必知悉）</div>
          <p className="text-amber-900/90 leading-relaxed">
            本应用采用 100% 离线本地存储架构，您的所有报价单、客户价格、成本底价及企业 Logo 均仅保存在当前设备浏览器的 IndexedDB 中，不经过任何第三方服务器。
            <strong>清除浏览器站点数据、卸载 PWA 应用、使用无痕模式或更换手机/电脑，均可能导致本地数据丢失。</strong>
            请务必养成定期导出 JSON 备份并保存到微信收藏、网盘或电脑硬盘的习惯。
          </p>
        </div>
      </div>

      {/* Current Local DB Overview */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          { label: '企业资料', count: db.companies.length },
          { label: '客户档案', count: db.customers.length },
          { label: '材料库', count: db.materials.length },
          { label: '配件库', count: db.accessories.length },
          { label: '产品模板', count: db.templates.length },
          { label: '报价记录', count: db.quotes.length },
        ].map((item) => (
          <div key={item.label} className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-xs">
            <div className="text-xs text-slate-500">{item.label}</div>
            <div className="text-xl font-bold text-[#0F294A] tabular-nums mt-1">{item.count}</div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Full Backup & Restore */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
          <h2 className="text-base font-bold text-slate-900">完整数据 JSON 备份与恢复</h2>
          <p className="text-xs text-slate-500 leading-relaxed">
            单文件包含全部企业资料、Logo 与微信二维码图片、客户、材料与配件库、产品模板、全部历史报价及版本快照。
          </p>

          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70 text-xs flex items-center justify-between">
            <span className="text-slate-600">
              上次备份时间：
              <strong className="text-slate-900">
                {db.settings.lastBackupAt
                  ? new Date(db.settings.lastBackupAt).toLocaleString('zh-CN')
                  : '尚未执行过备份'}
              </strong>
            </span>
            <div className="flex items-center gap-1.5">
              <span className="text-slate-500">提醒周期</span>
              <select
                value={db.settings.backupReminderDays}
                onChange={(e) =>
                  updateSettings((p) => ({ ...p, backupReminderDays: Number(e.target.value) || 7 }))
                }
                className="px-2 py-1 rounded border border-slate-200 bg-white text-xs"
              >
                <option value={3}>3 天</option>
                <option value={7}>7 天</option>
                <option value={15}>15 天</option>
                <option value={30}>30 天</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={handleFullJsonExport}
              className="py-3 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"
            >
              <Download className="w-4 h-4" /> 导出全部数据 (.json)
            </button>

            <label className="py-3 px-4 rounded-xl bg-[#0F294A] hover:bg-[#163966] text-white text-sm font-bold flex items-center justify-center gap-2 cursor-pointer">
              <Upload className="w-4 h-4" /> 导入恢复备份 (.json)
              <input type="file" accept=".json,application/json" onChange={handleSelectBackupFile} className="hidden" />
            </label>
          </div>
        </div>

        {/* CSV Exports & Demo Data Controls */}
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-3">
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <FileSpreadsheet className="w-4 h-4 text-emerald-600" /> Excel / CSV 表格导出
            </h2>
            <p className="text-xs text-slate-500">导出带 UTF-8 BOM 的标准 CSV 文件，Windows Excel 直接双击打开不乱码。</p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  downloadTextFile(
                    exportQuotesToCsv(db.quotes),
                    `智报价Pro-报价记录-${new Date().toISOString().slice(0, 10)}.csv`,
                    'text/csv;charset=utf-8',
                  );
                  showToast('已导出报价记录 CSV', 'success');
                }}
                className="py-2.5 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold cursor-pointer"
              >
                导出报价记录 CSV
              </button>
              <button
                type="button"
                onClick={() => {
                  downloadTextFile(
                    exportMaterialsToCsv(db.materials),
                    `智报价Pro-材料库-${new Date().toISOString().slice(0, 10)}.csv`,
                    'text/csv;charset=utf-8',
                  );
                  showToast('已导出材料库 CSV', 'success');
                }}
                className="py-2.5 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold cursor-pointer"
              >
                导出材料库 CSV
              </button>
              <button
                type="button"
                onClick={() => {
                  downloadTextFile(
                    exportCustomersToCsv(db.customers, db.quotes),
                    `智报价Pro-客户资料-${new Date().toISOString().slice(0, 10)}.csv`,
                    'text/csv;charset=utf-8',
                  );
                  showToast('已导出客户资料 CSV', 'success');
                }}
                className="py-2.5 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold cursor-pointer"
              >
                导出客户资料 CSV
              </button>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-3">
            <h2 className="text-base font-bold text-slate-900">演示示例数据管理</h2>
            <p className="text-xs text-slate-500">
              当前包含示例数据：报价 {demoStats.quotes} 份、材料 {demoStats.materials} 条、客户 {demoStats.customers} 位、模板 {demoStats.templates} 套。一键清除不会影响您自己新建的真实业务数据。
            </p>
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                disabled={totalDemoCount === 0}
                onClick={() => {
                  if (window.confirm('确定一键清除全部演示示例数据吗？（您的真实报价和客户将完整保留）')) {
                    clearDemoRecords();
                  }
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 disabled:opacity-40 text-rose-700 text-xs font-bold cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" /> 一键清除全部演示数据
              </button>
              <button
                type="button"
                onClick={() => restoreDemoRecords()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" /> 重新载入示例数据
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* BACKUP IMPORT VALIDATION & CONFIRMATION MODAL */}
      {pendingBackup && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          onClick={() => setPendingBackup(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-lg w-full p-5 space-y-4 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                <h3 className="text-base font-bold text-slate-900">备份文件校验通过</h3>
              </div>
              <button type="button" onClick={() => setPendingBackup(null)} className="p-1 text-slate-400 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1.5">
              <div>
                <strong>数据版本：</strong>v{pendingBackup.schemaVersion} · 导出时间：
                {new Date(pendingBackup.exportedAt).toLocaleString('zh-CN')}
              </div>
              <div className="grid grid-cols-3 gap-2 pt-1 font-semibold text-slate-800">
                <span>企业：{pendingBackup.summary.companies}</span>
                <span>客户：{pendingBackup.summary.customers}</span>
                <span>材料：{pendingBackup.summary.materials}</span>
                <span>配件：{pendingBackup.summary.accessories}</span>
                <span>模板：{pendingBackup.summary.templates}</span>
                <span>报价单：{pendingBackup.summary.quotes}</span>
              </div>
            </div>

            <div className="space-y-2.5 text-sm">
              <div className="text-xs font-bold text-slate-700">请选择恢复模式：</div>
              <label className="flex items-start gap-2.5 p-3 rounded-xl border border-slate-200 cursor-pointer">
                <input
                  type="radio"
                  name="importMode"
                  checked={importMode === 'merge'}
                  onChange={() => setImportMode('merge')}
                  className="mt-1"
                />
                <div className="text-xs">
                  <div className="font-bold text-slate-900">合并导入（推荐 · 自动去重）</div>
                  <div className="text-slate-500 mt-0.5">保留当前设备数据，仅补充备份中不存在的新记录，防止重复导入。</div>
                </div>
              </label>

              <label className="flex items-start gap-2.5 p-3 rounded-xl border border-rose-200 bg-rose-50/40 cursor-pointer">
                <input
                  type="radio"
                  name="importMode"
                  checked={importMode === 'overwrite'}
                  onChange={() => setImportMode('overwrite')}
                  className="mt-1"
                />
                <div className="text-xs">
                  <div className="font-bold text-rose-800">完全覆盖恢复</div>
                  <div className="text-rose-700/80 mt-0.5">清空当前设备所有本地数据，并完全还原为该备份文件的内容。</div>
                </div>
              </label>

              {importMode === 'overwrite' && (
                <label className="flex items-center gap-2 p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-900 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={confirmOverwriteChecked}
                    onChange={(e) => setConfirmOverwriteChecked(e.target.checked)}
                  />
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>我已知晓：覆盖将永久替换当前设备现有数据，确认执行</span>
                </label>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPendingBackup(null)}
                className="px-4 py-2 rounded-lg bg-slate-100 text-slate-700 text-xs font-semibold cursor-pointer"
              >
                取消
              </button>
              <button
                type="button"
                disabled={importMode === 'overwrite' && !confirmOverwriteChecked}
                onClick={handleConfirmImport}
                className="px-4 py-2 rounded-lg bg-blue-600 disabled:opacity-40 text-white text-xs font-bold cursor-pointer"
              >
                确认{importMode === 'merge' ? '合并导入' : '覆盖恢复'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
