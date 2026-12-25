import {
  Accessory,
  AppSettings,
  CompanyProfile,
  Customer,
  FullBackupPayload,
  Material,
  MaterialUnit,
  ProductTemplate,
  Quote,
} from '../types/models';
import {
  createDefaultSettings,
  createDemoAccessories,
  createDemoCompanies,
  createDemoCustomers,
  createDemoMaterials,
  createDemoQuotes,
  createDemoTemplates,
} from '../data/demoData';
import { calculateQuote } from '../engine/pricingEngine';

const DB_NAME = 'zhibaojia_pro_db';
const DB_VERSION = 1;
export const BACKUP_SCHEMA_VERSION = 1;

const STORES = [
  'companies',
  'customers',
  'materials',
  'accessories',
  'templates',
  'quotes',
  'settings',
] as const;

type StoreName = (typeof STORES)[number];

const DRAFT_STORAGE_KEY = 'zhibaojia_pro_active_draft_v1';
const SEEDED_FLAG_KEY = 'zhibaojia_pro_seeded_v1';
const MEMORY_FALLBACK_KEY = 'zhibaojia_pro_fallback_store_v1';

export interface AppDatabaseSnapshot {
  companies: CompanyProfile[];
  customers: Customer[];
  materials: Material[];
  accessories: Accessory[];
  templates: ProductTemplate[];
  quotes: Quote[];
  settings: AppSettings;
}

function hasIndexedDB(): boolean {
  return typeof indexedDB !== 'undefined';
}

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      for (const name of STORES) {
        if (!db.objectStoreNames.contains(name)) {
          db.createObjectStore(name, { keyPath: 'id' });
        }
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function getAllFromStore<T>(db: IDBDatabase, storeName: StoreName): Promise<T[]> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const store = tx.objectStore(storeName);
    const req = store.getAll();
    req.onsuccess = () => resolve((req.result || []) as T[]);
    req.onerror = () => reject(req.error);
  });
}

async function replaceStoreItems<T extends { id: string }>(
  db: IDBDatabase,
  storeName: StoreName,
  items: T[],
): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    store.clear();
    for (const item of items) {
      store.put(item);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function putStoreItem<T extends { id: string }>(
  storeName: StoreName,
  item: T,
): Promise<void> {
  if (!hasIndexedDB()) {
    const snap = readFallbackSnapshot();
    if (storeName === 'settings') {
      snap.settings = item as unknown as AppSettings;
    } else {
      const arr = snap[storeName] as unknown as Array<{ id: string }>;
      const idx = arr.findIndex((x) => x.id === item.id);
      if (idx >= 0) arr[idx] = item;
      else arr.unshift(item);
    }
    writeFallbackSnapshot(snap);
    return;
  }
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).put(item);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
  });
}

export async function deleteStoreItem(storeName: StoreName, id: string): Promise<void> {
  if (!hasIndexedDB()) {
    const snap = readFallbackSnapshot();
    if (storeName !== 'settings') {
      const arr = snap[storeName] as unknown as Array<{ id: string }>;
      (snap[storeName] as unknown as Array<{ id: string }>) = arr.filter((x) => x.id !== id);
      writeFallbackSnapshot(snap);
    }
    return;
  }
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).delete(id);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
  });
}

function createInitialDemoSnapshot(): AppDatabaseSnapshot {
  return {
    companies: createDemoCompanies(),
    customers: createDemoCustomers(),
    materials: createDemoMaterials(),
    accessories: createDemoAccessories(),
    templates: createDemoTemplates(),
    quotes: createDemoQuotes(),
    settings: createDefaultSettings(),
  };
}

let inMemoryFallback: AppDatabaseSnapshot | null = null;

function readFallbackSnapshot(): AppDatabaseSnapshot {
  if (typeof localStorage !== 'undefined') {
    try {
      const raw = localStorage.getItem(MEMORY_FALLBACK_KEY);
      if (raw) return JSON.parse(raw) as AppDatabaseSnapshot;
    } catch {
      // ignore storage quota / parse error
    }
  }
  if (!inMemoryFallback) {
    inMemoryFallback = createInitialDemoSnapshot();
  }
  return inMemoryFallback;
}

function writeFallbackSnapshot(snap: AppDatabaseSnapshot): void {
  inMemoryFallback = snap;
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(MEMORY_FALLBACK_KEY, JSON.stringify(snap));
    } catch {
      // ignore
    }
  }
}

export async function saveFullSnapshot(snap: AppDatabaseSnapshot): Promise<void> {
  if (!hasIndexedDB()) {
    writeFallbackSnapshot(snap);
    return;
  }
  const db = await openDB();
  try {
    await replaceStoreItems(db, 'companies', snap.companies);
    await replaceStoreItems(db, 'customers', snap.customers);
    await replaceStoreItems(db, 'materials', snap.materials);
    await replaceStoreItems(db, 'accessories', snap.accessories);
    await replaceStoreItems(db, 'templates', snap.templates);
    await replaceStoreItems(db, 'quotes', snap.quotes);
    await replaceStoreItems(db, 'settings', [snap.settings]);
  } finally {
    db.close();
  }
}

/** Load entire database; seeds realistic demo data on first visit */
export async function loadDatabase(): Promise<AppDatabaseSnapshot> {
  if (!hasIndexedDB()) {
    return readFallbackSnapshot();
  }

  const db = await openDB();
  try {
    const [companies, customers, materials, accessories, templates, quotes, settingsList] =
      await Promise.all([
        getAllFromStore<CompanyProfile>(db, 'companies'),
        getAllFromStore<Customer>(db, 'customers'),
        getAllFromStore<Material>(db, 'materials'),
        getAllFromStore<Accessory>(db, 'accessories'),
        getAllFromStore<ProductTemplate>(db, 'templates'),
        getAllFromStore<Quote>(db, 'quotes'),
        getAllFromStore<AppSettings>(db, 'settings'),
      ]);

    const alreadySeeded =
      typeof localStorage !== 'undefined' && localStorage.getItem(SEEDED_FLAG_KEY) === '1';

    if (!alreadySeeded && companies.length === 0 && quotes.length === 0 && settingsList.length === 0) {
      const demo = createInitialDemoSnapshot();
      await replaceStoreItems(db, 'companies', demo.companies);
      await replaceStoreItems(db, 'customers', demo.customers);
      await replaceStoreItems(db, 'materials', demo.materials);
      await replaceStoreItems(db, 'accessories', demo.accessories);
      await replaceStoreItems(db, 'templates', demo.templates);
      await replaceStoreItems(db, 'quotes', demo.quotes);
      await replaceStoreItems(db, 'settings', [demo.settings]);
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(SEEDED_FLAG_KEY, '1');
      }
      return demo;
    }

    const defaultSettings = createDefaultSettings();
    const loadedSettings: AppSettings = settingsList[0]
      ? {
          ...defaultSettings,
          ...settingsList[0],
          designPreferences: {
            ...defaultSettings.designPreferences,
            ...(settingsList[0].designPreferences || {}),
          },
        }
      : defaultSettings;

    // Ensure at least one company profile always exists
    const finalCompanies =
      companies.length > 0
        ? companies
        : [
            {
              id: 'company-default',
              name: '我的定制企业',
              contactName: '',
              phone: '',
              wechatId: '',
              address: '',
              website: '',
              introduction: '',
              slogan: '专业非标定制 · 诚信品质保障',
              defaultValidityDays: 15,
              defaultPaymentTerms: '签订合同付 50% 定金，验收合格付清尾款。',
              defaultAfterSales: '提供标准质保及终身维护服务。',
              qrMode: 'generated_url' as const,
              qrContentUrl: '',
              qrCaption: '微信扫码联系销售顾问',
              isDemo: false,
              updatedAt: new Date().toISOString(),
            },
          ];

    return {
      companies: finalCompanies,
      customers,
      materials,
      accessories,
      templates,
      quotes: quotes.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
      settings: loadedSettings,
    };
  } finally {
    db.close();
  }
}

/** Auto-save active quote draft in localStorage so page refresh never loses work */
export function saveActiveDraft(quote: Quote | null): void {
  if (typeof localStorage === 'undefined') return;
  try {
    if (!quote) {
      localStorage.removeItem(DRAFT_STORAGE_KEY);
    } else {
      localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(quote));
    }
  } catch {
    // ignore quota issues
  }
}

export function loadActiveDraft(): Quote | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(DRAFT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Quote;
    if (parsed && typeof parsed.id === 'string' && Array.isArray(parsed.items)) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

/** Generate unique sequential quote number: BJ-YYYYMMDD-001 */
export function generateQuoteNo(existingQuotes: Quote[], dateStr?: string): string {
  const now = dateStr ? new Date(dateStr) : new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const prefix = `BJ-${y}${m}${d}-`;
  let maxSeq = 0;
  for (const q of existingQuotes) {
    if (q.quoteNo.startsWith(prefix)) {
      const seq = Number(q.quoteNo.slice(prefix.length));
      if (Number.isFinite(seq) && seq > maxSeq) maxSeq = seq;
    }
  }
  return `${prefix}${String(maxSeq + 1).padStart(3, '0')}`;
}

export function generateId(prefix = 'id'): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

/** Build full JSON backup payload */
export function buildFullBackupPayload(snap: AppDatabaseSnapshot): FullBackupPayload {
  return {
    appName: '智报价 Pro',
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    summary: {
      companies: snap.companies.length,
      customers: snap.customers.length,
      materials: snap.materials.length,
      accessories: snap.accessories.length,
      templates: snap.templates.length,
      quotes: snap.quotes.length,
    },
    data: {
      companies: snap.companies,
      customers: snap.customers,
      materials: snap.materials,
      accessories: snap.accessories,
      templates: snap.templates,
      quotes: snap.quotes,
      settings: snap.settings,
    },
  };
}

export interface BackupValidationResult {
  valid: boolean;
  error?: string;
  payload?: FullBackupPayload;
}

/** Strict validation of imported backup JSON before applying */
export function parseAndValidateBackup(jsonText: string): BackupValidationResult {
  try {
    const parsed = JSON.parse(jsonText) as Partial<FullBackupPayload>;
    if (!parsed || typeof parsed !== 'object') {
      return { valid: false, error: '文件内容不是有效的 JSON 对象' };
    }
    if (parsed.appName !== '智报价 Pro') {
      return { valid: false, error: '该文件不是「智报价 Pro」导出的合法备份文件' };
    }
    if (typeof parsed.schemaVersion !== 'number' || parsed.schemaVersion > BACKUP_SCHEMA_VERSION) {
      return {
        valid: false,
        error: `备份版本（v${String(parsed.schemaVersion)}）不受当前版本支持，请升级应用后再导入`,
      };
    }
    const data = parsed.data;
    if (
      !data ||
      !Array.isArray(data.companies) ||
      !Array.isArray(data.customers) ||
      !Array.isArray(data.materials) ||
      !Array.isArray(data.accessories) ||
      !Array.isArray(data.templates) ||
      !Array.isArray(data.quotes)
    ) {
      return { valid: false, error: '备份数据结构不完整，缺少必要的数据表' };
    }
    const defaultSettings = createDefaultSettings();
    const safeSettings: AppSettings = data.settings
      ? {
          ...defaultSettings,
          ...data.settings,
          designPreferences: {
            ...defaultSettings.designPreferences,
            ...(data.settings.designPreferences || {}),
          },
        }
      : defaultSettings;

    const full: FullBackupPayload = {
      appName: '智报价 Pro',
      schemaVersion: parsed.schemaVersion,
      exportedAt: parsed.exportedAt || new Date().toISOString(),
      summary: {
        companies: data.companies.length,
        customers: data.customers.length,
        materials: data.materials.length,
        accessories: data.accessories.length,
        templates: data.templates.length,
        quotes: data.quotes.length,
      },
      data: {
        companies: data.companies,
        customers: data.customers,
        materials: data.materials,
        accessories: data.accessories,
        templates: data.templates,
        quotes: data.quotes,
        settings: safeSettings,
      },
    };

    return { valid: true, payload: full };
  } catch {
    return { valid: false, error: 'JSON 文件解析失败，文件可能已损坏或格式不正确' };
  }
}

/** Merge or Overwrite backup into current snapshot with strict ID deduplication */
export function applyBackupToSnapshot(
  current: AppDatabaseSnapshot,
  backup: FullBackupPayload,
  mode: 'merge' | 'overwrite',
): AppDatabaseSnapshot {
  if (mode === 'overwrite') {
    return {
      companies: backup.data.companies.length > 0 ? backup.data.companies : current.companies,
      customers: backup.data.customers,
      materials: backup.data.materials,
      accessories: backup.data.accessories,
      templates: backup.data.templates,
      quotes: backup.data.quotes,
      settings: backup.data.settings,
    };
  }

  const mergeById = <T extends { id: string }>(existing: T[], incoming: T[]): T[] => {
    const map = new Map<string, T>();
    for (const item of existing) map.set(item.id, item);
    for (const item of incoming) {
      if (!map.has(item.id)) {
        map.set(item.id, item);
      }
    }
    return Array.from(map.values());
  };

  return {
    companies: mergeById(current.companies, backup.data.companies),
    customers: mergeById(current.customers, backup.data.customers),
    materials: mergeById(current.materials, backup.data.materials),
    accessories: mergeById(current.accessories, backup.data.accessories),
    templates: mergeById(current.templates, backup.data.templates),
    quotes: mergeById(current.quotes, backup.data.quotes).sort((a, b) =>
      b.updatedAt.localeCompare(a.updatedAt),
    ),
    settings: current.settings,
  };
}

/** Clear all demo records cleanly while keeping user's own real records */
export function stripDemoData(snap: AppDatabaseSnapshot): AppDatabaseSnapshot {
  const realCompanies = snap.companies.filter((c) => !c.isDemo);
  const ensuredCompanies: CompanyProfile[] =
    realCompanies.length > 0
      ? realCompanies
      : [
          {
            id: 'company-custom-1',
            name: '我的定制企业',
            contactName: '',
            phone: '',
            wechatId: '',
            address: '',
            website: '',
            introduction: '',
            slogan: '专注品质定制 · 精准透明报价',
            defaultValidityDays: 15,
            defaultPaymentTerms: '签订合同支付 50% 定金，验收合格付清尾款。',
            defaultAfterSales: '提供标准质保及终身维护服务。',
            qrMode: 'generated_url',
            qrContentUrl: '',
            qrCaption: '扫码联系销售顾问',
            isDemo: false,
            updatedAt: new Date().toISOString(),
          },
        ];

  const activeCompanyId = ensuredCompanies.some((c) => c.id === snap.settings.activeCompanyProfileId)
    ? snap.settings.activeCompanyProfileId
    : ensuredCompanies[0].id;

  return {
    companies: ensuredCompanies,
    customers: snap.customers.filter((c) => !c.isDemo),
    materials: snap.materials.filter((m) => !m.isDemo),
    accessories: snap.accessories.filter((a) => !a.isDemo),
    templates: snap.templates.filter((t) => !t.isDemo),
    quotes: snap.quotes.filter((q) => !q.isDemo),
    settings: {
      ...snap.settings,
      activeCompanyProfileId: activeCompanyId,
    },
  };
}

/** Restore demo records merged alongside any real user records */
export function restoreDemoData(snap: AppDatabaseSnapshot): AppDatabaseSnapshot {
  const demo = createInitialDemoSnapshot();
  const payload = buildFullBackupPayload(demo);
  return applyBackupToSnapshot(snap, payload, 'merge');
}

// =========================================================================
// CSV Import / Export Helpers (Excel-compatible UTF-8 with BOM)
// =========================================================================

function escapeCsvCell(val: unknown): string {
  const str = String(val ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportMaterialsToCsv(materials: Material[]): string {
  const header = ['材料名称', '分类', '品牌', '型号', '规格', '颜色', '单位', '采购成本', '销售单价', '默认损耗率(%)', '备注'];
  const rows = materials.map((m) =>
    [
      m.name,
      m.category,
      m.brand,
      m.model,
      m.spec,
      m.color,
      m.unit,
      m.costPrice,
      m.salePrice,
      m.defaultWasteRate,
      m.notes,
    ].map(escapeCsvCell),
  );
  return '\uFEFF' + [header.map(escapeCsvCell).join(','), ...rows.map((r) => r.join(','))].join('\r\n');
}

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

const ALLOWED_UNITS: MaterialUnit[] = ['㎡', 'm', '件', '套', 'kg', '吨', 'm³', '张', '扇'];

export function importMaterialsFromCsv(csvText: string): { materials: Material[]; errors: string[] } {
  const cleaned = csvText.replace(/^\uFEFF/, '').trim();
  if (!cleaned) return { materials: [], errors: ['CSV 文件内容为空'] };

  const lines = cleaned.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) {
    return { materials: [], errors: ['CSV 文件至少需要包含标题行和一行数据'] };
  }

  const materials: Material[] = [];
  const errors: string[] = [];
  const now = new Date().toISOString();

  for (let i = 1; i < lines.length; i++) {
    const cols = parseCsvLine(lines[i]);
    const name = cols[0];
    if (!name) {
      errors.push(`第 ${i + 1} 行缺少材料名称，已跳过`);
      continue;
    }
    const rawUnit = (cols[6] || '㎡') as MaterialUnit;
    const unit: MaterialUnit = ALLOWED_UNITS.includes(rawUnit) ? rawUnit : '㎡';
    const costPrice = Math.max(0, Number(cols[7]) || 0);
    const salePrice = Math.max(0, Number(cols[8]) || 0);
    const defaultWasteRate = Math.min(100, Math.max(0, Number(cols[9]) || 0));

    materials.push({
      id: generateId('mat'),
      name,
      category: cols[1] || '自定义材料',
      brand: cols[2] || '',
      model: cols[3] || '',
      spec: cols[4] || '',
      color: cols[5] || '',
      unit,
      costPrice,
      salePrice,
      defaultWasteRate,
      notes: cols[10] || '',
      isFavorite: false,
      isDemo: false,
      updatedAt: now,
    });
  }

  return { materials, errors };
}

export function exportQuotesToCsv(quotes: Quote[]): string {
  const header = [
    '报价单编号',
    '版本',
    '报价日期',
    '客户名称',
    '联系电话',
    '项目名称',
    '产品数量',
    '计费面积(㎡)',
    '原价合计',
    '优惠金额',
    '税费',
    '最终报价',
    '内部总成本',
    '预计毛利',
    '毛利率(%)',
    '当前状态',
    '业务员',
  ];
  const rows = quotes.map((q) => {
    const calc = calculateQuote(q);
    return [
      q.quoteNo,
      `V${q.version}`,
      q.quoteDate,
      q.customerName || '未填客户',
      q.customerPhone,
      q.projectName,
      calc.totalItemCount,
      calc.billingTotalArea.toFixed(2),
      calc.originalTotal.toFixed(2),
      calc.discountAmount.toFixed(2),
      calc.taxAmount.toFixed(2),
      calc.finalQuoteTotal.toFixed(2),
      calc.costBreakdown.totalCost.toFixed(2),
      calc.grossProfit.toFixed(2),
      calc.grossMarginRate.toFixed(1),
      q.status,
      q.salesperson,
    ].map(escapeCsvCell);
  });
  return '\uFEFF' + [header.map(escapeCsvCell).join(','), ...rows.map((r) => r.join(','))].join('\r\n');
}

export function exportCustomersToCsv(customers: Customer[], quotes: Quote[]): string {
  const header = ['客户名称', '联系电话', '微信号码', '项目名称', '所在地区', '详细地址', '历史报价单数', '累计报价金额', '已成交金额', '备注'];
  const rows = customers.map((c) => {
    const cQuotes = quotes.filter((q) => q.customerId === c.id || (q.customerName && q.customerName === c.name));
    let totalQuoted = 0;
    let totalWon = 0;
    for (const q of cQuotes) {
      const amt = calculateQuote(q).finalQuoteTotal;
      totalQuoted += amt;
      if (q.status === 'won') totalWon += amt;
    }
    return [
      c.name,
      c.phone,
      c.wechatId,
      c.projectName,
      c.region,
      c.address,
      cQuotes.length,
      totalQuoted.toFixed(2),
      totalWon.toFixed(2),
      c.notes,
    ].map(escapeCsvCell);
  });
  return '\uFEFF' + [header.map(escapeCsvCell).join(','), ...rows.map((r) => r.join(','))].join('\r\n');
}
