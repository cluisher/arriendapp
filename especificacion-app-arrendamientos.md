# Especificación Funcional y Técnica — App de Gestión de Arrendamientos

## 1. Visión General

Aplicación web **responsive** (mobile-first, adaptable a tablet y escritorio), con **tema claro**, orientada a arrendadores en Colombia (personas naturales o pequeñas administraciones de inmuebles) para gestionar arrendatarios, contratos, pagos, servicios compartidos, contabilidad y notificaciones, con soporte **multi-tenant**, **modo offline con sincronización** y cumplimiento de buenas prácticas de seguridad (**OWASP Top 10**).

### 1.1 Stack tecnológico sugerido

| Capa | Opción sugerida | Motivo |
|---|---|---|
| Frontend | React + TypeScript + Tailwind CSS (PWA) | Responsive nativo, instalable en celular/tablet, un solo código para todas las plataformas |
| Backend | Node.js (NestJS) o similar, API REST/GraphQL | Modularidad, buen soporte de librerías de seguridad y colas de trabajo |
| Base de datos local (offline) | SQLite / IndexedDB (vía Dexie.js o WatermelonDB) | Persistencia local en el dispositivo, gratis |
| Base de datos en la nube | PostgreSQL gestionado (Supabase / Neon / Railway free tier) | Sincronización, backups, plan gratuito para empezar |
| Sincronización offline-first | CRDT o cola de cambios con `updated_at` + resolución de conflictos "last write wins" o por campo | Evita duplicados y pérdidas de datos al reconectar |
| Cache | Service Worker (Workbox) + Redis gratuito (Upstash free tier) para cache de servidor | Cache de assets en cliente y cache de queries frecuentes en servidor, sin costo inicial |
| Autenticación | JWT + Refresh Token + MFA (TOTP con `otplib`, gratis) | Estándar de mercado, sin dependencia de proveedores pagos |
| Firma electrónica | Firma con OTP + captura de foto/selfie + geolocalización + hash del documento (evidencia técnica) | Ajustado al marco legal colombiano (ver sección 3) |
| Notificaciones email | SMTP gratuito (Brevo/Sendinblue, Mailjet o Resend, planes free) | Cuotas gratuitas suficientes para volumen bajo/medio |
| Notificaciones SMS | Twilio (plan de prueba) o proveedor local colombiano | Evaluar costo por SMS; el correo puede ser el canal principal gratuito |
| Verificación de antecedentes | Consulta a fuentes públicas gratuitas (ver sección 2.4) | Sin costo, pero con limitaciones legales que deben advertirse al usuario |
| Hosting | **Cloudflare Pages** (frontend) + **Cloudflare Workers** (backend/API) + **Cloudflare D1/R2** (BD/archivos, free tier) | Todo en una sola plataforma gratuita, con CDN y protección DDoS incluida |
| Anti-bot / Captcha | **Cloudflare Turnstile** (gratuito) | Reemplaza captchas tradicionales, protege login/registro/firma sin fricción para el usuario |
| Cifrado extremo a extremo | TLS 1.3 en tránsito + cifrado de campo (AES-256-GCM) para datos contables/sensibles antes de guardarlos | Evita que la información pueda ser interceptada o leída incluso si se accede a la base de datos |

---

## 2. Módulo 1 — Registro de Arrendatario y Contrato

### 2.1 Formulario de registro

Campos:
- Nombre completo del arrendatario (obligatorio)
- Tipo de documento y número de identificación (obligatorio, necesario para el contrato)
- Tipo de bien arrendado: `Inmueble` | `Vehículo` | `Otro` (obligatorio)
- Ubicación / dirección (**opcional**, se oculta u opcionaliza si el tipo de bien es vehículo u otro bien mueble)
- Número de apartamento / interior (**opcional**, solo aplica a inmuebles)
- Número de personas que habitan (**opcional**, solo aplica a inmuebles)
- Número de celular (obligatorio, se usa para notificaciones y firma)
- Correo electrónico (obligatorio, para envío de contrato y notificaciones)
- Fecha de inicio del contrato (obligatorio)
- Duración del contrato (meses) (obligatorio)
- Valor mensual del canon (obligatorio)
- Observaciones (texto libre, opcional)
- Adjuntar documentos (opcional, múltiples archivos: cédula, referencias, etc.)

### 2.2 Validación de antecedentes (fuentes públicas gratuitas)

Antes de generar el contrato, ofrecer botón **"Consultar antecedentes públicos"** que abra o consulte (según disponibilidad de API) fuentes oficiales gratuitas, por ejemplo:
- Consulta de antecedentes judiciales — Policía Nacional (`antecedentes.policia.gov.co`)
- Consulta de procesos judiciales — Rama Judicial (Consulta de Procesos Nacional Unificada)
- Boletín de responsables fiscales — Contraloría General
- Consulta RUES / Cámara de Comercio (si aplica a persona jurídica)
- Consulta de datos crediticios: advertir que centrales de riesgo (Datacrédito, CIFIN) **no son gratuitas** ni tienen API pública abierta; solo se puede enlazar al portal para que el arrendatario aporte su propio reporte (habeas data).

> **Nota legal importante:** estas consultas deben hacerse con **autorización expresa del arrendatario** (Ley 1581 de 2012 - Habeas Data). La app debe registrar el consentimiento antes de realizar cualquier consulta.

### 2.3 Generación del contrato de arrendamiento (Ley colombiana)

- Generar el contrato en PDF a partir de una plantilla ajustada a la **Ley 820 de 2003** (régimen de arrendamiento de vivienda urbana) y al Código Civil/Comercio si es otro tipo de bien, incluyendo:
  - Identificación de las partes
  - Objeto del contrato y destinación
  - Canon, forma y fecha de pago, incrementos anuales (IPC)
  - Depósito o garantías
  - Causales de terminación y restitución
  - Cláusula de tratamiento de datos personales
  - Cláusula de firma electrónica y validez probatoria (Ley 527 de 1999)
- Permitir edición de cláusulas antes de enviar a firma.

### 2.4 Firma electrónica en línea

- Generar un **link único y con expiración** enviado al arrendatario (correo y/o SMS) para firmar.
- En el link, el arrendatario:
  1. Revisa el contrato.
  2. Firma dibujando su firma o aceptando con OTP (código de un solo uso enviado a su celular).
  3. Sube foto de su documento de identidad y/o selfie de verificación (control de identidad).
  4. El sistema registra: IP, dispositivo, fecha/hora, geolocalización (si el usuario la permite), y genera un **hash SHA-256** del documento firmado como evidencia de integridad, conforme a la **Ley 527 de 1999** y el **Decreto 2364 de 2012** sobre firma electrónica.
- Al firmar ambas partes, el contrato queda bloqueado (no editable) y se almacena en la nube y localmente.

### 2.5 Terminación y renovación/apertura de nuevo contrato

- Opción **"Terminar contrato"** sobre un contrato activo, que exige:
  - Fecha efectiva de terminación.
  - Motivo (mutuo acuerdo, incumplimiento, vencimiento de plazo, restitución voluntaria, etc.).
  - Estado final de cuentas (saldo a favor/en contra, depósito a devolver).
  - Firma o aceptación digital de la terminación por ambas partes (mismo mecanismo de la sección 2.4), quedando como anexo del contrato original.
- Al terminar un contrato, el inmueble/bien queda disponible y su histórico (pagos, servicios, contabilidad) permanece consultable pero archivado.
- Opción **"Abrir nuevo contrato"** para el mismo inmueble/bien:
  - Con el mismo arrendatario (renovación) o con uno nuevo.
  - Permite copiar datos del contrato anterior (canon, cláusulas, servicios compartidos) como plantilla de partida, editables antes de enviar a firma.
  - Genera un nuevo `contrato_id`, sin mezclar el histórico contable/de pagos con el contrato anterior.
- El dashboard y los reportes deben distinguir contratos **activos**, **terminados** e **históricos** por inmueble.

---

## 3. Módulo 2 — Tablero de Control (Dashboard)

- Resumen general: número de inmuebles/bienes arrendados, arrendatarios activos, contratos por vencer.
- Estado de pagos del mes actual: **Pagado / Parcial / Pendiente / Vencido**, por color (verde/amarillo/rojo).
- Gráfico de ingresos mensuales vs. esperados.
- Indicador de cartera vencida (días de mora, monto adeudado).
- Próximos vencimientos de contrato (30/60/90 días).
- Filtro por inmueble, arrendatario o rango de fechas.

---

## 4. Módulo 3 — Notificaciones de Vencimiento (correo/SMS)

- Job mensual automático (cron) que revisa la fecha de pago pactada por contrato.
- Envío de recordatorio antes del vencimiento (configurable: ej. 5, 3 y 1 día antes) y aviso de mora después del vencimiento.
- Canal configurable por arrendatario: correo, SMS o ambos.
- **Control anti-spam:** máximo **1 mensaje por día** por arrendatario/asunto (regla de negocio + tabla de control de envíos con timestamp del último envío), cumpliendo buenas prácticas y evitando incurrir en acoso de cobro (Ley 1266 de 2008 y normas de protección al consumidor).
- Plantillas de mensaje editables por el arrendador.

---

## 5. Módulo 4 — Contabilidad (Ingresos y Gastos)

- Registro de **ingresos**: pagos de arriendo, administración, servicios, depósitos.
- Registro de **gastos**: mantenimiento, impuestos (predial), seguros, comisiones, reparaciones.
- Categorización de gastos e ingresos.
- Balance por inmueble y balance consolidado (todos los inmuebles/tenant).
- Estado de resultados simple (ingresos - gastos = utilidad neta) por mes/año.
- Adjuntar soporte (factura/foto) a cada movimiento contable.

---

## 6. Módulo 5 — Registro de Pagos por Inmueble

- Por cada periodo (mes) y cada inmueble/bien arrendado, permitir marcar:
  - **Pagó completo** (fecha de pago, medio de pago).
  - **Pagó parcial** (monto abonado, fecha, saldo pendiente).
  - **No pagó**.
- Histórico de abonos hasta completar el 100% del canon (registro tipo "cuenta corriente" por contrato/mes).
- Cálculo automático de mora e intereses si se configura (opcional, respetando topes legales de interés moratorio - tasa de usura certificada por la Superfinanciera).

---

## 7. Módulo 6 — Servicios Compartidos por Apartamento

- Configuración por inmueble: ¿comparte servicios? (agua, gas, energía, internet, etc.)
- Método de prorrateo por servicio:
  - **Por cabezas** (número de personas que habitan).
  - **Por contador interno** (lectura individual vs. lectura total).
  - **Por partes iguales** (opcional adicional).
- Ingreso de la factura total del servicio + lecturas o número de personas de cada unidad.
- Cálculo automático del valor a pagar por cada apartamento/unidad.
- Marcado de pago por unidad y por servicio (igual lógica que el módulo 5).
- Notificación del valor a pagar y su vencimiento (usa el mismo motor del módulo 4, respetando el límite de 1 mensaje diario).

---

## 8. Módulo 7 — Administración (Cuota de Administración)

- Campo para activar/desactivar cobro de administración por inmueble.
- Definir valor fijo o variable (ej. por coeficiente de copropiedad).
- Incluir en el mismo ciclo de pago y notificación que el canon o de forma independiente (configurable).
- Reporte de administración recaudada vs. pendiente.

---

## 9. Módulo 8 — Reportes Descargables

- Reporte de cartera (pagos pendientes/vencidos) — PDF/Excel.
- Reporte contable (ingresos/gastos por periodo) — PDF/Excel.
- Reporte de contratos activos/vencidos — PDF.
- Reporte de servicios compartidos por inmueble — PDF/Excel.
- Certificado de pagos por arrendatario (útil para trámites) — PDF.
- Exportación general de datos del tenant (backup) — JSON/CSV.

---

## 10. Módulo 9 — Multi-tenant y Administración de Usuarios

- Al registrarse, cada usuario crea un **tenant** (puede representar una persona, familia o administración de inmuebles).
- El propietario del tenant puede **invitar a otros usuarios** (ej. familiares, socios, contador) con roles y permisos:
  - `Owner` (control total)
  - `Admin` (gestión de inmuebles y pagos, sin borrar tenant)
  - `Contador` (solo módulo contable/reportes)
  - `Solo lectura` (consulta de dashboard/reportes)
- Aislamiento estricto de datos entre tenants (multi-tenancy a nivel de base de datos: `tenant_id` en cada tabla + políticas de Row Level Security si se usa PostgreSQL/Supabase).
- Gestión de usuarios: activar/desactivar, reenviar invitación, remover acceso.

### 10.1 Autenticación y MFA

- Registro con correo + contraseña (hash con `bcrypt`/`argon2`).
- **MFA obligatorio u opcional configurable**: TOTP (Google Authenticator/Authy) vía librería gratuita, o código OTP por correo/SMS como respaldo.
- Recuperación de contraseña segura (token de un solo uso, expiración corta).
- **Control de intentos de contraseña:**
  - Contador de intentos fallidos por usuario/IP.
  - Bloqueo progresivo (ej. 5 intentos → espera 1 min; siguientes fallos → espera creciente tipo backoff exponencial).
  - Bloqueo temporal o notificación de "cuenta bloqueada" al correo tras superar un umbral (ej. 10 intentos), con opción de desbloqueo por verificación de identidad.
  - Registro de auditoría de intentos fallidos (IP, dispositivo, fecha/hora) para detectar fuerza bruta o credential stuffing.
- **Cloudflare Turnstile** en login, registro, recuperación de contraseña y formulario de firma electrónica, para bloquear bots sin captchas molestos.
- Cierre de sesión manual y **expiración automática de sesión** por inactividad.
- Cierre de sesión en todos los dispositivos (revocación de refresh tokens).

---

## 11. Módulo 10 — Seguridad (OWASP Top 10 y buenas prácticas)

Checklist a implementar:

- **A01 - Control de acceso roto:** verificación de `tenant_id` y rol en cada endpoint; nunca confiar en IDs enviados desde el cliente.
- **A02 - Fallas criptográficas:** **cifrado de punto a punto obligatorio** — TLS 1.3/HSTS en todo el tránsito de datos (especialmente información contable y de pagos, que no debe poder ser interceptada en la red), contraseñas con `argon2`/`bcrypt`, y **cifrado adicional a nivel de campo (AES-256-GCM)** para datos altamente sensibles en reposo (documentos de identidad, contratos, movimientos contables), de forma que ni siquiera un acceso directo a la base de datos exponga la información en claro. Gestión de llaves separada del servidor de aplicación (ej. Cloudflare Secrets/KMS gratuito o variables cifradas).
- **A03 - Inyección:** uso de ORM con consultas parametrizadas (Prisma/TypeORM), validación estricta de inputs (Zod/Joi).
- **A04 - Diseño inseguro:** modelado de amenazas básico por módulo (especialmente firma electrónica y pagos).
- **A05 - Configuración de seguridad incorrecta:** cabeceras seguras (Helmet.js), CORS restringido, variables de entorno fuera del código.
- **A06 - Componentes vulnerables:** análisis de dependencias (`npm audit`, Dependabot/Snyk gratuito).
- **A07 - Fallas de identificación y autenticación:** MFA, límite de intentos, tokens JWT de corta duración + refresh tokens rotativos.
- **A08 - Fallas de integridad de software y datos:** verificación de integridad de contratos firmados (hash), firmas de builds/CI.
- **A09 - Fallas de registro y monitoreo:** logs de auditoría (quién hizo qué y cuándo), alertas de accesos sospechosos.
- **A10 - SSRF:** validar y restringir cualquier URL externa que la app consuma (ej. consultas a fuentes de antecedentes).
- Cumplimiento de **Ley 1581 de 2012 (Habeas Data)** y **Ley 1273 de 2009 (delitos informáticos)**: política de privacidad, consentimiento informado, derecho a solicitar eliminación de datos.
- Rate limiting en endpoints críticos (login, envío de OTP, firma), reforzado con **Cloudflare Turnstile** y las reglas de firewall gratuitas de Cloudflare (WAF básico).
- Backups cifrados y periódicos de la base de datos en la nube.

---

## 12. Módulo 11 — Cache

- **Cliente:** Service Worker con Workbox para cachear assets estáticos y permitir uso offline de la interfaz (PWA).
- **Servidor:** cache de consultas frecuentes (dashboard, reportes) con Redis gratuito (ej. Upstash free tier) o cache en memoria (`node-cache`) si el volumen es bajo.
- Invalidación de cache al registrar pagos, contratos o cambios contables relevantes.

---

## 13. Módulo 12 — Base de Datos Local + Nube con Sincronización Offline

- **Local (dispositivo):** SQLite (apps nativas/PWA) o IndexedDB (navegador), para permitir operar sin conexión (registrar pagos, consultar contratos, ver dashboard con última data disponible).
- **Nube:** PostgreSQL gestionado, como fuente de verdad y respaldo entre dispositivos/usuarios del mismo tenant.
- **Sincronización:**
  - Cola de cambios pendientes (`sync_queue`) con marca de tiempo y tipo de operación (crear/actualizar/eliminar).
  - Al recuperar conexión, sincronización automática en segundo plano.
  - Resolución de conflictos: por campo con `updated_at` más reciente, o notificación al usuario si hay conflicto no resoluble automáticamente (ej. dos ediciones simultáneas del mismo contrato).
  - Indicador visual de estado: "Sincronizado" / "Pendiente de sincronizar" / "Sin conexión".

---

## 14. Requisitos No Funcionales

- **Responsive:** diseño mobile-first con puntos de quiebre para tablet (≥768px) y escritorio (≥1024px).
- **Tema claro** por defecto (paleta clara, alto contraste para legibilidad).
- **Accesibilidad:** cumplir WCAG AA básico (contraste, tamaños táctiles mínimos de 44px en móvil).
- **Rendimiento:** carga inicial optimizada (lazy loading de módulos), cache descrito en sección 12.
- **Escalabilidad:** arquitectura modular que permita separar el backend en microservicios si el número de tenants crece.
- **Internacionalización:** aunque el enfoque es Colombia, dejar preparada la app para moneda y formato de fecha configurables.

---

## 15. Roadmap Sugerido (fases del MVP)

1. **Fase 1:** Autenticación multi-tenant + MFA + registro de arrendatario + módulo de pagos básico.
2. **Fase 2:** Generación de contrato + firma electrónica.
3. **Fase 3:** Dashboard + notificaciones automáticas (correo/SMS).
4. **Fase 4:** Contabilidad + servicios compartidos + administración.
5. **Fase 5:** Reportes descargables + cache + PWA offline + sincronización.
6. **Fase 6:** Hardening de seguridad (auditoría OWASP) y pruebas de carga.
