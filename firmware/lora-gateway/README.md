# SafeLink AI — LoRa Gateway Firmware

## Setup & Upload

1. Copy `include/secrets.h.example` to `include/secrets.h` and configure your `WIFI_SSID`, `WIFI_PASSWORD`, `BACKEND_BASE_URL`, and `DEVICE_API_KEY`.
2. Ensure a **433 MHz antenna** is connected to the RA-02 board.
3. Build and flash:
   ```bash
   cd firmware/lora-gateway
   pio run -t upload
   pio device monitor -b 115200
   ```
