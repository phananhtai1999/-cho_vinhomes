import React, { useState } from 'react';
import { Alert, Button, Card, Form, Input, Typography } from 'antd';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export const LoginPage: React.FC = () => {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const onFinish = async (values: { identifier: string; password: string }) => {
    setError(null);
    setSubmitting(true);
    try {
      await login(values.identifier, values.password);
      navigate('/dashboard', { replace: true });
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } }; message?: string })?.response?.data
          ?.message ||
        (err instanceof Error ? err.message : 'Đăng nhập thất bại.');
      setError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="login-shell">
      <Card style={{ width: '100%', maxWidth: 420, borderRadius: 16 }}>
        <Typography.Title level={3} style={{ color: '#C91D22', marginBottom: 4 }}>
          CHỢ VINHOMES
        </Typography.Title>
        <Typography.Paragraph type="secondary" style={{ marginBottom: 20 }}>
          Đăng nhập cổng Quản trị viên (SUPER_ADMIN)
        </Typography.Paragraph>

        {error && <Alert type="error" message={error} showIcon style={{ marginBottom: 16 }} />}

        <Form layout="vertical" onFinish={onFinish}>
          <Form.Item
            label="Email hoặc Số điện thoại"
            name="identifier"
            rules={[{ required: true, message: 'Vui lòng nhập email hoặc SĐT' }]}
          >
            <Input placeholder="admin@chovinhomes.local" size="large" />
          </Form.Item>
          <Form.Item
            label="Mật khẩu"
            name="password"
            rules={[{ required: true, message: 'Vui lòng nhập mật khẩu' }]}
          >
            <Input.Password placeholder="••••••••" size="large" />
          </Form.Item>
          <Button type="primary" htmlType="submit" block size="large" loading={submitting}>
            Đăng nhập
          </Button>
        </Form>
      </Card>
    </div>
  );
};
