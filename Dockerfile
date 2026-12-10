# Production image: build the static site, then serve it with nginx
#   docker build -t shoppulse . && docker run -p 8080:80 shoppulse
FROM node:20-alpine AS build
WORKDIR /app
COPY package.json yarn.lock ./
RUN yarn install --frozen-lockfile
COPY . .
RUN VITE_DATA_SOURCE=json yarn build

FROM nginx:1.27-alpine
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
