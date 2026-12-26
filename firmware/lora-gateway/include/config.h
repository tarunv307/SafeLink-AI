#ifndef LORA_GATEWAY_CONFIG_H
#define LORA_GATEWAY_CONFIG_H

#define GATEWAY_ID "SL-GW-01"

// LoRa RA-02 (SPI VSPI - 3.3V ONLY, antenna must be connected)
#define LORA_SCK_PIN   18
#define LORA_MISO_PIN  19
#define LORA_MOSI_PIN  23
#define LORA_SS_PIN     5
#define LORA_RST_PIN   14
#define LORA_DIO0_PIN  26
#define LORA_FREQ_HZ   433E6
#define LORA_SYNC_WORD 0x34

#define STATUS_LED_PIN 2

// Deduplication ring buffer & retry queue sizes
#define DEDUP_CACHE_SIZE 32
#define RETRY_QUEUE_SIZE 8
#define MAX_HTTP_RETRIES 3

#endif // LORA_GATEWAY_CONFIG_H
