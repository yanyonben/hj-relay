
function _dec(b) {
    var T = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    var s = String(b).replace(/=+$/, "");
    var N = s.length, n = 0, bytes = [], c1, c2, c3, c4;
    while (n < N) {
        c1 = T.indexOf(s.charAt(n++));
        c2 = n < N ? T.indexOf(s.charAt(n++)) : -1;
        c3 = n < N ? T.indexOf(s.charAt(n++)) : -1;
        c4 = n < N ? T.indexOf(s.charAt(n++)) : -1;
        if (c1 < 0 || c2 < 0) break;
        bytes.push(((c1 << 2) | (c2 >> 4)) & 255);
        if (c3 >= 0) bytes.push((((c2 & 15) << 4) | (c3 >> 2)) & 255);
        if (c4 >= 0) bytes.push((((c3 & 3) << 6) | c4) & 255);
    }
    var out = "", i = 0, x, y, z, w, cp;
    while (i < bytes.length) {
        x = bytes[i++];
        if (x < 0x80) out += String.fromCharCode(x);
        else if (x >= 0xC0 && x < 0xE0) { y = bytes[i++]; out += String.fromCharCode(((x & 0x1F) << 6) | (y & 0x3F)); }
        else if (x >= 0xE0 && x < 0xF0) { y = bytes[i++]; z = bytes[i++]; out += String.fromCharCode(((x & 0x0F) << 12) | ((y & 0x3F) << 6) | (z & 0x3F)); }
        else {
            y = bytes[i++]; z = bytes[i++]; w = bytes[i++];
            cp = (((x & 0x07) << 18) | ((y & 0x3F) << 12) | ((z & 0x3F) << 6) | (w & 0x3F)) - 0x10000;
            out += String.fromCharCode(0xD800 + (cp >> 10), 0xDC00 + (cp & 0x3FF));
        }
    }
    return out;
}

var RELAY = "__RELAY__";
var API = _dec("aHR0cHM6Ly9oYW5qdWFwaS5za3lkZWFkcGVuZy5vbmxpbmU=");
var MEDIA = _dec("aHR0cHM6Ly9oYW5qdWNkbi5za3lkZWFkcGVuZy5vbmxpbmU=");
var SITE_REFERER = _dec("aHR0cHM6Ly9odWFuZ2p1Lm5ldC8=");
var UA = "Mozilla/5.0 (Linux; Android 11; Pixel 5) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/90.0.4430.91 Mobile Safari/537.36";
var SITE_NAME = _dec("5Ymn5p6c");
var T_API = 20000;
var T_PLAY = 25000;
var MAX_EP = 200;

var CATS = JSON.parse(_dec("W1si5oiQ5Lq6IiwiYWR1bHQiXSxbIumtlOaUuSIsIm1vLWdhaSJdLFsi6YO95biCIiwidXJiYW4iXSxbIueIseaDhSIsInJvbWFuY2UiXSxbIueOsOS7oyIsInhpYW4tZGFpIl0sWyLnjoTlubsiLCJmYW50YXN5Il0sWyLnjrDoqIAiLCJtb2Rlcm4tcm9tYW5jZSJdLFsi6ISR5rSeIiwiYnJhaW4taG9sZSJdLFsiR0MiLCJnYyJdLFsi5Y+k6KiAIiwiYW5jaWVudC1yb21hbmNlIl0sWyLmgqznlpEiLCJzdXNwZW5zZSJdLFsi56m/6LaKIiwiY2h1YW4teXVlIl0sWyLnlJzlrqAiLCJzd2VldC1sb3ZlIl0sWyLku5nkvqAiLCJ4aWFuLXhpYSJdLFsi5Y+k6KOFIiwiY29zdHVtZSJdLFsi5Y+k6aOOIiwiZ3UtZmVuZyJdLFsi5qCh5ZutIiwieGlhby15dWFuIl0sWyLpnZLmmKUiLCJxaW5nLWNodW4iXSxbIuWkp+eUt+S4uyIsImRhLW5hbi16aHUiXSxbIueBteW8giIsImxpbmcteWkiXSxbIuWVhuaImCIsInNoYW5nLXpoYW4iXSxbIuenjeeUsCIsInpob25nLXRpYW4iXSxbIuaImOelniIsIndhci1nb2QiXSxbIumHjeeUnyIsInJlYmlydGgiXSxbIuenkeW5uyIsImtlLWh1YW4iXSxbIue7v+W4vSIsImx1LW1hbyJdLFsi5a625bqtIiwiZmFtaWx5Il0sWyLlpbPmgKfmiJDplb8iLCJudS14aW5nLWNoZW5nLXpoYW5nIl0sWyLllpzliaciLCJ4aS1qdSJdLFsi54us5a625Y6f5YibIiwiZHUtamlhLXl1YW4tY2h1YW5nIl0sWyLkubHkvKYiLCJsdWFuLWx1biJdLFsi57O757ufIiwieGktdG9uZyJdLFsi54qv572qIiwiZmFuLXp1aSJdLFsi55S35ZCMIiwibmFuLXRvbmciXSxbIuWlh+W5uyIsInFpLWh1YW4iXSxbIuaxgueUnyIsInFpdS1zaGVuZyJdLFsi5oGQ5oCWIiwia29uZy1idSJdLFsi5p2D6LCLIiwicXVhbi1tb3UiXSxbIumAhuiirSIsImNvdW50ZXJhdHRhY2siXSxbIuiZkOaBiyIsIm51ZS1saWFuIl0sWyLlsJHlpociLCJzaGFvLWZ1Il0sWyLliqjkvZwiLCJkb25nLXp1byJdLFsi5LqM5qyh5YWDIiwiZXItY2kteXVhbiJdLFsi5aSa5Lq6IiwiZHVvLXJlbiJdLFsi5a6r5paXIiwiZ29uZy1kb3UiXSxbIuatpuS+oCIsInd1LXhpYSJdLFsi5aSN5LuHIiwicmV2ZW5nZSJdLFsi5Y+j5LqkIiwia291LWppYW8iXSxbIuWkp+Wls+S4uyIsImRhLW51LXpodSJdLFsi576e6IC7IiwieGl1LWNoaSJdXQ=="));

var DIAG = [];
var CACHE = {};
var CACHE_TTL = 60 * 1000;
var DETAIL_CACHE = {};
var DETAIL_TTL = 5 * 60 * 1000;

function pickFn() {
    try { if (typeof req === "function") return { f: req, sync: true }; } catch (e) { }
    try { if (typeof request === "function") return { f: request, sync: true }; } catch (e) { }
    try { if (typeof http === "function") return { f: http, sync: false }; } catch (e) { }
    return null;
}
var FN = pickFn();

function http(url, opts, timeout) {
    if (!FN) { DIAG.push("没有可用的网络函数"); return ""; }
    var o = { headers: (opts && opts.headers) || { "User-Agent": UA }, timeout: timeout || T_API };
    if (opts && opts.method) o.method = opts.method;
    if (opts && opts.body) o.body = opts.body;
    if (!FN.sync) o.async = false;
    var r = null;
    try { r = FN.f(url, o); } catch (e) { DIAG.push("请求异常 " + e); return ""; }
    if (r === null || r === undefined) return "";
    if (typeof r === "object") {
        if (typeof r.then === "function") { DIAG.push("网络函数返回 Promise"); return ""; }
        r = r.content || r.body || r.data || r.text || "";
    }
    return String(r || "");
}

function enc(s) { return encodeURIComponent(String(s === undefined || s === null ? "" : s)); }

function relayBase() {
    var s = String(RELAY || "");
    if (s.indexOf("__RELAY__") >= 0) return "";
    if (!/^https?:\/\//i.test(s)) return "";
    return s.replace(/\/+$/, "");
}

function getJson(url, timeout) {
    for (var i = 0; i < 2; i++) {
        var t = http(url, null, timeout);
        if (!t) continue;
        t = t.replace(/^\s+/, "");
        if (t.charAt(0) === "{" || t.charAt(0) === "[") {
            try { return JSON.parse(t); } catch (e) { DIAG.push("JSON 解析失败"); }
        } else {
            DIAG.push("非 JSON：" + t.slice(0, 40));
        }
    }
    return null;
}

var TOKEN = "";
function deviceId() {
    var h = "";
    for (var i = 0; i < 32; i++) h += "0123456789abcdef".charAt(Math.floor(Math.random() * 16));
    return h.slice(0, 8) + "-" + h.slice(8, 12) + "-4" + h.slice(13, 16) + "-a" + h.slice(17, 20) + "-" + h.slice(20, 32);
}
var DEVICE = "";

function directToken(force) {
    if (TOKEN && !force) return TOKEN;
    if (!DEVICE) DEVICE = deviceId();
    var body = JSON.stringify({ deviceId: DEVICE });
    var t = http(API + "/auth/guest", {
        method: "POST",
        headers: { "User-Agent": UA, "Content-Type": "application/json", "Accept": "application/json", "Referer": SITE_REFERER },
        body: body
    }, T_API);
    var j = null;
    try { j = JSON.parse(t); } catch (e) { }
    var tk = (j && j.token) || (j && j.data && j.data.token) || "";
    if (!tk) { DIAG.push("直连登录失败"); return ""; }
    TOKEN = tk;
    return tk;
}

function directGet(route, timeout) {
    for (var i = 0; i < 2; i++) {
        var tk = directToken(i > 0);
        if (!tk) return null;
        var t = http(API + route, {
            headers: { "User-Agent": UA, "Accept": "application/json", "Authorization": "Bearer " + tk, "Referer": SITE_REFERER }
        }, timeout);
        if (!t) continue;
        t = t.replace(/^\s+/, "");
        if (t.charAt(0) === "{") {
            try { return JSON.parse(t); } catch (e) { DIAG.push("直连 JSON 解析失败"); }
        } else if (t.indexOf("401") >= 0 || t.indexOf("403") >= 0) {
            TOKEN = "";
        }
    }
    return null;
}

var CLS_NAME = "", CLS_URL = "";
(function () {
    var n = ["最新", "热门"], u = ["@new", "@hot"];
    for (var i = 0; i < CATS.length; i++) { n.push(CATS[i][0]); u.push(CATS[i][1]); }
    CLS_NAME = n.join("&");
    CLS_URL = u.join("&");
})();

function classList() {
    var out = [{ type_id: "@new", type_name: "最新" }, { type_id: "@hot", type_name: "热门" }];
    for (var i = 0; i < CATS.length; i++) out.push({ type_id: CATS[i][1], type_name: CATS[i][0] });
    return out;
}

function normalizeTok(v) {
    var s = String(v === undefined || v === null ? "" : v).replace(/^\s+|\s+$/g, "");
    if (!s) return "@hot";
    for (var i = 0; i < CATS.length; i++) {
        if (CATS[i][0] === s) return CATS[i][1];
        if (CATS[i][1] === s) return s;
    }
    return s;
}

function pic(u) {
    if (!u) return "";
    var s = String(u).trim();
    if (s.indexOf("//") === 0) s = "https:" + s;
    if (s.indexOf("https://video.huangju.net/") === 0) s = MEDIA + s.slice("https://video.huangju.net".length);
    return s;
}

function statusText(st) {
    if (st === "completed" || st === "finished") return "已完结";
    if (st === "ongoing") return "更新中";
    return "";
}

function itemOf(it) {
    var rem = [];
    var n = it.totalEpisodes || it.episodeCount;
    if (n) rem.push("共" + n + "集");
    var st = statusText(it.status);
    if (st) rem.push(st);
    if (it.score) rem.push(it.score + "分");
    var id = it.slug ? (it.slug + "-" + it.id) : String(it.id || "");
    return {
        vod_id: id,
        vod_name: String(it.title || ""),
        vod_pic: pic(it.coverUrl || it.cover || ""),
        vod_remarks: rem.join(" · ")
    };
}

function pack(list, pg, pagecount) {
    return {
        page: pg || 1,
        pagecount: pagecount || 1,
        limit: list.length || 20,
        total: (pagecount && pagecount < 90000) ? pagecount * (list.length || 20) : 999999,
        list: list
    };
}

function diagList() {
    var out = [];
    if (!relayBase()) {
        out.push({ vod_id: "diag0", vod_name: "⚠ 播放需要中转：先运行 huangju_relay.js", vod_pic: "", vod_remarks: "" });
        out.push({ vod_id: "diag1", vod_name: "订阅请用 http://<局域网IP>:8795/config.json", vod_pic: "", vod_remarks: "" });
    } else {
        out.push({ vod_id: "diag0", vod_name: "⚠ 取不到数据（中转或上游异常）", vod_pic: "", vod_remarks: "" });
    }
    for (var i = 0; i < DIAG.length && i < 6; i++) {
        out.push({ vod_id: "diagx" + i, vod_name: "DIAG " + DIAG[i], vod_pic: "", vod_remarks: "" });
    }
    return out;
}

function listPage(tok, pg) {
    pg = parseInt(pg, 10) || 1;
    var c = normalizeTok(tok);
    var base = relayBase();
    var j = null;

    if (base) {
        j = getJson(base + "/api/list?p=" + pg + "&c=" + enc(c), T_API);
    }
    if (!j || !j.items) {
        var route = "/dramas?page=" + pg;
        if (c === "@new") route += "&sort=new";
        else if (c === "@hot") route += "&sort=hot";
        else route += "&category=" + enc(c);
        j = directGet(route, T_API);
    }
    if (!j || !j.items) {
        DIAG.push("列表空 " + c + "/" + pg);
        return { list: [], page: pg, pagecount: 1 };
    }

    var arr = j.items || [];
    var per = parseInt(j.pageSize, 10) || 20;
    var total = parseInt(j.total, 10) || arr.length;
    var pc = Math.max(1, Math.ceil(total / per));
    if (pc > 2000) pc = 2000;

    var out = [];
    for (var i = 0; i < arr.length; i++) out.push(itemOf(arr[i]));
    return { list: out, page: pg, pagecount: pc };
}

function searchPage(wd, pg) {
    pg = parseInt(pg, 10) || 1;
    var base = relayBase();
    var j = null;
    if (base) j = getJson(base + "/api/list?p=" + pg + "&q=" + enc(wd), T_API);
    if (!j || !j.items) j = directGet("/dramas?page=" + pg + "&q=" + enc(wd), T_API);
    if (!j || !j.items) {
        DIAG.push("搜索失败 " + wd);
        return { list: [], page: pg, pagecount: 1 };
    }
    var arr = j.items || [];
    var per = parseInt(j.pageSize, 10) || 20;
    var total = parseInt(j.total, 10) || arr.length;
    var pc = Math.max(1, Math.ceil(total / per));
    var out = [];
    for (var i = 0; i < arr.length; i++) out.push(itemOf(arr[i]));
    return { list: out, page: pg, pagecount: pc };
}

function detailOf(id) {
    var vid = String(id === undefined || id === null ? "" : id).replace(/^\s+|\s+$/g, "");
    if (!vid) return { vod_id: vid, vod_name: "", vod_pic: "", vod_content: "", vod_remarks: "", vod_play_from: "", vod_play_url: "" };

    var now = Date.now();
    var c = DETAIL_CACHE[vid];
    var d = (c && now - c.at < DETAIL_TTL) ? c.v : null;

    if (!d) {
        var base = relayBase();
        if (base) d = getJson(base + "/api/detail?id=" + enc(vid), T_API);
        if (!d || !d.episodes) d = directGet("/dramas/" + enc(vid), T_API);
        if (d && d.data && !d.episodes) d = d.data;
        if (d && d.episodes) DETAIL_CACHE[vid] = { v: d, at: now };
    }

    if (!d || !d.episodes) {
        DIAG.push("详情失败 " + vid);
        return {
            vod_id: vid, vod_name: "DIAG 详情失败", vod_pic: "", vod_content: "",
            vod_remarks: DIAG.join("; "), vod_play_from: "", vod_play_url: ""
        };
    }

    var base2 = relayBase();
    var eps = d.episodes || [];
    var segs = [];
    var seen = {};
    var numbered = [];
    for (var i = 0; i < eps.length; i++) {
        var ep = eps[i] || {};
        if (ep.playable === false) continue;
        var eid = String(ep.id || "");
        if (!eid || seen[eid]) continue;
        seen[eid] = 1;
        var no = parseInt(ep.epNo, 10) || (i + 1);
        numbered.push({ id: eid, no: no, title: ep.title || ("第" + no + "集") });
    }
    numbered.sort(function (a, b) { return a.no - b.no; });
    for (var k = 0; k < numbered.length && k < MAX_EP; k++) {
        var e = numbered[k];
        var url = base2 ? (base2 + "/play.m3u8?id=" + enc(e.id)) : ("hj://" + e.id);
        segs.push(e.title + "$" + url);
    }

    var rem = [];
    if (numbered.length) rem.push("共" + numbered.length + "集");
    var st = statusText(d.status);
    if (st) rem.push(st);
    if (d.score) rem.push(d.score + "分");
    if (numbered.length > MAX_EP) rem.push("仅列前" + MAX_EP + "集");
    if (!base2) rem.push("需中转播放");

    return {
        vod_id: vid,
        vod_name: String(d.title || vid),
        vod_pic: pic(d.coverUrl || d.cover || ""),
        vod_content: String(d.description || d.desc || ""),
        vod_remarks: rem.join(" · "),
        vod_play_from: "剧果",
        vod_play_url: segs.join("#")
    };
}

function resolvePlay(id) {
    var s = String(id === undefined || id === null ? "" : id).trim();
    if (/^https?:\/\//i.test(s)) return s;
    if (s.indexOf("hj://") === 0) {
        var epId = s.slice(5);
        var base = relayBase();
        if (!base) { DIAG.push("播放需要中转（未配置 RELAY）"); return ""; }
        return base + "/play.m3u8?id=" + enc(epId);
    }
    return s;
}

var rule = {
    title: SITE_NAME,
    host: "https://huangju.net",
    url: "/fyclass/fypage",
    searchUrl: "/search/**",
    searchable: 2,
    quickSearch: 1,
    filterable: 0,
    headers: {
        "User-Agent": UA,
        "Accept": "application/json, text/plain, */*",
        "Referer": SITE_REFERER
    },
    timeout: 30000,
    class_name: CLS_NAME,
    class_url: CLS_URL,
    play_parse: true,
    lazy: "",

    一级: function () {
        DIAG = [];
        var tok = "";
        var pg = 1;
        try { if (typeof MY_CATE !== "undefined" && MY_CATE) tok = String(MY_CATE); } catch (e) { }
        try { if (!tok && typeof fyclass !== "undefined" && fyclass) tok = String(fyclass); } catch (e) { }
        try { if (typeof MY_PAGE !== "undefined" && MY_PAGE) pg = parseInt(MY_PAGE, 10) || 1; } catch (e) { }
        try { if (pg === 1 && typeof fypage !== "undefined" && fypage) pg = parseInt(fypage, 10) || 1; } catch (e) { }

        var r = listPage(tok, pg);
        if (!r.list.length) {
            if (pg > 1) return pack([], pg, 1);
            return pack(diagList(), pg, 1);
        }
        return pack(r.list, pg, r.pagecount);
    },

    二级: function (html, id) {
        DIAG = [];
        return detailOf(typeof id === "string" ? id : "");
    },

    搜索: function () {
        DIAG = [];
        var wd = "";
        var pg = 1;
        for (var i = 0; i < arguments.length; i++) {
            var a = arguments[i];
            if (typeof a === "number" && a > 0) pg = a;
            else if (typeof a === "string" && a && a.indexOf("<") < 0 && !wd) wd = a;
        }
        if (!wd) return pack([], 1, 1);
        var r = searchPage(wd, pg);
        if (!r.list.length) return pack([], pg, 1);
        return pack(r.list, pg, r.pagecount);
    }
};

function safe(fn, fallback) {
    try { return fn(); } catch (e) { DIAG.push("异常 " + e); return fallback; }
}

__JS_SPIDER__ = {
    rule: rule,

    init: function () { return true; },

    home: function () {
        DIAG = [];
        var r = safe(function () { return listPage("@hot", 1); }, { list: [], pagecount: 1 });
        var list = r.list.length ? r.list : diagList();
        return JSON.stringify({ class: classList(), filters: {}, list: list });
    },

    homeVod: function () {
        DIAG = [];
        var r = safe(function () { return listPage("@hot", 1); }, { list: [] });
        return JSON.stringify({ list: r.list });
    },

    category: function (tid, pg, filter, extend) {
        DIAG = [];
        var p = parseInt(pg, 10) || 1;
        var r = safe(function () { return listPage(normalizeTok(tid), p); }, { list: [], pagecount: 1 });
        var list = r.list.length ? r.list : (p === 1 ? diagList() : []);
        return JSON.stringify(pack(list, p, r.pagecount));
    },

    detail: function (id) {
        DIAG = [];
        var d = safe(function () { return detailOf(id); }, {
            vod_id: id, vod_name: "", vod_pic: "", vod_content: "", vod_remarks: "", vod_play_from: "", vod_play_url: ""
        });
        return JSON.stringify({ list: [d] });
    },

    search: function (wd, quick) {
        DIAG = [];
        var p = 1;
        if (typeof quick === "number" && quick > 1) p = quick;
        var r = safe(function () { return searchPage(wd, p); }, { list: [], pagecount: 1 });
        return JSON.stringify(pack(r.list, p, r.pagecount));
    },

    play: function (flag, id, flags) {
        DIAG = [];
        var url = safe(function () { return resolvePlay(id); }, "");
        return JSON.stringify({ parse: 0, url: url || String(id || ""), header: { "User-Agent": UA, "Referer": SITE_REFERER } });
    }
};
