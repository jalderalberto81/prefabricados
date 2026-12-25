# Prefabricados: diseñador de casas con losetas (Concretera Total)
FROM node:22-alpine

WORKDIR /app
ENV NODE_ENV=production \
    PORT=8080 \
    DATA_DIR=/data

# La aplicación no necesita instalar paquetes: todo viene incluido
COPY package.json ./
COPY server ./server
COPY index.html ./
COPY css ./css
COPY js ./js
COPY vendor ./vendor
COPY ejemplos ./ejemplos
COPY docs ./docs

# Corre como root para poder escribir en la carpeta ./datos montada desde tu Mac o servidor
RUN mkdir -p /data
VOLUME ["/data"]
EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --retries=3 \
  CMD wget -qO- http://127.0.0.1:8080/api/salud || exit 1

CMD ["node", "server/server.js"]
