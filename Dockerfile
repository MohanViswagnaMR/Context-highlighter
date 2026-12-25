FROM node:24-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev --omit=optional && cd node_modules/lucide-static && rm -rf dist font sprite.svg *.json
COPY server.js navigation-prompt.md ./
COPY public ./public
RUN mkdir /data && chown node:node /data
ENV DATA_DIR=/data HOST=0.0.0.0 PORT=8080
VOLUME /data
EXPOSE 8080
USER node
CMD ["node", "server.js"]
