# SafeLink AI — LoRa Communication Protocol Specification

## 1. RF Link Parameters (RA-02 / SX1278)

Both the Accident Node and the LoRa Gateway **must** use matching RF parameters and operate within local 433 MHz ISM band regulations (check regional duty-cycle and TX power limits; never transmit without a 433 MHz antenna connected):

| Parameter | Value | Rationale |
|---|---|---|
| Carrier Frequency | `433.0 MHz` (`433E6`) | Native RA-02 SX1278 band |
| Spreading Factor | `SF7` | Fast airtime (~56 ms for 56-byte frame) with reliable urban range |
| Signal Bandwidth | `125 kHz` (`125E3`) | Standard LoRa narrowband channel |
| Coding Rate | `4/5` (`CR 5`) | Forward error correction |
| Sync Word | `0x34` | Isolates SafeLink AI frames from generic `0x12` traffic |
| TX Power | `17 dBm` (max legal PA_BOOST) | Balanced range and current draw |
| Preamble Length | `8 symbols` | Standard SX1278 preamble |

## 2. Binary Frame Layout (`SafeLinkPacket`, 56 bytes, Little-Endian)

| Offset | Size | Field | Type | Description |
|---:|---:|---|---|---|
| 0 | 4 | `magic` | `uint32_t` | Fixed magic `0x534C4149` (`"SLAI"`) |
| 4 | 1 | `version` | `uint8_t` | Protocol version (`1`) |
| 5 | 1 | `event_type` | `uint8_t` | `0=HEARTBEAT`, `1=IMPACT_ALERT`, `2=ROLLOVER_ALERT`, `3=MANUAL_TEST` |
| 6 | 1 | `flags` | `uint8_t` | Bit 0: `gps_valid`, Bit 1: `is_test`, Bit 2: `buzzer_active`, Bit 3: `motors_halted` |
| 7 | 1 | `hop_count` | `uint8_t` | `0` = direct from node, `1` = forwarded by optional relay |
| 8 | 16 | `device_id` | `char[16]` | Null-padded ASCII device ID (e.g., `SL-NODE-01`) |
| 24 | 4 | `msg_id` | `uint32_t` | Monotonically increasing packet sequence number |
| 28 | 4 | `uptime_ms` | `uint32_t` | Node `millis()` timestamp at packet creation |
| 32 | 4 | `lat_e7` | `int32_t` | Latitude × `10^7` (only valid if `gps_valid == 1`) |
| 36 | 4 | `lng_e7` | `int32_t` | Longitude × `10^7` (only valid if `gps_valid == 1`) |
| 40 | 1 | `satellites` | `uint8_t` | Visible GPS satellite count |
| 41 | 1 | `hdop_x10` | `uint8_t` | GPS HDOP × 10 (clamped 0–255) |
| 42 | 2 | `ax_mg` | `int16_t` | X acceleration in milli-g (`1g = 1000`) |
| 44 | 2 | `ay_mg` | `int16_t` | Y acceleration in milli-g |
| 46 | 2 | `az_mg` | `int16_t` | Z acceleration in milli-g |
| 48 | 2 | `gx_dps10` | `int16_t` | X angular rate in `0.1 deg/s` |
| 50 | 2 | `gy_dps10` | `int16_t` | Y angular rate in `0.1 deg/s` |
| 52 | 2 | `gz_dps10` | `int16_t` | Z angular rate in `0.1 deg/s` |
| 54 | 2 | `crc16` | `uint16_t` | CRC16-CCITT (`poly 0x1021, init 0xFFFF`) over bytes `0..53` |

## 3. Integrity, Replay, and Deduplication Guards

1. **CRC16 Validation:** Any LoRa frame with wrong length, invalid `magic`, or mismatched `crc16` is dropped immediately at the gateway.
2. **Gateway Ring-Buffer Deduplication:** The gateway retains the last 32 `(device_id, msg_id)` tuples in RAM. Re-transmitted or relayed duplicates are ignored without hitting the backend.
3. **Backend Idempotency:** The FastAPI backend rejects or deduplicates repeat `(device_id, msg_id)` submissions and validates server/event timestamps.
