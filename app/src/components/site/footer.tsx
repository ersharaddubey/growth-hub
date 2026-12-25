import { getSiteContext, uploadUrl } from "@/lib/site";
import { fillPlaceholders } from "@/lib/settings";
import { Logo } from "./logo";

export async function SiteFooter() {
  const { settings } = await getSiteContext();
  return (
    <footer className="mt-24 border-t border-line bg-surface">
      <div className="mx-auto flex max-w-7xl flex-col gap-8 px-4 py-10 sm:px-6 md:flex-row md:items-center md:justify-between">
        <div className="max-w-sm">
          <Logo siteName={settings.site_name} logo={uploadUrl(settings.logo)} logoDark={uploadUrl(settings.logo_dark)} />
          <p className="mt-3 text-sm leading-relaxed text-muted">{settings.footer_text}</p>
        </div>
        <p className="text-sm text-muted">{fillPlaceholders(settings.copyright_text, settings)}</p>
      </div>
    </footer>
  );
}
