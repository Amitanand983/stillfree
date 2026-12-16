import type { APIRoute } from 'astro';
import { ogPaths, renderOg } from '../../lib/og';

export function getStaticPaths() {
  return ogPaths().map((p) => ({ params: { slug: p.slug }, props: { kind: p.kind, key: p.key } }));
}

export const GET: APIRoute = async ({ props }) => {
  const png = await renderOg(props.kind, props.key);
  return new Response(png, { headers: { 'Content-Type': 'image/png' } });
};
