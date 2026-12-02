FROM node:22-alpine
WORKDIR /app
COPY server/ ./server/
USER node
ENV CONFIG_PATH=/config/config.local.json
EXPOSE 8787
CMD ["node", "server/index.mjs"]
