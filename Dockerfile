FROM node:22-alpine
WORKDIR /app
COPY package.json ./
COPY bin ./bin
COPY src ./src
COPY hooks ./hooks
ENTRYPOINT ["node", "bin/no-3am.mjs", "mcp"]
