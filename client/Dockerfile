# Web de Lost Things: exporta Expo para web y la sirve con nginx.
FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# Variables públicas del cliente (no son secretos). Railway las pasa como build args.
ARG EXPO_PUBLIC_API_URL=https://api.lostthings.us
ARG EXPO_PUBLIC_GOOGLE_MAPS_WEB_API_KEY=
ARG EXPO_PUBLIC_GA_ID=
ENV EXPO_PUBLIC_API_URL=$EXPO_PUBLIC_API_URL \
    EXPO_PUBLIC_GOOGLE_MAPS_WEB_API_KEY=$EXPO_PUBLIC_GOOGLE_MAPS_WEB_API_KEY \
    EXPO_PUBLIC_GA_ID=$EXPO_PUBLIC_GA_ID
RUN npm run build:web

FROM nginx:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 8080
