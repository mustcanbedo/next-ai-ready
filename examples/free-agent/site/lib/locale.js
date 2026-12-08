export const locales = {
  en: { lang: "en", prefix: "", name: "English", siteName: "Next AI Ready Agent Check" },
  zh: { lang: "zh-Hans", prefix: "/zh", name: "简体中文", siteName: "Next AI Ready · 网页检测" },
};

export function localizedPath(path, locale) {
  const { prefix } = locales[locale];
  return prefix ? prefix + (path === "/" ? "" : path) : path;
}

export function alternatesFor(path, locale) {
  return {
    canonical: localizedPath(path, locale),
    languages: {
      en: localizedPath(path, "en"),
      "zh-Hans": localizedPath(path, "zh"),
      "x-default": localizedPath(path, "en"),
    },
  };
}
