#include <Arduino.h>
#include <SPI.h>
#include <WiFi.h>
#include <HTTPClient.h>
#include <WiFiClientSecure.h>
#include <LoRa.h>
#include <ArduinoJson.h>

#include "config.h"
#include "safelink_protocol.h"

#if __has_include("secrets.h")
#include "secrets.h"
#else
#include "secrets.h.example"
#endif

struct DedupEntry {
  char device_id[16];
  uint32_t msg_id;
  bool used;
};

struct QueuedPayload {
  String endpoint;
  String jsonBody;
  uint8_t attempts;
  unsigned long nextRetryMs;
  bool occupied;
};

static DedupEntry g_dedupCache[DEDUP_CACHE_SIZE];
static size_t g_dedupHead = 0;
static QueuedPayload g_retryQueue[RETRY_QUEUE_SIZE];
static unsigned long g_lastWifiAttemptMs = 0;

bool isDuplicatePacket(const char* deviceId, uint32_t msgId) {
  for (size_t i = 0; i < DEDUP_CACHE_SIZE; ++i) {
    if (g_dedupCache[i].used &&
        g_dedupCache[i].msg_id == msgId &&
        strncmp(g_dedupCache[i].device_id, deviceId, 16) == 0) {
      return true;
    }
  }
  return false;
}

void recordPacketSeen(const char* deviceId, uint32_t msgId) {
  strncpy(g_dedupCache[g_dedupHead].device_id, deviceId, 15);
  g_dedupCache[g_dedupHead].device_id[15] = '\0';
  g_dedupCache[g_dedupHead].msg_id = msgId;
  g_dedupCache[g_dedupHead].used = true;
  g_dedupHead = (g_dedupHead + 1) % DEDUP_CACHE_SIZE;
}

void ensureWifiConnected() {
  if (WiFi.status() == WL_CONNECTED) return;
  unsigned long now = millis();
  if (now - g_lastWifiAttemptMs < 10000UL) return;
  g_lastWifiAttemptMs = now;
  Serial.printf("[WIFI] Connecting to %s...\n", WIFI_SSID);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
}

bool postJsonToBackend(const String& endpoint, const String& jsonBody) {
  if (WiFi.status() != WL_CONNECTED) return false;

  String fullUrl = String(BACKEND_BASE_URL) + endpoint;
  HTTPClient http;

  bool started = false;
  WiFiClientSecure secureClient;
  if (fullUrl.startsWith("https://")) {
    // For production deployments, embed your root CA certificate with secureClient.setCACert(...)
    secureClient.setInsecure();
    started = http.begin(secureClient, fullUrl);
  } else {
    started = http.begin(fullUrl);
  }
  if (!started) return false;

  http.setTimeout(5000);
  http.addHeader("Content-Type", "application/json");
  http.addHeader("X-Device-Key", DEVICE_API_KEY);

  int statusCode = http.POST(jsonBody);
  String resp = http.getString();
  http.end();

  if (statusCode >= 200 && statusCode < 300) {
    Serial.printf("[HTTP %d] %s forwarded OK\n", statusCode, endpoint.c_str());
    return true;
  }
  Serial.printf("[HTTP ERR %d] %s -> %s\n", statusCode, endpoint.c_str(), resp.c_str());
  return false;
}

void enqueueRetry(const String& endpoint, const String& jsonBody) {
  for (size_t i = 0; i < RETRY_QUEUE_SIZE; ++i) {
    if (!g_retryQueue[i].occupied) {
      g_retryQueue[i].endpoint = endpoint;
      g_retryQueue[i].jsonBody = jsonBody;
      g_retryQueue[i].attempts = 1;
      g_retryQueue[i].nextRetryMs = millis() + 2000UL;
      g_retryQueue[i].occupied = true;
      return;
    }
  }
  Serial.println("[WARN] Retry queue full; oldest alert dropped.");
}

void processRetryQueue() {
  unsigned long now = millis();
  for (size_t i = 0; i < RETRY_QUEUE_SIZE; ++i) {
    if (g_retryQueue[i].occupied && now >= g_retryQueue[i].nextRetryMs) {
      if (postJsonToBackend(g_retryQueue[i].endpoint, g_retryQueue[i].jsonBody)) {
        g_retryQueue[i].occupied = false;
      } else {
        g_retryQueue[i].attempts++;
        if (g_retryQueue[i].attempts > MAX_HTTP_RETRIES) {
          Serial.println("[ERR] Max HTTP retries exceeded; dropping queued packet.");
          g_retryQueue[i].occupied = false;
        } else {
          g_retryQueue[i].nextRetryMs = now + (2000UL << g_retryQueue[i].attempts);
        }
      }
    }
  }
}

void handleReceivedPacket(const SafeLinkPacket& pkt, int rssi, float snr) {
  char devId[17];
  memcpy(devId, pkt.device_id, 16);
  devId[16] = '\0';

  if (isDuplicatePacket(devId, pkt.msg_id)) {
    Serial.printf("[DEDUP] Duplicate packet ignored: %s #%lu\n", devId, (unsigned long)pkt.msg_id);
    return;
  }
  recordPacketSeen(devId, pkt.msg_id);

  bool gpsValid = (pkt.flags & SL_FLAG_GPS_VALID) != 0;
  bool isTest = (pkt.flags & SL_FLAG_IS_TEST) != 0;

  JsonDocument doc;
  doc["device_id"] = devId;
  doc["gateway_id"] = GATEWAY_ID;
  doc["msg_id"] = pkt.msg_id;
  doc["uptime_ms"] = pkt.uptime_ms;
  doc["data_origin"] = isTest ? "TEST" : "LIVE";
  doc["hop_count"] = pkt.hop_count;

  JsonObject lora = doc["lora"].to<JsonObject>();
  lora["rssi_dbm"] = rssi;
  lora["snr_db"] = snr;
  lora["frequency_mhz"] = 433.0;

  JsonObject accel = doc["acceleration"].to<JsonObject>();
  accel["x"] = pkt.ax_mg / 1000.0;
  accel["y"] = pkt.ay_mg / 1000.0;
  accel["z"] = pkt.az_mg / 1000.0;

  JsonObject gyro = doc["gyroscope"].to<JsonObject>();
  gyro["x"] = pkt.gx_dps10 / 10.0;
  gyro["y"] = pkt.gy_dps10 / 10.0;
  gyro["z"] = pkt.gz_dps10 / 10.0;

  JsonObject gpsObj = doc["gps"].to<JsonObject>();
  gpsObj["valid"] = gpsValid;
  if (gpsValid) {
    gpsObj["latitude"] = pkt.lat_e7 / 1e7;
    gpsObj["longitude"] = pkt.lng_e7 / 1e7;
    gpsObj["satellites"] = pkt.satellites;
    gpsObj["hdop"] = pkt.hdop_x10 / 10.0;
  }

  doc["hardware_status"]["mpu6050"] = "CONNECTED";
  doc["hardware_status"]["neo6m"] = gpsValid ? "FIX_ACQUIRED" : "SEARCHING";
  doc["hardware_status"]["ra02"] = "CONNECTED";
  doc["hardware_status"]["buzzer_active"] = (pkt.flags & SL_FLAG_BUZZER_ACTIVE) != 0;
  doc["hardware_status"]["motors_halted"] = (pkt.flags & SL_FLAG_MOTORS_HALTED) != 0;

  String endpoint = "/api/v1/telemetry";
  if (pkt.event_type != SL_EVT_HEARTBEAT) {
    doc["event_type"] = safelink_event_name(pkt.event_type);
    endpoint = "/api/v1/events";
  }

  String body;
  serializeJson(doc, body);

  if (!postJsonToBackend(endpoint, body)) {
    enqueueRetry(endpoint, body);
  }
}

void setup() {
  Serial.begin(115200);
  pinMode(STATUS_LED_PIN, OUTPUT);
  digitalWrite(STATUS_LED_PIN, LOW);

  memset(g_dedupCache, 0, sizeof(g_dedupCache));
  memset(g_retryQueue, 0, sizeof(g_retryQueue));

  WiFi.mode(WIFI_STA);
  ensureWifiConnected();

  SPI.begin(LORA_SCK_PIN, LORA_MISO_PIN, LORA_MOSI_PIN, LORA_SS_PIN);
  LoRa.setPins(LORA_SS_PIN, LORA_RST_PIN, LORA_DIO0_PIN);
  if (!LoRa.begin(LORA_FREQ_HZ)) {
    Serial.println("[ERR] Gateway RA-02 LoRa init failed!");
    while (1) delay(1000);
  }
  LoRa.setSpreadingFactor(7);
  LoRa.setSignalBandwidth(125E3);
  LoRa.setCodingRate4(5);
  LoRa.setSyncWord(LORA_SYNC_WORD);
  Serial.println("[OK] SafeLink AI LoRa Gateway listening at 433 MHz.");
}

void loop() {
  ensureWifiConnected();
  digitalWrite(STATUS_LED_PIN, WiFi.status() == WL_CONNECTED ? HIGH : LOW);

  int packetSize = LoRa.parsePacket();
  if (packetSize == sizeof(SafeLinkPacket)) {
    SafeLinkPacket pkt;
    LoRa.readBytes((uint8_t*)&pkt, sizeof(pkt));
    int rssi = LoRa.packetRssi();
    float snr = LoRa.packetSnr();

    if (safelink_validate_packet(&pkt)) {
      Serial.printf("[RX OK] len=%d rssi=%d snr=%.2f type=%s\n",
                    packetSize, rssi, snr, safelink_event_name(pkt.event_type));
      handleReceivedPacket(pkt, rssi, snr);
    } else {
      Serial.println("[RX DROP] CRC16 or magic validation failed.");
    }
  } else if (packetSize > 0) {
    while (LoRa.available()) LoRa.read();
    Serial.printf("[RX DROP] Unexpected packet size %d (expected %u)\n",
                  packetSize, (unsigned)sizeof(SafeLinkPacket));
  }

  processRetryQueue();
  delay(10);
}
