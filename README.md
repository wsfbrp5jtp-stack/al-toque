# Al Toque · Web App de pedidos a domicilio

Web app mobile-first hecha con **Next.js 14 (App Router)**, **TypeScript** y **Tailwind CSS**.
Los pedidos llegan al WhatsApp **+593 96 745 3583**.

## Cómo ejecutarla

```bash
npm install
npm run dev        # abre http://localhost:3000
```

Para publicarla: `npm run build` y luego `npm start`, o súbela gratis a **Vercel**
(conecta el repositorio y Vercel detecta Next.js solo).

## Estructura

```
al-toque-app/
├── app/
│   ├── layout.tsx                 # fuentes, carrito global, barra flotante y checkout
│   ├── page.tsx                   # pantalla de inicio
│   ├── not-found.tsx
│   ├── globals.css
│   └── restaurante/[id]/page.tsx  # vista de cada restaurante
├── components/
│   ├── Header.tsx                 # logo, nombre y botón Compartir
│   ├── HomeView.tsx               # banner, buscador, filtros, locales y anuncios
│   ├── RestaurantCard.tsx
│   ├── RestaurantView.tsx         # menú con + / −
│   ├── CartBar.tsx                # botón flotante del carrito
│   ├── CheckoutSheet.tsx          # carrito, formulario, pagos y envío por WhatsApp
│   ├── AdCard.tsx  OpenBadge.tsx  QtyControl.tsx  SmartImage.tsx  Toast.tsx  Logo.tsx
├── context/CartContext.tsx        # estado del carrito (se guarda en el teléfono)
├── data/menu.ts                   # ← AQUÍ SE EDITA TODO EL CONTENIDO
├── lib/
│   ├── whatsapp.ts                # número de pedido y mensaje de WhatsApp
│   ├── utils.ts  clipboard.ts
└── public/
    ├── logo.svg                   # logo de la bolsa (puedes cambiarlo por logo.png)
    └── qr/                        # deuna.png, ahorita.png, coopmego.png
```

## Qué editar en `data/menu.ts`

| Sección | Para qué sirve |
|---|---|
| `STORE_CONFIG` | Nombre, logo, número de WhatsApp, titulares y cuentas de Deuna!, Ahorita! y CoopMego |
| `ADS_CONFIG` | Banner superior, anuncios intercalados (`inlineEvery` = cada cuántos locales), promo del carrito y texto final del WhatsApp |
| `DELIVERY_ZONES` | Barrios y tarifa de envío |
| `RESTAURANTS` | Locales, horario (`openHour` / `closeHour` en 24 h para el aviso Abierto/Cerrado), tiempo de entrega y platos |

**Fotos:** sube las imágenes a `public/` (por ejemplo `public/fotos/doble-queso.jpg`) y escribe
`image: "/fotos/doble-queso.jpg"`. Si dejas `image: ""`, se muestra un recuadro de reemplazo.

**Pendiente de completar:** los campos `holder` y `account` de los bancos tienen datos de ejemplo
(`[NOMBRE DEL TITULAR]`, `0999999999`). Cámbialos antes de publicar.

## Cómo funciona el pedido

1. El cliente agrega platos de **un solo local** (si cambia de local, la app pregunta antes de vaciar el carrito).
2. En el checkout elige barrio (suma el envío), escribe dirección y referencia, y elige el pago:
   - **Efectivo:** "¿Con cuánto pagas?" calcula el cambio que debe llevar el repartidor.
   - **Transferencia:** muestra el QR y los datos del banco elegido, con botón para copiar.
3. Al tocar **Enviar pedido por WhatsApp** se valida el formulario, se genera un número `#PED-100`,
   `#PED-101`… y se abre `https://wa.me/593967453583` con el mensaje listo.

> El número de pedido es correlativo **en cada teléfono** (se guarda en el navegador). Si más
> adelante quieres una numeración única para todos, habría que agregar un pequeño servidor o base de datos.
