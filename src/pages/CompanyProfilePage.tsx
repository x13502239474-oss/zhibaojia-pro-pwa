import React, { useEffect, useState } from 'react';
import { Building2, Upload, QrCode, Plus, Trash2, CheckCircle2, Info, Save } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { CompanyProfile } from '../types/models';
import { generateId } from '../db/storage';
import { readAndCompressImageFile } from '../utils/fileHelpers';
import { resolveCompanyQrDataUrl } from '../engine/canvasQuoteRenderer';

export const CompanyProfilePage: React.FC = () => {
  const { db, activeCompany, saveCompany, deleteCompany, updateSettings, showToast } = useApp();
  const [form, setForm] = useState<CompanyProfile>(structuredClone(activeCompany));
  const [qrPreview, setQrPreview] = useState<string | null>(null);

  useEffect(() => {
    setForm(structuredClone(activeCompany));
  }, [activeCompany]);

  useEffect(() => {
    let active = true;
    resolveCompanyQrDataUrl(form).then((url) => {
      if (active) setQrPreview(url);
    });
    return () => {
      active = false;
    };
  }, [form]);

  const handleUploadLogo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await readAndCompressImageFile(file, 400);
      setForm((prev) => ({ ...prev, logoDataUrl: dataUrl }));
      showToast('企业 Logo 已载入，点击保存后自动应用到所有报价单', 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Logo 上传失败', 'error');
    }
    e.target.value = '';
  };

  const handleUploadQr = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await readAndCompressImageFile(file, 500);
      setForm((prev) => ({
        ...prev,
        qrMode: 'uploaded_wechat',
        uploadedQrDataUrl: dataUrl,
      }));
      showToast('真实微信二维码图片已上传，点击保存后生效', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : '二维码上传失败', 'error');
    }
    e.target.value = '';
  };

  const handleCreateNewCompany = async () => {
    const fresh: CompanyProfile = {
      id: generateId('company'),
      name: '新建自定义企业',
      contactName: '',
      phone: '',
      wechatId: '',
      address: '',
      website: '',
      introduction: '',
      slogan: '精工定制 · 品质保障',
      defaultValidityDays: 15,
      defaultPaymentTerms: '签订合同支付 50% 定金，验收合格付清尾款。',
      defaultAfterSales: '提供标准质保及终身维护服务。',
      qrMode: 'generated_url',
      qrContentUrl: '',
      qrCaption: '微信扫码联系顾问',
      isDemo: false,
      updatedAt: new Date().toISOString(),
    };
    await saveCompany(fresh);
    await updateSettings((p) => ({ ...p, activeCompanyProfileId: fresh.id }));
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#0F294A] tracking-tight">企业品牌资料与二维码</h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            支持多套企业品牌切换（底层共用、行业定制），生成报价单长图时自动调用
          </p>
        </div>
        <button
          type="button"
          onClick={handleCreateNewCompany}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer"
        >
          <Plus className="w-4 h-4" /> 新增企业主体
        </button>
      </div>

      {/* Company Switcher Strip */}
      <div className="flex flex-wrap gap-2">
        {db.companies.map((c) => {
          const active = c.id === activeCompany.id;
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => updateSettings((p) => ({ ...p, activeCompanyProfileId: c.id }))}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
                active
                  ? 'bg-[#0F294A] text-white border-[#0F294A]'
                  : 'bg-white border-slate-200 text-slate-700 hover:border-blue-400'
              }`}
            >
              <Building2 className="w-3.5 h-3.5" />
              <span>{c.name}</span>
              {active && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />}
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Basic Brand Form */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
          {/* Logo Upload */}
          <div className="flex items-center gap-4 pb-4 border-b border-slate-100">
            <div className="w-20 h-20 rounded-2xl border border-slate-200 bg-slate-50 flex items-center justify-center overflow-hidden shrink-0">
              {form.logoDataUrl ? (
                <img src={form.logoDataUrl} alt="企业Logo" className="w-full h-full object-contain p-1.5" />
              ) : (
                <Building2 className="w-8 h-8 text-slate-300" />
              )}
            </div>
            <div className="space-y-1.5">
              <div className="text-sm font-bold text-slate-900">企业品牌 Logo</div>
              <div className="text-xs text-slate-500">建议使用透明底 PNG 或白底方形 Logo，本地保存不上传服务器</div>
              <div className="flex items-center gap-2 pt-1">
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer">
                  <Upload className="w-3.5 h-3.5" /> 上传 Logo
                  <input type="file" accept="image/*" onChange={handleUploadLogo} className="hidden" />
                </label>
                {form.logoDataUrl && (
                  <button
                    type="button"
                    onClick={() => setForm((p) => ({ ...p, logoDataUrl: undefined }))}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-100 text-xs text-slate-600 cursor-pointer"
                  >
                    移除
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-sm">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 mb-1">企业全称 *</label>
              <input
                type="text"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-200"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">默认联系人 / 销售顾问</label>
              <input
                type="text"
                value={form.contactName}
                onChange={(e) => setForm({ ...form, contactName: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-200"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">联系电话</label>
              <input
                type="tel"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-200"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">微信号码（文本展示）</label>
              <input
                type="text"
                value={form.wechatId}
                onChange={(e) => setForm({ ...form, wechatId: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-200"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">企业官网 / 作品集链接</label>
              <input
                type="url"
                value={form.website}
                onChange={(e) => setForm({ ...form, website: e.target.value })}
                placeholder="https://"
                className="w-full px-3 py-2 rounded-lg border border-slate-200"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 mb-1">企业 / 展厅地址</label>
              <input
                type="text"
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-200"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 mb-1">品牌宣传语（显示在长图顶部与页脚）</label>
              <input
                type="text"
                value={form.slogan}
                onChange={(e) => setForm({ ...form, slogan: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-200"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">默认报价有效期 (天)</label>
              <input
                type="number"
                inputMode="numeric"
                min="1"
                value={form.defaultValidityDays}
                onChange={(e) => setForm({ ...form, defaultValidityDays: Number(e.target.value) || 15 })}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 tabular-nums"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 mb-1">默认付款方式说明</label>
              <textarea
                rows={2}
                value={form.defaultPaymentTerms}
                onChange={(e) => setForm({ ...form, defaultPaymentTerms: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-200"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 mb-1">默认交付与售后质保说明</label>
              <textarea
                rows={2}
                value={form.defaultAfterSales}
                onChange={(e) => setForm({ ...form, defaultAfterSales: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-200"
              />
            </div>
          </div>

          <div className="flex items-center justify-between pt-3 border-t border-slate-100">
            {db.companies.length > 1 ? (
              <button
                type="button"
                onClick={() => deleteCompany(form.id)}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-lg text-rose-600 hover:bg-rose-50 text-xs font-semibold cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" /> 删除此企业资料
              </button>
            ) : (
              <span />
            )}
            <button
              type="button"
              onClick={() => saveCompany({ ...form, isDemo: false })}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold cursor-pointer"
            >
              <Save className="w-4 h-4" /> 保存企业资料
            </button>
          </div>
        </div>

        {/* Right Contact QR Code Card */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
          <div className="flex items-center gap-2">
            <QrCode className="w-5 h-5 text-blue-600" />
            <h2 className="text-base font-bold text-slate-900">报价单联系二维码配置</h2>
          </div>

          <div className="p-3 rounded-xl bg-blue-50/70 border border-blue-100 text-xs text-blue-900 flex items-start gap-2">
            <Info className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
            <span>
              <strong>真实合规提示：</strong>微信官方个人名片二维码加密在微信客户端内，无法仅凭微信号字符串凭空生成。建议选择「上传真实微信二维码图片」，或填写企业官网/电子名片链接自动离线生成二维码。
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setForm((p) => ({ ...p, qrMode: 'uploaded_wechat' }))}
              className={`py-2.5 px-3 rounded-xl border text-xs font-bold cursor-pointer ${
                form.qrMode === 'uploaded_wechat'
                  ? 'border-blue-600 bg-blue-50 text-blue-800'
                  : 'border-slate-200 text-slate-600'
              }`}
            >
              方式一：上传真实微信二维码
            </button>
            <button
              type="button"
              onClick={() => setForm((p) => ({ ...p, qrMode: 'generated_url' }))}
              className={`py-2.5 px-3 rounded-xl border text-xs font-bold cursor-pointer ${
                form.qrMode === 'generated_url'
                  ? 'border-blue-600 bg-blue-50 text-blue-800'
                  : 'border-slate-200 text-slate-600'
              }`}
            >
              方式二：网址自动离线生成
            </button>
          </div>

          {form.qrMode === 'uploaded_wechat' ? (
            <div className="space-y-2">
              <label className="w-full py-3 px-4 rounded-xl border-2 border-dashed border-blue-300 hover:border-blue-500 bg-blue-50/30 flex items-center justify-center gap-2 text-xs font-bold text-blue-700 cursor-pointer">
                <Upload className="w-4 h-4" />
                {form.uploadedQrDataUrl ? '更换微信二维码图片' : '点击上传微信「我的二维码」截图'}
                <input type="file" accept="image/*" onChange={handleUploadQr} className="hidden" />
              </label>
            </div>
          ) : (
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">二维码内容（官网 / 企微 / 在线画册链接）</label>
              <input
                type="text"
                value={form.qrContentUrl}
                onChange={(e) => setForm({ ...form, qrContentUrl: e.target.value })}
                placeholder="https://your-company.com"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">二维码下方引导文案</label>
            <input
              type="text"
              value={form.qrCaption}
              onChange={(e) => setForm({ ...form, qrCaption: e.target.value })}
              placeholder="如：微信扫码添加专属顾问"
              className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
            />
          </div>

          {/* Live QR Preview */}
          <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 flex flex-col items-center justify-center gap-2">
            {qrPreview ? (
              <img
                src={qrPreview}
                alt="报价单联系二维码预览"
                className="w-40 h-40 rounded-xl border border-slate-200 bg-white p-2 object-contain shadow-xs"
              />
            ) : (
              <div className="w-40 h-40 rounded-xl border border-dashed border-slate-300 flex items-center justify-center text-xs text-slate-400 text-center p-4">
                {form.qrMode === 'uploaded_wechat' ? '请上传微信二维码图片' : '请输入有效网址生成二维码'}
              </div>
            )}
            <div className="text-xs font-semibold text-slate-700">{form.qrCaption || '扫码联系顾问'}</div>
          </div>
        </div>
      </div>
    </div>
  );
};
