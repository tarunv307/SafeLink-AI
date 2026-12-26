// Optional Future Feature: SafeLink AI Single-Hop LoRa Range Relay
// Deploy ONLY after direct Accident Node -> Gateway communication is verified.
#include <Arduino.h>
#include <SPI.h>
#include <LoRa.h>
#include "safelink_protocol.h"

#define LORA_SCK_PIN   18
#define LORA_MISO_PIN  19
#define LORA_MOSI_PIN  23
#define LORA_SS_PIN     5
#define LORA_RST_PIN   14
#define LORA_DIO0_PIN  26

#define MAX_HOPS 1
#define SEEN_CACHE 24

struct SeenItem {
  char device_id[16];
  uint32_t msg_id;
  bool used;
};

static SeenItem g_seen[SEEN_CACHE];
static size_t g_seenIdx = 0;

bool alreadySeen(const char* dev, uint32_t id) {
  for (size_t i = 0; i < SEEN_CACHE; ++i) {
    if (g_seen[i].used && g_seen[i].msg_id == id && strncmp(g_seen[i].device_id, dev, 16) == 0) {
      return true;
    }
  }
  return false;
}

void markSeen(const char* dev, uint32_t id) {
  strncpy(g_seen[g_seenIdx].device_id, dev, 15);
  g_seen[g_seenIdx].device_id[15] = '\0';
  g_seen[g_seenIdx].msg_id = id;
  g_seen[g_seenIdx].used = true;
  g_seenIdx = (g_seenIdx + 1) % SEEN_CACHE;
}

void setup() {
  Serial.begin(115200);
  memset(g_seen, 0, sizeof(g_seen));
  SPI.begin(LORA_SCK_PIN, LORA_MISO_PIN, LORA_MOSI_PIN, LORA_SS_PIN);
  LoRa.setPins(LORA_SS_PIN, LORA_RST_PIN, LORA_DIO0_PIN);
  if (!LoRa.begin(433E6)) {
    Serial.println("[ERR] Relay RA-02 init failed!");
    while (1) delay(1000);
  }
  LoRa.setSpreadingFactor(7);
  LoRa.setSignalBandwidth(125E3);
  LoRa.setCodingRate4(5);
  LoRa.setSyncWord(0x34);
  Serial.println("[OK] Optional SafeLink Relay ready (MAX_HOPS=1).");
}

void loop() {
  int sz = LoRa.parsePacket();
  if (sz == sizeof(SafeLinkPacket)) {
    SafeLinkPacket pkt;
    LoRa.readBytes((uint8_t*)&pkt, sizeof(pkt));
    if (!safelink_validate_packet(&pkt)) return;
    if (pkt.hop_count >= MAX_HOPS) return;

    char dev[17];
    memcpy(dev, pkt.device_id, 16);
    dev[16] = '\0';
    if (alreadySeen(dev, pkt.msg_id)) return;
    markSeen(dev, pkt.msg_id);

    pkt.hop_count++;
    safelink_finalize_packet(&pkt);
    delay(random(60, 180)); // Random backoff to reduce RF collision
    LoRa.beginPacket();
    LoRa.write((const uint8_t*)&pkt, sizeof(pkt));
    LoRa.endPacket();
    Serial.printf("[RELAY] Forwarded %s #%lu (hop=%u)\n", dev, (unsigned long)pkt.msg_id, pkt.hop_count);
  } else if (sz > 0) {
    while (LoRa.available()) LoRa.read();
  }
}
