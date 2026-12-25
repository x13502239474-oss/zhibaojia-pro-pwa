import React, { useEffect, useState } from 'react';
import {
  LayoutDashboard,
  PlusCircle,
  Layers,
  Package,
  FileText,
  Users,
  TrendingUp,
  Image as ImageIcon,
  Building2,
  Database,
  WifiOff,
  Download,
  Settings,
  X,
  CheckCircle2,
  AlertTriangle,
  Info,
  XCircle,
} from 'lucide-react';
import { NavTab, useApp } from '../context/AppContext';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const DESKTOP_NAV: Array<{ id: NavTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'dashboard', label: '报价工作台', icon: LayoutDashboard },
  { id: 'builder', label: '新建报价', icon: PlusCircle },
  { id: 'templates', label: '产品模板', icon: Layers },
  { id: 'materials', label: '材料与配件库', icon: Package },
  { id: 'quotes', label: '报价记录', icon: FileText },
  { id: 'customers', label: '客户管理', icon: Users },
  { id: 'profit', label: '利润分析', icon: TrendingUp },
  { id: 'designer', label: '报价单设计', icon: ImageIcon },
  { id: 'company', label: '企业资料', icon: Building2 },
  { id: 'data', label: '数据管理', icon: Database },
];

export const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { activeTab, setActiveTab, isOnline, activeCompany, toasts, db, startNewQuote, editingQuote } = useApp();
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const handleInstallPwa = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    setInstallPrompt(null);
  };

  const handleNavClick = (tab: NavTab) => {
    if (tab === 'builder' && !editingQuote) {
      startNewQuote();
    } else {
      setActiveTab(tab);
    }
    setMobileMoreOpen(false);
  };

  const isMobileSettingsActive = ['customers', 'profit', 'designer', 'company', 'data'].includes(activeTab);
  const isMobileProductsActive = activeTab === 'materials' || activeTab === 'templates';

  const hasDemoData =
    db.quotes.some((q) => q.isDemo) || db.materials.some((m) => m.isDemo) || db.companies.some((c) => c.isDemo);

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {/* DESKTOP LEFT SIDEBAR */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-[#0F294A] text-white border-r border-slate-800/40 z-30">
        {/* Brand Header */}
        <div className="px-5 py-5 border-b border-white/10">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-600 flex items-center justify-center shadow-sm shrink-0 font-bold text-lg">
              智
            </div>
            <div className="min-w-0">
              <div className="font-bold text-base tracking-tight leading-tight flex items-center gap-1.5">
                智报价 Pro
              </div>
              <div className="text-[11px] text-blue-200/80 truncate mt-0.5">
                非标产品报价与长图工作台
              </div>
            </div>
          </div>
          <div className="mt-3 px-2.5 py-1.5 rounded-lg bg-white/8 text-[11px] text-blue-100/90 flex items-center justify-between gap-2">
            <span className="truncate">{activeCompany.name}</span>
            {!isOnline && (
              <span className="shrink-0 inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-200 text-[10px]">
                <WifiOff className="w-3 h-3" /> 离线
              </span>
            )}
          </div>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {DESKTOP_NAV.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-slate-200/85 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
                {item.id === 'quotes' && db.quotes.length > 0 && (
                  <span
                    className={`ml-auto text-xs px-1.5 py-0.5 rounded-full tabular-nums ${
                      active ? 'bg-white/20 text-white' : 'bg-white/10 text-blue-200'
                    }`}
                  >
                    {db.quotes.length}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Bottom PWA Status & Install */}
        <div className="p-3 border-t border-white/10 space-y-2">
          {installPrompt && (
            <button
              type="button"
              onClick={handleInstallPwa}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              安装到桌面独立运行
            </button>
          )}
          <div className="px-2 py-1 text-[11px] text-slate-300/75 flex items-center justify-between">
            <span>本地离线引擎就绪</span>
            <span className={`w-2 h-2 rounded-full ${isOnline ? 'bg-emerald-400' : 'bg-amber-400'}`} />
          </div>
        </div>
      </aside>

      {/* MAIN CONTENT AREA */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* MOBILE TOP BAR */}
        <header className="lg:hidden sticky top-0 z-20 bg-[#0F294A] text-white pt-safe shadow-sm">
          <div className="h-13 px-4 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-7 h-7 rounded-lg bg-blue-600 flex items-center justify-center font-bold text-sm shrink-0">
                智
              </div>
              <div className="min-w-0">
                <div className="text-sm font-bold leading-tight truncate">
                  {DESKTOP_NAV.find((n) => n.id === activeTab)?.label || '智报价 Pro'}
                </div>
                <div className="text-[10px] text-blue-200/80 truncate">{activeCompany.name}</div>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {!isOnline && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-200 text-[11px]">
                  <WifiOff className="w-3 h-3" /> 离线
                </span>
              )}
              {hasDemoData && (
                <button
                  type="button"
                  onClick={() => setActiveTab('data')}
                  className="px-2 py-0.5 rounded-full bg-blue-500/25 text-blue-100 text-[11px]"
                >
                  含示例数据
                </button>
              )}
              {installPrompt && (
                <button
                  type="button"
                  onClick={handleInstallPwa}
                  className="px-2 py-1 rounded-md bg-blue-600 text-white text-xs font-medium"
                >
                  安装
                </button>
              )}
            </div>
          </div>
        </header>

        {/* WORKSPACE BODY */}
        <main className="flex-1 w-full max-w-[1440px] mx-auto px-3.5 sm:px-6 lg:px-8 py-4 sm:py-6 bottom-nav-clearance lg:pb-8 min-w-0">
          {children}
        </main>
      </div>

      {/* MOBILE BOTTOM NAVIGATION (5 TABS) */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 bg-white/95 backdrop-blur border-t border-slate-200 z-30 pb-safe">
        <div className="grid grid-cols-5 h-15">
          <button
            type="button"
            onClick={() => handleNavClick('dashboard')}
            className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
              activeTab === 'dashboard' ? 'text-blue-600' : 'text-slate-500'
            }`}
          >
            <LayoutDashboard className="w-5 h-5" />
            <span>工作台</span>
          </button>

          <button
            type="button"
            onClick={() => handleNavClick('builder')}
            className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
              activeTab === 'builder' ? 'text-blue-600' : 'text-slate-500'
            }`}
          >
            <PlusCircle className="w-5 h-5" />
            <span>新建报价</span>
          </button>

          <button
            type="button"
            onClick={() => handleNavClick('quotes')}
            className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
              activeTab === 'quotes' ? 'text-blue-600' : 'text-slate-500'
            }`}
          >
            <FileText className="w-5 h-5" />
            <span>报价记录</span>
          </button>

          <button
            type="button"
            onClick={() => handleNavClick('materials')}
            className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
              isMobileProductsActive ? 'text-blue-600' : 'text-slate-500'
            }`}
          >
            <Package className="w-5 h-5" />
            <span>产品库</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileMoreOpen(true)}
            className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
              isMobileSettingsActive || mobileMoreOpen ? 'text-blue-600' : 'text-slate-500'
            }`}
          >
            <Settings className="w-5 h-5" />
            <span>设置</span>
          </button>
        </div>
      </nav>

      {/* MOBILE "设置 & 更多功能" SHEET */}
      {mobileMoreOpen && (
        <div
          className="lg:hidden fixed inset-0 z-40 bg-slate-900/45 flex items-end"
          onClick={() => setMobileMoreOpen(false)}
        >
          <div
            className="w-full bg-white rounded-t-2xl p-5 pb-safe shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">工作台功能与设置</h3>
                <p className="text-xs text-slate-500 mt-0.5">高清长图设计、客户、利润及数据备份</p>
              </div>
              <button
                type="button"
                onClick={() => setMobileMoreOpen(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2.5 pb-3">
              {[
                { id: 'designer' as NavTab, label: '报价单设计', icon: ImageIcon, desc: '高清长图' },
                { id: 'templates' as NavTab, label: '产品模板', icon: Layers, desc: '行业预设' },
                { id: 'customers' as NavTab, label: '客户管理', icon: Users, desc: '客户跟进' },
                { id: 'profit' as NavTab, label: '利润分析', icon: TrendingUp, desc: '内部毛利' },
                { id: 'company' as NavTab, label: '企业资料', icon: Building2, desc: 'Logo/二维码' },
                { id: 'data' as NavTab, label: '数据管理', icon: Database, desc: '备份恢复' },
              ].map((item) => {
                const Icon = item.icon;
                const isAct = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavClick(item.id)}
                    className={`flex flex-col items-center p-3 rounded-xl border text-center transition-colors ${
                      isAct
                        ? 'border-blue-600 bg-blue-50 text-blue-700'
                        : 'border-slate-200 bg-slate-50/70 text-slate-700 active:bg-slate-100'
                    }`}
                  >
                    <Icon className="w-5 h-5 mb-1.5" />
                    <span className="text-xs font-semibold">{item.label}</span>
                    <span className="text-[10px] text-slate-500 mt-0.5">{item.desc}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* TOAST NOTIFICATIONS */}
      <div className="fixed top-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-[calc(100vw-2rem)] pointer-events-none">
        {toasts.map((t) => {
          const styles = {
            success: 'bg-emerald-700 text-white',
            info: 'bg-[#0F294A] text-white',
            warning: 'bg-amber-600 text-white',
            error: 'bg-rose-600 text-white',
          }[t.type];
          const Icon = {
            success: CheckCircle2,
            info: Info,
            warning: AlertTriangle,
            error: XCircle,
          }[t.type];
          return (
            <div
              key={t.id}
              className={`pointer-events-auto flex items-center gap-2.5 px-4 py-3 rounded-xl shadow-lg text-sm font-medium ${styles}`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="leading-snug">{t.text}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
};
