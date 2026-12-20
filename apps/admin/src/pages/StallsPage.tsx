import React, { useState } from 'react';
import { Avatar, Button, Input, Modal, Select, Space, Table, Tag, Typography, message } from 'antd';
import { ShopOutlined } from '@ant-design/icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../api/client';
import { formatVnDateTime } from '../utils/format';

interface StallRow {
  id: string;
  name: string;
  avatarUrl?: string | null;
  coverUrl?: string | null;
  status: string;
  subscriptionStartsAt: string | null;
  subscriptionExpiresAt: string | null;
  maxProducts?: number;
  owner: { fullName: string; phone: string | null };
  community: { name: string };
  _count: { products: number };
}

function getErrMsg(err: unknown, fallback: string) {
  return (err as { response?: { data?: { message?: string } } })?.response?.data?.message || fallback;
}

export const StallsPage: React.FC = () => {
  const qc = useQueryClient();
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [searchQ, setSearchQ] = useState('');
  const [suspendTarget, setSuspendTarget] = useState<StallRow | null>(null);
  const [suspendReason, setSuspendReason] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['admin', 'stalls', page, statusFilter, searchQ],
    queryFn: async () =>
      (
        await apiClient.get<{ data: StallRow[]; meta: { total: number; limit: number } }>('/admin/stalls', {
          params: {
            page,
            limit: 20,
            status: statusFilter || undefined,
            q: searchQ.trim() || undefined,
          },
        })
      ).data,
  });

  const suspendMut = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      apiClient.post(`/admin/stalls/${id}/suspend`, { reason }),
    onSuccess: () => {
      void message.success('Đã tạm khóa sạp hàng.');
      setSuspendTarget(null);
      setSuspendReason('');
      void qc.invalidateQueries({ queryKey: ['admin'] });
    },
    onError: (err) => {
      void message.error(getErrMsg(err, 'Không thể tạm khóa sạp hàng.'));
    },
  });

  const reactivateMut = useMutation({
    mutationFn: (id: string) => apiClient.post(`/admin/stalls/${id}/reactivate`),
    onSuccess: () => {
      void message.success('Đã mở khóa sạp hàng.');
      void qc.invalidateQueries({ queryKey: ['admin'] });
    },
    onError: (err) => {
      void message.error(getErrMsg(err, 'Không thể mở khóa sạp hàng.'));
    },
  });

  const statusColor = (s: string) => {
    if (s === 'ACTIVE') return 'green';
    if (s === 'EXPIRING' || s === 'PENDING_APPROVAL' || s === 'PENDING_PAYMENT') return 'gold';
    if (s === 'EXPIRED' || s === 'SUSPENDED') return 'red';
    return 'default';
  };

  return (
    <div>
      <Space style={{ marginBottom: 16, justifyContent: 'space-between', width: '100%' }} wrap>
        <Typography.Title level={3} style={{ margin: 0 }}>
          Quản lý sạp hàng
        </Typography.Title>
        <Space wrap>
          <Input.Search
            placeholder="Tìm tên sạp hoặc chủ sạp..."
            allowClear
            onSearch={(val) => {
              setPage(1);
              setSearchQ(val);
            }}
            style={{ width: 240 }}
          />
          <Select
            value={statusFilter}
            onChange={(val) => {
              setPage(1);
              setStatusFilter(val);
            }}
            style={{ width: 200 }}
            options={[
              { value: '', label: 'Tất cả trạng thái' },
              { value: 'ACTIVE', label: 'ACTIVE' },
              { value: 'EXPIRING', label: 'EXPIRING' },
              { value: 'EXPIRED', label: 'EXPIRED' },
              { value: 'PENDING_APPROVAL', label: 'PENDING_APPROVAL' },
              { value: 'PENDING_PAYMENT', label: 'PENDING_PAYMENT' },
              { value: 'SUSPENDED', label: 'SUSPENDED' },
            ]}
          />
        </Space>
      </Space>

      <Table
        rowKey="id"
        loading={isLoading}
        dataSource={data?.data ?? []}
        pagination={{
          current: page,
          pageSize: data?.meta?.limit ?? 20,
          total: data?.meta?.total ?? 0,
          onChange: (next) => setPage(next),
        }}
        columns={[
          {
            title: 'Tên sạp',
            render: (_, r) => (
              <Space>
                <Avatar
                  shape="square"
                  size={40}
                  src={r.avatarUrl || undefined}
                  icon={<ShopOutlined />}
                  style={{ backgroundColor: '#fff2e8', color: '#c91d22', flexShrink: 0 }}
                />
                <span>{r.name}</span>
              </Space>
            ),
          },
          { title: 'Chủ sạp', render: (_, r) => r.owner.fullName },
          { title: 'Khu đô thị', render: (_, r) => r.community.name },
          { title: 'Sản phẩm', render: (_, r) => `${r._count.products} / ${r.maxProducts ?? 100}` },
          {
            title: 'Trạng thái',
            dataIndex: 'status',
            render: (s: string) => <Tag color={statusColor(s)}>{s}</Tag>,
          },
          { title: 'Ngày hết hạn', dataIndex: 'subscriptionExpiresAt', render: formatVnDateTime },
          {
            title: 'Thao tác',
            render: (_, r) =>
              r.status === 'SUSPENDED' ? (
                <Button
                  size="small"
                  loading={reactivateMut.isPending}
                  onClick={() => reactivateMut.mutate(r.id)}
                >
                  Mở khóa
                </Button>
              ) : (
                <Button danger size="small" onClick={() => setSuspendTarget(r)}>
                  Tạm khóa
                </Button>
              ),
          },
        ]}
      />

      <Modal
        title="Tạm khóa sạp hàng"
        open={Boolean(suspendTarget)}
        onCancel={() => setSuspendTarget(null)}
        onOk={() => {
          if (suspendReason.trim().length < 3) {
            void message.warning('Vui lòng nhập lý do tối thiểu 3 ký tự.');
            return;
          }
          if (suspendTarget) {
            suspendMut.mutate({ id: suspendTarget.id, reason: suspendReason });
          }
        }}
        confirmLoading={suspendMut.isPending}
      >
        <Input.TextArea
          rows={3}
          value={suspendReason}
          onChange={(e) => setSuspendReason(e.target.value)}
          placeholder="Nhập lý do tạm khóa sạp..."
          maxLength={500}
        />
      </Modal>
    </div>
  );
};
