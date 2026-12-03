"use client";

import { MenuPhoto } from "@/components/menu-photo";
import { BrandMark } from "@/components/brand-mark";
import { restaurantBrand } from "@/lib/restaurant-brand";
import { z } from "zod";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import {
  ArrowLeft,
  Ban,
  Beer,
  CakeSlice,
  ChefHat,
  Bell,
  Clock,
  Check,
  ChevronRight,
  ChevronUp,
  Coffee,
  CupSoda,
  Drumstick,
  Fish,
  Flame,
  Hamburger,
  IceCreamCone,
  Minus,
  PauseCircle,
  Pizza,
  Plus,
  ReceiptText,
  Salad,
  Sandwich,
  Search,
  ShoppingBag,
  Soup,
  UtensilsCrossed,
  Wine,
  X,
} from "lucide-react";
import { menuHeading, menuText } from "@/components/menu-fonts";
import {
  brandForeground,
  CALL_LABELS,
  groupOrders,
  localizeMenu,
  money,
  STATION_LABELS,
  type CartLine,
  type CustomerOrder,
  type MenuData,
  type MenuItem,
  type ServiceCallKind,
  type TabTotals,
  SURVEY_TAGS,
} from "@/lib/menu-types";
import { splitTab, type SplitGuest } from "@/lib/split";
import { LanguageSwitcher, useI18n } from "@/components/i18n";
import { formatTime, type Translate } from "@/lib/i18n";
import { unavailable } from "@/lib/availability";

const NAME_STORAGE = "comanda:name";

/** Ícone do título da seção, pelo nome da categoria (em qualquer idioma do cardápio). */
const CATEGORY_ICONS: [RegExp, typeof Flame][] = [
  [/chopp|cerve|beer|cervez/, Beer],
  [/vinho|wine|vino|drink|coquet|cocktail|cóctel|dose/, Wine],
  [/caf[eé]|coffee/, Coffee],
  [/bebida|drink|suco|juice|jugo|refri|soda|água|agua|water/, CupSoda],
  [/sobremesa|dessert|postre|doce|sweet/, IceCreamCone],
  [/bolo|torta|cake|pastel doce/, CakeSlice],
  [/salada|salad|ensalada/, Salad],
  [/pizza/, Pizza],
  [/burger|hamb[uú]rguer/, Hamburger],
  [/lanche|sandu|sandwich|s[aá]ndwich|beirute/, Sandwich],
  [/por[cç][aã]o|por[cç][oõ]es|petisc|appetizer|aperitivo|snack|frango|chicken|pollo/, Drumstick],
  [/peixe|fish|pescado|frutos do mar|seafood|mariscos/, Fish],
  [/sopa|caldo|soup/, Soup],
];
function categoryIcon(name: string) {
  const lower = name.toLocaleLowerCase();
  const Icon = CATEGORY_ICONS.find(([re]) => re.test(lower))?.[1] ?? UtensilsCrossed;
  return <Icon aria-hidden="true" />;
}

/**
 * Consulta periódica ao servidor (spec-fase2, seção 14): roda enquanto `active`
 * e a aba está visível; pausa em segundo plano e atualiza na hora ao voltar.
 */
function usePolling(fn: () => Promise<void> | void, ms: number, active: boolean, immediate: boolean) {
  useEffect(() => {
    if (!active) return;
    let timer: ReturnType<typeof setInterval> | undefined;
    const stop = () => {
      if (timer) clearInterval(timer);
      timer = undefined;
    };
    const start = () => {
      stop();
      timer = setInterval(() => void fn(), ms);
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") stop();
      else {
        void fn();
        start();
      }
    };
    if (immediate) void fn();
    if (document.visibilityState !== "hidden") start();
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("online", onVisibility);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("online", onVisibility);
    };
  }, [fn, ms, active, immediate]);
}

type SurveyPayload = {
  rating: number;
  food_rating: number | null;
  service_rating: number | null;
  wait_rating: number | null;
  tags: string[];
  comment: string;
};

function Stars({ value, onChange, label, t }: { value: number; onChange: (n: number) => void; label: string; t: Translate }) {
  return (
    <div className="survey-stars" role="radiogroup" aria-label={label}>
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} type="button" role="radio" aria-checked={value === n} aria-label={n === 1 ? t("1 estrela") : t("{n} estrelas", { n })} className={n <= value ? "on" : ""} onClick={() => onChange(n)}>
          ★
        </button>
      ))}
    </div>
  );
}

/** Pesquisa de satisfação: aparece no lugar de "Mesa fechada" para quem estava na comanda. */
function SurveyCard({
  restaurant,
  guestName,
  busy,
  result,
  onSubmit,
  onDismiss,
  t,
}: {
  restaurant: string;
  guestName: string;
  busy: boolean;
  result: { google: string | null; rating: number } | null;
  onSubmit: (payload: SurveyPayload) => Promise<void>;
  onDismiss: () => void;
  t: Translate;
}) {
  const [rating, setRating] = useState(0);
  const [extra, setExtra] = useState<{ food: number | null; service: number | null; wait: number | null }>({ food: null, service: null, wait: null });
  const [tags, setTags] = useState<string[]>([]);
  const [comment, setComment] = useState("");
  if (result)
    return (
      <section className="survey-card" role="status">
        <h2 className="font-heading text-2xl">{result.rating >= 4 ? t("Que bom!") : t("Obrigado.")}</h2>
        <p>{result.google ? t("Pode deixar sua avaliação no Google? Leva um minuto.") : t("Seu comentário vai direto para o restaurante.")}</p>
        {result.google && (
          <a href={result.google} target="_blank" rel="noopener noreferrer" className="survey-google">
            {t("Avaliar no Google")}
          </a>
        )}
      </section>
    );
  return (
    <section className="survey-card" aria-label={t("Pesquisa de satisfação")}>
      <h2 className="font-heading text-2xl">{t("Como foi sua experiência no {restaurant}?", { restaurant })}</h2>
      <p className="survey-sub">{t("{name}, sua opinião ajuda a casa a melhorar.", { name: guestName })}</p>
      <Stars t={t} value={rating} onChange={setRating} label={t("Nota geral")} />
      {rating > 0 && (
        <form
          className="survey-form"
          onSubmit={(e) => {
            e.preventDefault();
            void onSubmit({ rating, food_rating: extra.food, service_rating: extra.service, wait_rating: extra.wait, tags, comment: comment.trim() });
          }}
        >
          <div className="survey-extra">
            {([["food", t("Comida")], ["service", t("Atendimento")], ["wait", t("Tempo de espera")]] as const).map(([key, label]) => (
              <div key={key}>
                <span>{label}</span>
                <Stars t={t} value={extra[key] ?? 0} onChange={(n) => setExtra((x) => ({ ...x, [key]: n }))} label={label} />
              </div>
            ))}
          </div>
          <div className="survey-tags">
            {/* A etiqueta vai em português para o restaurante; só a tela traduz. */}
            {SURVEY_TAGS.map((tag) => (
              <button key={tag} type="button" aria-pressed={tags.includes(tag)} onClick={() => setTags((list) => (list.includes(tag) ? list.filter((x) => x !== tag) : [...list, tag]))}>
                {t(tag)}
              </button>
            ))}
          </div>
          <textarea maxLength={300} value={comment} onChange={(e) => setComment(e.target.value)} placeholder={t("Quer contar algo? (opcional)")} aria-label={t("Comentário")} />
          <small>{t("O comentário vai para o restaurante com o seu nome e a mesa.")}</small>
          <button disabled={busy} className="survey-send">
            {busy ? t("Enviando…") : t("Enviar")}
          </button>
        </form>
      )}
      <button type="button" className="survey-skip" onClick={onDismiss}>
        {t("Agora não")}
      </button>
    </section>
  );
}

export function Menu({
  slug,
  qrToken,
  initialMenu,
  consult = false,
}: {
  slug: string;
  qrToken: string;
  initialMenu?: MenuData;
  /** Raiz do domínio próprio: cardápio sem mesa, só para ver. */
  consult?: boolean;
}) {
  const base = `/api/customer/${slug}/${qrToken}`;
  const storage = `cart:${slug}:${qrToken}`;
  const [rawMenu, setMenu] = useState<MenuData | null>(initialMenu ?? null);
  const { locale, t } = useI18n(rawMenu?.languages !== false);
  const menu = useMemo(() => rawMenu && localizeMenu(rawMenu, locale), [rawMenu, locale]);
  // Relógio para itens com horário: começa nulo (o servidor decide) e anda a cada 30 s.
  const [clock, setClock] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setClock(Date.now());
    const first = setTimeout(tick, 0);
    const timer = setInterval(tick, 30_000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, []);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  // Categoria em destaque na barra de atalhos: acompanha a rolagem da página.
  const [activeCat, setActiveCat] = useState("top");
  const [showTop, setShowTop] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const railRef = useRef<HTMLElement>(null);
  const [screen, setScreen] = useState<
    "menu" | "cart" | "pin" | "tab" | "sent"
  >("menu");
  const [selected, setSelected] = useState<MenuItem | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [modifiers, setModifiers] = useState<string[]>([]);
  const [quantity, setQuantity] = useState(1);
  const [note, setNote] = useState("");
  const [cart, setCart] = useState<CartLine[]>([]);
  const [pin, setPin] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const [orders, setOrders] = useState<CustomerOrder[]>([]);
  const [guests, setGuests] = useState<SplitGuest[]>([]);
  const [totals, setTotals] = useState<TabTotals | null>(null);
  const [me, setMe] = useState<string | null>(null);
  const [estimate, setEstimate] = useState(0);
  const [callSheet, setCallSheet] = useState(false);
  // Sugestões (pedido dos sócios, 13/11): "Combina com" depois de pôr um prato
  // no carrinho e sobremesa quando o cliente pede a conta (uma vez por visita).
  const [pairFor, setPairFor] = useState<MenuItem | null>(null);
  const [dessertSheet, setDessertSheet] = useState(false);
  const [added, setAdded] = useState<string[]>([]);
  const dessertOffered = useRef(false);
  const [callNote, setCallNote] = useState("");
  const [callDone, setCallDone] = useState<ServiceCallKind | null>(null);
  const [updatedAt, setUpdatedAt] = useState<number | null>(null);
  const [offline, setOffline] = useState(false);
  const [now, setNow] = useState(0);
  const [surveyDismissed, setSurveyDismissed] = useState(false);
  const [surveyResult, setSurveyResult] = useState<{ google: string | null; rating: number } | null>(null);
  const pendingRequest = useRef<string | null>(null);
  const surveyTab = menu?.survey?.tab_id;
  useEffect(() => {
    // "Agora não" vale até fechar o navegador.
    try {
      if (surveyTab && sessionStorage.getItem(`survey:${surveyTab}`) === "1") {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setSurveyDismissed(true);
      }
    } catch {
      /* sem armazenamento */
    }
  }, [surveyTab]);
  const cartReady = useRef(false);
  useEffect(() => {
    if (!selected) return;
    const previous = document.activeElement as HTMLElement | null;
    const dialog = document.querySelector<HTMLElement>('[role="dialog"]');
    const controls = () =>
      Array.from(
        dialog?.querySelectorAll<HTMLElement>(
          'button:not(:disabled), input:not(:disabled), textarea:not(:disabled), [tabindex="0"]',
        ) ?? [],
      );
    controls()[0]?.focus();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setSelected(null);
      if (event.key !== "Tab") return;
      const elements = controls();
      const first = elements[0],
        last = elements.at(-1);
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    };
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("keydown", handleKey);
      document.body.style.overflow = overflow;
      previous?.focus();
    };
  }, [selected]);
  const categoryKey = menu?.categories.map((c) => c.id).join() ?? "";
  useEffect(() => {
    if (screen !== "menu") return;
    let frame = 0;
    const measure = () => {
      frame = 0;
      setShowTop(window.scrollY > 500);
      setScrolled(window.scrollY > 24);
      const header = document.querySelector<HTMLElement>(".cx-topbar")?.offsetHeight ?? 0;
      let current = "top";
      for (const section of document.querySelectorAll<HTMLElement>("[data-cat]"))
        if (section.getBoundingClientRect().top - header - 40 <= 0) current = section.dataset.cat ?? current;
      setActiveCat(current);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [screen, categoryKey, search]);
  useEffect(() => {
    // Mantém a categoria ativa visível na barra horizontal.
    const rail = railRef.current;
    const chip = rail?.querySelector<HTMLElement>(`[data-chip="${activeCat}"]`);
    if (rail && chip)
      rail.scrollTo({ left: chip.offsetLeft - rail.clientWidth / 2 + chip.offsetWidth / 2, behavior: "smooth" });
  }, [activeCat]);
  const goTo = (id: string) => {
    setActiveCat(id);
    if (id === "top") window.scrollTo({ top: 0, behavior: "smooth" });
    else document.getElementById(`cat-${id}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const refresh = useCallback(async () => {
    if (consult) return;
    try {
      const response = await fetch(`/api/menu/${slug}/${qrToken}`);
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setMenu(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível carregar o cardápio");
    }
  }, [slug, qrToken, consult]);
  useEffect(() => {
    const initial = setTimeout(() => {
      setHydrated(true);
      if (!initialMenu) void refresh();
      try {
        const schema = z
          .array(
            z.object({
              key: z.uuid(),
              item_id: z.uuid(),
              quantity: z.number().int().min(1).max(99),
              note: z.string().max(200),
              modifier_ids: z.array(z.uuid()).max(50),
              shared: z.boolean().default(false),
            }),
          )
          .max(50);
        const saved = schema.safeParse(
          JSON.parse(localStorage.getItem(storage) || "[]"),
        );
        if (saved.success) setCart(saved.data);
        setName(localStorage.getItem(NAME_STORAGE)?.slice(0, 40) ?? "");
      } catch {
        /* discard corrupt local cart */
      }
      cartReady.current = true;
    }, 0);
    return () => clearTimeout(initial);
  }, [refresh, storage, initialMenu]);
  // Cardápio (status dos pedidos, esgotados, chamadas): a cada 5 s, pausa em segundo plano.
  usePolling(refresh, 5_000, !consult, false);
  useEffect(() => {
    if (cartReady.current) localStorage.setItem(storage, JSON.stringify(cart));
  }, [cart, storage]);
  const updateTab = useCallback(async () => {
    try {
      const response = await fetch(base);
      const data = await response.json();
      if (!response.ok) {
        setError(data.error);
        if (response.status === 401) setScreen("pin");
        return;
      }
      setOrders(data.orders);
      setGuests(data.guests);
      setTotals(data.totals ?? null);
      setMe(data.me);
      setUpdatedAt(Date.now());
      setOffline(false);
    } catch {
      setOffline(true);
    }
  }, [base]);
  // Comanda da mesa aberta e visível: a cada 3 s (spec-fase2, seção 14).
  usePolling(updateTab, 3_000, screen === "tab", true);
  useEffect(() => {
    if (screen !== "tab") return;
    const timer = setInterval(() => setNow(Date.now()), 1_000);
    return () => clearInterval(timer);
  }, [screen]);
  const post = async (body: unknown) => {
    const response = await fetch(base, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await response.json();
    if (!response.ok) {
      if (response.status === 401 && screen !== "pin") setScreen("pin");
      throw new Error(data.error);
    }
    return data;
  };
  const run = async (action: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Tente novamente");
    } finally {
      setBusy(false);
    }
  };
  const itemFor = (line: CartLine) =>
    menu?.items.find((i) => i.id === line.item_id);
  // Item bloqueado ou fora do horário (módulo de bloqueios): aparece apagado.
  const blockedWhy = (item: MenuItem) => {
    if (clock === null) return null;
    const why = unavailable(item, menu?.categories.find((c) => c.id === item.category_id), new Date(clock));
    if (!why) return null;
    return why.kind === "hours"
      ? t("Disponível das {from} às {until}", { from: why.from, until: why.until })
      : why.reason || t("Indisponível no momento");
  };
  // Pedido pausado pelo restaurante ou mesa bloqueada: o cardápio fica para ver.
  const orderingStopped = !!menu?.paused || !!menu?.tab_blocked;
  const unitPrice = (item: MenuItem, ids: string[]) =>
    item.price_cents +
    item.modifier_groups
      .flatMap((g) => g.modifiers)
      .filter((m) => ids.includes(m.id))
      .reduce((sum, m) => sum + m.price_cents, 0);
  const total = cart.reduce((sum, line) => {
    const item = itemFor(line);
    return (
      sum + (item ? unitPrice(item, line.modifier_ids) * line.quantity : 0)
    );
  }, 0);
  const openItem = (item: MenuItem, line?: CartLine) => {
    setSelected(item);
    setEditing(line?.key ?? null);
    setModifiers(line?.modifier_ids ?? []);
    setQuantity(line?.quantity ?? 1);
    setNote(line?.note ?? "");
    setError("");
  };
  const orderable = (i: MenuItem | undefined): i is MenuItem => !!i && !blockedWhy(i) && i.stock_left !== 0;
  const pairOptions = (item: MenuItem) =>
    (item.pairs ?? []).map((id) => menu?.items.find((i) => i.id === id)).filter(orderable);
  const dessertOptions = () => {
    const categories = new Set((menu?.categories ?? []).filter((c) => c.suggest_at_bill).map((c) => c.id));
    return (menu?.items ?? [])
      .filter((i) => categories.has(i.category_id) && orderable(i))
      .toSorted((a, b) => Number(b.featured) - Number(a.featured))
      .slice(0, 6);
  };
  /** Põe 1 unidade no carrinho; item com escolha obrigatória abre o detalhe. */
  const quickAdd = (item: MenuItem) => {
    if (item.modifier_groups.some((g) => g.min_select > 0)) {
      setPairFor(null);
      setDessertSheet(false);
      openItem(item);
      return;
    }
    setCart((previous) => [
      ...previous,
      { key: crypto.randomUUID(), item_id: item.id, quantity: 1, note: "", modifier_ids: [], shared: false },
    ]);
    setAdded((list) => [...list, item.id]);
  };
  const closePairs = () => {
    setPairFor(null);
    setAdded([]);
    if (!menu?.authorized) setScreen("pin");
  };
  const add = () => {
    if (!selected) return;
    for (const g of selected.modifier_groups) {
      const count = g.modifiers.filter((m) => modifiers.includes(m.id)).length;
      if (count < g.min_select || count > g.max_select) {
        setError(
          t("Escolha de {min} a {max} opções em {group}", { min: g.min_select, max: g.max_select, group: g.name }),
        );
        return;
      }
    }
    const line = {
      key: editing ?? crypto.randomUUID(),
      item_id: selected.id,
      quantity,
      note,
      modifier_ids: modifiers,
      shared: cart.find((l) => l.key === editing)?.shared ?? false,
    };
    setCart((previous) =>
      editing
        ? previous.map((l) => (l.key === editing ? line : l))
        : [...previous, line],
    );
    pendingRequest.current = null;
    setSelected(null);
    if (!editing && pairOptions(selected).length) {
      setAdded([]);
      setPairFor(selected);
      return;
    }
    if (!menu?.authorized) setScreen("pin");
  };
  if (!menu)
    return (
      <main className="mx-auto max-w-lg p-8 text-center">
        <UtensilsCrossed className="mx-auto mb-5" />
        <h1 className="font-heading text-3xl">{t("Seu cardápio")}</h1>
        <p role="status" className="mt-5">
          {error ? t(error) : t("Preparando uma boa experiência…")}
        </p>
        {error && (
          <button className="mt-5 underline" onClick={refresh}>
            {t("Tentar novamente")}
          </button>
        )}
      </main>
    );
  const brand = restaurantBrand(menu.restaurant);
  // Restaurante pode dispensar o PIN (spec-fase3.md, seção 4): aí só o nome.
  const needsPin = menu.pin_required !== false;
  const query = search.trim().toLocaleLowerCase();
  const matches = (i: MenuItem) => !query || `${i.name} ${i.description}`.toLocaleLowerCase().includes(query);
  const sections = menu.categories
    .map((category) => ({ category, items: menu.items.filter((i) => i.category_id === category.id && matches(i)) }))
    .filter((s) => s.items.length > 0);
  const featured = menu.items.filter((i) => i.featured);
  // Barra de atalhos no rodapé (cardápio, comanda, garçom): só com mesa e sem pesquisa na tela.
  const showNav = !(menu.survey && !surveyDismissed && !menu.open) && !menu.suspended && !consult;
  const style = {
    "--brand": brand.primary_color,
    "--menu-background": menu.restaurant.background_color || "#fff8ec",
    "--brand-foreground": brandForeground(brand.primary_color),
  } as CSSProperties;
  const back = () => {
    setScreen("menu");
    setError("");
  };
  const split = splitTab(guests, orders);
  const people = split.people.toSorted(
    (a, b) => Number(b.id === me) - Number(a.id === me),
  );
  const ordersOf = (id: string | null) =>
    orders.filter(
      (o) => (guests.some((g) => g.id === o.guest_id) ? o.guest_id : null) === id,
    );
  const primary =
    "rounded-[14px] bg-primary px-5 py-4 font-semibold text-primary-foreground disabled:opacity-50";
  const myCalls = (menu.calls ?? []).filter((c) => c.mine);
  const billAsked = myCalls.some((c) => c.kind === "conta");
  // Mesa em fechamento: alguém pediu a conta ou já houve pagamento.
  const closing = (menu.calls ?? []).some((c) => c.kind === "conta") || (totals?.paid_cents ?? 0) > 0;
  const callWaiter = (kind: ServiceCallKind, note?: string) =>
    run(async () => {
      await post({ action: "call", kind, note });
      setCallSheet(false);
      setCallNote("");
      setCallDone(kind);
      await refresh();
    });
  const askBill = () => {
    if (!dessertOffered.current && !orderingStopped && dessertOptions().length) {
      dessertOffered.current = true;
      setCallSheet(false);
      setAdded([]);
      setDessertSheet(true);
      return;
    }
    void callWaiter("conta");
  };
  const CALL_DONE: Record<ServiceCallKind, string> = {
    garcom: t("Avisamos o garçom. Ele vem até a mesa."),
    conta: t("Avisamos o garçom. Ele vem até a mesa para fechar."),
    ajuda: t("Avisamos o garçom. Ele vem até a mesa."),
  };
  return (
    <main
      style={style}
      className={`brand-scope customer-screen screen-${screen} ${menuHeading.variable} ${menuText.variable} mx-auto min-h-screen w-full ${
        screen === "menu"
          ? `cx-menu ${scrolled ? "cx-scrolled" : ""} ${showNav ? "cx-has-nav" : ""} ${cart.length > 0 && menu.open ? "cx-has-cart" : ""}`
          : "max-w-xl pb-28"
      }`}
    >
      {error && (
        <div
          role="alert"
          className="sticky top-0 z-50 flex items-center justify-between bg-destructive p-4 text-white"
        >
          {t(error)}
          <button aria-label={t("Fechar aviso")} onClick={() => setError("")}>
            <X />
          </button>
        </div>
      )}
      {screen === "menu" && (
        <>
          {/* Capa do restaurante só de fundo, atrás do topo: não ocupa espaço no layout. */}
          {menu.restaurant.cover_url && (
            <div className="cx-cover" aria-hidden="true">
              <MenuPhoto slug={slug}
                src={menu.restaurant.cover_url}
                alt={t("Salão do restaurante")}
                fill
                priority
                sizes="100vw"
                className="object-cover"
              />
            </div>
          )}
          <header className="cx-topbar">
            <div className="cx-topbar-inner">
              {menu.restaurant.logo_url ? (
                <MenuPhoto slug={slug}
                  src={menu.restaurant.logo_url}
                  alt={t("Logo {name}", { name: menu.restaurant.name })}
                  width={116}
                  height={116}
                  priority
                  className="cx-logo"
                />
              ) : (
                <span className="cx-logo cx-logo-text" aria-hidden="true">
                  {menu.restaurant.name.slice(0, 1)}
                </span>
              )}
              <label className="cx-search">
                <Search size={19} aria-hidden="true" />
                <input
                  type="search"
                  disabled={!hydrated}
                  aria-label={t("Buscar no cardápio")}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={t("Busque pratos, bebidas, ingredientes…")}
                />
              </label>
            </div>
            <nav ref={railRef} aria-label={t("Categorias")} className="cx-rail">
              {[{ id: "top", name: t("Todos") }, ...sections.map((s) => s.category)].map((c) => (
                <button
                  key={c.id}
                  type="button"
                  data-chip={c.id}
                  aria-current={activeCat === c.id ? "true" : undefined}
                  onClick={() => goTo(c.id)}
                  className={`cx-chip ${activeCat === c.id ? "active" : ""}`}
                >
                  {c.name}
                </button>
              ))}
            </nav>
          </header>
          {/* Linha fina com mesa, nome e idioma: a busca fica com a largura toda no topo fixo. */}
          <div className="cx-tablebar">
            <span className="cx-kicker">
              {menu.table ? t("Mesa {label}", { label: menu.table.label }) : t("Cardápio para consulta")}
            </span>
            <h1>{menu.restaurant.name}</h1>
            {menu.languages !== false && <LanguageSwitcher compact className="cx-lang" />}
          </div>
          <div className="cx-paper">
            {(myCalls.length > 0 || callDone) && (
              <div className="call-banner" role="status">
                <Bell size={18} />
                <div>
                  <b>{CALL_DONE[myCalls[0]?.kind ?? callDone ?? "garcom"]}</b>
                  {myCalls.length > 0 ? (
                    <small>
                      {myCalls.map((c) => t(CALL_LABELS[c.kind])).join(" • ")} •{" "}
                      {t("às {time}", { time: formatTime(locale, myCalls[0].created_at) })}
                    </small>
                  ) : (
                    <small>{t("Chamada atendida.")}</small>
                  )}
                </div>
                {myCalls.length > 0 ? (
                  <button
                    disabled={busy}
                    onClick={() =>
                      void run(async () => {
                        for (const c of myCalls) await post({ action: "cancel_call", call_id: c.id });
                        setCallDone(null);
                        await refresh();
                      })
                    }
                  >
                    {t("Cancelar chamada")}
                  </button>
                ) : (
                  <button onClick={() => setCallDone(null)} aria-label={t("Fechar aviso da chamada")}>
                    <X size={16} />
                  </button>
                )}
              </div>
            )}
            {menu.suspended && (
              <section className="survey-card" role="alert">
                <h2 className="font-heading text-2xl">{t("Cardápio temporariamente indisponível")}</h2>
                <p className="survey-sub">{t("O restaurante está resolvendo uma pendência com o sistema. Chame alguém da equipe para fazer seu pedido.")}</p>
              </section>
            )}
            {menu.open && menu.paused && (
              <div className="order-stop-banner" role="status">
                <PauseCircle size={20} />
                <div>
                  <b>{t("Pedidos pausados no momento")}</b>
                  <small>{menu.paused.reason || t("O restaurante volta a receber pedidos em instantes. Você pode olhar o cardápio.")}</small>
                </div>
              </div>
            )}
            {menu.open && !menu.paused && menu.tab_blocked && (
              <div className="order-stop-banner" role="status">
                <Ban size={20} />
                <div>
                  <b>{t("Novos pedidos desta mesa estão bloqueados")}</b>
                  <small>{t("Chame o garçom para continuar.")}</small>
                </div>
              </div>
            )}
            {!menu.open && menu.survey && !surveyDismissed && (
              <SurveyCard
                restaurant={menu.restaurant.name}
                guestName={menu.survey.guest_name}
                busy={busy}
                onSubmit={(payload) =>
                  run(async () => {
                    const data = await post({ action: "survey", ...payload });
                    setSurveyResult({ google: data.google_review_url ?? null, rating: payload.rating });
                  })
                }
                result={surveyResult}
                t={t}
                onDismiss={() => {
                  setSurveyDismissed(true);
                  try {
                    sessionStorage.setItem(`survey:${menu.survey!.tab_id}`, "1");
                  } catch {
                    /* só conveniência */
                  }
                }}
              />
            )}
            {consult && !menu.suspended && (
              <p className="closed-table-notice">{t("Para pedir, escaneie o QR code da sua mesa.")}</p>
            )}
            {!menu.open && !menu.suspended && !consult && (
              <p className="closed-table-notice">
                {t("Chame o garçom para abrir a mesa")}
              </p>
            )}
            {!query && featured.length > 0 && (
              <section className="cx-section">
                <div className="cx-section-title">
                  <i><Flame aria-hidden="true" /></i>
                  <h2>{t("Destaques da casa")}</h2>
                </div>
                <div className="cx-featured-strip">
                  {featured.map((i) => (
                    <button
                      key={i.id}
                      onClick={() => openItem(i)}
                      className={`cx-featured-card ${blockedWhy(i) ? "item-unavailable" : ""}`}
                    >
                      {i.photo_url && (
                        <MenuPhoto slug={slug}
                          src={i.photo_url}
                          alt={i.name}
                          fill
                          sizes="(max-width: 700px) 76vw, 360px"
                          className="object-cover"
                        />
                      )}
                      <span className="cx-featured-info">
                        <span>{blockedWhy(i) ?? money(i.price_cents)}</span>
                        <h3>{i.name}</h3>
                      </span>
                    </button>
                  ))}
                </div>
              </section>
            )}
            {sections.map(({ category: c, items }) => (
              <section key={c.id} id={`cat-${c.id}`} data-cat={c.id} className="cx-section">
                <div className="cx-section-title">
                  <i>{categoryIcon(c.name)}</i>
                  <h2>{c.name}</h2>
                </div>
                <div className="cx-dish-grid">
                  {items.map((i) => {
                    const why = blockedWhy(i);
                    const lowStock = i.stock_left != null && i.stock_left > 0 && i.stock_left <= 5;
                    const eyebrow =
                      why ??
                      (lowStock ? (i.stock_left === 1 ? t("Última unidade") : t("Últimas {n} unidades", { n: i.stock_left! })) : null);
                    return (
                      <button
                        key={i.id}
                        onClick={() => openItem(i)}
                        className={`cx-dish ${why ? "item-unavailable" : ""}`}
                      >
                        {i.photo_url && (
                          <span className="cx-dish-media">
                            <MenuPhoto slug={slug}
                              src={i.photo_url}
                              alt={i.name}
                              fill
                              sizes="(max-width: 700px) 100vw, (max-width: 1024px) 50vw, 380px"
                              className="object-cover"
                            />
                            {i.featured && <span className="cx-flag">{t("Destaque")}</span>}
                          </span>
                        )}
                        <span className="cx-dish-body">
                          {eyebrow && <span className="cx-eyebrow">{eyebrow}</span>}
                          <h3>{i.name}</h3>
                          {i.description && <span className="cx-desc">{i.description}</span>}
                          <span className="cx-price-row">
                            <span className="cx-price-pill">
                              <strong>{money(i.price_cents)}</strong>
                            </span>
                            {!why && menu.open && !orderingStopped && (
                              <span className="cx-add">
                                <Plus size={16} aria-hidden="true" />
                                {t("Adicionar")}
                              </span>
                            )}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>
            ))}
            {query && !sections.length && <p className="cx-empty">{t("Nenhum item encontrado.")}</p>}
            <footer className="cx-footer">
              {brand.logo_url && (
                <MenuPhoto slug={slug}
                  src={brand.logo_url}
                  alt={brand.brand_name}
                  width={80}
                  height={40}
                  className="mx-auto mb-2 object-contain"
                />
              )}
              {t("Por {brand}", { brand: brand.brand_name })}
            </footer>
          </div>
          {showNav && (
            <nav className="cx-bottom-nav" aria-label={t("Atalhos")}>
              <button type="button" onClick={() => goTo("top")}>
                <UtensilsCrossed aria-hidden="true" />
                {t("Cardápio")}
              </button>
              {menu.authorized && (
                <button type="button" onClick={() => setScreen("tab")}>
                  <ReceiptText aria-hidden="true" />
                  {t("Minha comanda")}
                </button>
              )}
              <button
                type="button"
                disabled={busy}
                aria-label={menu.open ? t("Chamar garçom") : t("Chamar garçom para abrir a mesa")}
                onClick={() =>
                  menu.open && menu.authorized ? setCallSheet(true) : void callWaiter("garcom")
                }
              >
                <Bell aria-hidden="true" />
                {t("Chamar garçom")}
              </button>
            </nav>
          )}
          {showTop && (
            <button type="button" className="cx-back-top" aria-label={t("Voltar ao topo")} onClick={() => goTo("top")}>
              <ChevronUp size={24} />
            </button>
          )}
          {callSheet && (
            <div className="call-sheet-backdrop" role="dialog" aria-modal="true" aria-label={t("Chamar garçom")}>
              <section className="call-sheet">
                <header>
                  <h2 className="font-heading text-2xl">{t("Como podemos ajudar?")}</h2>
                  <button aria-label={t("Fechar")} onClick={() => setCallSheet(false)}>
                    <X />
                  </button>
                </header>
                <button className="call-option" disabled={busy} onClick={() => void callWaiter("garcom")}>
                  <Bell size={20} />
                  <span><b>{t("Chamar garçom")}</b><small>{t("Alguém vem até a mesa.")}</small></span>
                </button>
                <button className="call-option" disabled={busy} onClick={askBill}>
                  <Check size={20} />
                  <span><b>{t("Pedir a conta")}</b><small>{t("Avisa que a mesa quer fechar. O garçom traz a conta.")}</small></span>
                </button>
                <form
                  className="call-option call-other"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void callWaiter("ajuda", callNote.trim());
                  }}
                >
                  <label>
                    <b>{t("Outro")}</b>
                    <input
                      maxLength={80}
                      placeholder={t("Ex.: mais guardanapos")}
                      value={callNote}
                      onChange={(e) => setCallNote(e.target.value)}
                      aria-label={t("Mensagem para o garçom")}
                    />
                  </label>
                  <button disabled={busy || !callNote.trim()} className={primary}>
                    {t("Enviar")}
                  </button>
                </form>
              </section>
            </div>
          )}
          {cart.length > 0 && menu.open && (
            <button
              type="button"
              className="cx-cart-bar"
              onClick={() => setScreen(menu.authorized ? "cart" : "pin")}
            >
              <span>
                <ShoppingBag size={19} aria-hidden="true" />
                {t("Ver pedido • {n} itens", { n: cart.reduce((n, l) => n + l.quantity, 0) })}
              </span>
              <strong>
                {money(total)} <ChevronRight size={18} aria-hidden="true" />
              </strong>
            </button>
          )}
        </>
      )}
      {screen !== "menu" && (
        <header className="customer-subheader flex items-center gap-4 p-5">
          <button aria-label={t("Voltar ao cardápio")} onClick={back}>
            <ArrowLeft />
          </button>
          <span>
            {menu.table ? `${t("Mesa {label}", { label: menu.table.label })} • ` : ""}{menu.restaurant.name}
          </span>
          {menu.languages !== false && <LanguageSwitcher compact className="ml-auto" />}
        </header>
      )}
      {screen === "pin" && (
        <section className="pin-screen text-center">
          <BrandMark className="pin-brand text-primary" />
          <h1 className="font-heading text-3xl">{needsPin ? t("Digite o código da mesa") : t("Qual é o seu nome?")}</h1>
          <p className="my-4 text-muted-foreground">
            {needsPin
              ? t("Peça o código de 4 dígitos ao garçom. Com o seu nome, cada pessoa da mesa vê a sua parte da conta.")
              : t("Com o seu nome, cada pessoa da mesa vê a sua parte da conta.")}
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void run(async () => {
                await post({ action: "pin", pin: needsPin ? pin : "", name: name.trim() });
                try {
                  localStorage.setItem(NAME_STORAGE, name.trim());
                } catch {
                  /* name is only a convenience */
                }
                setPin("");
                await refresh();
                setScreen(cart.length ? "cart" : "menu");
              });
            }}
          >
            <label className="pin-name">
              <span>{t("Seu nome")}</span>
              <input
                autoFocus={!name}
                required
                maxLength={40}
                autoComplete="given-name"
                placeholder={t("Como te chamam na mesa?")}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            {needsPin && (
              <>
              <div className="pin-input-wrap"><div className="pin-boxes" aria-hidden="true">{Array.from({length:4}, (_,i) => <span className={pin.length === i ? "active" : ""} key={i}>{pin[i] || ""}</span>)}</div><input
                aria-label={t("Código de 4 dígitos")}
                autoFocus={!!name}
                inputMode="none"
                autoComplete="one-time-code"
                maxLength={4}
                pattern="[0-9]{4}"
                required
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
                className="pin-native-input"
              /></div>
              <div className="pin-keypad">
                {["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "⌫"].map(
                  (digit, index) => (
                    <button
                      key={index}
                      type="button"
                      aria-label={
                        digit === "⌫" ? t("Apagar dígito") : digit || t("Espaço")
                      }
                      disabled={!digit || busy}
                      onClick={() =>
                        setPin((p) =>
                          digit === "⌫"
                            ? p.slice(0, -1)
                            : (p + digit).slice(0, 4),
                        )
                      }
                      className="rounded-2xl bg-card py-4 text-2xl"
                    >
                      {digit}
                    </button>
                  ),
                )}
              </div>
              </>
            )}
            <button
              disabled={busy || (needsPin && pin.length !== 4) || !name.trim()}
              className={`${primary} pin-submit mt-6 w-full ${needsPin && pin.length < 4 ? "invisible" : ""}`}
            >
              {busy ? t("Conferindo…") : needsPin ? t("Confirmar código") : t("Entrar na mesa")}
            </button>
          </form>
        </section>
      )}
      {screen === "cart" && (
        <section className="p-5">
          <h1 className="mb-6 font-heading text-3xl">{t("Seu pedido")}</h1>
          {cart.length === 0 && <p>{t("Seu carrinho está vazio.")}</p>}
          <div className="space-y-3">
            {cart.map((line) => {
              const item = itemFor(line);
              return (
                <article key={line.key} className="rounded-[20px] bg-card p-5">
                  <h2 className="font-heading text-xl">
                    {line.quantity}× {item?.name || t("Item indisponível")}
                  </h2>
                  {item && blockedWhy(item) && <p className="item-unavailable-note">{blockedWhy(item)}</p>}
                  <p className="text-sm text-muted-foreground">
                    {item?.modifier_groups
                      .flatMap((g) => g.modifiers)
                      .filter((m) => line.modifier_ids.includes(m.id))
                      .map((m) => m.name)
                      .join(" • ")}
                  </p>
                  {line.note && <p className="my-2 text-sm">{line.note}</p>}
                  <label className="cart-shared">
                    <input
                      type="checkbox"
                      checked={line.shared}
                      onChange={(e) => {
                        const shared = e.target.checked;
                        setCart((c) =>
                          c.map((l) => (l.key === line.key ? { ...l, shared } : l)),
                        );
                        pendingRequest.current = null;
                      }}
                      className="h-5 w-5 accent-primary"
                    />
                    <span>
                      {t("Dividir com a mesa")}
                      <small>
                        {t("O valor é dividido entre todos que já estão na comanda.")}
                      </small>
                    </span>
                  </label>
                  <div className="mt-4 flex items-center justify-between">
                    <b>
                      {item
                        ? money(
                            unitPrice(item, line.modifier_ids) * line.quantity,
                          )
                        : t("Esgotado")}
                    </b>
                    <div className="flex gap-4">
                      {item && (
                        <button
                          className="underline"
                          onClick={() => openItem(item, line)}
                        >
                          {t("Editar")}
                        </button>
                      )}
                      <button
                        className="text-destructive underline"
                        onClick={() => {
                          setCart((c) => c.filter((l) => l.key !== line.key));
                          pendingRequest.current = null;
                        }}
                      >
                        {t("Remover")}
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
          <div className="my-6 flex justify-between text-xl">
            <span>{t("Total")}</span>
            <b>{money(total)}</b>
          </div>
          {orderingStopped && (
            <p className="item-unavailable-note mb-4" role="status">
              {menu.paused
                ? menu.paused.reason || t("Pedidos pausados no momento")
                : t("Novos pedidos desta mesa estão bloqueados")}
            </p>
          )}
          <button
            className={`${primary} w-full`}
            disabled={
              busy ||
              !cart.length ||
              cart.some((l) => { const item = itemFor(l); return !item || !!blockedWhy(item); }) ||
              !menu.open ||
              orderingStopped
            }
            onClick={() =>
              void run(async () => {
                pendingRequest.current ??= crypto.randomUUID();
                const data = await post({
                  action: "order",
                  request_id: pendingRequest.current,
                  items: cart.map(
                    ({ item_id, quantity, note, modifier_ids, shared }) => ({
                      item_id,
                      quantity,
                      note,
                      modifier_ids,
                      shared,
                    }),
                  ),
                });
                setEstimate(data.prep_minutes || 10);
                setCart([]);
                pendingRequest.current = null;
                setScreen("sent");
                void refresh();
              })
            }
          >
            {busy ? t("Enviando…") : t("Enviar pedido")}
          </button>
          <p className="mt-4 text-center text-sm text-muted-foreground">
            {t("Confira os itens e as observações antes de enviar.")}
          </p>
        </section>
      )}
      {screen === "sent" && (
        <section className="p-8 text-center">
          <div className="mx-auto my-12 flex h-24 w-24 animate-in zoom-in items-center justify-center rounded-full bg-success text-white">
            <Check size={48} />
          </div>
          <h1 className="font-heading text-4xl">{t("Pedido enviado!")}</h1>
          <p className="my-5 text-muted-foreground">
            {t("A cozinha já recebeu seu pedido.")}
            <br />
            {t("Previsão: cerca de {n} minutos.", { n: estimate })}
          </p>
          <button
            className={`${primary} w-full`}
            onClick={() => setScreen("tab")}
          >
            {t("Acompanhar minha comanda")}
          </button>
          <button className="mt-6 underline" onClick={back}>
            {t("Pedir mais")}
          </button>
        </section>
      )}
      {screen === "tab" && (
        <section className="customer-tab p-5" data-tagline={t("Boa comida, bons momentos.")}>
          <h1 className="font-heading text-3xl">{t("Comanda da mesa")}</h1><p className="tab-subtitle">{t("Cada pessoa vê o que pediu e a sua parte da conta.")}</p>
          <div className="space-y-8">
            {people.map((person) => (
            <div key={person.id ?? "sem-nome"} className="tab-person">
              <header className="tab-person-header">
                <div>
                  <h2>{person.id === me ? t("Você • {name}", { name: person.name }) : person.id === null ? t(person.name) : person.name}</h2>
                  {person.shared_cents > 0 && (
                    <small>{t("Inclui {value} de itens divididos", { value: money(person.shared_cents) })}</small>
                  )}
                </div>
                <div>
                  <b>{money(person.due_cents)}</b>
                  {person.settled || (totals && totals.due_cents > 0 && totals.balance_cents <= 0) ? (
                    <span className="tab-person-status paid">{t("Pago")}</span>
                  ) : person.paid_cents !== null ? (
                    <span className="tab-person-status due">{t("Falta {value}", { value: money(person.balance_cents) })}</span>
                  ) : null}
                </div>
              </header>
              {!ordersOf(person.id).length && (
                <p className="text-sm text-muted-foreground">{t("Ainda não pediu nada.")}</p>
              )}
              <div className="space-y-4">
            {groupOrders(ordersOf(person.id)).map((group) => {
              const activeOrders = group.orders.filter((o) => o.status !== "cancelado");
              const STATUS_PT: Record<string, string> = { recebido: t("Recebido"), em_preparo: t("Em preparo"), pronto: t("Pronto"), entregue: t("Entregue"), cancelado: t("Cancelado") };
              const mine = group.orders.every((o) => o.guest_id === me);
              const canCancelAll = mine && activeOrders.length > 0 && activeOrders.every((o) => o.status === "recebido");
              return (
              <article key={group.key} className="customer-order rounded-[20px] bg-card p-5"><header><h2>{group.status === "entregue" ? t("Pedido anterior") : group.status === "cancelado" ? t("Pedido cancelado") : t("Pedido em andamento")}</h2><small>#{group.key.slice(0,5).toUpperCase()}</small></header>
                <div className="mb-4 flex justify-between">
                  <span className="text-sm text-muted-foreground">
                    {formatTime(locale, group.created_at)}
                  </span>
                  <b>{money(group.total_cents)}</b>
                </div>
                {group.status === "cancelado" ? (
                  <p className="text-destructive">{t("Cancelado")}</p>
                ) : (
                  <ol className="order-timeline">
                    {["recebido", "em_preparo", "pronto", "entregue"].map(
                      (status, index, all) => (
                        <li
                          key={status}
                          className={
                            all.indexOf(group.status) >= index
                              ? "text-primary"
                              : "text-muted-foreground"
                          }
                        >
                          <span className={`timeline-icon ${all.indexOf(group.status) >= index ? "complete" : ""}`}>{index === 0 ? <Check/> : index === 1 ? <ChefHat/> : index === 2 ? <Bell/> : <ShoppingBag/>}</span>
                          {STATUS_PT[status]}
                        </li>
                      ),
                    )}
                  </ol>
                )}
                {activeOrders.length > 1 && (
                  <p className="station-status" aria-label={t("Status por setor")}>
                    {activeOrders.map((o) => (
                      <span key={o.id}><b>{t(STATION_LABELS[o.station ?? "cozinha"])}:</b> {STATUS_PT[o.status]}</span>
                    ))}
                  </p>
                )}
                {group.items.map((i) => {
                  // O pedido guarda o nome em português; o cardápio dá a foto e o nome no idioma.
                  const source = menu.items.find((item) => item.id === i.menu_item_id) ?? rawMenu?.items.find((item) => item.name === i.name_snapshot);
                  const shown = (source && menu.items.find((item) => item.id === source.id)?.name) || i.name_snapshot;
                  return (
                  <div key={i.id} className={`tab-order-item ${i.cancelled_at ? "tab-order-item-cancelled" : ""}`}>{source?.photo_url && <div className="tab-item-photo"><MenuPhoto slug={slug} src={source.photo_url} alt={shown} width={85} height={75}/></div>}<div><p className="tab-item-title">
                      {i.quantity}× {shown}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {i.cancelled_at
                        ? t("Cancelado")
                        : [
                            i.modifiers_snapshot.map((m) => m.name).join(" • "),
                            i.note,
                            i.shared ? t("Dividido com a mesa") : "",
                            activeOrders.length > 1 && i.station ? t(STATION_LABELS[i.station]) : "",
                          ].filter(Boolean).join(" • ")}
                    </p>
                    {!i.cancelled_at && mine && group.orders.find((o) => o.id === i.order_id)?.status === "recebido" && group.items.filter((x) => !x.cancelled_at).length > 1 && (
                      <button
                        disabled={busy}
                        className="mt-1 text-xs text-destructive underline"
                        aria-label={t("Cancelar item {name}", { name: shown })}
                        onClick={() =>
                          void run(async () => {
                            await post({ action: "cancel_item", item_id: i.id });
                            setOrders((o) =>
                              o.map((x) =>
                                x.id === i.order_id
                                  ? {
                                      ...x,
                                      total_cents: x.total_cents - i.unit_price_cents * i.quantity,
                                      order_items: x.order_items.map((y) =>
                                        y.id === i.id ? { ...y, cancelled_at: new Date().toISOString() } : y,
                                      ),
                                    }
                                  : x,
                              ),
                            );
                            await updateTab();
                          })
                        }
                      >
                        {t("Cancelar item")}
                      </button>
                    )}</div><b>{money(i.unit_price_cents * i.quantity)}</b>
                  </div>
                  );
                })}
                {["recebido", "em_preparo"].includes(group.status) && (
                  <p className="tab-estimate"><Clock size={19}/>
                    {t("Previsão: cerca de {n} min", { n: group.prep_minutes })}
                  </p>
                )}
                {canCancelAll && (
                  <button
                    disabled={busy}
                    className="mt-4 text-sm text-destructive underline"
                    onClick={() =>
                      void run(async () => {
                        for (const o of activeOrders) await post({ action: "cancel", order_id: o.id });
                        const ids = new Set(activeOrders.map((o) => o.id));
                        setOrders((o) =>
                          o.map((x) => (ids.has(x.id) ? { ...x, status: "cancelado" } : x)),
                        );
                        await updateTab();
                      })
                    }
                  >
                    {t("Cancelar pedido")}
                  </button>
                )}
              </article>
              );
            })}
              </div>
            </div>
            ))}
          </div>
          <p className="tab-updated" role="status" aria-label={t("Atualização da comanda")} aria-live="polite">
            {offline
              ? t("Sem conexão. Tentando atualizar sua comanda…")
              : updatedAt === null
                ? t("Atualizando…")
                : now - updatedAt < 6_000
                  ? t("Atualizado agora")
                  : t("Atualizado há {n} s", { n: Math.round((now - updatedAt) / 1000) })}
          </p>
          {billAsked && <p className="tab-bill-note" role="status">{CALL_DONE.conta}</p>}<div className="tab-total-bar"><div><span>{t("Sua parte")}</span><b>{money(people.find((p) => p.id === me)?.due_cents ?? 0)}</b><small>
            {/* Taxa de serviço só aparece no fechamento (pedido dos sócios, 13/11):
                com a mesa aberta o cliente vê só o consumo. */}
            {t("Total da mesa: {value}", { value: money(totals ? (closing ? totals.due_cents : totals.due_cents - totals.fee_cents) : split.total_cents) })}
            {closing && totals && totals.fee_cents > 0 && ` • ${t("com {n}% de serviço ({value})", { n: totals.fee_percent, value: money(totals.fee_cents) })}`}
            {totals && totals.discount_cents > 0 && ` • ${t("desconto de {value}", { value: money(totals.discount_cents) })}`}
            {totals && totals.paid_cents > 0 && ` • ${t("pago {value}", { value: money(totals.paid_cents) })}`}
          </small></div><div className="tab-total-actions"><button
            className="tab-bill"
            disabled={busy || billAsked || !menu.open || (!!totals && totals.due_cents > 0 && totals.balance_cents <= 0)}
            onClick={askBill}
          ><ReceiptText size={17}/> {billAsked ? t("Conta pedida") : t("Pedir a conta")}</button><button onClick={back}><Plus size={17}/> {t("Pedir mais")}</button></div></div>
        </section>
      )}
      {(pairFor || dessertSheet) && (
        <div className="call-sheet-backdrop" role="dialog" aria-modal="true" aria-label={pairFor ? t("Combina com {name}", { name: pairFor.name }) : t("Sobremesa")}>
          <section className="call-sheet pair-sheet">
            <header>
              <h2 className="font-heading text-2xl">
                {pairFor ? t("Combina com {name}", { name: pairFor.name }) : t("Que tal uma sobremesa antes de fechar?")}
              </h2>
              <button aria-label={t("Fechar")} onClick={() => (pairFor ? closePairs() : setDessertSheet(false))}>
                <X />
              </button>
            </header>
            {(pairFor ? pairOptions(pairFor) : dessertOptions()).map((i) => {
              const done = added.includes(i.id);
              return (
                <div className="pair-option" key={i.id}>
                  {i.photo_url && <MenuPhoto slug={slug} src={i.photo_url} alt={i.name} width={112} height={112} />}
                  <div>
                    <b>{i.name}</b>
                    <small>{money(i.price_cents)}</small>
                  </div>
                  <button disabled={done} onClick={() => quickAdd(i)}>
                    {done ? <><Check size={14} /> {t("Adicionado")}</> : <><Plus size={14} /> {t("Adicionar")}</>}
                  </button>
                </div>
              );
            })}
            <div className="pair-sheet-actions">
              {pairFor ? (
                <button className="primary" onClick={closePairs}>{added.length ? t("Continuar") : t("Agora não")}</button>
              ) : added.length ? (
                <button className="primary" onClick={() => { setDessertSheet(false); setAdded([]); setScreen("cart"); }}>{t("Ver carrinho e pedir")}</button>
              ) : (
                <button className="primary" disabled={busy} onClick={() => { setDessertSheet(false); void callWaiter("conta"); }}>{t("Não, quero a conta")}</button>
              )}
            </div>
          </section>
        </div>
      )}
      {selected && (
        <div
          className="item-detail fixed inset-0 z-40 overflow-y-auto bg-background"
          role="dialog"
          aria-modal="true"
          aria-label={selected.name}
        >
          <div className="mx-auto max-w-xl pb-28">
            {/* Sem foto, a faixa só segura o botão de voltar (não fica meia tela vazia). */}
            <div className="relative h-72 bg-secondary" style={selected.photo_url ? undefined : { height: 96 }}>
              {selected.photo_url && (
                <MenuPhoto slug={slug} detail
                  src={selected.photo_url}
                  alt={selected.name}
                  fill
                  sizes="(max-width: 576px) 100vw, 576px"
                  className="object-cover"
                />
              )}
              <button
                aria-label={t("Fechar detalhe")}
                className="absolute left-5 top-5 rounded-full bg-card p-3"
                onClick={() => setSelected(null)}
              >
                <ArrowLeft />
              </button>
            </div>
            <section className="item-detail-content relative -mt-6 rounded-t-[28px] p-6">
              <h2 className="font-heading text-3xl">{selected.name}</h2>
              <p className="my-3 text-muted-foreground">
                {selected.description}
              </p>
              <b className="cx-modal-price">
                {money(selected.price_cents)}
              </b>
              {selected.stock_left != null && selected.stock_left <= 5 && (
                <span className="stock-left-badge">
                  {selected.stock_left === 1 ? t("Última unidade") : t("Últimas {n} unidades", { n: selected.stock_left })}
                </span>
              )}
              {blockedWhy(selected) && (
                <p className="item-unavailable-note mt-3" role="status">{blockedWhy(selected)}</p>
              )}
              {selected.modifier_groups
                .toSorted((a, b) => a.position - b.position)
                .map((g) => (
                  <fieldset key={g.id} className="mt-7">
                    <legend className="mb-3 w-full font-semibold">
                      {g.name}{" "}
                      <span className="float-right rounded-full bg-secondary px-3 py-1 text-xs">
                        {g.required ? t("Obrigatório") : t("Até {n}", { n: g.max_select })}
                      </span>
                    </legend>
                    {g.modifiers
                      .toSorted((a, b) => a.position - b.position)
                      .map((m) => (
                        <label
                          key={m.id}
                          className="flex items-center justify-between border-b py-4"
                        >
                          <span>
                            {m.name}
                            {m.price_cents > 0 && (
                              <small className="ml-2 text-muted-foreground">
                                + {money(m.price_cents)}
                              </small>
                            )}
                          </span>
                          <input
                            type={g.max_select === 1 ? "radio" : "checkbox"}
                            name={g.id}
                            checked={modifiers.includes(m.id)}
                            onChange={() =>
                              setModifiers((ids) =>
                                ids.includes(m.id)
                                  ? ids.filter((id) => id !== m.id)
                                  : g.max_select === 1
                                    ? [
                                        ...ids.filter(
                                          (id) =>
                                            !g.modifiers.some(
                                              (x) => x.id === id,
                                            ),
                                        ),
                                        m.id,
                                      ]
                                    : [...ids, m.id],
                              )
                            }
                            className="h-5 w-5 accent-primary"
                          />
                        </label>
                      ))}
                  </fieldset>
                ))}
              <label className="mt-7 block font-semibold">
                {t("Alguma observação?")}
                <textarea
                  maxLength={200}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder={t("Ex.: sem cebola")}
                  className="mt-3 w-full rounded-2xl border bg-background p-4 font-normal"
                />
              </label>
              {error && (
                <p role="alert" className="text-destructive">
                  {t(error)}
                </p>
              )}
            </section>
            <div className="item-detail-actions fixed inset-x-0 bottom-0 mx-auto flex max-w-xl gap-4 border-t bg-card p-4">
              <div className="flex items-center gap-4">
                <button
                  aria-label={t("Diminuir quantidade")}
                  disabled={quantity <= 1}
                  onClick={() => setQuantity((q) => q - 1)}
                >
                  <Minus />
                </button>
                <b>{quantity}</b>
                <button
                  aria-label={t("Aumentar quantidade")}
                  disabled={quantity >= Math.min(99, selected.stock_left ?? 99)}
                  onClick={() => setQuantity((q) => q + 1)}
                >
                  <Plus />
                </button>
              </div>
              <button
                className={`${primary} flex-1`}
                disabled={!menu.open || !!blockedWhy(selected) || orderingStopped}
                onClick={add}
              >
                {!menu.open
                  ? consult
                    ? t("Peça pelo QR da sua mesa")
                    : t("Chame o garçom")
                  : blockedWhy(selected)
                    ? t("Indisponível agora")
                    : orderingStopped
                      ? t("Pedidos pausados")
                      : `${editing ? t("Salvar") : t("Adicionar")} • ${money(unitPrice(selected, modifiers) * quantity)}`}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
