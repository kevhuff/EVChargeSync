# ChargeSync

ChargeSync connects EV charging status to smart lights. This snapshot includes the Android 1.6.1 beta and the compatible Python controller.

- [Android client](android/README.md) includes the dashboard, garage artwork, lighting profiles, charging history and optional Tessie history import.
- [Controller](controller/README.md) includes the local dashboard, vehicle adapter, paired phone API and light integrations.

## Quick start

Build the Android client using the instructions in the Android directory. Demo mode works without a controller. For live operation, use a paired controller over HTTPS. The existing controller supports this client without a server upgrade.

## Tests

From the controller directory, run `python test_controller.py` with aiohttp installed. Android UI tests use Playwright and a simulated Android bridge.

## Private configuration

Keep signing materials, vehicle tokens, phone keys, server credentials and personal usage data outside Git. A custom build signed with another key cannot update the installed beta in place.
