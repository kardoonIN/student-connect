FROM node:26-bookworm-slim
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY package*.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build && mkdir -p /state /copies /keys && chown -R node:node /state /copies /keys .next
ENV NODE_ENV=production SC_DATA_DIR=/state SC_BACKUP_DIR=/copies
USER node
CMD ["node","node_modules/next/dist/bin/next","start"]
