import React from 'react';
import {
  BankOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  FireOutlined,
  SafetyCertificateOutlined,
  ShopOutlined,
  UserOutlined,
} from '@ant-design/icons';
import { Alert, Button, Card, Col, Row, Space, Spin, Statistic, Typography } from 'antd';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { apiClient } from '../api/client';
import { formatVnd } from '../utils/format';

interface OverviewData {
  totalUsers: number;
  totalVendors: number;
  activeStalls: number;
  expiringStalls: number;
  expiredStalls: number;
  boostedStalls: number;
  pendingVerifications: number;
  pendingPayments: number;
  confirmedPaymentsCount: number;
  rentalRevenueVnd: number;
  marketingRevenueVnd: number;
  totalRevenueVnd: number;
  maxActiveStalls?: number;
}

export const DashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const { data, isLoading } = useQuery({
    queryKey: ['admin', 'overview'],
    queryFn: async () => (await apiClient.get<OverviewData>('/admin/overview')).data,
  });

  if (isLoading || !data) {
    return <Spin size="large" />;
  }

  return (
    <div>
      <Typography.Title level={3} style={{ marginTop: 0, marginBottom: 4 }}>
        Tổng quan vận hành
      </Typography.Title>
      <Typography.Paragraph type="secondary" style={{ marginBottom: 20 }}>
        Theo dõi doanh thu 2 nguồn (Thuê sạp & Marketing Đẩy Top), sạp hoạt động và giao dịch VietQR chờ duyệt.
      </Typography.Paragraph>

      {(data.pendingVerifications > 0 || data.pendingPayments > 0) && (
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 20, borderRadius: 12 }}
          message={
            <Space wrap>
              <span>
                Hiện có <strong>{data.pendingPayments}</strong> giao dịch QR chờ duyệt và{' '}
                <strong>{data.pendingVerifications}</strong> hồ sơ xác minh cư dân.
              </span>
              {data.pendingPayments > 0 && (
                <Button size="small" type="primary" onClick={() => navigate('/payments')}>
                  Duyệt thanh toán QR
                </Button>
              )}
              {data.pendingVerifications > 0 && (
                <Button size="small" onClick={() => navigate('/verifications')}>
                  Xem xác minh cư dân
                </Button>
              )}
            </Space>
          }
        />
      )}

      <Row gutter={[16, 16]}>
        <Col xs={24} sm={12} lg={8}>
          <Card className="admin-kpi-card clickable" onClick={() => navigate('/reports')}>
            <Statistic
              title="Tổng doanh thu đã xác nhận"
              value={formatVnd(data.totalRevenueVnd)}
              prefix={<CheckCircleOutlined style={{ color: '#136F36' }} />}
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} lg={8}>
          <Card className="admin-kpi-card clickable" onClick={() => navigate('/reports')}>
            <Statistic
              title="1) Doanh thu Phí thuê sạp"
              value={formatVnd(data.rentalRevenueVnd)}
              prefix={<ShopOutlined style={{ color: '#C91D22' }} />}
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} lg={8}>
          <Card className="admin-kpi-card clickable" onClick={() => navigate('/reports')}>
            <Statistic
              title="2) Doanh thu Marketing Đẩy Top"
              value={formatVnd(data.marketingRevenueVnd)}
              prefix={<FireOutlined style={{ color: '#D48806' }} />}
            />
          </Card>
        </Col>

        <Col xs={24} sm={12} lg={6}>
          <Card className="admin-kpi-card clickable" onClick={() => navigate('/stalls')}>
            <Statistic
              title="Sạp đang hoạt động"
              value={data.activeStalls}
              suffix={`/ ${data.maxActiveStalls ?? 100}`}
              prefix={<ShopOutlined style={{ color: '#136F36' }} />}
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} lg={6}>
          <Card className="admin-kpi-card">
            <Statistic
              title="Sạp đang Đẩy Top"
              value={data.boostedStalls}
              prefix={<FireOutlined style={{ color: '#D48806' }} />}
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} lg={6}>
          <Card className="admin-kpi-card clickable" onClick={() => navigate('/payments')}>
            <Statistic
              title="Giao dịch QR chờ duyệt"
              value={data.pendingPayments}
              prefix={<BankOutlined style={{ color: '#C91D22' }} />}
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} lg={6}>
          <Card className="admin-kpi-card">
            <Statistic
              title="Sạp sắp hết hạn (<= 7 ngày)"
              value={data.expiringStalls}
              prefix={<ClockCircleOutlined style={{ color: '#D48806' }} />}
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} lg={6}>
          <Card className="admin-kpi-card clickable" onClick={() => navigate('/verifications')}>
            <Statistic
              title="Hồ sơ cư dân chờ duyệt"
              value={data.pendingVerifications}
              prefix={<SafetyCertificateOutlined />}
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} lg={6}>
          <Card className="admin-kpi-card">
            <Statistic title="Sạp đã hết hạn" value={data.expiredStalls} />
          </Card>
        </Col>
        <Col xs={24} sm={12} lg={6}>
          <Card className="admin-kpi-card clickable" onClick={() => navigate('/users')}>
            <Statistic title="Tổng chủ sạp (Vendor)" value={data.totalVendors} prefix={<UserOutlined />} />
          </Card>
        </Col>
        <Col xs={24} sm={12} lg={6}>
          <Card className="admin-kpi-card clickable" onClick={() => navigate('/users')}>
            <Statistic title="Tổng tài khoản" value={data.totalUsers} />
          </Card>
        </Col>
      </Row>
    </div>
  );
};
