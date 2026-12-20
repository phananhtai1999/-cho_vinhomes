import React, { useState } from 'react';
import { Button, Card, Form, Input, InputNumber, Modal, Switch, Table, Tag, Typography, message } from 'antd';
import { PlusOutlined } from '@ant-design/icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../api/client';
import { formatVnd } from '../utils/format';

interface RentalPackageRow {
  id: string;
  code: string;
  name: string;
  durationMonths: number;
  priceVnd: number;
  discountPercent: number;
  isActive: boolean;
}

interface MarketingPackageRow {
  id: string;
  code: string;
  name: string;
  durationDays: number;
  priceVnd: number;
  isActive: boolean;
}

function getErrMsg(err: unknown, fallback: string) {
  return (err as { response?: { data?: { message?: string } } })?.response?.data?.message || fallback;
}

export const PackagesPage: React.FC = () => {
  const qc = useQueryClient();
  const [editingRental, setEditingRental] = useState<RentalPackageRow | null>(null);
  const [creatingRental, setCreatingRental] = useState(false);
  const [editingMkt, setEditingMkt] = useState<MarketingPackageRow | null>(null);
  const [creatingMkt, setCreatingMkt] = useState(false);
  const [rentalForm] = Form.useForm();
  const [createRentalForm] = Form.useForm();
  const [mktForm] = Form.useForm();
  const [createMktForm] = Form.useForm();

  const rentalQuery = useQuery({
    queryKey: ['admin', 'packages'],
    queryFn: async () => (await apiClient.get<RentalPackageRow[]>('/admin/packages')).data,
  });

  const mktQuery = useQuery({
    queryKey: ['admin', 'marketing-packages'],
    queryFn: async () =>
      (await apiClient.get<MarketingPackageRow[]>('/admin/marketing-packages')).data,
  });

  const createRentalMut = useMutation({
    mutationFn: (payload: Record<string, unknown>) => apiClient.post('/admin/packages', payload),
    onSuccess: () => {
      void message.success('Đã tạo gói thuê sạp mới.');
      setCreatingRental(false);
      createRentalForm.resetFields();
      void qc.invalidateQueries({ queryKey: ['admin', 'packages'] });
    },
    onError: (err) => void message.error(getErrMsg(err, 'Không thể tạo gói thuê sạp.')),
  });

  const updateRentalMut = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Partial<RentalPackageRow> }) =>
      apiClient.patch(`/admin/packages/${id}`, payload),
    onSuccess: () => {
      void message.success('Đã cập nhật gói thuê sạp.');
      setEditingRental(null);
      void qc.invalidateQueries({ queryKey: ['admin', 'packages'] });
    },
    onError: (err) => void message.error(getErrMsg(err, 'Không thể cập nhật gói thuê sạp.')),
  });

  const createMktMut = useMutation({
    mutationFn: (payload: Record<string, unknown>) => apiClient.post('/admin/marketing-packages', payload),
    onSuccess: () => {
      void message.success('Đã tạo gói Marketing Đẩy Top mới.');
      setCreatingMkt(false);
      createMktForm.resetFields();
      void qc.invalidateQueries({ queryKey: ['admin', 'marketing-packages'] });
    },
    onError: (err) => void message.error(getErrMsg(err, 'Không thể tạo gói Đẩy Top.')),
  });

  const updateMktMut = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Partial<MarketingPackageRow> }) =>
      apiClient.patch(`/admin/marketing-packages/${id}`, payload),
    onSuccess: () => {
      void message.success('Đã cập nhật gói Marketing Đẩy Top.');
      setEditingMkt(null);
      void qc.invalidateQueries({ queryKey: ['admin', 'marketing-packages'] });
    },
    onError: (err) => void message.error(getErrMsg(err, 'Không thể cập nhật gói Đẩy Top.')),
  });

  return (
    <div>
      <Typography.Title level={3} style={{ marginTop: 0 }}>
        Cấu hình bảng giá gói thuê sạp & Marketing Đẩy Top
      </Typography.Title>

      <Card
        title="1. Gói thuê sạp"
        extra={
          <Button type="primary" icon={<PlusOutlined />} onClick={() => setCreatingRental(true)}>
            Thêm gói thuê
          </Button>
        }
        style={{ marginBottom: 20 }}
      >
        <Table
          rowKey="id"
          loading={rentalQuery.isLoading}
          dataSource={rentalQuery.data ?? []}
          pagination={false}
          columns={[
            { title: 'Mã gói', dataIndex: 'code', render: (c: string) => <Tag>{c}</Tag> },
            { title: 'Tên gói', dataIndex: 'name' },
            { title: 'Thời hạn', dataIndex: 'durationMonths', render: (m: number) => `${m} tháng` },
            {
              title: 'Giá thuê (VND)',
              dataIndex: 'priceVnd',
              render: (v: number) => <span className="vnd-amount">{formatVnd(v)}</span>,
            },
            {
              title: 'Nhãn tiết kiệm',
              dataIndex: 'discountPercent',
              render: (d: number) => (d > 0 ? <Tag color="gold">Tiết kiệm {d}%</Tag> : '—'),
            },
            {
              title: 'Trạng thái',
              dataIndex: 'isActive',
              render: (a: boolean) => <Tag color={a ? 'green' : 'default'}>{a ? 'Đang mở' : 'Tạm ẩn'}</Tag>,
            },
            {
              title: 'Thao tác',
              render: (_, r) => (
                <Button
                  size="small"
                  onClick={() => {
                    setEditingRental(r);
                    rentalForm.setFieldsValue(r);
                  }}
                >
                  Chỉnh sửa
                </Button>
              ),
            },
          ]}
        />
      </Card>

      <Card
        title="2. Gói Marketing Đẩy Top (Sạp Nổi Bật đầu trang chủ)"
        extra={
          <Button type="primary" icon={<PlusOutlined />} onClick={() => setCreatingMkt(true)}>
            Thêm gói Đẩy Top
          </Button>
        }
      >
        <Table
          rowKey="id"
          loading={mktQuery.isLoading}
          dataSource={mktQuery.data ?? []}
          pagination={false}
          columns={[
            { title: 'Mã gói', dataIndex: 'code', render: (c: string) => <Tag color="gold">{c}</Tag> },
            { title: 'Tên gói', dataIndex: 'name' },
            { title: 'Thời hạn nổi bật', dataIndex: 'durationDays', render: (d: number) => `${d} ngày` },
            {
              title: 'Giá gói (VND)',
              dataIndex: 'priceVnd',
              render: (v: number) => <span className="vnd-amount">{formatVnd(v)}</span>,
            },
            {
              title: 'Trạng thái',
              dataIndex: 'isActive',
              render: (a: boolean) => <Tag color={a ? 'green' : 'default'}>{a ? 'Đang mở' : 'Tạm ẩn'}</Tag>,
            },
            {
              title: 'Thao tác',
              render: (_, r) => (
                <Button
                  size="small"
                  onClick={() => {
                    setEditingMkt(r);
                    mktForm.setFieldsValue(r);
                  }}
                >
                  Chỉnh sửa
                </Button>
              ),
            },
          ]}
        />
      </Card>

      <Modal
        title="Thêm gói thuê sạp mới"
        open={creatingRental}
        onCancel={() => setCreatingRental(false)}
        onOk={() => createRentalForm.submit()}
        confirmLoading={createRentalMut.isPending}
      >
        <Form form={createRentalForm} layout="vertical" onFinish={(vals) => createRentalMut.mutate(vals)}>
          <Form.Item label="Mã gói (vd: TWO_MONTHS)" name="code" rules={[{ required: true, min: 2 }]}>
            <Input maxLength={40} />
          </Form.Item>
          <Form.Item label="Tên gói" name="name" rules={[{ required: true, min: 2 }]}>
            <Input maxLength={100} />
          </Form.Item>
          <Form.Item label="Số tháng" name="durationMonths" rules={[{ required: true }]}>
            <InputNumber min={1} max={60} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item label="Giá thuê (VND nguyên)" name="priceVnd" rules={[{ required: true }]}>
            <InputNumber min={1000} step={10000} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item label="% Tiết kiệm hiển thị" name="discountPercent" initialValue={0}>
            <InputNumber min={0} max={90} style={{ width: '100%' }} />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title={`Chỉnh sửa gói thuê ${editingRental?.code ?? ''}`}
        open={Boolean(editingRental)}
        onCancel={() => setEditingRental(null)}
        onOk={() => rentalForm.submit()}
        confirmLoading={updateRentalMut.isPending}
      >
        <Form
          form={rentalForm}
          layout="vertical"
          onFinish={(vals) => editingRental && updateRentalMut.mutate({ id: editingRental.id, payload: vals })}
        >
          <Form.Item label="Tên gói" name="name" rules={[{ required: true }]}>
            <Input maxLength={100} />
          </Form.Item>
          <Form.Item label="Số tháng" name="durationMonths" rules={[{ required: true }]}>
            <InputNumber min={1} max={60} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item label="Giá thuê (VND nguyên)" name="priceVnd" rules={[{ required: true }]}>
            <InputNumber min={1000} step={10000} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item label="% Tiết kiệm hiển thị" name="discountPercent">
            <InputNumber min={0} max={90} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item label="Đang kích hoạt" name="isActive" valuePropName="checked">
            <Switch />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title="Thêm gói Marketing Đẩy Top mới"
        open={creatingMkt}
        onCancel={() => setCreatingMkt(false)}
        onOk={() => createMktForm.submit()}
        confirmLoading={createMktMut.isPending}
      >
        <Form form={createMktForm} layout="vertical" onFinish={(vals) => createMktMut.mutate(vals)}>
          <Form.Item label="Mã gói (vd: BOOST_14D)" name="code" rules={[{ required: true, min: 2 }]}>
            <Input maxLength={40} />
          </Form.Item>
          <Form.Item label="Tên gói" name="name" rules={[{ required: true, min: 2 }]}>
            <Input maxLength={100} />
          </Form.Item>
          <Form.Item label="Số ngày đẩy Top" name="durationDays" rules={[{ required: true }]}>
            <InputNumber min={1} max={365} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item label="Giá gói (VND nguyên)" name="priceVnd" rules={[{ required: true }]}>
            <InputNumber min={1000} step={10000} style={{ width: '100%' }} />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title={`Chỉnh sửa gói Đẩy Top ${editingMkt?.code ?? ''}`}
        open={Boolean(editingMkt)}
        onCancel={() => setEditingMkt(null)}
        onOk={() => mktForm.submit()}
        confirmLoading={updateMktMut.isPending}
      >
        <Form
          form={mktForm}
          layout="vertical"
          onFinish={(vals) => editingMkt && updateMktMut.mutate({ id: editingMkt.id, payload: vals })}
        >
          <Form.Item label="Tên gói" name="name" rules={[{ required: true }]}>
            <Input maxLength={100} />
          </Form.Item>
          <Form.Item label="Số ngày đẩy Top" name="durationDays" rules={[{ required: true }]}>
            <InputNumber min={1} max={365} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item label="Giá gói (VND nguyên)" name="priceVnd" rules={[{ required: true }]}>
            <InputNumber min={1000} step={10000} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item label="Đang kích hoạt" name="isActive" valuePropName="checked">
            <Switch />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
};
