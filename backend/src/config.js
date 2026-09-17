const parseBoolean = (value, fallback) => {
  if (value == null || value === '') return fallback;
  return String(value).toLowerCase() === 'true';
};

const csv = (value) => String(value || '').split(',').map((item) => item.trim()).filter(Boolean);

const getDatabaseRejectUnauthorized = () => {
  const explicit = process.env.DATABASE_SSL_REJECT_UNAUTHORIZED;
  if (explicit !== undefined && explicit !== '') return parseBoolean(explicit, true);

  const databaseUrl = process.env.DATABASE_URL || process.env.DATABASE_PUBLIC_URL || process.env.POSTGRES_URL || process.env.POSTGRES_URL_NON_POOLING;
  if (databaseUrl) {
    try {
      const hostname = new URL(databaseUrl).hostname;
      if (hostname.includes('supabase') || hostname.includes('pooler')) {
        return false;
      }
    } catch (error) {
      // Fall through to the safe production default below.
    }
  }

  return process.env.NODE_ENV === 'production' ? false : true;
};

const getDatabaseUrl = () => {
  if (process.env.DATABASE_URL || process.env.DATABASE_PUBLIC_URL || process.env.POSTGRES_URL || process.env.POSTGRES_URL_NON_POOLING) {
    return process.env.DATABASE_URL || process.env.DATABASE_PUBLIC_URL || process.env.POSTGRES_URL || process.env.POSTGRES_URL_NON_POOLING;
  }
  const host = process.env.PGHOST || process.env.POSTGRES_HOST;
  const database = process.env.PGDATABASE || process.env.POSTGRES_DB;
  const user = process.env.PGUSER || process.env.POSTGRES_USER;
  const password = process.env.PGPASSWORD || process.env.POSTGRES_PASSWORD;
  if (!host || !database || !user || !password) return '';
  return `postgresql://${encodeURIComponent(user)}:${encodeURIComponent(password)}@${host}:${process.env.PGPORT || 5432}/${database}`;
};

const getIceServers = () => {
  const urls = csv(process.env.TURN_URLS || process.env.TURN_URL);
  if (!urls.length) return [];
  const server = { urls };
  if (process.env.TURN_USERNAME) server.username = process.env.TURN_USERNAME;
  if (process.env.TURN_CREDENTIAL) server.credential = process.env.TURN_CREDENTIAL;
  return [server];
};

const config = {
  isProduction: process.env.NODE_ENV === 'production',
  port: Number.parseInt(process.env.PORT, 10) || 5000,
  databaseUrl: getDatabaseUrl(),
  databaseSsl: parseBoolean(process.env.DATABASE_SSL, true),
  databaseRejectUnauthorized: getDatabaseRejectUnauthorized(),
  corsOrigins: csv(process.env.CORS_ORIGINS),
  iceServers: getIceServers(),
  livekitUrl: String(process.env.LIVEKIT_URL || '').trim().replace(/\/+$/, ''),
  livekitApiKey: String(process.env.LIVEKIT_API_KEY || '').trim(),
  livekitApiSecret: String(process.env.LIVEKIT_API_SECRET || '').trim(),
};

const validateProductionConfig = () => {
  if (!config.isProduction) return;
  const errors = [];
  if (!config.databaseUrl) errors.push('DATABASE_URL (or complete PG* variables)');
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) errors.push('JWT_SECRET (at least 32 characters)');
  if (!config.corsOrigins.length && !process.env.APP_URL && !process.env.BASE_URL) errors.push('CORS_ORIGINS or APP_URL');
  if (process.env.TURN_URL && (!process.env.TURN_USERNAME || !process.env.TURN_CREDENTIAL)) {
    errors.push('TURN_USERNAME and TURN_CREDENTIAL when TURN_URL is configured');
  }
  if (config.livekitUrl && (!config.livekitApiKey || !config.livekitApiSecret)) {
    errors.push('LIVEKIT_API_KEY and LIVEKIT_API_SECRET when LIVEKIT_URL is configured');
  }
  if (errors.length) throw new Error(`Invalid production configuration: ${errors.join(', ')}`);
};

module.exports = { config, validateProductionConfig, getDatabaseUrl, getIceServers };
