import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { getCloudflareContext } from '@opennextjs/cloudflare';

let client: SupabaseClient | null = null;

function getClient(): SupabaseClient {
  if (!client) {
    let cfEnv: Record<string, any> = {};
    try {
      cfEnv = getCloudflareContext().env as Record<string, any>;
    } catch {
      // Fallback for local dev
    }

    const supabaseUrl =
      cfEnv.NEXT_PUBLIC_SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseKey =
      cfEnv.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!supabaseUrl || !supabaseKey) {
      throw new Error(
        `Missing Supabase credentials. Available keys: ${Object.keys(cfEnv).join(', ')}`
      );
    }

    client = createClient(supabaseUrl, supabaseKey);
  }
  return client;
}

export const supabase = new Proxy({} as SupabaseClient, {
  get(_target, prop) {
    const instance = getClient();
    const value = (instance as any)[prop];
    return typeof value === 'function' ? value.bind(instance) : value;
  },
});
