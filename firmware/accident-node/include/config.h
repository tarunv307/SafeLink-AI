#ifndef ACCIDENT_NODE_CONFIG_H
#define ACCIDENT_NODE_CONFIG_H

#define DEVICE_ID "SL-NODE-01"

// LoRa RA-02 (SPI VSPI - 3.3V ONLY, antenna must be connected)
#define LORA_SCK_PIN   18
#define LORA_MISO_PIN  19
#define LORA_MOSI_PIN  23
#define LORA_SS_PIN     5
#define LORA_RST_PIN   14
#define LORA_DIO0_PIN  34
#define LORA_FREQ_HZ   433E6
#define LORA_SYNC_WORD 0x34

// MPU6050 (I2C)
#define I2C_SDA_PIN    21
#define I2C_SCL_PIN    22

// NEO-6M GPS (UART2)
#define GPS_RX_PIN     16
#define GPS_TX_PIN     17
#define GPS_BAUD       9600

// L298N Motor Driver
#define MOTOR_ENA_PIN  32
#define MOTOR_IN1_PIN  33
#define MOTOR_IN2_PIN  25
#define MOTOR_IN3_PIN  26
#define MOTOR_IN4_PIN  13
#define MOTOR_ENB_PIN   4

// Push Button (external 10k pull-up to 3.3V) & Active Buzzer
#define BUTTON_PIN     35
#define BUZZER_PIN     27

// Detection & Timing Parameters
#define IMPACT_G_THRESHOLD       2.8f   // Resultant acceleration > 2.8g triggers impact candidate
#define ROLLOVER_Z_DROP_G        0.35f  // |az| < 0.35g & high lateral g indicates severe tilt/rollover
#define GYRO_SPIKE_DPS           220.0f // Angular rate threshold in deg/s
#define ALERT_COOLDOWN_MS        8000UL
#define HEARTBEAT_INTERVAL_MS    15000UL
#define BUTTON_DEBOUNCE_MS       50UL

#endif // ACCIDENT_NODE_CONFIG_H
