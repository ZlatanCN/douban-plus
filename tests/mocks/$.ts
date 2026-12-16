/* ── Mock $ virtual module for vitest ──────────────────── */
/* vite-plugin-monkey provides $ as a virtual module with   */
/* monkey context (GM_xmlhttpRequest, GM_addStyle, etc.).   */
/* In tests, globalThis.GM_xmlhttpRequest is set by         */
/* vi.hoisted() in the requesting test file BEFORE this     */
/* module loads, so reading globalThis here is safe.        */

type GmXhrFn = (opts: {
  url: string;
  method: string;
  headers?: Record<string, string>;
  data?: string;
  onabort?: () => void;
  onerror?: () => void;
  onload: (r: {
    finalUrl?: string;
    responseText: string;
    responseURL?: string;
    status: number;
  }) => void;
  ontimeout?: () => void;
  timeout?: number;
}) => void;

const { GM_xmlhttpRequest } = globalThis as { GM_xmlhttpRequest?: GmXhrFn };

export { GM_xmlhttpRequest };
