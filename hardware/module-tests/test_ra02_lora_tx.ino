// Bench Test 3A: RA-02 LoRa Transmitter (433 MHz)
// WARNING: Connect 433 MHz antenna BEFORE powering on!
#include <SPI.h>
#include <LoRa.h>

#define LORA_SCK  18
#define LORA_MISO 19
#define LORA_MOSI 23
#define LORA_SS    5
#define LORA_RST  14
#define LORA_DIO0 34

uint32_t counter = 0;

void setup() {
  Serial.begin(115200);
  SPI.begin(LORA_SCK, LORA_MISO, LORA_MOSI, LORA_SS);
  LoRa.setPins(LORA_SS, LORA_RST, LORA_DIO0);

  if (!LoRa.begin(433E6)) {
    Serial.println("[FAIL] RA-02 LoRa TX init failed. Check 3.3V & SPI wiring.");
    while (1) delay(1000);
  }
  LoRa.setSpreadingFactor(7);
  LoRa.setSignalBandwidth(125E3);
  LoRa.setCodingRate4(5);
  LoRa.setSyncWord(0x34);
  Serial.println("[OK] RA-02 LoRa TX initialized at 433 MHz.");
}

void loop() {
  counter++;
  Serial.printf("[TX] Sending PING #%lu\n", (unsigned long)counter);
  LoRa.beginPacket();
  LoRa.printf("SAFELINK_PING:%lu", (unsigned long)counter);
  LoRa.endPacket();
  delay(2000);
}
