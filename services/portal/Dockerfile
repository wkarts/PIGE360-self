ARG NODE_BASE_IMAGE=ghcr.io/wkarts/pige360-self-base-node:22-alpine
ARG PYTHON_BASE_IMAGE=ghcr.io/wkarts/pige360-self-base-python:3.13-slim
FROM ${NODE_BASE_IMAGE} AS frontend
WORKDIR /build
COPY frontend/package.json frontend/package-lock.json ./frontend/
# PRs podem alterar dependencias antes da publicacao de uma nova base.
# No fluxo normal o lock coincide e npm ci nao e repetido.
RUN if cmp -s frontend/package.json /opt/pige360/frontend/package.json \
    && cmp -s frontend/package-lock.json /opt/pige360/frontend/package-lock.json; then \
      cp -a /opt/pige360/frontend/node_modules frontend/node_modules; \
    else npm ci --prefix frontend --ignore-scripts --no-audit --no-fund; fi
COPY VERSION ./VERSION
COPY frontend/ ./frontend/
COPY backend/app/credits/contact.json ./backend/app/credits/contact.json
ARG APP_VERSION=0.12.1
RUN APP_VERSION="$APP_VERSION" node frontend/build.mjs

FROM ${PYTHON_BASE_IMAGE} AS portal-runtime
ARG APP_VERSION=0.12.1
ARG SOURCE_REVISION=local
LABEL org.opencontainers.image.title="PIGE360 Self — portal privado" \
      org.opencontainers.image.source="https://github.com/wkarts/PIGE360-self" \
      org.opencontainers.image.version="${APP_VERSION}" \
      org.opencontainers.image.revision="${SOURCE_REVISION}"
WORKDIR /portal
COPY services/portal/server.py services/portal/sw.js ./
COPY --from=frontend /build/frontend/dist ./public
USER 10001:10001
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8080/health/ready',timeout=3)"
CMD ["python","server.py"]

FROM portal-runtime AS teacher
ENV PORTAL_SURFACE=teacher
LABEL org.opencontainers.image.title="PIGE360 Self — Portal do Professor"
USER root
RUN rm -f public/family.html public/family.js public/online.html public/portal.js public/index.html public/app.js
USER 10001:10001

FROM portal-runtime AS family
USER root
RUN rm -f public/professor.html public/teacher.js public/index.html public/app.js
USER 10001:10001
