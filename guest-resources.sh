#!/bin/sh
mkdir -p /resources || exit 1
while :; do
    if grep -q ' /resources 9p ' /proc/mounts ||
        mount -t 9p -o trans=virtio,ro resources /resources; then
        /resources/start.sh
    fi
    printf '\nSend a story starter to restart the session.\n'
    # The same Send button can restart a failed or completed session.
    printf '\037'
    read -r ignored || sleep 1
done
