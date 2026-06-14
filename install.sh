#!/bin/sh
# Install luci-app-podkop-sub on OpenWrt. Run as root ON THE ROUTER.
#
#   git clone https://github.com/Jammeren2/luci-app-podkop-sub
#   cd luci-app-podkop-sub && sh install.sh
#
# Requirements: podkop, jq, wget (with TLS). Install jq with: opkg update && opkg install jq

SRC="$(dirname "$0")"

cp "$SRC/podkop-sub" /usr/bin/podkop-sub
chmod 0755 /usr/bin/podkop-sub
sed -i 's/\r$//' /usr/bin/podkop-sub

cp "$SRC/luci-app-podkop-sub.menu.json" /usr/share/luci/menu.d/luci-app-podkop-sub.json
cp "$SRC/luci-app-podkop-sub.acl.json"  /usr/share/rpcd/acl.d/luci-app-podkop-sub.json

mkdir -p /www/luci-static/resources/view/podkop-sub
cp "$SRC/main.js" /www/luci-static/resources/view/podkop-sub/main.js

# Do not overwrite an existing local configuration.
[ -f /etc/config/podkop_sub ] || cp "$SRC/podkop_sub.config" /etc/config/podkop_sub

/etc/init.d/rpcd reload
find /tmp -maxdepth 1 -name 'luci-indexcache*' -delete 2>/dev/null

echo "Installed. Open LuCI: Services -> Podkop Subscription"
echo "Then set your Subscription URL and click \"Update links in podkop\"."
