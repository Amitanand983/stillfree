// RSS contains only checked historical and confirmed changes.
import type { APIRoute } from 'astro';
import { CHANGE_RECORDS } from '../lib/data';
import { rssFeed } from '../lib/change-feed';
export const GET: APIRoute = () => new Response(rssFeed(CHANGE_RECORDS), { headers: { 'Content-Type': 'application/rss+xml; charset=utf-8' } });
