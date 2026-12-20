import React, { useState } from 'react';
import { Button, Image, Input, Modal, Select, Space, Table, Tag, Typography, message } from 'antd';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../api/client';
import { formatVnDateTime } from '../utils/format';

interface VerificationRow {
  id: string;
  building: string;
  apartmentCode: string;
  fullName: string;
  phone: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  rejectionReason: string | null;
  documentViewUrl: string | null;
  createdAt: string;
  community: { name: string };
}

function getErrMsg(err: unknown, fallback: string) {
  return (err as { response?: { data?: { message?: string } } })?.response?.data?.message || fallback;
}

export const VerificationsPage: React.FC = () => {
  const qc = useQueryClient();
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState<string>('PENDING');
  const [rejectTarget, setRejectTarget] = useState<VerificationRow | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['admin', 'verifications', page, statusFilter],
    queryFn: async () =>
      (
        await apiClient.get<{ data: VerificationRow[]; meta: { total: number; limit: number } }>(
          '/admin/verifications',
          {
            params: { page, limit: 20, status: statusFilter || undefined },
          },
        )
      ).data,
  });

  const approveMut = useMutation({
    mutationFn: (id: string) => apiClient.post(`/admin/verifications/${id}/approve`),
    onSuccess: () => {
      void message.success('Đã duyệt xác minh cư dân.');
      void qc.invalidateQueries({ queryKey: ['admin'] });
    },
    onError: (err) => {
      void message.error(getErrMsg(err, 'Không thể duyệt hồ sơ xác minh.'));
    },
  });

  const rejectMut = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      apiClient.post(`/admin/verifications/${id}/reject`, { reason }),
    onSuccess: () => {
      void message.success('Đã từ chối hồ sơ xác minh.');
      setRejectTarget(null);
      setRejectReason('');
      void qc.invalidateQueries({ queryKey: ['admin'] });
    },
    onError: (err) => {
      void message.error(getErrMsg(err, 'Không thể từ chối hồ sơ xác minh.'));
    },
  });

  return (
    <div>
      <Space style={{ marginBottom: 16, justifyContent: 'space-between', width: '100%' }}>
        <Typography.Title level={3} style={{ margin: 0 }}>
          Duyệt xác minh cư dân
        </Typography.Title>
        <Select
          value={statusFilter}
          onChange={(val) => {
            setPage(1);
            setStatusFilter(val);
          }}
          style={{ width: 200 }}
          options={[
            { value: 'PENDING', label: 'Chờ duyệt' },
            { value: 'APPROVED', label: 'Đã duyệt' },
            { value: 'REJECTED', label: 'Đã từ chối' },
            { value: '', label: 'Tất cả' },
          ]}
        />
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
          { title: 'SĐT', dataIndex: 'phone' },
          { title: 'Khu đô thị', render: (_, r) => r.community.name },
          { title: 'Tòa / Căn hộ', render: (_, r) => `${r.building} - ${r.apartmentCode}` },
          {
            title: 'Chứng từ',
            render: (_, r) =>
              r.documentViewUrl ? <Image width={64} src={r.documentViewUrl} alt="Chứng từ" /> : '—',
          },
          {
            title: 'Trạng thái',
            dataIndex: 'status',
            render: (s: string) => (
              <Tag color={s === 'APPROVED' ? 'green' : s === 'REJECTED' ? 'red' : 'gold'}>{s}</Tag>
            ),
          },
          { title: 'Ngày gửi', dataIndex: 'createdAt', render: formatVnDateTime },
          {
            title: 'Thao tác',
            render: (_, r) =>
              r.status === 'PENDING' ? (
                <Space>
                  <Button
                    type="primary"
                    size="small"
                    loading={approveMut.isPending}
                    onClick={() => approveMut.mutate(r.id)}
                  >
                    Duyệt
                  </Button>
                  <Button danger size="small" onClick={() => setRejectTarget(r)}>
                    Từ chối
                  </Button>
                </Space>
              ) : (
                r.rejectionReason || '—'
              ),
          },
        ]}
      />

      <Modal
        title="Từ chối xác minh cư dân"
        open={Boolean(rejectTarget)}
        onCancel={() => setRejectTarget(null)}
        onOk={() => {
          if (rejectReason.trim().length < 3) {
            void message.warning('Vui lòng nhập lý do từ chối tối thiểu 3 ký tự.');
            return;
          }
          if (rejectTarget) {
            rejectMut.mutate({ id: rejectTarget.id, reason: rejectReason });
          }
        }}
        confirmLoading={rejectMut.isPending}
      >
        <Input.TextArea
          rows={3}
          value={rejectReason}
          onChange={(e) => setRejectReason(e.target.value)}
          placeholder="Nhập lý do từ chối rõ ràng cho cư dân..."
          maxLength={500}
        />
      </Modal>
    </div>
  );
};
