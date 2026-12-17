type PageSeo = {
  title: string;
  description: string;
  path: string;
  noindex?: boolean;
  image?: string;
  ogType?: "website" | "product";
};

const defaultImage = "./assets/photo-1509440159596-0249088772ff.webp";
const publicSiteUrl = (import.meta.env.VITE_PUBLIC_SITE_URL || "").replace(/\/+$/, "");

function absoluteImageUrl(source: string) {
  try {
    return new URL(source, publicSiteUrl || document.baseURI).toString();
  } catch {
    return source;
  }
}

function setMeta(selector: string, attribute: "name" | "property", key: string, content: string) {
  let element = document.head.querySelector<HTMLMetaElement>(selector);
  if (!element) {
    element = document.createElement("meta");
    element.setAttribute(attribute, key);
    document.head.append(element);
  }
  element.content = content;
}

function setPageJsonLd(value: Record<string, unknown> | null) {
  const scriptId = "route-structured-data";
  let script = document.getElementById(scriptId) as HTMLScriptElement | null;
  if (!value) {
    script?.remove();
    return;
  }
  if (!script) {
    script = document.createElement("script");
    script.id = scriptId;
    script.type = "application/ld+json";
    document.head.append(script);
  }
  script.textContent = JSON.stringify(value);
}

export function applyPageSeo(page: PageSeo) {
  const path = page.path.startsWith("/") ? page.path : `/${page.path}`;
  const image = absoluteImageUrl(page.image || defaultImage);
  document.title = page.title;
  document.documentElement.lang = "ru";
  setMeta('meta[name="description"]', "name", "description", page.description);
  setMeta('meta[name="robots"]', "name", "robots", page.noindex ? "noindex, nofollow" : "index, follow");
  setMeta('meta[property="og:title"]', "property", "og:title", page.title);
  setMeta('meta[property="og:description"]', "property", "og:description", page.description);
  setMeta('meta[property="og:type"]', "property", "og:type", page.ogType || "website");
  setMeta('meta[property="og:locale"]', "property", "og:locale", "ru_RU");
  setMeta('meta[property="og:site_name"]', "property", "og:site_name", "Хлебный Омск");
  setMeta('meta[property="og:image"]', "property", "og:image", image);
  setMeta('meta[name="twitter:card"]', "name", "twitter:card", "summary_large_image");
  setMeta('meta[name="twitter:title"]', "name", "twitter:title", page.title);
  setMeta('meta[name="twitter:description"]', "name", "twitter:description", page.description);
  setMeta('meta[name="twitter:image"]', "name", "twitter:image", image);

  let canonical = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  const absoluteUrl = publicSiteUrl ? `${publicSiteUrl}${path === "/" ? "/" : path}` : "";
  if (absoluteUrl) {
    if (!canonical) {
      canonical = document.createElement("link");
      canonical.rel = "canonical";
      document.head.append(canonical);
    }
    canonical.href = absoluteUrl;
    setMeta('meta[property="og:url"]', "property", "og:url", absoluteUrl);
  } else {
    canonical?.remove();
    document.head.querySelector('meta[property="og:url"]')?.remove();
  }

  setPageJsonLd(null);
}

export function metaDescription(value: string, maxLength = 160) {
  const normalized = value.replace(/\s+/g, " ").trim();
  if (normalized.length <= maxLength) return normalized;
  const truncated = normalized.slice(0, maxLength - 1);
  const lastSpace = truncated.lastIndexOf(" ");
  return `${truncated.slice(0, lastSpace > 0 ? lastSpace : truncated.length)}…`;
}

export function setPageStructuredData(value: Record<string, unknown> | null) {
  setPageJsonLd(value);
}
