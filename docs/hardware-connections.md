# SafeLink AI — Hardware Connections Guide

Refer to the canonical wiring documents under `hardware/`:
- [Bill of Materials](../hardware/bill-of-materials/bom.md)
- [ESP32 Pin Mapping](../hardware/pin-mapping/esp32-pin-mapping.md)
- [Circuit Schematics & Safety Checks](../hardware/circuit-diagrams/wiring-schematics.md)
- [Individual Module Bench Tests](../hardware/module-tests/README.md)

## Quick-Check Safety Rules
1. Connect 433 MHz antennas to **both** RA-02 modules before powering on.
2. Supply RA-02 `VCC` strictly from `3.3V` (never `5V`).
3. Install an external `10 kΩ` pull-up resistor from `GPIO 35` to `3.3V` for the push button.
4. Keep L298N `ENA`/`ENB` jumpers removed so `GPIO 32` and `GPIO 4` drive PWM cleanly.
