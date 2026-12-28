/** Plain http only to this machine: elsewhere the service's key would travel in clear text. */
const LOOPBACK = /^(localhost|127(\.\d{1,3}){3}|\[::1\])$/i;

/**
 * Why the import service can't be called at this address, or null: https, or http to this machine. Mirrors
 * `addressRefusal` in the Strapi repo's `src/utils/invoice/import-service.js`.
 */
export function addressRefusal(url: string): string | null {
  let address: URL;
  try {
    address = new URL(url);
  } catch {
    return 'Die Adresse ist ungültig.';
  }
  if (address.protocol === 'https:') return null;
  if (address.protocol === 'http:' && LOOPBACK.test(address.hostname)) return null;
  return 'Die Adresse muss mit https:// beginnen (http:// nur für localhost).';
}
