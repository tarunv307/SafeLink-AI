# SafeLink AI — Bill of Materials (BOM)

> **Safety Notice:** Always connect a tuned 433 MHz antenna to each RA-02 LoRa module before powering on or transmitting. Operating an SX1278 RF stage without an antenna load can permanently damage the power amplifier.

## Core Electronic Components

| # | Component | Model / Variant | Qty | Operating Voltage | Interface | Role in SafeLink AI |
|---|---|---|---:|---|---|---|
| 1 | Microcontroller | ESP32 DevKit V1 (30-pin, WROOM-32) | 2 | 5V (USB/VIN) / 3.3V logic | Wi-Fi, SPI, I2C, UART, GPIO | 1× Accident Node, 1× LoRa-to-Wi-Fi Gateway |
| 2 | 6-Axis IMU | MPU6050 (GY-521 breakout) | 1 | 3.3V–5V (3.3V recommended) | I2C (`0x68`) | Tri-axis accelerometer & gyroscope for impact/rollover detection |
| 3 | GPS Receiver | u-blox NEO-6M + Ceramic Patch Antenna | 1 | 3.3V–5V (check module regulator) | UART (`9600 bps` NMEA) | Latitude, longitude, fix validity, satellite count, HDOP |
| 4 | LoRa Transceiver | Ai-Thinker RA-02 (SX1278, 433 MHz) | 2 | **3.3V ONLY** | SPI + DIO0/RST | Long-range sub-GHz alert link between Accident Node and Gateway |
| 5 | 433 MHz Antenna | Spring / SMA whip antenna (433 MHz) | 2 | Passive RF | IPEX / SMA | Mandatory RF load for both RA-02 modules |
| 6 | Motor Driver | L298N Dual H-Bridge Module | 1 | 6V–12V motor supply, 5V logic | 6× Digital/PWM | Drives and halts the 4 DC motors |
| 7 | DC Motors + Wheels | Identical Geared TT/DC Motors + Tires | 4 | 6V–12V DC | Wired in L/R pairs | 4WD prototype rover propulsion |
| 8 | Push Button | Momentary Tactile Switch + 10kΩ resistor | 1 | 3.3V | Digital Input | Manual SOS / controlled bench test trigger |
| 9 | Buzzer | 3.3V–5V Active Piezo Buzzer | 1 | 3.3V | Digital Output | Audible local alert indication |

## Supporting Power & Wiring Parts

| Component | Qty | Notes |
|---|---:|---|
| 2S/3S Li-Ion Battery Pack (7.4V–11.1V) + Switch | 1 | Supplies L298N `VMS` motor power; never connect directly to ESP32 3.3V pin |
| LM2596 / Buck Converter (5V regulated output) | 1 | Steps battery down to clean 5V for ESP32 `VIN` when untethered from USB |
| Common Ground Bus + Dupont Jumper Wires | 1 set | Ensures shared ground reference across battery, L298N, ESP32, and sensors |
| 4WD Rover Chassis + Mounting Standoffs | 1 | Houses motors, L298N, battery, and controller bay |
