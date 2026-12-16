// ==UserScript==
// @name         Douban Plus
// @namespace    https://github.com/ZlatanCN/douban-plus
// @version      1.9.0
// @author       Gabriel Zhu
// @description  适配 Tampermonkey 和 ScriptCat 的豆瓣增强脚本。以暗色影院布局重排电影首页、作品详情及子页、影人页和个人主页，提供全站搜索直达、六大平台评分、单集评分与书影音实体陈列架，保留豆瓣原生登录、标记与创作功能。
// @license      MIT
// @copyright    Gabriel Zhu (MIT)
// @icon         data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAxMDAgMTAwIiByb2xlPSJpbWciIGFyaWEtbGFiZWw9IkRvdWJhbiBQbHVzIMK3IOaOqOW8gOaUvuaYoOmXqCI+CjxyZWN0IHg9IjMiIHk9IjMiIHdpZHRoPSI5NCIgaGVpZ2h0PSI5NCIgcng9IjIyLjUiIGZpbGw9IiMxNjE2MTkiLz4KPHJlY3QgeD0iMy43NSIgeT0iMy43NSIgd2lkdGg9IjkyLjUiIGhlaWdodD0iOTIuNSIgcng9IjIxLjc1IiBmaWxsPSJub25lIiBzdHJva2U9InJnYmEoMjU1LDI1NSwyNTUsMC4xMikiIHN0cm9rZS13aWR0aD0iMS41Ii8+CjxwYXRoIGQ9Ik0xOC44IDI2LjIgQTQuMiA0LjIgMCAwIDEgMjMgMjIgSDQ5LjMgVjMyLjIgSDMxLjIgQTIgMiAwIDAgMCAyOS4yIDM0LjIgVjY1LjggQTIgMiAwIDAgMCAzMS4yIDY3LjggSDQ5LjMgVjc4IEgyMyBBNC4yIDQuMiAwIDAgMSAxOC44IDczLjggWiIgZmlsbD0icmdiYSgyNTUsMjU1LDI1NSwwLjQwKSIvPgo8cGF0aCBkPSJNMzYuNiAzNy42IEw0NS45IDM2LjUgQTIuMyAyLjMgMCAwIDEgNDguNCAzOC44IFY2MS4yIEEyLjMgMi4zIDAgMCAxIDQ1LjkgNjMuNSBMMzYuNiA2Mi40IEEyLjIgMi4yIDAgMCAxIDM0LjQgNjAuMiBWMzkuOCBBMi4yIDIuMiAwIDAgMSAzNi42IDM3LjYgWiIgZmlsbD0iIzQxYmU1ZCIvPgo8cGF0aCBkPSJNNTUuMiAyMS42IEw3NS45IDE3LjEgQTIuOCAyLjggMCAwIDEgNzkuMyAxOS44IFY4MC4yIEEyLjggMi44IDAgMCAxIDc1LjkgODIuOSBMNTUuMiA3OC40IEEyLjIgMi4yIDAgMCAxIDUzLjMgNzYuMiBWMjMuOCBBMi4yIDIuMiAwIDAgMSA1NS4yIDIxLjYgWiIgZmlsbD0iI2Y0ZjRmNSIvPgo8L3N2Zz4K
// @icon64       data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAxMDAgMTAwIiByb2xlPSJpbWciIGFyaWEtbGFiZWw9IkRvdWJhbiBQbHVzIMK3IOaOqOW8gOaUvuaYoOmXqCI+CjxkZWZzPgo8bGluZWFyR3JhZGllbnQgaWQ9ImRwLWJnIiB4MT0iMC4yMiIgeTE9IjAiIHgyPSIwLjc4IiB5Mj0iMSI+CjxzdG9wIG9mZnNldD0iMCUiIHN0b3AtY29sb3I9IiMyNDI0MjgiLz4KPHN0b3Agb2Zmc2V0PSI0OCUiIHN0b3AtY29sb3I9IiMxNTE1MTgiLz4KPHN0b3Agb2Zmc2V0PSIxMDAlIiBzdG9wLWNvbG9yPSIjMGMwYjBkIi8+CjwvbGluZWFyR3JhZGllbnQ+CjxsaW5lYXJHcmFkaWVudCBpZD0iZHAtcmltIiB4MT0iMC41IiB5MT0iMCIgeDI9IjAuNSIgeTI9IjEiPgo8c3RvcCBvZmZzZXQ9IjAlIiBzdG9wLWNvbG9yPSJyZ2JhKDI1NSwyNTUsMjU1LDAuMjYpIi8+CjxzdG9wIG9mZnNldD0iMzUlIiBzdG9wLWNvbG9yPSJyZ2JhKDI1NSwyNTUsMjU1LDAuMDgpIi8+CjxzdG9wIG9mZnNldD0iMTAwJSIgc3RvcC1jb2xvcj0icmdiYSgyNTUsMjU1LDI1NSwwLjAzKSIvPgo8L2xpbmVhckdyYWRpZW50Pgo8cmFkaWFsR3JhZGllbnQgaWQ9ImRwLWJvdW5jZSIgY3g9IjQ0JSIgY3k9IjUwJSIgcj0iMzQlIj4KPHN0b3Agb2Zmc2V0PSIwJSIgc3RvcC1jb2xvcj0iIzQxYmU1ZCIgc3RvcC1vcGFjaXR5PSIwLjIyIi8+CjxzdG9wIG9mZnNldD0iMTAwJSIgc3RvcC1jb2xvcj0iIzQxYmU1ZCIgc3RvcC1vcGFjaXR5PSIwIi8+CjwvcmFkaWFsR3JhZGllbnQ+CjxsaW5lYXJHcmFkaWVudCBpZD0iZHAtZnJhbWUiIHgxPSIwIiB5MT0iMCIgeDI9IjEiIHkyPSIxIj4KPHN0b3Agb2Zmc2V0PSIwJSIgc3RvcC1jb2xvcj0icmdiYSgyNTUsMjU1LDI1NSwwLjQ2KSIvPgo8c3RvcCBvZmZzZXQ9IjEwMCUiIHN0b3AtY29sb3I9InJnYmEoMjU1LDI1NSwyNTUsMC4yOCkiLz4KPC9saW5lYXJHcmFkaWVudD4KPGxpbmVhckdyYWRpZW50IGlkPSJkcC1iZWFtIiB4MT0iMC4xNSIgeTE9IjAiIHgyPSIwLjg1IiB5Mj0iMSI+CjxzdG9wIG9mZnNldD0iMCUiIHN0b3AtY29sb3I9IiM1MmUwN2YiLz4KPHN0b3Agb2Zmc2V0PSI1MiUiIHN0b3AtY29sb3I9IiM0MWJlNWQiLz4KPHN0b3Agb2Zmc2V0PSIxMDAlIiBzdG9wLWNvbG9yPSIjMmRhMDQ5Ii8+CjwvbGluZWFyR3JhZGllbnQ+CjxsaW5lYXJHcmFkaWVudCBpZD0iZHAtZG9vciIgeDE9IjAiIHkxPSIwIiB4Mj0iMSIgeTI9IjEiPgo8c3RvcCBvZmZzZXQ9IjAlIiBzdG9wLWNvbG9yPSIjZmZmZmZmIi8+CjxzdG9wIG9mZnNldD0iNzIlIiBzdG9wLWNvbG9yPSIjZWRlZGYwIi8+CjxzdG9wIG9mZnNldD0iMTAwJSIgc3RvcC1jb2xvcj0iI2Q0ZDRkOCIvPgo8L2xpbmVhckdyYWRpZW50Pgo8L2RlZnM+CjxyZWN0IHg9IjMiIHk9IjMiIHdpZHRoPSI5NCIgaGVpZ2h0PSI5NCIgcng9IjIyLjUiIGZpbGw9InVybCgjZHAtYmcpIi8+CjxyZWN0IHg9IjMiIHk9IjMiIHdpZHRoPSI5NCIgaGVpZ2h0PSI5NCIgcng9IjIyLjUiIGZpbGw9InVybCgjZHAtYm91bmNlKSIvPgo8cmVjdCB4PSIzLjc1IiB5PSIzLjc1IiB3aWR0aD0iOTIuNSIgaGVpZ2h0PSI5Mi41IiByeD0iMjEuNzUiIGZpbGw9Im5vbmUiIHN0cm9rZT0idXJsKCNkcC1yaW0pIiBzdHJva2Utd2lkdGg9IjEuNSIvPgo8cGF0aCBkPSJNMTguOCAyNi4yIEE0LjIgNC4yIDAgMCAxIDIzIDIyIEg0OS4zIFYzMi4yIEgzMS4yIEEyIDIgMCAwIDAgMjkuMiAzNC4yIFY2NS44IEEyIDIgMCAwIDAgMzEuMiA2Ny44IEg0OS4zIFY3OCBIMjMgQTQuMiA0LjIgMCAwIDEgMTguOCA3My44IFoiIGZpbGw9InVybCgjZHAtZnJhbWUpIi8+CjxwYXRoIGQ9Ik0zNi42IDM3LjYgTDQ1LjkgMzYuNSBBMi4zIDIuMyAwIDAgMSA0OC40IDM4LjggVjYxLjIgQTIuMyAyLjMgMCAwIDEgNDUuOSA2My41IEwzNi42IDYyLjQgQTIuMiAyLjIgMCAwIDEgMzQuNCA2MC4yIFYzOS44IEEyLjIgMi4yIDAgMCAxIDM2LjYgMzcuNiBaIiBmaWxsPSJ1cmwoI2RwLWJlYW0pIi8+CjxwYXRoIGQ9Ik01NS4yIDIxLjYgTDc1LjkgMTcuMSBBMi44IDIuOCAwIDAgMSA3OS4zIDE5LjggVjgwLjIgQTIuOCAyLjggMCAwIDEgNzUuOSA4Mi45IEw1NS4yIDc4LjQgQTIuMiAyLjIgMCAwIDEgNTMuMyA3Ni4yIFYyMy44IEEyLjIgMi4yIDAgMCAxIDU1LjIgMjEuNiBaIiBmaWxsPSJ1cmwoI2RwLWRvb3IpIi8+Cjwvc3ZnPgo=
// @homepageURL  https://github.com/ZlatanCN/douban-plus
// @supportURL   https://github.com/ZlatanCN/douban-plus/issues
// @downloadURL  https://raw.githubusercontent.com/ZlatanCN/douban-plus/master/dist/douban-plus.user.js
// @updateURL    https://raw.githubusercontent.com/ZlatanCN/douban-plus/master/dist/douban-plus.meta.js
// @match        *://movie.douban.com/*
// @match        *://www.douban.com/people/*
// @match        *://www.douban.com/personage/*
// @match        https://www.serializd.com/show/*/season/*/*
// @exclude      *://movie.douban.com/subject/*/photos*
// @exclude      *://movie.douban.com/subject/*/photos[?]*
// @tag          douban
// @tag          豆瓣
// @tag          movie
// @tag          电影
// @tag          enhancement
// @tag          增强
// @tag          rating
// @tag          评分
// @tag          apple-tv
// @tag          dark-mode
// @tag          暗色模式
// @tag          redesign
// @tag          tampermonkey
// @tag          scriptcat
// @tag          userscript
// @tag          油猴脚本
// @connect      douban.com
// @connect      doubanio.com
// @connect      movie.douban.com
// @connect      book.douban.com
// @connect      music.douban.com
// @connect      m.douban.com
// @connect      www.douban.com
// @connect      accounts.douban.com
// @connect      graphql.imdb.com
// @connect      www.imdb.com
// @connect      www.wikidata.org
// @connect      www.rottentomatoes.com
// @connect      www.metacritic.com
// @connect      backend.metacritic.com
// @connect      letterboxd.com
// @connect      www.serializd.com
// @connect      serializddesktop.onrender.com
// @grant        GM.getValue
// @grant        GM.registerMenuCommand
// @grant        GM.setClipboard
// @grant        GM.setValue
// @grant        GM.unregisterMenuCommand
// @grant        GM_addStyle
// @grant        GM_setClipboard
// @grant        GM_xmlhttpRequest
// @run-at       document-start
// ==/UserScript==