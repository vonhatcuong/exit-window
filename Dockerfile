FROM node:24-bookworm-slim
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY index.html vite.config.ts tsconfig.json components.json ./
COPY src ./src
COPY data ./data
COPY server.js mcp.js ./
COPY lib ./lib
COPY public ./public
COPY test ./test

RUN npm run build && npm test && npm prune --omit=dev

USER node
ENV NODE_ENV=production \
    PORT=3000 \
    WATCH_DB_PATH=/data/watches.sqlite

EXPOSE 3000
CMD ["npm", "start"]
