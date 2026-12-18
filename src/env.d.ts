/// <reference types="vite/client" />

/**
 * Variáveis públicas (vão para o bundle). Apenas valores que podem ser vistos por
 * qualquer visitante: a URL do projeto e a chave publishable/anon. Segredos nunca
 * usam o prefixo VITE_.
 */
interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL?: string;
  readonly VITE_SUPABASE_PUBLISHABLE_KEY?: string;
  /** Chave PÚBLICA VAPID dos avisos (a privada fica só nos segredos da função). */
  readonly VITE_VAPID_PUBLIC_KEY?: string;
  /** Caminho base do site publicado numa subpasta (ex.: /lifeos/). Padrão: /. */
  readonly VITE_BASE_PATH?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
