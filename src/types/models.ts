export type IndustryCategory =
  | 'doors_windows'
  | 'whole_house'
  | 'wardrobe'
  | 'cabinet'
  | 'curtain'
  | 'glass'
  | 'panel'
  | 'signage'
  | 'custom';

export const INDUSTRY_LABELS: Record<IndustryCategory, string> = {
  doors_windows: '门窗定制',
  whole_house: '全屋定制',
  wardrobe: '衣柜定制',
  cabinet: '橱柜定制',
  curtain: '窗帘软装',
  glass: '玻璃加工',
  panel: '板材加工',
  signage: '广告制作',
  custom: '自定义产品',
};

export type PricingMethod =
  | 'area'
  | 'linear'
  | 'piece'
  | 'weight'
  | 'volume'
  | 'expanded_area'
  | 'fixed'
  | 'custom_formula';

export const PRICING_METHOD_LABELS: Record<PricingMethod, string> = {
  area: '按平方米计价',
  linear: '按延米计价',
  piece: '按件计价',
  weight: '按重量计价',
  volume: '按体积计价',
  expanded_area: '按展开面积计价',
  fixed: '固定金额计价',
  custom_formula: '自定义公式计价',
};

export type DimensionUnit = 'mm' | 'cm' | 'm';
export type WeightUnit = 'kg' | 'ton';
export type AreaRoundingStep = 0 | 0.01 | 0.05 | 0.1 | 0.5;
export type MinAreaScope = 'per_item' | 'per_order';
export type WasteScope = 'none' | 'material_only' | 'material_and_sale';
export type ProcessingFeeMethod = 'none' | 'per_sqm' | 'per_m' | 'per_piece' | 'fixed';

export type QuoteStatus = 'draft' | 'quoted' | 'following' | 'won' | 'lost' | 'expired';

export const QUOTE_STATUS_LABELS: Record<QuoteStatus, string> = {
  draft: '草稿',
  quoted: '已报价',
  following: '跟进中',
  won: '已成交',
  lost: '未成交',
  expired: '已过期',
};

export type DiscountType = 'none' | 'fixed' | 'percent_off' | 'discount_rate' | 'manual_override';
export type TaxMode = 'excluded' | 'included';

export type QuoteThemeId =
  | 'tech_blue'
  | 'minimal_bw'
  | 'metal_gray'
  | 'warm_home'
  | 'engineering'
  | 'brand_promo';

export interface CompanyProfile {
  id: string;
  name: string;
  logoDataUrl?: string;
  contactName: string;
  phone: string;
  wechatId: string;
  address: string;
  website: string;
  introduction: string;
  slogan: string;
  defaultValidityDays: number;
  defaultPaymentTerms: string;
  defaultAfterSales: string;
  qrMode: 'uploaded_wechat' | 'generated_url';
  uploadedQrDataUrl?: string;
  qrContentUrl: string;
  qrCaption: string;
  isDemo?: boolean;
  updatedAt: string;
}

export interface Customer {
  id: string;
  name: string;
  phone: string;
  wechatId: string;
  projectName: string;
  region: string;
  address: string;
  notes: string;
  isDemo?: boolean;
  createdAt: string;
  updatedAt: string;
}

export type MaterialUnit = '㎡' | 'm' | '件' | '套' | 'kg' | '吨' | 'm³' | '张' | '扇';

export interface Material {
  id: string;
  name: string;
  category: string;
  brand: string;
  model: string;
  spec: string;
  color: string;
  unit: MaterialUnit;
  costPrice: number;
  salePrice: number;
  defaultWasteRate: number; // e.g., 5 means 5%
  notes: string;
  isFavorite: boolean;
  isDemo?: boolean;
  updatedAt: string;
}

export interface Accessory {
  id: string;
  name: string;
  category: string;
  brand: string;
  model: string;
  spec: string;
  unit: MaterialUnit;
  costPrice: number;
  salePrice: number;
  notes: string;
  isFavorite: boolean;
  isDemo?: boolean;
  updatedAt: string;
}

export interface PricingRule {
  unit: DimensionUnit;
  minBillingArea: number; // e.g. 1.0 sqm
  minAreaScope: MinAreaScope;
  areaRoundingStep: AreaRoundingStep;
  minChargePerItem: number; // e.g. 200 yuan
  wasteRate: number; // percentage e.g. 5 for 5%
  wasteScope: WasteScope;
  processingFeeMethod: ProcessingFeeMethod;
  processingFeePrice: number;
  processingCostPrice: number;
}

export type WindowPricingMode = 'package' | 'split';

export interface WindowAccessorySelection {
  id: string;
  accessoryId?: string;
  name: string;
  unit: MaterialUnit;
  quantity: number;
  costPrice: number;
  salePrice: number;
  includedInPackage?: boolean;
}

export interface WindowConfig {
  windowCode: string; // e.g. C01
  windowType: string; // 固定窗/平开窗/推拉窗/内开内倒窗/阳光房/推拉门/平开门/折叠门/自定义
  pricingMode: WindowPricingMode;
  profileBrand: string;
  profileSeries: string;
  profileSpec: string;
  profileColor: string;
  wallThickness: string;
  profileCostPrice: number;
  profileSalePrice: number; // per sqm (used in split mode or reference)
  glassType: string;
  glassSpec: string;
  glassIndependentPricing: boolean; // in package mode: upgrade charge; in split mode: always charged
  glassCostPrice: number;
  glassSalePrice: number;
  sashCount: number;
  sashOpenType: string;
  sashIncludedInBase: boolean;
  sashCostPrice: number;
  sashSalePrice: number;
  hardwareSetName: string;
  hardwareIncludedInBase: boolean;
  hardwareCostPrice: number;
  hardwareSalePrice: number;
  accessories: WindowAccessorySelection[];
}

export type CabinetPricingBasis = 'projection' | 'expanded' | 'linear' | 'piece' | 'package';

export interface CabinetUpgradeItem {
  id: string;
  name: string;
  category: string;
  unit: MaterialUnit;
  quantity: number;
  costPrice: number;
  salePrice: number;
  isUpgrade: boolean; // false = base included, true = extra charge
}

export interface CabinetConfig {
  cabinetCode: string; // e.g. G01
  cabinetType: string; // 衣柜/橱柜/书柜/电视柜/鞋柜/榻榻米/餐边柜/浴室柜/自定义柜体
  pricingBasis: CabinetPricingBasis;
  carcassBoard: string;
  doorMaterial: string;
  backBoard: string;
  hardwareBrand: string;
  edgeBanding: string;
  countertopMaterial: string;
  countertopLengthM: number;
  countertopCostPrice: number;
  countertopSalePrice: number;
  specialProcessingNote: string;
  upgrades: CabinetUpgradeItem[];
}

export interface ItemAccessoryLine {
  id: string;
  accessoryId?: string;
  name: string;
  spec?: string;
  unit: MaterialUnit;
  quantity: number;
  costPrice: number; // snapshot at quote time
  salePrice: number; // snapshot at quote time
  pricingBasis?: 'per_item' | 'per_sqm' | 'per_m' | 'fixed_total';
}

export interface ProductTemplate {
  id: string;
  name: string;
  industry: IndustryCategory;
  pricingMethod: PricingMethod;
  defaultWidth: number;
  defaultHeight: number;
  defaultDepth: number;
  defaultLength: number;
  defaultQuantity: number;
  defaultUnitCost: number;
  defaultUnitPrice: number;
  customFormula?: string;
  pricingRule: PricingRule;
  materialSpecSummary: string;
  windowConfig?: WindowConfig;
  cabinetConfig?: CabinetConfig;
  defaultAccessories: ItemAccessoryLine[];
  defaultInstallFeePerUnit: number;
  defaultInstallCostPerUnit: number;
  notes: string;
  isFavorite: boolean;
  isDemo?: boolean;
  updatedAt: string;
}

export interface QuoteItem {
  id: string;
  code: string; // e.g. C01, G01, P01
  name: string;
  industry: IndustryCategory;
  pricingMethod: PricingMethod;
  /** Dimensions in the item's selected unit */
  width: number;
  height: number;
  depth: number; // used for volume
  length: number; // used for linear or expanded length
  expandedWidth: number; // used for expanded_area
  weight: number; // used for weight
  weightUnit: WeightUnit;
  quantity: number;
  /** Snapshot prices (independent from future Material DB updates) */
  unitCost: number;
  unitPrice: number;
  fixedCost: number;
  fixedPrice: number;
  customFormula: string;
  pricingRule: PricingRule;
  materialSnapshotName: string;
  materialSnapshotSpec: string;
  windowConfig?: WindowConfig;
  cabinetConfig?: CabinetConfig;
  accessories: ItemAccessoryLine[];
  productImageDataUrl?: string;
  customerNotes: string; // visible on customer quote
  internalNotes: string; // strictly internal, NEVER shown to customer
}

export type ExtraFeeType =
  | 'installation'
  | 'shipping'
  | 'upstairs'
  | 'measurement'
  | 'processing'
  | 'packaging'
  | 'custom';

export type ExtraFeeCalcMode = 'fixed' | 'per_sqm' | 'per_item';

export interface ExtraFee {
  id: string;
  type: ExtraFeeType;
  name: string;
  calcMode: ExtraFeeCalcMode;
  quantity: number; // used when fixed or custom multiplier
  costAmount: number; // internal cost unit price
  saleAmount: number; // customer sale unit price
  notes?: string;
}

export interface DiscountConfig {
  type: DiscountType;
  value: number; // fixed yuan, percent off (e.g. 10 = -10%), discount_rate (e.g. 95 = 95折), or manual_override final price
}

export interface TaxConfig {
  mode: TaxMode;
  rate: number; // e.g. 0, 3, 6, 9, 13
}

export interface InternalExtraCosts {
  laborCost: number;
  otherCost: number;
}

export interface QuoteItemCalculation {
  itemId: string;
  actualUnitArea: number; // sqm per single piece
  actualTotalArea: number; // sqm * qty
  billingUnitArea: number; // after rounding & per-item min area
  billingTotalArea: number;
  totalLinearMeters: number;
  totalWeightKg: number;
  totalVolumeM3: number;
  wasteArea: number;
  materialUsageArea: number;
  baseMaterialSale: number;
  baseMaterialCost: number;
  wasteSale: number;
  wasteCost: number;
  accessorySale: number;
  accessoryCost: number;
  processingSale: number;
  processingCost: number;
  subtotalBeforeMinCharge: number;
  minChargeApplied: boolean;
  finalItemSale: number;
  finalItemCost: number;
  itemProfit: number;
  itemMarginRate: number; // 0..100
  configSummary: string;
  warnings: string[];
}

export interface QuoteCalculationResult {
  items: QuoteItemCalculation[];
  totalItemCount: number; // sum of quantities
  actualTotalArea: number;
  billingTotalArea: number;
  orderMinAreaApplied: boolean;
  materialSaleTotal: number;
  accessorySaleTotal: number;
  wasteSaleTotal: number;
  processingSaleTotal: number;
  productsSubtotal: number;
  installationSale: number;
  shippingSale: number;
  otherFeesSale: number;
  extraFeesTotal: number;
  originalTotal: number; // products + extra fees before discount & tax
  discountAmount: number;
  afterDiscountTotal: number;
  taxAmount: number;
  finalQuoteTotal: number; // final price shown to customer
  revenueExclTax: number;
  // Internal cost & profit analysis
  costBreakdown: {
    materialCost: number;
    accessoryCost: number;
    wasteCost: number;
    processingCost: number;
    installationCost: number;
    shippingCost: number;
    otherFeesCost: number;
    laborCost: number;
    otherInternalCost: number;
    totalCost: number;
  };
  grossProfit: number;
  grossMarginRate: number; // Gross Profit / Revenue * 100
  markupRate: number; // Gross Profit / Total Cost * 100
  profitAlerts: Array<{
    level: 'warning' | 'danger';
    message: string;
  }>;
  validationErrors: string[];
}

export interface QuoteVersionSnapshot {
  versionNumber: number;
  savedAt: string;
  note: string;
  finalQuoteTotal: number;
  totalCost: number;
  grossProfit: number;
  grossMarginRate: number;
  itemCount: number;
  items: QuoteItem[];
  extraFees: ExtraFee[];
  discount: DiscountConfig;
  tax: TaxConfig;
  internalCosts: InternalExtraCosts;
}

export interface Quote {
  id: string;
  quoteNo: string; // e.g. BJ-20261225-001
  version: number;
  status: QuoteStatus;
  companyProfileId: string;
  customerId?: string;
  customerName: string;
  customerPhone: string;
  customerWechat: string;
  projectName: string;
  projectAddress: string;
  quoteDate: string; // YYYY-MM-DD
  validUntil: string; // YYYY-MM-DD
  validityDays: number;
  salesperson: string;
  customerNotes: string; // shown on quote
  internalNotes: string; // strictly internal
  primaryIndustry: IndustryCategory;
  orderMinBillingArea: number; // optional order-level minimum billing area
  items: QuoteItem[];
  extraFees: ExtraFee[];
  discount: DiscountConfig;
  tax: TaxConfig;
  internalCosts: InternalExtraCosts;
  themeId: QuoteThemeId;
  versions: QuoteVersionSnapshot[];
  isDemo?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface QuoteThemeConfig {
  id: QuoteThemeId;
  name: string;
  subtitle: string;
  description: string;
  primaryColor: string;
  accentColor: string;
  titleColor: string;
  headerBg: string;
  headerTextColor: string;
  surfaceBg: string;
  pageBg: string;
  borderColor: string;
  tableHeaderBg: string;
  tableHeaderText: string;
  tableStripeBg: string;
  totalBoxBg: string;
  totalBoxText: string;
  badgeBg: string;
  badgeText: string;
  tableStyle: 'bordered' | 'minimal' | 'striped';
}

export interface QuoteDesignPreferences {
  activeThemeId: QuoteThemeId;
  customPrimaryColor?: string;
  customTitleColor?: string;
  tableStyleOverride?: 'bordered' | 'minimal' | 'striped';
  quoteTitle: string;
  footerTerms: string;
  showUnitPrice: boolean;
  showDimensions: boolean;
  showArea: boolean;
  showDiscount: boolean;
  showProductImage: boolean;
  showCustomerAddress: boolean;
  showTaxLine: boolean;
  defaultExportWidth: 1200 | 1800 | 2400;
}

export interface AppSettings {
  id: 'app_settings';
  activeCompanyProfileId: string;
  defaultDimensionUnit: DimensionUnit;
  minGrossMarginAlert: number; // e.g. 20 (%)
  targetGrossMargin: number; // e.g. 35 (%)
  minOrderSaleAlert: number; // e.g. 500 (yuan)
  backupReminderDays: number; // e.g. 7
  lastBackupAt?: string;
  includeDemoInStats: boolean;
  designPreferences: QuoteDesignPreferences;
}

export interface FullBackupPayload {
  appName: '智报价 Pro';
  schemaVersion: number;
  exportedAt: string;
  summary: {
    companies: number;
    customers: number;
    materials: number;
    accessories: number;
    templates: number;
    quotes: number;
  };
  data: {
    companies: CompanyProfile[];
    customers: Customer[];
    materials: Material[];
    accessories: Accessory[];
    templates: ProductTemplate[];
    quotes: Quote[];
    settings: AppSettings;
  };
}
