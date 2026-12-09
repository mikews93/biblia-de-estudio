#!/bin/sh
# ignoreCommand de Vercel: con salida 0 Vercel salta el despliegue, con 1 lo hace.
# Cada despliegue compila todo (datos, comentarios, sermones, web) y en el plan Pro se cobra por minuto de
# compilación, así que solo se despliega main (producción). dev ya no se despliega (Mike, 2026-12-09):
# los hilos enseñan capturas y lo que llega a dev se ve en producción al publicar dev→main.
# Para desplegar a propósito otra rama (por ejemplo dev, para probarla en el teléfono), el mensaje del
# commit debe llevar [vercel].

rama="$VERCEL_GIT_COMMIT_REF"
# Sin rama de git (despliegue a mano con la CLI): se despliega.
[ -z "$rama" ] && exit 1
[ "$rama" = "main" ] && exit 1
case "$VERCEL_GIT_COMMIT_MESSAGE" in
  *"[vercel]"*) echo "Despliegue pedido con [vercel] en $rama."; exit 1 ;;
esac
echo "Vista previa omitida para $rama: solo se despliega main (o un commit con [vercel])."
exit 0
