FROM node:20-alpine
WORKDIR /app
COPY package*.json ./
RUN npm install --omit=dev
COPY src ./src
COPY openapi.json ./openapi.json
EXPOSE 4000
CMD ["npm","start"]
