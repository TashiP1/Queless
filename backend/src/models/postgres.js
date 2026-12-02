import { fileURLToPath } from 'node:url';

const supabaseCA = fileURLToPath(new URL('../../certs/supabase-prod-ca-2021.crt', import.meta.url));

export function postgresOptions(connectionString) {
  let url;
  try {
    url = new URL(connectionString);
  } catch {
    throw new Error('DATABASE_URL must be a PostgreSQL connection URL.');
  }
  if (!['postgres:', 'postgresql:'].includes(url.protocol)) {
    throw new Error('DATABASE_URL must be a PostgreSQL connection URL.');
  }

  const isSupabase = url.hostname.endsWith('.supabase.co') || url.hostname.endsWith('.pooler.supabase.com');
  if (isSupabase) {
    if (url.port === '6543') {
      throw new Error('QueueLess needs the Supabase Session pooler or direct connection on port 5432.');
    }
    url.searchParams.set('sslmode', 'verify-full');
    if (!url.searchParams.has('sslrootcert')) url.searchParams.set('sslrootcert', supabaseCA);
    connectionString = url.toString();
  }
  return { connectionString, connectionTimeoutMillis: 10000 };
}
