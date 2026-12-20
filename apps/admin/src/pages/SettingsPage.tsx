import React, { useEffect } from 'react';
import { Button, Card, Col, Form, Input, InputNumber, Row, Spin, Typography, message } from 'antd';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../api/client';

interface SettingsResponse {
  maxActiveStalls?: number;
  maxProductsPerStall?: number;
  bankConfig: {
    bankBin?: string;
    bankName?: string;
    accountNumber?: string;
    accountName?: string;
  };
  supportConfig: {
    zaloUrl?: string;
    facebookUrl?: string;
    hotline?: string;
  };
}

function getErrMsg(err: unknown, fallback: string) {
  return (err as { response?: { data?: { message?: string } } })?.response?.data?.message || fallback;
}

export const SettingsPage: React.FC = () => {
  const qc = useQueryClient();
  const [form] = Form.useForm();

  const { data, isLoading } = useQuery({
    queryKey: ['admin', 'settings'],
    queryFn: async () => (await apiClient.get<SettingsResponse>('/admin/settings')).data,
  });

  useEffect(() => {
    if (data) {
      form.setFieldsValue({
        maxActiveStalls: data.maxActiveStalls ?? 100,
        maxProductsPerStall: data.maxProductsPerStall ?? 100,
        bankBin: data.bankConfig?.bankBin,
        bankName: data.bankConfig?.bankName,
        accountNumber: data.bankConfig?.accountNumber,
        accountName: data.bankConfig?.accountName,
        zaloUrl: data.supportConfig?.zaloUrl,
        facebookUrl: data.supportConfig?.facebookUrl,
        hotline: data.supportConfig?.hotline,
      });
    }
  }, [data, form]);

  const saveMut = useMutation({
    mutationFn: (values: Record<string, unknown>) => apiClient.put('/admin/settings', values),
    onSuccess: () => {
      void message.success('Đã lưu cài đặt hệ thống.');
      void qc.invalidateQueries({ queryKey: ['admin'] });
    },
    onError: (err) => {
      void message.error(getErrMsg(err, 'Không thể lưu cài đặt hệ thống.'));
    },
  });

  if (isLoading) return <Spin size="large" />;

  return (
    <div>
      <Typography.Title level={3} style={{ marginTop: 0 }}>
        Cài đặt hệ thống (Giới hạn chợ, VietQR & Hỗ trợ)
      </Typography.Title>
      <Form form={form} layout="vertical" onFinish={(v) => saveMut.mutate(v)}>
        <Row gutter={[16, 16]}>
          <Col xs={24}>
            <Card title="Hạn mức vận hành khu chợ">
              <Row gutter={16}>
                <Col xs={24} md={12}>
                  <Form.Item
                    label="Trần số sạp hoạt động tối đa"
                    name="maxActiveStalls"
                    rules={[{ required: true, message: 'Vui lòng nhập số sạp tối đa' }]}
                  >
                    <InputNumber min={1} max={100000} style={{ width: '100%' }} />
                  </Form.Item>
                </Col>
                <Col xs={24} md={12}>
                  <Form.Item
                    label="Số sản phẩm tối đa mỗi sạp"
                    name="maxProductsPerStall"
                    rules={[{ required: true, message: 'Vui lòng nhập số sản phẩm tối đa' }]}
                  >
                    <InputNumber min={1} max={10000} style={{ width: '100%' }} />
                  </Form.Item>
                </Col>
              </Row>
            </Card>
          </Col>
          <Col xs={24} lg={12}>
            <Card title="Tài khoản ngân hàng nhận VietQR">
              <Form.Item label="Mã BIN ngân hàng (vd: 970436 = Vietcombank)" name="bankBin">
                <Input maxLength={20} />
              </Form.Item>
              <Form.Item label="Tên ngân hàng" name="bankName">
                <Input maxLength={100} />
              </Form.Item>
              <Form.Item label="Số tài khoản nhận" name="accountNumber">
                <Input maxLength={40} />
              </Form.Item>
              <Form.Item label="Tên chủ tài khoản (không dấu)" name="accountName">
                <Input maxLength={120} />
              </Form.Item>
            </Card>
          </Col>
          <Col xs={24} lg={12}>
            <Card title="Thông tin Trung tâm hỗ trợ trên Mobile App">
              <Form.Item label="Link Zalo hỗ trợ" name="zaloUrl">
                <Input placeholder="https://zalo.me/..." maxLength={255} />
              </Form.Item>
              <Form.Item label="Link Fanpage Facebook" name="facebookUrl">
                <Input placeholder="https://facebook.com/..." maxLength={255} />
              </Form.Item>
              <Form.Item label="Số Hotline hỗ trợ" name="hotline">
                <Input placeholder="0900000001" maxLength={30} />
              </Form.Item>
            </Card>
          </Col>
        </Row>
        <div style={{ marginTop: 16 }}>
          <Button type="primary" htmlType="submit" size="large" loading={saveMut.isPending}>
            Lưu cấu hình
          </Button>
        </div>
      </Form>
    </div>
  );
};
