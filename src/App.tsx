import React from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { Layout } from './components/Layout';
import { DashboardPage } from './pages/DashboardPage';
import { QuoteBuilderPage } from './pages/QuoteBuilderPage';
import { TemplatesPage } from './pages/TemplatesPage';
import { MaterialsPage } from './pages/MaterialsPage';
import { QuotesHistoryPage } from './pages/QuotesHistoryPage';
import { CustomersPage } from './pages/CustomersPage';
import { ProfitAnalysisPage } from './pages/ProfitAnalysisPage';
import { QuoteDesignerPage } from './pages/QuoteDesignerPage';
import { CompanyProfilePage } from './pages/CompanyProfilePage';
import { DataManagementPage } from './pages/DataManagementPage';

const AppRouter: React.FC = () => {
  const { loading, activeTab } = useApp();

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center gap-3">
        <div className="w-12 h-12 rounded-2xl bg-[#0F294A] text-white flex items-center justify-center font-bold text-xl shadow-sm">
          智
        </div>
        <div className="text-sm font-semibold text-slate-700">正在加载 智报价 Pro 本地工作台...</div>
      </div>
    );
  }

  return (
    <Layout>
      {activeTab === 'dashboard' && <DashboardPage />}
      {activeTab === 'builder' && <QuoteBuilderPage />}
      {activeTab === 'templates' && <TemplatesPage />}
      {activeTab === 'materials' && <MaterialsPage />}
      {activeTab === 'quotes' && <QuotesHistoryPage />}
      {activeTab === 'customers' && <CustomersPage />}
      {activeTab === 'profit' && <ProfitAnalysisPage />}
      {activeTab === 'designer' && <QuoteDesignerPage />}
      {activeTab === 'company' && <CompanyProfilePage />}
      {activeTab === 'data' && <DataManagementPage />}
    </Layout>
  );
};

export function App() {
  return (
    <AppProvider>
      <AppRouter />
    </AppProvider>
  );
}

export default App;
