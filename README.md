# FabimarApp

Aplicación web de control de planta para el avance de descabezado. Este repositorio contiene el código de Fabimar y está configurado para el proyecto Firebase fabimarapp.

## Servicios

- Firebase Authentication para las cuentas de acceso con correo y contraseña.
- Cloud Firestore para empresas, nómina, tarifas, pesadas y registros.
- Firebase Hosting para publicar la aplicación en https://fabimarapp.web.app/.

El proyecto Firebase está en el plan Spark. La aplicación no requiere Cloud Functions para sus flujos principales. El código de functions/ se conserva para referencia y no se despliega desde la configuración actual. Cloud Functions requiere facturación en Firebase, según la [documentación oficial](https://firebase.google.com/docs/functions/faq-and-troubleshooting).

## Inicio de datos

No se importaron datos operativos del proyecto anterior. Al iniciar en fabimarapp, se debe crear la empresa y volver a cargar la nómina, tarifas y demás datos necesarios. El proyecto y el sitio anteriores permanecen intactos.

La cuenta administradora de Fabimar es jefferson@administrador.app. El correo no necesita verificación para usar la aplicación. No se deben incluir contraseñas, tokens ni claves privadas en el repositorio.

## Desarrollo y despliegue

Requisitos locales:

- Node.js para las herramientas de desarrollo.
- Firebase CLI instalado con npm install -g firebase-tools.

Desde la carpeta del proyecto, iniciar sesión con Firebase CLI, seleccionar fabimarapp y ejecutar:

    firebase login
    firebase use fabimarapp
    firebase deploy --only hosting,firestore

El despliegue descrito se ejecuta manualmente con Firebase CLI. Todavía no hay una acción de GitHub configurada para publicar automáticamente los cambios de main. Firebase ofrece una [integración oficial entre Hosting y GitHub](https://firebase.google.com/docs/hosting/github-integration) para automatizar ese flujo.

La configuración publica el contenido de public/ en Firebase Hosting y despliega las reglas e índices de Firestore. La configuración de la aplicación web está en public/firebase-config.js. Es normal que la clave API web de Firebase esté en el cliente. El acceso a los datos se protege con Authentication y firestore.rules.

## Estructura

- public/ contiene la interfaz y recursos de la aplicación.
- firestore.rules define el acceso a Firestore.
- firestore.indexes.json contiene los índices compuestos.
- firebase.json y .firebaserc configuran Firebase Hosting y el proyecto de destino.
- functions/ conserva código auxiliar que no forma parte del despliegue actual en Spark.