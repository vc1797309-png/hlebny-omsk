import { useLayoutEffect, type ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ErrorBoundary } from "@/components/error-boundary";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Route, Switch, useLocation, Router as WouterRouter } from "wouter";
import { applyPageSeo } from "@/lib/seo";
import {
  AccountPage, AdminPage, CartPage, CartProvider, CatalogPage, CheckoutPage, HomePage,
  LoginPage, NotFoundPage, OrderSuccessPage, ProductPage, ReservePage, Shell,
} from "@/pages/pages";

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, staleTime: 20_000, refetchOnWindowFocus: false } },
});

function RoutedErrorBoundary({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  return <ErrorBoundary resetKey={location}>{children}</ErrorBoundary>;
}

function Router() {
  const [location] = useLocation();
  useLayoutEffect(() => {
    const path = location.split("?")[0].replace(/\/+$/, "") || "/";
    const metadata: Record<string, { title: string; description: string; noindex?: boolean }> = {
      "/": {
        title: "Пекарни Омска — ремесленный хлеб и выпечка | Хлебный Омск",
        description: "Ремесленный хлеб на закваске, круассаны, пироги и торты в Омске. Три пекарни в центре, на Левом берегу и в Нефтяниках. Самовывоз и доставка по городу.",
      },
      "/catalog": {
        title: "Каталог хлеба, выпечки и тортов в Омске | Хлебный Омск",
        description: "Закажите хлеб на закваске, свежую выпечку, торты, десерты и напитки в пекарне Омска. Ищите по составу, выбирайте самовывоз из трёх районов или доставку.",
      },
      "/reserve": {
        title: "Заказать торт в Омске и забронировать столик | Хлебный Омск",
        description: "Закажите торт к важной дате или забронируйте столик в пекарне «Хлебный Омск». Выберите удобную точку, день и время — администратор подтвердит заявку по телефону.",
      },
      "/cart": {
        title: "Корзина выпечки — заказ в Омске | Хлебный Омск",
        description: "Проверьте выбранный хлеб, выпечку и десерты перед оформлением заказа в пекарне «Хлебный Омск».",
        noindex: true,
      },
      "/checkout": {
        title: "Оформление заказа из пекарни в Омске | Хлебный Омск",
        description: "Выберите самовывоз из пекарни в Омске или доставку и укажите удобное время получения заказа.",
        noindex: true,
      },
      "/order-success": {
        title: "Заказ принят | Хлебный Омск",
        description: "Информация о статусе вашего заказа в пекарне «Хлебный Омск».",
        noindex: true,
      },
      "/account/login": {
        title: "Вход в личный кабинет | Хлебный Омск",
        description: "Войдите в личный кабинет пекарни «Хлебный Омск», чтобы посмотреть заказы и повторить покупку.",
        noindex: true,
      },
      "/account": {
        title: "Личный кабинет покупателя | Хлебный Омск",
        description: "История заказов, адрес и любимая пекарня покупателя «Хлебный Омск».",
        noindex: true,
      },
      "/admin": {
        title: "Панель управления пекарней | Хлебный Омск",
        description: "Управление товарами, заказами и бронированиями сети пекарен «Хлебный Омск».",
        noindex: true,
      },
    };
    const route = path.startsWith("/products/") ? {
      title: "Свежая выпечка в Омске | Хлебный Омск",
      description: "Состав, вес, энергетическая ценность и наличие выпечки в каталоге пекарни «Хлебный Омск».",
    } : metadata[path] ?? {
      title: "Страница не найдена | Хлебный Омск",
      description: "Такой страницы нет. Посмотрите каталог свежей выпечки пекарни «Хлебный Омск» в Омске.",
      noindex: true,
    };
    applyPageSeo({ ...route, path });
  }, [location]);
  return <RoutedErrorBoundary><Shell><Switch>
    <Route path="/" component={HomePage}/>
    <Route path="/catalog" component={CatalogPage}/>
    <Route path="/products/:id" component={ProductPage}/>
    <Route path="/cart" component={CartPage}/>
    <Route path="/checkout" component={CheckoutPage}/>
    <Route path="/order-success" component={OrderSuccessPage}/>
    <Route path="/reserve" component={ReservePage}/>
    <Route path="/account/login" component={LoginPage}/>
    <Route path="/account" component={AccountPage}/>
    <Route path="/admin" component={AdminPage}/>
    <Route component={NotFoundPage}/>
  </Switch></Shell></RoutedErrorBoundary>;
}

function App() {
  const runtimeBase = window.__HLEBNY_BASE_PATH__ || import.meta.env.BASE_URL;
  return <QueryClientProvider client={queryClient}><TooltipProvider><WouterRouter base={runtimeBase.replace(/\/$/, "")}><CartProvider><Router/></CartProvider></WouterRouter><Toaster/></TooltipProvider></QueryClientProvider>;
}

export default App;
