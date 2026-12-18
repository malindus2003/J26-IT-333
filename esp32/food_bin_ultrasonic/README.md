# HC-SR04 + HX711 food-bin telemetry

The project AI README describes a weighing tray; the current physical mounting is
not confirmed. The UI therefore says **Measured Weight**, not main-bin weight.
Each reading is a snapshot. It does not create waste records or add to daily totals.
Pilot v2 model settings and files are unchanged.

## Wiring and library

| Signal | ESP32 |
| --- | --- |
| HX711 DT/DOUT | GPIO19 |
| HX711 SCK | GPIO23 |
| HX711 VCC / GND | 3.3V / GND |
| HC-SR04 TRIG / ECHO | GPIO5 / GPIO18 |

Keep the existing HC-SR04 echo voltage divider (5V echo must be reduced to 3.3V).
Empty/full distances remain 35 cm / 8 cm.

Arduino Library Manager: install **HX711 Arduino Library**, author **Bogdan Necula**
(bogde), version **0.7.5** (verified build dependency). Upstream:
https://github.com/bogde/HX711

There is also a different library named **HX711** by Rob Tillaart installed on this
computer. Both expose `HX711.h`; ensure the build output selects
`HX711_Arduino_Library`, not `HX711`. With Arduino CLI you can explicitly select
the bogde library using `--library <path-to-HX711_Arduino_Library>`.

## Upload and verify

1. Open `food_bin_ultrasonic.ino` from this `waste-management-publish` checkout.
   The ignored `local_credentials.h` preserves the existing local Wi-Fi settings.
   Keep that header private. Confirm `BACKEND_HOST` is the laptop's current LAN IP.
2. Select your ESP32 board (verification target: **ESP32 Dev Module**,
   `esp32:esp32:esp32`, ESP32 core 3.3.12) and the correct USB port. Verify, then
   upload manually. Start the backend and frontend from this same checkout with
   their normal local configuration. Backend must listen on the LAN, port 8000.
3. Open Serial Monitor at **115200 baud**. Any line ending is accepted. Startup
   does **not** tare: until explicitly tared, weight is `null`/No data.
4. **Empty the platform**, let it settle, then send **`t`**. Wait for
   `[TARE] Complete`. Ten ready samples establish zero. Do not tare with the 55 g
   object on the platform.
5. Place the known **55 g** object. Expect approximately **55 g / 0.055 kg**;
   check Serial, HTTP 200, and Measured Weight on the dashboard/modal.
6. Remove it. Expect approximately zero. Verify distance/fill still update.
   Changing weight alone must not change cumulative food waste totals.
7. Optional fault checks: power down before changing wiring; restart with HX711
   disconnected and confirm ultrasonic telemetry continues with null weight.
   Reconnect safely, empty the platform, and tare again. Stop telemetry for more
   than 15 seconds and verify the dashboard marks the retained reading stale.

## Calibration after mounting changes

`HX711_CALIBRATION_FACTOR = 412.120880` is a **provisional counts-per-gram** value.
After an empty tare, take several stable signed gram readings with the 55 g object
and average them. Calculate:

```text
new factor = current factor * observed grams / 55.0
```

For example, 60 g observed gives `412.120880 * 60 / 55 = 449.586415`.
Set the constant, verify/upload again, empty-tare again, then repeat the 55 g and
removal checks. Preserve the sign: a negative response to positive load can
require a negative factor. If readings are near zero, unstable, or saturated,
first check wiring, load direction, rigid mounting, and mechanical interference;
do not divide by an unreliable observation. Verify other known masses when
available. Tare is not saved across restart or loss of HX711 readiness.

## Reading rules

- Each HX711 readiness wait is capped at 150 ms. Tare is at most ten such waits;
  it stops on the first failed sample. No blocking multi-sample library tare is used.
- Serial reports readiness, tare state, signed grams, distance/fill, and HTTP
  status. Wi-Fi credentials and server response bodies are never printed.
- Valid nonnegative tared grams are divided by 1000 for `current_weight_kg`.
- Small negative drift in **[-2, 0) g** sends zero kg plus `negative_drift` status
  and signed `weight_raw_grams`; Serial and UI explain the adjustment.
- Below **-2 g**, weight is **null** with `negative` status and the signed grams
  visible. Unavailable, saturated, non-finite, or untared readings also send null.
- No echo affects fill only; a valid HX711 reading can still be displayed.
- Plastic/paper demo weights and the existing 15-second stale threshold remain.

Physical readings and calibration require the operator's hardware checks. A
successful software compile does not establish sensor accuracy.

## Software verification (2026-10-22)

- ESP32 Dev Module compile passed with ESP32 core 3.3.12 and bogde library 0.7.5:
  1,027,964 bytes flash, 48,832 bytes global RAM.
- Focused backend telemetry tests: 11 passed. Weight display tests: 4 passed.
- Both changed JSX components passed syntax transforms; Git whitespace check passed.
- Full Vite production build passed after resolving missing Capacitor packages
  using Windows HTTPS trust and verifying their npm integrity hashes. npm itself
  had failed with `UNABLE_TO_VERIFY_LEAF_SIGNATURE`. TLS verification was not
  disabled; dependency manifests were not changed. Vite reports a large-chunk warning.
- No device upload, physical test, model retraining, commit, or push was performed.
