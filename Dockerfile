# Pehara on a server. The reports live in /app/var, which has to be a volume. See docs/deployment.md.
FROM node:24-slim
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund
COPY public public
COPY data data
COPY models models
COPY src src
CMD ["node", "src/cloud.ts"]
