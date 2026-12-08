// The public home page — tells the story top to bottom (docs/marketing/STORY-AND-SEO.md):
// hero + video → tools marquee + live numbers → the five-scene story → features → old way vs now → use cases →
// why trust it (real numbers) → pricing → BD map → "In short" + FAQ → final call.
import { useEffect } from 'react';
import { SiteShell } from '../marketing/parts';
import { Hero, InShort } from '../marketing/sections';
import { Compare, FeatureBento, FinalCta, Trust, UseCaseCards, WorksWith } from '../marketing/home';
import Story from '../marketing/Story';
import { LiveMapPromo, WorldMap } from '../marketing/WorldMap';
import { FaqSection, PricingSection, usePlans } from '../marketing/Pricing';

export default function Landing() {
  const plans = usePlans();
  // a link like /#pricing or /#faq: scroll there once the page is drawn
  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (id) setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' }), 120);
  }, []);
  return (
    <SiteShell>
      <Hero />
      <WorksWith />
      <WorldMap />
      <LiveMapPromo />
      <Story />
      <FeatureBento />
      <Compare />
      <UseCaseCards />
      <Trust />
      <PricingSection data={plans} />
      <FaqSection intro={<InShort />} />
      <FinalCta />
    </SiteShell>
  );
}
