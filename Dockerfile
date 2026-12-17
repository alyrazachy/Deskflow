# DeskFlow API image (also used by docker compose --profile full)
FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY package*.json ./
RUN npm install --omit=dev --no-audit --no-fund
COPY src ./src
COPY consumers ./consumers
COPY scripts ./scripts
COPY public ./public
EXPOSE 3000
USER node
CMD ["node", "src/server.js"]
