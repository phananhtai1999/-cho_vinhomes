import React from 'react';
import { Spin } from 'antd';
import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import { AdminLayout } from './layouts/AdminLayout';
import { DashboardPage } from './pages/DashboardPage';
import { LoginPage } from './pages/LoginPage';
import { PackagesPage } from './pages/PackagesPage';
import { PaymentsPage } from './pages/PaymentsPage';
import { ProductsModerationPage } from './pages/ProductsModerationPage';
import { ReportsAuditPage } from './pages/ReportsAuditPage';
import { SettingsPage } from './pages/SettingsPage';
import { StallsPage } from './pages/StallsPage';
import { UsersPage } from './pages/UsersPage';
import { VerificationsPage } from './pages/VerificationsPage';

const ProtectedAdmin: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center' }}>
        <Spin size="large" />
      </div>
    );
  }
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  return <>{children}</>;
};

export const App: React.FC = () => (
  <Routes>
    <Route path="/login" element={<LoginPage />} />
    <Route
      path="/"
      element={
        <ProtectedAdmin>
          <AdminLayout />
        </ProtectedAdmin>
      }
    >
      <Route index element={<Navigate to="/dashboard" replace />} />
      <Route path="dashboard" element={<DashboardPage />} />
      <Route path="verifications" element={<VerificationsPage />} />
      <Route path="payments" element={<PaymentsPage />} />
      <Route path="stalls" element={<StallsPage />} />
      <Route path="products" element={<ProductsModerationPage />} />
      <Route path="packages" element={<PackagesPage />} />
      <Route path="users" element={<UsersPage />} />
      <Route path="reports" element={<ReportsAuditPage />} />
      <Route path="settings" element={<SettingsPage />} />
    </Route>
    <Route path="*" element={<Navigate to="/dashboard" replace />} />
  </Routes>
);
