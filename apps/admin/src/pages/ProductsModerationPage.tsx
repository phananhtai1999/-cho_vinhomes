import React, { useState } from 'react';
import { Avatar, Button, Image, Input, Modal, Select, Space, Table, Tag, Typography, message } from 'antd';
import { ShoppingOutlined } from '@ant-design/icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../api/client';
import { formatVnd } from '../utils/format';

interface ProductModerationRow {
  id: string;
  name: string;
  imageUrl?: string | null;
  priceVnd: number;
  availability: 'AVAILABLE' | 'SOLD_OUT' | 'HIDDEN';
  stall: { id: string; name: string; status: string };
  category: { name: string };
}

function getErrMsg(err: unknown, fallback: string) {
  return (err as { response?: { data?: { message?: string } } })?.response?.data?.message || fallback;
}

export const ProductsModerationPage: React.FC = () => {
  const qc = useQueryClient();
  const [page, setPage] = useState(1);
  const [searchQ, setSearchQ] = useState('');
  const [availFilter, setAvailFilter] = useState('');
  const [hideTarget, setHideTarget] = useState<ProductModerationRow | null>(null);
  const [reason, setReason] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['admin', 'products', page, searchQ, availFilter],
    queryFn: async () =>
      (
        await apiClient.get<{ data: ProductModerationRow[]; meta: { total: number; limit: number } }>(
          '/admin/products',
          {
            params: {
              page,
              limit: 20,
              q: searchQ.trim() || undefined,
              availability: availFilter || undefined,
            },
          },
        )
      ).data,
  });

  const moderateMut = useMutation({
    mutationFn: ({ id, availability, reason: r }: { id: string; availability: string; reason?: string }) =>
      apiClient.patch(`/admin/products/${id}/moderate`, { availability, reason: r }),
    onSuccess: () => {
      void message.success('Đã cập nhật trạng thái kiểm duyệt sản phẩm.');
      setHideTarget(null);
      setReason('');
      void qc.invalidateQueries({ queryKey: ['admin', 'products'] });
    },
    onError: (err) => void message.error(getErrMsg(err, 'Không thể cập nhật trạng thái sản phẩm.')),
  });

  return (
    <div>
      <Space style={{ marginBottom: 16, justifyContent: 'space-between', width: '100%' }} wrap>
        <Typography.Title level={3} style={{ margin: 0 }}>
          Kiểm duyệt sản phẩm toàn chợ
        </Typography.Title>
        <Space wrap>
          <Input.Search
            placeholder="Tìm tên sản phẩm hoặc tên sạp..."
            allowClear
            onSearch={(val) => {
              setPage(1);
              setSearchQ(val);
            }}
            style={{ width: 250 }}
          />
          <Select
            value={availFilter}
            onChange={(val) => {
              setPage(1);
              setAvailFilter(val);
            }}
            style={{ width: 170 }}
            options={[
              { value: '', label: 'Tất cả trạng thái' },
              { value: 'AVAILABLE', label: 'AVAILABLE' },
              { value: 'SOLD_OUT', label: 'SOLD_OUT' },
              { value: 'HIDDEN', label: 'HIDDEN' },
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
            title: 'Sản phẩm',
            render: (_, r) => (
              <Space>
                {r.imageUrl ? (
                  <Image
                    src={r.imageUrl}
                    width={40}
                    height={40}
                    style={{ objectFit: 'cover', borderRadius: 6 }}
                  />
                ) : (
                  <Avatar
                    shape="square"
                    size={40}
                    icon={<ShoppingOutlined />}
                    style={{ backgroundColor: '#fff2e8', color: '#c91d22', flexShrink: 0 }}
                  />
                )}
                <span>{r.name}</span>
              </Space>
            ),
          },
          { title: 'Sạp hàng', render: (_, r) => `${r.stall.name} (${r.stall.status})` },
          { title: 'Danh mục', render: (_, r) => r.category.name },
          {
            title: 'Giá bán',
            dataIndex: 'priceVnd',
            render: (v: number) => <span className="vnd-amount">{formatVnd(v)}</span>,
          },
          {
            title: 'Hiển thị',
            dataIndex: 'availability',
            render: (a: string) => (
              <Tag color={a === 'AVAILABLE' ? 'green' : a === 'SOLD_OUT' ? 'gold' : 'red'}>{a}</Tag>
            ),
          },
          {
            title: 'Thao tác',
            render: (_, r) =>
              r.availability === 'HIDDEN' ? (
                <Button
                  size="small"
                  loading={moderateMut.isPending}
                  onClick={() => moderateMut.mutate({ id: r.id, availability: 'AVAILABLE' })}
                >
                  Mở hiển thị
                </Button>
              ) : (
                <Button danger size="small" onClick={() => setHideTarget(r)}>
                  Ẩn vi phạm
                </Button>
              ),
          },
        ]}
      />

      <Modal
        title="Ẩn sản phẩm vi phạm"
        open={Boolean(hideTarget)}
        onCancel={() => setHideTarget(null)}
        onOk={() =>
          hideTarget &&
          moderateMut.mutate({
            id: hideTarget.id,
            availability: 'HIDDEN',
            reason: reason.trim() || undefined,
          })
        }
        confirmLoading={moderateMut.isPending}
      >
        <Input.TextArea
          rows={3}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Nhập lý do ẩn sản phẩm để gửi thông báo cho chủ sạp..."
          maxLength={500}
        />
      </Modal>
    </div>
  );
};
