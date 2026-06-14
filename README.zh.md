# luci-app-podkop-sub

[English](README.md) · [Русский](README.ru.md) · **中文** · [فارسی](README.fa.md) · [Español](README.es.md)

一个小型的 **OpenWrt / LuCI** 应用，它会添加一个 **Services → Podkop Subscription**（服务 → Podkop 订阅）页面，页面上有一个按钮，可从订阅中拉取 `vless://` 链接并将它们写入 [**podkop**](https://github.com/itdoginfo/podkop)（MAIN 区块，`urltest` 模式）。

[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)
![Platform: OpenWrt](https://img.shields.io/badge/platform-OpenWrt-blue.svg)

## 它是什么 / 用来做什么

podkop 将其代理节点以一份静态的 `vless://` 链接列表形式保存。如果你的 VPN
服务商给你的是一个**订阅**（一个返回当前节点集合的 URL），那么手动让 podkop
保持同步会很繁琐。本应用只需一键即可完成：

- 拉取订阅（Happ 风格的 JSON：一个 xray/sing-box 配置档的数组），
- 将每一个 `vless` 出站展开为一个 `vless://` 链接，
- 跳过你不想要的配置档（按名称子串匹配），
- 始终保留你自己的**必备手动链接**，
- 将结果写入 podkop 并重新加载。

界面**默认为英文**，并提供**俄语**切换（你的选择会保存在浏览器中）。

## 功能特性

- 📡 一键从订阅 URL 更新 podkop 节点。
- 🧹 **排除列表** —— 跳过名称中包含某个子串的配置档（例如你不想要的某个
  国家）。会保存在配置中。
- ✅ **配置档清单** —— 加载订阅并勾选/取消勾选配置档；取消勾选会将该配置档
  添加到排除列表中。
- 📌 **手动链接** —— 始终最先添加，即使订阅不可用也是如此。
- 🛟 **设计上即安全** —— 每次更改前都会做一份完整备份；如果应用后
  `sing-box check` 失败，它会**自动回滚**。在拉取出错或响应为空时，现有配置
  保持不变。
- 🌐 页面内的**英文 / 俄文**切换（持久化保存在 `localStorage` 中）。

## 环境要求

- [podkop](https://github.com/itdoginfo/podkop)（已在 **v0.7.19** 上测试），
  目标区块需处于 `urltest` 模式（默认：`main`）。
- `jq`、`wget`（带 TLS）—— 大多数现代 OpenWrt 构建都已包含；若缺少 jq，可用
  `opkg update && opkg install jq` 安装。
- 一个返回 **Happ 风格 JSON** 的订阅（一个配置档数组，每个配置档都带有一个
  包含 `vless` 条目的 `outbounds` 数组）。

## 快速安装

在路由器上（以 root 身份）：

```sh
opkg update && opkg install jq          # if jq is missing
git clone https://github.com/Jammeren2/luci-app-podkop-sub
cd luci-app-podkop-sub
sh install.sh
```

路由器上没有 `git`？可在你的电脑上克隆，然后用 `scp` 把文件夹复制过去，再在
那里运行 `sh install.sh`。安装完成后，打开 **LuCI → Services →
Podkop Subscription**（服务 → Podkop 订阅），粘贴你的订阅 URL 并点击
**Update links in podkop**（更新 podkop 中的链接）。

## 配置

所有内容都可以在页面上编辑，或在 `/etc/config/podkop_sub` 中编辑：

| 选项          | 含义                                                                   |
|---------------|-------------------------------------------------------------------------|
| `sub_url`     | 订阅 URL。                                                              |
| `target`      | 要写入的 podkop 区块（默认 `main`）。                                   |
| `link_option` | 保存链接的 podkop 选项（默认 `urltest_proxy_links`）。                  |
| `user_agent`  | 请求所用的可选 User-Agent（某些面板需要 Happ 风格的 UA）。              |
| `exclude`     | 列表：如果某个配置档的名称包含此子串则跳过（不区分大小写）。            |
| `manual_link` | 列表：始终最先添加的链接。                                              |

## 工作原理

```
Browser ──► podkop-sub update ──► fetch subscription ──► jq: build vless:// links
                                                          │  (drop excluded, prepend manual)
                                  uci set <target>.<link_option> ──► uci commit ──► podkop reload
```

> **注意：** podkop **0.7.x 读取的是 `urltest_proxy_links`**，而非 `urltest_links`。
> 本应用默认写入 `urltest_proxy_links`（可通过 `link_option` 配置）。

由于 `podkop reload`（重新生成 sing-box 配置、重启、有时还要重新下载列表）可能
比 LuCI 的 XHR 超时时间更长，`update` 会在写入链接后立即返回，并在后台运行繁重
的部分（reload + `sing-box check` + 回滚）；界面会轮询获取结果。

## CLI

与按钮使用的相同后端：

```sh
podkop-sub gen      # print generated links (changes nothing)
podkop-sub list     # JSON: subscription profiles + excluded flag
podkop-sub update   # write links (fast) and apply in the background
podkop-sub result   # JSON result of the background apply
podkop-sub status   # current number of links in the section
podkop-sub restore  # restore podkop config from the last backup
```

## 文件

| 路由器上的文件 | 用途 |
|--------------------|---------|
| `/usr/bin/podkop-sub` | 后端脚本 |
| `/etc/config/podkop_sub` | 配置 |
| `/usr/share/luci/menu.d/luci-app-podkop-sub.json` | 菜单项 |
| `/usr/share/rpcd/acl.d/luci-app-podkop-sub.json` | ACL（uci + exec） |
| `/www/luci-static/resources/view/podkop-sub/main.js` | 页面 |

## 测试环境

OpenWrt **24.10**（Cudy WR3000S，`mediatek/filogic`，ARMv8）、podkop **v0.7.19**、
LuCI 客户端（JS）应用模型。设备上的 `jq` 在构建时**未**包含 Oniguruma 正则库，
因此代码避免使用 `gsub`/`match`，转而使用 `contains`。

## 许可证

[MIT](LICENSE)。这是一个独立项目，与 podkop 或 Happ 项目无关联。
