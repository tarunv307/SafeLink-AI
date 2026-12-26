export interface HardwareComponentSpec {
  id: string;
  meshPrefix: string;
  name: string;
  model: string;
  glbPath?: string;
  purpose: string;
  interfaceBus: string;
  pins: string;
  specs: string[];
  integrationNote: string;
}

export const HARDWARE_COMPONENTS: HardwareComponentSpec[] = [
  {
    id: "esp32",
    meshPrefix: "esp32",
    name: "ESP32 DevKit V1",
    model: "ESP-WROOM-32 (30-Pin)",
    glbPath: "/models/esp32.glb",
    purpose:
      "Primary dual-core microcontroller coordinating MPU6050 sampling, NEO-6M GPS parsing, motor safety halt, buzzer alarm, and RA-02 LoRa packet transmission.",
    interfaceBus: "SPI (VSPI), I2C, UART2, PWM/GPIO",
    pins: "I2C: 21/22 | UART2: 16/17 | SPI: 18/19/23/5 | RST: 14 | DIO0: 34",
    specs: [
      "Dual-core Xtensa LX6 up to 240 MHz",
      "3.3V GPIO logic with integrated Wi-Fi + BLE",
      "Hardware VSPI + 3× UART + I2C peripherals",
    ],
    integrationNote: "Firmware built in firmware/accident-node and firmware/lora-gateway.",
  },
  {
    id: "mpu6050",
    meshPrefix: "mpu6050",
    name: "MPU6050 6-Axis IMU",
    model: "GY-521 Breakout (0x68)",
    glbPath: "/models/mpu6050.glb",
    purpose:
      "Measures tri-axis linear acceleration (±16g) and angular velocity (±500°/s) to detect sudden impact spikes and rollover tilt states.",
    interfaceBus: "I2C (400 kHz)",
    pins: "SDA -> GPIO 21 | SCL -> GPIO 22 | VCC -> 3.3V",
    specs: [
      "3-axis accelerometer + 3-axis gyroscope",
      "16-bit ADC per channel with DLPF @ 21 Hz",
      "Configurable ±2g / ±4g / ±8g / ±16g range",
    ],
    integrationNote: "Feeds both edge threshold rules and AI-assisted motion classifier.",
  },
  {
    id: "neo6m",
    meshPrefix: "neo6m",
    name: "NEO-6M GPS Module",
    model: "u-blox NEO-6M + Ceramic Patch Antenna",
    glbPath: "/models/gps.glb",
    purpose:
      "Provides NMEA-0183 satellite positioning, fix validity, satellite count, and HDOP accuracy for emergency localization.",
    interfaceBus: "UART2 (9600 bps)",
    pins: "GPS TX -> GPIO 16 (RX2) | GPS RX -> GPIO 17 (TX2)",
    specs: [
      "50-channel u-blox 6 positioning engine",
      "Cold start ~27s; horizontal accuracy ~2.5m CEP outdoors",
      "Validates gps.location.isValid() before publishing coordinates",
    ],
    integrationNote: "Invalid/indoor fixes are never faked and report GPS INVALID.",
  },
  {
    id: "ra02",
    meshPrefix: "ra02",
    name: "RA-02 LoRa Transceiver (×2)",
    model: "Ai-Thinker SX1278 (433 MHz)",
    glbPath: "/models/lora.glb",
    purpose:
      "Establishes a long-range, sub-GHz wireless emergency link between the Accident Node rover and the Wi-Fi Gateway without requiring cellular coverage.",
    interfaceBus: "SPI (VSPI) — 3.3V ONLY",
    pins: "SCK: 18 | MISO: 19 | MOSI: 23 | NSS: 5 | RST: 14 | DIO0: 34/26",
    specs: [
      "433 MHz ISM band, SF7, BW 125 kHz, CR 4/5, Sync 0x34",
      "56-byte CRC16-CCITT binary SafeLinkPacket frame",
      "Mandatory 433 MHz antenna load required prior to TX",
    ],
    integrationNote: "Gateway forwards verified RSSI & SNR signal telemetry per packet.",
  },
  {
    id: "l298n",
    meshPrefix: "l298n",
    name: "L298N Dual H-Bridge Driver",
    model: "L298N High-Power Motor Module",
    glbPath: "/models/l298n.glb",
    purpose:
      "Drives left and right motor pairs via ESP32 PWM and immediately cuts propulsion (`haltMotors()`) when an impact or manual SOS triggers.",
    interfaceBus: "6× Digital / LEDC PWM",
    pins: "ENA: 32 | IN1: 33 | IN2: 25 | IN3: 26 | IN4: 13 | ENB: 4",
    specs: [
      "Dual H-bridge up to 2A continuous per channel",
      "Powered from 2S/3S battery pack with common GND",
      "ENA/ENB jumpers removed for variable PWM control",
    ],
    integrationNote: "Automatic safety stop engages immediately upon alert detection.",
  },
  {
    id: "motors",
    meshPrefix: "motor_",
    name: "4× Identical DC Motors",
    model: "Geared 4WD Rover Motors + Tires",
    purpose:
      "Provides balanced four-wheel rover propulsion across left (OUT1/2) and right (OUT3/4) H-bridge channels.",
    interfaceBus: "L298N OUT1–OUT4",
    pins: "Parallel L pair -> OUT1/OUT2 | Parallel R pair -> OUT3/OUT4",
    specs: [
      "4 identical geared DC motors with high-grip rover tires",
      "Dual-channel parallel 4WD skid-steer (LF+LR on OUT1/2, RF+RR on OUT3/4)",
    ],
    integrationNote: "Matches firmware/accident-node/src/main.cpp (ENA=32, IN1=33, IN2=25, IN3=26, IN4=13, ENB=4).",
  },
  {
    id: "push_button",
    meshPrefix: "push_button",
    name: "Manual SOS / Test Push Button",
    model: "Momentary Tactile Switch + 10kΩ Pull-up",
    purpose:
      "Allows an operator to manually trigger a controlled `MANUAL_TEST` SOS alert packet during bench testing or manual distress.",
    interfaceBus: "Digital Input (Active LOW)",
    pins: "GPIO 35 (with external 10kΩ pull-up to 3.3V)",
    specs: [
      "50 ms software debounce + 8s alert cooldown",
      "Tags outgoing LoRa packet with SL_FLAG_IS_TEST",
    ],
    integrationNote: "Events triggered via test button are labeled TEST DATA.",
  },
  {
    id: "buzzer",
    meshPrefix: "buzzer",
    name: "Active Piezo Buzzer",
    model: "3.3V Active Audible Indicator",
    purpose:
      "Provides immediate local acoustic warning on the rover whenever an impact, rollover, or manual test alert fires.",
    interfaceBus: "Digital Output",
    pins: "GPIO 27 -> Buzzer (+)",
    specs: [
      "2.5s pulse on impact/rollover, 1.0s pulse on manual test",
      "Non-blocking millis() state machine",
    ],
    integrationNote: "State reflected in packet flag SL_FLAG_BUZZER_ACTIVE.",
  },
];
