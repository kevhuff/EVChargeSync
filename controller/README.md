# ChargeSync controller

See the [Android client](../android/README.md) for the current phone release. This controller is compatible with client 1.6.1.

## Upgrade your working Oracle v0.3 Cync server

Only use this upgrade for the existing ubuntu account with ~/chargesync, its working .venv, private/credentials.json, a Cync light called Tesla light and active chargesync.service. It briefly interrupts sync and resumes automatic control. The previous web dashboard remains on the SSH tunnel. The zip contains no account credentials. Keep the old SSH key on your PC.

1. Zip the contents of this controller directory as controller.zip on Windows. Place the files at the archive root. Open PowerShell in the download folder. Replace the placeholders with the same SSH key path and ubuntu destination you already use.

    ```powershell
    $Key = "C:\path\to\oracle.key"
    $Server = "ubuntu@YOUR_ORACLE_ADDRESS"
    scp -i $Key .\controller.zip "${Server}:~/"
    ssh -i $Key $Server
    ```

2. Inside the Ubuntu SSH session run the commands below. Extract into a fresh folder outside the working installation. Never run the upgrade with sudo. It asks for sudo only to control the service.

    ```bash
    stage=$(mktemp -d)
    unzip -q ~/controller.zip -d "$stage"
    cd "$stage"
    bash upgrade.sh
    ```

   Record the printed backup folder and keep the phone key private. Upgrading a paired 1.0 server preserves your key. This changes no provider login. If a health check fails the script tries to restore the old code. Check with `sudo systemctl status chargesync`. For manual rollback stop the service, copy the files from the printed backup directory into ~/chargesync and start the service again. A rollback to v0.3 disables mobile access. The backup covers code and existing profiles only.

3. For phone access install [Tailscale on Ubuntu](https://tailscale.com/download/linux) and [Android](https://tailscale.com/download/android) and sign both into your own private network. Restrict access to your devices. Keep both controller ports bound to loopback. Do not open Oracle firewall ports or use Funnel. After signing in with `sudo tailscale up`, check that Serve is not already used for something else on this VM.

    ```bash
    sudo tailscale serve status
    sudo tailscale serve --bg http://127.0.0.1:8766
    ```

   Follow any HTTPS enablement prompts. See [Serve](https://tailscale.com/docs/reference/tailscale-cli/serve). Use the printed HTTPS origin ending in .ts.net without a path. Only proxy 8766. Port 8765 is the old unauthenticated local dashboard and must remain private.

4. With Tailscale connected on the phone, use Settings → Pair controller with that HTTPS address and phone key. Never use the PC's 127.0.0.1 address. Check battery and timestamp against Tessie. Test a solid color manually, allow time for a command, verify the physical sign, then restore Auto sync. The phone can disconnect afterward. Server settings are saved per profile. Pause and manual selection reset on service restart. If a write times out, refresh before retrying.

5. To revoke a lost phone or rotate the shared household key, run `cd ~/chargesync && .venv/bin/python mobile.py pair` and pair all authorized phones again. Disconnect in the app forgets the local connection only. Never post keys, VINs or session files in chat.

## Other lights

Optional Home Assistant support requires a trusted HTTPS origin reachable from the server and a dedicated Home Assistant account with minimal permissions. In ~/chargesync run `.venv/bin/python mobile.py ha`, enter the [long-lived token](https://developers.home-assistant.io/docs/api/rest/) at the hidden prompt, select listed dimmable light IDs and restart chargesync.service. All selected lights immediately mirror the active profile. Color is sent only for color-capable lights. To stop mirroring move private/ha.json to a secure location outside the project and restart. For HA alone install aiohttp, use mobile.py vehicle, ha and pair in order, then run mobile.py run under a dedicated service account instead of cloud.py. Use only one service per installation. Provider tokens are local plaintext files protected by Linux permissions. The Android app stores its pairing secret encrypted using Android Keystore.

## Scope and limits

One trusted household, one vehicle and one shared lighting profile per state per server. This beta does not implement shared hosting, signup, per-user billing, independent zones, direct Alexa or Google Home linking, or fleet-wide OAuth. Separate households need separate instances and secrets. Add tenant isolation, per-device revocation, rate limiting and audited onboarding before offering hosted access. Use your own long-term signing key before distribution. The beta signing key is not included. A differently signed build needs an uninstall and re-pair.

Tessie supplies cached readings about every 15 seconds. The time shown is the vehicle report time. Old readings can persist while the car sleeps. No battery health or degradation inference. VehicleSource in vehicle.py separates readings from the controller. A future [Tesla Fleet API](https://developer.tesla.com/) adapter needs an approved application, user consent, token refresh and a data collection plan. No Tesla vehicle commands are issued.

The preview simulates the curve. Pulse and breathe use a full cycle of 0–20 seconds in 0.1 second increments. Zero is steady. The controller rounds each nonzero phase up to at least one second. Cync sends at most once a second, Home Assistant samples once a second, and both back off after errors. Physical fades are stepped. Update the controller before using fine timing live. Network latency may skip steps. Each model uses dedicated studio artwork. Paint previews approximate the selected color. Large landscape windows use two panes. USB mode allows HTTP only on 127.0.0.1:8766 through adb reverse and SSH. The old dashboard does not expose every mobile setting. Use one editor at a time.

## Test the controller

Run `python test_controller.py` with aiohttp installed. The tests use a temporary pairing key and mock vehicle data.
