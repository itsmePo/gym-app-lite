# Gym Companion Lite 2.0

Aplicación PWA local. No hay cuentas ni backend. Los archivos V2 se sirven desde el mismo origen y no cambian la URL de instalación.

## Datos
- Las claves V1 se leen una única vez para crear sesiones con identificadores de ejercicio permanentes. Los datos originales se mantienen en el dispositivo. Las series históricas que contienen datos se interpretan como registradas; se conserva el objeto V1 en el registro migrado.
- V2 mantiene una instantánea con revisión en localStorage e IndexedDB. Al inicio se usa la última instantánea válida. No se combinan instantáneas de V2 para evitar restaurar registros borrados.
- Exportar una copia JSON completa sí incluye toda la configuración, preferencias, sesiones, cardio y estado. Una importación sobre registros existentes combina sesiones por ID; prevalece la sesión local cuando coincide. Una importación en una instalación vacía restaura los ajustes de la copia.
- El peso y las repeticiones se precargan solo por acción del usuario; marcar una serie no es equivalente a rellenarla. El botón de completar confirma las series sin marcar. Los registros de sesiones anteriores no se modifican por cambiar el número predeterminado de series.
- Los permisos de vibración, notificación, pantalla activa y almacenamiento dependen del navegador. La notificación usa el aviso del sistema, no un sonido generado.

## Pruebas
`node test-state.cjs` comprueba la migración, registro de series, copia de cargas, variantes, orden, temporizador, cardio, progreso, ajustes, pausa y deshacer.
`node test.cjs` ejecuta un flujo móvil real sobre un servidor local en el puerto 8765, con Playwright y Chromium instalado. Se puede especificar `CHROMIUM_PATH`. Ejecutar previamente `python -m http.server 8765`.

## 2.2 · Sonido de descanso
- Sonido multimedia activado por defecto; notificación del sistema opcional e independiente.
- Al iniciar un descanso, se reproduce una pista de silencio seguida del sonido de línea aportado por el usuario, mediante audio nativo del navegador. La alarma no depende únicamente de los temporizadores JavaScript. Puede competir con otras reproducciones multimedia; no garantiza avisos si el sistema suspende o cierra la PWA.
- En Ajustes se puede escuchar el sonido o probar 30 segundos sin crear una sesión. El reloj mantiene su hora de finalización guardada. Cancelar o cambiar el descanso cancela la pista anterior.
- `node test-timer.cjs` comprueba la pista, el temporizador, cancelación, sonido de prueba y que no se modifica el historial.

## 2.3 · Rutinas propias
- Mis rutinas personalizadas permite crear planes con varios días, ejercicios libres o del catálogo, series, objetivos de repeticiones, descansos, alternativas y calentamiento propio.
- Los cinco días originales mantienen sus identificadores y datos. Cada día personalizado utiliza identificadores independientes; sus sesiones guardan una copia de la configuración de ese momento, incluso si después se modifica o elimina el plan.
- Compartir exporta únicamente la definición del plan (JSON), sin historial, cargas registradas ni preferencias de la cuenta. Importar permite añadir una copia independiente; la copia completa incluye también los planes.
- Pruebas: `node test-custom.cjs` comprueba creación, edición, sesiones, historial, importación, duplicación y conservación de las rutinas originales.

## 2.4 · Recuperación y protección de registros
- /recuperar.html inspecciona el almacenamiento local, IndexedDB anterior y actual, y copias nuevas sin modificar los originales. Permite descargar el material bruto o preparar una copia recuperable.
- Una copia inválida o un almacenamiento inaccesible deja la app en modo protegido: no se crea ni sobrescribe automáticamente un estado vacío. Guardar exige que el estado local no haya cambiado desde que se leyó; las pestañas no guardan al ocultarse.
- Se conserva una copia local anterior y un archivo IndexedDB independiente (último, anterior, diario y antes de cambios de número de sesiones). Se preservan las fuentes originales al restaurar manualmente. El almacenamiento del navegador puede ser borrado por el usuario o el sistema: exportar copias fuera del navegador sigue siendo necesario.
- Completar ejercicio y finalizar entrenamiento guardan automáticamente las series rellenadas. Las series vacías no se contabilizan. Los datos incompletos introducidos se conservan.
- node test-recovery.cjs comprueba recuperación de estados inválidos, copia antigua, copia vacía reciente, colisión entre dos pestañas y finalización sin marcar.

## 2.5 · Protección de datos reforzada
- Las sesiones y rutinas eliminadas explícitamente conservan sus identificadores como marca de eliminación. Si una copia pierde registros de forma parcial o total sin estas marcas, se bloquea el guardado y se ofrece recuperación. No se resucitan eliminaciones legítimas.
- Se verifica la lectura posterior de cada escritura principal, de IndexedDB y del respaldo independiente. El estado muestra cuáles están verificados. Si faltan las copias principales, se intenta cargar el último respaldo interno.
- Al finalizar un entrenamiento se solicita una descarga JSON con **todo el historial**, habilitada por defecto y configurable en Ajustes. Es una copia fuera del almacenamiento web; el navegador puede bloquearla o requerir confirmación, por lo que hay que comprobar Descargas. No se envían datos a ningún servidor.
- Las futuras versiones esperan sin forzar reinicio mientras la aplicación esté abierta. El botón de instalación exige finalizar la sesión, descargar una copia del estado actual, confirmarla y verificar un respaldo interno. El navegador aún puede activar un worker cuando todas las ventanas están cerradas; por ello la descarga externa sigue siendo esencial.
- Las pruebas de recuperación incluyen pérdidas parciales, guardados truncados, restauración desde último estado válido, eliminación explícita y contenido de la descarga final.
