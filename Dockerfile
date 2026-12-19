# Frontend de Tendio (Next.js). Se construye desde la carpeta frontend/.
FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
RUN npm ci
COPY . .
ARG NEXT_PUBLIC_ALL_MODULES=true
ENV NEXT_PUBLIC_ALL_MODULES=$NEXT_PUBLIC_ALL_MODULES
RUN npm run build

FROM node:24-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/.next ./.next
COPY --chown=node:node package.json next.config.ts ./
USER node
EXPOSE 5173
CMD ["node", "node_modules/next/dist/bin/next", "start", "-p", "5173"]
