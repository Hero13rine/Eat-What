FROM node:24-alpine
ENV NODE_ENV=production CONTAINER=1 PORT=4321
WORKDIR /app
COPY package.json server.js ./
COPY server server
COPY public public
COPY db/build.js db/schema.sql ./db/
RUN node db/build.js menu.sqlite && chmod 444 menu.sqlite
ENV MENU_DB=/app/menu.sqlite
USER node
EXPOSE 4321
CMD ["node", "server.js"]
