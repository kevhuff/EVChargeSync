# ChargeSync 1.6.1 Android client

Install the signed APK over the matching 1.6 beta. Keep the current Tessie controller and server configuration. No server installation is needed. This source archive contains the Android client only.

## Testing

Start with a refresh and compare the displayed charge and limit with the car. Test Garage lights and Auto sync, then save a slot under Customize garage. Screenshot mode under Settings hides pairing, diagnostic messages and costs on Home until you exit. The battery, model and range remain visible.

Set the electricity rate in USD/kWh. The cost uses reported energy added and excludes losses and fees. Saved sessions are kept on the phone. Estimates may miss, merge or split sessions. Analytics uses session start dates. Year shows the current and previous 11 calendar months. Gas comparison requires the efficiency and fuel inputs. Rates apply to new and unpriced sessions. Edit a closed session to adjust its price.

Turn on Charging alerts and allow Android notifications. Turn on Background logging for optional periodic status checks outside the app. Checks may be delayed or missed. Initial fresh vehicle status sets a baseline. A stop can also be an intentional unplug. A network failure alert requires a request attempt. No push server is used.

## Build

Use Android SDK platform 35, build tools 35, JDK 17 and zip. Set BT to the absolute build-tools directory, JAR to the absolute android.jar path, KS to your own keystore and STOREPASS to its password in the environment. Run bash build.sh. The original beta signing key is excluded. A different signing certificate cannot update this beta in place.

Run test_ui.py, test14.py, test15.py , test16.py and test161.py with Python Playwright and CHROME pointing to the browser executable. These tests simulate the controller and Android bridge. Check real notifications, haptics, pairing and charging on a phone.

## History repair
Choose Charging history and Sync past 90 days from Tessie. Use the same vehicle as the server. This optional connection stores its VIN and API token encrypted on the phone. Credentials are sent only to api.tessie.com over HTTPS for the charges request. Unlink history or disconnect the controller to forget them. The history remains local. Opening history or analytics checks for completed sessions after an hour, and Sync now requests an immediate refresh. API usage can count against a plan. No credentials are included in the app or source.

Completed positive-energy charges replace phone observations matched by start time and are updated by Tessie ID. Manual entries inside a charge window take priority. Check possible overlaps for manually estimated times. The rate estimates costs for non-Supercharger sessions using added kWh. Edit other public sessions manually. All time means all stored records. Test fixtures exercise import logic, not a live account.
