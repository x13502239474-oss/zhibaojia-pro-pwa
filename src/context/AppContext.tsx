import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  Accessory,
  AppSettings,
  CompanyProfile,
  Customer,
  FullBackupPayload,
  IndustryCategory,
  Material,
  ProductTemplate,
  Quote,
  QuoteItem,
  QuoteStatus,
  QuoteVersionSnapshot,
} from '../types/models';
import {
  AppDatabaseSnapshot,
  applyBackupToSnapshot,
  deleteStoreItem,
  generateId,
  generateQuoteNo,
  loadActiveDraft,
  loadDatabase,
  putStoreItem,
  restoreDemoData,
  saveActiveDraft,
  saveFullSnapshot,
  stripDemoData,
} from '../db/storage';
import { DEFAULT_PRICING_RULE, createDefaultSettings } from '../data/demoData';
import { calculateQuote } from '../engine/pricingEngine';
import { addDaysToDateStr, getTodayStr } from '../utils/fileHelpers';

export type NavTab =
  | 'dashboard'
  | 'builder'
  | 'templates'
  | 'materials'
  | 'quotes'
  | 'customers'
  | 'profit'
  | 'designer'
  | 'company'
  | 'data';

export interface ToastMessage {
  id: string;
  type: 'success' | 'info' | 'warning' | 'error';
  text: string;
}

interface AppContextValue {
  loading: boolean;
  isOnline: boolean;
  activeTab: NavTab;
  setActiveTab: (tab: NavTab) => void;
  db: AppDatabaseSnapshot;
  activeCompany: CompanyProfile;
  // Active Quote Builder state
  editingQuote: Quote | null;
  setEditingQuote: React.Dispatch<React.SetStateAction<Quote | null>>;
  hasSavedDraft: boolean;
  builderInitialMode: 'full' | 'quick';
  setBuilderInitialMode: (mode: 'full' | 'quick') => void;
  // Quote Designer target quote
  designerQuoteId: string | null;
  setDesignerQuoteId: (id: string | null) => void;
  // Toast notifications
  toasts: ToastMessage[];
  showToast: (text: string, type?: ToastMessage['type']) => void;
  // Quote workflows
  startNewQuote: (options?: {
    industry?: IndustryCategory;
    template?: ProductTemplate;
    customer?: Customer;
    mode?: 'full' | 'quick';
  }) => void;
  resumeSavedDraft: () => void;
  openQuoteInBuilder: (quote: Quote) => void;
  openQuoteInDesigner: (quoteId: string) => void;
  saveQuote: (quote: Quote, options?: { asNewVersion?: boolean; versionNote?: string; statusOverride?: QuoteStatus }) => Promise<Quote>;
  duplicateQuote: (quote: Quote) => Promise<Quote>;
  updateQuoteStatus: (quoteId: string, status: QuoteStatus) => Promise<void>;
  deleteQuote: (quoteId: string) => Promise<void>;
  // Entity CRUD
  saveCompany: (company: CompanyProfile) => Promise<void>;
  deleteCompany: (id: string) => Promise<void>;
  saveCustomer: (customer: Customer) => Promise<void>;
  deleteCustomer: (id: string) => Promise<void>;
  saveMaterial: (material: Material) => Promise<void>;
  saveMaterialsBatch: (materials: Material[]) => Promise<void>;
  deleteMaterial: (id: string) => Promise<void>;
  saveAccessory: (accessory: Accessory) => Promise<void>;
  deleteAccessory: (id: string) => Promise<void>;
  saveTemplate: (template: ProductTemplate) => Promise<void>;
  deleteTemplate: (id: string) => Promise<void>;
  updateSettings: (updater: (prev: AppSettings) => AppSettings) => Promise<void>;
  // Data management
  clearDemoRecords: () => Promise<void>;
  restoreDemoRecords: () => Promise<void>;
  importFullBackup: (payload: FullBackupPayload, mode: 'merge' | 'overwrite') => Promise<void>;
  markBackupCompleted: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function createQuoteItemFromTemplate(tpl: ProductTemplate, codeIndex = 1): QuoteItem {
  const prefixMap: Record<IndustryCategory, string> = {
    doors_windows: 'C',
    whole_house: 'G',
    wardrobe: 'G',
    cabinet: 'K',
    curtain: 'CL',
    glass: 'B',
    panel: 'P',
    signage: 'S',
    custom: 'X',
  };
  const code = `${prefixMap[tpl.industry] || 'P'}${String(codeIndex).padStart(2, '0')}`;
  return {
    id: generateId('qi'),
    code,
    name: tpl.name,
    industry: tpl.industry,
    pricingMethod: tpl.pricingMethod,
    width: tpl.defaultWidth,
    height: tpl.defaultHeight,
    depth: tpl.defaultDepth,
    length: tpl.defaultLength,
    expandedWidth: tpl.defaultHeight || 1000,
    weight: 0,
    weightUnit: 'kg',
    quantity: tpl.defaultQuantity || 1,
    unitCost: tpl.defaultUnitCost,
    unitPrice: tpl.defaultUnitPrice,
    fixedCost: tpl.pricingMethod === 'fixed' ? tpl.defaultUnitCost : 0,
    fixedPrice: tpl.pricingMethod === 'fixed' ? tpl.defaultUnitPrice : 0,
    customFormula: tpl.customFormula || '计费面积 * 单价 + 配件费用 + 加工费用',
    pricingRule: structuredClone(tpl.pricingRule),
    materialSnapshotName: tpl.materialSpecSummary || tpl.name,
    materialSnapshotSpec: '',
    windowConfig: tpl.windowConfig ? { ...structuredClone(tpl.windowConfig), windowCode: code } : undefined,
    cabinetConfig: tpl.cabinetConfig ? { ...structuredClone(tpl.cabinetConfig), cabinetCode: code } : undefined,
    accessories: structuredClone(tpl.defaultAccessories || []),
    customerNotes: '',
    internalNotes: '',
  };
}

export function createBlankQuoteItem(industry: IndustryCategory = 'doors_windows', codeIndex = 1): QuoteItem {
  const code = `${industry === 'doors_windows' ? 'C' : industry === 'whole_house' || industry === 'wardrobe' ? 'G' : 'P'}${String(codeIndex).padStart(2, '0')}`;
  const isWin = industry === 'doors_windows';
  const isCab = industry === 'whole_house' || industry === 'wardrobe' || industry === 'cabinet';

  return {
    id: generateId('qi'),
    code,
    name: isWin ? '断桥铝合金平开窗' : isCab ? '定制衣柜/柜体' : '非标定制产品',
    industry,
    pricingMethod: industry === 'cabinet' || industry === 'curtain' ? 'linear' : 'area',
    width: isWin ? 1800 : 2400,
    height: isWin ? 1500 : 2400,
    depth: isCab ? 600 : 0,
    length: industry === 'cabinet' || industry === 'curtain' ? 3000 : 0,
    expandedWidth: 1000,
    weight: 0,
    weightUnit: 'kg',
    quantity: 1,
    unitCost: isWin ? 380 : isCab ? 460 : 200,
    unitPrice: isWin ? 680 : isCab ? 899 : 380,
    fixedCost: 0,
    fixedPrice: 0,
    customFormula: '计费面积 * 单价 + 配件费用 + 加工费用',
    pricingRule: { ...DEFAULT_PRICING_RULE },
    materialSnapshotName: isWin ? '108断桥铝合金 1.8mm' : isCab ? 'ENF级 18mm 实木多层板' : '标准定制主材',
    materialSnapshotSpec: '',
    windowConfig: isWin
      ? {
          windowCode: code,
          windowType: '平开窗',
          pricingMode: 'package',
          profileBrand: '',
          profileSeries: '108系列断桥铝',
          profileSpec: '窗纱一体',
          profileColor: '星空灰',
          wallThickness: '1.8mm',
          profileCostPrice: 260,
          profileSalePrice: 460,
          glassType: '双层中空玻璃',
          glassSpec: '5+20A+5 3C钢化',
          glassIndependentPricing: false,
          glassCostPrice: 120,
          glassSalePrice: 220,
          sashCount: 1,
          sashOpenType: '外开',
          sashIncludedInBase: false,
          sashCostPrice: 180,
          sashSalePrice: 360,
          hardwareSetName: '国标多锁点五金',
          hardwareIncludedInBase: true,
          hardwareCostPrice: 120,
          hardwareSalePrice: 260,
          accessories: [],
        }
      : undefined,
    cabinetConfig: isCab
      ? {
          cabinetCode: code,
          cabinetType: industry === 'cabinet' ? '橱柜' : '衣柜',
          pricingBasis: industry === 'cabinet' ? 'linear' : 'projection',
          carcassBoard: 'ENF级 18mm 实木多层板',
          doorMaterial: '18mm 肤感PET门板',
          backBoard: '9mm 实木多层背板',
          hardwareBrand: '阻尼静音铰链',
          edgeBanding: 'PUR封边',
          countertopMaterial: industry === 'cabinet' ? '20mm 石英石台面' : '',
          countertopLengthM: industry === 'cabinet' ? 3 : 0,
          countertopCostPrice: industry === 'cabinet' ? 380 : 0,
          countertopSalePrice: industry === 'cabinet' ? 780 : 0,
          specialProcessingNote: '',
          upgrades: [],
        }
      : undefined,
    accessories: [],
    customerNotes: '',
    internalNotes: '',
  };
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [loading, setLoading] = useState(true);
  const [isOnline, setIsOnline] = useState(() => (typeof navigator !== 'undefined' ? navigator.onLine : true));
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [builderInitialMode, setBuilderInitialMode] = useState<'full' | 'quick'>('full');
  const [db, setDb] = useState<AppDatabaseSnapshot>({
    companies: [],
    customers: [],
    materials: [],
    accessories: [],
    templates: [],
    quotes: [],
    settings: createDefaultSettings(),
  });
  const [editingQuote, setEditingQuote] = useState<Quote | null>(null);
  const [hasSavedDraft, setHasSavedDraft] = useState(false);
  const [designerQuoteId, setDesignerQuoteId] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const showToast = useCallback((text: string, type: ToastMessage['type'] = 'success') => {
    const id = generateId('toast');
    setToasts((prev) => [...prev.slice(-3), { id, type, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3400);
  }, []);

  // Load IndexedDB & saved draft on mount
  useEffect(() => {
    let mounted = true;
    loadDatabase()
      .then((snap) => {
        if (!mounted) return;
        setDb(snap);
        if (snap.quotes.length > 0) {
          setDesignerQuoteId(snap.quotes[0].id);
        }
        const draft = loadActiveDraft();
        if (draft) {
          setHasSavedDraft(true);
          setEditingQuote(draft);
        }
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  // Online / Offline listener
  useEffect(() => {
    const onOnline = () => {
      setIsOnline(true);
      showToast('网络已恢复连接', 'info');
    };
    const onOffline = () => {
      setIsOnline(false);
      showToast('已切换至离线模式，所有报价计算与长图生成仍可正常使用', 'warning');
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [showToast]);

  // Auto-save active quote draft whenever editingQuote changes
  useEffect(() => {
    if (!loading && editingQuote) {
      saveActiveDraft(editingQuote);
      setHasSavedDraft(true);
    }
  }, [editingQuote, loading]);

  const activeCompany = useMemo<CompanyProfile>(() => {
    const found = db.companies.find((c) => c.id === db.settings.activeCompanyProfileId);
    if (found) return found;
    if (db.companies.length > 0) return db.companies[0];
    return {
      id: 'fallback',
      name: '智报价 Pro 演示企业',
      contactName: '',
      phone: '',
      wechatId: '',
      address: '',
      website: '',
      introduction: '',
      slogan: '非标定制专业报价',
      defaultValidityDays: 15,
      defaultPaymentTerms: '',
      defaultAfterSales: '',
      qrMode: 'generated_url',
      qrContentUrl: '',
      qrCaption: '扫码联系',
      updatedAt: new Date().toISOString(),
    };
  }, [db.companies, db.settings.activeCompanyProfileId]);

  const startNewQuote = useCallback(
    (options?: {
      industry?: IndustryCategory;
      template?: ProductTemplate;
      customer?: Customer;
      mode?: 'full' | 'quick';
    }) => {
      const today = getTodayStr();
      const validityDays = activeCompany.defaultValidityDays || 15;
      const industry = options?.template?.industry || options?.industry || 'doors_windows';
      const firstItem = options?.template
        ? createQuoteItemFromTemplate(options.template, 1)
        : createBlankQuoteItem(industry, 1);

      const newQuote: Quote = {
        id: generateId('quote'),
        quoteNo: generateQuoteNo(db.quotes, today),
        version: 1,
        status: 'draft',
        companyProfileId: activeCompany.id,
        customerId: options?.customer?.id,
        customerName: options?.customer?.name || '',
        customerPhone: options?.customer?.phone || '',
        customerWechat: options?.customer?.wechatId || '',
        projectName: options?.customer?.projectName || '',
        projectAddress: options?.customer?.address || '',
        quoteDate: today,
        validUntil: addDaysToDateStr(today, validityDays),
        validityDays,
        salesperson: activeCompany.contactName || '',
        customerNotes: '',
        internalNotes: '',
        primaryIndustry: industry,
        orderMinBillingArea: 0,
        items: [firstItem],
        extraFees:
          options?.template && options.template.defaultInstallFeePerUnit > 0
            ? [
                {
                  id: generateId('fee'),
                  type: 'installation',
                  name: '专业安装施工费',
                  calcMode: 'per_sqm',
                  quantity: 1,
                  costAmount: options.template.defaultInstallCostPerUnit,
                  saleAmount: options.template.defaultInstallFeePerUnit,
                },
              ]
            : [],
        discount: { type: 'none', value: 0 },
        tax: { mode: 'excluded', rate: 0 },
        internalCosts: { laborCost: 0, otherCost: 0 },
        themeId: db.settings.designPreferences.activeThemeId,
        versions: [],
        isDemo: false,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      setBuilderInitialMode(options?.mode || 'full');
      setEditingQuote(newQuote);
      setActiveTab('builder');
    },
    [activeCompany, db.quotes, db.settings.designPreferences.activeThemeId],
  );

  const resumeSavedDraft = useCallback(() => {
    const draft = editingQuote || loadActiveDraft();
    if (draft) {
      setEditingQuote(draft);
      setBuilderInitialMode('full');
      setActiveTab('builder');
    } else {
      const existingDraft = db.quotes.find((q) => q.status === 'draft');
      if (existingDraft) {
        setEditingQuote(structuredClone(existingDraft));
        setBuilderInitialMode('full');
        setActiveTab('builder');
      } else {
        startNewQuote();
      }
    }
  }, [db.quotes, editingQuote, startNewQuote]);

  const openQuoteInBuilder = useCallback((quote: Quote) => {
    setEditingQuote(structuredClone(quote));
    setBuilderInitialMode('full');
    setActiveTab('builder');
  }, []);

  const openQuoteInDesigner = useCallback((quoteId: string) => {
    setDesignerQuoteId(quoteId);
    setActiveTab('designer');
  }, []);

  const saveQuote = useCallback(
    async (
      quote: Quote,
      options?: { asNewVersion?: boolean; versionNote?: string; statusOverride?: QuoteStatus },
    ): Promise<Quote> => {
      const now = new Date().toISOString();
      const existing = db.quotes.find((q) => q.id === quote.id);
      const nextStatus = options?.statusOverride || quote.status;
      const calc = calculateQuote(quote, db.settings);

      let nextVersion = quote.version || 1;
      let nextVersions: QuoteVersionSnapshot[] = structuredClone(quote.versions || []);

      if (options?.asNewVersion && existing) {
        // Ensure previous version is preserved if versions array was empty
        if (nextVersions.length === 0) {
          const prevCalc = calculateQuote(existing, db.settings);
          nextVersions.push({
            versionNumber: existing.version || 1,
            savedAt: existing.updatedAt,
            note: '历史版本快照',
            finalQuoteTotal: prevCalc.finalQuoteTotal,
            totalCost: prevCalc.costBreakdown.totalCost,
            grossProfit: prevCalc.grossProfit,
            grossMarginRate: prevCalc.grossMarginRate,
            itemCount: prevCalc.totalItemCount,
            items: structuredClone(existing.items),
            extraFees: structuredClone(existing.extraFees),
            discount: structuredClone(existing.discount),
            tax: structuredClone(existing.tax),
            internalCosts: structuredClone(existing.internalCosts),
          });
        }
        nextVersion = Math.max(nextVersion, ...nextVersions.map((v) => v.versionNumber)) + 1;
        nextVersions.push({
          versionNumber: nextVersion,
          savedAt: now,
          note: options.versionNote || `第 ${nextVersion} 版更新`,
          finalQuoteTotal: calc.finalQuoteTotal,
          totalCost: calc.costBreakdown.totalCost,
          grossProfit: calc.grossProfit,
          grossMarginRate: calc.grossMarginRate,
          itemCount: calc.totalItemCount,
          items: structuredClone(quote.items),
          extraFees: structuredClone(quote.extraFees),
          discount: structuredClone(quote.discount),
          tax: structuredClone(quote.tax),
          internalCosts: structuredClone(quote.internalCosts),
        });
      } else if (nextVersions.length === 0) {
        nextVersions = [
          {
            versionNumber: nextVersion,
            savedAt: now,
            note: options?.versionNote || '初版保存',
            finalQuoteTotal: calc.finalQuoteTotal,
            totalCost: calc.costBreakdown.totalCost,
            grossProfit: calc.grossProfit,
            grossMarginRate: calc.grossMarginRate,
            itemCount: calc.totalItemCount,
            items: structuredClone(quote.items),
            extraFees: structuredClone(quote.extraFees),
            discount: structuredClone(quote.discount),
            tax: structuredClone(quote.tax),
            internalCosts: structuredClone(quote.internalCosts),
          },
        ];
      } else {
        // Update current version snapshot in place while leaving older versions untouched
        const idx = nextVersions.findIndex((v) => v.versionNumber === nextVersion);
        const snap: QuoteVersionSnapshot = {
          versionNumber: nextVersion,
          savedAt: now,
          note: options?.versionNote || (idx >= 0 ? nextVersions[idx].note : `第 ${nextVersion} 版`),
          finalQuoteTotal: calc.finalQuoteTotal,
          totalCost: calc.costBreakdown.totalCost,
          grossProfit: calc.grossProfit,
          grossMarginRate: calc.grossMarginRate,
          itemCount: calc.totalItemCount,
          items: structuredClone(quote.items),
          extraFees: structuredClone(quote.extraFees),
          discount: structuredClone(quote.discount),
          tax: structuredClone(quote.tax),
          internalCosts: structuredClone(quote.internalCosts),
        };
        if (idx >= 0) nextVersions[idx] = snap;
        else nextVersions.push(snap);
      }

      // Auto-sync or create customer if customer name entered and not yet in customers
      let linkedCustomerId = quote.customerId;
      let updatedCustomers = db.customers;
      if (quote.customerName.trim() && !linkedCustomerId) {
        const match = db.customers.find(
          (c) =>
            c.name.trim() === quote.customerName.trim() &&
            (!quote.customerPhone.trim() || c.phone.trim() === quote.customerPhone.trim()),
        );
        if (match) {
          linkedCustomerId = match.id;
        } else {
          const newCust: Customer = {
            id: generateId('cust'),
            name: quote.customerName.trim(),
            phone: quote.customerPhone.trim(),
            wechatId: quote.customerWechat.trim(),
            projectName: quote.projectName.trim(),
            region: '',
            address: quote.projectAddress.trim(),
            notes: '',
            isDemo: false,
            createdAt: now,
            updatedAt: now,
          };
          linkedCustomerId = newCust.id;
          await putStoreItem('customers', newCust);
          updatedCustomers = [newCust, ...db.customers];
        }
      }

      const saved: Quote = {
        ...quote,
        customerId: linkedCustomerId,
        version: nextVersion,
        status: nextStatus,
        versions: nextVersions,
        isDemo: false,
        updatedAt: now,
      };

      await putStoreItem('quotes', saved);
      setDb((prev) => {
        const filtered = prev.quotes.filter((q) => q.id !== saved.id);
        return {
          ...prev,
          customers: updatedCustomers,
          quotes: [saved, ...filtered],
        };
      });
      setEditingQuote(saved);
      setDesignerQuoteId(saved.id);
      showToast(
        options?.asNewVersion
          ? `已保存为新版本 V${saved.version}（保留旧版本历史）`
          : `报价单 ${saved.quoteNo} 已保存`,
        'success',
      );
      return saved;
    },
    [db.customers, db.quotes, db.settings, showToast],
  );

  const duplicateQuote = useCallback(
    async (quote: Quote): Promise<Quote> => {
      const today = getTodayStr();
      const now = new Date().toISOString();
      const copy: Quote = {
        ...structuredClone(quote),
        id: generateId('quote'),
        quoteNo: generateQuoteNo(db.quotes, today),
        version: 1,
        status: 'draft',
        quoteDate: today,
        validUntil: addDaysToDateStr(today, quote.validityDays || 15),
        versions: [],
        isDemo: false,
        createdAt: now,
        updatedAt: now,
      };
      const saved = await saveQuote(copy, { versionNote: `复制自 ${quote.quoteNo}` });
      return saved;
    },
    [db.quotes, saveQuote],
  );

  const updateQuoteStatus = useCallback(
    async (quoteId: string, status: QuoteStatus) => {
      const target = db.quotes.find((q) => q.id === quoteId);
      if (!target) return;
      const updated = { ...target, status, updatedAt: new Date().toISOString() };
      await putStoreItem('quotes', updated);
      setDb((prev) => ({
        ...prev,
        quotes: prev.quotes.map((q) => (q.id === quoteId ? updated : q)),
      }));
      showToast(`报价单 ${target.quoteNo} 状态已更新`, 'info');
    },
    [db.quotes, showToast],
  );

  const deleteQuote = useCallback(
    async (quoteId: string) => {
      await deleteStoreItem('quotes', quoteId);
      setDb((prev) => ({
        ...prev,
        quotes: prev.quotes.filter((q) => q.id !== quoteId),
      }));
      if (editingQuote?.id === quoteId) {
        setEditingQuote(null);
        saveActiveDraft(null);
        setHasSavedDraft(false);
      }
      showToast('报价单已删除', 'info');
    },
    [editingQuote?.id, showToast],
  );

  const saveCompany = useCallback(
    async (company: CompanyProfile) => {
      const updated = { ...company, updatedAt: new Date().toISOString() };
      await putStoreItem('companies', updated);
      setDb((prev) => {
        const exists = prev.companies.some((c) => c.id === updated.id);
        return {
          ...prev,
          companies: exists
            ? prev.companies.map((c) => (c.id === updated.id ? updated : c))
            : [updated, ...prev.companies],
        };
      });
      showToast('企业资料已保存', 'success');
    },
    [showToast],
  );

  const deleteCompany = useCallback(
    async (id: string) => {
      if (db.companies.length <= 1) {
        showToast('至少需要保留一套企业资料', 'warning');
        return;
      }
      await deleteStoreItem('companies', id);
      setDb((prev) => {
        const nextCompanies = prev.companies.filter((c) => c.id !== id);
        const nextActiveId =
          prev.settings.activeCompanyProfileId === id
            ? nextCompanies[0].id
            : prev.settings.activeCompanyProfileId;
        const nextSettings = { ...prev.settings, activeCompanyProfileId: nextActiveId };
        putStoreItem('settings', nextSettings);
        return { ...prev, companies: nextCompanies, settings: nextSettings };
      });
      showToast('企业资料已删除', 'info');
    },
    [db.companies.length, showToast],
  );

  const saveCustomer = useCallback(
    async (customer: Customer) => {
      const updated = { ...customer, isDemo: false, updatedAt: new Date().toISOString() };
      await putStoreItem('customers', updated);
      setDb((prev) => {
        const exists = prev.customers.some((c) => c.id === updated.id);
        return {
          ...prev,
          customers: exists
            ? prev.customers.map((c) => (c.id === updated.id ? updated : c))
            : [updated, ...prev.customers],
        };
      });
      showToast('客户信息已保存', 'success');
    },
    [showToast],
  );

  const deleteCustomer = useCallback(
    async (id: string) => {
      await deleteStoreItem('customers', id);
      setDb((prev) => ({ ...prev, customers: prev.customers.filter((c) => c.id !== id) }));
      showToast('客户已删除', 'info');
    },
    [showToast],
  );

  const saveMaterial = useCallback(
    async (material: Material) => {
      const updated = { ...material, updatedAt: new Date().toISOString() };
      await putStoreItem('materials', updated);
      setDb((prev) => {
        const exists = prev.materials.some((m) => m.id === updated.id);
        return {
          ...prev,
          materials: exists
            ? prev.materials.map((m) => (m.id === updated.id ? updated : m))
            : [updated, ...prev.materials],
        };
      });
      showToast('材料价格已更新（历史报价保留原价快照）', 'success');
    },
    [showToast],
  );

  const saveMaterialsBatch = useCallback(
    async (materials: Material[]) => {
      const nextDb: AppDatabaseSnapshot = { ...db, materials };
      await saveFullSnapshot(nextDb);
      setDb(nextDb);
      showToast(`已批量更新 ${materials.length} 条材料记录`, 'success');
    },
    [db, showToast],
  );

  const deleteMaterial = useCallback(
    async (id: string) => {
      await deleteStoreItem('materials', id);
      setDb((prev) => ({ ...prev, materials: prev.materials.filter((m) => m.id !== id) }));
      showToast('材料已删除', 'info');
    },
    [showToast],
  );

  const saveAccessory = useCallback(
    async (accessory: Accessory) => {
      const updated = { ...accessory, updatedAt: new Date().toISOString() };
      await putStoreItem('accessories', updated);
      setDb((prev) => {
        const exists = prev.accessories.some((a) => a.id === updated.id);
        return {
          ...prev,
          accessories: exists
            ? prev.accessories.map((a) => (a.id === updated.id ? updated : a))
            : [updated, ...prev.accessories],
        };
      });
      showToast('配件信息已保存', 'success');
    },
    [showToast],
  );

  const deleteAccessory = useCallback(
    async (id: string) => {
      await deleteStoreItem('accessories', id);
      setDb((prev) => ({ ...prev, accessories: prev.accessories.filter((a) => a.id !== id) }));
      showToast('配件已删除', 'info');
    },
    [showToast],
  );

  const saveTemplate = useCallback(
    async (template: ProductTemplate) => {
      const updated = { ...template, updatedAt: new Date().toISOString() };
      await putStoreItem('templates', updated);
      setDb((prev) => {
        const exists = prev.templates.some((t) => t.id === updated.id);
        return {
          ...prev,
          templates: exists
            ? prev.templates.map((t) => (t.id === updated.id ? updated : t))
            : [updated, ...prev.templates],
        };
      });
      showToast('产品模板已保存', 'success');
    },
    [showToast],
  );

  const deleteTemplate = useCallback(
    async (id: string) => {
      await deleteStoreItem('templates', id);
      setDb((prev) => ({ ...prev, templates: prev.templates.filter((t) => t.id !== id) }));
      showToast('产品模板已删除', 'info');
    },
    [showToast],
  );

  const updateSettings = useCallback(async (updater: (prev: AppSettings) => AppSettings) => {
    setDb((prev) => {
      const nextSettings = updater(prev.settings);
      putStoreItem('settings', nextSettings);
      return { ...prev, settings: nextSettings };
    });
  }, []);

  const clearDemoRecords = useCallback(async () => {
    const cleaned = stripDemoData(db);
    await saveFullSnapshot(cleaned);
    setDb(cleaned);
    if (editingQuote?.isDemo) {
      setEditingQuote(null);
      saveActiveDraft(null);
      setHasSavedDraft(false);
    }
    setDesignerQuoteId(cleaned.quotes[0]?.id || null);
    showToast('已清除全部演示示例数据，您的真实业务数据已完整保留', 'success');
  }, [db, editingQuote?.isDemo, showToast]);

  const restoreDemoRecords = useCallback(async () => {
    const restored = restoreDemoData(db);
    await saveFullSnapshot(restored);
    setDb(restored);
    if (!designerQuoteId && restored.quotes[0]) {
      setDesignerQuoteId(restored.quotes[0].id);
    }
    showToast('演示示例数据已重新载入', 'success');
  }, [db, designerQuoteId, showToast]);

  const importFullBackup = useCallback(
    async (payload: FullBackupPayload, mode: 'merge' | 'overwrite') => {
      const next = applyBackupToSnapshot(db, payload, mode);
      await saveFullSnapshot(next);
      setDb(next);
      setDesignerQuoteId(next.quotes[0]?.id || null);
      showToast(
        mode === 'overwrite' ? '已从备份完整恢复所有数据' : '已将备份数据合并导入（自动跳过重复项）',
        'success',
      );
    },
    [db, showToast],
  );

  const markBackupCompleted = useCallback(async () => {
    await updateSettings((prev) => ({
      ...prev,
      lastBackupAt: new Date().toISOString(),
    }));
  }, [updateSettings]);

  const value: AppContextValue = {
    loading,
    isOnline,
    activeTab,
    setActiveTab,
    db,
    activeCompany,
    editingQuote,
    setEditingQuote,
    hasSavedDraft,
    builderInitialMode,
    setBuilderInitialMode,
    designerQuoteId,
    setDesignerQuoteId,
    toasts,
    showToast,
    startNewQuote,
    resumeSavedDraft,
    openQuoteInBuilder,
    openQuoteInDesigner,
    saveQuote,
    duplicateQuote,
    updateQuoteStatus,
    deleteQuote,
    saveCompany,
    deleteCompany,
    saveCustomer,
    deleteCustomer,
    saveMaterial,
    saveMaterialsBatch,
    deleteMaterial,
    saveAccessory,
    deleteAccessory,
    saveTemplate,
    deleteTemplate,
    updateSettings,
    clearDemoRecords,
    restoreDemoRecords,
    importFullBackup,
    markBackupCompleted,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
