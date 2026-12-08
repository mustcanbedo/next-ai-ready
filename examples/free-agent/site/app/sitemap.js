import { agentPublicPaths } from "../lib/agent-routes.js";
import { alternatesFor, locales } from "../lib/locale.js";
import { siteUrl } from "../lib/site.js";

export const dynamic = "force-static";

export default function sitemap() {
  return Object.keys(locales).flatMap(locale => agentPublicPaths.map(path => {
    const { canonical, languages } = alternatesFor(path, locale);
    return {
      url: siteUrl + canonical,
      alternates: { languages: Object.fromEntries(
        Object.entries(languages).map(([language, route]) => [language, siteUrl + route]),
      ) },
    };
  }));
}
