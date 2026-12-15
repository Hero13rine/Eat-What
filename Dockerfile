FROM node:24-alpine
ENV NODE_ENV=production CONTAINER=1 PORT=4321
WORKDIR /app
COPY package.json server.js ./
COPY server server
COPY public public
USER node
EXPOSE 4321
CMD ["node", "server.js"]
