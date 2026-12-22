FROM node:22-slim AS build
WORKDIR /repo
COPY package.json package-lock.json tsconfig.base.json ./
COPY packages/domain/package.json packages/domain/
COPY packages/export/package.json packages/export/
COPY packages/site/package.json packages/site/
COPY apps/server/package.json apps/server/
COPY apps/web/package.json apps/web/
RUN npm ci
COPY packages packages
COPY apps apps
RUN npm run build
RUN npm prune --omit=dev && rm -rf node_modules/@img/sharp-libvips-linuxmusl-* node_modules/@img/sharp-linuxmusl-* node_modules/@img/sharp-wasm32 \
    && mkdir -p packages/domain/node_modules packages/export/node_modules packages/site/node_modules apps/server/node_modules

FROM node:22-slim AS runtime
ENV NODE_ENV=production \
    PORT=8097 \
    DATA_DIR=/data \
    WEB_DIR=/app/web
ARG APP_VERSION=dev
ENV APP_VERSION=$APP_VERSION
WORKDIR /app
COPY --from=build /repo/package.json ./package.json
COPY --from=build /repo/node_modules ./node_modules
COPY --from=build /repo/packages/domain/package.json ./packages/domain/package.json
COPY --from=build /repo/packages/domain/dist ./packages/domain/dist
COPY --from=build /repo/packages/domain/node_modules ./packages/domain/node_modules
COPY --from=build /repo/packages/export/package.json ./packages/export/package.json
COPY --from=build /repo/packages/export/dist ./packages/export/dist
COPY --from=build /repo/packages/export/node_modules ./packages/export/node_modules
COPY --from=build /repo/packages/site/package.json ./packages/site/package.json
COPY --from=build /repo/packages/site/dist ./packages/site/dist
COPY --from=build /repo/packages/site/node_modules ./packages/site/node_modules
COPY --from=build /repo/apps/server/package.json ./apps/server/package.json
COPY --from=build /repo/apps/server/dist ./apps/server/dist
COPY --from=build /repo/apps/server/assets ./apps/server/assets
COPY --from=build /repo/apps/server/node_modules ./apps/server/node_modules
COPY --from=build /repo/apps/web/dist ./web
COPY docker-entrypoint.sh ./docker-entrypoint.sh
VOLUME /data
EXPOSE 8097
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD node -e "fetch('http://localhost:'+process.env.PORT+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
ENTRYPOINT ["/app/docker-entrypoint.sh"]
CMD ["node", "--disable-warning=ExperimentalWarning", "apps/server/dist/main.js"]
