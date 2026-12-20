import React, { useState } from 'react';
import { Button, Input, Popconfirm, Select, Space, Table, Tag, Typography, message } from 'antd';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../api/client';
import { formatVnDateTime } from '../utils/format';

interface UserRow {
  id: string;
  fullName: string;
  phone: string | null;
  email: string | null;
  role: string;
  isResidentVerified: boolean;
  isActive: boolean;
  createdAt: string;
  stall: { name: string; status: string } | null;
}

function getErrMsg(err: unknown, fallback: string) {
  return (err as { response?: { data?: { message?: string } } })?.response?.data?.message || fallback;
}

export const UsersPage: React.FC = () => {
  const qc = useQueryClient();
  const [page, setPage] = useState(1);
  const [searchQ, setSearchQ] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('');

  const { data, isLoading } = useQuery({
    queryKey: ['admin', 'users', page, searchQ, roleFilter],
    queryFn: async () =>
      (
        await apiClient.get<{ data: UserRow[]; meta: { total: number; limit: number } }>('/admin/users', {
          params: {
            page,
            limit: 20,
            q: searchQ.trim() || undefined,
            role: roleFilter || undefined,
          },
        })
      ).data,
  });

  const toggleActiveMut = useMutation({
    mutationFn: (id: string) => apiClient.post(`/admin/users/${id}/toggle-active`, {}),
    onSuccess: () => {
      void message.success('Đã cập nhật trạng thái tài khoản.');
      void qc.invalidateQueries({ queryKey: ['admin', 'users'] });
    },
    onError: (err) => {
      void message.error(getErrMsg(err, 'Không thể thay đổi trạng thái tài khoản.'));
    },
  });

  return (
    <div>
      <Space style={{ marginBottom: 16, justifyContent: 'space-between', width: '100%' }} wrap>
        <Typography.Title level={3} style={{ margin: 0 }}>
          Quản lý người dùng & người bán
        </Typography.Title>
        <Space wrap>
          <Input.Search
            placeholder="Tìm tên, SĐT, email..."
            allowClear
            onSearch={(val) => {
              setPage(1);
              setSearchQ(val);
            }}
            style={{ width: 240 }}
          />
          <Select
            value={roleFilter}
            onChange={(val) => {
              setPage(1);
              setRoleFilter(val);
            }}
            style={{ width: 170 }}
            options={[
              { value: '', label: 'Tất cả vai trò' },
              { value: 'CUSTOMER', label: 'CUSTOMER' },
              { value: 'VENDOR', label: 'VENDOR' },
              { value: 'MODERATOR', label: 'MODERATOR' },
              { value: 'SUPER_ADMIN', label: 'SUPER_ADMIN' },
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
          { title: 'Họ tên', dataIndex: 'fullName' },
          { title: 'SĐT', dataIndex: 'phone', render: (v) => v || '—' },
          { title: 'Email', dataIndex: 'email', render: (v) => v || '—' },
          {
            title: 'Vai trò',
            dataIndex: 'role',
            render: (r: string) => <Tag color={r === 'SUPER_ADMIN' ? 'red' : r === 'VENDOR' ? 'gold' : 'blue'}>{r}</Tag>,
          },
          {
            title: 'Cư dân xác minh',
            dataIndex: 'isResidentVerified',
            render: (v: boolean) => <Tag color={v ? 'green' : 'default'}>{v ? 'Đã duyệt' : 'Chưa'}</Tag>,
          },
          {
            title: 'Trạng thái',
            dataIndex: 'isActive',
            render: (a: boolean) => <Tag color={a ? 'green' : 'red'}>{a ? 'Hoạt động' : 'Đã khóa'}</Tag>,
          },
          { title: 'Sạp sở hữu', render: (_, r) => (r.stall ? `${r.stall.name} (${r.stall.status})` : '—') },
          { title: 'Ngày tạo', dataIndex: 'createdAt', render: formatVnDateTime },
          {
            title: 'Thao tác',
            render: (_, r) =>
              r.role === 'SUPER_ADMIN' ? (
                '—'
              ) : (
                <Popconfirm
                  title={r.isActive ? 'Khóa tài khoản này và thu hồi phiên đăng nhập?' : 'Mở khóa tài khoản này?'}
                  onConfirm={() => toggleActiveMut.mutate(r.id)}
                >
                  <Button danger={r.isActive} size="small" loading={toggleActiveMut.isPending}>
                    {r.isActive ? 'Khóa' : 'Mở khóa'}
                  </Button>
                </Popconfirm>
              ),
          },
        ]}
      />
    </div>
  );
};
