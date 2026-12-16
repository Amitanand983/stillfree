import { ENTRIES, CATEGORIES } from './data';
import { planSeo } from './seo-plan';
export type { SeoPage } from './seo-plan';

const plan = planSeo(ENTRIES, CATEGORIES, new Date().toISOString().slice(0, 10));
export const SEO_PAGES = plan.pages;
console.info(`[seo] ${plan.pages.length} pages, ${plan.skipped.length} skipped`);
for (const reason of new Set(plan.skipped.map(item => item.reason))) {
  const paths = plan.skipped.filter(item => item.reason === reason).map(item => item.path);
  console.info(`[seo] ${reason}: ${paths.join(', ')}`);
}
