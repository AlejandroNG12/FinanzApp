# FinanzApp

App móvil de finanzas personales — React Native + Expo + Supabase.

## Stack

- **React Native + Expo** (iOS + Android)
- **Supabase** (PostgreSQL + Auth + Storage)
- **Expo Router** (navegación basada en ficheros)
- **Zustand** (estado global)
- **pnpm** (gestor de paquetes)

## Configuración inicial

### 1. Instalar dependencias

```bash
pnpm install
```

### 2. Configurar Supabase

Copia el fichero de variables de entorno:

```bash
cp .env.example .env
```

Edita `.env` y añade tu URL y anon key de Supabase:
- Ve a **supabase.com** → tu proyecto → **Settings** → **API**
- Copia `Project URL` y `anon public`

### 3. Crear las tablas en Supabase

- Ve a **Supabase Dashboard** → **SQL Editor**
- Pega el contenido de `supabase/schema.sql` y ejecútalo

### 4. Arrancar la app

```bash
pnpm start
```

Escanea el QR con **Expo Go** (Android) o la cámara (iOS).

## Estructura del proyecto

```
finanzapp/
├── app/
│   ├── _layout.tsx          # Root layout + auth listener
│   ├── index.tsx            # Redirect auth/app
│   ├── (auth)/
│   │   ├── login.tsx
│   │   └── register.tsx
│   └── (tabs)/
│       ├── index.tsx        # Dashboard
│       ├── transactions.tsx
│       ├── subscriptions.tsx
│       ├── budget.tsx
│       └── settings.tsx
├── lib/
│   └── supabase.ts          # Cliente Supabase
├── stores/
│   ├── authStore.ts         # Auth (Zustand)
│   └── transactionsStore.ts
├── types/
│   └── database.ts          # Tipos TypeScript
├── constants/
│   └── theme.ts             # Colores, tipografía, spacing
├── utils/
│   └── formatters.ts        # Formateo moneda, fechas, CSV
└── supabase/
    └── schema.sql           # Schema completo de la BD
```

## Comandos útiles

```bash
pnpm start          # Arrancar en modo desarrollo
pnpm android        # Lanzar en Android
pnpm ios            # Lanzar en iOS (necesita Mac)
```

## Próximos pasos (Fase 2)

- [ ] Pantalla de añadir transacción con OCR de tickets
- [ ] Gestión de cuentas
- [ ] Notificaciones push
- [ ] CSV automático fin de mes (Supabase Edge Function)
- [ ] Objetivos de ahorro
- [ ] Deudas e inversiones
