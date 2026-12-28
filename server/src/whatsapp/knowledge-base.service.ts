import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import * as fs from 'node:fs';
import * as path from 'node:path';

export interface KnowledgeBaseSummary {
  loaded: boolean;
  source: string;
  scrapedAt: string | null;
  projectCount: number;
  detailedProjectCount: number;
  onSaleCount: number;
  soldOutCount: number;
  faqCount: number;
  officeCount: number;
  blogCount: number;
  communities: Record<string, number>;
  markdownChars: number;
}

interface RawKnowledgeJson {
  source?: string;
  scrapedAt?: string;
  counts?: {
    projects?: number;
    detailedProjects?: number;
    onSale?: number;
    soldOut?: number;
    faqs?: number;
    offices?: number;
    blogs?: number;
  };
  communities?: Record<string, number>;
}

const API_BASE = 'https://api.dpremiumhomes.com/api';
const SITE_BASE = 'https://www.dpremiumhomes.com';

const VERIFIED_OFFICES = [
  {
    title: 'Corporate Office (Gulshan-2)',
    address:
      'Land View Commercial Center, 9th Floor, 28 Gulshan North C/A, Gulshan Circle-2, Dhaka-1212',
    phone: '+8801958253300',
    email: 'info@dpremiumhomes.com',
  },
  {
    title: 'Ashulia Site Office',
    address: '1st & 2nd Floor, Tokyo Plaza, Ashulia Model Town, Khagan Bazar, Dhaka',
    phone: '+8801958253301',
    email: 'info@dpremiumhomes.com',
  },
  {
    title: 'Ati Society (Site Office 2)',
    address:
      'House 04 (Upazila Settlement Office Building), 2nd Floor, Avenue Road-1, Ati Model Society, Dhaka',
    phone: '+8801958253302',
    email: 'info@dpremiumhomes.com',
  },
  {
    title: 'Zonal Office (Shyamoli / Shishumela)',
    address:
      '23/2, SEL HUQ Skypark, 4th Floor, Opposite of Wonderland (Shishumela), Dhaka',
    phone: '+8801799673358',
    email: 'info@dpremiumhomes.com',
  },
];

const VERIFIED_CONCERNS = [
  {
    category: 'Real Estate & Development',
    items: [
      'The Premium Royal City',
      'The Premium Smart City',
      'The Premium Studio Suite',
      'The Premium Construction & Development',
    ],
  },
  {
    category: 'Lifestyle, Hospitality & Food',
    items: [
      'D Cafe',
      'D Cafe Catering',
      'Blue River Island Resort & Tourism',
      "The Nature (Cox's Bazar)",
    ],
  },
  {
    category: 'Business, Services & Technology',
    items: [
      'D Smart Logistics',
      'D Smart Uniform Solution (dsmartuniforms.com)',
      'D Smart Collection',
      'Dvalley Co-working (dvalleybd.com)',
      'The Premium IT Solution',
    ],
  },
  {
    category: 'Design, Media & New Ventures',
    items: [
      'The Premium Design & Consultancy (dpremiumdesign.com)',
      'The Premium Sports Arena',
      'আসল ঠিকানা',
      "d'alo (dalobd.com)",
    ],
  },
];

function stripHtml(input: unknown): string {
  return String(input || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function summarizeUnits(p: any, detail: any): string {
  // Prefer detailed `units` array from /api/projects/:slug (carries exact unit names, sqft, beds, baths, balconies)
  const detailUnits = Array.isArray(detail?.units) ? detail.units : [];
  if (detailUnits.length > 0) {
    const formatted: string[] = [];
    const seen = new Set<string>();
    for (const u of detailUnits) {
      const name = stripHtml(u?.unit_name || u?.name || '');
      const sqft = u?.sqft ? `${u.sqft} sqft` : stripHtml(u?.size || '');
      const beds = u?.bedrooms || u?.bedrooms_count ? `${u.bedrooms || u.bedrooms_count} Bed` : '';
      const baths =
        u?.bathrooms || u?.bathrooms_count ? `${u.bathrooms || u.bathrooms_count} Bath` : '';
      const balc =
        u?.balcony || u?.balcony_count ? `${u.balcony || u.balcony_count} Balcony` : '';
      const spec = [sqft, beds, baths, balc].filter(Boolean).join(', ');
      const entry = name && spec ? `${name}: ${spec}` : name || spec;
      if (entry && !seen.has(entry)) {
        seen.add(entry);
        formatted.push(entry);
      }
    }
    if (formatted.length > 0) return formatted.join(' ; ');
  }

  const typical = p?.floor_wise_unit_meta?.typical_floor;
  if (Array.isArray(typical) && typical.length > 0) {
    const uniq = new Set<string>();
    for (const u of typical) {
      const name = stripHtml(u?.unit_name || '');
      const sqft = u?.sqft ? `${u.sqft} sqft` : '';
      const beds = u?.bedrooms ? `${u.bedrooms} Bed` : '';
      const baths = u?.bathrooms ? `${u.bathrooms} Bath` : '';
      const balc = u?.balcony ? `${u.balcony} Balcony` : '';
      const spec = [sqft, beds, baths, balc].filter(Boolean).join(', ');
      const entry = name && spec ? `${name}: ${spec}` : spec;
      if (entry) uniq.add(entry);
    }
    if (uniq.size > 0) return [...uniq].join(' ; ');
  }

  return [p?.size, p?.suite_sizes, p?.beds ? `${p.beds} Bed` : '']
    .map((v) => String(v || '').trim())
    .filter(Boolean)
    .join(' · ');
}

function summarizeSpecs(detail: any): string {
  const specs = Array.isArray(detail?.specifications) ? detail.specifications : [];
  if (!specs.length) return '';
  return specs
    .map((s: any) => {
      const label = stripHtml(s?.label);
      const value = stripHtml(s?.value);
      return label && value ? `${label}: ${value}` : '';
    })
    .filter(Boolean)
    .join(' | ');
}

function summarizeAmenities(p: any, detail: any): string {
  const items: string[] = [];
  const add = (label: string) => {
    const clean = stripHtml(label);
    if (clean && !items.some((x) => x.toLowerCase() === clean.toLowerCase())) {
      items.push(clean);
    }
  };

  if (Array.isArray(detail?.amenities)) {
    for (const a of detail.amenities) {
      if (a?.name) add(a.name);
    }
  }
  if (Array.isArray(detail?.nearby_places)) {
    for (const np of detail.nearby_places) {
      if (typeof np === 'string') add(np);
      else if (np?.name) add(np.name);
    }
  }
  if (Array.isArray(p?.nearby_locations)) {
    for (const nl of p.nearby_locations) {
      if (typeof nl === 'string') add(nl);
      else if (nl?.name) add(nl.name);
    }
  }
  if (p?.passenger_lift) add(`Passenger Lift (${p.passenger_lift})`);
  if (p?.cargo_lift) add(`Cargo Lift (${p.cargo_lift})`);
  if (p?.car_parking) add('Car Parking');
  if (p?.swimming_pool) add('Swimming Pool');
  if (p?.rooftop_gardening) add('Rooftop Garden');
  if (p?.convention) add('Convention Hall');
  if (p?.electricity_backup) add('100% Electricity Backup');

  return items.join(', ');
}

function formatProjectMarkdown(p: any, detail: any): string {
  const units = summarizeUnits(p, detail);
  const specs = summarizeSpecs(detail);
  const amenities = summarizeAmenities(p, detail);
  const status = p.project_sale_status || detail?.project_sale_status || p.status || 'On Sale';

  const parts: string[] = [];
  if (specs) {
    parts.push(specs);
  } else {
    if (p.building_type) parts.push(`Building: ${String(p.building_type).trim()}`);
    if (p.plot_size) parts.push(`Land Area: ${p.plot_size} Katha`);
    if (p.total_share) parts.push(`Total Shares: ${p.total_share}`);
  }

  if (p.price_range || detail?.price_range || p.starting_price) {
    parts.push(`Price Range: ${p.price_range || detail?.price_range || p.starting_price}`);
  }
  if (units) parts.push(`Units: ${units}`);
  if (p.unit_per_floor) parts.push(`Units/Floor: ${p.unit_per_floor}`);
  if (p.front_road) parts.push(`Front Road: ${stripHtml(p.front_road)}`);
  if (p.building_face) parts.push(`Facing: ${stripHtml(p.building_face)}`);

  const addrBits = [
    p.block_no ? `Block ${stripHtml(p.block_no)}` : '',
    p.plot_no ? `Plot ${stripHtml(p.plot_no)}` : '',
  ].filter(Boolean);
  if (addrBits.length) parts.push(`Plot/Block: ${addrBits.join(', ')}`);

  const mapLoc = stripHtml(p.project_map_location || detail?.project_map_location || '');
  if (mapLoc && !mapLoc.startsWith('http')) {
    parts.push(`Location: ${mapLoc}`);
  }

  const handover = stripHtml(
    detail?.handover ||
      p.handover ||
      detail?.expected_handover_date ||
      p.expected_handover_date ||
      p.handover_date ||
      '',
  );
  if (handover) parts.push(`Handover: ${handover}`);

  if (p.under_construction === 1) parts.push('Status: Under Construction');
  if (amenities) parts.push(`Amenities & Nearby: ${amenities}`);
  if (p.slug) parts.push(`Page: ${SITE_BASE}/projects/${p.slug}`);

  const desc = stripHtml(detail?.description || p.description || '');
  if (desc) parts.push(`Overview: ${desc}`);

  return `- **${stripHtml(p.name)}** [${status}]: ${parts.join(' | ')}`;
}

async function fetchJsonSafe(url: string): Promise<any | null> {
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; PremiumHomesKB/1.0)',
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

async function mapWithConcurrency<T, R>(
  items: T[],
  limit: number,
  worker: (item: T) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let cursor = 0;

  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (cursor < items.length) {
      const idx = cursor++;
      results[idx] = await worker(items[idx]);
    }
  });

  await Promise.all(runners);
  return results;
}

@Injectable()
export class KnowledgeBaseService implements OnModuleInit {
  private readonly logger = new Logger(KnowledgeBaseService.name);
  private readonly dataDir: string;
  private readonly mdPath: string;
  private readonly jsonPath: string;

  private markdownCache = '';
  private summaryCache: KnowledgeBaseSummary = {
    loaded: false,
    source: 'https://dpremiumhomes.com',
    scrapedAt: null,
    projectCount: 0,
    detailedProjectCount: 0,
    onSaleCount: 0,
    soldOutCount: 0,
    faqCount: 0,
    officeCount: VERIFIED_OFFICES.length,
    blogCount: 0,
    communities: {},
    markdownChars: 0,
  };

  constructor() {
    this.dataDir = path.resolve(__dirname, '../../data/knowledge');
    this.mdPath = path.join(this.dataDir, 'dpremiumhomes-kb.md');
    this.jsonPath = path.join(this.dataDir, 'dpremiumhomes-kb.json');
  }

  onModuleInit() {
    this.loadFromDisk();
  }

  loadFromDisk(): KnowledgeBaseSummary {
    try {
      if (fs.existsSync(this.mdPath)) {
        this.markdownCache = fs.readFileSync(this.mdPath, 'utf8').trim();
      } else {
        this.markdownCache = '';
      }

      let meta: RawKnowledgeJson = {};
      if (fs.existsSync(this.jsonPath)) {
        meta = JSON.parse(fs.readFileSync(this.jsonPath, 'utf8'));
      }

      this.summaryCache = {
        loaded: this.markdownCache.length > 0,
        source: meta.source || 'https://dpremiumhomes.com',
        scrapedAt: meta.scrapedAt || null,
        projectCount: meta.counts?.projects ?? 0,
        detailedProjectCount: meta.counts?.detailedProjects ?? meta.counts?.projects ?? 0,
        onSaleCount: meta.counts?.onSale ?? 0,
        soldOutCount: meta.counts?.soldOut ?? 0,
        faqCount: meta.counts?.faqs ?? 0,
        officeCount: meta.counts?.offices ?? VERIFIED_OFFICES.length,
        blogCount: meta.counts?.blogs ?? 0,
        communities: meta.communities || {},
        markdownChars: this.markdownCache.length,
      };

      if (this.summaryCache.loaded) {
        this.logger.log(
          `[kb] Loaded knowledge base (${this.summaryCache.projectCount} projects, ${this.summaryCache.detailedProjectCount} full detail pages, ${this.summaryCache.onSaleCount} on sale, ${this.summaryCache.faqCount} FAQs, ${this.summaryCache.markdownChars} chars)`,
        );
      }
    } catch (err) {
      this.logger.warn(
        `[kb] Failed to load knowledge base from disk: ${(err as Error).message}`,
      );
    }
    return this.summaryCache;
  }

  getKnowledgeMarkdown(): string {
    return this.markdownCache;
  }

  getSummary(): KnowledgeBaseSummary {
    return { ...this.summaryCache };
  }

  /**
   * Scrapes live public data from https://api.dpremiumhomes.com/api/* including EVERY
   * individual project detail page (/api/projects/:slug) and rebuilds both
   * dpremiumhomes-kb.json and dpremiumhomes-kb.md on disk + refreshes memory cache.
   */
  async syncFromWebsite(): Promise<KnowledgeBaseSummary> {
    this.logger.log('[kb] Syncing full website + all project detail pages from dpremiumhomes.com...');

    const [projectsRes, aboutRes, faqsRes, blogsRes, reviewsRes, promoRes] =
      await Promise.all([
        fetchJsonSafe(`${API_BASE}/projects`),
        fetchJsonSafe(`${API_BASE}/about-settings`),
        fetchJsonSafe(`${API_BASE}/faqs`),
        fetchJsonSafe(`${API_BASE}/blogs`),
        fetchJsonSafe(`${API_BASE}/reviews`),
        fetchJsonSafe(`${API_BASE}/promotion-banners?route=/`),
      ]);

    const rawProjects: any[] = (
      Array.isArray(projectsRes)
        ? projectsRes
        : projectsRes?.projects || projectsRes?.data || []
    ).filter((p: any) => p && Number(p.id) !== 13);

    const priorityIds = [55, 61, 62, 66];
    rawProjects.sort((a, b) => {
      const ia = priorityIds.indexOf(Number(a.id));
      const ib = priorityIds.indexOf(Number(b.id));
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return Number(b.id) - Number(a.id);
    });

    // Fetch EVERY individual project detail page (/api/projects/:slug) in parallel batches of 8
    let detailedProjectCount = 0;
    const enrichedProjects = await mapWithConcurrency(rawProjects, 8, async (p) => {
      let detail: any = null;
      if (p.slug) {
        const res = await fetchJsonSafe(`${API_BASE}/projects/${encodeURIComponent(p.slug)}`);
        detail = res?.project || res?.data || null;
        if (detail) detailedProjectCount++;
      }
      return { raw: p, detail };
    });

    const onSale: Array<{ raw: any; detail: any }> = [];
    const soldOut: Array<{ raw: any; detail: any }> = [];
    const communities: Record<string, number> = {};

    for (const item of enrichedProjects) {
      const p = item.raw;
      const comm = String(p?.community?.name || p?.location?.name || 'Other').trim();
      communities[comm] = (communities[comm] || 0) + 1;
      const saleStatus = String(p?.project_sale_status || p?.status || '').toLowerCase();
      if (saleStatus.includes('sold')) {
        soldOut.push(item);
      } else {
        onSale.push(item);
      }
    }

    const faqGroups: Record<string, Array<{ question: string; answer: string }>> =
      faqsRes?.faqs && typeof faqsRes.faqs === 'object' ? faqsRes.faqs : {};
    const allFaqs = Object.entries(faqGroups).flatMap(([category, items]) =>
      (Array.isArray(items) ? items : []).map((f) => ({
        category,
        question: stripHtml(f.question),
        answer: stripHtml(f.answer),
      })),
    );

    const rawBlogs: any[] = Array.isArray(blogsRes)
      ? blogsRes
      : blogsRes?.blogs || blogsRes?.data || [];

    const rawReviews: any[] = Array.isArray(reviewsRes)
      ? reviewsRes
      : reviewsRes?.reviews || reviewsRes?.data || [];

    const activePromos: any[] = (
      Array.isArray(promoRes?.banners) ? promoRes.banners : []
    ).filter((b: any) => b?.is_active);

    const aboutStats = aboutRes?.settings || {};
    const scrapedAt = new Date().toISOString();

    // Build complete voice-optimized Markdown Knowledge Base covering ALL 59 projects
    const lines: string[] = [];
    lines.push('# The Premium Homes Ltd. — Official Verified Knowledge Base');
    lines.push(
      `Source: https://dpremiumhomes.com (Synced: ${scrapedAt.slice(0, 10)} · ${rawProjects.length} Projects · ${detailedProjectCount} Full Detail Pages)`,
    );
    lines.push('');

    lines.push('## 1. Company Overview & Trust Metrics');
    lines.push('- Company: The Premium Homes Ltd. (REHAB Member, Membership No: 1829/2026)');
    lines.push(
      `- Track Record: ${aboutStats.stats_clients || '2,500+'} happy clients, ${aboutStats.stats_rating || '4.9/5'} rating, ${aboutStats.stats_satisfaction || '99%'} client satisfaction, ${rawProjects.length} total projects (${onSale.length} currently On Sale, ${soldOut.length} Sold Out).`,
    );
    lines.push(
      '- Milestones: Founded 2023 -> 2024 Smart City Initiative (Ashulia Model Town) -> 2025 40+ Ongoing Projects -> 2026 52+ Ongoing Projects.',
    );
    lines.push(
      '- Core Values: Trust & Transparency, Quality Excellence, Customer First, Innovation & Growth, Transparent pricing with no hidden fees, dedicated post-sale support, virtual tours, and Android mobile app ("The Premium Homes" on Google Play).',
    );
    lines.push('- Website: https://www.dpremiumhomes.com | Email: info@dpremiumhomes.com');
    lines.push(
      '- Social: Facebook (facebook.com/thepremiumhomesltd), LinkedIn (linkedin.com/company/thepremiumhomes), YouTube (@ThePremiumHomesLTD), Instagram (@thepremiumhomes.ltd).',
    );
    if (activePromos.length > 0) {
      lines.push(
        `- Active Campaign/Promotion: ${activePromos.map((b) => stripHtml(b.title)).filter(Boolean).join(', ')}`,
      );
    }
    lines.push('');

    lines.push('## 2. Offices & Contact Hotlines');
    for (const o of VERIFIED_OFFICES) {
      lines.push(`- **${o.title}:** ${o.address} | Phone: ${o.phone} | Email: ${o.email}`);
    }
    lines.push('');

    lines.push('## 3. Business Ecosystem (Sister Concerns)');
    for (const c of VERIFIED_CONCERNS) {
      lines.push(`- **${c.category}:** ${c.items.join(', ')}`);
    }
    lines.push('');

    lines.push(`## 4. Available Projects (ON SALE — ${onSale.length} Projects — Full Details)`);
    lines.push(
      'Recommend these On Sale projects whenever callers ask for available flats, studios, commercial spaces, or shares. Share accurate sizes, bedrooms, balconies, building heights, land area (Katha), price ranges, handover dates, amenities, and nearby landmarks.',
    );

    const onSaleByComm = new Map<string, Array<{ raw: any; detail: any }>>();
    for (const item of onSale) {
      const comm = String(item.raw?.community?.name || item.raw?.location?.name || 'Other').trim();
      const list = onSaleByComm.get(comm) || [];
      list.push(item);
      onSaleByComm.set(comm, list);
    }

    for (const [comm, list] of onSaleByComm.entries()) {
      lines.push('');
      lines.push(`### ${comm} (${list.length} On Sale)`);
      for (const { raw, detail } of list) {
        lines.push(formatProjectMarkdown(raw, detail));
      }
    }
    lines.push('');

    lines.push(`## 5. Sold Out Projects (${soldOut.length} Projects — Complete Archive)`);
    lines.push(
      'If a caller asks specifically about any Sold Out project below, you CAN share its accurate details (location, building height, flat sizes, amenities, overview) AND clearly inform them it is already Sold Out while recommending an available On Sale project in the same area.',
    );

    const soldOutByComm = new Map<string, Array<{ raw: any; detail: any }>>();
    for (const item of soldOut) {
      const comm = String(item.raw?.community?.name || item.raw?.location?.name || 'Other').trim();
      const list = soldOutByComm.get(comm) || [];
      list.push(item);
      soldOutByComm.set(comm, list);
    }

    for (const [comm, list] of soldOutByComm.entries()) {
      lines.push('');
      lines.push(`### ${comm} (${list.length} Sold Out)`);
      for (const { raw, detail } of list) {
        lines.push(formatProjectMarkdown(raw, detail));
      }
    }
    lines.push('');

    if (allFaqs.length > 0) {
      lines.push('## 6. Official Frequently Asked Questions (FAQs)');
      for (const f of allFaqs) {
        lines.push(`- **Q (${f.category}):** ${f.question}`);
        lines.push(`  **A:** ${f.answer}`);
      }
      lines.push('');
    }

    if (rawReviews.length > 0) {
      lines.push('## 7. Verified Client Testimonials');
      for (const r of rawReviews.slice(0, 6)) {
        const who =
          r.name && r.name !== '-'
            ? `${r.name} (${r.role || 'Client'})`
            : r.role || 'Verified Client';
        const proj = r.project ? ` on ${r.project}` : '';
        const text = stripHtml(r.review);
        if (text) lines.push(`- ${who}${proj}: "${text}"`);
      }
      lines.push('');
    }

    if (rawBlogs.length > 0) {
      lines.push('## 8. Real Estate Advisory Topics Covered on Website');
      for (const b of rawBlogs.slice(0, 12)) {
        const title = stripHtml(b.title || b.name);
        if (title) lines.push(`- ${title}`);
      }
      lines.push('');
    }

    const markdown = lines.join('\n').trim() + '\n';

    fs.mkdirSync(this.dataDir, { recursive: true });
    fs.writeFileSync(this.mdPath, markdown, 'utf8');
    fs.writeFileSync(
      this.jsonPath,
      JSON.stringify(
        {
          source: 'https://dpremiumhomes.com',
          scrapedAt,
          counts: {
            projects: rawProjects.length,
            detailedProjects: detailedProjectCount,
            onSale: onSale.length,
            soldOut: soldOut.length,
            faqs: allFaqs.length,
            offices: VERIFIED_OFFICES.length,
            blogs: rawBlogs.length,
          },
          communities,
          offices: VERIFIED_OFFICES,
          concerns: VERIFIED_CONCERNS,
          aboutStats,
          faqs: allFaqs,
          projects: enrichedProjects.map(({ raw: p, detail }) => ({
            id: p.id,
            name: stripHtml(p.name),
            slug: p.slug,
            url: p.slug ? `${SITE_BASE}/projects/${p.slug}` : null,
            community: p?.community?.name || null,
            location: p?.location?.name || p?.project_map_location || null,
            saleStatus: p.project_sale_status || detail?.project_sale_status || p.status || null,
            buildingType: p.building_type || null,
            specifications: detail?.specifications || [],
            priceRange: p.price_range || detail?.price_range || p.starting_price || null,
            units: summarizeUnits(p, detail),
            unitList: Array.isArray(detail?.units) ? detail.units : [],
            plotSize: p.plot_size || null,
            frontRoad: p.front_road || null,
            facing: p.building_face || null,
            blockNo: p.block_no || null,
            plotNo: p.plot_no || null,
            totalShare: p.total_share || null,
            unitPerFloor: p.unit_per_floor || null,
            handover:
              detail?.handover ||
              p.handover ||
              detail?.expected_handover_date ||
              p.expected_handover_date ||
              p.handover_date ||
              null,
            amenities: summarizeAmenities(p, detail),
            description: stripHtml(detail?.description || p.description || ''),
            brochureLink: p.brochure_link || detail?.brochure_link || null,
          })),
        },
        null,
        2,
      ),
      'utf8',
    );

    return this.loadFromDisk();
  }
}
