import { createFileRoute } from "@tanstack/react-router";
import { LabelShieldApp } from '@/components/labelshield-app';

// The home route ships no og:image, so serve-time hosting can inject the
// project's social preview (explicit og:image or latest screenshot).
export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: 'LabelShield AI — Food & Skincare Ingredient Forensics' },
      {
        name: 'description',
        content:
          'Scan packaged food and skincare labels, decode hidden chemical aliases, and check marketing claims against your health & skin profile with LabelShield AI.',
      },
      { property: 'og:title', content: 'LabelShield AI — Know what’s in your food & skincare' },
      {
        property: 'og:description',
        content:
          'Real-time AI ingredient forensics, health & skin profile insights, transparency scores, and scan history.',
      },
      { property: 'og:type', content: 'website' },
      { name: 'twitter:card', content: 'summary_large_image' },
    ],
  }),
  component: Index,
});

function Index() {
  return <LabelShieldApp />;
}