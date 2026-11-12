// The public home page — tells the story top to bottom (docs/marketing/STORY-AND-SEO.md):
// hero → live numbers → the five-scene story → features → use cases → pricing → FAQ → final call.
import { useEffect } from 'react';
import { SiteShell } from '../marketing/parts';
import { Features, FinalCta, Hero, Numbers, UseCases, WhatIs, WorksWith } from '../marketing/sections';
import Story from '../marketing/Story';
import MapProduct from '../marketing/MapProduct';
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
      <Numbers />
      <WhatIs />
      <Story />
      <Features />
      <UseCases />
      <MapProduct />
      <PricingSection data={plans} />
      <FaqSection />
      <FinalCta />
    </SiteShell>
  );
}
