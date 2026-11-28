import { createFileRoute } from "@tanstack/react-router";
import { LabelShieldApp } from '@/components/labelshield-app';

// The home route ships no og:image, so serve-time hosting can inject the
// project's social preview (explicit og:image or latest screenshot).
export const Route = createFileRoute("/")({
  head: () => ({ meta: [
    { title: 'LabelShield AI — Ingredient Forensics Scanner' },
    { name: 'description', content: 'Scan packaged food labels, decode hidden ingredient aliases, and check marketing claims against your dietary profile with LabelShield AI.' },
    { property: 'og:title', content: 'LabelShield AI — Know what’s in your food' },
    { property: 'og:description', content: 'Real AI ingredient analysis, dietary insights, transparency scores, and private food scan history.' },
    { property: 'og:type', content: 'website' },
    { name: 'twitter:card', content: 'summary_large_image' },
  ] }),
  component: Index,
});

// IMPORTANT: Replace this placeholder. See ./README.md for routing conventions.
function Index() {
  return <LabelShieldApp />;
}
