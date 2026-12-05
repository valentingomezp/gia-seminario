# Correos a clientes (SCRUM-158)

El sistema le envía correos al cliente en dos momentos:

| Cuándo | Qué recibe el cliente | Se puede reenviar desde |
|---|---|---|
| Al **emitir un presupuesto** | El detalle del presupuesto, el total y la vigencia | Presupuestos → Ingresos pendientes → botón **Enviar** |
| Al pasar una OT a **Lista para retirar** | Aviso de que puede retirar el vehículo, con los trabajos y el total | Detalle de la OT → **Reenviar aviso** |

Si el cliente no tiene email cargado, o el envío falla, el presupuesto o el cambio de estado
se registran igual y la pantalla avisa que el correo no se envió.

## Nuevo estado de la OT: "Lista para retirar"

```
Pendiente → En proceso → Lista para retirar → Finalizada (cerrada y entregada)
                 ↑               │
                 └───────────────┘  (si hay que seguir trabajando)
```

- Se sigue pudiendo pasar de **En proceso** a **Finalizada** directamente (cuando el cliente espera en el taller).
- "Lista para retirar" es un estado abierto: los repuestos siguen reservados y se descuentan al cerrar y entregar.

## Modo prueba (por defecto)

Sin configuración, los correos se mandan a una casilla de prueba de **Ethereal**: no le llegan a
nadie, y la pantalla muestra el link **"Ver el correo enviado (modo prueba)"** para verlo. Sirve para
desarrollar y para la demo.

## Configurar la casilla real del taller (Gmail)

1. En la cuenta de Gmail del taller, activar la verificación en dos pasos.
2. Crear una **contraseña de aplicación** en https://myaccount.google.com/apppasswords
3. Agregar en `backend/.env` (este archivo no se sube al repositorio):

```env
SMTP_HOST=smtp.gmail.com
SMTP_PORT=465
SMTP_SECURE=true
SMTP_USER=correo-del-taller@gmail.com
SMTP_PASS=la-contraseña-de-aplicación
CORREO_REMITENTE="Taller El Palomo <correo-del-taller@gmail.com>"

# Opcionales: aparecen al pie de los correos
TALLER_NOMBRE=Taller El Palomo
TALLER_TELEFONO=351 000-0000
TALLER_DIRECCION=Dirección del taller
```

4. Reiniciar el backend.

> **Atención con los datos de prueba:** con la casilla real configurada, los correos le llegan de
> verdad al email de cada cliente. Los datos demo (`npm run db:demo`) usan direcciones
> `@example.com`, que no existen, para que ningún mensaje le llegue a una persona real.
