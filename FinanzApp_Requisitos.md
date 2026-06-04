# FinanzApp — MVP personal

**Versión:** 1.0  
**Estado:** En uso

App Android de gestión de finanzas para uso propio. Los datos están en Supabase (PostgreSQL + Auth + Storage). No hay publicación en tiendas.

## Funcionalidades actuales

| Módulo | Estado |
|---|---|
| Auth email+contraseña | ✅ |
| Cuentas y métodos de pago | ✅ |
| Transacciones (gasto/ingreso/transferencia) | ✅ |
| Foto de ticket adjunta | ✅ |
| Transacciones recurrentes | ✅ |
| Categorías personalizables | ✅ |
| Dashboard con balance y donut | ✅ |
| Histórico de balance semanal | ✅ |
| Exportar CSV manual | ✅ |
| Suscripciones + alertas push | ✅ |
| Presupuesto mensual por categoría | ✅ |
| Alertas 80%/100% de presupuesto | ✅ |
| Notificaciones push configurables | ✅ |
| Deudas y préstamos | ✅ |
| Reportes mensuales automáticos (Edge Function + cron) | ✅ |

## No implementado (sin plan actual)

- Google OAuth
- OCR de tickets (solo adjunto de foto)
- Offline / caché local
- Objetivos de ahorro (tabla existe, sin UI)
- Inversiones (tabla existe, sin UI)

## Cómo generar APK

```bash
pnpm install
pnpm exec tsc --noEmit
npx eas build -p android --profile preview
```
