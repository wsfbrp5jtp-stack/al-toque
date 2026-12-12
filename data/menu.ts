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

/** Grandes grupos de negocio que se ven en el inicio. */
export type BusinessGroup = "comida" | "tiendas" | "emprendimientos" | "servicios";

export interface BusinessGroupInfo {
  id: BusinessGroup;
  label: string;
  sub: string;
  emoji: string;
  bg: string; // color de la tarjeta grande (clase de Tailwind)
  tile: string; // color suave para íconos (clase de Tailwind)
}

export const BUSINESS_GROUPS: BusinessGroupInfo[] = [
  { id: "comida", label: "Comida", sub: "Restaurantes, café y más", emoji: "🍔", bg: "bg-[#FF8A1F]", tile: "bg-[#FFE7CF]" },
  { id: "tiendas", label: "Tiendas", sub: "Súper, licores, ferretería", emoji: "🛒", bg: "bg-[#1FA45B]", tile: "bg-[#D3F2DF]" },
  { id: "emprendimientos", label: "Emprendimientos", sub: "Ropa, belleza, regalos", emoji: "🛍️", bg: "bg-[#7B3FE4]", tile: "bg-[#E7DCFB]" },
  { id: "servicios", label: "Servicios", sub: "Te lo resuelven en casa", emoji: "🧰", bg: "bg-[#2F7BEB]", tile: "bg-[#D9E8FD]" },
];

export function groupInfo(id: string | null | undefined): BusinessGroupInfo {
  return BUSINESS_GROUPS.find((g) => g.id === id) ?? BUSINESS_GROUPS[0];
}

/** Tipos de negocio que se pueden registrar en Al Toque. */
export type BusinessKind =
  | "restaurante"
  | "burger"
  | "cafeteria"
  | "cevicheria"
  | "pizzeria"
  | "pasteleria"
  | "supermercado"
  | "tienda"
  | "licoreria"
  | "ferreteria"
  | "farmacia"
  | "ropa"
  | "belleza"
  | "mascotas"
  | "floristeria"
  | "tecnologia"
  | "servicios";

/**
 * Campo propio de cada tipo de negocio al publicar un producto:
 * - "priced": opciones con su propio precio (tamaños, porciones). El cliente elige una.
 * - "options": opciones sin cambio de precio (tallas, colores, sabores). El cliente elige una.
 * - "text": un dato que se muestra en el producto (contenido, marca, garantía).
 */
export interface ProductField {
  key: string;
  label: string;
  type: "priced" | "options" | "text";
  hint: string;
  suggestions: string[];
}

export interface BusinessKindInfo {
  id: BusinessKind;
  group: BusinessGroup;
  emoji: string;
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
  /** Campos propios que llena el negocio al publicar cada producto. */
  fields: ProductField[];
  /** Aviso que ven los clientes en la página del local (opcional). */
  notice?: string;
}

const F = {
  priced: (key: string, label: string, hint: string, suggestions: string[]): ProductField => ({ key, label, type: "priced", hint, suggestions }),
  options: (key: string, label: string, hint: string, suggestions: string[]): ProductField => ({ key, label, type: "options", hint, suggestions }),
  text: (key: string, label: string, hint: string, suggestions: string[] = []): ProductField => ({ key, label, type: "text", hint, suggestions }),
};

const FOOD = { item: "plato", items: "platos", menuTitle: "Menú y precios" };
const PRODUCT = { item: "producto", items: "productos", menuTitle: "Productos y precios" };

export const BUSINESS_KINDS: BusinessKindInfo[] = [
  /* ------------------------------- Comida ------------------------------- */
  {
    id: "restaurante", group: "comida", emoji: "🍽️", label: "Restaurante", plural: "Restaurantes", ...FOOD,
    example: "La Sazón de Casa", about: "Almuerzos, comida típica y platos a la carta.",
    itemExample: "Seco de pollo", itemDetail: "Con arroz, maduro y ensalada.",
    categories: ["Almuerzos", "A la carta", "Comida Típica", "Pollo", "Mariscos", "Postres", "Bebidas"],
    fields: [
      F.priced("porcion", "Porciones", "Si vendes el plato en varios tamaños, pon cada uno con su precio.", ["Personal", "Mediano", "Familiar"]),
      F.text("acompanante", "Acompañado de", "Lo que trae el plato.", ["Arroz y ensalada", "Papas fritas"]),
    ],
  },
  {
    id: "burger", group: "comida", emoji: "🍔", label: "Burger", plural: "Burger", ...FOOD,
    example: "Don Buguer", about: "Hamburguesas, salchipapas y combos.",
    itemExample: "Hamburguesa doble", itemDetail: "Doble carne, queso cheddar y tocino.",
    categories: ["Hamburguesas", "Combos", "Salchipapas", "Hot dogs", "Alitas", "Bebidas"],
    fields: [
      F.priced("presentacion", "Sola o en combo", "Pon el precio de la hamburguesa sola y del combo.", ["Sola", "Combo con papas y cola"]),
      F.options("termino", "Término de la carne", "Si el cliente puede elegir el término.", ["Medio", "Tres cuartos", "Bien cocida"]),
    ],
  },
  {
    id: "cafeteria", group: "comida", emoji: "☕", label: "Cafetería", plural: "Cafeterías", ...FOOD,
    example: "Café del Parque", about: "Café de altura, bebidas frías y bocaditos.",
    itemExample: "Capuchino", itemDetail: "Espresso con leche vaporizada y espuma.",
    categories: ["Cafés", "Bebidas frías", "Tés", "Bocaditos", "Desayunos", "Postres"],
    fields: [
      F.priced("tamano", "Tamaño", "Cada tamaño con su precio.", ["Pequeño", "Mediano", "Grande"]),
      F.options("leche", "Tipo de leche", "Opciones que el cliente puede elegir.", ["Entera", "Deslactosada", "Almendras"]),
    ],
  },
  {
    id: "cevicheria", group: "comida", emoji: "🦐", label: "Cevichería", plural: "Cevicherías", ...FOOD,
    example: "Cevichería El Puerto", about: "Ceviches, encebollados y mariscos frescos.",
    itemExample: "Ceviche de camarón", itemDetail: "Con chifles, canguil y limón.",
    categories: ["Ceviches", "Encebollados", "Arroces", "Mixtos", "Bebidas"],
    fields: [
      F.priced("porcion", "Porción", "Cada porción con su precio.", ["Personal", "Mediano", "Familiar"]),
      F.options("aji", "Ají", "Cómo lo quiere el cliente.", ["Sin ají", "Ají aparte", "Picante"]),
    ],
  },
  {
    id: "pizzeria", group: "comida", emoji: "🍕", label: "Pizzería", plural: "Pizzerías", ...FOOD,
    example: "Pizzería Roma", about: "Pizzas artesanales, lasañas y bebidas.",
    itemExample: "Pizza hawaiana", itemDetail: "Jamón, piña y mozzarella.",
    categories: ["Pizzas", "Lasañas", "Entradas", "Combos", "Bebidas"],
    fields: [
      F.priced("tamano", "Tamaño", "Cada tamaño con su precio.", ["Personal", "Mediana", "Familiar"]),
      F.options("masa", "Masa", "Si ofreces varias masas.", ["Delgada", "Gruesa"]),
    ],
  },
  {
    id: "pasteleria", group: "comida", emoji: "🍰", label: "Pastelería", plural: "Pastelerías y postres", ...FOOD,
    item: "postre", items: "postres", menuTitle: "Postres y precios",
    example: "Dulce Tentación", about: "Tortas, postres y bocaditos para toda ocasión.",
    itemExample: "Torta de chocolate", itemDetail: "Bizcocho húmedo con ganache.",
    categories: ["Tortas", "Porciones", "Postres", "Bocaditos", "Bebidas"],
    fields: [
      F.priced("tamano", "Tamaño", "Porción o torta completa, cada una con su precio.", ["Porción", "Torta 8 porciones", "Torta 16 porciones"]),
      F.text("anticipacion", "Pedir con anticipación", "Si necesitas tiempo para prepararlo.", ["24 horas", "2 días"]),
    ],
  },
  /* ------------------------------- Tiendas ------------------------------ */
  {
    id: "supermercado", group: "tiendas", emoji: "🛒", label: "Supermercado", plural: "Supermercados", ...PRODUCT,
    example: "Comisariato El Ahorro", about: "Víveres, lácteos, frutas y productos de limpieza.",
    itemExample: "Arroz", itemDetail: "Grano largo, de primera.",
    categories: ["Abarrotes", "Lácteos y huevos", "Carnes y embutidos", "Frutas y verduras", "Panadería", "Bebidas", "Snacks y dulces", "Limpieza", "Cuidado personal", "Bebés y mascotas"],
    fields: [
      F.text("contenido", "Peso o unidad", "Cuánto trae: así el cliente sabe qué compra.", ["1 kg", "Funda 2 kg", "Litro", "Unidad"]),
      F.text("marca", "Marca", "Opcional."),
    ],
  },
  {
    id: "tienda", group: "tiendas", emoji: "🏪", label: "Tienda de barrio", plural: "Tiendas de barrio", ...PRODUCT,
    example: "Tienda Doña Rosa", about: "Lo de siempre: pan, leche, gaseosas y más.",
    itemExample: "Pan de leche", itemDetail: "Recién hecho.",
    categories: ["Abarrotes", "Pan", "Lácteos", "Bebidas", "Snacks", "Limpieza"],
    fields: [
      F.text("contenido", "Peso o unidad", "Cuánto trae.", ["Unidad", "Funda", "Litro", "1 kg"]),
      F.text("marca", "Marca", "Opcional."),
    ],
  },
  {
    id: "licoreria", group: "tiendas", emoji: "🍾", label: "Licorería", plural: "Licorerías", ...PRODUCT,
    example: "Licorería La Esquina", about: "Cervezas heladas, licores, hielo y snacks.",
    itemExample: "Cerveza 6 pack", itemDetail: "Bien heladas.",
    categories: ["Cervezas", "Whisky", "Ron", "Vodka", "Aguardiente", "Vinos", "Gaseosas y aguas", "Hielo y snacks"],
    fields: [F.text("contenido", "Contenido", "Tamaño de la botella o paquete.", ["750 ml", "1 litro", "6 x 330 ml"]), F.text("marca", "Marca", "Opcional.")],
    notice: "Venta solo a mayores de 18 años. El motorizado pedirá tu cédula al entregar.",
  },
  {
    id: "ferreteria", group: "tiendas", emoji: "🔨", label: "Ferretería", plural: "Ferreterías", ...PRODUCT,
    example: "Ferretería El Constructor", about: "Herramientas, electricidad, plomería y pintura.",
    itemExample: "Martillo 16 oz", itemDetail: "Mango de fibra de vidrio.",
    categories: ["Herramientas", "Electricidad", "Plomería", "Pintura", "Construcción", "Tornillería", "Jardín", "Hogar"],
    fields: [F.text("medida", "Medida o unidad", "Cómo se vende.", ["Unidad", "Por metro", "Galón", "Caja"]), F.text("marca", "Marca", "Opcional.")],
  },
  {
    id: "farmacia", group: "tiendas", emoji: "💊", label: "Farmacia", plural: "Farmacias", ...PRODUCT,
    example: "Farmacia San José", about: "Medicinas, vitaminas y cuidado personal.",
    itemExample: "Paracetamol 500 mg", itemDetail: "Para dolor y fiebre.",
    categories: ["Medicinas", "Vitaminas", "Cuidado personal", "Bebés", "Primeros auxilios"],
    fields: [F.text("presentacion", "Presentación", "Qué trae la caja o frasco.", ["Caja x 10 tabletas", "Frasco 120 ml"]), F.text("laboratorio", "Laboratorio o marca", "Opcional.")],
    notice: "Los medicamentos que requieren receta se entregan solo al presentarla.",
  },
  /* ---------------------------- Emprendimientos -------------------------- */
  {
    id: "ropa", group: "emprendimientos", emoji: "👕", label: "Ropa y accesorios", plural: "Ropa y accesorios", ...PRODUCT,
    item: "prenda", items: "prendas", menuTitle: "Catálogo y precios",
    example: "Moda Cariamanga", about: "Ropa, calzado y accesorios con estilo.",
    itemExample: "Camiseta básica", itemDetail: "Algodón, corte regular.",
    categories: ["Damas", "Caballeros", "Niños", "Calzado", "Accesorios"],
    fields: [
      F.options("talla", "Tallas disponibles", "El cliente elige su talla.", ["S", "M", "L", "XL"]),
      F.options("color", "Colores disponibles", "El cliente elige el color.", ["Negro", "Blanco", "Azul"]),
    ],
  },
  {
    id: "belleza", group: "emprendimientos", emoji: "💄", label: "Belleza y cuidado", plural: "Belleza y cuidado", ...PRODUCT,
    example: "Bella Natural", about: "Maquillaje, cuidado de la piel y perfumes.",
    itemExample: "Labial mate", itemDetail: "Larga duración.",
    categories: ["Maquillaje", "Cuidado de la piel", "Cabello", "Perfumes", "Uñas"],
    fields: [F.options("tono", "Tonos o aromas", "El cliente elige uno.", ["Rojo", "Nude", "Rosa"]), F.text("contenido", "Contenido", "Opcional.", ["30 ml", "100 g"])],
  },
  {
    id: "mascotas", group: "emprendimientos", emoji: "🐾", label: "Mascotas", plural: "Mascotas", ...PRODUCT,
    example: "Huellitas", about: "Alimento, juguetes y accesorios para tu mascota.",
    itemExample: "Croquetas para perro", itemDetail: "Adulto, raza mediana.",
    categories: ["Alimento", "Juguetes", "Higiene", "Accesorios"],
    fields: [F.priced("presentacion", "Presentaciones", "Cada tamaño con su precio.", ["1 kg", "4 kg", "15 kg"]), F.text("para", "Para", "Qué mascota.", ["Perro", "Gato"])],
  },
  {
    id: "floristeria", group: "emprendimientos", emoji: "💐", label: "Floristería y regalos", plural: "Floristerías y regalos", ...PRODUCT,
    item: "arreglo", items: "arreglos", menuTitle: "Arreglos y precios",
    example: "Detalles con Amor", about: "Arreglos florales, globos y desayunos sorpresa.",
    itemExample: "Ramo de 12 rosas", itemDetail: "Rosas rojas con follaje y lazo.",
    categories: ["Flores", "Desayunos sorpresa", "Globos", "Peluches", "Cajas regalo"],
    fields: [F.priced("tamano", "Tamaño", "Cada tamaño con su precio.", ["Pequeño", "Mediano", "Grande"]), F.text("anticipacion", "Pedir con anticipación", "Si lo preparas por encargo.", ["Mismo día", "24 horas"])],
  },
  {
    id: "tecnologia", group: "emprendimientos", emoji: "📱", label: "Tecnología", plural: "Tecnología", ...PRODUCT,
    example: "TecnoCell", about: "Celulares, accesorios y reparaciones.",
    itemExample: "Audífonos inalámbricos", itemDetail: "Bluetooth 5.3, estuche de carga.",
    categories: ["Celulares", "Accesorios", "Audio", "Computación", "Cargadores"],
    fields: [F.options("color", "Colores", "El cliente elige uno.", ["Negro", "Blanco"]), F.text("garantia", "Garantía", "Opcional.", ["3 meses", "6 meses", "1 año"]), F.text("marca", "Marca", "Opcional.")],
  },
  /* ------------------------------ Servicios ----------------------------- */
  {
    id: "servicios", group: "servicios", emoji: "🧰", label: "Servicios", plural: "Servicios",
    item: "servicio", items: "servicios", menuTitle: "Servicios y precios",
    example: "Gasfitería Rápida", about: "Gasfitería, electricidad y arreglos en casa.",
    itemExample: "Destapado de cañería", itemDetail: "Incluye revisión y mano de obra.",
    categories: ["Gasfitería", "Electricidad", "Lavandería", "Mandados", "Limpieza", "Reparaciones"],
    fields: [F.text("duracion", "Duración aproximada", "Cuánto tarda el trabajo.", ["1 hora", "2 a 3 horas"]), F.text("modalidad", "Modalidad", "Dónde se hace.", ["A domicilio", "En el local"])],
    notice: "El precio es referencial: el negocio te confirmará el valor final antes de empezar.",
  },
];

/** Datos del tipo de negocio (si no se conoce, se trata como restaurante). */
export function kindInfo(kind: string | null | undefined): BusinessKindInfo {
  return BUSINESS_KINDS.find((k) => k.id === kind) ?? BUSINESS_KINDS[0];
}

/** Tipos de negocio de un grupo. */
export function kindsOf(group: BusinessGroup): BusinessKindInfo[] {
  return BUSINESS_KINDS.filter((k) => k.group === group);
}

/** Datos propios de un producto según su tipo de negocio (tallas, tamaños, contenido…). */
export interface PricedOption {
  name: string;
  price: number;
}
export type DishExtra = Record<string, string | string[] | PricedOption[]>;

/** Lee los datos propios de un producto, ya limpios, según los campos del tipo de negocio. */
export function readExtra(kind: BusinessKindInfo, extra: unknown) {
  const raw = (extra && typeof extra === "object" ? extra : {}) as Record<string, unknown>;
  const priced: { field: ProductField; options: PricedOption[] }[] = [];
  const options: { field: ProductField; options: string[] }[] = [];
  const texts: { field: ProductField; value: string }[] = [];
  for (const field of kind.fields) {
    const v = raw[field.key];
    if (field.type === "priced" && Array.isArray(v)) {
      const list = v
        .map((o) => ({ name: String((o as PricedOption)?.name ?? "").trim(), price: Number((o as PricedOption)?.price) }))
        .filter((o) => o.name && Number.isFinite(o.price) && o.price >= 0);
      if (list.length) priced.push({ field, options: list });
    } else if (field.type === "options" && Array.isArray(v)) {
      const list = v.map((o) => String(o).trim()).filter(Boolean);
      if (list.length) options.push({ field, options: list });
    } else if (field.type === "text" && typeof v === "string" && v.trim()) {
      texts.push({ field, value: v.trim() });
    }
  }
  return { priced, options, texts, needsChoice: priced.length > 0 || options.length > 0 };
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
  extra?: DishExtra; // tallas, tamaños, contenido… según el tipo de negocio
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
