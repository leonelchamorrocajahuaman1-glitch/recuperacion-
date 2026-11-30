# PHONE RECOVERY AI — Sistema simulado de recuperación de celulares

> **PHONE RECOVERY AI — MODO DEMOSTRACIÓN.** Las credenciales, verificaciones y ubicaciones mostradas son ficticias. Este sistema no localiza dispositivos reales.

Plataforma web de demostración académica que **simula** el proceso de recuperación y localización de un teléfono perdido, con una estética de centro de operaciones de ciberseguridad (glassmorphism, neón azul/cian, efectos de escaneo).

## Cómo ejecutarlo

No requiere instalación ni compilación. Puedes:

- Abrir `index.html` directamente en el navegador, **o**
- Servir la carpeta con un servidor estático (recomendado):

```bash
cd PHONE-RECOVERY-AI
python3 -m http.server 8080
```

y abrir `http://localhost:8080`.

> El mapa (Leaflet + mosaicos de OpenStreetMap) y las fuentes de Google necesitan conexión a Internet. Sin conexión, la aplicación funciona igual y el mapa muestra un aviso con las coordenadas de demostración.

### Credenciales de demostración

| Campo  | Valor                   |
|--------|-------------------------|
| Correo | `demo@phonerecovery.ai` |
| Clave  | `DEMO-2026`             |

El botón **«Usar credenciales de demostración»** las rellena automáticamente. Cualquier otra combinación se rechaza.

## Flujo de la aplicación

1. **Inicio de sesión** (`index.html`): validación local, indicador de seguridad y animación de autenticación.
2. **Panel principal** (`dashboard.html`): bienvenida, indicadores, dispositivos registrados, últimas búsquedas (con filtro), estado del sistema (con diagnóstico), panel de actividad en vivo y botón **NUEVA RECUPERACIÓN**.
3. **Formulario de recuperación** (`recovery.html`): marca, modelo, nombre, IMEI ficticio, correo de demostración y clave ficticia, con validación en tiempo real y vista previa.
4. **Simulación**: 6 etapas animadas (inicialización → verificación → base de datos demo → GPS simulado → procesamiento → dispositivo localizado) con barra de progreso, radar y terminal de mensajes. Se puede cancelar.
5. **Resultados** (`results.html`): estado, datos del dispositivo, batería, señal y última conexión simuladas, y mapa interactivo con marcador, círculo de precisión y animación de señal GPS sobre un punto fijo en Huánuco, Perú.

## Base de datos (Supabase)

Todo lo que se registra en la aplicación se guarda en una base de datos **PostgreSQL en Supabase** (proyecto `phone-recovery-ai`, región São Paulo):

| Tabla | Qué guarda |
|-------|-----------|
| `pra_devices` | Dispositivos registrados (marca, modelo, nombre, IMEI ficticio, correo demo, estado) |
| `pra_simulations` | Historial de simulaciones con todos sus resultados (ubicación demo, batería, señal, etc.) |
| `pra_activity` | Panel de actividad: inicios/cierres de sesión, búsquedas, intentos de acceso rechazados, borrados… |

- **No se guardan contraseñas**: ni la clave de inicio de sesión ni la «contraseña anterior» del formulario. Tampoco se guarda lo que se escribe en un intento de acceso fallido; solo que ocurrió.
- La base de datos valida los datos: solo acepta IMEI de 15 dígitos y correos de los dominios de prueba.
- El navegador guarda una copia en `localStorage`: la interfaz carga al instante y, si no hay conexión, los cambios quedan en cola y se envían al reconectar.
- El panel muestra el estado de la base de datos y un botón **Sincronizar**; además se actualiza solo cada 30 s.
- La conexión se configura en `js/config.js` (URL y clave *publishable*, que es pública por diseño). El esquema está en `database/schema.sql`.
- Los datos se comparten entre todos los que usen la demo, porque todos entran con la misma cuenta ficticia.

Para ver los datos: [Supabase](https://supabase.com/dashboard/project/ravpqgkcoomqjkoeoxjq/editor) → *Table Editor*.

## Reglas de validación del formulario

| Campo | Regla |
|-------|-------|
| Marca | Obligatoria (lista) |
| Modelo | 2–40 caracteres (letras, números, `. + - ( )`) |
| Nombre del dispositivo | 3–30 caracteres |
| IMEI ficticio | 15 dígitos con dígito de control Luhn (botón para generar uno de prueba) |
| Correo de demostración | Solo dominios de prueba: `@demo.pra`, `@phonerecovery.ai`, `@example.com` |
| Contraseña anterior (ficticia) | Formato obligatorio `DEMO-` + 4 a 8 dígitos. **Nunca se guarda**; se borra al iniciar la simulación |

## Privacidad y alcance

- Los datos ficticios se guardan en Supabase (ver arriba) con copia local en el navegador.
- No se solicitan ni se aceptan contraseñas reales de Gmail, Google, Apple ni de otros servicios.
- No se rastrea ningún teléfono ni se accede a cuentas externas.
- La ubicación es **siempre** el mismo punto de demostración en Huánuco, Perú; el mapa indica claramente que es simulada.
- **Restaurar demo** (panel) recarga los datos de ejemplo; **Borrar** vacía el historial.

## Estructura

```
PHONE-RECOVERY-AI/
├── index.html          # Inicio de sesión
├── dashboard.html      # Panel principal
├── recovery.html       # Formulario + overlay de simulación
├── results.html        # Resultados + mapa
├── css/
│   └── styles.css      # Estilos (tokens, glassmorphism, animaciones, responsive)
├── js/
│   ├── config.js       # URL y clave pública de Supabase
│   ├── db.js           # Sincronización con la base de datos (API REST, cola sin conexión)
│   ├── auth.js         # Núcleo: sesión demo, almacenamiento, iconos, notificaciones, transiciones, datos precargados
│   ├── dashboard.js    # Lógica del panel
│   ├── recovery.js     # Validación del formulario e IMEI ficticio
│   ├── simulation.js   # Motor de la simulación por etapas
│   └── results.js      # Pantalla de resultados y mapa Leaflet
├── database/
│   └── schema.sql      # Tablas, restricciones y políticas RLS
└── assets/
    ├── images/logo.svg
    └── icons/favicon.svg
```

## Tecnologías

HTML5 · CSS3 · JavaScript Vanilla · Supabase (PostgreSQL) · [Leaflet 1.9.4](https://leafletjs.com/) · [OpenStreetMap](https://www.openstreetmap.org/)
