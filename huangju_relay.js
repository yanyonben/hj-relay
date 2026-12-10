/**
 * 剧果（huangju.net）OK影视 中转
 *
 * 为什么必须中转：
 *   /play/{epId} 返回 {url, expiresAt}，同时在**响应头**里下发 3 个 CloudFront 签名 Cookie
 *   （CloudFront-Policy / CloudFront-Signature / CloudFront-Key-Pair-Id）。
 *   · 不带签名 → m3u8 403 <Code>MissingKey</Code>
 *   · 带签名   → m3u8 200 #EXTM3U，分片 206 video/mp2t
 *   OK影视 的 QuickJS request() 只拿得到 body，读不到 Set-Cookie，所以爬虫自己无解。
 *   本中转把 Cookie 转成 URL query（CloudFront 同样支持），并把 m3u8 里的相对路径
 *   改写成带签名的绝对地址，让视频流量直连 CDN，不经过中转。
 *
 * 用法：
 *   node huangju_relay.js              # 默认 8795
 *   PORT=9000 node huangju_relay.js
 * 电视订阅：http://<电脑局域网IP>:8795/config.json
 *
 * 路由：
 *   /config.json                 订阅（api 自动指向同源 /huangju.js）
 *   /huangju.js                  爬虫源码（__RELAY__ 替换成当前 origin）
 *   /api/cats                    分类（透传）
 *   /api/list?c=&p=&q=           列表 / 搜索（透传 /dramas）
 *   /api/detail?id=<slug-id>     详情（透传 /dramas/{slug-id}）
 *   /play.m3u8?id=<epId>[&mode=proxy]  取签名 → 改写 master
 *   /pl?ep=<epId>&u=<b64url>     子播放列表 → 分片改写成绝对直链
 *   /seg?ep=<epId>&u=<b64url>    分片兜底代理（mode=proxy 时用）
 *   /health                      自检（分类/详情/播放/分片全链路）
 */

const http = require("http");
const https = require("https");
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

const PORT = parseInt(process.env.PORT || "8795", 10);

// 上游：huangju.net 的 API/video 在国内直连不通，作者做了同路径 CF Worker 反代
const API = process.env.HJ_API || "https://hanjuapi.skydeadpeng.online";
// 分片改写到镜像域（视频流量直连这里，不走中转）
const MEDIA_BASE = (process.env.HJ_MEDIA || "https://hanjucdn.skydeadpeng.online").replace(/\/+$/, "");
// 只改写到镜像域时，源站路径前缀保持原样（/hls/...）

const UA = "Mozilla/5.0 (Linux; Android 11; Pixel 5) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/90.0.4430.91 Mobile Safari/537.36";
const SITE_REFERER = "https://huangju.net/";
const DEVICE_ID = crypto.randomUUID();

const DIAG = { ok: 0, fail: 0, lastError: "" };

// ---------------- 通用 HTTP ----------------
function rawRequest(method, urlStr, headers, body, timeout) {
    return new Promise((resolve) => {
        const u = new URL(urlStr);
        const mod = u.protocol === "https:" ? https : http;
        const t0 = Date.now();
        const req = mod.request({
            hostname: u.hostname,
            port: u.port || undefined,
            path: u.pathname + u.search,
            method,
            timeout: timeout || 20000,
            rejectUnauthorized: false,
            headers: Object.assign({ "User-Agent": UA }, headers || {})
        }, (res) => {
            const chunks = [];
            res.on("data", (c) => chunks.push(c));
            res.on("end", () => {
                if (res.statusCode >= 200 && res.statusCode < 400) DIAG.ok++; else DIAG.fail++;
                resolve({
                    code: res.statusCode,
                    headers: res.headers,
                    buf: Buffer.concat(chunks),
                    ms: Date.now() - t0
                });
            });
            res.on("error", (e) => { DIAG.fail++; DIAG.lastError = String(e.code || e.message); resolve({ code: 0, err: e.code || e.message, buf: Buffer.alloc(0) }); });
        });
        req.on("error", (e) => { DIAG.fail++; DIAG.lastError = String(e.code || e.message); resolve({ code: 0, err: e.code || e.message, buf: Buffer.alloc(0) }); });
        req.on("timeout", () => { req.destroy(); DIAG.fail++; DIAG.lastError = "timeout"; resolve({ code: 0, err: "timeout", buf: Buffer.alloc(0) }); });
        if (body) req.write(body);
        req.end();
    });
}

// ---------------- 访客令牌 ----------------
let TOKEN = { v: "", at: 0 };
async function ensureToken(force) {
    if (!force && TOKEN.v && Date.now() - TOKEN.at < 12 * 3600 * 1000) return TOKEN.v;
    const r = await rawRequest("POST", API + "/auth/guest", {
        "Content-Type": "application/json",
        Accept: "application/json, text/plain, */*",
        Referer: SITE_REFERER,
        Origin: "https://huangju.net"
    }, JSON.stringify({ deviceId: DEVICE_ID }), 20000);
    let token = "";
    try {
        const j = JSON.parse(r.buf.toString("utf8"));
        token = (j && j.token) || (j && j.data && j.data.token) || "";
    } catch (e) {
        throw new Error("访客登录返回非 JSON（" + r.code + "）");
    }
    if (!token) throw new Error("访客登录未返回 token（" + r.code + "）");
    TOKEN = { v: token, at: Date.now() };
    return token;
}

async function apiRequest(route, timeout) {
    for (let attempt = 0; attempt < 2; attempt++) {
        const token = await ensureToken(attempt > 0);
        const r = await rawRequest("GET", API + route, {
            Accept: "application/json, text/plain, */*",
            Authorization: "Bearer " + token,
            Referer: SITE_REFERER,
            Origin: "https://huangju.net"
        }, null, timeout || 20000);
        if (r.code === 401 || r.code === 403) {
            if (attempt === 0) { TOKEN = { v: "", at: 0 }; continue; }
            throw new Error("访客授权失效（" + r.code + "）");
        }
        if (r.code !== 200) throw new Error("上游 " + route + " 返回 " + r.code);
        return r;
    }
    throw new Error("上游请求失败");
}

// ---------------- 缓存 ----------------
const API_CACHE = new Map();      // route -> {body, at}
const API_TTL = 30 * 1000;
const DETAIL_TTL = 10 * 60 * 1000;
const API_MAX = 400;

function cacheGet(map, key, ttl) {
    const c = map.get(key);
    if (c && Date.now() - c.at < ttl) return c.body;
    return null;
}
function cacheSet(map, key, body, max) {
    if (map.size > (max || API_MAX)) map.delete(map.keys().next().value);
    map.set(key, { body, at: Date.now() });
}

// ---------------- 播放签名 ----------------
const SIGN_CACHE = new Map();     // epId -> {url, sig, exp}
const SIGN_MAX = 200;

function parseSignedCookies(setCookie) {
    const lines = Array.isArray(setCookie) ? setCookie : [];
    const kv = {};
    for (const line of lines) {
        const m = String(line).match(/^\s*(CloudFront-[A-Za-z-]+)=([^;]+)/);
        if (m) kv[m[1]] = m[2];
    }
    return kv;
}

async function signFor(epId) {
    const now = Date.now();
    const c = SIGN_CACHE.get(epId);
    if (c && c.exp - now > 60 * 1000) return c;

    const r = await apiRequest("/play/" + encodeURIComponent(epId), 25000);
    let body;
    try {
        body = JSON.parse(r.buf.toString("utf8"));
    } catch (e) {
        throw new Error("播放接口返回非 JSON");
    }
    const url = (body && body.url) || "";
    if (!/^https?:\/\//i.test(url)) throw new Error("播放接口没返回地址");

    const kv = parseSignedCookies(r.headers["set-cookie"]);
    const names = ["CloudFront-Policy", "CloudFront-Signature", "CloudFront-Key-Pair-Id"];
    const missing = names.filter((n) => !kv[n]);
    if (missing.length) throw new Error("缺少签名 Cookie：" + missing.join(","));

    // CloudFront 的 query 形式参数名不带 CloudFront- 前缀
    const sig = names.map((n) => n.replace(/^CloudFront-/, "") + "=" + encodeURIComponent(kv[n])).join("&");

    // expiresAt 是秒；Cookie Max-Age 6 小时。取较早者，再留 5 分钟余量
    let exp = now + 5.5 * 3600 * 1000;
    const at = Number(body && body.expiresAt);
    if (at > 0) exp = Math.min(exp, at * 1000 - 5 * 60 * 1000);

    const entry = { url, sig, exp };
    if (SIGN_CACHE.size > SIGN_MAX) SIGN_CACHE.delete(SIGN_CACHE.keys().next().value);
    SIGN_CACHE.set(epId, entry);
    return entry;
}

function withSig(url, sig) {
    return url + (url.indexOf("?") >= 0 ? "&" : "?") + sig;
}

function mediaUrl(absUrl, sig) {
    // 分片统一走镜像域（路径不变），签名用 query
    const u = new URL(absUrl);
    return MEDIA_BASE + u.pathname + "?" + sig;
}

const PL_CACHE = new Map();       // key -> {text, at}
const PL_TTL = 45 * 1000;

function rewritePlaylist(text, baseUrl, kind, origin, epId, mode, sig) {
    const lines = text.split(/\r?\n/);
    const out = [];
    for (const line of lines) {
        const s = line.trim();
        if (!s || s.charAt(0) === "#") { out.push(line); continue; }
        let abs;
        try { abs = new URL(s, baseUrl).toString(); } catch (e) { out.push(line); continue; }

        if (kind === "master") {
            // 变体列表：回到中转，由 /pl 再改写子播放列表
            out.push(origin + "/pl?ep=" + encodeURIComponent(epId) +
                "&mode=" + mode +
                "&u=" + Buffer.from(abs, "utf8").toString("base64url"));
        } else if (mode === "proxy") {
            out.push(origin + "/seg?ep=" + encodeURIComponent(epId) +
                "&u=" + Buffer.from(abs, "utf8").toString("base64url"));
        } else {
            out.push(mediaUrl(abs, sig));
        }
    }
    return out.join("\n");
}

async function fetchPlaylist(absUrl, sig, timeout) {
    const r = await rawRequest("GET", withSig(absUrl, sig), {
        Accept: "*/*",
        Referer: SITE_REFERER,
        Origin: "https://huangju.net"
    }, null, timeout || 20000);
    if (r.code !== 200) throw new Error("CDN 返回 " + r.code + "（" + absUrl.slice(0, 80) + "）");
    return r.buf.toString("utf8");
}

function isMaster(text) {
    return /#EXT-X-STREAM-INF/i.test(text);
}

// ---------------- 路由工具 ----------------
function send(res, code, type, body, extraHeaders) {
    const buf = Buffer.isBuffer(body) ? body : Buffer.from(String(body), "utf8");
    res.writeHead(code, Object.assign({
        "Content-Type": type,
        "Content-Length": buf.length,
        "Access-Control-Allow-Origin": "*"
    }, extraHeaders || {}));
    res.end(buf);
}
function sendJson(res, obj, code) {
    send(res, code || 200, "application/json; charset=utf-8", JSON.stringify(obj), { "Cache-Control": "no-store" });
}
function originOf(req) {
    const proto = (req.headers["x-forwarded-proto"] || "http").split(",")[0].trim();
    return proto + "://" + (req.headers["x-forwarded-host"] || req.headers.host || "127.0.0.1:" + PORT);
}
function b64uDecode(s) {
    return Buffer.from(String(s || ""), "base64url").toString("utf8");
}

const SPIDER_FILE = path.join(__dirname, "huangju_spider.js");
const SPIDER_URL = "https://gitee.com/yanyonben/box/raw/master/aben/huangju.js?x=.js";
let SPIDER_CACHE = { src: "", at: 0 };

async function loadSpider() {
    if (fs.existsSync(SPIDER_FILE)) {
        const local = fs.readFileSync(SPIDER_FILE, "utf8");
        if (local.length > 1000) return local;
    }
    if (SPIDER_CACHE.src && Date.now() - SPIDER_CACHE.at < 30 * 60 * 1000) return SPIDER_CACHE.src;
    const r = await rawRequest("GET", SPIDER_URL, {}, null, 20000);
    if (r.code === 200 && r.buf.length > 1000) {
        SPIDER_CACHE = { src: r.buf.toString("utf8"), at: Date.now() };
        return SPIDER_CACHE.src;
    }
    return "";
}

function buildConfig(origin) {
    return {
        spider: "",
        sites: [{
            key: "huangju",
            name: "剧果",
            type: 3,
            api: origin + "/huangju.js?x=.js",
            searchable: 1,
            quickSearch: 1,
            filterable: 0
        }],
        parses: []
    };
}

// ---------------- 路由 ----------------
async function handle(req, res) {
    const u = new URL(req.url, originOf(req));
    const p = u.pathname;
    const origin = originOf(req);
    const q = u.searchParams;

    if (p === "/health") {
        const out = { ok: false, port: PORT, api: API, media: MEDIA_BASE, checks: {} };
        try {
            const start = Date.now();
            await ensureToken(false);

            const cats = await apiRequest("/categories", 20000);
            const catArr = JSON.parse(cats.buf.toString("utf8"));
            out.checks.categories = { ok: Array.isArray(catArr) && catArr.length > 0, count: catArr.length, ms: Date.now() - start };

            const listR = await apiRequest("/dramas?page=1&sort=hot", 20000);
            const listJ = JSON.parse(listR.buf.toString("utf8"));
            const items = (listJ && listJ.items) || [];
            out.checks.list = { ok: items.length > 0, count: items.length, total: listJ.total, ms: listR.ms };

            const first = items[0];
            if (first) {
                const sid = first.slug + "-" + first.id;
                const dR = await apiRequest("/dramas/" + encodeURIComponent(sid), 20000);
                const dJ = JSON.parse(dR.buf.toString("utf8"));
                const eps = (dJ && dJ.episodes) || [];
                out.checks.detail = { ok: eps.length > 0, title: dJ.title, epCount: eps.length, ms: dR.ms };

                const ep = eps[0];
                if (ep) {
                    const s = await signFor(ep.id);
                    out.checks.sign = { ok: true, exp: new Date(s.exp).toISOString(), url: s.url };

                    const masterText = await fetchPlaylist(s.url, s.sig, 20000);
                    out.checks.master = { ok: masterText.indexOf("#EXTM3U") === 0, bytes: masterText.length };

                    const vl = masterText.split(/\r?\n/).map((x) => x.trim()).filter((x) => x && x.charAt(0) !== "#");
                    if (vl.length) {
                        const variantAbs = new URL(vl[0], s.url).toString();
                        const subText = await fetchPlaylist(variantAbs, s.sig, 20000);
                        const segs = subText.split(/\r?\n/).map((x) => x.trim()).filter((x) => x && x.charAt(0) !== "#");
                        out.checks.variant = { ok: segs.length > 0, segCount: segs.length };

                        if (segs[0]) {
                            const segAbs = new URL(segs[0], variantAbs).toString();
                            const sr = await rawRequest("GET", mediaUrl(segAbs, s.sig), { Range: "bytes=0-1023", Referer: SITE_REFERER }, null, 20000);
                            out.checks.segment = {
                                ok: sr.code === 206 || sr.code === 200,
                                code: sr.code,
                                type: sr.headers && sr.headers["content-type"],
                                bytes: sr.buf ? sr.buf.length : 0,
                                range: sr.headers && sr.headers["content-range"],
                                target: mediaUrl(segAbs, s.sig).slice(0, 120)
                            };
                        }
                    }
                    out.ok = !!(out.checks.master && out.checks.master.ok && out.checks.segment && out.checks.segment.ok);
                }
            }
        } catch (e) {
            out.error = String(e && e.message ? e.message : e);
        }
        out.diag = { okCount: DIAG.ok, failCount: DIAG.fail, lastError: DIAG.lastError };
        return sendJson(res, out, out.ok ? 200 : 502);
    }

    if (p === "/config.json") return sendJson(res, buildConfig(origin));

    if (p === "/huangju.js") {
        let src = await loadSpider();
        if (!src) return send(res, 500, "text/plain; charset=utf-8", "缺爬虫源码（本地无 huangju_spider.js，Gitee 也拉不到）");
        src = src.split("__RELAY__").join(origin);
        return send(res, 200, "application/javascript; charset=utf-8", src, { "Cache-Control": "no-store" });
    }

    if (p === "/api/cats") {
        const cached = cacheGet(API_CACHE, "cats", DETAIL_TTL);
        if (cached) return send(res, 200, "application/json; charset=utf-8", cached);
        const r = await apiRequest("/categories", 25000);
        const text = r.buf.toString("utf8");
        cacheSet(API_CACHE, "cats", text);
        return send(res, 200, "application/json; charset=utf-8", text);
    }

    if (p === "/api/list") {
        const c = (q.get("c") || "").trim();
        const kw = (q.get("q") || "").trim();
        const pg = parseInt(q.get("p") || "1", 10) || 1;
        const params = { page: String(pg) };
        if (kw) params.q = kw;
        else if (c === "@new" || c === "new") params.sort = "new";
        else if (!c || c === "@hot" || c === "hot") params.sort = "hot";
        else params.category = c;

        const route = "/dramas?" + Object.keys(params).sort().map((k) => k + "=" + encodeURIComponent(params[k])).join("&");
        const key = "list:" + route;
        const cached = cacheGet(API_CACHE, key, API_TTL);
        if (cached) return send(res, 200, "application/json; charset=utf-8", cached);
        const r = await apiRequest(route, 25000);
        const text = r.buf.toString("utf8");
        cacheSet(API_CACHE, key, text);
        return send(res, 200, "application/json; charset=utf-8", text);
    }

    if (p === "/api/detail") {
        const id = (q.get("id") || "").trim();
        if (!id) return sendJson(res, { error: "缺少 id" }, 400);
        const key = "detail:" + id;
        const cached = cacheGet(API_CACHE, key, DETAIL_TTL);
        if (cached) return send(res, 200, "application/json; charset=utf-8", cached);
        const r = await apiRequest("/dramas/" + encodeURIComponent(id), 25000);
        const text = r.buf.toString("utf8");
        cacheSet(API_CACHE, key, text);
        return send(res, 200, "application/json; charset=utf-8", text);
    }

    if (p === "/play.m3u8") {
        const epId = (q.get("id") || "").trim();
        if (!epId) return send(res, 400, "text/plain; charset=utf-8", "缺少 id");
        const mode = q.get("mode") === "proxy" ? "proxy" : "direct";
        const key = "play:" + origin + "|" + epId + "|" + mode;
        const cached = cacheGet(PL_CACHE, key, PL_TTL);
        if (cached) return send(res, 200, "application/vnd.apple.mpegurl", cached, { "Cache-Control": "max-age=30" });

        const s = await signFor(epId);
        let text = await fetchPlaylist(s.url, s.sig, 25000);
        let kind = isMaster(text) ? "master" : "variant";
        if (kind === "variant") {
            text = rewritePlaylist(text, s.url, "variant", origin, epId, mode, s.sig);
        } else {
            text = rewritePlaylist(text, s.url, "master", origin, epId, mode, s.sig);
        }
        cacheSet(PL_CACHE, key, text, 200);
        return send(res, 200, "application/vnd.apple.mpegurl", text, { "Cache-Control": "max-age=30" });
    }

    if (p === "/pl") {
        const epId = (q.get("ep") || "").trim();
        const mode = q.get("mode") === "proxy" ? "proxy" : "direct";
        const b = q.get("u") || "";
        if (!epId || !b) return send(res, 400, "text/plain; charset=utf-8", "缺少参数");
        const absUrl = b64uDecode(b);
        if (!/^https?:\/\//i.test(absUrl)) return send(res, 400, "text/plain; charset=utf-8", "u 无效");

        const key = "pl:" + origin + "|" + epId + "|" + mode + "|" + b;
        const cached = cacheGet(PL_CACHE, key, PL_TTL);
        if (cached) return send(res, 200, "application/vnd.apple.mpegurl", cached, { "Cache-Control": "max-age=30" });

        const s = await signFor(epId);
        const text = await fetchPlaylist(absUrl, s.sig, 25000);
        const out = rewritePlaylist(text, absUrl, "variant", origin, epId, mode, s.sig);
        cacheSet(PL_CACHE, key, out, 200);
        return send(res, 200, "application/vnd.apple.mpegurl", out, { "Cache-Control": "max-age=30" });
    }

    if (p === "/seg") {
        const epId = (q.get("ep") || "").trim();
        const b = q.get("u") || "";
        if (!epId || !b) return send(res, 400, "text/plain; charset=utf-8", "缺少参数");
        const absUrl = b64uDecode(b);
        if (!/^https?:\/\//i.test(absUrl)) return send(res, 400, "text/plain; charset=utf-8", "u 无效");

        const s = await signFor(epId);
        const headers = { Referer: SITE_REFERER };
        if (req.headers.range) headers.Range = req.headers.range;
        const r = await rawRequest("GET", withSig(absUrl, s.sig), headers, null, 25000);
        if (!r.code) return send(res, 502, "text/plain; charset=utf-8", "取分片失败 " + (r.err || ""));
        const extra = { "Cache-Control": "public, max-age=600", "Accept-Ranges": "bytes" };
        if (r.headers["content-range"]) extra["Content-Range"] = r.headers["content-range"];
        if (r.headers["content-length"]) extra["Content-Length"] = r.headers["content-length"];
        return send(res, r.code, r.headers["content-type"] || "video/mp2t", r.buf, extra);
    }

    send(res, 404, "text/plain; charset=utf-8", "not found");
}

const server = http.createServer((req, res) => {
    handle(req, res).catch((e) => {
        DIAG.lastError = String(e && e.message ? e.message : e);
        try { sendJson(res, { error: DIAG.lastError }, 502); } catch (e2) { }
    });
});

server.listen(PORT, "0.0.0.0", () => {
    console.log("剧果中转已启动: http://0.0.0.0:" + PORT);

    // 列出真实局域网地址，电视上直接照抄
    const nets = require("os").networkInterfaces();
    const lans = [];
    for (const name of Object.keys(nets)) {
        for (const n of nets[name] || []) {
            if (n.family === "IPv4" && !n.internal) lans.push({ name, ip: n.address });
        }
    }
    const usable = lans.filter((x) => /^192\.168\.|^10\.|^172\.(1[6-9]|2\d|3[01])\./.test(x.ip));
    if (usable.length) {
        console.log("\n电视/手机订阅地址（挑一个和你设备同一网段的）：");
        usable.forEach((x) => console.log("  http://" + x.ip + ":" + PORT + "/config.json    [" + x.name + "]"));
        console.log("\n自检：http://" + usable[0].ip + ":" + PORT + "/health");
    } else {
        console.log("订阅地址: http://<本机局域网IP>:" + PORT + "/config.json");
        console.log("自检地址: http://<本机局域网IP>:" + PORT + "/health");
    }

    (async () => {
        try {
            const r = await apiRequest("/dramas?page=1&sort=hot", 20000);
            const j = JSON.parse(r.buf.toString("utf8"));
            console.log("✅ 上游可达：共 " + j.total + " 部（" + r.ms + "ms）");
        } catch (e) {
            console.log("❌ 上游不可达：" + (e && e.message ? e.message : e));
        }
    })();
});
