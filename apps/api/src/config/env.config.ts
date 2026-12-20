export interface AppEnvironmentConfig {
  nodeEnv: string;
  isProduction: boolean;
  brandName: string;
  tagline: string;
  port: number;
  apiPrefix: string;
  trustProxy: boolean | number;
  enableSwagger: boolean;
  jwtAccessSecret: string;
  jwtAccessExpiresIn: string;
  jwtRefreshSecret: string;
  jwtRefreshExpiresIn: string;
  jwtRefreshExpiresMs: number;
  s3Endpoint: string;
  s3Region: string;
  s3AccessKey: string;
  s3SecretKey: string;
  s3Bucket: string;
  s3PublicBaseUrl: string;
  s3ForcePathStyle: boolean;
  verifyS3ObjectExists: boolean;
  bankBin: string;
  bankName: string;
  bankAccountNumber: string;
  bankAccountName: string;
  maxActiveStalls: number;
  maxProductsPerStall: number;
  paymentOrderExpiryHours: number;
  corsAllowedOrigins: string[];
  redisUrl?: string;
  sentryDsn?: string;
}

export function parseDurationMs(expr: string, fallbackMs: number): number {
  const match = /^(\d+)\s*(ms|s|m|h|d)$/i.exec(expr.trim());
  if (!match) return fallbackMs;
  const val = Number(match[1]);
  const unit = match[2].toLowerCase();
  switch (unit) {
    case 'ms':
      return val;
    case 's':
      return val * 1000;
    case 'm':
      return val * 60 * 1000;
    case 'h':
      return val * 60 * 60 * 1000;
    case 'd':
      return val * 24 * 60 * 60 * 1000;
    default:
      return fallbackMs;
  }
}

const INSECURE_SECRETS = new Set([
  'dev-access-secret-change-me',
  'dev-refresh-secret-change-me',
  'replace-with-strong-access-secret-min-32-chars',
  'replace-with-strong-refresh-secret-min-32-chars',
  'minioadmin',
  'minioadmin123',
]);

let cachedConfig: AppEnvironmentConfig | null = null;

export function loadAppConfig(forceReload = false): AppEnvironmentConfig {
  if (cachedConfig && !forceReload) {
    return cachedConfig;
  }

  const nodeEnv = process.env.NODE_ENV || 'development';
  const isProduction = nodeEnv === 'production';
  const isTest = nodeEnv === 'test' || (!isProduction && Boolean(process.env.JEST_WORKER_ID));

  const jwtAccessSecret = process.env.JWT_ACCESS_SECRET || (isProduction ? '' : 'dev-access-secret-change-me');
  const jwtRefreshSecret = process.env.JWT_REFRESH_SECRET || (isProduction ? '' : 'dev-refresh-secret-change-me');
  const jwtRefreshExpiresIn = process.env.JWT_REFRESH_EXPIRES_IN || '30d';

  const s3AccessKey = process.env.S3_ACCESS_KEY || (isProduction ? '' : 'minioadmin');
  const s3SecretKey = process.env.S3_SECRET_KEY || (isProduction ? '' : 'minioadmin123');

  if (isProduction) {
    if (!jwtAccessSecret || jwtAccessSecret.length < 32 || INSECURE_SECRETS.has(jwtAccessSecret)) {
      throw new Error('FATAL: JWT_ACCESS_SECRET must be set to a strong >=32 char secret in production.');
    }
    if (!jwtRefreshSecret || jwtRefreshSecret.length < 32 || INSECURE_SECRETS.has(jwtRefreshSecret)) {
      throw new Error('FATAL: JWT_REFRESH_SECRET must be set to a strong >=32 char secret in production.');
    }
    if (!s3AccessKey || !s3SecretKey || INSECURE_SECRETS.has(s3AccessKey) || INSECURE_SECRETS.has(s3SecretKey)) {
      throw new Error('FATAL: S3_ACCESS_KEY and S3_SECRET_KEY must not use default dev credentials in production.');
    }
    if (!process.env.DATABASE_URL) {
      throw new Error('FATAL: DATABASE_URL is required in production.');
    }
  }

  const trustProxyRaw = process.env.TRUST_PROXY;
  let trustProxy: boolean | number = isProduction ? 1 : false;
  if (trustProxyRaw === 'true') trustProxy = true;
  else if (trustProxyRaw === 'false') trustProxy = false;
  else if (trustProxyRaw && !Number.isNaN(Number(trustProxyRaw))) trustProxy = Number(trustProxyRaw);

  const verifyS3ObjectExists =
    process.env.S3_VERIFY_OBJECT_EXISTS === 'true'
      ? true
      : process.env.S3_VERIFY_OBJECT_EXISTS === 'false' || isTest
        ? false
        : isProduction;

  cachedConfig = {
    nodeEnv,
    isProduction,
    brandName: process.env.APP_BRAND_NAME || 'CHỢ VINHOMES',
    tagline: process.env.APP_TAGLINE || 'Khu chợ cư dân TP.HCM',
    port: Number(process.env.PORT || 3000),
    apiPrefix: process.env.API_PREFIX || 'api/v1',
    trustProxy,
    enableSwagger: process.env.ENABLE_SWAGGER === 'true' || !isProduction,
    jwtAccessSecret,
    jwtAccessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN || '15m',
    jwtRefreshSecret,
    jwtRefreshExpiresIn,
    jwtRefreshExpiresMs: parseDurationMs(jwtRefreshExpiresIn, 30 * 24 * 60 * 60 * 1000),
    s3Endpoint: process.env.S3_ENDPOINT || 'http://localhost:9000',
    s3Region: process.env.S3_REGION || 'ap-southeast-1',
    s3AccessKey,
    s3SecretKey,
    s3Bucket: process.env.S3_BUCKET || 'cho-vinhomes-media',
    s3PublicBaseUrl: (process.env.S3_PUBLIC_BASE_URL || 'http://localhost:9000/cho-vinhomes-media').replace(/\/+$/, ''),
    s3ForcePathStyle: process.env.S3_FORCE_PATH_STYLE !== 'false',
    verifyS3ObjectExists,
    bankBin: process.env.BANK_BIN || '970436',
    bankName: process.env.BANK_NAME || 'Vietcombank',
    bankAccountNumber: process.env.BANK_ACCOUNT_NUMBER || '0000000000',
    bankAccountName: process.env.BANK_ACCOUNT_NAME || 'CHO VINHOMES',
    maxActiveStalls: Number(process.env.MAX_ACTIVE_STALLS || 100),
    maxProductsPerStall: Number(process.env.MAX_PRODUCTS_PER_STALL || 100),
    paymentOrderExpiryHours: Number(process.env.PAYMENT_ORDER_EXPIRY_HOURS || 72),
    corsAllowedOrigins: (
      process.env.CORS_ALLOWED_ORIGINS ||
      'http://localhost:5173,http://127.0.0.1:5173,http://localhost:3000'
    )
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
    redisUrl: process.env.REDIS_URL || undefined,
    sentryDsn: process.env.SENTRY_DSN || undefined,
  };

  return cachedConfig;
}
