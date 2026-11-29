/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_URL?: string;
  readonly VITE_API_BASE_URL?: string;
  readonly VITE_READER_URL?: string;
  readonly VITE_READER_BASE_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
