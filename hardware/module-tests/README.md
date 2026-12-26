# SafeLink AI — Individual Module Bench Tests

Run each standalone sketch on your ESP32 DevKit V1 to verify hardware wiring **before** flashing the integrated SafeLink AI firmware.

| Test File | Module Tested | Expected Serial Output (`115200 baud`) |
|---|---|---|
| `test_mpu6050.ino` | MPU6050 I2C IMU | Prints `MPU6050 OK` and live `ax, ay, az (m/s^2)` + `gx, gy, gz (rad/s)` |
| `test_neo6m_gps.ino` | NEO-6M GPS UART2 | Prints raw NMEA characters and parsed `lat, lng, sats` once outdoors/window fix is acquired |
| `test_ra02_lora_tx.ino` | RA-02 #1 (TX) | Prints `LoRa TX init OK`, sends `PING #n` every 2 seconds |
| `test_ra02_lora_rx.ino` | RA-02 #2 (RX) | Prints `LoRa RX init OK`, prints received payload + `RSSI` + `SNR` |
| `test_l298n_motors.ino` | L298N + 4 DC Motors | Gently ramps wheels forward 2s, stops 1s, reverses 2s, stops (elevate chassis first!) |
| `test_button_buzzer.ino` | Push Button + Buzzer | Prints `BUTTON PRESSED` and chirps buzzer when button on GPIO 35 is pressed |
