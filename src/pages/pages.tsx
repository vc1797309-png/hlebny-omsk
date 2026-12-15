import { useState, useMemo, createContext, useContext, useEffect, type ReactNode } from "react";
import { Link, useLocation, useParams } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { Form } from "@/components/ui/form";
import { toast } from "sonner";
import {
  ArrowRight, ArrowLeft, ShoppingBasket, UserRound, Menu, Search, MapPin, Clock3, Phone,
  Plus, Minus, Trash2, Check, Wheat, LogOut, Pencil, X, CakeSlice, PackageCheck,
} from "lucide-react";
import {
  useListBakeryProducts, getListBakeryProductsQueryKey, useGetBakeryProduct, getGetBakeryProductQueryKey,
  useListBakeryStores, useGetBakeryHighlights, getGetBakeryHighlightsQueryKey,
  useRegisterBakeryCustomer, useLoginBakeryCustomer, useLoginBakeryDemo, useLogoutBakeryCustomer,
  useGetBakeryCurrentUser, getGetBakeryCurrentUserQueryKey, useUpdateBakeryProfile,
  useListBakeryOrders, getListBakeryOrdersQueryKey, useCreateBakeryOrder, useGetBakeryOrder,
  getGetBakeryOrderQueryKey, useRepeatBakeryOrder, useListBakeryReservations,
  getListBakeryReservationsQueryKey, useCreateBakeryReservation, useGetBakeryAdminSummary,
  getGetBakeryAdminSummaryQueryKey, useListBakeryAdminProducts, getListBakeryAdminProductsQueryKey,
  useCreateBakeryProduct, useUpdateBakeryProduct, useDeleteBakeryProduct,
  useListBakeryAdminOrders, getListBakeryAdminOrdersQueryKey, useUpdateBakeryOrderStatus,
  useListBakeryAdminReservations, getListBakeryAdminReservationsQueryKey, useUpdateBakeryReservationStatus,
  type Product, type ProductInput, type ProductTag, type OrderCreateResult, type BakeryReservation,
} from "@workspace/api-client-react";
import { applyPageSeo, metaDescription, setPageStructuredData } from "@/lib/seo";

type CartLine = { product: Product; quantity: number };
type CartContextValue = { lines: CartLine[]; add: (product: Product) => void; addMany: (product: Product, quantity: number) => void; change: (id: number, delta: number) => void; remove: (id: number) => void; clear: () => void; count: number; drawerOpen: boolean; setDrawerOpen: (open: boolean) => void };
const CartContext = createContext<CartContextValue | null>(null);
const useCart = () => {
  const value = useContext(CartContext);
  if (!value) throw new Error("Cart provider missing");
  return value;
};
const money = (amount: number) => `${new Intl.NumberFormat("ru-RU").format(amount)} ₽`;
const categoryLabel = (category: string) => ({bread:"Ремесленный хлеб",bakery:"Свежая выпечка",cakes:"Торты на заказ",desserts:"Десерты и пирожные",drinks:"Напитки"}[category]||category);
const orderStatusLabel = (status: string) => ({accepted:"Принят",baking:"Готовится",ready:"Готов к выдаче",completed:"Выдан",cancelled:"Отменён"}[status]||status);
const reservationStatusLabel = (status: string) => ({pending:"Ожидает",confirmed:"Подтверждена",cancelled:"Отменена",completed:"Завершена"}[status]||status);
const imageFallback = "https://images.unsplash.com/photo-1509440159596-0249088772ff?auto=format&fit=crop&w=900&q=80";
function imageAtWidth(source: string, width: number, quality = 72) {
  try {
    const url = new URL(source);
    if (url.hostname !== "images.unsplash.com") return source;
    url.searchParams.set("auto", "format");
    url.searchParams.set("fit", "crop");
    url.searchParams.set("w", String(width));
    url.searchParams.set("q", String(quality));
    return url.toString();
  } catch {
    return source;
  }
}
function imageSrcSet(source: string, widths: number[], quality = 72) {
  return widths.map((width) => `${imageAtWidth(source, width, quality)} ${width}w`).join(", ");
}
const useBakery = () => {
  const queryClient = useQueryClient();
  const current = useGetBakeryCurrentUser();
  return { queryClient, current, user: current.data?.user ?? null };
};

export function CartProvider({ children }: { children: ReactNode }) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [lines, setLines] = useState<CartLine[]>(() => {
    try { return JSON.parse(localStorage.getItem("hlebny-cart") || "[]") as CartLine[]; } catch { return []; }
  });
  const persist = (next: CartLine[]) => { setLines(next); localStorage.setItem("hlebny-cart", JSON.stringify(next)); };
  const addMany = (product: Product, quantity: number) => setLines((current) => {
    const next=current.some((line)=>line.product.id===product.id)
      ? current.map((line)=>line.product.id===product.id?{...line,quantity:line.quantity+quantity}:line)
      : [...current,{product,quantity}];
    localStorage.setItem("hlebny-cart",JSON.stringify(next));
    return next;
  });
  const add = (product: Product) => addMany(product,1);
  const change = (id: number, delta: number) => persist(lines.map((line) => line.product.id === id ? { ...line, quantity: line.quantity + delta } : line).filter((line) => line.quantity > 0));
  const remove = (id: number) => persist(lines.filter((line) => line.product.id !== id));
  const clear = () => persist([]);
  const count = lines.reduce((sum, line) => sum + line.quantity, 0);
  return <CartContext.Provider value={{ lines, add, addMany, change, remove, clear, count, drawerOpen, setDrawerOpen }}>{children}</CartContext.Provider>;
}

export function Shell({ children }: { children: ReactNode }) {
  const { count, drawerOpen, setDrawerOpen } = useCart();
  const { user } = useBakery();
  const [menu, setMenu] = useState(false);
  return <>
    <div className="topline"><div className="container-page flex h-full items-center justify-between"><span>ПЕКАРНИ РЯДОМ С ВАМИ · ОМСК</span><span>Каждое утро — свежая выпечка</span></div></div>
    <header className="nav-shell"><div className="container-page nav-inner">
      <Link href="/" className="brand" data-testid="link-home"><span className="brand-mark">Х</span><span>Хлебный<br className="sm:hidden" /> Омск</span></Link>
      <nav className="nav-links"><Link href="/catalog" data-testid="link-catalog">Каталог</Link><Link href="/reserve" data-testid="link-reserve">Заказать торт</Link><Link href="/#stores" data-testid="link-stores">Наши пекарни</Link>{user?.role==="admin"&&<Link href="/admin" data-testid="link-admin">Управление</Link>}</nav>
      <div className="flex items-center gap-3">
        <Link href="/account" className="round-action" aria-label="Аккаунт" data-testid="link-account"><UserRound size={17}/></Link>
        <button type="button" onClick={() => setDrawerOpen(true)} className="round-action relative" aria-label="Открыть корзину" data-testid="button-open-cart"><ShoppingBasket size={17}/>{count > 0 && <span className="absolute -right-1 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-[#9f5038] px-1 text-[9px] text-white" data-testid="text-cart-count">{count}</span>}</button>
        <button className="mobile-menu round-action" onClick={() => setMenu(!menu)} aria-label="Открыть меню" data-testid="button-mobile-menu">{menu ? <X size={17}/> : <Menu size={17}/>}</button>
      </div>
    </div>{menu && <div className="container-page flex flex-col gap-4 pb-5 text-sm md:hidden"><Link onClick={() => setMenu(false)} href="/catalog">Каталог</Link><Link onClick={() => setMenu(false)} href="/reserve">Заказать торт</Link><Link onClick={() => setMenu(false)} href="/account">{user ? "Мой аккаунт" : "Войти"}</Link>{user?.role==="admin"&&<Link onClick={() => setMenu(false)} href="/admin">Управление</Link>}</div>}</header>
    {drawerOpen && <CartDrawer onClose={() => setDrawerOpen(false)}/>}
    <main>{children}</main>
    <footer className="footer"><div className="container-page footer-row"><div className="brand"><span className="brand-mark">Х</span><span>Хлебный Омск</span></div><span>Печём в Омске. Рядом с вами.</span><span>© 2025 · Сделано с теплом</span></div></footer>
  </>;
}

function CartDrawer({ onClose }: { onClose: () => void }) {
  const cart = useCart();
  const total = cart.lines.reduce((sum, line) => sum + line.product.price * line.quantity, 0);
  return <div className="cart-overlay" onMouseDown={onClose} data-testid="cart-drawer-overlay">
    <aside className="cart-drawer" onMouseDown={(event) => event.stopPropagation()} aria-label="Корзина">
      <div className="mb-5 flex items-start justify-between gap-4">
        <div><span className="eyebrow">К вашему столу</span><h2 className="serif mt-1 text-3xl">Корзина</h2></div>
        <button type="button" className="round-action" onClick={onClose} aria-label="Закрыть корзину" data-testid="button-close-cart"><X size={16}/></button>
      </div>
      {cart.lines.length ? <>
        <div className="cart-drawer-lines">{cart.lines.map(({product,quantity})=><article key={product.id} className="cart-drawer-line" data-testid={`drawer-line-${product.id}`}>
          <img src={imageAtWidth(product.imageUrl||imageFallback,160,64)} alt={product.name} width="64" height="64" loading="lazy" decoding="async"/>
          <div className="min-w-0"><h3 className="truncate font-semibold">{product.name}</h3><p className="mt-1 text-xs text-[#806d57]">{money(product.price)} за шт.</p>
            <div className="qty mt-3"><button type="button" onClick={()=>cart.change(product.id,-1)} aria-label={`Уменьшить ${product.name}`} data-testid={`drawer-decrease-${product.id}`}><Minus size={12}/></button><span>{quantity}</span><button type="button" onClick={()=>cart.change(product.id,1)} aria-label={`Увеличить ${product.name}`} data-testid={`drawer-increase-${product.id}`}><Plus size={12}/></button></div>
          </div>
          <button type="button" className="round-action !h-8 !w-8" onClick={()=>cart.remove(product.id)} aria-label={`Убрать ${product.name}`} data-testid={`drawer-remove-${product.id}`}><Trash2 size={14}/></button>
        </article>)}</div>
        <div className="mt-auto border-t border-[#e6dcc9] pt-5"><div className="mb-4 flex justify-between"><span>Итого · {cart.count} шт.</span><b>{money(total)}</b></div><Link href="/checkout" onClick={onClose} className="button w-full" data-testid="button-drawer-checkout">Оформить заказ <ArrowRight size={15}/></Link><Link href="/cart" onClick={onClose} className="mt-3 block text-center text-sm text-[#806d57]" data-testid="link-full-cart">Открыть корзину</Link></div>
      </> : <div className="empty-state mt-8"><ShoppingBasket className="mx-auto text-[#a45b3e]" size={30}/><h2>Корзина пуста</h2><p className="mt-2 text-sm text-[#806d57]">Выберите что-нибудь из витрины.</p><Link href="/catalog" onClick={onClose} className="button small mt-4">В каталог</Link></div>}
    </aside>
  </div>;
}

function ProductCard({ product }: { product: Product }) {
  const { add } = useCart();
  return <article className="product-card" data-testid={`card-product-${product.id}`}>
    <Link href={`/products/${product.id}`} data-testid={`link-product-${product.id}`}><div className="product-photo"><img src={imageAtWidth(product.imageUrl || imageFallback,480)} srcSet={imageSrcSet(product.imageUrl || imageFallback,[360,480,720])} sizes="(max-width: 650px) 48vw, (max-width: 850px) 48vw, 25vw" width="480" height="320" loading="lazy" decoding="async" alt={`${product.name} из пекарни в Омске`}/>{product.tags?.includes("bestseller") && <span className="absolute left-3 top-3 rounded-full bg-[#f3e0bd] px-3 py-1 text-[10px] font-bold text-[#75442f]">Хит</span>}</div></Link>
    <div className="product-info"><Link href={`/products/${product.id}`} data-testid={`link-product-name-${product.id}`}><h3>{product.name}</h3></Link><div className="product-meta">{product.weightGrams} г · {product.caloriesPer100} ккал / 100 г</div><div className="price-row"><span className="price" data-testid={`text-price-${product.id}`}>{money(product.price)}</span><button className="round-action" disabled={!product.isAvailable} onClick={() => { add(product); toast.success(`${product.name} добавлен в корзину`); }} aria-label={`Добавить ${product.name}`} data-testid={`button-add-product-${product.id}`}><Plus size={18}/></button></div></div>
  </article>;
}
function LoadingGrid() { return <div className="product-grid">{[1,2,3,4].map((i) => <div key={i} className="product-card animate-pulse"><div className="product-photo bg-[#e8d8bd]"/><div className="product-info"><div className="mb-3 h-4 w-2/3 rounded bg-[#e8d8bd]"/><div className="h-3 w-1/2 rounded bg-[#eee2ce]"/></div></div>)}</div>; }
function QueryError({ retry }: { retry: () => void }) { return <div className="empty-state"><Wheat className="mx-auto text-[#a45b3e]" size={34}/><h2>Печь пока отдыхает</h2><p className="mb-5 text-sm text-[#806d57]">Не удалось загрузить данные. Попробуйте ещё раз.</p><button className="button small" onClick={retry} data-testid="button-retry">Повторить</button></div>; }

export function HomePage() {
  const highlights = useGetBakeryHighlights();
  const stores = highlights.data?.stores ?? [];
  const products = highlights.data?.products ?? [];
  return <>
    <section className="hero"><div className="hero-image"><picture><source media="(max-width: 650px)" srcSet="https://images.unsplash.com/photo-1509440159596-0249088772ff?auto=format&fit=crop&w=768&q=70"/><source media="(max-width: 1100px)" srcSet="https://images.unsplash.com/photo-1509440159596-0249088772ff?auto=format&fit=crop&w=1280&q=75"/><img src="https://images.unsplash.com/photo-1509440159596-0249088772ff?auto=format&fit=crop&w=1440&q=76" alt="Ремесленный хлеб из пекарни в Омске" width="1440" height="900" fetchPriority="high" decoding="async"/></picture></div><div className="container-page"><div className="hero-content fade-up"><span className="eyebrow">Своя пекарня в каждом районе</span><h1 className="serif">Хлеб, который<br/>ждут дома.</h1><p>Тёплый хлеб, румяные пироги и торты для важных встреч. Печём каждое утро в Омске.</p><div className="mt-8 flex flex-wrap gap-3"><Link href="/catalog" className="button" data-testid="button-hero-catalog">Выбрать к столу <ArrowRight size={16}/></Link><Link href="/reserve" className="button ghost border-[#d6b98f] text-[#fff4df] hover:text-[#57372a]" data-testid="button-hero-reserve">Заказать торт</Link></div></div></div></section>
    <section className="section"><div className="container-page"><div className="section-head"><div><span className="eyebrow">Сегодня особенно хорошо</span><h2 className="serif">Любимое из печи</h2></div><Link href="/catalog" className="text-link flex items-center gap-2 text-sm font-bold" data-testid="link-all-products">Весь каталог <ArrowRight size={15}/></Link></div>
      {highlights.isLoading ? <LoadingGrid/> : highlights.isError ? <QueryError retry={() => void highlights.refetch()}/> : products.length ? <div className="product-grid">{products.slice(0,4).map((product) => <ProductCard key={product.id} product={product}/>)}</div> : <div className="empty-state"><h2>Витрина скоро наполнится</h2><p>А пока загляните в каталог чуть позже.</p><Link href="/catalog" className="button small mt-4">Открыть каталог</Link></div>}
    </div></section>
    <section className="feature-band"><div className="container-page feature-inner section"><div className="feature-copy"><span className="eyebrow">Не торопим тесто</span><h2 className="serif">Хороший хлеб<br/>начинается с утра.</h2><p>Мы замешиваем тесто небольшими партиями и даём ему время. Поэтому у каждой буханки свой характер, а у вашего завтрака — хороший повод начаться.</p><Link href="/catalog" className="button mt-4" data-testid="button-story-catalog">Найти свой хлеб <ArrowRight size={16}/></Link></div><div className="feature-image"><img src="https://images.unsplash.com/photo-1530610476181-d83430b64dcd?auto=format&fit=crop&w=800&q=75" alt="Свежая выпечка в пекарне Омска" width="800" height="600" loading="lazy" decoding="async"/></div></div></section>
    <section className="section" id="stores"><div className="container-page"><div className="section-head"><div><span className="eyebrow">Недалеко от дома</span><h2 className="serif">Наши пекарни</h2></div><span className="pill"><MapPin size={14}/> Омск</span></div>
      {highlights.isLoading ? <div className="grid gap-3 md:grid-cols-3">{[1,2,3].map((i)=><div className="h-40 animate-pulse bg-[#eee2ce]" key={i}/>)}</div> : highlights.isError ? <QueryError retry={() => void highlights.refetch()}/> : stores.length ? <div className="store-grid">{stores.map((store) => <article key={store.id} className="store-card" data-testid={`card-store-${store.id}`}><h3>{store.name}</h3><p>{store.district} · {store.address}</p><p className="flex items-center gap-2"><Clock3 size={14}/>{store.hours}</p><a href={`tel:${store.phone}`} className="flex items-center gap-2 text-sm font-bold text-[#96533a]"><Phone size={14}/>{store.phone}</a></article>)}</div> : <div className="empty-state">Список адресов скоро появится.</div>}
    </div></section>
  </>;
}

export function CatalogPage() {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [selectedTags, setSelectedTags] = useState<ProductTag[]>([]);
  const [sort, setSort] = useState<"popular"|"price_asc"|"price_desc">("popular");
  const params = useMemo(() => ({ ...(search ? {search} : {}), ...(category ? {category: category as "bread"|"bakery"|"cakes"|"desserts"|"drinks"} : {}), ...(selectedTags.length ? {tags:selectedTags} : {}), sort }), [search,category,selectedTags,sort]);
  const query = useListBakeryProducts(params);
  useEffect(() => {
    const products = query.data;
    if (!products) return;
    const siteUrl = (import.meta.env.VITE_PUBLIC_SITE_URL || "").replace(/\/+$/, "");
    setPageStructuredData({
      "@context": "https://schema.org",
      "@type": "ItemList",
      name: "Каталог свежей выпечки в Омске — Хлебный Омск",
      numberOfItems: products.length,
      itemListElement: products.map((product, index) => ({
        "@type": "ListItem",
        position: index + 1,
        item: {
          "@type": "Product",
          name: product.name,
          image: product.imageUrl,
          ...(siteUrl ? { url: `${siteUrl}/products/${product.id}` } : {}),
        },
      })),
    });
  }, [query.data]);
  const toggleTag = (tag: ProductTag) => setSelectedTags((current) => current.includes(tag) ? current.filter((item) => item !== tag) : [...current, tag]);
  const tags: {value:ProductTag;label:string}[]=[{value:"sugar-free",label:"Без сахара"},{value:"vegan",label:"Веган"},{value:"bestseller",label:"Хит продаж"},{value:"fresh-from-oven",label:"Только из печи"}];
  return <div className="container-page"><div className="page-title"><span className="eyebrow">Из печи и витрины</span><h1 className="serif">Каталог</h1><p className="text-sm text-[#806d57]">Выберите любимое — мы подготовим к вашему приходу.</p></div><div className="catalog-layout">
    <aside className="filter-panel"><h2 className="serif mb-4 text-xl">Найти своё</h2><label className="form-row"><span className="label">Поиск</span><div className="relative"><Search className="absolute left-3 top-3 text-[#9a8267]" size={16}/><input className="field pl-10" value={search} onChange={(e)=>setSearch(e.target.value)} placeholder="Хлеб, пирог..." data-testid="input-product-search"/></div></label><label className="form-row"><span className="label">Категория</span><select className="field" value={category} onChange={(e)=>setCategory(e.target.value)} data-testid="select-category"><option value="">Всё из печи</option><option value="bread">Хлеб</option><option value="bakery">Выпечка</option><option value="cakes">Торты</option><option value="desserts">Десерты</option><option value="drinks">Напитки</option></select></label><label className="form-row col-span-full"><span className="label">Сначала</span><select className="field" value={sort} onChange={(e)=>setSort(e.target.value as typeof sort)} data-testid="select-sort"><option value="popular">Популярное</option><option value="price_asc">Подешевле</option><option value="price_desc">Подороже</option></select></label><fieldset className="tag-options col-span-full"><legend className="label">Особенности</legend>{tags.map((tag)=><label key={tag.value} className="tag-option"><input type="checkbox" checked={selectedTags.includes(tag.value)} onChange={()=>toggleTag(tag.value)} data-testid={`filter-tag-${tag.value}`}/><span>{tag.label}</span></label>)}</fieldset></aside>
    <section>{query.isLoading ? <LoadingGrid/> : query.isError ? <QueryError retry={() => void query.refetch()}/> : query.data?.length ? <><p className="mb-5 text-sm text-[#88745c]" data-testid="text-product-count">{query.data.length} позиций в витрине</p><div className="product-grid">{query.data.map((product)=><ProductCard key={product.id} product={product}/>)}</div></> : <div className="empty-state"><Search className="mx-auto text-[#a45b3e]" size={30}/><h2>Пока ничего не нашлось</h2><p className="mb-5 text-sm text-[#806d57]">Попробуйте изменить запрос или выбрать другую категорию.</p><button className="button small" onClick={()=>{setSearch("");setCategory("");setSelectedTags([]);}} data-testid="button-clear-filters">Сбросить фильтры</button></div>}</section>
  </div></div>;
}

export function ProductPage() {
  const params = useParams<{id:string}>();
  const id = Number(params.id);
  const query = useGetBakeryProduct(id, {query:{enabled:Number.isFinite(id),queryKey:getGetBakeryProductQueryKey(id)}});
  const { add } = useCart();
  const product = query.data;
  useEffect(() => {
    if (!product) return;
    const description = metaDescription(`${product.name} в пекарне Омска: ${product.ingredients}. Вес ${product.weightGrams} г, ${product.caloriesPer100} ккал на 100 г. Самовывоз и доставка.`);
    applyPageSeo({
      title: `${product.name} — купить в Омске | Хлебный Омск`,
      description,
      path: `/products/${product.id}`,
      image: imageAtWidth(product.imageUrl || imageFallback, 1200, 78),
      ogType: "product",
    });
    setPageStructuredData({
      "@context": "https://schema.org",
      "@type": "Product",
      name: product.name,
      description,
      image: imageAtWidth(product.imageUrl || imageFallback, 1200, 78),
      brand: { "@type": "Brand", name: "Хлебный Омск" },
      offers: {
        "@type": "Offer",
        priceCurrency: "RUB",
        price: String(product.price),
        availability: product.isAvailable ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
      },
    });
  }, [product]);
  if(query.isLoading) return <div className="container-page py-16"><div className="h-[380px] animate-pulse rounded-2xl bg-[#eadbc4]"/></div>;
  if(query.isError || !product) return <div className="container-page error-state"><Wheat className="mx-auto mb-3 text-[#a45b3e]" size={35}/><h1 className="serif text-4xl">Не нашли такой выпечки</h1><p className="my-4 text-[#806d57]">Возможно, её уже забрали к чаю.</p><Link href="/catalog" className="button">Вернуться в каталог</Link></div>;
  return <div className="container-page"><Link href="/catalog" className="mt-7 inline-flex items-center gap-2 text-sm text-[#806d57]"><ArrowLeft size={15}/> Каталог</Link><div className="product-detail"><img src={imageAtWidth(product.imageUrl || imageFallback,1000,78)} srcSet={imageSrcSet(product.imageUrl || imageFallback,[700,1000,1400],78)} sizes="(max-width: 850px) 100vw, 52vw" className="detail-image" alt={`${product.name} — свежая выпечка в Омске`} width="1000" height="760" loading="eager" fetchPriority="high" decoding="async" data-testid={`img-product-${product.id}`}/><div className="detail-copy"><span className="eyebrow">{product.category === "bread" ? "Хлеб из печи" : "Витрина пекарни"}</span><h1>{product.name}</h1><p>{product.ingredients}</p><div className="my-7 grid grid-cols-2 gap-3"><div className="paper-card"><span className="text-xs text-[#8d765e]">Вес</span><div className="mt-2 font-bold">{product.weightGrams} г</div></div><div className="paper-card"><span className="text-xs text-[#8d765e]">Энергетическая ценность</span><div className="mt-2 font-bold">{product.caloriesPer100} ккал / 100 г</div></div></div><div className="flex items-center justify-between gap-4"><span className="serif text-3xl">{money(product.price)}</span><button className="button" disabled={!product.isAvailable} onClick={()=>{add(product);toast.success("Добавили в корзину");}} data-testid="button-add-detail">{product.isAvailable ? "Добавить в корзину" : "Сегодня закончился"} <ShoppingBasket size={17}/></button></div></div></div></div>;
}

export function CartPage() {
  const cart = useCart();
  const total = cart.lines.reduce((sum,line)=>sum+line.product.price*line.quantity,0);
  return <div className="container-page"><div className="page-title"><span className="eyebrow">Ваше к чаю</span><h1 className="serif">Корзина</h1></div>{cart.lines.length ? <div className="two-col"><section className="paper-card">{cart.lines.map(({product,quantity})=><div key={product.id} className="cart-row" data-testid={`row-cart-${product.id}`}><img src={imageAtWidth(product.imageUrl||imageFallback,180,64)} alt={product.name} width="82" height="72" loading="lazy" decoding="async"/><div><Link href={`/products/${product.id}`} className="font-semibold">{product.name}</Link><div className="mt-1 text-sm text-[#8d765e]">{money(product.price)} за шт.</div><button className="mt-2 flex items-center gap-1 text-xs text-[#9f5038]" onClick={()=>cart.remove(product.id)} data-testid={`button-remove-${product.id}`}><Trash2 size={13}/> Убрать</button></div><div className="text-right"><div className="mb-2 font-bold">{money(product.price*quantity)}</div><div className="qty"><button onClick={()=>cart.change(product.id,-1)} aria-label="Уменьшить" data-testid={`button-decrease-${product.id}`}><Minus size={13}/></button><span>{quantity}</span><button onClick={()=>cart.change(product.id,1)} aria-label="Увеличить" data-testid={`button-increase-${product.id}`}><Plus size={13}/></button></div></div></div>)}</section><aside className="paper-card h-max"><span className="eyebrow">Итого</span><div className="my-4 flex justify-between"><span>Товары · {cart.count} шт.</span><b>{money(total)}</b></div><p className="mb-5 text-xs leading-5 text-[#88745c]">Стоимость доставки, если она нужна, будет рассчитана при оформлении.</p><Link href="/checkout" className="button w-full" data-testid="button-checkout">Перейти к оформлению <ArrowRight size={15}/></Link><Link href="/catalog" className="mt-4 block text-center text-sm text-[#8d765e]">Продолжить покупки</Link></aside></div> : <div className="empty-state mb-20"><ShoppingBasket className="mx-auto text-[#a45b3e]" size={36}/><h2>Корзина пока пустая</h2><p className="mb-5 text-sm text-[#806d57]">Загляните в витрину — там уже пахнет свежей выпечкой.</p><Link href="/catalog" className="button">Открыть каталог <ArrowRight size={15}/></Link></div>}</div>;
}

type CheckoutValues = { fulfillmentType: "pickup"|"delivery"; storeId: string; pickupAt: string; deliveryAddress: string; customerName: string; customerPhone: string; customerEmail: string; comment: string };
export function CheckoutPage() {
  const cart = useCart();
  const { user } = useBakery();
  const stores = useListBakeryStores();
  const createOrder = useCreateBakeryOrder();
  const queryClient = useQueryClient();
  const [, navigate] = useLocation();
  const form = useForm<CheckoutValues>({shouldUnregister:true,defaultValues:{fulfillmentType:"pickup",storeId:user?.favoriteStoreId||"",pickupAt:"",deliveryAddress:user?.savedAddress||"",customerName:user?.displayName||"",customerPhone:user?.phone||"",customerEmail:user?.email||"",comment:""}});
  useEffect(()=>{if(user)form.reset({...form.getValues(),storeId:user.favoriteStoreId||"",deliveryAddress:user.savedAddress||"",customerName:user.displayName||"",customerPhone:user.phone||"",customerEmail:user.email||""});},[user,form]);
  const type = form.watch("fulfillmentType");
  const submit = (values: CheckoutValues) => {
    if(!cart.lines.length) return;
    createOrder.mutate({data:{items:cart.lines.map(line=>({productId:line.product.id,quantity:line.quantity})),fulfillmentType:values.fulfillmentType,storeId:values.fulfillmentType==="pickup"?values.storeId:null,pickupAt:values.pickupAt||null,deliveryAddress:values.fulfillmentType==="delivery"?values.deliveryAddress:null,customerName:values.customerName,customerPhone:values.customerPhone,customerEmail:values.customerEmail||null,comment:values.comment||null}},{
      onSuccess:(result:OrderCreateResult)=>{sessionStorage.setItem("hlebny-last-order",JSON.stringify(result));cart.clear();void queryClient.invalidateQueries({queryKey:getListBakeryOrdersQueryKey()});void queryClient.invalidateQueries({queryKey:getListBakeryAdminOrdersQueryKey()});void queryClient.invalidateQueries({queryKey:getGetBakeryAdminSummaryQueryKey()});navigate("/order-success");},
      onError:()=>toast.error("Не получилось оформить заказ. Проверьте данные и попробуйте снова."),
    });
  };
  if(!cart.lines.length) return <div className="container-page py-16"><div className="empty-state"><h2>Сначала наполните корзину</h2><p className="mb-5">Выберите свежую выпечку, а потом мы подготовим заказ.</p><Link className="button" href="/catalog">В каталог</Link></div></div>;
  return <div className="container-page"><div className="page-title"><span className="eyebrow">Последний шаг</span><h1 className="serif">Оформление</h1><p className="text-sm text-[#806d57]">Заказ будет готов к указанному времени.</p></div><Form {...form}><form onSubmit={form.handleSubmit(submit)} className="two-col"><section className="paper-card">
    <div className="form-row"><span className="label">Как получить заказ</span><div className="tab-row"><button type="button" className={type==="pickup"?"active":""} onClick={()=>form.setValue("fulfillmentType","pickup")} data-testid="button-pickup">Заберу сам</button><button type="button" className={type==="delivery"?"active":""} onClick={()=>form.setValue("fulfillmentType","delivery")} data-testid="button-delivery">Доставка</button></div></div>
     {type==="pickup"? <><label className="form-row"><span className="label">Пекарня</span><select className="field" {...form.register("storeId",{required:"Выберите пекарню"})} data-testid="select-pickup-store"><option value="">Выберите адрес</option>{(stores.data||[]).map(store=><option key={store.id} value={store.id}>{store.name} — {store.address}</option>)}</select></label><label className="form-row"><span className="label">Когда удобно забрать</span><input type="datetime-local" required className="field" {...form.register("pickupAt",{required:"Укажите время самовывоза"})} data-testid="input-pickup-time"/></label></>:
       <label className="form-row"><span className="label">Адрес доставки</span><input className="field" placeholder="Улица, дом, квартира" {...form.register("deliveryAddress",{required:"Укажите адрес",minLength:{value:8,message:"Укажите улицу и номер дома"}})} data-testid="input-delivery-address"/></label>}
    <div className="grid gap-x-4 md:grid-cols-2"><label className="form-row"><span className="label">Как к вам обращаться</span><input className="field" {...form.register("customerName",{required:true,minLength:2})} data-testid="input-customer-name"/></label><label className="form-row"><span className="label">Телефон</span><input className="field" type="tel" placeholder="+7" {...form.register("customerPhone",{required:true,minLength:7})} data-testid="input-customer-phone"/></label></div>
    <label className="form-row"><span className="label">Email для чека</span><input className="field" type="email" {...form.register("customerEmail")} data-testid="input-customer-email"/></label><label className="form-row"><span className="label">Комментарий пекарю</span><textarea rows={3} className="field resize-y" placeholder="Например, позвонить у подъезда" {...form.register("comment")} data-testid="input-order-comment"/></label>
  </section><aside className="paper-card h-max"><span className="eyebrow">Ваш заказ</span>{cart.lines.map(({product,quantity})=><div className="my-4 flex justify-between gap-3 text-sm" key={product.id}><span>{product.name} × {quantity}</span><b>{money(product.price*quantity)}</b></div>)}<div className="my-5 border-t border-[#e6dcc9] pt-4 text-sm"><div className="flex justify-between"><span>Итого</span><b>{money(cart.lines.reduce((sum,line)=>sum+line.product.price*line.quantity,0))}</b></div><p className="mt-3 text-xs leading-5 text-[#88745c]">Итоговую стоимость доставки подтвердит пекарня.</p></div><button className="button w-full" disabled={createOrder.isPending} type="submit" data-testid="button-submit-order">{createOrder.isPending?"Оформляем…":"Подтвердить заказ"} <ArrowRight size={15}/></button>{createOrder.isError&&<p className="mt-3 text-sm text-[#a34631]" data-testid="text-order-error">Заказ не отправлен. Попробуйте ещё раз.</p>}</aside>
  </form></Form></div>;
}

export function OrderSuccessPage() {
  const [result] = useState<OrderCreateResult|null>(()=>{try{return JSON.parse(sessionStorage.getItem("hlebny-last-order")||"null") as OrderCreateResult|null}catch{return null}});
  const [reservation]=useState<boolean>(()=>new URLSearchParams(window.location.search).get("booking")==="1" && !!sessionStorage.getItem("hlebny-last-reservation"));
  if(reservation) return <ReservationSuccessPage/>;
  if(!result) return <div className="container-page error-state"><h1 className="serif text-4xl">Чек пока не найден</h1><p className="my-4 text-[#806d57]">Оформите заказ, и он появится здесь.</p><Link className="button" href="/catalog">В каталог</Link></div>;
  const order=result.order;
  return <OrderReceipt result={result}/>;
}
function OrderReceipt({result}:{result:OrderCreateResult}) {
  const orderQuery=useGetBakeryOrder(result.order.id,{query:{enabled:true,queryKey:getGetBakeryOrderQueryKey(result.order.id)}});
  const order=orderQuery.data||result.order;
  const pickupTime=order.pickupAt?new Date(order.pickupAt).toLocaleString("ru-RU",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Omsk"}):null;
  return <div className="container-page py-12">
    <div className="mx-auto max-w-[720px] paper-card p-7 md:p-12">
      <div className="mx-auto mb-6 grid h-16 w-16 place-items-center rounded-full bg-[#e7d6b9] text-[#955139]"><Check size={30}/></div>
      <div className="text-center"><span className="eyebrow">Заказ принят</span><h1 className="serif my-3 text-4xl md:text-5xl">Спасибо, {order.customerName.split(" ")[0]}.</h1><p className="text-[#806d57]">Мы уже передали заказ пекарне. Скоро свяжемся с вами.</p></div>
      <div className="my-8 rounded-xl bg-[#f3e8d4] p-5">
        <div className="flex justify-between gap-4"><span className="text-sm text-[#806d57]">Номер заказа</span><b data-testid="text-order-number">{order.orderNumber}</b></div>
        <div className="mt-3 flex justify-between gap-4"><span className="text-sm text-[#806d57]">Статус</span><span className="status-badge" data-testid="status-order">{orderStatusLabel(order.status)}</span></div>
        <div className="mt-3 flex justify-between gap-4"><span className="text-sm text-[#806d57]">К оплате</span><b>{money(order.total)}</b></div>
      </div>
      <div className="mb-7 rounded-xl border border-[#e3d5be] p-5 text-sm">
        <div><span className="text-[#806d57]">Получение: </span><b>{order.fulfillmentType==="pickup"?`Самовывоз · ${order.storeName||"выбранная пекарня"}`:"Доставка по Омску"}</b></div>
        <div className="mt-2"><span className="text-[#806d57]">{order.fulfillmentType==="pickup"?"Время: ":"Адрес: "}</span><b>{order.fulfillmentType==="pickup"?pickupTime||"время согласуем по телефону":order.deliveryAddress}</b></div>
        <div className="mt-2"><span className="text-[#806d57]">Контакт: </span><b>{order.customerName} · {order.customerPhone}</b></div>
      </div>
      <div className="mb-7 space-y-3">{order.items.map((item,i)=><div key={`${item.productId}-${i}`} className="flex justify-between gap-4 text-sm"><span>{item.name} × {item.quantity}</span><b>{money(item.price*item.quantity)}</b></div>)}</div>
      {result.telegramDelivery!=="sent"&&<div className="mb-7 rounded-xl border border-[#e3d5be] p-5"><p className="mb-3 text-sm text-[#806d57]">Для надёжности можно отправить детали пекарне вручную:</p>{result.telegramMessage&&<details className="mb-4 text-xs text-[#806d57]"><summary className="cursor-pointer font-semibold">Текст для сообщения</summary><p className="mt-2 whitespace-pre-wrap">{result.telegramMessage}</p></details>}<div className="flex flex-wrap gap-3">{result.telegramManualUrl&&<a className="button small" href={result.telegramManualUrl} target="_blank" rel="noreferrer" data-testid="link-order-telegram">Открыть Telegram</a>}{result.whatsappManualUrl&&<a className="button small secondary" href={result.whatsappManualUrl} target="_blank" rel="noreferrer" data-testid="link-order-whatsapp">Открыть WhatsApp</a>}</div></div>}
      <div className="flex flex-wrap justify-center gap-3"><Link href="/account" className="button secondary" data-testid="link-success-account">Мои заказы</Link><Link href="/catalog" className="button" data-testid="link-success-catalog">Вернуться в каталог</Link></div>
    </div>
  </div>;
}

type ReservationValues={kind:"table"|"cake";storeId:string;date:string;time:string;guests:number;comment:string;contactName:string;contactPhone:string};
export function ReservePage() {
  const stores=useListBakeryStores();
  const create=useCreateBakeryReservation();
  const queryClient=useQueryClient();
  const form=useForm<ReservationValues>({defaultValues:{kind:"cake",storeId:"",date:"",time:"12:00",guests:1,comment:"",contactName:"",contactPhone:""}});
  const [,navigate]=useLocation();
  const submit=(values:ReservationValues)=>create.mutate({data:{...values,guests:Number(values.guests),comment:values.comment||null}},{onSuccess:(reservation)=>{sessionStorage.setItem("hlebny-last-reservation",JSON.stringify(reservation));void queryClient.invalidateQueries({queryKey:getListBakeryReservationsQueryKey()});void queryClient.invalidateQueries({queryKey:getListBakeryAdminReservationsQueryKey()});void queryClient.invalidateQueries({queryKey:getGetBakeryAdminSummaryQueryKey()});navigate("/order-success?booking=1");},onError:()=>toast.error("Не получилось отправить заявку. Попробуйте ещё раз.")});
  return <div className="container-page"><div className="page-title"><span className="eyebrow">Для тёплых встреч</span><h1 className="serif">Забронировать</h1><p className="text-sm text-[#806d57]">Торт к празднику или место за столом — обсудим детали лично.</p></div><div className="mx-auto mb-20 max-w-[760px] paper-card p-6 md:p-9"><div className="mb-7 flex items-center gap-4"><div className="grid h-14 w-14 place-items-center rounded-full bg-[#ead8b8] text-[#99523a]"><CakeSlice/></div><div><h2 className="serif text-2xl">Расскажите, что задумали</h2><p className="text-xs text-[#8d765e]">Мы подтвердим бронь по телефону.</p></div></div><Form {...form}><form onSubmit={form.handleSubmit(submit)}><label className="form-row"><span className="label">Что бронируем</span><select className="field" {...form.register("kind")} data-testid="select-reservation-kind"><option value="cake">Торт к событию</option><option value="table">Столик в пекарне</option></select></label><div className="grid gap-x-4 md:grid-cols-2"><label className="form-row"><span className="label">Пекарня</span><select className="field" {...form.register("storeId",{required:true})} data-testid="select-reservation-store"><option value="">Выберите адрес</option>{(stores.data||[]).map(s=><option key={s.id} value={s.id}>{s.name} · {s.district}</option>)}</select></label><label className="form-row"><span className="label">Дата</span><input type="date" className="field" {...form.register("date",{required:true})} data-testid="input-reservation-date"/></label><label className="form-row"><span className="label">Время</span><input type="time" className="field" {...form.register("time",{required:true})} data-testid="input-reservation-time"/></label><label className="form-row"><span className="label">Гостей</span><input type="number" min={1} max={20} className="field" {...form.register("guests",{valueAsNumber:true,min:1,max:20})} data-testid="input-reservation-guests"/></label></div><label className="form-row"><span className="label">Пожелания</span><textarea rows={3} className="field" placeholder="Вкус, размер, надпись на торте или важные детали" {...form.register("comment")} data-testid="input-reservation-comment"/></label><div className="grid gap-x-4 md:grid-cols-2"><label className="form-row"><span className="label">Ваше имя</span><input className="field" {...form.register("contactName",{required:true,minLength:2})} data-testid="input-reservation-name"/></label><label className="form-row"><span className="label">Телефон</span><input type="tel" className="field" placeholder="+7" {...form.register("contactPhone",{required:true,minLength:7})} data-testid="input-reservation-phone"/></label></div><button className="button mt-2 w-full md:w-auto" disabled={create.isPending} data-testid="button-submit-reservation">{create.isPending?"Отправляем…":"Отправить заявку"} <ArrowRight size={15}/></button></form></Form></div></div>;
}

export function ReservationSuccessPage() {
  const [reservation]=useState<BakeryReservation|null>(()=>{try{return JSON.parse(sessionStorage.getItem("hlebny-last-reservation")||"null") as BakeryReservation|null}catch{return null}});
  return <div className="container-page py-14"><div className="mx-auto max-w-[640px] paper-card p-8 text-center md:p-12"><div className="mx-auto mb-5 grid h-16 w-16 place-items-center rounded-full bg-[#e7d6b9] text-[#955139]"><Check size={30}/></div><span className="eyebrow">Заявка отправлена</span><h1 className="serif my-3 text-4xl">Уже связываемся</h1><p className="mb-7 text-[#806d57]">Пекарня уточнит детали брони по телефону и подтвердит удобное время.</p>{reservation&&<div className="mb-7 rounded-xl bg-[#f3e8d4] p-5 text-sm"><div className="flex justify-between"><span>Номер заявки</span><b data-testid="text-reservation-number">{reservation.reservationNumber}</b></div><div className="mt-2 flex justify-between"><span>Дата и время</span><b>{reservation.date} · {reservation.time}</b></div></div>}<Link href="/" className="button">На главную</Link></div></div>;
}

type AuthValues={login:string;password:string;email:string;displayName:string;phone:string};
export function LoginPage() {
  const [mode,setMode]=useState<"login"|"register">("login");
  const form=useForm<AuthValues>({defaultValues:{login:"",password:"",email:"",displayName:"",phone:""}});
  const {queryClient}=useBakery();
  const [,navigate]=useLocation();
  const destination=(role:string|undefined)=>{void queryClient.invalidateQueries({queryKey:getGetBakeryCurrentUserQueryKey()});navigate(role==="admin"?"/admin":"/account");};
  const login=useLoginBakeryCustomer({mutation:{onSuccess:(response)=>destination(response.user?.role),onError:()=>toast.error("Проверьте логин и пароль.")}});
  const register=useRegisterBakeryCustomer({mutation:{onSuccess:(response)=>destination(response.user?.role),onError:()=>toast.error("Не получилось создать аккаунт.")}});
  const demo=useLoginBakeryDemo({mutation:{onSuccess:(response)=>destination(response.user?.role),onError:()=>toast.error("Демо-вход временно недоступен.")}});
  const onSubmit=(values:AuthValues)=>mode==="login"?login.mutate({data:{login:values.login,password:values.password}}):register.mutate({data:{login:values.login,password:values.password,email:values.email,displayName:values.displayName,phone:values.phone||undefined}});
  const loginAsDemoAdmin=()=>{const password=form.getValues("password");if(!password){toast.error("Введите пароль администратора в поле выше.");return;}demo.mutate({data:{role:"admin",password}});};
  return <div className="auth-wrap"><div className="auth-card"><span className="eyebrow">Рады видеть</span><h1>Вход в аккаунт</h1><div className="tab-row"><button className={mode==="login"?"active":""} onClick={()=>setMode("login")} type="button" data-testid="tab-login">Войти</button><button className={mode==="register"?"active":""} onClick={()=>setMode("register")} type="button" data-testid="tab-register">Создать аккаунт</button></div><Form {...form}><form onSubmit={form.handleSubmit(onSubmit)}>{mode==="register"&&<><label className="form-row"><span className="label">Имя</span><input className="field" {...form.register("displayName",{required:true,minLength:2})} data-testid="input-register-name"/></label><label className="form-row"><span className="label">Email</span><input type="email" className="field" {...form.register("email",{required:true})} data-testid="input-register-email"/></label><label className="form-row"><span className="label">Телефон</span><input className="field" {...form.register("phone")} data-testid="input-register-phone"/></label></>}<label className="form-row"><span className="label">Логин или email</span><input className="field" autoComplete="username" {...form.register("login",{required:true})} data-testid="input-login"/></label><label className="form-row"><span className="label">{mode==="login"?"Пароль / пароль администратора":"Пароль"}</span><input type="password" className="field" autoComplete={mode==="login"?"current-password":"new-password"} {...form.register("password",{required:mode==="register",minLength:mode==="register"?8:1})} data-testid="input-password"/></label><button className="button w-full" disabled={login.isPending||register.isPending} data-testid="button-auth-submit">{login.isPending||register.isPending?"Подождите…":mode==="login"?"Войти":"Создать аккаунт"} <ArrowRight size={15}/></button></form></Form><div className="my-5 flex items-center gap-3 text-[10px] uppercase tracking-widest text-[#a08b70]"><span className="h-px flex-1 bg-[#e3d5be]"/>Демо-вход<span className="h-px flex-1 bg-[#e3d5be]"/></div><div className="grid gap-2 sm:grid-cols-2"><button className="button secondary small" onClick={()=>demo.mutate({data:{role:"customer"}})} disabled={demo.isPending} data-testid="button-demo-customer">Демо-клиент</button><button className="button ghost small" onClick={loginAsDemoAdmin} disabled={demo.isPending} data-testid="button-demo-admin">Демо-администратор</button></div><p className="mt-5 text-center text-xs leading-5 text-[#88745c]">Для демо-администратора введите пароль из настройки ADMIN_PASSWORD в поле выше. Пароль проверяет сервер и не хранится в браузере.</p></div></div>;
}

export function AccountPage() {
  const {queryClient,user,current}=useBakery();
  const cart=useCart();
  const [tab,setTab]=useState("orders");
  const orders=useListBakeryOrders();
  const reservations=useListBakeryReservations();
  const stores=useListBakeryStores();
  const update=useUpdateBakeryProfile({mutation:{onSuccess:()=>{void queryClient.invalidateQueries({queryKey:getGetBakeryCurrentUserQueryKey()});toast.success("Профиль сохранён");},onError:()=>toast.error("Не удалось сохранить профиль.")}});
  const repeat=useRepeatBakeryOrder();
  const [,navigate]=useLocation();
  const logout=useLogoutBakeryCustomer({mutation:{onSuccess:()=>{void queryClient.invalidateQueries({queryKey:getGetBakeryCurrentUserQueryKey()});navigate("/account/login");}}});
  const [profile,setProfile]=useState({displayName:user?.displayName||"",phone:user?.phone||"",savedAddress:user?.savedAddress||"",favoriteStoreId:user?.favoriteStoreId||""});
  useEffect(()=>{if(user)setProfile({displayName:user.displayName,phone:user.phone||"",savedAddress:user.savedAddress||"",favoriteStoreId:user.favoriteStoreId||""});},[user]);
  if(current.isLoading) return <div className="container-page py-16"><div className="h-60 animate-pulse rounded-2xl bg-[#eadbc4]"/></div>;
  if(!user) return <div className="container-page py-16"><div className="empty-state"><UserRound className="mx-auto text-[#a45b3e]" size={34}/><h2>Личный кабинет рядом</h2><p className="mb-5 text-sm text-[#806d57]">Войдите, чтобы видеть заказы и сохранить любимую пекарню.</p><Link className="button" href="/account/login">Войти или зарегистрироваться</Link></div></div>;
  return <div className="container-page"><div className="page-title flex flex-wrap items-end justify-between gap-4"><div><span className="eyebrow">Ваш уголок</span><h1 className="serif">Здравствуйте, {user.displayName.split(" ")[0]}</h1></div><button className="button ghost small" onClick={()=>logout.mutate()} data-testid="button-logout"><LogOut size={15}/> Выйти</button></div><div className="two-col"><section><div className="admin-tabs">{[["orders","Заказы"],["reservations","Брони"],["profile","Профиль"]].map(([key,label])=><button className={tab===key?"active":""} onClick={()=>setTab(key)} key={key} data-testid={`tab-account-${key}`}>{label}</button>)}</div>
    {tab==="orders"&&(orders.isLoading?<div className="h-40 animate-pulse rounded-xl bg-[#eadbc4]"/>:orders.isError?<QueryError retry={()=>void orders.refetch()}/>:orders.data?.length?<div className="space-y-3">{orders.data.map((order)=><article className="paper-card" key={order.id} data-testid={`card-order-${order.id}`}><div className="flex flex-wrap items-start justify-between gap-3"><div><span className="text-xs text-[#927d66]">{order.createdAt.slice(0,10)} · Заказ №{order.orderNumber}</span><h3 className="serif my-2 text-xl">{order.storeName||order.deliveryAddress||"Заказ"}</h3><span className="status-badge" data-testid={`status-order-${order.id}`}>{orderStatusLabel(order.status)}</span></div><b>{money(order.total)}</b></div><p className="my-4 text-sm text-[#806d57]">{order.items.map(item=>`${item.name} × ${item.quantity}`).join(" · ")}</p><button className="button secondary small" disabled={repeat.isPending} onClick={()=>repeat.mutate({id:order.id},{onSuccess:(res)=>{const additions=(res.items||[]).filter(item=>item.isAvailable);if(!additions.length){toast.error("Все позиции из заказа временно закончились.");return;}for(const item of additions){const repeatedProduct:Product={id:item.productId,name:item.name,slug:String(item.productId),category:"bread",price:item.price,weightGrams:0,caloriesPer100:0,ingredients:"",tags:[],imageUrl:item.imageUrl||imageFallback,popularity:0,isAvailable:true,createdAt:new Date().toISOString()};cart.addMany(repeatedProduct,item.quantity);}toast.success("Доступные товары добавлены в корзину");}})} data-testid={`button-repeat-${order.id}`}>Повторить заказ</button></article>)}</div>:<div className="empty-state"><PackageCheck className="mx-auto text-[#a45b3e]" size={34}/><h2>Здесь будут ваши заказы</h2><p className="mb-5 text-sm text-[#806d57]">Выберите что-нибудь к чаю, и мы всё сохраним.</p><Link className="button small" href="/catalog">В каталог</Link></div>)}
    {tab==="reservations"&&(reservations.isLoading?<div className="h-40 animate-pulse rounded-xl bg-[#eadbc4]"/>:reservations.isError?<QueryError retry={()=>void reservations.refetch()}/>:reservations.data?.length?<div className="space-y-3">{reservations.data.map((r)=><article className="paper-card" key={r.id} data-testid={`card-reservation-${r.id}`}><div className="flex justify-between"><b>{r.kind==="cake"?"Торт к событию":"Столик"}</b><span className="status-badge" data-testid={`status-reservation-${r.id}`}>{reservationStatusLabel(r.status)}</span></div><p className="mt-3 text-sm text-[#806d57]">{r.storeName} · {r.date} · {r.time}</p><p className="mt-1 text-xs text-[#8d765e]">Заявка №{r.reservationNumber}</p></article>)}</div>:<div className="empty-state"><h2>Броней пока нет</h2><p className="mb-5">Запланируем тёплую встречу?</p><Link className="button small" href="/reserve">Оставить заявку</Link></div>)}
     {tab==="profile"&&<div className="paper-card"><h2 className="serif mb-5 text-2xl">Контактные данные</h2><label className="form-row"><span className="label">Имя</span><input className="field" value={profile.displayName} onChange={e=>setProfile({...profile,displayName:e.target.value})} data-testid="input-profile-name"/></label><label className="form-row"><span className="label">Телефон</span><input className="field" value={profile.phone} onChange={e=>setProfile({...profile,phone:e.target.value})} data-testid="input-profile-phone"/></label><label className="form-row"><span className="label">Адрес для доставки</span><input className="field" value={profile.savedAddress} onChange={e=>setProfile({...profile,savedAddress:e.target.value})} data-testid="input-profile-address"/></label><label className="form-row"><span className="label">Любимая пекарня</span><select className="field" value={profile.favoriteStoreId} onChange={e=>setProfile({...profile,favoriteStoreId:e.target.value})} data-testid="select-profile-store"><option value="">Не выбрана</option>{(stores.data||[]).map(store=><option key={store.id} value={store.id}>{store.name} · {store.district}</option>)}</select></label><button className="button" disabled={update.isPending} onClick={()=>update.mutate({data:{...profile,savedAddress:profile.savedAddress||null,favoriteStoreId:profile.favoriteStoreId||null}})} data-testid="button-save-profile">Сохранить изменения</button></div>}
  </section><aside className="paper-card h-max"><span className="eyebrow">Профиль пекарни</span><h2 className="serif my-2 text-2xl">{user.displayName}</h2><p className="text-sm text-[#806d57]">{user.email}</p><div className="mt-5 border-t border-[#e6dcc9] pt-4 text-xs text-[#88745c]">Участник сети «Хлебный Омск»</div></aside></div></div>;
}

type ProductEditorProps={product?:Product;onClose:()=>void;onSaved:()=>void};
type ProductFormValues={name:string;slug:string;category:"bread"|"bakery"|"cakes"|"desserts"|"drinks";price:number;weightGrams:number;caloriesPer100:number;ingredients:string;imageUrl:string;tags:string;isAvailable:boolean};
function ProductEditor({product,onClose,onSaved}:ProductEditorProps) {
  const form=useForm<ProductFormValues>({defaultValues:{name:product?.name||"",slug:product?.slug||"",category:product?.category||"bread",price:product?.price||0,weightGrams:product?.weightGrams||500,caloriesPer100:product?.caloriesPer100||0,ingredients:product?.ingredients||"",imageUrl:product?.imageUrl||imageFallback,tags:product?.tags?.join(",")||"",isAvailable:product?.isAvailable??true}});
  const create=useCreateBakeryProduct();
  const update=useUpdateBakeryProduct();
  const queryClient=useQueryClient();
  const [uploading,setUploading]=useState(false);
  const saving=create.isPending||update.isPending||uploading;
  const uploadImage=async(file:File)=>{
    if(file.size>5*1024*1024){toast.error("Изображение должно быть не больше 5 МБ.");return;}
    const data=new FormData();
    data.append("image",file);
    setUploading(true);
    try{
      const response=await fetch("./api/hlebny/admin/uploads",{method:"POST",body:data,credentials:"same-origin"});
      const result=await response.json() as {url?:string;error?:string};
      if(!response.ok||!result.url){toast.error(result.error||"Не удалось загрузить изображение.");return;}
      form.setValue("imageUrl",result.url,{shouldDirty:true});
      toast.success("Изображение загружено");
    }catch{
      toast.error("Не удалось загрузить изображение. Проверьте соединение.");
    }finally{
      setUploading(false);
    }
  };
  const submit=(values:ProductFormValues)=>{
    const allowedTags=["sugar-free","vegan","bestseller","fresh-from-oven"];
    const data:ProductInput={...values,price:Number(values.price),weightGrams:Number(values.weightGrams),caloriesPer100:Number(values.caloriesPer100),tags:values.tags.split(",").map(t=>t.trim()).filter((tag)=>allowedTags.includes(tag)) as ProductInput["tags"]};
    const done=()=>{void queryClient.invalidateQueries({queryKey:getListBakeryAdminProductsQueryKey()});void queryClient.invalidateQueries({queryKey:getListBakeryProductsQueryKey()});void queryClient.invalidateQueries({queryKey:getGetBakeryHighlightsQueryKey()});if(product)void queryClient.invalidateQueries({queryKey:getGetBakeryProductQueryKey(product.id)});toast.success(product?"Изменения сохранены":"Позиция добавлена в каталог");onSaved();onClose();};
    if(product) update.mutate({id:product.id,data},{onSuccess:done,onError:()=>toast.error("Не удалось сохранить товар.")});
    else create.mutate({data},{onSuccess:done,onError:()=>toast.error("Не удалось добавить товар.")});
  };
  return <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-[#352319]/45 p-4"><div className="my-auto max-h-[92vh] w-full max-w-[620px] overflow-y-auto rounded-2xl bg-[#faf6eb] p-6 shadow-2xl md:p-8"><div className="mb-5 flex items-center justify-between"><div><span className="eyebrow">Редактор витрины</span><h2 className="serif mt-1 text-3xl">{product?"Изменить товар":"Новая позиция"}</h2></div><button className="round-action" onClick={onClose} aria-label="Закрыть" data-testid="button-close-product-editor"><X size={17}/></button></div><Form {...form}><form onSubmit={form.handleSubmit(submit)}><label className="form-row"><span className="label">Название</span><input className="field" {...form.register("name",{required:true,minLength:2})} data-testid="input-admin-product-name"/></label><div className="grid gap-x-3 md:grid-cols-2"><label className="form-row"><span className="label">Ссылка / slug</span><input className="field" {...form.register("slug",{required:true,minLength:2})} data-testid="input-admin-product-slug"/></label><label className="form-row"><span className="label">Категория</span><select className="field" {...form.register("category")} data-testid="select-admin-product-category"><option value="bread">Хлеб</option><option value="bakery">Выпечка</option><option value="cakes">Торты</option><option value="desserts">Десерты</option><option value="drinks">Напитки</option></select></label><label className="form-row"><span className="label">Цена, ₽</span><input type="number" min="1" className="field" {...form.register("price",{valueAsNumber:true,required:true,min:1})} data-testid="input-admin-product-price"/></label><label className="form-row"><span className="label">Вес, г</span><input type="number" min="1" className="field" {...form.register("weightGrams",{valueAsNumber:true,required:true,min:1})} data-testid="input-admin-product-weight"/></label><label className="form-row"><span className="label">Ккал на 100 г</span><input type="number" min="0" className="field" {...form.register("caloriesPer100",{valueAsNumber:true,required:true,min:0})} data-testid="input-admin-product-calories"/></label><label className="form-row"><span className="label">Теги через запятую</span><input className="field" placeholder="bestseller, vegan" {...form.register("tags")} data-testid="input-admin-product-tags"/></label></div><label className="form-row"><span className="label">Состав</span><textarea rows={2} className="field" {...form.register("ingredients",{required:true,minLength:2})} data-testid="input-admin-product-ingredients"/></label><label className="form-row"><span className="label">Загрузить фото (JPEG, PNG или WebP до 5 МБ)</span><input className="field" type="file" accept="image/jpeg,image/png,image/webp" disabled={uploading} onChange={(event)=>{const file=event.target.files?.[0];if(file)void uploadImage(file);event.currentTarget.value="";}} data-testid="input-admin-product-upload"/><span className="text-xs text-[#88745c]">{uploading?"Загружаем…":"Файл сохраняется в защищённую папку сайта."}</span></label><label className="form-row"><span className="label">Ссылка на фотографию</span><input className="field" {...form.register("imageUrl",{required:true})} data-testid="input-admin-product-image"/></label><label className="mb-5 flex items-center gap-3 text-sm text-[#725947]"><input type="checkbox" className="accent-[#9f5038]" {...form.register("isAvailable")} data-testid="checkbox-product-available"/> Показывать в продаже</label><div className="flex justify-end gap-2"><button type="button" className="button ghost small" onClick={onClose}>Отмена</button><button className="button small" disabled={saving} data-testid="button-save-admin-product">{saving?"Сохраняем…":"Сохранить товар"}</button></div></form></Form></div></div>;
}

export function AdminPage() {
  const {user,current,queryClient}=useBakery();
  const isAdmin=user?.role==="admin";
  const [tab,setTab]=useState("summary");
  const [editor,setEditor]=useState<Product|true|null>(null);
  const summary=useGetBakeryAdminSummary({query:{enabled:isAdmin,queryKey:getGetBakeryAdminSummaryQueryKey()}});
  const products=useListBakeryAdminProducts({query:{enabled:isAdmin,queryKey:getListBakeryAdminProductsQueryKey()}});
  const orders=useListBakeryAdminOrders({}, {query:{enabled:isAdmin,queryKey:getListBakeryAdminOrdersQueryKey({})}});
  const reservations=useListBakeryAdminReservations({}, {query:{enabled:isAdmin,queryKey:getListBakeryAdminReservationsQueryKey({})}});
  const remove=useDeleteBakeryProduct();
  const updateOrder=useUpdateBakeryOrderStatus();
  const updateReservation=useUpdateBakeryReservationStatus();
  const refresh=()=>{void queryClient.invalidateQueries({queryKey:getGetBakeryAdminSummaryQueryKey()});void queryClient.invalidateQueries({queryKey:getListBakeryAdminProductsQueryKey()});void queryClient.invalidateQueries({queryKey:getListBakeryAdminOrdersQueryKey()});void queryClient.invalidateQueries({queryKey:getListBakeryAdminReservationsQueryKey()});void queryClient.invalidateQueries({queryKey:getListBakeryProductsQueryKey()});void queryClient.invalidateQueries({queryKey:getGetBakeryHighlightsQueryKey()});};
  if(current.isLoading)return <div className="container-page py-16"><div className="h-60 animate-pulse rounded-2xl bg-[#eadbc4]"/></div>;
  if(!user)return <div className="container-page py-16"><div className="empty-state"><h2>Вход для команды</h2><p className="mb-5">Панель управления доступна сотрудникам пекарни.</p><Link className="button" href="/account/login">Войти в аккаунт</Link></div></div>;
  if(!isAdmin)return <div className="container-page error-state"><span className="eyebrow">Доступ закрыт</span><h1 className="serif my-3 text-4xl">Эта дверь для команды</h1><p className="mb-5 text-[#806d57]">Войдите под аккаунтом администратора пекарни.</p><Link className="button" href="/account">В личный кабинет</Link></div>;
  return <div className="container-page pb-20"><div className="page-title flex flex-wrap items-end justify-between gap-4"><div><span className="eyebrow">Рабочая витрина</span><h1 className="serif">Пекарня сегодня</h1></div><span className="pill">Добрый день, {user.displayName}</span></div><div className="admin-tabs">{[["summary","Сводка"],["products","Товары"],["orders","Заказы"],["reservations","Брони"]].map(([key,label])=><button className={tab===key?"active":""} key={key} onClick={()=>setTab(key)} data-testid={`tab-admin-${key}`}>{label}</button>)}</div>
    {tab==="summary"&&(summary.isLoading?<div className="stat-grid">{[1,2,3,4].map(x=><div key={x} className="h-28 animate-pulse rounded-xl bg-[#eadbc4]"/>)}</div>:summary.isError?<QueryError retry={()=>void summary.refetch()}/>:<><div className="stat-grid">{[["Заказов",summary.data?.orderCount||0],["Ждут ответа",summary.data?.pendingOrders||0],["Брони",summary.data?.reservationCount||0],["Выручка за неделю",money(summary.data?.weeklyRevenue||0)]].map(([label,value])=><article className="stat-card" key={label as string}><span className="text-xs text-[#806d57]">{label}</span><strong>{value}</strong></article>)}</div><div className="mt-7 paper-card"><span className="eyebrow">Часто выбирают</span><div className="mt-4 space-y-3">{(summary.data?.topProducts||[]).length?(summary.data?.topProducts||[]).map(item=><div key={item.productId} className="flex justify-between border-b border-[#ece2d1] pb-3 text-sm"><span>{item.name}</span><b>{item.quantity} шт.</b></div>):<p className="text-sm text-[#806d57]">Данные появятся после первых заказов.</p>}</div></div></>)}
    {tab==="products"&&<><div className="mb-4 flex justify-end"><button className="button small" onClick={()=>setEditor(true)} data-testid="button-new-product"><Plus size={15}/> Добавить товар</button></div>{products.isLoading?<div className="h-60 animate-pulse rounded-xl bg-[#eadbc4]"/>:products.isError?<QueryError retry={()=>void products.refetch()}/>:products.data?.length?<div className="table-wrap"><table><thead><tr><th>Товар</th><th>Категория</th><th>Цена</th><th>Наличие</th><th>Действия</th></tr></thead><tbody>{products.data.map(p=><tr key={p.id} data-testid={`row-admin-product-${p.id}`}><td><div className="flex items-center gap-3"><img className="h-10 w-10 rounded-lg object-cover" src={imageAtWidth(p.imageUrl||imageFallback,80,60)} alt={p.name} width="40" height="40" loading="lazy" decoding="async"/><b>{p.name}</b></div></td><td>{categoryLabel(p.category)}</td><td>{money(p.price)}</td><td>{p.isAvailable?"В продаже":"Нет в наличии"}</td><td><div className="flex gap-2"><button className="round-action" aria-label="Изменить" onClick={()=>setEditor(p)} data-testid={`button-edit-product-${p.id}`}><Pencil size={14}/></button><button className="round-action text-[#a34631]" aria-label="Удалить" onClick={()=>{if(window.confirm(`Удалить «${p.name}» из каталога?`))remove.mutate({id:p.id},{onSuccess:()=>{refresh();void queryClient.invalidateQueries({queryKey:getGetBakeryProductQueryKey(p.id)});},onError:()=>toast.error("Не удалось удалить позицию.")});}} data-testid={`button-delete-product-${p.id}`}><Trash2 size={14}/></button></div></td></tr>)}</tbody></table></div>:<div className="empty-state"><h2>Каталог пока пуст</h2><button className="button mt-4" onClick={()=>setEditor(true)} data-testid="button-new-product-empty">Добавить первую позицию</button></div>}</>}
    {tab==="orders"&&(orders.isLoading?<div className="h-60 animate-pulse rounded-xl bg-[#eadbc4]"/>:orders.isError?<QueryError retry={()=>void orders.refetch()}/>:orders.data?.length?<div className="table-wrap"><table><thead><tr><th>Заказ</th><th>Клиент</th><th>Получение</th><th>Сумма</th><th>Статус</th></tr></thead><tbody>{orders.data.map(order=><tr key={order.id} data-testid={`row-admin-order-${order.id}`}><td><b>№{order.orderNumber}</b><div className="mt-1 text-xs text-[#88745c]">{order.createdAt.slice(0,16).replace("T"," ")}</div></td><td>{order.customerName}<div className="text-xs text-[#88745c]">{order.customerPhone}</div></td><td>{order.fulfillmentType==="pickup"?order.storeName||"Самовывоз":order.deliveryAddress}</td><td>{money(order.total)}</td><td><select className="field min-w-32 py-2" value={order.status} onChange={e=>updateOrder.mutate({id:order.id,data:{status:e.target.value as "accepted"|"baking"|"ready"|"completed"|"cancelled"}},{onSuccess:refresh,onError:()=>toast.error("Статус заказа не изменён.")})} data-testid={`select-order-status-${order.id}`}><option value="accepted">Принят</option><option value="baking">Готовится</option><option value="ready">Готов</option><option value="completed">Выдан</option><option value="cancelled">Отменён</option></select></td></tr>)}</tbody></table></div>:<div className="empty-state"><PackageCheck className="mx-auto text-[#a45b3e]" size={30}/><h2>Новых заказов пока нет</h2><p>Здесь появятся заказы гостей пекарни.</p></div>)}
    {tab==="reservations"&&(reservations.isLoading?<div className="h-60 animate-pulse rounded-xl bg-[#eadbc4]"/>:reservations.isError?<QueryError retry={()=>void reservations.refetch()}/>:reservations.data?.length?<div className="table-wrap"><table><thead><tr><th>Заявка</th><th>Тип</th><th>Гость</th><th>Дата</th><th>Статус</th></tr></thead><tbody>{reservations.data.map(r=><tr key={r.id} data-testid={`row-admin-reservation-${r.id}`}><td><b>№{r.reservationNumber}</b><div className="text-xs text-[#88745c]">{r.storeName}</div></td><td>{r.kind==="cake"?"Торт":"Столик"} · {r.guests} чел.</td><td>{r.contactName}<div className="text-xs text-[#88745c]">{r.contactPhone}</div></td><td>{r.date} · {r.time}</td><td><select className="field min-w-32 py-2" value={r.status} onChange={e=>updateReservation.mutate({id:r.id,data:{status:e.target.value as "pending"|"confirmed"|"cancelled"|"completed"}},{onSuccess:refresh,onError:()=>toast.error("Статус брони не изменён.")})} data-testid={`select-reservation-status-${r.id}`}><option value="pending">Новая</option><option value="confirmed">Подтверждена</option><option value="cancelled">Отменена</option><option value="completed">Завершена</option></select></td></tr>)}</tbody></table></div>:<div className="empty-state"><h2>Заявок пока нет</h2><p>Новые брони гостей появятся здесь.</p></div>)}
    {editor&&<ProductEditor product={editor===true?undefined:editor} onClose={()=>setEditor(null)} onSaved={refresh}/>}
  </div>;
}

export function NotFoundPage() {
  return <div className="container-page error-state"><span className="eyebrow">Кажется, эта крошка потерялась</span><h1 className="serif my-3 text-7xl">404</h1><p className="mb-6 text-[#806d57]">Такой страницы нет, но свежий хлеб точно найдётся.</p><div className="flex justify-center gap-3"><Link className="button" href="/">На главную</Link><Link className="button secondary" href="/catalog">В каталог</Link></div></div>;
}
