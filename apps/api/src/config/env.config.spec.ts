import { loadAppConfig, parseDurationMs } from './env.config';

describe('env.config', () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...originalEnv };
    loadAppConfig(true);
  });

  it('parses duration strings accurately', () => {
    expect(parseDurationMs('15m', 0)).toBe(15 * 60 * 1000);
    expect(parseDurationMs('30d', 0)).toBe(30 * 24 * 60 * 60 * 1000);
    expect(parseDurationMs('72h', 0)).toBe(72 * 60 * 60 * 1000);
    expect(parseDurationMs('invalid', 1234)).toBe(1234);
  });

  it('rejects weak or default secrets in production', () => {
    process.env.NODE_ENV = 'production';
    process.env.DATABASE_URL = 'postgresql://user:pass@localhost:5432/db';
    process.env.JWT_ACCESS_SECRET = 'dev-access-secret-change-me';
    process.env.JWT_REFRESH_SECRET = 'strong-refresh-secret-with-more-than-32-chars';
    process.env.S3_ACCESS_KEY = 'real-access-key';
    process.env.S3_SECRET_KEY = 'real-secret-key';

    expect(() => loadAppConfig(true)).toThrow(/JWT_ACCESS_SECRET/);
  });

  it('loads valid production configuration cleanly', () => {
    process.env.NODE_ENV = 'production';
    process.env.DATABASE_URL = 'postgresql://user:pass@localhost:5432/db';
    process.env.JWT_ACCESS_SECRET = 'prod-access-secret-with-at-least-32-characters-123';
    process.env.JWT_REFRESH_SECRET = 'prod-refresh-secret-with-at-least-32-characters-456';
    process.env.S3_ACCESS_KEY = 'real-prod-s3-key';
    process.env.S3_SECRET_KEY = 'real-prod-s3-secret';

    const cfg = loadAppConfig(true);
    expect(cfg.isProduction).toBe(true);
    expect(cfg.enableSwagger).toBe(false);
    expect(cfg.trustProxy).toBe(1);
    expect(cfg.verifyS3ObjectExists).toBe(true);
  });
});
