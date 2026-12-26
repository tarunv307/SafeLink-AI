#include <Arduino.h>
#include <Wire.h>
#include <SPI.h>
#include <math.h>
#include <Adafruit_MPU6050.h>
#include <Adafruit_Sensor.h>
#include <TinyGPSPlus.h>
#include <LoRa.h>

#include "config.h"
#include "safelink_protocol.h"

Adafruit_MPU6050 mpu;
TinyGPSPlus gps;
HardwareSerial GPS_Serial(2);

static uint32_t g_msgCounter = 0;
static unsigned long g_lastHeartbeatMs = 0;
static unsigned long g_lastAlertMs = 0;
static unsigned long g_buzzerUntilMs = 0;
static bool g_motorsHalted = false;
static bool g_mpuReady = false;
static bool g_loraReady = false;

static bool g_lastBtnReading = HIGH;
static unsigned long g_btnDebounceMs = 0;

void haltMotors() {
  digitalWrite(MOTOR_IN1_PIN, LOW);
  digitalWrite(MOTOR_IN2_PIN, LOW);
  digitalWrite(MOTOR_IN3_PIN, LOW);
  digitalWrite(MOTOR_IN4_PIN, LOW);
  analogWrite(MOTOR_ENA_PIN, 0);
  analogWrite(MOTOR_ENB_PIN, 0);
  g_motorsHalted = true;
}

void triggerBuzzer(unsigned long durationMs) {
  g_buzzerUntilMs = millis() + durationMs;
  digitalWrite(BUZZER_PIN, HIGH);
}

void updateBuzzer() {
  if (g_buzzerUntilMs > 0 && millis() >= g_buzzerUntilMs) {
    digitalWrite(BUZZER_PIN, LOW);
    g_buzzerUntilMs = 0;
  }
}

void transmitPacket(uint8_t eventType, bool isTest,
                    float axG, float ayG, float azG,
                    float gxDps, float gyDps, float gzDps) {
  if (!g_loraReady) {
    Serial.println("[WARN] LoRa not initialized; packet skipped.");
    return;
  }

  SafeLinkPacket pkt;
  memset(&pkt, 0, sizeof(pkt));
  strncpy(pkt.device_id, DEVICE_ID, sizeof(pkt.device_id) - 1);

  pkt.event_type = eventType;
  pkt.hop_count = 0;
  pkt.msg_id = ++g_msgCounter;
  pkt.uptime_ms = millis();

  uint8_t flags = 0;
  bool gpsValid = gps.location.isValid() && gps.location.age() < 10000;
  if (gpsValid) {
    flags |= SL_FLAG_GPS_VALID;
    pkt.lat_e7 = (int32_t)llround(gps.location.lat() * 1e7);
    pkt.lng_e7 = (int32_t)llround(gps.location.lng() * 1e7);
    pkt.satellites = (uint8_t)min((unsigned long)gps.satellites.value(), 255UL);
    double hdop = gps.hdop.isValid() ? gps.hdop.hdop() : 25.5;
    pkt.hdop_x10 = (uint8_t)min((long)lround(hdop * 10.0), 255L);
  }
  if (isTest) flags |= SL_FLAG_IS_TEST;
  if (g_buzzerUntilMs > millis()) flags |= SL_FLAG_BUZZER_ACTIVE;
  if (g_motorsHalted) flags |= SL_FLAG_MOTORS_HALTED;
  pkt.flags = flags;

  pkt.ax_mg = (int16_t)constrain((long)lround(axG * 1000.0f), -32000L, 32000L);
  pkt.ay_mg = (int16_t)constrain((long)lround(ayG * 1000.0f), -32000L, 32000L);
  pkt.az_mg = (int16_t)constrain((long)lround(azG * 1000.0f), -32000L, 32000L);
  pkt.gx_dps10 = (int16_t)constrain((long)lround(gxDps * 10.0f), -32000L, 32000L);
  pkt.gy_dps10 = (int16_t)constrain((long)lround(gyDps * 10.0f), -32000L, 32000L);
  pkt.gz_dps10 = (int16_t)constrain((long)lround(gzDps * 10.0f), -32000L, 32000L);

  safelink_finalize_packet(&pkt);

  // Transmit twice on critical alerts for higher delivery reliability
  int repeats = (eventType == SL_EVT_HEARTBEAT) ? 1 : 2;
  for (int i = 0; i < repeats; ++i) {
    LoRa.beginPacket();
    LoRa.write((const uint8_t*)&pkt, sizeof(pkt));
    LoRa.endPacket();
    if (i + 1 < repeats) delay(120);
  }

  Serial.printf("[LORA TX] id=%lu type=%s gps=%s lat=%.6f lng=%.6f\n",
                (unsigned long)pkt.msg_id,
                safelink_event_name(eventType),
                gpsValid ? "VALID" : "INVALID",
                gpsValid ? gps.location.lat() : 0.0,
                gpsValid ? gps.location.lng() : 0.0);
}

void setup() {
  Serial.begin(115200);
  delay(200);
  Serial.println("\n=== SafeLink AI: Accident Node Boot ===");

  pinMode(MOTOR_ENA_PIN, OUTPUT);
  pinMode(MOTOR_IN1_PIN, OUTPUT);
  pinMode(MOTOR_IN2_PIN, OUTPUT);
  pinMode(MOTOR_IN3_PIN, OUTPUT);
  pinMode(MOTOR_IN4_PIN, OUTPUT);
  pinMode(MOTOR_ENB_PIN, OUTPUT);
  haltMotors();
  g_motorsHalted = false; // Ready state until an alert triggers

  pinMode(BUTTON_PIN, INPUT);
  pinMode(BUZZER_PIN, OUTPUT);
  digitalWrite(BUZZER_PIN, LOW);

  // GPS UART2
  GPS_Serial.begin(GPS_BAUD, SERIAL_8N1, GPS_RX_PIN, GPS_TX_PIN);

  // MPU6050 I2C
  Wire.begin(I2C_SDA_PIN, I2C_SCL_PIN);
  if (mpu.begin(0x68)) {
    mpu.setAccelerometerRange(MPU6050_RANGE_16_G);
    mpu.setGyroRange(MPU6050_RANGE_500_DEG);
    mpu.setFilterBandwidth(MPU6050_BAND_21_HZ);
    g_mpuReady = true;
    Serial.println("[OK] MPU6050 ready.");
  } else {
    Serial.println("[ERR] MPU6050 not found!");
  }

  // RA-02 LoRa SPI
  SPI.begin(LORA_SCK_PIN, LORA_MISO_PIN, LORA_MOSI_PIN, LORA_SS_PIN);
  LoRa.setPins(LORA_SS_PIN, LORA_RST_PIN, LORA_DIO0_PIN);
  if (LoRa.begin(LORA_FREQ_HZ)) {
    LoRa.setSpreadingFactor(7);
    LoRa.setSignalBandwidth(125E3);
    LoRa.setCodingRate4(5);
    LoRa.setSyncWord(LORA_SYNC_WORD);
    LoRa.setTxPower(17);
    g_loraReady = true;
    Serial.println("[OK] RA-02 LoRa ready at 433 MHz.");
  } else {
    Serial.println("[ERR] RA-02 LoRa init failed!");
  }
}

void loop() {
  unsigned long now = millis();
  updateBuzzer();

  while (GPS_Serial.available() > 0) {
    gps.encode(GPS_Serial.read());
  }

  float axG = 0.0f, ayG = 0.0f, azG = 1.0f;
  float gxDps = 0.0f, gyDps = 0.0f, gzDps = 0.0f;

  if (g_mpuReady) {
    sensors_event_t a, g, temp;
    mpu.getEvent(&a, &g, &temp);
    const float G_CONST = 9.80665f;
    const float RAD_TO_DEG_F = 57.2957795f;
    axG = a.acceleration.x / G_CONST;
    ayG = a.acceleration.y / G_CONST;
    azG = a.acceleration.z / G_CONST;
    gxDps = g.gyro.x * RAD_TO_DEG_F;
    gyDps = g.gyro.y * RAD_TO_DEG_F;
    gzDps = g.gyro.z * RAD_TO_DEG_F;

    float accelMag = sqrtf(axG * axG + ayG * ayG + azG * azG);
    float gyroMag = sqrtf(gxDps * gxDps + gyDps * gyDps + gzDps * gzDps);

    bool impactDetected = (accelMag >= IMPACT_G_THRESHOLD);
    bool rolloverDetected = (fabsf(azG) < ROLLOVER_Z_DROP_G && gyroMag >= GYRO_SPIKE_DPS);

    if ((impactDetected || rolloverDetected) && (now - g_lastAlertMs >= ALERT_COOLDOWN_MS)) {
      g_lastAlertMs = now;
      haltMotors();
      triggerBuzzer(2500);
      uint8_t evt = rolloverDetected ? SL_EVT_ROLLOVER : SL_EVT_IMPACT_ALERT;
      Serial.printf("[ALERT] %s | |a|=%.2fg |w|=%.1fdps\n",
                    safelink_event_name(evt), accelMag, gyroMag);
      transmitPacket(evt, false, axG, ayG, azG, gxDps, gyDps, gzDps);
    }
  }

  // Manual SOS / Controlled Test Push Button (Active LOW)
  bool btnReading = digitalRead(BUTTON_PIN);
  if (btnReading != g_lastBtnReading) {
    g_btnDebounceMs = now;
    g_lastBtnReading = btnReading;
  }
  if (btnReading == LOW && (now - g_btnDebounceMs > BUTTON_DEBOUNCE_MS) &&
      (now - g_lastAlertMs >= ALERT_COOLDOWN_MS)) {
    g_lastAlertMs = now;
    haltMotors();
    triggerBuzzer(1000);
    Serial.println("[TEST] Manual SOS/Test button triggered.");
    transmitPacket(SL_EVT_MANUAL_TEST, true, axG, ayG, azG, gxDps, gyDps, gzDps);
  }

  // Periodic Heartbeat Telemetry
  if (now - g_lastHeartbeatMs >= HEARTBEAT_INTERVAL_MS) {
    g_lastHeartbeatMs = now;
    transmitPacket(SL_EVT_HEARTBEAT, false, axG, ayG, azG, gxDps, gyDps, gzDps);
  }

  delay(20);
}
