# Publicar en Hostinger (Business Web Hosting) con deploy automático desde GitHub

El proyecto se publica como **una sola app Node.js**: el backend sirve la API en `/api` y también
la página compilada del frontend. Así todo queda en el mismo dominio y no hay que configurar CORS.

## 1. Base de datos

1. hPanel → **Bases de datos → Administración**: crear la base y el usuario (quedan con prefijo, ej. `u123456789_taller`).
2. **phpMyAdmin** → elegir la base → **Importar** → `backend/migrations/001_esquema_mysql.sql` → Continuar.

## 2. App Node.js conectada al repositorio

1. hPanel → **Sitios web → Agregar sitio web → Node.js** → **Importar repositorio de Git** y autorizar a Hostinger en GitHub (repositorio privado incluido).
2. Elegir el repositorio y la rama `main`, con esta configuración:

| Campo | Valor |
|---|---|
| Carpeta raíz | `/` (la raíz del repositorio) |
| Versión de Node | 20 o superior |
| Comando de build | `npm run build` |
| Archivo de entrada / start | `backend/src/index.js` (o `npm start`) |

3. **Variables de entorno** (en la configuración de la app, no en el repositorio):

```
DB_HOST=localhost
DB_PORT=3306
DB_NAME=u123456789_taller
DB_USER=u123456789_admin
DB_PASSWORD=...
NODE_ENV=production
SESION_SECRETO=...            # 32+ caracteres al azar
SMTP_HOST=smtp.gmail.com      # opcional, ver CORREO-CLIENTES.md
SMTP_PORT=465
SMTP_SECURE=true
SMTP_USER=...
SMTP_PASS=...
```

`PORT` lo asigna Hostinger. `VITE_API_URL` no hace falta: el frontend usa `/api` del mismo dominio.

4. Desplegar. En los registros debe aparecer `MySQL verificado: <base>. API en puerto ...`.
   Si falta alguna tabla, la app no arranca y el registro dice cuál falta.

## 3. Primer usuario

Por SSH (hPanel → Avanzado → Acceso SSH), dentro de la carpeta de la app:

```bash
cd backend && ADMIN_PASSWORD='la-contraseña' npm run usuario:admin -- --usuario admin --nombre "Dueño del taller"
```

## Actualizaciones

Con el repositorio conectado, cada `git push` a `main` vuelve a compilar y publicar la app.
Si en algún momento hay que agregar tablas o columnas, se suman al archivo de esquema y se vuelve a importar
(es repetible: no toca lo que ya existe).

## Qué hace `npm run build`

Instala las dependencias del backend (sin las de desarrollo) y del frontend, y compila el frontend en `frontend/dist`.
