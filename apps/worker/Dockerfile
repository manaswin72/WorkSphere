FROM node:22-alpine AS build
WORKDIR /app
COPY apps/worker/package*.json ./
RUN npm install
COPY apps/worker/ .
RUN npm run build

FROM node:22-alpine
RUN addgroup -S app && adduser -S app -G app
WORKDIR /app
COPY --from=build --chown=app:app /app/node_modules ./node_modules
COPY --from=build --chown=app:app /app/dist ./dist
COPY --from=build --chown=app:app /app/package.json ./package.json
USER app
CMD ["node","dist/index.js"]
