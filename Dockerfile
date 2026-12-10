FROM node:22-alpine
WORKDIR /app

# 中转本体 + 爬虫（爬虫为 base64 混淆版，__RELAY__ 由中转运行时替换成实际域名）
COPY huangju_relay.js ./
COPY huangju_spider.js ./

ENV NODE_ENV=production
ENV PORT=8080
EXPOSE 8080

# 用 /config.json 做健康检查：永远 200，不会因为上游临时抖动导致部署失败
HEALTHCHECK --interval=30s --timeout=8s --start-period=25s --retries=3 \
  CMD wget -qO- "http://127.0.0.1:${PORT}/config.json" >/dev/null || exit 1

CMD ["node", "huangju_relay.js"]
