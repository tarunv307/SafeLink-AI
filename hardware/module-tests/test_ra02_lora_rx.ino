// Bench Test 3B: RA-02 LoRa Receiver (433 MHz, Gateway Pinout)
// WARNING: Connect 433 MHz antenna BEFORE powering on!
#include <SPI.h>
#include <LoRa.h>

#define LORA_SCK  18
#define LORA_MISO 19
#define LORA_MOSI 23
#define LORA_SS    5
#define LORA_RST  14
#define LORA_DIO0 26

void setup() {
  Serial.begin(115200);
  SPI.begin(LORA_SCK, LORA_MISO, LORA_MOSI, LORA_SS);
  LoRa.setPins(LORA_SS, LORA_RST, LORA_DIO0);

  if (!LoRa.begin(433E6)) {
    Serial.println("[FAIL] RA-02 LoRa RX init failed. Check 3.3V & SPI wiring.");
    while (1) delay(1000);
  }
  LoRa.setSpreadingFactor(7);
  LoRa.setSignalBandwidth(125E3);
  LoRa.setCodingRate4(5);
  LoRa.setSyncWord(0x34);
  Serial.println("[OK] RA-02 LoRa RX listening at 433 MHz...");
}

void loop() {
  int packetSize = LoRa.parsePacket();
  if (packetSize) {
    String payload;
    while (LoRa.available()) payload += (char)LoRa.read();
    Serial.printf("[RX] \"%s\" | RSSI=%d dBm | SNR=%.2f dB\n",
                  payload.c_str(), LoRa.packetRssi(), LoRa.packetSnr());
  }
}
