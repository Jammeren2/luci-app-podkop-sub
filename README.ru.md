# luci-app-podkop-sub

## Исправление загрузки профилей (`uci/apply`, код 5)

В старой версии перед загрузкой выполнялось глобальное `uci.apply()`.
Если настройки не изменились, rpcd возвращал `No data received` (код 5),
и до получения подписки выполнение не доходило. Теперь сохраняется только
конфигурация `podkop_sub`, без глобального применения настроек и перезапуска
сети. Загрузка профилей не меняет действующий список прокси.

После обновления нажмите Ctrl+F5 в LuCI. Тесты интерфейса:
`node --test tests/ui.test.cjs`.

[English](README.md) · **Русский** · [中文](README.zh.md) · [فارسی](README.fa.md) · [Español](README.es.md)

Небольшое приложение для **OpenWrt / LuCI**, которое добавляет страницу **Services → Podkop Subscription** (Сервисы → Подписка Podkop) с кнопкой, забирающей прокси-ссылки из подписки и записывающей их в [**podkop**](https://github.com/itdoginfo/podkop) (секция MAIN, режим `urltest`).

[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)
![Platform: OpenWrt](https://img.shields.io/badge/platform-OpenWrt-blue.svg)

## Что это и зачем нужно

podkop хранит свои прокси-узлы в виде статического списка прокси-ссылок. Если ваш
VPN-провайдер выдаёт вам **подписку** (URL, который возвращает актуальный набор
узлов), поддерживать podkop в актуальном состоянии вручную утомительно. Это приложение делает всё в один клик:

- забирает подписку — оба формата определяются автоматически:
  - **JSON в стиле Happ** (массив профилей xray/sing-box), каждый исходящий
    (outbound) `vless` разворачивается в `vless://`-ссылку, **или**
  - **base64-список или обычный список ссылок** (например,
    `https://happ.wschat.ru/s/Name`) — прокси-ссылки, по одной в строке;
- сохраняет все ссылки, которые podkop умеет разбирать: `vless`, `ss`, `trojan`,
  `hysteria2`/`hy2`, `socks4`/`4a`/`5`,
- пропускает нежелательные профили (по подстроке имени),
- всегда сохраняет ваши собственные **обязательные ручные ссылки**,
- записывает результат в podkop и перезагружает его.

Интерфейс **по умолчанию на английском** с переключателем на **русский** (выбор сохраняется
в вашем браузере).

## Возможности

- 📡 Обновление узлов podkop из URL подписки в один клик.
- 🧹 **Список исключений** — пропуск профилей, имя которых содержит подстроку (например,
  страна, которая вам не нужна). Сохраняется в конфигурации.
- ✅ **Чек-лист профилей** — загрузите подписку и отмечайте/снимайте отметки с профилей;
  снятие отметки добавляет профиль в список исключений.
- 📌 **Ручные ссылки** — всегда добавляются первыми, даже если подписка недоступна.
- 🛟 **Безопасность by design** — перед каждым изменением создаётся полная резервная копия; если
  `sing-box check` завершается ошибкой после применения, выполняется **автоматический откат**. При
  ошибке загрузки или пустом ответе существующая конфигурация остаётся нетронутой.
- 🌐 Переключатель **English / Russian** прямо на странице (сохраняется в `localStorage`).

## Требования

- [podkop](https://github.com/itdoginfo/podkop) (протестировано с **v0.7.19**), в
  режиме `urltest` на той секции, в которую вы пишете (по умолчанию: `main`).
- `jq`, `wget` (с TLS), `awk`, `base64` — присутствуют в большинстве современных
  сборок OpenWrt; установите jq командой `opkg update && opkg install jq`, если он отсутствует.
- Подписка, возвращающая либо **JSON в стиле Happ** (массив профилей, каждый
  с массивом `outbounds`, содержащим записи `vless`), либо **base64-список или
  обычный список прокси-ссылок** (по одной в строке).

## Быстрая установка

На роутере (от root):

```sh
opkg update && opkg install jq          # if jq is missing
git clone https://github.com/Jammeren2/luci-app-podkop-sub
cd luci-app-podkop-sub
sh install.sh
```

Нет `git` на роутере? Склонируйте на своём ПК и скопируйте папку с помощью `scp`,
затем запустите там `sh install.sh`. После установки откройте **LuCI → Services →
Podkop Subscription** (Сервисы → Подписка Podkop), вставьте URL вашей подписки и нажмите **Update links in
podkop**.

## Конфигурация

Всё редактируется на странице или в `/etc/config/podkop_sub`:

| Параметр      | Значение                                                                |
|---------------|-------------------------------------------------------------------------|
| `sub_url`     | URL подписки.                                                           |
| `target`      | Секция podkop, в которую выполняется запись (по умолчанию `main`).      |
| `link_option` | Параметр podkop, хранящий ссылки (по умолчанию `urltest_proxy_links`).  |
| `user_agent`  | Необязательный User-Agent для запроса (некоторым панелям нужен UA в стиле Happ). |
| `exclude`     | Список: пропустить профиль, если его имя содержит эту подстроку (без учёта регистра). |
| `manual_link` | Список: ссылки, всегда добавляемые первыми.                            |

## Как это работает

```
Browser ──► podkop-sub update ──► fetch subscription ──► detect format ──► build links
                                              (JSON → jq │ base64/plain → awk)
                                              │  (drop excluded, prepend manual)
                                  uci set <target>.<link_option> ──► uci commit ──► podkop reload
```

> **Примечание:** podkop **0.7.x читает `urltest_proxy_links`**, а не `urltest_links`.
> Это приложение по умолчанию пишет в `urltest_proxy_links` (настраивается через
> `link_option`).

Поскольку `podkop reload` (регенерация конфигурации sing-box, перезапуск, иногда
повторная загрузка списков) может занять больше времени, чем таймаут XHR в LuCI, `update`
возвращает управление сразу после записи ссылок и выполняет тяжёлую часть (reload +
`sing-box check` + откат) в фоне; интерфейс опрашивает результат.

## CLI

Тот же бэкенд, что использует кнопка:

```sh
podkop-sub gen      # print generated links (changes nothing)
podkop-sub list     # JSON: subscription profiles + excluded flag
podkop-sub update   # write links (fast) and apply in the background
podkop-sub result   # JSON result of the background apply
podkop-sub status   # current number of links in the section
podkop-sub restore  # restore podkop config from the last backup
```

## Файлы

| Файл на роутере | Назначение |
|--------------------|---------|
| `/usr/bin/podkop-sub` | backend-скрипт |
| `/etc/config/podkop_sub` | конфигурация |
| `/usr/share/luci/menu.d/luci-app-podkop-sub.json` | пункт меню |
| `/usr/share/rpcd/acl.d/luci-app-podkop-sub.json` | ACL (uci + exec) |
| `/www/luci-static/resources/view/podkop-sub/main.js` | страница |

## Протестировано на

OpenWrt **24.10** (Cudy WR3000S, `mediatek/filogic`, ARMv8), podkop **v0.7.19**,
клиентская (JS) модель приложения LuCI. Встроенный в устройство `jq` собран **без**
библиотеки регулярных выражений Oniguruma, поэтому код избегает `gsub`/`match` и использует `contains`.

## Лицензия

[MIT](LICENSE). Это независимый проект, не аффилированный с
проектами podkop или Happ.
