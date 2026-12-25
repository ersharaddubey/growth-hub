import { AnalyticsShowcase } from "@/components/site/landing/analytics-showcase";
import { CalendarShowcase } from "@/components/site/landing/calendar-showcase";
import { Features } from "@/components/site/landing/features";
import { Hero, ProofStrip } from "@/components/site/landing/hero";
import { HowItWorks } from "@/components/site/landing/how-it-works";
import { LandingStyles } from "@/components/site/landing/mock-kit";
import { Networks } from "@/components/site/landing/networks";
import { getT, localSetting } from "@/lib/i18n/server";
import { getSiteContext } from "@/lib/site";

export default async function HomePage() {
  const { settings, user, locale } = await getSiteContext();
  const t = await getT();
  const [heroTitle, heroSubtitle] = await Promise.all([
    localSetting(settings, "home_hero_title"),
    localSetting(settings, "home_hero_subtitle"),
  ]);
  const lc = locale.code;

  return (
    <>
      <LandingStyles />
      <Hero t={t} title={heroTitle} subtitle={heroSubtitle} signedIn={Boolean(user)} locale={lc} />
      {settings.show_stats_on_home ? <ProofStrip t={t} /> : null}
      <HowItWorks t={t} locale={lc} />
      <Features t={t} />
      <CalendarShowcase t={t} locale={lc} />
      <AnalyticsShowcase t={t} locale={lc} />
      <Networks t={t} site={settings.site_name} />
    </>
  );
}
