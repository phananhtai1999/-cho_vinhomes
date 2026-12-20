import React from 'react';
import {
  AppstoreOutlined,
  AuditOutlined,
  BankOutlined,
  DashboardOutlined,
  LogoutOutlined,
  SafetyCertificateOutlined,
  SettingOutlined,
  ShopOutlined,
  TagsOutlined,
  UserOutlined,
} from '@ant-design/icons';
import { useQuery } from '@tanstack/react-query';
import { Badge, Button, Layout, Menu, Space, Tag, Typography } from 'antd';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { apiClient } from '../api/client';
import { useAuth } from '../context/AuthContext';

const { Header, Sider, Content } = Layout;

export const AdminLayout: React.FC = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const brandName = import.meta.env.VITE_BRAND_NAME || 'CHỢ VINHOMES';
  const isSuperAdmin = user?.role === 'SUPER_ADMIN';

  const { data: overview } = useQuery({
    queryKey: ['admin', 'overview'],
    queryFn: async () =>
      (
        await apiClient.get<{
          pendingVerifications: number;
          pendingPayments: number;
        }>('/admin/overview')
      ).data,
    refetchInterval: 30000,
  });

  const menuItems = [
    { key: '/dashboard', icon: <DashboardOutlined />, label: 'Tổng quan' },
    {
      key: '/verifications',
      icon: <SafetyCertificateOutlined />,
      label: (
        <Space size={8}>
          <span>Xác minh cư dân</span>
          {Boolean(overview?.pendingVerifications) && (
            <Badge count={overview?.pendingVerifications} size="small" />
          )}
        </Space>
      ),
    },
    ...(isSuperAdmin
      ? [
          {
            key: '/payments',
            icon: <BankOutlined />,
            label: (
              <Space size={8}>
                <span>Duyệt thanh toán</span>
                {Boolean(overview?.pendingPayments) && (
                  <Badge count={overview?.pendingPayments} size="small" />
                )}
              </Space>
            ),
          },
        ]
      : []),
    { key: '/stalls', icon: <ShopOutlined />, label: 'Quản lý sạp hàng' },
    { key: '/products', icon: <AppstoreOutlined />, label: 'Kiểm duyệt sản phẩm' },
    ...(isSuperAdmin ? [{ key: '/packages', icon: <TagsOutlined />, label: 'Gói thuê sạp' }] : []),
    { key: '/users', icon: <UserOutlined />, label: 'Người dùng' },
    ...(isSuperAdmin
      ? [
          { key: '/reports', icon: <AuditOutlined />, label: 'Báo cáo & Audit Log' },
          { key: '/settings', icon: <SettingOutlined />, label: 'Cài đặt hệ thống' },
        ]
      : []),
  ];

  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Sider breakpoint="lg" collapsedWidth="0" width={252} theme="dark">
        <div className="admin-brand-header">
          <span className="brand-badge">CV</span>
          <div>
            <div>{brandName}</div>
            <span className="brand-subtitle">Cổng Quản Trị Viên</span>
          </div>
        </div>
        <Menu
          theme="dark"
          mode="inline"
          selectedKeys={[location.pathname]}
          items={menuItems}
          onClick={({ key }) => navigate(key)}
        />
      </Sider>
      <Layout>
        <Header
          style={{
            background: '#fff',
            padding: '0 24px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            borderBottom: '1px solid #f0e6dc',
          }}
        >
          <Space>
            <Typography.Text strong style={{ fontSize: 16 }}>
              Bảng điều hành CHỢ VINHOMES
            </Typography.Text>
            <Tag color="gold">Múi giờ UTC+7</Tag>
          </Space>
          <Space>
            <Typography.Text type="secondary">{user?.fullName}</Typography.Text>
            <Button icon={<LogoutOutlined />} onClick={() => void logout()}>
              Đăng xuất
            </Button>
          </Space>
        </Header>
        <Content style={{ padding: 24 }}>{<Outlet />}</Content>
      </Layout>
    </Layout>
  );
};
