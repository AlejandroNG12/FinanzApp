# FinanzApp — Documento de requisitos

**Versión:** 1.0  
**Fecha:** Mayo 2025  
**Estado:** Draft  

---

## 1. Visión general

App móvil personal de gestión de finanzas para Android (con compatibilidad futura iOS via TestFlight). Diseñada para uso propio con posibilidad de que otros usuarios la instalen. No hay plan de publicación en tiendas por ahora.

**Principio de diseño:** Simple y rápida primero, bonita segundo, detallada tercero, offline cuando sea posible.

---

## 2. Stack tecnológico

| Capa | Tecnología | Motivo |
|---|---|---|
| App móvil | React Native + Expo | iOS + Android desde un código |
| Base de datos | Supabase (PostgreSQL) | BD + auth + storage + edge functions integrado |
| Notificaciones push | Expo Push Notifications / FCM | Soporte nativo Android/iOS |
| OCR tickets | Google ML Kit (on-device) | Gratis, funciona offline, sin llamada a servidor |
| Export CSV | Supabase Edge Functions + cron | Serverless, sin backend propio |
| Almacenamiento ficheros | Supabase Storage | CSVs mensuales + adjuntos tickets |

**Fase 2 (futuro):** Open Banking vía Saltedge o Plaid para sincronización automática con banco.

---

## 3. Módulos y funcionalidades

### 3.1 Autenticación
- Registro e inicio de sesión con email + contraseña
- Login con Google (OAuth)
- Cada usuario ve únicamente sus propios datos (Row Level Security en Supabase)

### 3.2 Cuentas y métodos de pago
El usuario puede crear y gestionar múltiples cuentas:
- Cuentas bancarias (ej. Santander, N26)
- Tarjetas de crédito/débito (independientes de la cuenta)
- Efectivo
- Cada cuenta tiene: nombre, tipo, saldo inicial, color identificativo, moneda (€ por defecto)

### 3.3 Transacciones
Registro de gastos e ingresos con los siguientes campos:
- Fecha y hora
- Importe (€)
- Tipo: gasto / ingreso / transferencia entre cuentas
- Categoría (lista editable por el usuario)
- Subcategoría (opcional)
- Cuenta / método de pago
- Descripción / notas
- Foto del ticket (adjunto)
- Etiquetas libres (opcional)
- Transacción recurrente (sí/no + frecuencia)

**Entrada manual:** formulario rápido con los campos mínimos obligatorios (importe, categoría, cuenta).  
**Foto de ticket:** OCR con Google ML Kit extrae importe, fecha y comercio automáticamente. El usuario confirma antes de guardar.

### 3.4 Suscripciones
- Lista de suscripciones activas con: nombre, importe, frecuencia de pago, fecha próxima renovación, categoría, estado (activa / pausada / cancelada)
- Resumen de gasto mensual y anual de suscripciones activas
- Notificación X días antes de cada renovación (configurable)

### 3.5 Presupuesto
- Presupuesto mensual por categoría
- Barra de progreso de gasto real vs presupuestado
- Alerta push cuando se alcanza el 80% y el 100% de cualquier categoría

### 3.6 Objetivos de ahorro
- Crear objetivos con: nombre, importe objetivo, importe actual, fecha límite (opcional), icono
- Posibilidad de asociar aportaciones manuales al objetivo
- Progreso visual en porcentaje

### 3.7 Deudas y préstamos
- Registro de deudas: "le debo a X" o "X me debe a mí"
- Campos: persona/entidad, importe total, importe pendiente, fecha, notas
- Marcar como saldada parcial o totalmente

### 3.8 Inversiones
- Registro manual de posiciones: activo (acción, ETF, cripto, etc.), cantidad, precio de compra, fecha
- Precio actual: actualización manual o futura integración con API de precios
- Vista de cartera con valor actual, rentabilidad € y %
- Sin integración automática de broker en v1

### 3.9 Dashboard
Pantalla principal con:
- Balance total (suma de todas las cuentas)
- Ingresos vs gastos del mes actual
- Gráfico de barras últimos 6 meses
- Últimas 5 transacciones
- Resumen rápido de suscripciones próximas a renovar
- Progreso del presupuesto del mes

### 3.10 Exportación y reportes

#### CSV manual
- Botón "Exportar CSV" disponible en cualquier momento
- Filtros antes de exportar: rango de fechas, cuenta, categoría
- Columnas: fecha, descripción, categoría, subcategoría, tipo, importe, cuenta, notas
- Compartir via hoja de compartir de Android/iOS (WhatsApp, email, Drive, etc.)

#### CSV automático fin de mes
- Supabase Edge Function con cron el último día de cada mes a las 20:00h
- Genera CSV con todas las transacciones del mes cerrado
- Sube el fichero a Supabase Storage con nombre `YYYY-MM.csv`
- Envía notificación push: "📊 Reporte de [mes] disponible — toca para descargar"
- El CSV queda guardado en la app en un histórico de reportes descargables

---

## 4. Notificaciones push

| Notificación | Cuándo | Configurable |
|---|---|---|
| Reporte mensual listo | Último día del mes, 20:00h | No (siempre) |
| Resumen semanal | Domingo 10:00h | Sí |
| Presupuesto al 80% | En tiempo real al registrar gasto | Sí |
| Presupuesto al 100% | En tiempo real al registrar gasto | Sí |
| Suscripción próxima | X días antes de renovación | Sí (X configurable) |
| Resumen mensual ingresos/gastos | Día 1 del mes siguiente, mañana | Sí |

---

## 5. Offline

- Las transacciones se guardan localmente si no hay conexión (AsyncStorage / SQLite local)
- Sincronización automática con Supabase al recuperar conexión
- El dashboard y las listas funcionan offline con los últimos datos cacheados
- Las notificaciones push requieren conexión

---

## 6. Schema de base de datos (Supabase / PostgreSQL)

```sql
-- Usuarios (gestionado por Supabase Auth, extendido)
CREATE TABLE profiles (
  id UUID REFERENCES auth.users PRIMARY KEY,
  name TEXT,
  currency TEXT DEFAULT 'EUR',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Cuentas y métodos de pago
CREATE TABLE accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
  name TEXT NOT NULL,                        -- "Santander", "N26", "Efectivo"
  type TEXT NOT NULL,                        -- 'bank' | 'card' | 'cash' | 'investment'
  balance NUMERIC(12,2) DEFAULT 0,
  color TEXT,                                -- color hex para UI
  currency TEXT DEFAULT 'EUR',
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Categorías (personalizables por usuario)
CREATE TABLE categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  icon TEXT,
  color TEXT,
  type TEXT NOT NULL,                        -- 'expense' | 'income' | 'both'
  parent_id UUID REFERENCES categories(id)  -- para subcategorías
);

-- Transacciones
CREATE TABLE transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
  account_id UUID REFERENCES accounts(id),
  category_id UUID REFERENCES categories(id),
  type TEXT NOT NULL,                        -- 'expense' | 'income' | 'transfer'
  amount NUMERIC(12,2) NOT NULL,
  description TEXT,
  notes TEXT,
  date TIMESTAMPTZ NOT NULL,
  receipt_url TEXT,                          -- URL en Supabase Storage
  is_recurring BOOLEAN DEFAULT FALSE,
  recurrence_rule TEXT,                      -- 'monthly' | 'weekly' | 'yearly'
  tags TEXT[],                               -- etiquetas libres
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Suscripciones
CREATE TABLE subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
  account_id UUID REFERENCES accounts(id),
  category_id UUID REFERENCES categories(id),
  name TEXT NOT NULL,
  amount NUMERIC(12,2) NOT NULL,
  billing_cycle TEXT NOT NULL,               -- 'monthly' | 'yearly' | 'weekly'
  next_renewal_date DATE NOT NULL,
  status TEXT DEFAULT 'active',              -- 'active' | 'paused' | 'cancelled'
  notify_days_before INT DEFAULT 3,
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Presupuesto mensual
CREATE TABLE budgets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
  category_id UUID REFERENCES categories(id),
  amount NUMERIC(12,2) NOT NULL,
  month INT NOT NULL,                        -- 1-12
  year INT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id, category_id, month, year)
);

-- Objetivos de ahorro
CREATE TABLE saving_goals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  target_amount NUMERIC(12,2) NOT NULL,
  current_amount NUMERIC(12,2) DEFAULT 0,
  deadline DATE,
  icon TEXT,
  color TEXT,
  status TEXT DEFAULT 'active',              -- 'active' | 'completed' | 'cancelled'
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Deudas y préstamos
CREATE TABLE debts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
  contact_name TEXT NOT NULL,
  direction TEXT NOT NULL,                   -- 'i_owe' | 'they_owe'
  total_amount NUMERIC(12,2) NOT NULL,
  pending_amount NUMERIC(12,2) NOT NULL,
  description TEXT,
  due_date DATE,
  status TEXT DEFAULT 'pending',             -- 'pending' | 'partial' | 'settled'
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Inversiones
CREATE TABLE investments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
  account_id UUID REFERENCES accounts(id),
  asset_name TEXT NOT NULL,                  -- "Apple", "Bitcoin", "Amundi S&P500"
  asset_type TEXT NOT NULL,                  -- 'stock' | 'etf' | 'crypto' | 'other'
  ticker TEXT,
  quantity NUMERIC(18,8) NOT NULL,
  purchase_price NUMERIC(12,2) NOT NULL,
  current_price NUMERIC(12,2),               -- actualización manual
  purchase_date DATE NOT NULL,
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Reportes mensuales generados
CREATE TABLE monthly_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
  month INT NOT NULL,
  year INT NOT NULL,
  file_url TEXT NOT NULL,                    -- URL del CSV en Supabase Storage
  generated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id, month, year)
);
```

---

## 7. Fases de desarrollo

### Fase 1 — MVP (lo que necesitas para empezar a usarla)
- [ ] Auth (email + Google)
- [ ] Gestión de cuentas
- [ ] Registro de transacciones (manual + foto ticket)
- [ ] Categorías personalizables
- [ ] Dashboard básico
- [ ] Export CSV manual + compartir

**Estimación:** 4-6 semanas a ritmo tranquilo.

### Fase 2 — Completa
- [ ] Suscripciones + alertas
- [ ] Presupuesto mensual
- [ ] Objetivos de ahorro
- [ ] Notificaciones push completas
- [ ] CSV automático fin de mes
- [ ] Offline sync

**Estimación:** 3-4 semanas adicionales.

### Fase 3 — Avanzada
- [ ] Deudas y préstamos
- [ ] Inversiones
- [ ] Open Banking (Saltedge)
- [ ] Estadísticas avanzadas y gráficas

**Estimación:** según disponibilidad.

---

## 8. Categorías por defecto (España)

**Gastos:** Vivienda · Alimentación · Transporte · Restaurantes · Ocio · Suscripciones · Salud · Farmacia · Ropa · Educación · Deporte · Viajes · Regalos · Hogar · Mascotas · Seguros · Otros  
**Ingresos:** Sueldo · Freelance · Inversiones · Alquiler cobrado · Reembolsos · Otros ingresos

---

*Documento generado como punto de partida. Sujeto a cambios durante el desarrollo.*
