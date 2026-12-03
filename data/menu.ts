/* =====================================================================
 *  AL TOQUE · ARCHIVO CENTRAL DE DATOS
 *  ---------------------------------------------------------------------
 *  Aquí se edita TODO el contenido de la app sin tocar el diseño:
 *    1. STORE_CONFIG    → nombre, logo, WhatsApp y métodos de pago
 *    2. ADS_CONFIG      → anuncios y textos promocionales
 *    3. DELIVERY_ZONES  → barrios y tarifa de envío
 *    4. RESTAURANTS     → locales, horarios y menús
 *
 *  Imágenes: súbelas a la carpeta /public y escribe la ruta empezando
 *  con "/" (ej. "/fotos/hamburguesa.jpg"). Si una imagen no existe o
 *  se deja vacía (""), la app muestra un recuadro de reemplazo limpio.
 * ===================================================================== */

/* ------------------------------- TIPOS ------------------------------ */

/** Tipos de negocio que se pueden registrar en Al Toque. */
export type BusinessKind = "restaurante" | "supermercado" | "licoreria" | "ferreteria";

export interface BusinessKindInfo {
  id: BusinessKind;
  label: string; // singular: "Supermercado"
  plural: string; // para los filtros: "Supermercados"
  item: string; // cómo se llama lo que vende: "plato" / "producto"
  items: string; // plural: "platos" / "productos"
  menuTitle: string; // pestaña del panel: "Menú y precios"
  example: string; // ejemplo de nombre de negocio
  about: string; // ejemplo de descripción corta del local
  itemExample: string; // ejemplo de nombre de producto
  itemDetail: string; // ejemplo de descripción de producto
  /** Categorías sugeridas para organizar lo que vende. */
  categories: string[];
  /** Aviso que ven los clientes en la página del local (opcional). */
  notice?: string;
}

export const BUSINESS_KINDS: BusinessKindInfo[] = [
  {
    id: "restaurante",
    label: "Restaurante",
    plural: "Restaurantes",
    item: "plato",
    items: "platos",
    menuTitle: "Menú y precios",
    example: "Pizzería Roma",
    about: "Hamburguesas a la parrilla, papas y combos.",
    itemExample: "Hamburguesa doble",
    itemDetail: "Doble carne, queso cheddar y tocino.",
    categories: ["Hamburguesas", "Pollo", "Comida Típica", "Pizzas", "Mariscos", "Postres", "Bebidas"],
  },
  {
    id: "supermercado",
    label: "Supermercado",
    plural: "Supermercados",
    item: "producto",
    items: "productos",
    menuTitle: "Productos y precios",
    example: "Comisariato El Ahorro",
    about: "Víveres, lácteos, frutas y productos de limpieza.",
    itemExample: "Arroz 2 kg",
    itemDetail: "Funda de 2 kg, grano largo.",
    categories: [
      "Abarrotes",
      "Lácteos y huevos",
      "Carnes y embutidos",
      "Frutas y verduras",
      "Panadería",
      "Bebidas",
      "Snacks y dulces",
      "Limpieza",
      "Cuidado personal",
      "Bebés y mascotas",
    ],
  },
  {
    id: "licoreria",
    label: "Licorería",
    plural: "Licorerías",
    item: "producto",
    items: "productos",
    menuTitle: "Productos y precios",
    example: "Licorería La Esquina",
    about: "Cervezas heladas, licores, hielo y snacks.",
    itemExample: "Cerveza 6 pack",
    itemDetail: "6 botellas de 330 ml, bien heladas.",
    categories: ["Cervezas", "Whisky", "Ron", "Vodka", "Aguardiente", "Vinos", "Gaseosas y aguas", "Hielo y snacks"],
    notice: "Venta solo a mayores de 18 años. El motorizado pedirá tu cédula al entregar.",
  },
  {
    id: "ferreteria",
    label: "Ferretería",
    plural: "Ferreterías",
    item: "producto",
    items: "productos",
    menuTitle: "Productos y precios",
    example: "Ferretería El Constructor",
    about: "Herramientas, electricidad, plomería y pintura.",
    itemExample: "Martillo 16 oz",
    itemDetail: "Mango de fibra de vidrio.",
    categories: ["Herramientas", "Electricidad", "Plomería", "Pintura", "Construcción", "Tornillería", "Jardín", "Hogar"],
  },
];

/** Datos del tipo de negocio (si no se conoce, se trata como restaurante). */
export function kindInfo(kind: string | null | undefined): BusinessKindInfo {
  return BUSINESS_KINDS.find((k) => k.id === kind) ?? BUSINESS_KINDS[0];
}

/** Categoría de un producto o plato (texto libre, ej. "Hamburguesas", "Cervezas"). */
export type Category = string;

export interface PaymentMethod {
  id: string;
  name: string; // nombre visible (ej. "Deuna!")
  bank: string; // banco o cooperativa
  holder: string; // titular de la cuenta
  accountLabel: string; // "Celular", "Cuenta de ahorros", etc.
  account: string; // número de cuenta o celular
  qrImage: string; // ruta del QR en /public
}

export interface Dish {
  id: string;
  name: string;
  description: string;
  price: number; // en dólares
  category: Category;
  image: string; // ruta en /public o "" para el recuadro de reemplazo
}

/** "auto" = según el horario · "abierto" / "cerrado" = lo puso el negocio a mano */
export type OpenMode = "auto" | "abierto" | "cerrado";

export interface Restaurant {
  id: string; // se usa en la URL: /restaurante/<id>
  kind?: BusinessKind; // tipo de negocio (si falta, es restaurante)
  name: string;
  description: string;
  image: string;
  schedule: string; // texto visible del horario
  openHour: string; // "HH:MM" en 24 h, para saber si está abierto
  closeHour: string; // "HH:MM" en 24 h
  openMode?: OpenMode; // lo decide el negocio: según horario, abierto o cerrado
  deliveryTime: string; // ej. "25-35 min"
  dishes: Dish[];
  promotions?: Promotion[]; // beneficios del local (los edita el propio negocio)
}

export interface Promotion {
  id: string;
  title: string;
  description: string;
}

export interface DeliveryZone {
  id: string;
  name: string;
  fee: number;
}

export interface Ad {
  label: string; // "ANUNCIO" o "PROMO"
  title: string;
  text: string;
  actionLabel?: string;
  actionUrl?: string; // enlace opcional (web o wa.me)
  image?: string; // imagen opcional del anuncio (ruta en /public)
}

/* ------------------------ 1. CONFIGURACIÓN GENERAL ------------------ */

export const STORE_CONFIG = {
  name: "Al Toque",
  slogan: "Al toque a tu casa.",
  logo: "/logo.svg", // reemplázalo por "/logo.png" si subes el logo en PNG
  /** WhatsApp central que recibe los pedidos (código de país sin "+"). */
  whatsapp: "593967453583",
  /** Texto que acompaña al enlace cuando alguien comparte la web. */
  shareText: "¡Pide comida a domicilio en Al Toque! 🛵",
  orderPrefix: "PED",
  firstOrderNumber: 100,
  /** Recargo de envío por cada tienda adicional en un mismo pedido (parada extra de la moto). */
  extraStopFee: 0.25,
  paymentMethods: [
    {
      id: "deuna",
      name: "Deuna!",
      bank: "Banco Pichincha",
      holder: "[NOMBRE DEL TITULAR]",
      accountLabel: "Celular",
      account: "0999999999",
      qrImage: "/qr/deuna.png",
    },
    {
      id: "ahorita",
      name: "Ahorita!",
      bank: "Banco de Loja",
      holder: "[NOMBRE DEL TITULAR]",
      accountLabel: "Celular",
      account: "0999999999",
      qrImage: "/qr/ahorita.png",
    },
    {
      id: "coopmego",
      name: "CoopMego",
      bank: "Cooperativa CoopMego",
      holder: "[NOMBRE DEL TITULAR]",
      accountLabel: "Cuenta de ahorros",
      account: "0000000000",
      qrImage: "/qr/coopmego.png",
    },
  ] as PaymentMethod[],
};

/* --------------------------- 2. ANUNCIOS ---------------------------- */

export const ADS_CONFIG = {
  /**
   * Carrusel grande en la parte superior del inicio.
   * Los anuncios se deslizan solos hacia la izquierda cada `topBannerSeconds` segundos.
   * Si un anuncio tiene `image`, se muestra la imagen completa.
   */
  topBanners: [
    {
      label: "PROMO",
      title: "Envío a $1 en el Centro",
      text: "Todos los martes y jueves en tu primer pedido del día.",
      actionLabel: "Ver locales",
      actionUrl: "#locales",
    },
    {
      label: "ANUNCIO",
      title: "Pico Rico",
      text: "Fast food.",
      image: "/anuncios/pico-rico.jpg",
    },
    {
      label: "NUEVO",
      title: "Don Buguer ya está en Al Toque",
      text: "Hamburguesas, salchipapas y combos a domicilio.",
      actionLabel: "Ver menú",
      actionUrl: "/restaurante/don-buguer",
    },
    {
      label: "RANKING",
      title: "Gana premios cada mes",
      text: "Los 5 clientes con más pedidos del mes se llevan un premio.",
      actionLabel: "Ver ranking",
      actionUrl: "/ranking",
    },
  ] as Ad[],

  /** Segundos que se muestra cada anuncio del carrusel. */
  topBannerSeconds: 4,

  /** Cada cuántos locales aparece un anuncio intercalado. */
  inlineEvery: 2,

  /** Anuncios que se intercalan en el listado (se repiten en orden). */
  inlineAds: [
    {
      label: "ANUNCIO",
      title: "Pico Rico",
      text: "Fast food.",
      image: "/anuncios/pico-rico.jpg",
    },
    {
      label: "ANUNCIO",
      title: "¿Tienes un restaurante?",
      text: "Súmate a Al Toque y recibe pedidos por WhatsApp desde hoy.",
      actionLabel: "Anuncia tu negocio aquí",
      actionUrl:
        "https://wa.me/593967453583?text=Hola%2C%20quiero%20anunciar%20mi%20negocio%20en%20Al%20Toque",
    },
    {
      label: "PROMO",
      title: "Combo de la semana",
      text: "Hamburguesa + papas + cola por $5.50 en Burger Express.",
      actionLabel: "Pedir ahora",
      actionUrl: "/restaurante/burger-express",
    },
  ] as Ad[],

  /** Aviso que se muestra dentro del carrito / checkout. */
  checkoutPromo: {
    label: "PROMO",
    title: "Gana un postre gratis",
    text: "Con pedidos desde $15 te regalamos un postre del día.",
  } as Ad,

  /** Texto que se agrega al final del mensaje de WhatsApp. */
  whatsappFooter:
    "🎁 ¡Gracias por pedir en Al Toque! Comparte nuestra web con tus amigos.",
};

/* -------------------- 3. TARIFAS DE ENVÍO POR BARRIO ---------------- */

export const DELIVERY_ZONES: DeliveryZone[] = [
  { id: "centro", name: "Centro", fee: 1.25 },
  { id: "parque-central", name: "Parque Central", fee: 1.25 },
  { id: "san-jose", name: "Barrio San José", fee: 1.5 },
  { id: "la-merced", name: "Barrio La Merced", fee: 1.5 },
  { id: "el-terminal", name: "Sector Terminal", fee: 1.5 },
  { id: "las-palmas", name: "Las Palmas (zona alejada)", fee: 2.0 },
  { id: "via-principal", name: "Vía Principal (zona alejada)", fee: 2.0 },
];

/* ---------------------- RANKING MENSUAL DE CLIENTES ---------------- */

export interface RankingCustomer {
  name: string; // nombre visible, ej. "María P." (mejor solo nombre e inicial)
  orders: number; // pedidos del mes
}

/**
 * Ranking del mes. Al cierre de cada mes, cuenta los pedidos de cada cliente
 * (llegan al WhatsApp con su nombre) y escribe aquí los 5 primeros.
 * Si `customers` está vacío, se muestran los puestos libres con "¿Serás tú?".
 */
export const RANKING_CONFIG = {
  enabled: true,
  month: "Diciembre 2026",
  rule: "Cada pedido que haces con tu cuenta iniciada suma 1 punto. Al cierre del mes, los 5 clientes con más pedidos ganan.",
  /** Premio de cada puesto, del 1.º al 5.º. */
  prizes: [
    "Premio sorpresa",
    "Premio sorpresa",
    "Premio sorpresa",
    "Premio sorpresa",
    "Premio sorpresa",
  ],
  /** Los 5 mejores clientes del mes, del 1.º al 5.º. */
  customers: [] as RankingCustomer[],
};

/* ---------------------- 4. RESTAURANTES Y MENÚS --------------------- */

export const RESTAURANTS: Restaurant[] = [
  {
    id: "don-buguer",
    name: "Don Buguer",
    description: "Fast food: hamburguesas, salchipapas y combos.",
    image: "/restaurantes/don-buguer.jpg",
    schedule: "Lun a Dom · 12:00 – 22:00",
    openHour: "12:00",
    closeHour: "22:00",
    deliveryTime: "25-35 min",
    // Menú de ejemplo: reemplazar por los platos y precios reales de Don Buguer
    dishes: [
      {
        id: "dbg-clasica",
        name: "Buguer Clásica",
        description: "Carne a la plancha, queso, lechuga, tomate y salsa de la casa.",
        price: 3.0,
        category: "Hamburguesas",
        image: "",
      },
      {
        id: "dbg-doble",
        name: "Buguer Doble",
        description: "Doble carne, doble queso y tocino.",
        price: 4.5,
        category: "Hamburguesas",
        image: "",
      },
      {
        id: "dbg-salchipapa",
        name: "Salchipapa",
        description: "Papas fritas con salchicha y salsas.",
        price: 2.5,
        category: "Hamburguesas",
        image: "",
      },
      {
        id: "dbg-combo",
        name: "Combo Don Buguer",
        description: "Buguer clásica + papas + cola personal.",
        price: 5.0,
        category: "Hamburguesas",
        image: "",
      },
      {
        id: "dbg-cola",
        name: "Cola Personal",
        description: "Botella de 500 ml bien fría.",
        price: 1.0,
        category: "Bebidas",
        image: "",
      },
    ],
  },
  {
    id: "burger-express",
    name: "Burger Express",
    description: "Hamburguesas a la parrilla, papas y combos.",
    image: "",
    schedule: "Lun a Dom · 12:00 – 23:00",
    openHour: "12:00",
    closeHour: "23:00",
    deliveryTime: "25-35 min",
    dishes: [
      {
        id: "be-clasica",
        name: "Hamburguesa Clásica",
        description: "Carne de res 120 g, queso, lechuga, tomate y salsa de la casa.",
        price: 3.5,
        category: "Hamburguesas",
        image: "",
      },
      {
        id: "be-doble",
        name: "Doble Queso",
        description: "Doble carne, doble queso cheddar, cebolla caramelizada.",
        price: 5.25,
        category: "Hamburguesas",
        image: "",
      },
      {
        id: "be-bbq",
        name: "Hamburguesa BBQ",
        description: "Carne, tocino crocante, aros de cebolla y salsa BBQ.",
        price: 4.75,
        category: "Hamburguesas",
        image: "",
      },
      {
        id: "be-papas",
        name: "Papas Fritas Grandes",
        description: "Papas crocantes con sal de la casa.",
        price: 1.75,
        category: "Hamburguesas",
        image: "",
      },
      {
        id: "be-cola",
        name: "Cola Personal",
        description: "Botella de 500 ml bien fría.",
        price: 1.0,
        category: "Bebidas",
        image: "",
      },
    ],
  },
  {
    id: "pollos-don-pepe",
    name: "Pollos Don Pepe",
    description: "Pollo asado al carbón y broaster crujiente.",
    image: "",
    schedule: "Mar a Dom · 11:00 – 22:00",
    openHour: "11:00",
    closeHour: "22:00",
    deliveryTime: "30-40 min",
    dishes: [
      {
        id: "dp-cuarto",
        name: "1/4 Pollo Asado",
        description: "Con papas fritas, ensalada y ají de la casa.",
        price: 3.75,
        category: "Pollo",
        image: "",
      },
      {
        id: "dp-medio",
        name: "1/2 Pollo Asado",
        description: "Con papas fritas, arroz, ensalada y ají.",
        price: 7.0,
        category: "Pollo",
        image: "",
      },
      {
        id: "dp-broaster",
        name: "Combo Broaster",
        description: "2 presas de pollo broaster con papas y cola.",
        price: 4.5,
        category: "Pollo",
        image: "",
      },
      {
        id: "dp-alitas",
        name: "Alitas BBQ (8 u.)",
        description: "Alitas bañadas en salsa BBQ con papas.",
        price: 5.5,
        category: "Pollo",
        image: "",
      },
      {
        id: "dp-limonada",
        name: "Limonada Natural",
        description: "Vaso grande de limonada recién hecha.",
        price: 1.25,
        category: "Bebidas",
        image: "",
      },
    ],
  },
  {
    id: "la-sazon-de-casa",
    name: "La Sazón de Casa",
    description: "Comida típica ecuatoriana hecha como en casa.",
    image: "",
    schedule: "Lun a Sáb · 07:00 – 16:00",
    openHour: "07:00",
    closeHour: "16:00",
    deliveryTime: "20-30 min",
    dishes: [
      {
        id: "sc-encebollado",
        name: "Encebollado",
        description: "Caldo de albacora con yuca, cebolla curtida y chifles.",
        price: 3.5,
        category: "Comida Típica",
        image: "",
      },
      {
        id: "sc-seco",
        name: "Seco de Pollo",
        description: "Con arroz, maduro frito y ensalada.",
        price: 4.0,
        category: "Comida Típica",
        image: "",
      },
      {
        id: "sc-bolon",
        name: "Bolón Mixto",
        description: "Bolón de verde con queso y chicharrón, con huevo frito.",
        price: 2.75,
        category: "Comida Típica",
        image: "",
      },
      {
        id: "sc-fritada",
        name: "Fritada",
        description: "Fritada de chancho con mote, maduro y tostado.",
        price: 5.0,
        category: "Comida Típica",
        image: "",
      },
      {
        id: "sc-morocho",
        name: "Morocho",
        description: "Bebida caliente de maíz con leche y canela.",
        price: 1.25,
        category: "Bebidas",
        image: "",
      },
      {
        id: "sc-jugo",
        name: "Jugo Natural",
        description: "Mora, naranjilla o maracuyá.",
        price: 1.5,
        category: "Bebidas",
        image: "",
      },
    ],
  },
];
