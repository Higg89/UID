FROM node:22-alpine AS frontend
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY index.html vite.config.js ./
COPY src ./src
COPY public ./public
RUN npm run build

FROM python:3.11-slim
WORKDIR /app
COPY --from=frontend /app/dist ./dist
COPY backend ./backend
ENV PROMPTLY_HOST=0.0.0.0
RUN mkdir -p /app/data
ENV PROMPTLY_DB=/app/data/promptly.sqlite3
EXPOSE 10000
CMD ["python", "backend/server.py"]
