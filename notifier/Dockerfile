FROM node:24-alpine
RUN apk add --no-cache tzdata && mkdir /keys && chown 1000:1000 /keys
ENV TZ=Asia/Ho_Chi_Minh
COPY webpush.mjs main.mjs /app/
USER 1000
CMD ["node", "/app/main.mjs"]
