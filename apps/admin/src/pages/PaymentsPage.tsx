import React, { useState } from 'react';
import {
  Alert,
  Button,
  Image,
  Input,
  Modal,
  Select,
  Space,
  Table,
  Tag,
  Typography,
  message,
} from 'antd';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../api/client';
import { formatVnDateTime, formatVnd } from '../utils/format';

interface PaymentRow {
  id: string;
  orderType: 'STALL_RENTAL' | 'MARKETING_BOOST';
  transferCode: string;
  expectedAmountVnd: number;
  status: 'PENDING' | 'SUBMITTED' | 'CONFIRMED' | 'REJECTED' | 'CANCELLED';
  transferNote: string | null;
  receiptViewUrl: string | null;
  rejectionReason: string | null;
  createdAt: string;
  confirmedAt: string | null;
  vendor: { fullName: string; phone: string | null };
  stall: { id: string; name: string; status: string };
  package: { code: string; name: string; durationMonths: number } | null;
  marketingPackage: { code: string; name: string; durationDays: number } | null;
}

function getErrMsg(err: unknown, fallback: string) {
  return (err as { response?: { data?: { message?: string } } })?.response?.data?.message || fallback;
}

export const PaymentsPage: React.FC = () => {
  const qc = useQueryClient();
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState<string>('SUBMITTED');
  const [typeFilter, setTypeFilter] = useState<string>('');
  const [searchCode, setSearchCode] = useState('');
  const [confirmTarget, setConfirmTarget] = useState<PaymentRow | null>(null);
  const [rejectTarget, setRejectTarget] = useState<PaymentRow | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['admin', 'payments', page, statusFilter, typeFilter, searchCode],
    queryFn: async () =>
      (
        await apiClient.get<{ data: PaymentRow[]; meta: { total: number; limit: number } }>('/admin/payments', {
          params: {
            page,
            limit: 20,
            status: statusFilter || undefined,
            orderType: typeFilter || undefined,
            transferCode: searchCode.trim() || undefined,
          },
        })
      ).data,
  });

  const confirmMut = useMutation({
    mutationFn: (id: string) => apiClient.post(`/admin/payments/${id}/confirm`),
    onSuccess: () => {
      void message.success('Đã xác nhận thanh toán và kích hoạt gói thành công.');
      setConfirmTarget(null);
      void qc.invalidateQueries({ queryKey: ['admin'] });
    },
    onError: (err: unknown) => {
      void message.error(getErrMsg(err, 'Không thể xác nhận thanh toán.'));
    },
  });

  const rejectMut = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      apiClient.post(`/admin/payments/${id}/reject`, { reason }),
    onSuccess: () => {
      void message.success('Đã từ chối đơn thanh toán.');
      setRejectTarget(null);
      setRejectReason('');
      void qc.invalidateQueries({ queryKey: ['admin'] });
    },
    onError: (err: unknown) => {
      void message.error(getErrMsg(err, 'Không thể từ chối đơn thanh toán.'));
    },
  });

  const packageLabel = (r: PaymentRow) =>
    r.orderType === 'MARKETING_BOOST'
      ? r.marketingPackage?.name || 'Đẩy Top'
      : r.package?.name || 'Thuê sạp';

  return (
    <div>
      <Space style={{ marginBottom: 16, justifyContent: 'space-between', width: '100%' }} wrap>
        <Typography.Title level={3} style={{ margin: 0 }}>
          Duyệt thanh toán chuyển khoản QR
        </Typography.Title>
        <Space wrap>
          <Input.Search
            placeholder="Tìm mã CK (THUESAP / DAYTOP)..."
            allowClear
            onSearch={(val) => {
              setPage(1);
              setSearchCode(val);
            }}
            style={{ width: 230 }}
          />
          <Select
            value={typeFilter}
            onChange={(val) => {
              setPage(1);
              setTypeFilter(val);
            }}
            style={{ width: 170 }}
            options={[
              { value: '', label: 'Tất cả loại gói' },
              { value: 'STALL_RENTAL', label: 'Thuê sạp' },
              { value: 'MARKETING_BOOST', label: 'Marketing Đẩy Top' },
            ]}
          />
          <Select
            value={statusFilter}
            onChange={(val) => {
              setPage(1);
              setStatusFilter(val);
            }}
            style={{ width: 170 }}
            options={[
              { value: 'SUBMITTED', label: 'Đã báo CK' },
              { value: 'PENDING', label: 'Chờ CK' },
              { value: 'CONFIRMED', label: 'Đã xác nhận' },
              { value: 'REJECTED', label: 'Từ chối' },
              { value: 'CANCELLED', label: 'Đã hủy' },
              { value: '', label: 'Tất cả' },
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
            title: 'Loại',
            dataIndex: 'orderType',
            render: (t: string) =>
              t === 'MARKETING_BOOST' ? (
                <Tag color="gold">Đẩy Top</Tag>
              ) : (
                <Tag color="red">Thuê sạp</Tag>
              ),
          },
          { title: 'Mã CK', dataIndex: 'transferCode', render: (c: string) => <Tag color="blue">{c}</Tag> },
          { title: 'Sạp hàng', render: (_, r) => `${r.stall.name} (${r.stall.status})` },
          { title: 'Chủ sạp', render: (_, r) => r.vendor.fullName },
          { title: 'Gói đăng ký', render: (_, r) => packageLabel(r) },
          {
            title: 'Số tiền',
            dataIndex: 'expectedAmountVnd',
            render: (v: number) => <span className="vnd-amount">{formatVnd(v)}</span>,
          },
          {
            title: 'Biên lai',
            render: (_, r) =>
              r.receiptViewUrl ? <Image width={56} src={r.receiptViewUrl} alt="Biên lai" /> : '—',
          },
          {
            title: 'Trạng thái',
            dataIndex: 'status',
            render: (s: string) => (
              <Tag color={s === 'CONFIRMED' ? 'green' : s === 'REJECTED' || s === 'CANCELLED' ? 'red' : 'gold'}>{s}</Tag>
            ),
          },
          { title: 'Ngày tạo', dataIndex: 'createdAt', render: formatVnDateTime },
          {
            title: 'Thao tác',
            render: (_, r) =>
              r.status === 'PENDING' || r.status === 'SUBMITTED' ? (
                <Space>
                  <Button type="primary" size="small" onClick={() => setConfirmTarget(r)}>
                    Xác nhận tiền
                  </Button>
                  <Button danger size="small" onClick={() => setRejectTarget(r)}>
                    Từ chối
                  </Button>
                </Space>
              ) : (
                r.rejectionReason || formatVnDateTime(r.confirmedAt)
              ),
          },
        ]}
      />

      <Modal
        title="Xác nhận đã nhận chuyển khoản"
        open={Boolean(confirmTarget)}
        onCancel={() => setConfirmTarget(null)}
        onOk={() => confirmTarget && confirmMut.mutate(confirmTarget.id)}
        okText="Xác nhận & Kích hoạt"
        confirmLoading={confirmMut.isPending}
      >
        {confirmTarget && (
          <Space direction="vertical" style={{ width: '100%' }}>
            <Alert
              type="warning"
              showIcon
              message="Chỉ bấm xác nhận sau khi đã kiểm tra sao kê ngân hàng thực tế khớp số tiền và nội dung chuyển khoản."
            />
            <Typography.Text>
              Sạp: <strong>{confirmTarget.stall.name}</strong>
            </Typography.Text>
            <Typography.Text>
              Mã chuyển khoản: <Tag color="blue">{confirmTarget.transferCode}</Tag>
            </Typography.Text>
            <Typography.Text>
              Số tiền: <span className="vnd-amount">{formatVnd(confirmTarget.expectedAmountVnd)}</span>
            </Typography.Text>
            <Typography.Text>
              Gói: <strong>{packageLabel(confirmTarget)}</strong>
            </Typography.Text>
          </Space>
        )}
      </Modal>

      <Modal
        title="Từ chối đơn thanh toán"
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
          placeholder="Nhập lý do từ chối..."
          maxLength={500}
        />
      </Modal>
    </div>
  );
};
