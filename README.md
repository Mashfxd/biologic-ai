# BioLogic AI - Sistema de Gestión Zootécnica con IA

Sistema web fullstack desarrollado con **Next.js 16 (App Router)**, **Prisma ORM (PostgreSQL)**, **Tailwind CSS v4**, **Zod** y **Google Gemini AI (`@google/genai`)** para la gestión integral y optimización productiva de animales menores (cuyes, conejos y gallinas).

---

## Características Principales

- **Dashboard Zootécnico en Tiempo Real**: Población Activa, Morbilidad, Mortalidad, Nacimientos, **Índice de Conversión Alimenticia (ICA)** y evolución mensual real de peso promedio.
- **BioLogic IA (`@google/genai`)**: Análisis técnico automatizado con Gemini 2.5 Flash protegido con `systemInstruction`, límites de tasa y respaldo determinista basado en reglas zootécnicas.
- **Módulos Operativos Multiespecie**:
  - **Inventario (`/animals`)**: Control de reproductores y engorde con razas y alertas de empadre específicas por especie (Cuy: H ≥ 800 g / M ≥ 900 g; Conejo: H ≥ 2800 g / M ≥ 3000 g; Gallina: H ≥ 1500 g / M ≥ 2000 g).
  - **Producción (`/production`)**: Registro de partos, pozas, validación de misma especie entre madre/padre y cálculo de destete según especie (14 días en cuyes, 30 días en conejos).
  - **Alimentación (`/feeding`)**: Control de raciones y consumo acumulado en kg.
  - **Salud Animal (`/health`)**: Historial clínico con cambio automático a *En Tratamiento (`SICK`)* al registrar nuevos episodios sin alterar estados históricos al corregir erratas.
  - **Crecimiento (`/growth`)**: Bitácora de pesajes sincronizada transaccionalmente con `currentWeight` y `readyForMating`.
  - **Usuarios y Roles (`/users`)**: Control de acceso basado en roles (`ADMIN` y `OPERATOR`) con protección contra auto-degradación o eliminación del último administrador, JWT (`jose`) en cookies `HttpOnly` y `proxy.js`.

---

## Requisitos y Variables de Entorno

Copia `.env.example` a `.env` y completa tus credenciales:

```env
DATABASE_URL="postgresql://usuario:password@localhost:5432/biologic_ai"
JWT_SECRET="una_clave_secreta_segura_de_al_menos_32_caracteres"
GEMINI_API_KEY="tu_api_key_de_google_gemini_opcional"
UPSTASH_REDIS_REST_URL=""
UPSTASH_REDIS_REST_TOKEN=""
```

---

## Instalación y Puesta en Marcha

```bash
# 1. Instalar dependencias
npm install

# 2. Sincronizar el esquema con la base de datos PostgreSQL
npx prisma migrate deploy

# 3. Crear el administrador inicial desde una terminal privada
# Define ADMIN_USERNAME, ADMIN_EMAIL y ADMIN_PASSWORD (mínimo 12 caracteres)
# como variables de entorno antes de ejecutar:
npm run seed

# 4. Iniciar servidor de desarrollo
npm run dev
```

---

## Seguridad, Consistencia y Operación

- **Autenticación y RBAC**: El login nunca crea cuentas y aplica rate limiting (5 intentos cada 15 minutos por IP; usa Upstash Redis en producción serverless o memoria local en desarrollo). Las rutas API validan el usuario y rol actuales contra PostgreSQL en cada solicitud.
- **Protección de Administradores y Contraseñas**: Las cuentas de usuario requieren contraseñas de al menos 10 caracteres (12 para el administrador inicial en `seed.js`) hasheadas con `bcrypt` (coste 12). El sistema impide auto-degradarse o dejar la aplicación sin ningún `ADMIN`.
- **Trazabilidad de Animales y Pesajes**: El peso inicial crea un pesaje normalizado a fecha calendario UTC (`America/Lima`). Un animal recién registrado sin historial operativo adicional puede eliminarse (limpiando su pesaje inicial en transacción); si ya cuenta con pesajes adicionales, salud, alimentación o partos, debe marcarse como *Vendido* o *Fallecido*.
- **Cálculo de ICA**: Empareja el alimento registrado después del primer pesaje y hasta el último `(first, last]` por animal, incluyendo pérdidas de peso, y devuelve `null` cuando no hay alimento o ganancia neta positiva.
- **Monitoreo**: Incluye `/api/healthcheck` (verifica conectividad con PostgreSQL), `/api/notifications` desacoplado de `/api/metrics`, headers de seguridad HTTP en `next.config.mjs` y workflow de CI en `.github/workflows/ci.yml`.

### Bases de datos existentes

Si ya creaste las tablas con `prisma db push`, verifica primero que coincidan con `202611050001_baseline` (incluidos índices y claves foráneas), respalda la base y ejecuta:

```bash
npx prisma migrate resolve --applied 202611050001_baseline
npx prisma migrate deploy
```

Para bases vacías basta con `npx prisma migrate deploy`.

### Validación local

```bash
npm run lint
npm test
npm run build
```
