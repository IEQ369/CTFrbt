# Instancia de prueba para retos dinámicos: responde HTTP (puerto 80)
# con la flag que la plataforma inyecta en la env FLAG. Autocontenido
# (sin archivos COPY) y con un solo puerto expuesto, como exige la
# plataforma. Para probar SSH hay que declarar el puerto 22 en una
# imagen distinta.
FROM alpine:3.20

EXPOSE 80

RUN cat > /entrypoint.sh <<'ENTRYPOINT'
#!/bin/sh
set -e

# HTTP mínimo: devuelve el flag en cada conexión (bueno para el
# navegador y para curl). El loop reescribe el listener tras cada
# conexión cerrada (busybox nc no soporta -q).
while :; do
  printf 'HTTP/1.0 200 OK\r\nContent-Type: text/plain\r\nConnection: close\r\n\r\n%s\n' \
    "${FLAG:-}" | nc -l -p 80
done
ENTRYPOINT

RUN chmod +x /entrypoint.sh

ENTRYPOINT ["/entrypoint.sh"]
