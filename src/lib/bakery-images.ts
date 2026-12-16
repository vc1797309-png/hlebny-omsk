const basePath = (
  window.__HLEBNY_BASE_PATH__ ||
  import.meta.env.BASE_URL ||
  "/"
).replace(/\/?$/, "/");

const localImageByUnsplashId: Record<string, string> = {
  "photo-1509440159596-0249088772ff": "borodinsky-sourdough.webp",
  "photo-1534620808146-d33bb39128b2": "country-wheat.webp",
  "photo-1549931319-a545dcf3bc73": "ciabatta-olive-oil.webp",
  "photo-1555507036-ab1f4038808a": "almond-croissant.webp",
  "photo-1530610476181-d83430b64dcd": "classic-croissant.webp",
  "photo-1519915028121-7d3463d20b13": "siberian-lingonberry-pie.webp",
  "photo-1578985545062-69928b1d9587": "honey-cake.webp",
  "photo-1565958011703-44f9829ba187": "vanilla-smetannik.webp",
  "photo-1488477181946-6428a0291777": "choux-vanilla.webp",
  "photo-1519869325930-281384150729": "lemon-curd-tart.webp",
  "photo-1534778101976-62847782c213": "cappuccino.webp",
};

function localImage(path: string) {
  return new URL(`${basePath}images/${path.replace(/^\/+/, "")}`, window.location.origin).href;
}

export const bakeryFallbackImage = localImage("products/hero-bread.webp");
export const bakeryHeroImage = bakeryFallbackImage;
export const bakeryStoryImage = localImage("products/classic-croissant.webp");

export function bakeryImageUrl(source?: string | null) {
  if (!source) return bakeryFallbackImage;

  try {
    const url = new URL(source, document.baseURI);
    if (url.hostname === "images.unsplash.com") {
      const photoId = url.pathname.split("/").pop() ?? "";
      const localFile = localImageByUnsplashId[photoId] ?? "hero-bread.webp";
      return localImage(`products/${localFile}`);
    }
    return url.href;
  } catch {
    return bakeryFallbackImage;
  }
}
