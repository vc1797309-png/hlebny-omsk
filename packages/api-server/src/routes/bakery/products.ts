import { Router, type IRouter } from "express";
import { db, bakeryProducts } from "@workspace/db";
import {
  GetBakeryHighlightsResponse,
  GetBakeryProductParams,
  GetBakeryProductResponse,
  ListBakeryProductsQueryParams,
  ListBakeryProductsResponse,
  ListBakeryStoresResponse,
} from "@workspace/api-zod";
import { eq } from "drizzle-orm";
import { asyncRoute } from "./helpers";
import { bakeryStores } from "./stores";
import { getBakeryUser } from "./auth";

const router: IRouter = Router();

router.get(
  "/hlebny/products",
  asyncRoute(async (request, response) => {
    const query = request.query as Record<string, unknown>;
    const normalizedQuery = {
      ...query,
      tags: typeof query.tags === "string" ? [query.tags] : query.tags,
    };
    const filters = ListBakeryProductsQueryParams.parse(normalizedQuery);
    if (filters.includeUnavailable && getBakeryUser(request)?.role !== "admin") {
      return response.status(403).json({ error: "Полный каталог доступен только администратору." });
    }

    let products = await db.select().from(bakeryProducts);
    if (!filters.includeUnavailable) {
      products = products.filter((product) => product.isAvailable);
    }
    if (filters.category) {
      products = products.filter((product) => product.category === filters.category);
    }
    if (filters.search?.trim()) {
      const term = filters.search.trim().toLocaleLowerCase("ru");
      products = products.filter((product) =>
        `${product.name} ${product.ingredients}`.toLocaleLowerCase("ru").includes(term),
      );
    }
    if (filters.tags?.length) {
      products = products.filter((product) =>
        filters.tags!.every((tag) => product.tags.includes(tag)),
      );
    }
    if (filters.sort === "price_asc") {
      products.sort((first, second) => first.price - second.price);
    } else if (filters.sort === "price_desc") {
      products.sort((first, second) => second.price - first.price);
    } else {
      products.sort((first, second) => second.popularity - first.popularity);
    }
    return response.json(ListBakeryProductsResponse.parse(products));
  }),
);

router.get(
  "/hlebny/products/:id",
  asyncRoute(async (request, response) => {
    const { id } = GetBakeryProductParams.parse(request.params);
    const [product] = await db.select().from(bakeryProducts).where(eq(bakeryProducts.id, id)).limit(1);
    if (!product) return response.status(404).json({ error: "Такой выпечки сейчас нет в каталоге." });
    return response.json(GetBakeryProductResponse.parse(product));
  }),
);

router.get("/hlebny/stores", (_request, response) => {
  return response.json(ListBakeryStoresResponse.parse(bakeryStores));
});

router.get(
  "/hlebny/highlights",
  asyncRoute(async (_request, response) => {
    const allProducts = await db.select().from(bakeryProducts);
    const available = allProducts
      .filter((product) => product.isAvailable)
      .sort((first, second) => second.popularity - first.popularity);
    return response.json(
      GetBakeryHighlightsResponse.parse({
        products: available.slice(0, 4),
        availableProductCount: available.length,
        stores: bakeryStores,
      }),
    );
  }),
);

export default router;
