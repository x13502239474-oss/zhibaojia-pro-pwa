import React, { useMemo, useState } from 'react';
import {
  Plus,
  Search,
  Star,
  Download,
  Upload,
  SlidersHorizontal,
  Edit3,
  Trash2,
  X,
  Layers,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { Accessory, Material, MaterialUnit } from '../types/models';
import { exportMaterialsToCsv, generateId, importMaterialsFromCsv } from '../db/storage';
import { downloadTextFile } from '../utils/fileHelpers';
import { formatMoney, roundMoney } from '../engine/decimal';

const UNITS: MaterialUnit[] = ['㎡', 'm', '件', '套', 'kg', '吨', 'm³', '张', '扇'];

export const MaterialsPage: React.FC = () => {
  const {
    db,
    saveMaterial,
    saveMaterialsBatch,
    deleteMaterial,
    saveAccessory,
    deleteAccessory,
    showToast,
    setActiveTab,
  } = useApp();

  const [subTab, setSubTab] = useState<'materials' | 'accessories'>('materials');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [favOnly, setFavOnly] = useState(false);

  const [editingMat, setEditingMat] = useState<Material | null>(null);
  const [editingAcc, setEditingAcc] = useState<Accessory | null>(null);
  const [batchModalOpen, setBatchModalOpen] = useState(false);
  const [batchCategory, setBatchCategory] = useState('all');
  const [batchMode, setBatchMode] = useState<'percent' | 'fixed'>('percent');
  const [batchDelta, setBatchDelta] = useState('5');
  const [batchTarget, setBatchTarget] = useState<'sale' | 'cost' | 'both'>('sale');

  const categories = useMemo(() => {
    const list = subTab === 'materials' ? db.materials : db.accessories;
    return Array.from(new Set(list.map((x) => x.category).filter(Boolean)));
  }, [db.materials, db.accessories, subTab]);

  const filteredMaterials = useMemo(() => {
    const kw = search.trim().toLowerCase();
    return db.materials.filter((m) => {
      if (categoryFilter !== 'all' && m.category !== categoryFilter) return false;
      if (favOnly && !m.isFavorite) return false;
      if (kw) {
        const hay = `${m.name} ${m.brand} ${m.model} ${m.spec} ${m.category} ${m.color}`.toLowerCase();
        if (!hay.includes(kw)) return false;
      }
      return true;
    });
  }, [db.materials, categoryFilter, favOnly, search]);

  const filteredAccessories = useMemo(() => {
    const kw = search.trim().toLowerCase();
    return db.accessories.filter((a) => {
      if (categoryFilter !== 'all' && a.category !== categoryFilter) return false;
      if (favOnly && !a.isFavorite) return false;
      if (kw) {
        const hay = `${a.name} ${a.brand} ${a.model} ${a.spec} ${a.category}`.toLowerCase();
        if (!hay.includes(kw)) return false;
      }
      return true;
    });
  }, [db.accessories, categoryFilter, favOnly, search]);

  const handleCsvExport = () => {
    const csv = exportMaterialsToCsv(db.materials);
    downloadTextFile(csv, `智报价Pro-材料价格库-${new Date().toISOString().slice(0, 10)}.csv`, 'text/csv;charset=utf-8');
    showToast(`已导出 ${db.materials.length} 条材料到 CSV`, 'success');
  };

  const handleCsvImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const { materials, errors } = importMaterialsFromCsv(text);
    if (materials.length === 0) {
      showToast(errors[0] || '未能解析到有效材料行', 'error');
    } else {
      await saveMaterialsBatch([...materials, ...db.materials]);
      showToast(
        `成功导入 ${materials.length} 条材料${errors.length > 0 ? `（跳过 ${errors.length} 行异常）` : ''}`,
        'success',
      );
    }
    e.target.value = '';
  };

  const handleBatchPriceApply = async () => {
    const delta = Number(batchDelta);
    if (!Number.isFinite(delta) || delta === 0) {
      showToast('请输入非零调价幅度', 'warning');
      return;
    }
    const adjust = (price: number) => {
      if (batchMode === 'percent') {
        return Math.max(0, roundMoney(price * (1 + delta / 100)));
      }
      return Math.max(0, roundMoney(price + delta));
    };

    const next = db.materials.map((m) => {
      if (batchCategory !== 'all' && m.category !== batchCategory) return m;
      return {
        ...m,
        salePrice: batchTarget === 'sale' || batchTarget === 'both' ? adjust(m.salePrice) : m.salePrice,
        costPrice: batchTarget === 'cost' || batchTarget === 'both' ? adjust(m.costPrice) : m.costPrice,
        updatedAt: new Date().toISOString(),
      };
    });
    await saveMaterialsBatch(next);
    setBatchModalOpen(false);
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#0F294A] tracking-tight">材料与配件价格库</h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            更新价格仅影响新报价，历史报价单永久保留当时价格快照
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => setActiveTab('templates')}
            className="lg:hidden inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-700"
          >
            <Layers className="w-3.5 h-3.5" /> 产品模板
          </button>
          {subTab === 'materials' && (
            <>
              <button
                type="button"
                onClick={() => setBatchModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" /> 批量调价
              </button>
              <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer">
                <Upload className="w-3.5 h-3.5" /> CSV 导入
                <input type="file" accept=".csv,text/csv" onChange={handleCsvImport} className="hidden" />
              </label>
              <button
                type="button"
                onClick={handleCsvExport}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" /> CSV 导出
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => {
              if (subTab === 'materials') {
                setEditingMat({
                  id: generateId('mat'),
                  name: '',
                  category: '铝合金型材',
                  brand: '',
                  model: '',
                  spec: '',
                  color: '',
                  unit: '㎡',
                  costPrice: 0,
                  salePrice: 0,
                  defaultWasteRate: 5,
                  notes: '',
                  isFavorite: false,
                  isDemo: false,
                  updatedAt: new Date().toISOString(),
                });
              } else {
                setEditingAcc({
                  id: generateId('acc'),
                  name: '',
                  category: '五金配件',
                  brand: '',
                  model: '',
                  spec: '',
                  unit: '套',
                  costPrice: 0,
                  salePrice: 0,
                  notes: '',
                  isFavorite: false,
                  isDemo: false,
                  updatedAt: new Date().toISOString(),
                });
              }
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer"
          >
            <Plus className="w-4 h-4" /> 新增{subTab === 'materials' ? '材料' : '配件'}
          </button>
        </div>
      </div>

      {/* Sub-tabs & Search */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="inline-flex rounded-xl bg-slate-100 p-1 text-xs font-bold self-start">
            <button
              type="button"
              onClick={() => {
                setSubTab('materials');
                setCategoryFilter('all');
              }}
              className={`px-4 py-1.5 rounded-lg cursor-pointer ${
                subTab === 'materials' ? 'bg-white text-[#0F294A] shadow-xs' : 'text-slate-600'
              }`}
            >
              材料库 ({db.materials.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setSubTab('accessories');
                setCategoryFilter('all');
              }}
              className={`px-4 py-1.5 rounded-lg cursor-pointer ${
                subTab === 'accessories' ? 'bg-white text-[#0F294A] shadow-xs' : 'text-slate-600'
              }`}
            >
              配件库 ({db.accessories.length})
            </button>
          </div>

          <div className="flex items-center gap-2 flex-1 sm:max-w-md">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="搜索名称、品牌、型号、规格..."
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>
            <button
              type="button"
              onClick={() => setFavOnly((v) => !v)}
              className={`px-3 py-2 rounded-xl border text-xs font-semibold shrink-0 cursor-pointer ${
                favOnly ? 'bg-amber-50 border-amber-300 text-amber-800' : 'border-slate-200 text-slate-600'
              }`}
            >
              收藏
            </button>
          </div>
        </div>

        {/* Category Pills */}
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setCategoryFilter('all')}
            className={`px-2.5 py-1 rounded-lg text-xs font-medium cursor-pointer ${
              categoryFilter === 'all' ? 'bg-[#0F294A] text-white' : 'bg-slate-100 text-slate-600'
            }`}
          >
            全部分类
          </button>
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`px-2.5 py-1 rounded-lg text-xs font-medium cursor-pointer ${
                categoryFilter === cat ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Materials / Accessories List */}
      <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
        {subTab === 'materials' ? (
          <>
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500">
                    <th className="py-3 px-4">材料名称 / 品牌型号</th>
                    <th className="py-3 px-4">分类</th>
                    <th className="py-3 px-4">规格 / 颜色</th>
                    <th className="py-3 px-4 text-right">采购成本</th>
                    <th className="py-3 px-4 text-right">对外销售价</th>
                    <th className="py-3 px-4 text-center">默认损耗</th>
                    <th className="py-3 px-4 text-right">操作</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filteredMaterials.map((m) => (
                    <tr key={m.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => saveMaterial({ ...m, isFavorite: !m.isFavorite })}
                            className="cursor-pointer"
                          >
                            <Star className={`w-4 h-4 ${m.isFavorite ? 'fill-amber-400 text-amber-400' : 'text-slate-300'}`} />
                          </button>
                          <div>
                            <div className="font-semibold text-slate-900">
                              {m.name}
                              {m.isDemo && (
                                <span className="ml-1.5 text-[10px] px-1.5 py-0.5 rounded bg-blue-50 text-blue-600">
                                  示例价
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-slate-500">
                              {[m.brand, m.model].filter(Boolean).join(' · ') || '—'}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600">{m.category}</td>
                      <td className="py-3 px-4 text-xs text-slate-600">
                        {[m.spec, m.color].filter(Boolean).join(' / ') || '—'}
                      </td>
                      <td className="py-3 px-4 text-right font-semibold text-emerald-700 tabular-nums">
                        {formatMoney(m.costPrice)}/{m.unit}
                      </td>
                      <td className="py-3 px-4 text-right font-bold text-[#0F294A] tabular-nums">
                        {formatMoney(m.salePrice)}/{m.unit}
                      </td>
                      <td className="py-3 px-4 text-center text-xs tabular-nums">{m.defaultWasteRate}%</td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setEditingMat(structuredClone(m))}
                          className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteMaterial(m.id)}
                          className="p-1.5 rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards */}
            <div className="md:hidden divide-y divide-slate-100">
              {filteredMaterials.map((m) => (
                <div key={m.id} className="p-4 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-bold text-sm text-slate-900">{m.name}</div>
                      <div className="text-xs text-slate-500">
                        {m.category} · {[m.brand, m.spec, m.color].filter(Boolean).join(' ')}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-bold text-sm text-[#0F294A] tabular-nums">
                        {formatMoney(m.salePrice)}/{m.unit}
                      </div>
                      <div className="text-[11px] text-emerald-700 tabular-nums">成本 {formatMoney(m.costPrice)}</div>
                    </div>
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingMat(structuredClone(m))}
                      className="px-3 py-1 rounded-lg bg-slate-100 text-xs font-medium"
                    >
                      编辑
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteMaterial(m.id)}
                      className="px-3 py-1 rounded-lg bg-rose-50 text-rose-600 text-xs font-medium"
                    >
                      删除
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </>
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredAccessories.map((a) => (
              <div key={a.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70">
                <div className="flex items-start gap-2.5">
                  <button
                    type="button"
                    onClick={() => saveAccessory({ ...a, isFavorite: !a.isFavorite })}
                    className="mt-0.5 cursor-pointer"
                  >
                    <Star className={`w-4 h-4 ${a.isFavorite ? 'fill-amber-400 text-amber-400' : 'text-slate-300'}`} />
                  </button>
                  <div>
                    <div className="font-bold text-sm text-slate-900">
                      {a.name}{' '}
                      <span className="text-xs font-normal px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 ml-1">
                        {a.category}
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {[a.brand, a.model, a.spec, a.notes].filter(Boolean).join(' · ')}
                    </div>
                  </div>
                </div>
                <div className="flex items-center justify-between sm:justify-end gap-4">
                  <div className="text-right tabular-nums">
                    <div className="text-sm font-bold text-[#0F294A]">
                      售 {formatMoney(a.salePrice)}/{a.unit}
                    </div>
                    <div className="text-xs text-emerald-700">成本 {formatMoney(a.costPrice)}</div>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setEditingAcc(structuredClone(a))}
                      className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteAccessory(a.id)}
                      className="p-1.5 rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* EDIT MATERIAL MODAL */}
      {editingMat && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4" onClick={() => setEditingMat(null)}>
          <div className="bg-white rounded-2xl max-w-lg w-full p-5 space-y-3.5 shadow-xl max-h-[85vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <h3 className="text-base font-bold text-slate-900">编辑材料信息</h3>
              <button type="button" onClick={() => setEditingMat(null)} className="p-1 text-slate-400 cursor-pointer"><X className="w-5 h-5" /></button>
            </div>
            <div className="grid grid-cols-2 gap-3 text-sm">
              <div className="col-span-2">
                <label className="block text-xs font-semibold text-slate-600 mb-1">材料名称 *</label>
                <input type="text" value={editingMat.name} onChange={(e) => setEditingMat({ ...editingMat, name: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">分类（可手输自定义）</label>
                <input type="text" value={editingMat.category} onChange={(e) => setEditingMat({ ...editingMat, category: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">计价单位</label>
                <select value={editingMat.unit} onChange={(e) => setEditingMat({ ...editingMat, unit: e.target.value as MaterialUnit })} className="w-full px-2.5 py-2 rounded-lg border border-slate-200 bg-white">
                  {UNITS.map((u) => <option key={u} value={u}>{u}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">品牌</label>
                <input type="text" value={editingMat.brand} onChange={(e) => setEditingMat({ ...editingMat, brand: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">型号</label>
                <input type="text" value={editingMat.model} onChange={(e) => setEditingMat({ ...editingMat, model: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">规格</label>
                <input type="text" value={editingMat.spec} onChange={(e) => setEditingMat({ ...editingMat, spec: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">颜色</label>
                <input type="text" value={editingMat.color} onChange={(e) => setEditingMat({ ...editingMat, color: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-emerald-700 mb-1">采购成本(元)</label>
                <input type="number" inputMode="decimal" value={editingMat.costPrice} onChange={(e) => setEditingMat({ ...editingMat, costPrice: Number(e.target.value) })} className="w-full px-3 py-2 rounded-lg border border-emerald-200 tabular-nums" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-blue-700 mb-1">对外销售价(元)</label>
                <input type="number" inputMode="decimal" value={editingMat.salePrice} onChange={(e) => setEditingMat({ ...editingMat, salePrice: Number(e.target.value) })} className="w-full px-3 py-2 rounded-lg border border-blue-200 tabular-nums" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">默认损耗率(%)</label>
                <input type="number" inputMode="decimal" value={editingMat.defaultWasteRate} onChange={(e) => setEditingMat({ ...editingMat, defaultWasteRate: Number(e.target.value) })} className="w-full px-3 py-2 rounded-lg border border-slate-200 tabular-nums" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">备注</label>
                <input type="text" value={editingMat.notes} onChange={(e) => setEditingMat({ ...editingMat, notes: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200" />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditingMat(null)} className="px-4 py-2 rounded-lg bg-slate-100 text-xs font-semibold cursor-pointer">取消</button>
              <button type="button" disabled={!editingMat.name.trim()} onClick={async () => { await saveMaterial({ ...editingMat, isDemo: false }); setEditingMat(null); }} className="px-4 py-2 rounded-lg bg-blue-600 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer">保存材料</button>
            </div>
          </div>
        </div>
      )}

      {/* EDIT ACCESSORY MODAL */}
      {editingAcc && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4" onClick={() => setEditingAcc(null)}>
          <div className="bg-white rounded-2xl max-w-lg w-full p-5 space-y-3.5 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <h3 className="text-base font-bold text-slate-900">编辑配件信息</h3>
              <button type="button" onClick={() => setEditingAcc(null)} className="p-1 text-slate-400 cursor-pointer"><X className="w-5 h-5" /></button>
            </div>
            <div className="grid grid-cols-2 gap-3 text-sm">
              <div className="col-span-2">
                <label className="block text-xs font-semibold text-slate-600 mb-1">配件名称 *</label>
                <input type="text" value={editingAcc.name} onChange={(e) => setEditingAcc({ ...editingAcc, name: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">分类</label>
                <input type="text" value={editingAcc.category} onChange={(e) => setEditingAcc({ ...editingAcc, category: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">单位</label>
                <select value={editingAcc.unit} onChange={(e) => setEditingAcc({ ...editingAcc, unit: e.target.value as MaterialUnit })} className="w-full px-2.5 py-2 rounded-lg border border-slate-200 bg-white">
                  {UNITS.map((u) => <option key={u} value={u}>{u}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-emerald-700 mb-1">采购成本(元)</label>
                <input type="number" inputMode="decimal" value={editingAcc.costPrice} onChange={(e) => setEditingAcc({ ...editingAcc, costPrice: Number(e.target.value) })} className="w-full px-3 py-2 rounded-lg border border-emerald-200 tabular-nums" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-blue-700 mb-1">销售单价(元)</label>
                <input type="number" inputMode="decimal" value={editingAcc.salePrice} onChange={(e) => setEditingAcc({ ...editingAcc, salePrice: Number(e.target.value) })} className="w-full px-3 py-2 rounded-lg border border-blue-200 tabular-nums" />
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-semibold text-slate-600 mb-1">品牌 / 规格备注</label>
                <input type="text" value={editingAcc.spec} onChange={(e) => setEditingAcc({ ...editingAcc, spec: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200" />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditingAcc(null)} className="px-4 py-2 rounded-lg bg-slate-100 text-xs font-semibold cursor-pointer">取消</button>
              <button type="button" disabled={!editingAcc.name.trim()} onClick={async () => { await saveAccessory({ ...editingAcc, isDemo: false }); setEditingAcc(null); }} className="px-4 py-2 rounded-lg bg-blue-600 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer">保存配件</button>
            </div>
          </div>
        </div>
      )}

      {/* BATCH PRICE ADJUST MODAL */}
      {batchModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4" onClick={() => setBatchModalOpen(false)}>
          <div className="bg-white rounded-2xl max-w-md w-full p-5 space-y-4 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-base font-bold text-slate-900">批量调整材料价格</h3>
            <div className="space-y-3 text-sm">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">作用分类</label>
                <select value={batchCategory} onChange={(e) => setBatchCategory(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white">
                  <option value="all">全部材料</option>
                  {categories.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">调整对象</label>
                  <select value={batchTarget} onChange={(e) => setBatchTarget(e.target.value as 'sale' | 'cost' | 'both')} className="w-full px-2.5 py-2 rounded-lg border border-slate-200 bg-white">
                    <option value="sale">仅对外销售价</option>
                    <option value="cost">仅采购成本</option>
                    <option value="both">同时调整</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">调价方式</label>
                  <select value={batchMode} onChange={(e) => setBatchMode(e.target.value as 'percent' | 'fixed')} className="w-full px-2.5 py-2 rounded-lg border border-slate-200 bg-white">
                    <option value="percent">按百分比 (%)</option>
                    <option value="fixed">固定增减 (元)</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  增减幅度（正数涨价，负数降价）
                </label>
                <input type="number" inputMode="decimal" value={batchDelta} onChange={(e) => setBatchDelta(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-200 tabular-nums" />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setBatchModalOpen(false)} className="px-4 py-2 rounded-lg bg-slate-100 text-xs font-semibold cursor-pointer">取消</button>
              <button type="button" onClick={handleBatchPriceApply} className="px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold cursor-pointer">确认批量调价</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
