#ifndef SAFELINK_PROTOCOL_H
#define SAFELINK_PROTOCOL_H

#include <stdint.h>
#include <stddef.h>
#include <string.h>

#define SAFELINK_MAGIC       0x534C4149UL // "SLAI"
#define SAFELINK_PROTO_VER   1

#define SL_EVT_HEARTBEAT     0
#define SL_EVT_IMPACT_ALERT  1
#define SL_EVT_ROLLOVER      2
#define SL_EVT_MANUAL_TEST   3

#define SL_FLAG_GPS_VALID     (1 << 0)
#define SL_FLAG_IS_TEST       (1 << 1)
#define SL_FLAG_BUZZER_ACTIVE (1 << 2)
#define SL_FLAG_MOTORS_HALTED (1 << 3)

typedef struct __attribute__((packed)) {
  uint32_t magic;
  uint8_t  version;
  uint8_t  event_type;
  uint8_t  flags;
  uint8_t  hop_count;
  char     device_id[16];
  uint32_t msg_id;
  uint32_t uptime_ms;
  int32_t  lat_e7;
  int32_t  lng_e7;
  uint8_t  satellites;
  uint8_t  hdop_x10;
  int16_t  ax_mg;
  int16_t  ay_mg;
  int16_t  az_mg;
  int16_t  gx_dps10;
  int16_t  gy_dps10;
  int16_t  gz_dps10;
  uint16_t crc16;
} SafeLinkPacket;

static inline uint16_t safelink_crc16(const uint8_t* data, size_t len) {
  uint16_t crc = 0xFFFF;
  for (size_t i = 0; i < len; ++i) {
    crc ^= (uint16_t)data[i] << 8;
    for (uint8_t b = 0; b < 8; ++b) {
      crc = (crc & 0x8000) ? (uint16_t)((crc << 1) ^ 0x1021) : (uint16_t)(crc << 1);
    }
  }
  return crc;
}

static inline void safelink_finalize_packet(SafeLinkPacket* pkt) {
  pkt->magic = SAFELINK_MAGIC;
  pkt->version = SAFELINK_PROTO_VER;
  pkt->crc16 = safelink_crc16((const uint8_t*)pkt, sizeof(SafeLinkPacket) - sizeof(uint16_t));
}

static inline bool safelink_validate_packet(const SafeLinkPacket* pkt) {
  if (pkt->magic != SAFELINK_MAGIC || pkt->version != SAFELINK_PROTO_VER) {
    return false;
  }
  uint16_t expected = safelink_crc16((const uint8_t*)pkt, sizeof(SafeLinkPacket) - sizeof(uint16_t));
  return expected == pkt->crc16;
}

static inline const char* safelink_event_name(uint8_t event_type) {
  switch (event_type) {
    case SL_EVT_HEARTBEAT:    return "HEARTBEAT";
    case SL_EVT_IMPACT_ALERT: return "IMPACT_ALERT";
    case SL_EVT_ROLLOVER:     return "ROLLOVER_ALERT";
    case SL_EVT_MANUAL_TEST:  return "MANUAL_TEST";
    default:                  return "UNKNOWN";
  }
}

#endif // SAFELINK_PROTOCOL_H
