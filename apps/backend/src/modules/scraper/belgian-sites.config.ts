/**
 * Belgian Real Estate Sites Configuration
 *
 * Whitelist configuration for BrightData zone "immostory"
 *
 * These domains should be added to the BrightData zone whitelist:
 * https://brightdata.com/cp/zones/immostory/whitelist
 */

export const BELGIAN_REAL_ESTATE_SITES = {
  /**
   * Primary Belgian real estate portals
   */
  primary: [
    'immoweb.be',
    'zimmo.be',
    'immoscoop.be',
  ],

  /**
   * Secondary Belgian real estate sites
   */
  secondary: [
    'heylenvastgoed.be',
    'era.be',
    'immovlan.be',
    'hillewaere-vastgoed.be',
    'swevers.be',
  ],

  /**
   * Agency sites
   */
  agencies: [
    'berthold.be',
    'immoberthold.be',
    'corda-immo.be',
    'landino.be',
  ],

  /**
   * All supported domains (union of all categories)
   */
  all: [
    'immoweb.be',
    'immoweb.com',
    'www.immoweb.be',
    'zimmo.be',
    'www.zimmo.be',
    'immoscoop.be',
    'www.immoscoop.be',
    'heylenvastgoed.be',
    'www.heylenvastgoed.be',
    'era.be',
    'www.era.be',
    'immovlan.be',
    'www.immovlan.be',
    'hillewaere-vastgoed.be',
    'www.hillewaere-vastgoed.be',
    'swevers.be',
    'www.swevers.be',
  ],
} as const;

/**
 * Get all domains for whitelist configuration
 */
export function getWhitelistDomains(): string[] {
  return [...BELGIAN_REAL_ESTATE_SITES.all];
}

/**
 * Check if a URL is from a supported Belgian real estate site
 */
export function isBelgianRealEstateSite(url: string): boolean {
  try {
    const hostname = new URL(url).hostname.toLowerCase();
    return getWhitelistDomains().some(domain =>
      hostname === domain || hostname.endsWith(`.${domain}`)
    );
  } catch {
    return false;
  }
}

/**
 * Get site category from URL
 */
export function getSiteCategory(url: string): string | null {
  try {
    const hostname = new URL(url).hostname.toLowerCase();

    if (hostname.includes('immoweb')) return 'immoweb';
    if (hostname.includes('zimmo')) return 'zimmo';
    if (hostname.includes('immoscoop')) return 'immoscoop';
    if (hostname.includes('heylen')) return 'heylen';
    if (hostname.includes('era')) return 'era';
    if (hostname.includes('immovlan')) return 'immovlan';
    if (hostname.includes('hillewaere')) return 'hillewaere';
    if (hostname.includes('swevers')) return 'swevers';

    return null;
  } catch {
    return null;
  }
}
