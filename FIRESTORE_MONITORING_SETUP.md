# Monitor de uso de Firestore

Fabimar puede leer el resumen `adminMetrics/firestoreUsage` solo desde la cuenta raíz. GitHub Actions consulta Cloud Monitoring y escribe el corte diario de lecturas, escrituras y eliminaciones. La tarjeta muestra el saldo estimado y el momento de actualización cuando hay métricas disponibles.

La configuración usa Workload Identity Federation de GitHub para evitar guardar una clave de servicio de larga duración. El proyecto permanece en Spark. El resumen requiere una escritura de Firestore por hora y una lectura al abrir la app como propietario o al pulsar «Actualizar vista».

## Requisito de facturación para las métricas

El proyecto FabimarApp está en Spark y no tiene una cuenta de facturación vinculada. La primera ejecución de la acción obtuvo correctamente la identidad temporal de Google, pero la consulta `timeSeries.list` de Cloud Monitoring devolvió `403 PERMISSION_DENIED` e indicó que debe habilitarse la facturación para el proyecto. Por este motivo, la tarjeta no puede recibir cifras reales con la configuración actual.

Vincular una cuenta de Cloud Billing cambiaría Firebase al plan Blaze y podría generar cargos. No se debe hacer desde esta configuración mientras se mantenga la decisión de permanecer en Spark. La acción queda disponible para ejecución manual, sin reintentos horarios, hasta que se decida habilitar facturación. Sin facturación, el panel de la app debe dejar las cifras vacías y explicar el motivo.

Para consultar manualmente el uso mientras el proyecto sigue en Spark, abrir [Uso de Cloud Firestore en Firebase Console](https://console.firebase.google.com/project/fabimarapp/firestore/databases/-default-/usage). El mismo enlace está disponible en la pantalla Monitoreo de Fabimar y requiere iniciar sesión con una cuenta autorizada para el proyecto.

## Configuración inicial en Google Cloud

Ejecutar desde Cloud Shell con una cuenta propietaria del proyecto `fabimarapp`. Restringir el proveedor al repositorio y a la rama `main`.

```bash
PROJECT_ID=fabimarapp
PROJECT_NUMBER=789198016174
REPO=jeffdfr87-spec/FabimarApp
POOL_ID=fabimar-github
PROVIDER_ID=github
SERVICE_ACCOUNT=fabimar-monitor

gcloud services enable monitoring.googleapis.com iamcredentials.googleapis.com firestore.googleapis.com --project="$PROJECT_ID"
gcloud iam service-accounts create "$SERVICE_ACCOUNT" --project="$PROJECT_ID"

gcloud iam workload-identity-pools create "$POOL_ID" \
  --project="$PROJECT_ID" --location=global \
  --display-name="GitHub Actions Fabimar"

gcloud iam workload-identity-pools providers create-oidc "$PROVIDER_ID" \
  --project="$PROJECT_ID" --location=global --workload-identity-pool="$POOL_ID" \
  --display-name="FabimarApp main" \
  --issuer-uri="https://token.actions.githubusercontent.com" \
  --attribute-mapping="google.subject=assertion.sub,attribute.repository=assertion.repository,attribute.ref=assertion.ref" \
  --attribute-condition="assertion.repository == '$REPO' && assertion.ref == 'refs/heads/main'"

gcloud iam roles create firestoreUsageWriter --project="$PROJECT_ID" \
  --title="Fabimar Firestore usage writer" \
  --description="Can create or update the scheduled aggregate usage document" \
  --permissions="datastore.databases.get,datastore.entities.create,datastore.entities.update" \
  --stage=GA

SA_EMAIL="$SERVICE_ACCOUNT@$PROJECT_ID.iam.gserviceaccount.com"
gcloud projects add-iam-policy-binding "$PROJECT_ID" \
  --member="serviceAccount:$SA_EMAIL" --role="roles/monitoring.viewer"
gcloud projects add-iam-policy-binding "$PROJECT_ID" \
  --member="serviceAccount:$SA_EMAIL" --role="projects/$PROJECT_ID/roles/firestoreUsageWriter"

gcloud iam service-accounts add-iam-policy-binding "$SA_EMAIL" \
  --project="$PROJECT_ID" --role="roles/iam.workloadIdentityUser" \
  --member="principalSet://iam.googleapis.com/projects/$PROJECT_NUMBER/locations/global/workloadIdentityPools/$POOL_ID/attribute.repository/$REPO"

gcloud iam workload-identity-pools providers describe "$PROVIDER_ID" \
  --project="$PROJECT_ID" --location=global --workload-identity-pool="$POOL_ID" \
  --format="value(name)"
```

## Variables de GitHub

En `Settings > Secrets and variables > Actions > Variables`, crear estas variables del repositorio. No se requiere guardar una clave privada.

- `GCP_WIF_PROVIDER` con el nombre completo que imprime el último comando, similar a `projects/789198016174/locations/global/workloadIdentityPools/fabimar-github/providers/github`.
- `GCP_SERVICE_ACCOUNT` con `fabimar-monitor@fabimarapp.iam.gserviceaccount.com`.

Luego ejecutar manualmente el workflow `Actualizar uso estimado de Firestore` desde la pestaña Actions. Cuando termine correctamente, recargar Fabimar para mostrar el primer corte. El cron continuará actualizando cada hora.

## Alcance y límites

- Los datos vienen de Cloud Monitoring y pueden tardar varios minutos en reflejar cambios. Sirven como estimación operacional y pueden diferir de la facturación.
- El monitor cuenta el proyecto y la base `(default)`, incluyendo las pocas operaciones que usa el propio resumen.
- La lectura está bloqueada por Security Rules para todas las cuentas salvo el UID raíz. El service account tiene permisos IAM para crear y actualizar documentos, sin permiso de lectura ni eliminación de documentos.
- Las cuotas Spark mostradas corresponden a Firestore Standard: 50.000 lecturas, 20.000 escrituras y 20.000 eliminaciones al día. El almacenamiento disponible es 1 GiB, pero esta tarjeta todavía no consulta el tamaño ocupado.
- No se requieren Cloud Functions. En el estado actual de Spark, la consulta de métricas quedó bloqueada por la respuesta 403 de Cloud Monitoring. Para habilitar la lectura automatizada se necesitaría vincular facturación, lo que cambiaría el proyecto a Blaze.

