// The browser driver. The copy that ships in server/vendor comes first, so nobody has to run npm. It is found the same way from src and dist, so this file must stay directly in src.
export const driver = () => import(new URL('../vendor/playwright-core/index.mjs', import.meta.url).href).catch(() => import('playwright-core'));
