import QRCode from 'qrcode';
import {
  CompanyProfile,
  Quote,
  QuoteCalculationResult,
  QuoteDesignPreferences,
  QuoteThemeConfig,
} from '../types/models';
import { QUOTE_THEMES } from '../data/themes';
import { formatArea, formatMoney, roundMoney } from './decimal';
import { formatDimensions } from './pricingEngine';

export interface RenderedQuotePage {
  pageIndex: number;
  totalPages: number;
  width: number;
  height: number;
  pngDataUrl: string;
  jpegDataUrl: string;
}

export interface RenderedQuoteResult {
  pages: RenderedQuotePage[];
  isSegmented: boolean;
  totalLogicalHeight: number;
  exportWidth: number;
}

const FONT_STACK =
  '"PingFang SC", "Microsoft YaHei", "Hiragino Sans GB", "Noto Sans SC", -apple-system, BlinkMacSystemFont, sans-serif';

/** Resolve final theme colors with user custom overrides */
export function resolveTheme(prefs: QuoteDesignPreferences, overrideThemeId?: QuoteThemeConfig['id']): QuoteThemeConfig {
  const base = QUOTE_THEMES[overrideThemeId || prefs.activeThemeId] || QUOTE_THEMES.tech_blue;
  const primary = prefs.customPrimaryColor?.trim() || base.primaryColor;
  const titleColor = prefs.customTitleColor?.trim() || base.titleColor;
  const isLightHeader = base.id === 'minimal_bw' || base.id === 'warm_home';
  return {
    ...base,
    primaryColor: primary,
    headerBg: isLightHeader ? base.headerBg : primary,
    totalBoxBg: primary,
    titleColor,
    tableStyle: prefs.tableStyleOverride || base.tableStyle,
  };
}

/** Generate QR code DataURL (either uploaded WeChat QR or offline URL QR) */
export async function resolveCompanyQrDataUrl(company: CompanyProfile): Promise<string | null> {
  if (company.qrMode === 'uploaded_wechat' && company.uploadedQrDataUrl) {
    return company.uploadedQrDataUrl;
  }
  const content = company.qrContentUrl?.trim() || company.website?.trim();
  if (!content) return null;
  try {
    return await QRCode.toDataURL(content, {
      width: 320,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#0F172A',
        light: '#FFFFFF',
      },
    });
  } catch {
    return null;
  }
}

/** Load image asynchronously from DataURL */
function loadImage(src?: string | null): Promise<HTMLImageElement | null> {
  if (!src) return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/** Draw rounded rectangle path cleanly across all browsers */
function drawRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

/** Accurate CJK + Latin text line wrapping */
export function wrapChineseText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 20,
): string[] {
  if (!text) return [];
  const paragraphs = String(text).split(/\r?\n/);
  const lines: string[] = [];

  for (const para of paragraphs) {
    if (!para) {
      lines.push('');
      continue;
    }
    let current = '';
    for (const ch of para) {
      const test = current + ch;
      if (ctx.measureText(test).width > maxWidth && current.length > 0) {
        lines.push(current);
        current = ch;
        if (lines.length >= maxLines) {
          lines[lines.length - 1] = lines[lines.length - 1].slice(0, -1) + '…';
          return lines;
        }
      } else {
        current = test;
      }
    }
    if (current) {
      lines.push(current);
      if (lines.length >= maxLines) return lines;
    }
  }
  return lines;
}

/** Compute safe maximum logical height (at 1200px logical width) before segmenting */
export function getSafeLogicalMaxHeight(exportWidth: number): number {
  const scale = exportWidth / 1200;
  // iOS Safari safe canvas area limit is ~16.7M pixels; keep comfortable margin at 13.5M pixels & 10000px max height
  const maxPhysicalHeight = Math.min(10000, Math.floor(13_500_000 / exportWidth));
  return Math.floor(maxPhysicalHeight / scale);
}

interface MeasuredRow {
  index: number;
  code: string;
  nameLines: string[];
  specLines: string[];
  dimText: string;
  areaLines: string[];
  qtyText: string;
  unitPriceText: string;
  amountText: string;
  rowHeight: number;
  productImg: HTMLImageElement | null;
}

/**
 * Pure two-pass HTML5 Canvas Quote Long-Image Generator.
 * Strictly NEVER renders cost, profit, margin, or internal notes.
 */
export async function renderQuoteToCanvasImages(params: {
  quote: Quote;
  calc: QuoteCalculationResult;
  company: CompanyProfile;
  prefs: QuoteDesignPreferences;
  exportWidth?: 1200 | 1800 | 2400;
}): Promise<RenderedQuoteResult> {
  const { quote, calc, company, prefs } = params;
  const exportWidth = params.exportWidth || prefs.defaultExportWidth || 1800;
  const scale = exportWidth / 1200;
  const logicalWidth = 1200;
  const padX = 56;
  const contentWidth = logicalWidth - padX * 2; // 1088px
  const theme = resolveTheme(prefs, quote.themeId);

  // Preload all visual assets (Logo, QR code, optional product thumbnails)
  const [logoImg, qrDataUrl] = await Promise.all([
    loadImage(company.logoDataUrl),
    resolveCompanyQrDataUrl(company),
  ]);
  const qrImg = await loadImage(qrDataUrl);
  const productImgs = await Promise.all(
    quote.items.map((it) => (prefs.showProductImage ? loadImage(it.productImageDataUrl) : Promise.resolve(null))),
  );

  // Offscreen canvas for accurate font measurement
  const measureCanvas = document.createElement('canvas');
  measureCanvas.width = 10;
  measureCanvas.height = 10;
  const mctx = measureCanvas.getContext('2d');
  if (!mctx) {
    throw new Error('当前浏览器不支持 Canvas 2D 渲染');
  }

  // Column layout (total = 1088px)
  const colIdx = 58;
  const colAmount = 160;
  const colUnitPrice = prefs.showUnitPrice ? 124 : 0;
  const colQty = 76;
  const colArea = prefs.showArea ? 132 : 0;
  const colDim = prefs.showDimensions ? 148 : 0;
  const colProduct = contentWidth - colIdx - colAmount - colUnitPrice - colQty - colArea - colDim;

  // Measure every item row
  const measuredRows: MeasuredRow[] = quote.items.map((item, idx) => {
    const itemCalc = calc.items[idx];
    const hasImg = Boolean(productImgs[idx]);
    const textMaxW = colProduct - 24 - (hasImg ? 82 : 0);

    mctx.font = `600 20px ${FONT_STACK}`;
    const titleStr = item.code ? `[${item.code}] ${item.name || '定制产品'}` : item.name || '定制产品';
    const nameLines = wrapChineseText(mctx, titleStr, textMaxW, 3);

    mctx.font = `400 15px ${FONT_STACK}`;
    const specLines = wrapChineseText(mctx, itemCalc?.configSummary || '', textMaxW, 5);

    const areaLines: string[] = [];
    if (itemCalc && itemCalc.billingTotalArea > 0) {
      areaLines.push(`${formatArea(itemCalc.billingTotalArea)}㎡`);
      if (Math.abs(itemCalc.billingTotalArea - itemCalc.actualTotalArea) > 0.005) {
        areaLines.push(`(实${formatArea(itemCalc.actualTotalArea)}㎡)`);
      }
    } else if (itemCalc && itemCalc.totalLinearMeters > 0) {
      areaLines.push(`${itemCalc.totalLinearMeters.toFixed(2)}m`);
    } else if (itemCalc && itemCalc.totalWeightKg > 0) {
      areaLines.push(`${itemCalc.totalWeightKg.toFixed(1)}kg`);
    } else if (itemCalc && itemCalc.totalVolumeM3 > 0) {
      areaLines.push(`${itemCalc.totalVolumeM3.toFixed(2)}m³`);
    } else {
      areaLines.push('—');
    }

    const nameBlockH = Math.max(1, nameLines.length) * 27;
    const specBlockH = specLines.length > 0 ? specLines.length * 22 + 8 : 0;
    const textTotalH = nameBlockH + specBlockH;
    const contentH = Math.max(hasImg ? 76 : 44, textTotalH);
    const rowHeight = contentH + 30;

    let unitPriceStr = '—';
    if (item.pricingMethod === 'fixed') {
      unitPriceStr = formatMoney(item.fixedPrice);
    } else if (item.industry === 'doors_windows' && item.windowConfig?.pricingMode === 'split') {
      unitPriceStr = '分项计价';
    } else {
      unitPriceStr = formatMoney(item.unitPrice);
    }

    return {
      index: idx + 1,
      code: item.code,
      nameLines,
      specLines,
      dimText: formatDimensions(item),
      areaLines,
      qtyText: `${item.quantity}`,
      unitPriceText: unitPriceStr,
      amountText: formatMoney(itemCalc?.finalItemSale || 0),
      rowHeight,
      productImg: productImgs[idx],
    };
  });

  // Measure header, customer info box, fee summary, notes, footer
  const fullHeaderH = 216;
  const compactHeaderH = 92;
  const customerBoxH = prefs.showCustomerAddress && quote.projectAddress ? 168 : 134;
  const tableHeaderH = 52;

  // Extra fees lines
  const feeLines: Array<{ label: string; amount: string }> = [];
  if (calc.wasteSaleTotal > 0) {
    feeLines.push({ label: '材料损耗费小计', amount: formatMoney(calc.wasteSaleTotal) });
  }
  if (calc.processingSaleTotal > 0) {
    feeLines.push({ label: '加工费小计', amount: formatMoney(calc.processingSaleTotal) });
  }
  for (const fee of quote.extraFees) {
    const sale =
      fee.calcMode === 'per_sqm'
        ? roundMoney(calc.billingTotalArea * fee.saleAmount)
        : fee.calcMode === 'per_item'
          ? roundMoney(calc.totalItemCount * fee.saleAmount)
          : roundMoney((fee.quantity || 1) * fee.saleAmount);
    if (sale > 0) {
      feeLines.push({ label: fee.name, amount: formatMoney(sale) });
    }
  }

  // Summary block height
  let summaryBlockH = 140 + feeLines.length * 34;
  if (prefs.showDiscount && calc.discountAmount !== 0) summaryBlockH += 36;
  if (prefs.showTaxLine && calc.taxAmount > 0) summaryBlockH += 36;
  summaryBlockH += 108; // Grand total highlight bar

  // Terms & Notes block height
  mctx.font = `400 16px ${FONT_STACK}`;
  const noteTextList: string[] = [];
  if (quote.customerNotes.trim()) noteTextList.push(`报价备注：${quote.customerNotes.trim()}`);
  if (company.defaultPaymentTerms.trim()) noteTextList.push(`付款方式：${company.defaultPaymentTerms.trim()}`);
  if (company.defaultAfterSales.trim()) noteTextList.push(`交付与质保：${company.defaultAfterSales.trim()}`);
  if (prefs.footerTerms.trim()) noteTextList.push(prefs.footerTerms.trim());

  const wrappedNotes: string[] = [];
  for (const nt of noteTextList) {
    wrappedNotes.push(...wrapChineseText(mctx, nt, contentWidth - 44, 6));
  }
  const notesBlockH = wrappedNotes.length > 0 ? wrappedNotes.length * 25 + 64 : 0;

  // Footer contact & QR block
  const footerBlockH = 224;
  const pageBottomPad = 48;

  // Determine segmentation against safe max logical height
  const safeMaxH = getSafeLogicalMaxHeight(exportWidth);
  const totalRowsH = measuredRows.reduce((s, r) => s + r.rowHeight, 0);
  const fullSinglePageH =
    fullHeaderH +
    28 +
    customerBoxH +
    28 +
    tableHeaderH +
    totalRowsH +
    28 +
    summaryBlockH +
    (notesBlockH > 0 ? 24 + notesBlockH : 0) +
    28 +
    footerBlockH +
    pageBottomPad;

  // Partition rows into pages if needed
  interface PagePlan {
    isFirst: boolean;
    isLast: boolean;
    rows: MeasuredRow[];
    logicalHeight: number;
  }

  const pagePlans: PagePlan[] = [];
  if (fullSinglePageH <= safeMaxH || measuredRows.length <= 1) {
    pagePlans.push({
      isFirst: true,
      isLast: true,
      rows: measuredRows,
      logicalHeight: Math.min(fullSinglePageH, safeMaxH),
    });
  } else {
    let cursor = 0;
    let pageIdx = 0;
    while (cursor < measuredRows.length) {
      const isFirst = pageIdx === 0;
      const baseTop = isFirst
        ? fullHeaderH + 28 + customerBoxH + 28 + tableHeaderH
        : compactHeaderH + 24 + tableHeaderH;
      const tailHeight = summaryBlockH + (notesBlockH > 0 ? 24 + notesBlockH : 0) + 28 + footerBlockH + pageBottomPad + 48;

      const pageRows: MeasuredRow[] = [];
      let accH = baseTop;
      while (cursor < measuredRows.length) {
        const nextRow = measuredRows[cursor];
        const remainingCount = measuredRows.length - cursor - 1;
        const neededBottom = remainingCount === 0 ? tailHeight : 96;
        if (pageRows.length > 0 && accH + nextRow.rowHeight + neededBottom > safeMaxH) {
          break;
        }
        pageRows.push(nextRow);
        accH += nextRow.rowHeight;
        cursor++;
      }

      const isLast = cursor >= measuredRows.length;
      const pageH = isLast ? accH + tailHeight : accH + 84;
      pagePlans.push({ isFirst, isLast, rows: pageRows, logicalHeight: pageH });
      pageIdx++;
    }
  }

  // Render each planned page onto a high-DPI Canvas
  const renderedPages: RenderedQuotePage[] = [];
  const totalPages = pagePlans.length;

  for (let p = 0; p < totalPages; p++) {
    const plan = pagePlans[p];
    const canvas = document.createElement('canvas');
    const physW = Math.round(logicalWidth * scale);
    const physH = Math.round(plan.logicalHeight * scale);
    canvas.width = physW;
    canvas.height = physH;

    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('无法初始化画布渲染上下文');
    ctx.scale(scale, scale);

    // Background
    ctx.fillStyle = theme.pageBg;
    ctx.fillRect(0, 0, logicalWidth, plan.logicalHeight);

    // Main Card Container
    ctx.fillStyle = theme.surfaceBg;
    ctx.fillRect(0, 0, logicalWidth, plan.logicalHeight);

    let y = 0;

    // 1. HEADER
    if (plan.isFirst) {
      ctx.fillStyle = theme.headerBg;
      ctx.fillRect(0, 0, logicalWidth, fullHeaderH);

      // Subtle bottom divider for light header themes
      if (theme.id === 'minimal_bw' || theme.id === 'warm_home') {
        ctx.fillStyle = theme.primaryColor;
        ctx.fillRect(0, fullHeaderH - 4, logicalWidth, 4);
      } else {
        // Brand accent stripe at top
        ctx.fillStyle = theme.accentColor;
        ctx.fillRect(0, 0, logicalWidth, 8);
      }

      let leftX = padX;
      if (logoImg) {
        const boxSize = 84;
        const boxY = 48;
        ctx.save();
        drawRoundRect(ctx, leftX, boxY, boxSize, boxSize, 14);
        ctx.fillStyle = '#FFFFFF';
        ctx.fill();
        ctx.clip();
        const ratio = Math.min((boxSize - 12) / logoImg.width, (boxSize - 12) / logoImg.height);
        const dw = logoImg.width * ratio;
        const dh = logoImg.height * ratio;
        ctx.drawImage(logoImg, leftX + (boxSize - dw) / 2, boxY + (boxSize - dh) / 2, dw, dh);
        ctx.restore();
        leftX += boxSize + 24;
      }

      // Company Name
      ctx.fillStyle = theme.headerTextColor;
      ctx.font = `700 32px ${FONT_STACK}`;
      ctx.textBaseline = 'top';
      ctx.textAlign = 'left';
      const maxCompanyW = 620 - (logoImg ? 108 : 0);
      const compLines = wrapChineseText(ctx, company.name || '定制产品报价单', maxCompanyW, 2);
      compLines.forEach((line, i) => {
        ctx.fillText(line, leftX, 50 + i * 38);
      });

      // Slogan
      if (company.slogan) {
        ctx.globalAlpha = 0.85;
        ctx.font = `400 17px ${FONT_STACK}`;
        ctx.fillText(company.slogan, leftX, 54 + compLines.length * 38 + 6);
        ctx.globalAlpha = 1;
      }

      // Right side: Quote Title & Quote No
      ctx.textAlign = 'right';
      ctx.fillStyle = theme.titleColor;
      ctx.font = `700 34px ${FONT_STACK}`;
      ctx.fillText(prefs.quoteTitle || '产品定制报价单', logicalWidth - padX, 52);

      // Quote No badge
      const badgeText = `单号：${quote.quoteNo}  ·  V${quote.version}`;
      ctx.font = `600 16px ${FONT_STACK}`;
      const badgeW = ctx.measureText(badgeText).width + 28;
      const badgeX = logicalWidth - padX - badgeW;
      const badgeY = 104;
      drawRoundRect(ctx, badgeX, badgeY, badgeW, 34, 8);
      ctx.fillStyle =
        theme.id === 'minimal_bw' || theme.id === 'warm_home'
          ? theme.badgeBg
          : 'rgba(255,255,255,0.16)';
      ctx.fill();
      ctx.fillStyle =
        theme.id === 'minimal_bw' || theme.id === 'warm_home' ? theme.badgeText : '#FFFFFF';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(badgeText, badgeX + badgeW / 2, badgeY + 17);

      // Quote Date & Validity
      ctx.textAlign = 'right';
      ctx.textBaseline = 'top';
      ctx.fillStyle = theme.headerTextColor;
      ctx.globalAlpha = 0.88;
      ctx.font = `400 16px ${FONT_STACK}`;
      ctx.fillText(
        `报价日期：${quote.quoteDate}   ｜   有效期至：${quote.validUntil}`,
        logicalWidth - padX,
        154,
      );
      ctx.globalAlpha = 1;

      y = fullHeaderH + 28;

      // 2. CUSTOMER & PROJECT INFO CARD
      drawRoundRect(ctx, padX, y, contentWidth, customerBoxH, 12);
      ctx.fillStyle = theme.tableStripeBg;
      ctx.fill();
      ctx.strokeStyle = theme.borderColor;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      const infoRows: Array<[string, string, string, string]> = [
        ['客户名称', quote.customerName || '尊贵客户', '联系电话', quote.customerPhone || '—'],
        ['项目名称', quote.projectName || '定制项目', '业务顾问', quote.salesperson || company.contactName || '—'],
      ];
      if (prefs.showCustomerAddress && quote.projectAddress) {
        infoRows.push(['项目地址', quote.projectAddress, '报价状态', `共 ${calc.totalItemCount} 件 / ${formatArea(calc.billingTotalArea)}㎡`]);
      } else {
        infoRows.push(['报价汇总', `共 ${quote.items.length} 项产品（${calc.totalItemCount} 件）`, '计费面积', calc.billingTotalArea > 0 ? `${formatArea(calc.billingTotalArea)} ㎡` : '按项计价']);
      }

      infoRows.forEach((row, rIdx) => {
        const ry = y + 22 + rIdx * 38;
        ctx.font = `500 16px ${FONT_STACK}`;
        ctx.fillStyle = '#64748B';
        ctx.fillText(row[0], padX + 24, ry);
        ctx.font = `600 17px ${FONT_STACK}`;
        ctx.fillStyle = '#0F172A';
        const leftVal = wrapChineseText(ctx, row[1], 450, 1)[0] || '—';
        ctx.fillText(leftVal, padX + 110, ry - 1);

        ctx.font = `500 16px ${FONT_STACK}`;
        ctx.fillStyle = '#64748B';
        ctx.fillText(row[2], padX + 610, ry);
        ctx.font = `600 17px ${FONT_STACK}`;
        ctx.fillStyle = '#0F172A';
        const rightVal = wrapChineseText(ctx, row[3], 360, 1)[0] || '—';
        ctx.fillText(rightVal, padX + 696, ry - 1);
      });

      y += customerBoxH + 28;
    } else {
      // Continuation page compact header
      ctx.fillStyle = theme.headerBg;
      ctx.fillRect(0, 0, logicalWidth, compactHeaderH);
      ctx.fillStyle = theme.headerTextColor;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.font = `700 24px ${FONT_STACK}`;
      ctx.fillText(`${company.name} · ${prefs.quoteTitle || '产品定制报价单'}（续页）`, padX, compactHeaderH / 2);
      ctx.textAlign = 'right';
      ctx.font = `500 17px ${FONT_STACK}`;
      ctx.fillText(`单号：${quote.quoteNo}  ｜  第 ${p + 1}/${totalPages} 页`, logicalWidth - padX, compactHeaderH / 2);
      y = compactHeaderH + 24;
    }

    // 3. ITEMS TABLE HEADER
    drawRoundRect(ctx, padX, y, contentWidth, tableHeaderH, 8);
    ctx.fillStyle = theme.tableHeaderBg;
    ctx.fill();
    if (theme.tableStyle === 'bordered') {
      ctx.strokeStyle = theme.borderColor;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    ctx.fillStyle = theme.tableHeaderText;
    ctx.font = `700 17px ${FONT_STACK}`;
    ctx.textBaseline = 'middle';
    const thY = y + tableHeaderH / 2;

    let colX = padX;
    ctx.textAlign = 'center';
    ctx.fillText('序号', colX + colIdx / 2, thY);
    colX += colIdx;

    ctx.textAlign = 'left';
    ctx.fillText('产品名称及配置说明', colX + 12, thY);
    colX += colProduct;

    if (prefs.showDimensions) {
      ctx.textAlign = 'center';
      ctx.fillText('规格尺寸', colX + colDim / 2, thY);
      colX += colDim;
    }
    if (prefs.showArea) {
      ctx.textAlign = 'center';
      ctx.fillText('计费量/面积', colX + colArea / 2, thY);
      colX += colArea;
    }

    ctx.textAlign = 'center';
    ctx.fillText('数量', colX + colQty / 2, thY);
    colX += colQty;

    if (prefs.showUnitPrice) {
      ctx.textAlign = 'right';
      ctx.fillText('参考单价', colX + colUnitPrice - 12, thY);
      colX += colUnitPrice;
    }

    ctx.textAlign = 'right';
    ctx.fillText('单项金额', colX + colAmount - 14, thY);

    y += tableHeaderH;

    // 4. TABLE ROWS
    for (let rIdx = 0; rIdx < plan.rows.length; rIdx++) {
      const row = plan.rows[rIdx];
      const isEven = rIdx % 2 === 1;

      if (theme.tableStyle === 'striped' && isEven) {
        ctx.fillStyle = theme.tableStripeBg;
        ctx.fillRect(padX, y, contentWidth, row.rowHeight);
      }

      // Row divider
      ctx.strokeStyle = theme.borderColor;
      ctx.lineWidth = theme.tableStyle === 'bordered' ? 1.2 : 1;
      ctx.beginPath();
      ctx.moveTo(padX, y + row.rowHeight);
      ctx.lineTo(padX + contentWidth, y + row.rowHeight);
      ctx.stroke();

      if (theme.tableStyle === 'bordered') {
        ctx.strokeRect(padX, y, contentWidth, row.rowHeight);
      }

      const midY = y + row.rowHeight / 2;
      let cx = padX;

      // Index
      ctx.fillStyle = '#475569';
      ctx.font = `600 17px ${FONT_STACK}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(row.index).padStart(2, '0'), cx + colIdx / 2, midY);
      cx += colIdx;

      // Product Image (optional) + Name & Config specs
      let textLeft = cx + 12;
      if (row.productImg) {
        const imgS = 68;
        const imgY = y + (row.rowHeight - imgS) / 2;
        ctx.save();
        drawRoundRect(ctx, textLeft, imgY, imgS, imgS, 8);
        ctx.clip();
        ctx.drawImage(row.productImg, textLeft, imgY, imgS, imgS);
        ctx.restore();
        textLeft += imgS + 14;
      }

      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      let ty = y + 15;
      ctx.fillStyle = '#0F172A';
      ctx.font = `600 19px ${FONT_STACK}`;
      for (const nl of row.nameLines) {
        ctx.fillText(nl, textLeft, ty);
        ty += 27;
      }
      if (row.specLines.length > 0) {
        ty += 4;
        ctx.fillStyle = '#64748B';
        ctx.font = `400 15px ${FONT_STACK}`;
        for (const sl of row.specLines) {
          ctx.fillText(sl, textLeft, ty);
          ty += 22;
        }
      }
      cx += colProduct;

      // Dimensions
      if (prefs.showDimensions) {
        ctx.fillStyle = '#334155';
        ctx.font = `500 15px ${FONT_STACK}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const dimWrapped = wrapChineseText(ctx, row.dimText, colDim - 10, 2);
        const startY = midY - ((dimWrapped.length - 1) * 20) / 2;
        dimWrapped.forEach((dl, i) => ctx.fillText(dl, cx + colDim / 2, startY + i * 20));
        cx += colDim;
      }

      // Area / Billing measure
      if (prefs.showArea) {
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const startY = midY - ((row.areaLines.length - 1) * 20) / 2;
        row.areaLines.forEach((al, i) => {
          ctx.fillStyle = i === 0 ? '#0F172A' : '#64748B';
          ctx.font = i === 0 ? `600 16px ${FONT_STACK}` : `400 13px ${FONT_STACK}`;
          ctx.fillText(al, cx + colArea / 2, startY + i * 20);
        });
        cx += colArea;
      }

      // Quantity
      ctx.fillStyle = '#0F172A';
      ctx.font = `600 17px ${FONT_STACK}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(row.qtyText, cx + colQty / 2, midY);
      cx += colQty;

      // Unit Price
      if (prefs.showUnitPrice) {
        ctx.fillStyle = '#334155';
        ctx.font = `500 16px ${FONT_STACK}`;
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillText(row.unitPriceText, cx + colUnitPrice - 12, midY);
        cx += colUnitPrice;
      }

      // Item Amount (right aligned, bold)
      ctx.fillStyle = '#0F172A';
      ctx.font = `700 19px ${FONT_STACK}`;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(row.amountText, cx + colAmount - 14, midY);

      y += row.rowHeight;
    }

    // 5. SUMMARY, NOTES & FOOTER ON LAST PAGE
    if (plan.isLast) {
      y += 28;

      // Summary card
      const sumBoxX = padX;
      const sumTopY = y;
      drawRoundRect(ctx, sumBoxX, sumTopY, contentWidth, summaryBlockH, 12);
      ctx.fillStyle = theme.tableStripeBg;
      ctx.fill();
      ctx.strokeStyle = theme.borderColor;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      let sy = sumTopY + 24;
      const drawSummaryLine = (label: string, value: string, color = '#0F172A', bold = false) => {
        ctx.textBaseline = 'top';
        ctx.textAlign = 'left';
        ctx.font = `${bold ? '600' : '400'} 18px ${FONT_STACK}`;
        ctx.fillStyle = '#475569';
        ctx.fillText(label, sumBoxX + 28, sy);

        ctx.textAlign = 'right';
        ctx.font = `${bold ? '700' : '600'} 19px ${FONT_STACK}`;
        ctx.fillStyle = color;
        ctx.fillText(value, sumBoxX + contentWidth - 28, sy);
        sy += 34;
      };

      drawSummaryLine(
        `产品明细合计（共 ${calc.totalItemCount} 件${calc.billingTotalArea > 0 ? `，计费面积 ${formatArea(calc.billingTotalArea)}㎡` : ''}）`,
        formatMoney(calc.productsSubtotal),
        '#0F172A',
        true,
      );

      for (const fl of feeLines) {
        drawSummaryLine(fl.label, fl.amount);
      }

      if (prefs.showDiscount && calc.discountAmount !== 0) {
        const isReduction = calc.discountAmount > 0;
        drawSummaryLine(
          isReduction ? '整单优惠减免' : '价格调整',
          `${isReduction ? '-' : '+'}${formatMoney(Math.abs(calc.discountAmount))}`,
          isReduction ? '#059669' : '#D97706',
          true,
        );
      }

      if (prefs.showTaxLine && calc.taxAmount > 0) {
        const taxLabel =
          quote.tax.mode === 'included'
            ? `含税说明（已含 ${quote.tax.rate}% 税额）`
            : `增值税费（+${quote.tax.rate}%）`;
        drawSummaryLine(taxLabel, formatMoney(calc.taxAmount));
      }

      // Prominent Grand Total Bar
      const totalBarY = sumTopY + summaryBlockH - 96;
      drawRoundRect(ctx, sumBoxX + 16, totalBarY, contentWidth - 32, 80, 10);
      ctx.fillStyle = theme.totalBoxBg;
      ctx.fill();

      ctx.fillStyle = theme.totalBoxText;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.font = `600 22px ${FONT_STACK}`;
      ctx.fillText(
        quote.tax.rate > 0 ? `最终报价总额（含税 ${quote.tax.rate}%）` : '最终报价总额（人民币）',
        sumBoxX + 42,
        totalBarY + 40,
      );

      ctx.textAlign = 'right';
      ctx.font = `800 38px ${FONT_STACK}`;
      ctx.fillText(formatMoney(calc.finalQuoteTotal), sumBoxX + contentWidth - 42, totalBarY + 40);

      y = sumTopY + summaryBlockH;

      // Notes & Terms
      if (notesBlockH > 0) {
        y += 24;
        drawRoundRect(ctx, padX, y, contentWidth, notesBlockH, 10);
        ctx.fillStyle = '#FFFFFF';
        ctx.fill();
        ctx.strokeStyle = theme.borderColor;
        ctx.lineWidth = 1.2;
        ctx.stroke();

        ctx.fillStyle = theme.primaryColor;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.font = `700 18px ${FONT_STACK}`;
        ctx.fillText('报价说明与服务条款', padX + 22, y + 18);

        ctx.fillStyle = '#475569';
        ctx.font = `400 16px ${FONT_STACK}`;
        wrappedNotes.forEach((line, i) => {
          ctx.fillText(line, padX + 22, y + 48 + i * 25);
        });
        y += notesBlockH;
      }

      // Footer: Company Contact + QR Code
      y += 28;
      drawRoundRect(ctx, padX, y, contentWidth, footerBlockH, 12);
      ctx.fillStyle = theme.tableStripeBg;
      ctx.fill();
      ctx.strokeStyle = theme.borderColor;
      ctx.lineWidth = 1.2;
      ctx.stroke();

      const contactLeft = padX + 28;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = theme.primaryColor;
      ctx.font = `700 22px ${FONT_STACK}`;
      ctx.fillText(company.name || '联系我们', contactLeft, y + 26);

      ctx.fillStyle = '#334155';
      ctx.font = `500 17px ${FONT_STACK}`;
      const contactInfoLines = [
        `联系人：${company.contactName || quote.salesperson || '—'}    电话：${company.phone || '—'}`,
        company.wechatId ? `微信号：${company.wechatId}${company.website ? `    官网：${company.website}` : ''}` : company.website ? `官网：${company.website}` : '',
        company.address ? `地址：${company.address}` : '',
        company.slogan ? `「${company.slogan}」` : '',
      ].filter(Boolean);

      const contactMaxW = qrImg ? contentWidth - 260 : contentWidth - 60;
      let cy = y + 64;
      for (const cl of contactInfoLines) {
        const wLines = wrapChineseText(ctx, cl, contactMaxW, 2);
        for (const wl of wLines) {
          ctx.fillText(wl, contactLeft, cy);
          cy += 29;
        }
      }

      // QR Code on right
      if (qrImg) {
        const qrBoxSize = 148;
        const qrX = padX + contentWidth - qrBoxSize - 32;
        const qrY = y + 22;
        drawRoundRect(ctx, qrX - 8, qrY - 8, qrBoxSize + 16, qrBoxSize + 16, 10);
        ctx.fillStyle = '#FFFFFF';
        ctx.fill();
        ctx.strokeStyle = theme.borderColor;
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.drawImage(qrImg, qrX, qrY, qrBoxSize, qrBoxSize);

        ctx.fillStyle = '#475569';
        ctx.font = `500 14px ${FONT_STACK}`;
        ctx.textAlign = 'center';
        ctx.fillText(company.qrCaption || '扫码联系顾问', qrX + qrBoxSize / 2, qrY + qrBoxSize + 16);
      }

      // Bottom subtle page stamp
      ctx.fillStyle = '#94A3B8';
      ctx.font = `400 13px ${FONT_STACK}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      const pageStamp = totalPages > 1 ? `第 ${p + 1} / ${totalPages} 页  ·  ` : '';
      ctx.fillText(
        `${pageStamp}由 智报价 Pro 本地生成 · 有效期至 ${quote.validUntil}`,
        logicalWidth / 2,
        plan.logicalHeight - 16,
      );
    } else {
      // Non-final page bottom continuation notice
      ctx.fillStyle = '#64748B';
      ctx.font = `500 16px ${FONT_STACK}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        `接下一页（第 ${p + 1} / ${totalPages} 页）  ·  报价单号：${quote.quoteNo}`,
        logicalWidth / 2,
        plan.logicalHeight - 40,
      );
    }

    renderedPages.push({
      pageIndex: p + 1,
      totalPages,
      width: physW,
      height: physH,
      pngDataUrl: canvas.toDataURL('image/png'),
      jpegDataUrl: canvas.toDataURL('image/jpeg', 0.94),
    });
  }

  return {
    pages: renderedPages,
    isSegmented: renderedPages.length > 1,
    totalLogicalHeight: fullSinglePageH,
    exportWidth,
  };
}

/** Generate clean printable HTML document for browser Print / Save as PDF (strictly customer-safe) */
export function openPrintableQuoteWindow(params: {
  quote: Quote;
  calc: QuoteCalculationResult;
  company: CompanyProfile;
  prefs: QuoteDesignPreferences;
  qrDataUrl?: string | null;
}): void {
  const { quote, calc, company, prefs, qrDataUrl } = params;
  const theme = resolveTheme(prefs, quote.themeId);
  const esc = (s: string) =>
    String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const rowsHtml = quote.items
    .map((item, idx) => {
      const r = calc.items[idx];
      return `<tr>
        <td style="text-align:center">${idx + 1}</td>
        <td>
          <div style="font-weight:600;color:#0f172a">${item.code ? `[${esc(item.code)}] ` : ''}${esc(item.name)}</div>
          <div style="font-size:12px;color:#64748b;margin-top:3px">${esc(r?.configSummary || '')}</div>
        </td>
        ${prefs.showDimensions ? `<td style="text-align:center">${esc(formatDimensions(item))}</td>` : ''}
        ${prefs.showArea ? `<td style="text-align:center">${r && r.billingTotalArea > 0 ? `${formatArea(r.billingTotalArea)}㎡` : '—'}</td>` : ''}
        <td style="text-align:center">${item.quantity}</td>
        ${prefs.showUnitPrice ? `<td style="text-align:right">${item.pricingMethod === 'fixed' ? formatMoney(item.fixedPrice) : formatMoney(item.unitPrice)}</td>` : ''}
        <td style="text-align:right;font-weight:700">${formatMoney(r?.finalItemSale || 0)}</td>
      </tr>`;
    })
    .join('');

  const html = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<title>${esc(quote.quoteNo)} - ${esc(prefs.quoteTitle)}</title>
<style>
  @page { size: A4; margin: 14mm; }
  body { font-family: "PingFang SC", "Microsoft YaHei", sans-serif; color: #0f172a; margin: 0; padding: 24px; background: #fff; }
  .header { display:flex; justify-content:space-between; align-items:flex-start; border-bottom: 3px solid ${theme.primaryColor}; padding-bottom: 14px; margin-bottom: 18px; }
  .brand { display:flex; gap:14px; align-items:center; }
  .brand img { width:56px; height:56px; object-fit:contain; border-radius:8px; border:1px solid #e2e8f0; padding:4px; }
  .title { font-size:24px; font-weight:700; color:${theme.primaryColor}; }
  .meta-grid { display:grid; grid-template-columns:1fr 1fr; gap:8px 24px; background:#f8fafc; border:1px solid #e2e8f0; border-radius:8px; padding:12px 16px; margin-bottom:18px; font-size:13px; }
  table { width:100%; border-collapse:collapse; margin-bottom:18px; font-size:13px; }
  th { background:${theme.tableHeaderBg}; color:${theme.tableHeaderText}; padding:9px 8px; border:1px solid #cbd5e1; }
  td { padding:9px 8px; border:1px solid #cbd5e1; vertical-align:middle; }
  .summary { border:1px solid #cbd5e1; border-radius:8px; padding:14px 18px; background:#f8fafc; margin-bottom:16px; }
  .sum-row { display:flex; justify-content:space-between; font-size:14px; margin-bottom:6px; }
  .grand { background:${theme.primaryColor}; color:#fff; padding:12px 16px; border-radius:6px; display:flex; justify-content:space-between; align-items:center; margin-top:10px; }
  .grand strong { font-size:22px; }
  .footer { display:flex; justify-content:space-between; align-items:center; border-top:1px solid #e2e8f0; padding-top:14px; font-size:13px; color:#475569; }
  .no-print { text-align:right; margin-bottom:12px; }
  @media print { .no-print { display:none; } body { padding:0; } }
</style>
</head>
<body>
  <div class="no-print">
    <button onclick="window.print()" style="padding:8px 18px;background:${theme.primaryColor};color:#fff;border:none;border-radius:6px;cursor:pointer;font-size:14px">打印 / 另存为 PDF</button>
  </div>
  <div class="header">
    <div class="brand">
      ${company.logoDataUrl ? `<img src="${company.logoDataUrl}" alt="Logo" />` : ''}
      <div>
        <div style="font-size:20px;font-weight:700">${esc(company.name)}</div>
        <div style="font-size:13px;color:#64748b;margin-top:3px">${esc(company.slogan)}</div>
      </div>
    </div>
    <div style="text-align:right">
      <div class="title">${esc(prefs.quoteTitle)}</div>
      <div style="font-size:13px;color:#475569;margin-top:4px">单号：${esc(quote.quoteNo)} · V${quote.version}</div>
      <div style="font-size:12px;color:#64748b">报价日期：${esc(quote.quoteDate)} ｜ 有效期至：${esc(quote.validUntil)}</div>
    </div>
  </div>
  <div class="meta-grid">
    <div><strong>客户名称：</strong>${esc(quote.customerName || '尊贵客户')}</div>
    <div><strong>联系电话：</strong>${esc(quote.customerPhone || '—')}</div>
    <div><strong>项目名称：</strong>${esc(quote.projectName || '定制项目')}</div>
    <div><strong>业务顾问：</strong>${esc(quote.salesperson || company.contactName || '—')}</div>
    ${prefs.showCustomerAddress && quote.projectAddress ? `<div style="grid-column:span 2"><strong>项目地址：</strong>${esc(quote.projectAddress)}</div>` : ''}
  </div>
  <table>
    <thead>
      <tr>
        <th style="width:44px">序号</th>
        <th style="text-align:left">产品名称与配置说明</th>
        ${prefs.showDimensions ? '<th style="width:110px">尺寸规格</th>' : ''}
        ${prefs.showArea ? '<th style="width:88px">计费量</th>' : ''}
        <th style="width:52px">数量</th>
        ${prefs.showUnitPrice ? '<th style="width:88px;text-align:right">单价</th>' : ''}
        <th style="width:105px;text-align:right">单项金额</th>
      </tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div class="summary">
    <div class="sum-row"><span>产品小计（共 ${calc.totalItemCount} 件）</span><strong>${formatMoney(calc.productsSubtotal)}</strong></div>
    ${calc.extraFeesTotal > 0 ? `<div class="sum-row"><span>安装、运输及其他附加费</span><strong>${formatMoney(calc.extraFeesTotal)}</strong></div>` : ''}
    ${prefs.showDiscount && calc.discountAmount > 0 ? `<div class="sum-row" style="color:#059669"><span>整单优惠</span><strong>-${formatMoney(calc.discountAmount)}</strong></div>` : ''}
    ${prefs.showTaxLine && calc.taxAmount > 0 ? `<div class="sum-row"><span>税费（${quote.tax.rate}%）</span><strong>${formatMoney(calc.taxAmount)}</strong></div>` : ''}
    <div class="grand"><span>最终报价总额（人民币）</span><strong>${formatMoney(calc.finalQuoteTotal)}</strong></div>
  </div>
  <div style="font-size:12px;color:#475569;line-height:1.7;margin-bottom:14px">
    ${quote.customerNotes ? `<div><strong>报价备注：</strong>${esc(quote.customerNotes)}</div>` : ''}
    ${company.defaultPaymentTerms ? `<div><strong>付款方式：</strong>${esc(company.defaultPaymentTerms)}</div>` : ''}
    ${company.defaultAfterSales ? `<div><strong>售后保障：</strong>${esc(company.defaultAfterSales)}</div>` : ''}
  </div>
  <div class="footer">
    <div>
      <div><strong>${esc(company.name)}</strong></div>
      <div>联系人：${esc(company.contactName)} ｜ 电话：${esc(company.phone)} ${company.wechatId ? `｜ 微信：${esc(company.wechatId)}` : ''}</div>
      ${company.address ? `<div>地址：${esc(company.address)}</div>` : ''}
    </div>
    ${qrDataUrl ? `<div style="text-align:center"><img src="${qrDataUrl}" style="width:88px;height:88px;border:1px solid #cbd5e1;padding:3px;border-radius:6px" /><div style="font-size:11px;margin-top:3px">${esc(company.qrCaption || '扫码联系')}</div></div>` : ''}
  </div>
</body>
</html>`;

  const win = window.open('', '_blank');
  if (win) {
    win.document.write(html);
    win.document.close();
  }
}
