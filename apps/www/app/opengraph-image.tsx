import { generateOGImage } from 'fumadocs-ui/og';
import { appName, siteDescription, siteHeading } from '@/lib/shared';

// The link preview of the site root and of /widgets. /docs/** pages have
// their own, from app/og/docs/[...slug]/route.tsx, with the same
// fumadocs-ui/og helper, so both card styles stay visually consistent.
export const revalidate = false;

export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default function Image() {
  return generateOGImage({
    title: siteHeading,
    description: siteDescription,
    site: appName,
    ...size,
  });
}
