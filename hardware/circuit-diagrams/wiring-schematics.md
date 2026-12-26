# SafeLink AI — Circuit Diagrams & Power Architecture

## 1. Accident Node Wiring Diagram

```text
                       +-----------------------------+
                       |   2S/3S Battery (7.4-11.1V) |
                       +--------------+--------------+
                                      |
                    +-----------------+-----------------+
                    |                                   |
                    v                                   v
           +--------+--------+                 +--------+--------+
           | Buck Conv (5V)  |                 |   L298N Driver    |
           +--------+--------+                 | VMS (7.4-11.1V)   |
                    | 5V                       | GND (Common)      |
                    v                          +---+-----------+---+
           +--------+--------+                     |           |
           | ESP32 DevKit V1 |             OUT1/2  |           | OUT3/4
           |   (Accident)    |                     v           v
           +--+---+---+---+--+                 [2x Left    [2x Right
              |   |   |   |                     Motors]     Motors]
    +---------+   |   |   +------------------+
    | (SPI 3.3V)  |   | (I2C 3.3V)           | (UART2)
    v             |   v                      v
+---+---+         | +--+------+          +---+------+
| RA-02 |         | | MPU6050 |          | NEO-6M   |
| 433MHz|         | | (0x68)  |          | GPS      |
+---+---+         | +---------+          +----------+
    |             |
 [ANTENNA!]       +---> GPIO 27 ---> Buzzer (+) ---> GND
                  +---> GPIO 35 ---> Push Button ---> GND (with 10k pull-up to 3V3)
```

## 2. LoRa Gateway Wiring Diagram

```text
+-------------------+         SPI (3.3V)         +--------------------+
|  ESP32 DevKit V1  | <========================> |   RA-02 LoRa       |
|   (Gateway Node)  |   18,19,23,5,14,26         |   (433 MHz + Ant)  |
+---------+---------+                            +--------------------+
          |
          | Wi-Fi (HTTPS POST /api/v1/events + X-Device-Key)
          v
+-------------------+
|  FastAPI Backend  |
+-------------------+
```

## 3. Critical Electrical Safety Checks Before Power-On

1. **Antenna Attached:** Verify the 433 MHz spring or SMA whip antenna is soldered/screwed onto **both** RA-02 boards before applying power.
2. **3.3V LoRa Rail:** Confirm RA-02 `VCC` goes strictly to `3V3` (never `VIN`/`5V`). Add a 10 µF + 100 nF decoupling capacitor across `3V3` and `GND` near the RA-02 if Wi-Fi/LoRa TX brownouts occur.
3. **Common Ground:** Verify continuity between battery negative, L298N `GND`, ESP32 `GND`, and all sensor `GND` pins.
4. **USB + Battery Isolation:** When flashing ESP32 over USB, either disconnect the 5V buck converter from `VIN` or use a Schottky diode OR-ing rail so USB 5V and buck 5V do not back-feed each other.
5. **GPIO 35 Pull-Up:** Because ESP32 GPIO 34–39 have no internal pull-up resistors, install an external `10 kΩ` resistor between `GPIO 35` and `3V3` so the SOS/test button never floats and triggers false alerts.
