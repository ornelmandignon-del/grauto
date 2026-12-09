import { Vehicle } from '../types';

/**
 * Escapes special XML characters to prevent malformed XML markup
 */
function escapeXml(unsafe: string): string {
  return unsafe.replace(/[<>&'"]/g, (c) => {
    switch (c) {
      case '<':
        return '&lt;';
      case '>':
        return '&gt;';
      case '&':
        return '&amp;';
      case "'":
        return '&apos;';
      case '"':
        return '&quot;';
      default:
        return c;
    }
  });
}

/**
 * Dynamically generates standard XML Sitemap for SEO optimization
 * including static site pages and active vehicle catalog entries.
 */
export function generateSitemapXml(vehicles: Vehicle[], hostUrl: string = 'https://autoprestige.fr'): string {
  const normalizedHost = hostUrl.endsWith('/') ? hostUrl.slice(0, -1) : hostUrl;
  const currentDate = new Date().toISOString().split('T')[0];

  const staticPages = [
    { url: `${normalizedHost}/`, priority: '1.0', changefreq: 'daily' },
    { url: `${normalizedHost}/catalog`, priority: '0.9', changefreq: 'daily' },
    { url: `${normalizedHost}/dashboard`, priority: '0.6', changefreq: 'weekly' },
  ];

  const vehicleEntries = vehicles.map((v) => {
    // Format creation or last modified date
    let lastMod = currentDate;
    if (v.createdAt) {
      try {
        lastMod = new Date(v.createdAt).toISOString().split('T')[0];
      } catch (e) {
        lastMod = currentDate;
      }
    }

    const vehicleUrl = `${normalizedHost}/vehicle/${v.id}`;
    return ` <url>
 <loc>${escapeXml(vehicleUrl)}</loc>
 <lastmod>${lastMod}</lastmod>
 <changefreq>daily</changefreq>
 <priority>0.8</priority>
 </url>`;
  });

  const staticEntries = staticPages.map(
    (p) => ` <url>
 <loc>${escapeXml(p.url)}</loc>
 <lastmod>${currentDate}</lastmod>
 <changefreq>${p.changefreq}</changefreq>
 <priority>${p.priority}</priority>
 </url>`,
  );

  return `<?xml version="1.0 encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${staticEntries.join('\n')}
${vehicleEntries.join('\n')}
</urlset>`;
}
