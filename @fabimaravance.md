# Memoria del proyecto Fabimar Avance

## Identidad y repositorio

- Aplicación nueva: [Fabimar Avance](https://fabimarapp.web.app/), control de planta para avance de descabezado.
- Repositorio: jeffdfr87-spec/FabimarApp, rama main.
- Proyecto Firebase de destino: fabimarapp en la cuenta personal nueva. El inicio de sesión de Fabimar usa su cuenta administradora y no requiere verificación de correo.
- Base Firestore de destino: `(default)`, edición Standard, región `southamerica-west1`, plan Spark.
- Hosting de destino: sitio `fabimarapp`.
- Proyecto anterior de origen: `jeffersonapptic`; base `fabimaravance`, región `southamerica-west1`; hosting `fabimaravance`.
- Cuenta administradora de Fabimar: jefferson@administrador.app, UID QCqXcdlIBgQ8vCIwp92AKTbV7rs1. No necesita verificar el correo. No usar Gmail ni copiar credenciales del proyecto anterior.
- No guardar claves, tokens ni secretos en esta memoria.

## Estado de migración

- El usuario indicó no importar ningún dato del proyecto anterior. La nómina se volverá a cargar poco a poco, se creará una empresa nueva y las pesadas, tarifas, eventos y registros empiezan vacíos.
- Mantener el proyecto y el sitio anteriores intactos. Fabimar se mantiene en fabimarapp y no se cambia ni se borra el origen. El repositorio nuevo contiene código, no datos operativos migrados.
- El proyecto destino está en Spark, sin facturación. No habilitar Blaze/facturación.

## Límites acordados

- Mantener las funciones nuevas dentro del plan Spark: no depender de Blaze ni agregar Cloud Functions para estos flujos.
- Usar Firestore del lado del cliente con reglas que limiten las operaciones administrativas al propietario.
- La empresa no se crea automáticamente. Al primer ingreso del propietario la lista estará vacía y él debe crear la primera empresa. No sembrar Zhonglian.
- Conservar el contador global y los consecutivos de pesadas al eliminar una empresa.

## Acceso y empresas

- Se permiten hasta dos empresas registradas sin autorización extra.
- Las empresas adicionales generan una solicitud que solo el propietario puede aprobar o rechazar. El propietario puede autorizar y crear directamente.
- Solo el propietario puede ver y usar «Eliminar empresa…», colocado después de «Crear nueva empresa…» en el selector de empresa.
- La lista de eliminación carga solo nombres y estados. Los datos de la empresa se inspeccionan después de seleccionar «Eliminar»; si hay datos, se pide confirmación antes de borrarlos.
- El indicador del encabezado representa el estado de internet: rojo sin conexión, amarillo al conectar o comprobar, verde cuando responde una comprobación HTTP al mismo sitio. Se sondea cada 30 s, sin lecturas Firestore.
- La nómina es un padrón global compartido entre empresas. `employees/{employeeId}.companyId` conserva el contexto en el que se creó el perfil, no una empresa definitiva ni una pertenencia exclusiva.
- Al mostrar NOMINA o seleccionar a una persona para pesar, la empresa visible/operativa corresponde a la empresa activa. Los perfiles activos se comparten entre empresas; solo quien creó el perfil y los administradores pueden editarlo.
- Cada sesión de pesada conserva su `companyId`, por lo que el trabajo diario permanece en la empresa donde se hizo. La consulta personal agrupa libras e importes por fecha y empresa.
- Los pagos siguen guardados por persona y fecha, sin empresa. Si una persona trabaja en varias empresas el mismo día, el pago no se duplica en filas por empresa y solo se presenta en el saldo diario/persona.
- La eliminación bloquea nuevas escrituras mientras corre, elimina datos operativos de esa empresa (registros, asignaciones, pesadas y sus entradas/eventos), y libera un espacio del límite de empresas. Conserva los perfiles compartidos, sus fotos y recibos globales de pago.
- Si una eliminación se interrumpe, debe poder reanudarse desde la lista. La cancelación antes de borrar los datos restablece la empresa.
- Al borrar una empresa, conservar los perfiles compartidos de `employees`, sus fotos y los recibos globales de pagos.

## Flujos de operación ya solicitados

- En el formulario de pesaje, el cuadro azul muestra las libras netas del peso ingresado (balanza menos 5 lb por gaveta). El cuadro beige muestra las libras netas ya acumuladas de esa persona, sin sumar el peso en edición. El peso se añade al acumulado al pulsar «+» o «Guardar este pesaje».
- Junto al buscador de la nómina de la pesada abierta se muestra el total neto guardado de todas las personas. Incluye pesajes pendientes de sincronización una sola vez.
- Los pesajes pendientes permanecen en el dispositivo hasta recibir confirmación de Firestore; se reintentan con el mismo ID para evitar duplicados. Antes de enviarlos se recalculan tara y libras netas a partir del peso de balanza y las gavetas, incluso si fueron guardados por una versión anterior. Los errores de sincronización deben mostrarse con una causa útil y nunca borrar el dato local.
- El primer pesaje positivo y `positiveEntryId` se guardan en la misma transacción. La regla de esa actualización debe evaluarse antes de las reglas de cierre y anulación: con el orden anterior Firestore alcanzaba el límite de 1.000 expresiones y devolvía `permission-denied`. Si se agota la cuota de Firestore, pausar los reintentos progresivamente; nunca descartar la cola local.
- La lista de empresas y solicitudes del propietario tiene caché local y debe permanecer visible cuando Firestore agote la cuota diaria. Mostrar el motivo concreto (`resource-exhausted`) en los avisos y reanudar listeners automáticamente con pausas largas. La aplicación ya usa caché local persistente de Firestore.
- En la tabla de «NOMINA», nombres y apellidos tienen un aumento del 50% respecto al tamaño base de las celdas; cédula, ID y detalles complementarios conservan su tamaño.
- «Recuperación» es solo para el propietario y sus fechas predeterminadas son desde hoy hasta hoy, editables manualmente.
- Los listeners de Eventos y Recuperación se activan solo mientras se ve esa pestaña y se detienen al salir. Recuperación consulta eventos solo para el rango de fechas aplicado.
- Los listados de Administración se consultan solo al abrir esa pestaña. El selector no inspecciona todas las colecciones de cada empresa al iniciar.
- En «Pesadas», el filtro de fecha inicia desde hoy hasta hoy y se puede cambiar.
- El PDF de una fila contiene solo esa pesada y su botón va con fondo rojo y texto blanco en negrita. El PDF superior genera un solo archivo para el rango seleccionado.
- «Contador» se aplica a todas las pesadas del rango seleccionado; solo administradores pueden ingresar ese valor.
- La consulta de pagos permite leer un QR o buscar por nombre/cédula y, al consultar, cargar los datos de una sola persona para reducir lecturas de Firestore.

## Código y reglas

- Interfaz y flujos generales: `public/index.html`, `public/app.js`, `public/styles.css`.
- Registro de pesadas: `public/workflow.js`.
- Consulta de pagos: `public/weighing-payments.js`.
- Seguridad y validación del cliente: `firestore.rules`.
- Índices de consultas compuestas: `firestore.indexes.json`.
- Desplegar cambios de interfaz y reglas a Hosting y Firestore; no desplegar Functions para estas características.

## Sincronización y cuota diaria de Firestore

- El proyecto anterior agotó lecturas diarias de Firestore el 15 dic 2026. La app nueva debe reducir consultas y mostrar errores de cuota con claridad. La facturación de `fabimarapp` está deshabilitada; no habilitarla ni cambiar de plan sin autorización explícita del propietario.
- Las lecturas de pesadas deben limitarse al día de trabajo o al rango que el usuario seleccionó. Para usuarios no administradores, incluir también `companyId`; el índice compuesto de `weighingSessions(companyId ASC, fecha ASC)` ya está creado y listo.
- La consulta personal de pagos debe resolver primero a una persona y consultar sus entradas por `employeeId` y rango de fechas. Evitar leer las entradas completas de todas las pesadas.
- Todos los listeners de tarifas, pagos, nómina, pesadas y empresas deben reintentar cuando el error sea temporal. Para `resource-exhausted`, `public/firestore-retry.js` espera el restablecimiento diario de Firestore en horario del Pacífico y hace reintentos espaciados al inicio de ese período.
- Conservar la caché persistente y la bandeja local de pesajes. Nunca borrar pesajes locales hasta recibir confirmación del servidor. Mostrar el error de cuota junto a las listas cuando no haya datos en caché para que la pantalla no sugiera que los datos están vacíos.
- El cliente y las reglas actuales requieren lecturas autorizadas del servidor para verificar los datos antes de sincronizar pesajes. Mientras la cuota esté agotada, no afirmar que las escrituras pendientes ya se sincronizaron. Reanudar automáticamente al restablecerse la cuota.


## Migración completada a FabimarApp

- El repositorio de trabajo es https://github.com/jeffdfr87-spec/FabimarApp, rama `main`. La migración de código y recursos está publicada en el commit `65fb20d`.
- El commit de unión conserva como antecesores el historial de `main` del repositorio anterior y el historial de su rama `migration/fabimarapp-spark-20261216`. Los historiales quedan accesibles desde `main`; el repositorio anterior `jeffdfr87-spec/jeffersonapptic` permanece intacto.
- Se migraron 27 archivos de la versión actual, con la interfaz, recursos gráficos, reglas, índices y configuración. No se incluyeron datos operativos, cachés locales ni copias de respaldo.
- `.firebaserc` solo tiene el alias predeterminado `fabimarapp`. `public/firebase-config.js` usa el proyecto `fabimarapp`. `functions/index.js` usa la base Firestore predeterminada.
- Se revisó la sintaxis de los 9 archivos JavaScript y se validaron 5 archivos JSON.

## Publicación y privacidad del repositorio

- La página publicada sigue siendo https://fabimarapp.web.app/.
- El despliegue sigue siendo manual mediante Firebase CLI. No hay un workflow de GitHub que publique al hacer push. La integración automática de Firebase Hosting requiere configurar una cuenta de servicio y guardar su clave como secreto de GitHub. No hacer esta configuración ni crear credenciales sin autorización del usuario.
- El proyecto permanece en Spark. La carpeta `functions/` se conserva como código de referencia y no se despliega; los flujos principales de la aplicación no dependen de Cloud Functions. No habilitar Blaze ni facturación sin autorización explícita.
- El repositorio es público. El correo y UID de administración aparecen en el código y las reglas. El historial heredado también conserva metadatos de autor del repositorio anterior. No usar Gmail como credencial de acceso a Fabimar.
- En los archivos actuales no se encontraron contraseñas, tokens ni claves privadas de cuenta de servicio. La clave API de Firebase que aparece en `public/firebase-config.js` es configuración cliente pública.
## Reglas Firestore independientes

- Las reglas se limpiaron para el esquema nuevo de FabimarApp. El archivo tiene 1.573 líneas, 67 funciones auxiliares y 20 bloques `match`, incluidos el alcance global y la denegación final.
- Se retiraron el acceso heredado a `nomina/{employeeId}`, su validador y el respaldo que permitía registros o perfiles sin `companyId`. El código actual escribe nómina en `employees` y siempre guarda el `companyId` de contexto en empleados y registros.
- `registros`, `passwordResetRequests`, empresas, perfiles compartidos, tarifas, pesadas, eventos, pagos y recuperación continúan protegidos por sus reglas actuales. `passwordResetRequests` sigue siendo una ruta activa.
- Las reglas pasaron la validación de sintaxis de Firebase y se publicaron en `fabimarapp`. El commit de GitHub que retiró las compatibilidades anteriores es `91c0317e2dd8b8582086a23395e77fed23023927`.
- Después del despliegue se comprobó que las reglas activas en Firebase coinciden con el archivo local y el archivo de `main`. El despliegue cubrió Firestore con los índices ya configurados sin cambios a Hosting, Functions ni documentos.
- Las verificaciones fueron de sintaxis y consistencia estática con el código actual. No se ejecutó el emulador ni se crearon datos de prueba en producción.
- La longitud del archivo no genera lecturas por sí misma. Las llamadas `get`, `exists` y `getAfter` pueden añadir lecturas facturadas cuando se evalúan, según la [documentación de precios de Firestore](https://firebase.google.com/docs/firestore/pricing) y la [documentación de condiciones de reglas](https://firebase.google.com/docs/firestore/security/rules-conditions).

## Pestañas retiradas

- Se quitaron las pestañas laterales «Recuperación» y «Eventos», sus pantallas y los listeners que consultaban eventos y cuentas dadas de baja al abrirlas.
- Las correcciones y eliminaciones de pesadas siguen escribiendo sus eventos de auditoría. Ya no hay una pantalla para consultarlos. Se conservan la recuperación de contraseña desde el inicio de sesión y el panel de solicitudes de recuperación dentro de Administración.

