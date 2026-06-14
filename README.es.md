# luci-app-podkop-sub

[English](README.md) · [Русский](README.ru.md) · [中文](README.zh.md) · [فارسی](README.fa.md) · **Español**

Una pequeña aplicación para **OpenWrt / LuCI** que añade una página **Services → Podkop Subscription** (Servicios → Suscripción de Podkop) con un botón que extrae enlaces `vless://` de una suscripción y los escribe en [**podkop**](https://github.com/itdoginfo/podkop) (sección MAIN, modo `urltest`).

[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)
![Platform: OpenWrt](https://img.shields.io/badge/platform-OpenWrt-blue.svg)

## Qué es / para qué sirve

podkop almacena sus nodos proxy como una lista estática de enlaces `vless://`. Si tu
proveedor de VPN te ofrece una **suscripción** (una URL que devuelve el conjunto actual de
nodos), mantener podkop sincronizado a mano resulta tedioso. Esta aplicación lo hace con un solo clic:

- obtiene la suscripción (JSON al estilo Happ: un array de perfiles xray/sing-box),
- expande cada salida (outbound) `vless` en un enlace `vless://`,
- omite los perfiles que no quieres (por subcadena del nombre),
- conserva siempre tus propios **enlaces manuales obligatorios**,
- escribe el resultado en podkop y lo recarga.

La interfaz está **en inglés de forma predeterminada** con un conmutador a **ruso** (la elección se guarda
en tu navegador).

## Características

- 📡 Actualización con un solo clic de los nodos de podkop desde una URL de suscripción.
- 🧹 **Lista de exclusión** — omite los perfiles cuyo nombre contenga una subcadena (por ejemplo, un
  país que no quieras). Se guarda en la configuración.
- ✅ **Lista de verificación de perfiles** — carga la suscripción y marca/desmarca perfiles;
  al desmarcar se añade el perfil a la lista de exclusión.
- 📌 **Enlaces manuales** — siempre se añaden primero, incluso si la suscripción no está disponible.
- 🛟 **Seguro por diseño** — se realiza una copia de seguridad completa antes de cada cambio; si
  `sing-box check` falla tras aplicar los cambios, **revierte automáticamente**. En caso de un
  error de obtención o una respuesta vacía, la configuración existente se deja intacta.
- 🌐 Conmutador **inglés / ruso** dentro de la página (persistido en `localStorage`).

## Requisitos

- [podkop](https://github.com/itdoginfo/podkop) (probado con la **v0.7.19**), en
  modo `urltest` en la sección de destino (predeterminado: `main`).
- `jq`, `wget` (con TLS) — presentes en la mayoría de las compilaciones modernas de OpenWrt; instala jq
  con `opkg update && opkg install jq` si falta.
- Una suscripción que devuelva **JSON al estilo Happ** (un array de perfiles, cada uno
  con un array `outbounds` que contiene entradas `vless`).

## Instalación rápida

En el router (como root):

```sh
opkg update && opkg install jq          # if jq is missing
git clone https://github.com/Jammeren2/luci-app-podkop-sub
cd luci-app-podkop-sub
sh install.sh
```

¿No tienes `git` en el router? Clónalo en tu PC y copia la carpeta con `scp`,
luego ejecuta `sh install.sh` allí. Tras la instalación, abre **LuCI → Services →
Podkop Subscription** (Servicios → Suscripción de Podkop), pega la URL de tu suscripción y haz clic en **Update links in
podkop**.

## Configuración

Todo se puede editar en la página o en `/etc/config/podkop_sub`:

| Opción        | Significado                                                              |
|---------------|-------------------------------------------------------------------------|
| `sub_url`     | URL de la suscripción.                                                  |
| `target`      | Sección de podkop en la que escribir (predeterminado `main`).           |
| `link_option` | Opción de podkop que contiene los enlaces (predeterminado `urltest_proxy_links`). |
| `user_agent`  | User-Agent opcional para la solicitud (algunos paneles requieren un UA al estilo Happ). |
| `exclude`     | Lista: omitir un perfil si su nombre contiene esta subcadena (sin distinción entre mayúsculas y minúsculas). |
| `manual_link` | Lista: enlaces que siempre se añaden primero.                          |

## Cómo funciona

```
Browser ──► podkop-sub update ──► fetch subscription ──► jq: build vless:// links
                                                          │  (drop excluded, prepend manual)
                                  uci set <target>.<link_option> ──► uci commit ──► podkop reload
```

> **Nota:** podkop **0.7.x lee `urltest_proxy_links`**, no `urltest_links`.
> Esta aplicación escribe en `urltest_proxy_links` de forma predeterminada (configurable mediante
> `link_option`).

Dado que `podkop reload` (regenerar la configuración de sing-box, reiniciar y, a veces,
volver a descargar listas) puede tardar más que el tiempo de espera del XHR de LuCI, `update`
devuelve el control de inmediato tras escribir los enlaces y ejecuta la parte pesada (reload +
`sing-box check` + reversión) en segundo plano; la interfaz sondea el resultado.

## CLI

El mismo backend que usa el botón:

```sh
podkop-sub gen      # print generated links (changes nothing)
podkop-sub list     # JSON: subscription profiles + excluded flag
podkop-sub update   # write links (fast) and apply in the background
podkop-sub result   # JSON result of the background apply
podkop-sub status   # current number of links in the section
podkop-sub restore  # restore podkop config from the last backup
```

## Archivos

| Archivo en el router | Propósito |
|--------------------|---------|
| `/usr/bin/podkop-sub` | script del backend |
| `/etc/config/podkop_sub` | configuración |
| `/usr/share/luci/menu.d/luci-app-podkop-sub.json` | entrada de menú |
| `/usr/share/rpcd/acl.d/luci-app-podkop-sub.json` | ACL (uci + exec) |
| `/www/luci-static/resources/view/podkop-sub/main.js` | la página |

## Probado en

OpenWrt **24.10** (Cudy WR3000S, `mediatek/filogic`, ARMv8), podkop **v0.7.19**,
modelo de aplicación LuCI del lado del cliente (JS). El `jq` del dispositivo está compilado **sin** la
biblioteca de expresiones regulares Oniguruma, por lo que el código evita `gsub`/`match` y usa `contains`.

## Licencia

[MIT](LICENSE). Este es un proyecto independiente y no está afiliado a los
proyectos podkop ni Happ.
