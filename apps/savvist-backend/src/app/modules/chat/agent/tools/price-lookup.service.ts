import { Injectable, Logger } from '@nestjs/common';
import { ProductSearchService } from './product-search.service';
import { ToolEnvelope, wrapEnvelope, errorEnvelope } from './tool-envelope';

export interface PriceLookupResult {
  item: string;
  currency: string;
  min: number;
  max: number;
  median: number;
  offerCount: number;
  sources: { title: string; url: string; retailer?: string; seenAt?: string }[];
  priceBasis: 'structured' | 'mixed' | 'grounded_text';
  checkedAt: string;
}

@Injectable()
export class PriceLookupService {
  private readonly logger = new Logger(PriceLookupService.name);

  constructor(private readonly productSearchService: ProductSearchService) {}

  async priceLookup(
    item: string,
    opts?: { condition?: 'new' | 'used' | 'refurbished'; region?: string },
  ): Promise<ToolEnvelope<PriceLookupResult>> {
    try {
      const searchResult = await this.productSearchService.findProducts(item, opts);
      if (searchResult.error || !searchResult.items || searchResult.items.length === 0) {
        return errorEnvelope(searchResult.error ?? 'No pricing found for item');
      }

      const validPrices: { value: number; currency: string; basis: string }[] = [];
      const sourcesMap = new Map<string, { title: string; url: string; retailer?: string; seenAt?: string }>();

      for (const prod of searchResult.items as any[]) {
        if (prod.price?.value && Number.isFinite(prod.price.value)) {
          const currency = prod.price.currency ?? 'PHP';
          const basis = prod.priceSource ?? 'grounded_text';
          validPrices.push({ value: prod.price.value, currency, basis });
          if (prod.url) {
            sourcesMap.set(prod.url, {
              title: prod.name ?? item,
              url: prod.url,
              retailer: prod.retailer,
              seenAt: new Date().toISOString().split('T')[0],
            });
          }
        }
      }

      for (const src of searchResult.sources ?? []) {
        if (src.url && !sourcesMap.has(src.url)) {
          sourcesMap.set(src.url, {
            title: src.title ?? item,
            url: src.url,
            seenAt: new Date().toISOString().split('T')[0],
          });
        }
      }

      if (validPrices.length === 0) {
        return errorEnvelope('No valid price values found in search results');
      }

      const values = validPrices.map((p) => p.value).sort((a, b) => a - b);
      const min = values[0];
      const max = values[values.length - 1];
      const midIdx = Math.floor(values.length / 2);
      const median = values.length % 2 === 0 ? (values[midIdx - 1] + values[midIdx]) / 2 : values[midIdx];

      const currencies = Array.from(new Set(validPrices.map((p) => p.currency)));
      const currency = currencies[0] ?? 'PHP';

      const bases = new Set(validPrices.map((p) => p.basis));
      let priceBasis: 'structured' | 'mixed' | 'grounded_text' = 'grounded_text';
      if (bases.has('structured') && bases.has('grounded_text')) {
        priceBasis = 'mixed';
      } else if (bases.has('structured')) {
        priceBasis = 'structured';
      }

      const result: PriceLookupResult = {
        item,
        currency,
        min,
        max,
        median,
        offerCount: validPrices.length,
        sources: Array.from(sourcesMap.values()).slice(0, 3),
        priceBasis,
        checkedAt: new Date().toISOString().split('T')[0],
      };

      return wrapEnvelope(result);
    } catch (err: any) {
      return errorEnvelope(err?.message ?? String(err));
    }
  }
}
