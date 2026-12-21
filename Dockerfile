FROM node:22-alpine
WORKDIR /app
COPY . .
CMD ["sh", "-c", "node \"$(find /app -name server.js | head -n 1)\""]
