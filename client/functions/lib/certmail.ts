export interface CertmailEnv {
  DB?: any;
  arriendapp_db?: any;
  CERTMAIL_API_URL?: string;
  CERTMAIL_API_KEY?: string;
}

export interface ResolvedCertmailConfig {
  apiUrl: string;
  apiKey: string;
  source: 'd1' | 'env' | 'none';
  updatedAt?: string;
}

const DEFAULT_CERTMAIL_URL = 'https://certmail-api.luchonintendo64.workers.dev';

export async function getCertmailConfig(env: CertmailEnv): Promise<ResolvedCertmailConfig> {
  const db = env.DB || env.arriendapp_db;
  const envUrl = (env.CERTMAIL_API_URL || DEFAULT_CERTMAIL_URL).replace(/\/+$/, '');
  const envKey = (env.CERTMAIL_API_KEY || '').trim();

  if (db) {
    try {
      const row: any = await db
        .prepare("SELECT value_json, updated_at FROM platform_config WHERE key = 'certmail' LIMIT 1")
        .first();
      if (row?.value_json) {
        const parsed = JSON.parse(row.value_json);
        const d1Key = String(parsed?.apiKey || '').trim();
        const d1Url = String(parsed?.apiUrl || envUrl).replace(/\/+$/, '');
        if (d1Key) {
          return {
            apiUrl: d1Url,
            apiKey: d1Key,
            source: 'd1',
            updatedAt: row.updated_at || undefined
          };
        }
      }
    } catch {
      // Si la tabla aún no existe o falla lectura, usar env
    }
  }

  if (envKey) {
    return {
      apiUrl: envUrl,
      apiKey: envKey,
      source: 'env'
    };
  }

  return {
    apiUrl: envUrl,
    apiKey: '',
    source: 'none'
  };
}
