# luci-app-podkop-sub

[English](README.md) · [Русский](README.ru.md) · [中文](README.zh.md) · **فارسی** · [Español](README.es.md)

یک برنامهٔ کوچک **OpenWrt / LuCI** که یک صفحهٔ **Services → Podkop Subscription** (اشتراک پادکوپ) به همراه دکمه‌ای اضافه می‌کند که لینک‌های `vless://` را از یک اشتراک می‌گیرد و آن‌ها را در [**podkop**](https://github.com/itdoginfo/podkop) (بخش MAIN، حالت `urltest`) می‌نویسد.

[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)
![Platform: OpenWrt](https://img.shields.io/badge/platform-OpenWrt-blue.svg)

## چیست و برای چیست

podkop گره‌های پراکسی خود را به‌صورت یک فهرست ایستا از لینک‌های `vless://` ذخیره می‌کند. اگر ارائه‌دهندهٔ VPN شما یک **اشتراک** (نشانی‌ای که مجموعهٔ کنونی گره‌ها را برمی‌گرداند) در اختیارتان بگذارد، هماهنگ نگه‌داشتن دستی podkop خسته‌کننده است. این برنامه آن را با یک کلیک انجام می‌دهد:

- اشتراک را می‌گیرد (JSON به سبک Happ: آرایه‌ای از پروفایل‌های xray/sing-box)،
- هر outbound از نوع `vless` را به یک لینک `vless://` گسترش می‌دهد،
- پروفایل‌هایی را که نمی‌خواهید نادیده می‌گیرد (بر اساس زیررشتهٔ نام)،
- همواره **لینک‌های دستی الزامی** خودتان را نگه می‌دارد،
- نتیجه را در podkop می‌نویسد و آن را بازبارگذاری می‌کند.

رابط کاربری به‌صورت پیش‌فرض **انگلیسی** است با یک کلید تعویض به **روسی** (انتخاب شما در مرورگرتان ذخیره می‌شود).

## ویژگی‌ها

- 📡 به‌روزرسانی یک‌کلیکی گره‌های podkop از نشانی اشتراک.
- 🧹 **فهرست استثنا** — نادیده‌گرفتن پروفایل‌هایی که نامشان شامل یک زیررشته است (برای نمونه کشوری که نمی‌خواهید). در پیکربندی ذخیره می‌شود.
- ✅ **فهرست بازبینی پروفایل** — اشتراک را بارگذاری کنید و پروفایل‌ها را تیک بزنید/تیک را بردارید؛ برداشتن تیک، پروفایل را به فهرست استثنا می‌افزاید.
- 📌 **لینک‌های دستی** — همیشه اول از همه افزوده می‌شوند، حتی اگر اشتراک از دسترس خارج باشد.
- 🛟 **ایمن از پایه** — پیش از هر تغییر یک پشتیبان کامل گرفته می‌شود؛ اگر `sing-box check` پس از اعمال شکست بخورد، **به‌طور خودکار بازگردانی می‌شود**. در صورت خطای دریافت یا پاسخ خالی، پیکربندی موجود دست‌نخورده باقی می‌ماند.
- 🌐 کلید تعویض درون‌صفحه‌ای **انگلیسی / روسی** (در `localStorage` پایدار می‌ماند).

## پیش‌نیازها

- [podkop](https://github.com/itdoginfo/podkop) (آزموده‌شده با **v0.7.19**)، در حالت `urltest` روی بخشی که هدف قرار می‌دهید (پیش‌فرض: `main`).
- `jq`, `wget` (با TLS) — در بیشتر نسخه‌های مدرن OpenWrt موجود هستند؛ در صورت نبودِ jq آن را با `opkg update && opkg install jq` نصب کنید.
- یک اشتراک که **JSON به سبک Happ** برمی‌گرداند (آرایه‌ای از پروفایل‌ها، که هرکدام یک آرایهٔ `outbounds` شامل ورودی‌های `vless` دارند).

## نصب سریع

روی روتر (به‌عنوان root):

```sh
opkg update && opkg install jq          # if jq is missing
git clone https://github.com/Jammeren2/luci-app-podkop-sub
cd luci-app-podkop-sub
sh install.sh
```

روی روتر `git` ندارید؟ روی رایانهٔ خود کلون کنید و پوشه را با `scp` منتقل کنید، سپس همان‌جا `sh install.sh` را اجرا کنید. پس از نصب، **LuCI → Services → Podkop Subscription** را باز کنید، نشانی اشتراک خود را بچسبانید و روی **Update links in podkop** کلیک کنید.

## پیکربندی

همه‌چیز روی صفحه، یا در `/etc/config/podkop_sub` قابل ویرایش است:

| گزینه         | معنا                                                                 |
|---------------|-------------------------------------------------------------------------|
| `sub_url`     | نشانی اشتراک.                                                       |
| `target`      | بخش podkop که در آن نوشته می‌شود (پیش‌فرض `main`).                          |
| `link_option` | گزینهٔ podkop که لینک‌ها را نگه می‌دارد (پیش‌فرض `urltest_proxy_links`).     |
| `user_agent`  | یک User-Agent اختیاری برای درخواست (برخی پنل‌ها یک UA به سبک Happ می‌خواهند). |
| `exclude`     | فهرست: اگر نام یک پروفایل شامل این زیررشته باشد آن را نادیده بگیر (بی‌توجه به بزرگی و کوچکی حروف). |
| `manual_link` | فهرست: لینک‌هایی که همیشه اول از همه افزوده می‌شوند.                                        |

## چگونه کار می‌کند

```
Browser ──► podkop-sub update ──► fetch subscription ──► jq: build vless:// links
                                                          │  (drop excluded, prepend manual)
                                  uci set <target>.<link_option> ──► uci commit ──► podkop reload
```

> **توجه:** podkop در نسخهٔ **0.7.x مقدار `urltest_proxy_links` را می‌خواند**، نه `urltest_links`.
> این برنامه به‌صورت پیش‌فرض در `urltest_proxy_links` می‌نویسد (از طریق
> `link_option` قابل پیکربندی است).

از آنجا که `podkop reload` (بازسازی پیکربندی sing-box، راه‌اندازی دوباره، و گاهی دانلود مجدد فهرست‌ها) می‌تواند بیش از زمان انتظار XHR در LuCI طول بکشد، `update` بلافاصله پس از نوشتن لینک‌ها بازمی‌گردد و بخش سنگین (reload + `sing-box check` + بازگردانی) را در پس‌زمینه اجرا می‌کند؛ رابط کاربری برای دریافت نتیجه نظرسنجی می‌کند.

## CLI

همان backendی که دکمه از آن استفاده می‌کند:

```sh
podkop-sub gen      # print generated links (changes nothing)
podkop-sub list     # JSON: subscription profiles + excluded flag
podkop-sub update   # write links (fast) and apply in the background
podkop-sub result   # JSON result of the background apply
podkop-sub status   # current number of links in the section
podkop-sub restore  # restore podkop config from the last backup
```

## فایل‌ها

| فایل روی روتر | هدف |
|--------------------|---------|
| `/usr/bin/podkop-sub` | اسکریپت backend |
| `/etc/config/podkop_sub` | پیکربندی |
| `/usr/share/luci/menu.d/luci-app-podkop-sub.json` | ورودی منو |
| `/usr/share/rpcd/acl.d/luci-app-podkop-sub.json` | ACL (uci + exec) |
| `/www/luci-static/resources/view/podkop-sub/main.js` | صفحه |

## آزموده‌شده روی

OpenWrt **24.10** (Cudy WR3000S, `mediatek/filogic`, ARMv8)، podkop **v0.7.19**، مدل برنامهٔ سمت‌کلاینت (JS) در LuCI. نسخهٔ `jq` روی دستگاه **بدون** کتابخانهٔ regex Oniguruma ساخته شده است، بنابراین کد از `gsub`/`match` پرهیز می‌کند و از `contains` استفاده می‌کند.

## مجوز

[MIT](LICENSE). این یک پروژهٔ مستقل است و وابستگی‌ای به پروژه‌های podkop یا Happ ندارد.
