# Taller-Mecanico---SIN-2026


# Gestión Integral de Taller Automotriz - "El Palomo"

Este proyecto es un Sistema para Taller Mecánico desarrollado para la cátedra de Seminario Integrador de la Universidad Tecnológica Nacional, Facultad Regional Córdoba (UTN FRC), correspondiente al curso 3K01 del año 2026. 

El propósito principal del software es agilizar el trabajo del dueño de un taller mecánico mediante un sistema funcional y completo de gestión de servicios.

## 🛠️ Stack Tecnológico

El sistema utiliza una arquitectura Cliente-Servidor comunicada a través de una API REST:

*   **Frontend:** React.js empaquetado con Vite (JavaScript/TypeScript)[cite: 1].
*   **Backend:** Node.js utilizando el framework Express.js para la API RESTful
*   **Base de Datos:** MySQL 8 / MariaDB (compatible con Hostinger y phpMyAdmin).
*   **ORM:** Sequelize para modelar la base de datos desde el código.

## 📂 Estructura del Proyecto

El repositorio está organizado como un monorepo, conteniendo el frontend y el backend por separado: 

```text
Taller-Mecanico--SIN-2026/
├── frontend/                  (React + Vite)
│   ├── src/
│   │   ├── assets/            (Imágenes, íconos)
│   │   ├── components/        (Componentes reutilizables)
│   │   ├── pages/             (Vistas principales)
│   │   ├── hooks/             (Custom hooks de React)
│   │   ├── services/          (Llamadas a la API)
│   │   ├── App.jsx            (Enrutador principal)
│   │   └── main.jsx           (Punto de entrada)
│   └── package.json
└── backend/                   (Node + Express)
    ├── src/
    │   ├── config/            (Configuración de DB)
    │   ├── controllers/       (Lógica de negocio)
    │   ├── models/            (Consultas a la BD / Tablas)
    │   ├── routes/            (Definición de endpoints)
    │   ├── middlewares/       (Autenticación, errores)
    │   └── index.js           (Servidor Express)
    ├── .env                   (Variables de entorno)
    └── package.json

```

## 📝 Convenciones de Nombrado

Para mantener la consistencia en la base de código, el equipo ha acordado el siguiente estándar:

| Capa | Elemento | Convención | Ejemplo |
| --- | --- | --- | --- |
| **Frontend** | Archivos de Componentes | `PascalCase` | `UserProfile.jsx`<br> |
| **Frontend** | Archivos de Lógica/Hooks | `camelCase` | `useAuth.js`, `api.js`<br> |
| **Backend** | Nombres de Archivos | `camelCase` | `userRoutes.js`<br> |
| **Backend** | Clases / Modelos | `PascalCase` | `class User {}`<br> |
| **Backend** | Funciones y Variables | `camelCase` | `getUserById`<br> |
| **BD** | Tablas en PostgreSQL | `snake_case` | `users`, `order_items`<br> |
| **BD** | Columnas en PostgreSQL | `snake_case` | `first_name`, `created_at`<br> |

## 🚀 Flujo de Trabajo y Metodología

La interacción y coordinación del equipo de desarrollo se realiza bajo el marco de trabajo ágil Scrum, con Sprints de dos semanas de duración.
La herramienta seleccionada para la administración, seguimiento y control de este proyecto es Jira. Todo el código debe estar asociado a sus respectivos tickets mediante las integraciones con GitHub.

### Redacción de Commits (Conventional Commits)

Los commits deben seguir la convención semántica:

* `feat:` Nueva funcionalidad.
* `fix:` Corrección de un error.
* `chore:` Tareas de mantenimiento.
* `docs:` Cambios en documentación.
* `refactor:` Refactorización de código sin añadir funciones.

## 👥 Equipo de Desarrollo

El equipo a cargo del desarrollo está conformado por:

* **Aimar, María Paula** (410534) - Desarrollador Back-end / Analista


* **Cagliero Palma, Joaquín Andrés** (409233) - Desarrollador / DBA


* **Canuto, Francisco** (409087) - Tester


* **Gómez Pucheta, Valentín** (95529) - Desarrollador Fullstack


* **Leyton, Christopher** (414649) - Product Owner / UX Designer


* **Veron Arguello, Lautaro Adriel** (95542) - Scrum Master / Desarrollador Front-end



**Docentes de Cátedra:** Ing. María Cecilia Ortiz, Ing. Daniel Rodolfo Herrera, Ing. Rita Pérez Macchi.

## Preparación del entorno

El esquema se crea explícitamente antes de iniciar la API, importando `backend/migrations/001_esquema_mysql.sql` en phpMyAdmin o con `npm run db:prepare`. El servidor no crea ni modifica tablas: al arrancar verifica que el esquema esté completo. Ver [Base de datos MySQL](docs/BASE-DE-DATOS-MYSQL.md).

## Publicación

Se publica en Hostinger como una sola app Node.js (API + frontend compilado), con deploy automático en cada push a `main`. Ver [Publicar en Hostinger](docs/DEPLOY-HOSTINGER.md).
