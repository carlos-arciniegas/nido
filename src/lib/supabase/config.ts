export interface SupabaseConfig {
  url: string;
  key: string;
  isConfigured: boolean;
}

export function getSupabaseConfig(): SupabaseConfig {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? "";
  const key =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ||
    "";

  const isConfigured =
    Boolean(url) &&
    Boolean(key) &&
    !url.includes("your-project.supabase.co") &&
    !key.includes("sb_publishable_xxx");

  return { url, key, isConfigured };
}
