import React, { useMemo, useState } from 'react';
import { Copy, Check, ArrowRight, Zap } from 'lucide-react';
import { DimensionUnit, IndustryCategory, INDUSTRY_LABELS } from '../types/models';
import { calculateQuickQuote } from '../engine/pricingEngine';
import { formatArea, formatMoney } from '../engine/decimal';
import { copyTextToClipboard } from '../utils/fileHelpers';
import { useApp } from '../context/AppContext';

interface QuickQuotePanelProps {
  onUpgradeToFullQuote: (data: {
    industry: IndustryCategory;
    productName: string;
    unit: DimensionUnit;
    width: number;
    height: number;
    quantity: number;
    unitPrice: number;
    accessoryFee: number;
    installFee: number;
    otherFee: number;
    validityDays: number;
  }) => void;
}

const QUICK_UNIT_LABELS: Partial<Record<IndustryCategory, string>> = {
  doors_windows: '樘',
  whole_house: '套',
  wardrobe: '组',
  cabinet: '套',
  curtain: '幅',
  glass: '块',
  panel: '张',
  signage: '套',
};

export const QuickQuotePanel: React.FC<QuickQuotePanelProps> = ({ onUpgradeToFullQuote }) => {
  const { showToast } = useApp();
  const [industry, setIndustry] = useState<IndustryCategory>('doors_windows');
  const [productName, setProductName] = useState('断桥铝合金窗');
  const [unit, setUnit] = useState<DimensionUnit>('mm');
  const [width, setWidth] = useState('1800');
  const [height, setHeight] = useState('1500');
  const [quantity, setQuantity] = useState('3');
  const [unitPrice, setUnitPrice] = useState('680');
  const [accessoryFee, setAccessoryFee] = useState('450');
  const [installFee, setInstallFee] = useState('300');
  const [otherFee, setOtherFee] = useState('0');
  const [validityDays, setValidityDays] = useState('15');
  const [copied, setCopied] = useState(false);

  const result = useMemo(
    () =>
      calculateQuickQuote({
        productName,
        unit,
        width: Number(width) || 0,
        height: Number(height) || 0,
        quantity: Number(quantity) || 0,
        unitPrice: Number(unitPrice) || 0,
        accessoryFee: Number(accessoryFee) || 0,
        installFee: Number(installFee) || 0,
        otherFee: Number(otherFee) || 0,
        validityDays: Number(validityDays) || 15,
        unitLabel: QUICK_UNIT_LABELS[industry] || '件',
      }),
    [productName, unit, width, height, quantity, unitPrice, accessoryFee, installFee, otherFee, validityDays, industry],
  );

  const handleCopy = async () => {
    const ok = await copyTextToClipboard(result.wechatText);
    if (ok) {
      setCopied(true);
      showToast('文字报价单已复制，可直接粘贴到微信发送给客户', 'success');
      setTimeout(() => setCopied(false), 2000);
    } else {
      showToast('复制失败，请手动长按下方文本框复制', 'warning');
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      {/* Left Input Form */}
      <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 shadow-xs space-y-4">
        <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
          <div className="w-8 h-8 rounded-lg bg-blue-600 text-white flex items-center justify-center">
            <Zap className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">微信即时快速报价</h2>
            <p className="text-xs text-slate-500">输入尺寸与单价即刻出价，一键复制发微信，也可升级为正式报价单</p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">产品类型</label>
            <select
              value={industry}
              onChange={(e) => {
                const next = e.target.value as IndustryCategory;
                setIndustry(next);
                setProductName(INDUSTRY_LABELS[next]);
              }}
              className="w-full px-3 py-2.5 rounded-lg border border-slate-200 bg-white text-sm focus:outline-none focus:border-blue-500"
            >
              {Object.entries(INDUSTRY_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">产品名称</label>
            <input
              type="text"
              value={productName}
              onChange={(e) => setProductName(e.target.value)}
              placeholder="例如：108断桥铝合金窗"
              className="w-full px-3 py-2.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:border-blue-500"
            />
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">尺寸单位</label>
            <select
              value={unit}
              onChange={(e) => setUnit(e.target.value as DimensionUnit)}
              className="w-full px-3 py-2.5 rounded-lg border border-slate-200 bg-white text-sm"
            >
              <option value="mm">毫米 (mm)</option>
              <option value="cm">厘米 (cm)</option>
              <option value="m">米 (m)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">宽度 ({unit})</label>
            <input
              type="number"
              inputMode="decimal"
              min="0"
              value={width}
              onChange={(e) => setWidth(e.target.value)}
              className="w-full px-3 py-2.5 rounded-lg border border-slate-200 text-sm tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">高度 ({unit})</label>
            <input
              type="number"
              inputMode="decimal"
              min="0"
              value={height}
              onChange={(e) => setHeight(e.target.value)}
              className="w-full px-3 py-2.5 rounded-lg border border-slate-200 text-sm tabular-nums"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">数量</label>
            <input
              type="number"
              inputMode="numeric"
              min="0"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              className="w-full px-3 py-2.5 rounded-lg border border-slate-200 text-sm tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">单价 (元/㎡)</label>
            <input
              type="number"
              inputMode="decimal"
              min="0"
              value={unitPrice}
              onChange={(e) => setUnitPrice(e.target.value)}
              className="w-full px-3 py-2.5 rounded-lg border border-slate-200 text-sm tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">配件费 (元)</label>
            <input
              type="number"
              inputMode="decimal"
              min="0"
              value={accessoryFee}
              onChange={(e) => setAccessoryFee(e.target.value)}
              className="w-full px-3 py-2.5 rounded-lg border border-slate-200 text-sm tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">安装费 (元)</label>
            <input
              type="number"
              inputMode="decimal"
              min="0"
              value={installFee}
              onChange={(e) => setInstallFee(e.target.value)}
              className="w-full px-3 py-2.5 rounded-lg border border-slate-200 text-sm tabular-nums"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">其他费用 (元)</label>
            <input
              type="number"
              inputMode="decimal"
              min="0"
              value={otherFee}
              onChange={(e) => setOtherFee(e.target.value)}
              className="w-full px-3 py-2.5 rounded-lg border border-slate-200 text-sm tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">报价有效期 (天)</label>
            <input
              type="number"
              inputMode="numeric"
              min="1"
              value={validityDays}
              onChange={(e) => setValidityDays(e.target.value)}
              className="w-full px-3 py-2.5 rounded-lg border border-slate-200 text-sm tabular-nums"
            />
          </div>
        </div>

        {/* Instant Summary Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-2">
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70">
            <div className="text-[11px] text-slate-500">单件面积</div>
            <div className="text-base font-bold text-slate-900 tabular-nums mt-0.5">
              {formatArea(result.unitArea)} ㎡
            </div>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70">
            <div className="text-[11px] text-slate-500">总面积</div>
            <div className="text-base font-bold text-slate-900 tabular-nums mt-0.5">
              {formatArea(result.totalArea)} ㎡
            </div>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70">
            <div className="text-[11px] text-slate-500">单件均价</div>
            <div className="text-base font-bold text-slate-900 tabular-nums mt-0.5">
              {formatMoney(result.unitTotalPrice)}
            </div>
          </div>
          <div className="p-3 rounded-xl bg-[#0F294A] text-white">
            <div className="text-[11px] text-blue-200">合计报价</div>
            <div className="text-base font-bold tabular-nums mt-0.5">{formatMoney(result.finalTotal)}</div>
          </div>
        </div>
      </div>

      {/* Right WeChat Copy Preview */}
      <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 shadow-xs flex flex-col justify-between gap-4">
        <div>
          <h3 className="text-sm font-bold text-slate-900 mb-2">微信文字报价预览</h3>
          <pre className="w-full p-4 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-800 whitespace-pre-wrap font-sans leading-relaxed select-all">
            {result.wechatText}
          </pre>
        </div>

        <div className="space-y-2.5">
          <button
            type="button"
            onClick={handleCopy}
            className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold flex items-center justify-center gap-2 shadow-xs cursor-pointer"
          >
            {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            {copied ? '已复制，去微信粘贴发送' : '一键复制文字报价'}
          </button>

          <button
            type="button"
            onClick={() =>
              onUpgradeToFullQuote({
                industry,
                productName,
                unit,
                width: Number(width) || 0,
                height: Number(height) || 0,
                quantity: Number(quantity) || 1,
                unitPrice: Number(unitPrice) || 0,
                accessoryFee: Number(accessoryFee) || 0,
                installFee: Number(installFee) || 0,
                otherFee: Number(otherFee) || 0,
                validityDays: Number(validityDays) || 15,
              })
            }
            className="w-full py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#0F294A] text-sm font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            升级为正式报价单并生成长图
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
