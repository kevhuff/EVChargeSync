#!/bin/bash
set -euo pipefail
umask 077
cd "$(dirname "$0")"
target="$HOME/chargesync"
test -x "$target/.venv/bin/python"
test -f "$target/private/credentials.json"
test "$(realpath .)" != "$(realpath "$target")"
files=(cloud.py chargesync.py index.html mobile.py vehicle.py)
"$target/.venv/bin/python" -c 'import pycync,aiohttp'
"$target/.venv/bin/python" test_controller.py
systemctl is-active --quiet chargesync
backup=$(mktemp -d "$HOME/chargesync-backup.XXXXXX")
echo "Backup $backup"
for f in "${files[@]}" profiles.json; do
 if [[ -f "$target/$f" ]];then cp "$target/$f" "$backup/";fi
done
rollback(){
 echo "Restoring previous code"
 cp "$backup"/* "$target/"
 sudo systemctl restart chargesync
}
sudo systemctl stop chargesync
trap rollback ERR
cp "${files[@]}" "$target/"
sudo systemctl start chargesync
ok=false
for n in {1..60};do
 if [[ "$(curl --max-time 2 -s -o /dev/null -w '%{http_code}' http://127.0.0.1:8766/v1/status || true)" == 401 ]] && curl -fsS http://127.0.0.1:8765/api/status >/dev/null 2>&1;then ok=true;break;fi
 sleep 2
done
if [[ "$ok" != true ]];then rollback; exit 1;fi
trap - ERR
echo "Controller running. Keep the next key private."
cd "$target"
if [[ -s private/phone.key ]];then echo "Existing phone key preserved.";else .venv/bin/python mobile.py pair;fi
