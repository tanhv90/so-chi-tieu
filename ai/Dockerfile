FROM node:24-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts
COPY *.mjs ./
RUN node --test
USER 1000
CMD ["node", "/app/server.mjs"]
