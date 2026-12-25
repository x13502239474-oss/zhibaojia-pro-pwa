import React, { useEffect, useMemo, useState } from 'react';
import {
  Download,
  Copy,
  Share2,
  Printer,
  ZoomIn,
  ZoomOut,
  X,
  RefreshCw,
  CheckCircle2,
  Smartphone,
  ShieldCheck,
  AlertTriangle,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { QUOTE_THEME_LIST } from '../data/themes';
import { calculateQuote } from '../engine/pricingEngine';
import {
  openPrintableQuoteWindow,
  RenderedQuoteResult,
  renderQuoteToCanvasImages,
  resolveCompanyQrDataUrl,
} from '../engine/canvasQuoteRenderer';
import { QuoteThemeId } from '../types/models';
import {
  copyImageDataUrlToClipboard,
  downloadDataUrl,
  isIosDevice,
  shareImageDataUrl,
} from '../utils/fileHelpers';

export const QuoteDesignerPage: React.FC = () => {
  const { db, activeCompany, designerQuoteId, setDesignerQuoteId, updateSettings, showToast, setActiveTab } = useApp();
  const prefs = db.settings.designPreferences;

  const selectedQuote = useMemo(() => {
    if (designerQuoteId) {
      const found = db.quotes.find((q) => q.id === designerQuoteId);
      if (found) return found;
    }
    return db.quotes[0] || null;
  }, [db.quotes, designerQuoteId]);

  const quoteCompany = useMemo(() => {
    if (!selectedQuote) return activeCompany;
    return db.companies.find((c) => c.id === selectedQuote.companyProfileId) || activeCompany;
  }, [selectedQuote, db.companies, activeCompany]);

  const calc = useMemo(() => {
    if (!selectedQuote) return null;
    return calculateQuote(selectedQuote, db.settings);
  }, [selectedQuote, db.settings]);

  const [exportWidth, setExportWidth] = useState<1200 | 1800 | 2400>(prefs.defaultExportWidth || 1800);
  const [rendering, setRendering] = useState(false);
  const [rendered, setRendered] = useState<RenderedQuoteResult | null>(null);
  const [renderError, setRenderError] = useState<string | null>(null);
  const [zoomModalIndex, setZoomModalIndex] = useState<number | null>(null);
  const [zoomScale, setZoomScale] = useState(1);

  const ios = useMemo(() => isIosDevice(), []);

  // Re-render HD Canvas image whenever quote, theme, company or prefs change
  useEffect(() => {
    if (!selectedQuote || !calc) {
      setRendered(null);
      return;
    }
    let cancelled = false;
    setRendering(true);
    setRenderError(null);

    const timer = setTimeout(() => {
      renderQuoteToCanvasImages({
        quote: { ...selectedQuote, themeId: prefs.activeThemeId },
        calc,
        company: quoteCompany,
        prefs,
        exportWidth,
      })
        .then((res) => {
          if (!cancelled) setRendered(res);
        })
        .catch((err) => {
          if (!cancelled) {
            setRenderError(err instanceof Error ? err.message : '报价单长图渲染失败');
          }
        })
        .finally(() => {
          if (!cancelled) setRendering(false);
        });
    }, 120);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [selectedQuote, calc, quoteCompany, prefs, exportWidth]);

  const updateDesign = (patch: Partial<typeof prefs>) => {
    updateSettings((prev) => ({
      ...prev,
      designPreferences: {
        ...prev.designPreferences,
        ...patch,
      },
    }));
  };

  const handleDownloadAll = (format: 'png' | 'jpeg') => {
    if (!rendered || !selectedQuote) return;
    rendered.pages.forEach((p) => {
      const suffix = rendered.pages.length > 1 ? `-P${p.pageIndex}` : '';
      const filename = `${selectedQuote.quoteNo}-${selectedQuote.customerName || '报价单'}${suffix}.${format}`;
      downloadDataUrl(format === 'png' ? p.pngDataUrl : p.jpegDataUrl, filename);
    });
    if (ios) {
      showToast('已触发导出；若 iPhone 未直接入相册，请点开预览图并长按保存到相册', 'info');
    } else {
      showToast(`已导出 ${rendered.pages.length} 张高清 ${format.toUpperCase()} 报价单长图`, 'success');
    }
  };

  const handleCopyFirst = async () => {
    if (!rendered || !rendered.pages[0]) return;
    const res = await copyImageDataUrlToClipboard(rendered.pages[0].pngDataUrl);
    showToast(res.message, res.ok ? 'success' : 'warning');
  };

  const handleShareFirst = async () => {
    if (!rendered || !rendered.pages[0] || !selectedQuote) return;
    const res = await shareImageDataUrl(
      rendered.pages[0].pngDataUrl,
      `${selectedQuote.quoteNo}.png`,
      `${quoteCompany.name} 报价单 ${selectedQuote.quoteNo}`,
    );
    showToast(res.message, res.ok ? 'success' : 'info');
  };

  const handlePrintPdf = async () => {
    if (!selectedQuote || !calc) return;
    const qrDataUrl = await resolveCompanyQrDataUrl(quoteCompany);
    openPrintableQuoteWindow({
      quote: { ...selectedQuote, themeId: prefs.activeThemeId },
      calc,
      company: quoteCompany,
      prefs,
      qrDataUrl,
    });
  };

  if (!selectedQuote) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-3">
        <p className="text-sm text-slate-600">暂无可用于生成长图的报价单，请先新建一份报价。</p>
        <button
          type="button"
          onClick={() => setActiveTab('builder')}
          className="px-4 py-2 rounded-xl bg-blue-600 text-white text-sm font-semibold cursor-pointer"
        >
          前往新建报价
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#0F294A] tracking-tight">
            高清报价单长图工作室
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            独立 HTML5 Canvas 排版引擎 · 6 套商务模板 · 专为微信直发与 iPhone 长按保存优化
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800">
            <ShieldCheck className="w-4 h-4" /> 已自动隐藏内部成本与毛利
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* LEFT CONTROLS (5 cols) */}
        <div className="xl:col-span-5 space-y-4">
          {/* Quote Selector */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs space-y-3">
            <label className="block text-xs font-bold text-slate-700">1. 选择要导出的报价单</label>
            <select
              value={selectedQuote.id}
              onChange={(e) => setDesignerQuoteId(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-medium"
            >
              {db.quotes.map((q) => (
                <option key={q.id} value={q.id}>
                  {q.quoteNo} · {q.customerName || '未填客户'} · {q.projectName || q.quoteDate}
                </option>
              ))}
            </select>
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>调用企业资料：{quoteCompany.name}</span>
              <button
                type="button"
                onClick={() => setActiveTab('company')}
                className="text-blue-600 hover:underline font-medium cursor-pointer"
              >
                修改Logo/二维码 →
              </button>
            </div>
          </div>

          {/* 6 Professional Templates */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs space-y-3">
            <div className="text-xs font-bold text-slate-700">2. 选择专业报价单模板（6 套商务风格）</div>
            <div className="grid grid-cols-2 gap-2.5">
              {QUOTE_THEME_LIST.map((theme) => {
                const active = prefs.activeThemeId === theme.id;
                return (
                  <button
                    key={theme.id}
                    type="button"
                    onClick={() =>
                      updateDesign({
                        activeThemeId: theme.id as QuoteThemeId,
                        customPrimaryColor: '',
                        customTitleColor: '',
                        tableStyleOverride: undefined,
                      })
                    }
                    className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                      active
                        ? 'border-blue-600 bg-blue-50/50 ring-2 ring-blue-600/20'
                        : 'border-slate-200 hover:border-slate-300 bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <div className="flex items-center gap-1.5">
                        <span
                          className="w-4 h-4 rounded-full border border-slate-200 shrink-0"
                          style={{ backgroundColor: theme.primaryColor }}
                        />
                        <span className="text-xs font-bold text-slate-900">{theme.name}</span>
                      </div>
                      {active && <CheckCircle2 className="w-3.5 h-3.5 text-blue-600 shrink-0" />}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-1 line-clamp-1">{theme.subtitle}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Custom Styling & Field Toggles */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs space-y-4">
            <div className="text-xs font-bold text-slate-700">3. 模板自定义与显示字段</div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">报价单主标题</label>
                <input
                  type="text"
                  value={prefs.quoteTitle}
                  onChange={(e) => updateDesign({ quoteTitle: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">表格样式</label>
                <select
                  value={prefs.tableStyleOverride || 'striped'}
                  onChange={(e) =>
                    updateDesign({ tableStyleOverride: e.target.value as 'bordered' | 'minimal' | 'striped' })
                  }
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-200 bg-white text-sm"
                >
                  <option value="striped">斑马纹商务风</option>
                  <option value="bordered">工程网格线框</option>
                  <option value="minimal">极简横线风</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">自定义品牌主色</label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={prefs.customPrimaryColor || '#0F294A'}
                    onChange={(e) => updateDesign({ customPrimaryColor: e.target.value })}
                    className="w-9 h-9 rounded-lg border border-slate-200 cursor-pointer"
                  />
                  <button
                    type="button"
                    onClick={() => updateDesign({ customPrimaryColor: '', customTitleColor: '' })}
                    className="text-xs text-slate-500 hover:text-blue-600 cursor-pointer"
                  >
                    恢复模板默认色
                  </button>
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">导出清晰度宽度</label>
                <select
                  value={exportWidth}
                  onChange={(e) => {
                    const w = Number(e.target.value) as 1200 | 1800 | 2400;
                    setExportWidth(w);
                    updateDesign({ defaultExportWidth: w });
                  }}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-200 bg-white text-sm"
                >
                  <option value={1200}>标准清晰度 (1200px)</option>
                  <option value={1800}>高清微信推荐 (1800px)</option>
                  <option value={2400}>超高清印刷级 (2400px)</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">页脚声明条款</label>
              <input
                type="text"
                value={prefs.footerTerms}
                onChange={(e) => updateDesign({ footerTerms: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
              />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 pt-1 text-xs">
              {(
                [
                  ['showUnitPrice', '显示单价'],
                  ['showDimensions', '显示尺寸'],
                  ['showArea', '显示面积'],
                  ['showDiscount', '显示优惠'],
                  ['showProductImage', '显示产品图'],
                  ['showCustomerAddress', '显示客户地址'],
                  ['showTaxLine', '显示税费栏'],
                ] as const
              ).map(([key, label]) => (
                <label key={key} className="inline-flex items-center gap-2 text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(prefs[key])}
                    onChange={(e) => updateDesign({ [key]: e.target.checked })}
                    className="rounded border-slate-300 text-blue-600"
                  />
                  <span>{label}</span>
                </label>
              ))}
            </div>
          </div>

          {/* Export Actions */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs space-y-2.5">
            <div className="text-xs font-bold text-slate-700">4. 导出与微信发送</div>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={!rendered}
                onClick={() => handleDownloadAll('png')}
                className="py-3 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-sm font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Download className="w-4 h-4" /> 保存高清 PNG
              </button>
              <button
                type="button"
                disabled={!rendered}
                onClick={() => handleDownloadAll('jpeg')}
                className="py-3 rounded-xl bg-[#0F294A] hover:bg-[#173966] disabled:opacity-50 text-white text-sm font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Download className="w-4 h-4" /> 保存 JPEG
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                disabled={!rendered}
                onClick={handleCopyFirst}
                className="py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" /> 复制图片
              </button>
              <button
                type="button"
                disabled={!rendered}
                onClick={handleShareFirst}
                className="py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5" /> 系统分享
              </button>
              <button
                type="button"
                onClick={handlePrintPdf}
                className="py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" /> 打印 / PDF
              </button>
            </div>
            <div className="p-2.5 rounded-xl bg-blue-50/70 text-[11px] text-blue-900 flex items-start gap-2">
              <Smartphone className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
              <span>
                iPhone / 微信内使用提示：点击右侧预览图可放大，<strong>直接长按图片即可「存储到照片」或转发微信好友</strong>。
              </span>
            </div>
          </div>
        </div>

        {/* RIGHT LIVE CANVAS PREVIEW (7 cols) */}
        <div className="xl:col-span-7 bg-slate-200/70 border border-slate-300/70 rounded-2xl p-3 sm:p-5 space-y-3">
          <div className="flex items-center justify-between text-xs text-slate-600">
            <span className="font-semibold">
              实时高清长图预览
              {rendered &&
                ` · ${rendered.pages[0]?.width} × ${rendered.pages[0]?.height}px${
                  rendered.isSegmented ? `（已自动分为 ${rendered.pages.length} 段防内存溢出）` : ''
                }`}
            </span>
            {rendering && (
              <span className="inline-flex items-center gap-1 text-blue-700 font-medium">
                <RefreshCw className="w-3.5 h-3.5 animate-spin" /> 渲染中...
              </span>
            )}
          </div>

          {rendered?.isSegmented && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>
                当前报价单产品较多，系统已自动按安全画布尺寸拆分为 {rendered.pages.length} 张高清长图，防止手机浏览器导出空白图。
              </span>
            </div>
          )}

          {renderError && (
            <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
              {renderError}
            </div>
          )}

          {rendered && (
            <div className="space-y-4">
              {rendered.pages.map((page, idx) => (
                <div key={page.pageIndex} className="bg-white rounded-xl shadow-md overflow-hidden border border-slate-200">
                  {rendered.pages.length > 1 && (
                    <div className="px-3 py-2 bg-slate-50 border-b border-slate-100 flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-700">
                        第 {page.pageIndex} / {page.totalPages} 段 ({page.width}×{page.height}px)
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          downloadDataUrl(page.pngDataUrl, `${selectedQuote.quoteNo}-P${page.pageIndex}.png`)
                        }
                        className="text-blue-600 font-semibold hover:underline cursor-pointer"
                      >
                        单独下载本段
                      </button>
                    </div>
                  )}
                  <div
                    className="relative group cursor-zoom-in"
                    onClick={() => {
                      setZoomModalIndex(idx);
                      setZoomScale(1);
                    }}
                  >
                    <img
                      src={page.pngDataUrl}
                      alt={`报价单高清长图 第${page.pageIndex}页`}
                      className="w-full h-auto block select-auto"
                    />
                    <div className="absolute top-3 right-3 px-2.5 py-1.5 rounded-lg bg-slate-900/70 text-white text-xs font-medium opacity-90 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity flex items-center gap-1">
                      <ZoomIn className="w-3.5 h-3.5" /> 点击放大 / 长按保存
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* FULLSCREEN ZOOM & IPHONE LONG-PRESS SAVE MODAL */}
      {zoomModalIndex !== null && rendered && rendered.pages[zoomModalIndex] && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/90 flex flex-col"
          onClick={() => setZoomModalIndex(null)}
        >
          <div
            className="px-4 py-3 bg-slate-900 text-white flex items-center justify-between gap-2 pt-safe"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="text-xs sm:text-sm font-medium">
              长按图片可直接保存到手机相册 · 缩放 {Math.round(zoomScale * 100)}%
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setZoomScale((s) => Math.max(0.5, s - 0.25))}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 cursor-pointer"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setZoomScale((s) => Math.min(2.5, s + 0.25))}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 cursor-pointer"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setZoomModalIndex(null)}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
          <div
            className="flex-1 overflow-auto p-4 flex justify-center items-start"
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src={rendered.pages[zoomModalIndex].pngDataUrl}
              alt="高清长图放大预览"
              style={{ width: `${zoomScale * 100}%`, maxWidth: `${zoomScale * 960}px` }}
              className="rounded-lg shadow-2xl"
            />
          </div>
        </div>
      )}
    </div>
  );
};
