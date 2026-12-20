import React, { useState } from 'react';
import { Button, Card, Col, Input, Row, Space, Statistic, Table, Tag, Typography } from 'antd';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../api/client';
import { formatVnDateTime, formatVnd } from '../utils/format';

interface RevenueReport {
  totalRevenueVnd: number;
  rentalRevenueVnd: number;
  marketingRevenueVnd: number;
  confirmedCount: number;
  byPackage: {
    packageId: string;
    orderType: 'STALL_RENTAL' | 'MARKETING_BOOST';
    packageCode: string;
    packageName: string;
    count: number;
    revenueVnd: number;
  }[];
}

interface AuditRow {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  createdAt: string;
  actor: { fullName: string; role: string };
}

export const ReportsAuditPage: React.FC = () => {
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [auditPage, setAuditPage] = useState(1);

  const revenueQuery = useQuery({
    queryKey: ['admin', 'revenue', fromDate, toDate],
    queryFn: async () =>
      (
        await apiClient.get<RevenueReport>('/admin/reports/revenue', {
          params: {
            from: fromDate ? `${fromDate}T00:00:00+07:00` : undefined,
            to: toDate ? `${toDate}T23:59:59+07:00` : undefined,
          },
        })
      ).data,
  });

  const auditQuery = useQuery({
    queryKey: ['admin', 'audit-logs', auditPage],
    queryFn: async () =>
      (
        await apiClient.get<{ data: AuditRow[]; meta: { total: number; limit: number } }>(
          '/admin/audit-logs',
          { params: { page: auditPage, limit: 20 } },
        )
      ).data,
  });

  return (
    <div>
      <Space style={{ marginBottom: 16, justifyContent: 'space-between', width: '100%' }} wrap>
        <Typography.Title level={3} style={{ margin: 0 }}>
          Báo cáo doanh thu 2 nguồn & Nhật ký kiểm toán
        </Typography.Title>
        <Space wrap>
          <Input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            aria-label="Từ ngày"
            style={{ width: 155 }}
          />
          <Input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            aria-label="Đến ngày"
            style={{ width: 155 }}
          />
          {(fromDate || toDate) && (
            <Button
              onClick={() => {
                setFromDate('');
                setToDate('');
              }}
            >
              Xóa lọc ngày
            </Button>
          )}
        </Space>
      </Space>

      <Card style={{ marginBottom: 20 }}>
        <Row gutter={[16, 16]}>
          <Col xs={24} md={8}>
            <Statistic
              title="Tổng doanh thu xác nhận"
              value={formatVnd(revenueQuery.data?.totalRevenueVnd ?? 0)}
              suffix={`(${revenueQuery.data?.confirmedCount ?? 0} đơn)`}
            />
          </Col>
          <Col xs={24} md={8}>
            <Statistic
              title="1) Phí thuê sạp"
              value={formatVnd(revenueQuery.data?.rentalRevenueVnd ?? 0)}
            />
          </Col>
          <Col xs={24} md={8}>
            <Statistic
              title="2) Phí Marketing Đẩy Top"
              value={formatVnd(revenueQuery.data?.marketingRevenueVnd ?? 0)}
            />
          </Col>
        </Row>

        <Table
          style={{ marginTop: 16 }}
          rowKey={(r) => `${r.orderType}-${r.packageId}`}
          size="small"
          pagination={false}
          loading={revenueQuery.isLoading}
          dataSource={revenueQuery.data?.byPackage ?? []}
          columns={[
            {
              title: 'Nguồn thu',
              dataIndex: 'orderType',
              render: (t: string) =>
                t === 'MARKETING_BOOST' ? <Tag color="gold">Marketing Đẩy Top</Tag> : <Tag color="red">Thuê sạp</Tag>,
            },
            { title: 'Mã gói', dataIndex: 'packageCode' },
            { title: 'Tên gói', dataIndex: 'packageName' },
            { title: 'Số lượng đơn', dataIndex: 'count' },
            {
              title: 'Doanh thu',
              dataIndex: 'revenueVnd',
              render: (v: number) => <span className="vnd-amount">{formatVnd(v)}</span>,
            },
          ]}
        />
      </Card>

      <Card title="Nhật ký thao tác quản trị (Immutable Audit Trail)">
        <Table
          rowKey="id"
          loading={auditQuery.isLoading}
          dataSource={auditQuery.data?.data ?? []}
          pagination={{
            current: auditPage,
            pageSize: auditQuery.data?.meta?.limit ?? 20,
            total: auditQuery.data?.meta?.total ?? 0,
            onChange: (next) => setAuditPage(next),
          }}
          columns={[
            { title: 'Thời gian (UTC+7)', dataIndex: 'createdAt', render: formatVnDateTime },
            { title: 'Người thực hiện', render: (_, r) => `${r.actor.fullName} (${r.actor.role})` },
            { title: 'Hành động', dataIndex: 'action', render: (a: string) => <Tag color="blue">{a}</Tag> },
            { title: 'Đối tượng', render: (_, r) => `${r.entityType}: ${r.entityId}` },
          ]}
        />
      </Card>
    </div>
  );
};
