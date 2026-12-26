# SafeLink AI — ESP32 DevKit V1 Pin Mapping

All pin assignments avoid ESP32 flash pins (GPIO 6–11) and boot strapping pins (GPIO 0, 2, 12, 15) to guarantee reliable boot, flashing, and peripheral operation.

---

## 1. Accident Node (ESP32 #1)

| Peripheral | Signal | ESP32 GPIO | Direction | Notes |
|---|---|---:|---|---|
| **RA-02 LoRa (SPI)** | `3.3V` | `3V3` | Power | **STRICTLY 3.3V** (do not connect to 5V) |
| **RA-02 LoRa (SPI)** | `GND` | `GND` | Ground | Common GND |
| **RA-02 LoRa (SPI)** | `SCK` | `GPIO 18` | Output | Hardware VSPI CLK |
| **RA-02 LoRa (SPI)** | `MISO` | `GPIO 19` | Input | Hardware VSPI MISO |
| **RA-02 LoRa (SPI)** | `MOSI` | `GPIO 23` | Output | Hardware VSPI MOSI |
| **RA-02 LoRa (SPI)** | `NSS (CS)` | `GPIO 5` | Output | LoRa Chip Select |
| **RA-02 LoRa (SPI)** | `RST` | `GPIO 14` | Output | LoRa Hardware Reset |
| **RA-02 LoRa (SPI)** | `DIO0` | `GPIO 34` | Input | Interrupt pin (input-only GPIO, driven push-pull by SX1278) |
| **MPU6050 IMU (I2C)** | `VCC` | `3V3` | Power | 3.3V supply |
| **MPU6050 IMU (I2C)** | `GND` | `GND` | Ground | Common GND |
| **MPU6050 IMU (I2C)** | `SDA` | `GPIO 21` | Bidir | Hardware I2C SDA (4.7kΩ pull-ups on GY-521 board) |
| **MPU6050 IMU (I2C)** | `SCL` | `GPIO 22` | Output | Hardware I2C SCL |
| **NEO-6M GPS (UART2)** | `VCC` | `VIN (5V)` / `3V3` | Power | Match your breakout's onboard regulator; TX/RX are 3.3V |
| **NEO-6M GPS (UART2)** | `GND` | `GND` | Ground | Common GND |
| **NEO-6M GPS (UART2)** | `TX` (from GPS) | `GPIO 16` (`RX2`) | Input | Hardware Serial2 RX (`9600 bps`) |
| **NEO-6M GPS (UART2)** | `RX` (to GPS) | `GPIO 17` (`TX2`) | Output | Hardware Serial2 TX |
| **L298N Motor Driver** | `ENA` | `GPIO 32` | Output (PWM) | Left motor channel speed (LEDC PWM) |
| **L298N Motor Driver** | `IN1` | `GPIO 33` | Output | Left motors forward |
| **L298N Motor Driver** | `IN2` | `GPIO 25` | Output | Left motors reverse |
| **L298N Motor Driver** | `IN3` | `GPIO 26` | Output | Right motors forward |
| **L298N Motor Driver** | `IN4` | `GPIO 13` | Output | Right motors reverse |
| **L298N Motor Driver** | `ENB` | `GPIO 4` | Output (PWM) | Right motor channel speed (LEDC PWM) |
| **Push Button (SOS/Test)** | `SIG` | `GPIO 35` | Input | **External 10kΩ pull-up to 3.3V required** (GPIO 35 has no internal pull-up); active LOW on press |
| **Buzzer** | `+` | `GPIO 27` | Output | Active buzzer HIGH = ON (or NPN transistor driver if >12 mA) |

### 4 DC Motor Wiring on L298N
- **Left Front + Left Rear DC Motors** wired in parallel (matching polarity) to `OUT1` & `OUT2`.
- **Right Front + Right Rear DC Motors** wired in parallel (matching polarity) to `OUT3` & `OUT4`.
- Remove the `ENA` and `ENB` 5V jumpers on the L298N so ESP32 PWM (`GPIO 32`, `GPIO 4`) controls motor speed.

---

## 2. LoRa-to-Cloud Gateway (ESP32 #2)

| Peripheral | Signal | ESP32 GPIO | Direction | Notes |
|---|---|---:|---|---|
| **RA-02 LoRa (SPI)** | `3.3V` | `3V3` | Power | **STRICTLY 3.3V** |
| **RA-02 LoRa (SPI)** | `GND` | `GND` | Ground | Common GND |
| **RA-02 LoRa (SPI)** | `SCK` | `GPIO 18` | Output | VSPI CLK |
| **RA-02 LoRa (SPI)** | `MISO` | `GPIO 19` | Input | VSPI MISO |
| **RA-02 LoRa (SPI)** | `MOSI` | `GPIO 23` | Output | VSPI MOSI |
| **RA-02 LoRa (SPI)** | `NSS (CS)` | `GPIO 5` | Output | Chip Select |
| **RA-02 LoRa (SPI)** | `RST` | `GPIO 14` | Output | Reset |
| **RA-02 LoRa (SPI)** | `DIO0` | `GPIO 26` | Input | Packet RX interrupt |
| **Status LED** | `Anode` | `GPIO 2` | Output | Built-in blue LED on DevKit V1 |
