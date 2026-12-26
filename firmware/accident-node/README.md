# SafeLink AI — Accident Node Firmware

## Build & Upload (PlatformIO)

1. Verify all wiring against [hardware/pin-mapping/esp32-pin-mapping.md](../../hardware/pin-mapping/esp32-pin-mapping.md).
2. Ensure the **433 MHz antenna** is connected to the RA-02 module before powering the board.
3. Build and flash:
   ```bash
   cd firmware/accident-node
   pio run -t upload
   pio device monitor -b 115200
   ```
