// Bench Test 2: NEO-6M GPS Module (UART2: RX2=16 <- GPS TX, TX2=17 -> GPS RX)
#include <TinyGPSPlus.h>

TinyGPSPlus gps;
HardwareSerial GPS_Serial(2);

void setup() {
  Serial.begin(115200);
  GPS_Serial.begin(9600, SERIAL_8N1, 16, 17);
  Serial.println("[OK] NEO-6M UART2 test started (9600 bps). Move near window/sky for fix.");
}

void loop() {
  while (GPS_Serial.available() > 0) {
    gps.encode(GPS_Serial.read());
  }

  static unsigned long lastPrint = 0;
  if (millis() - lastPrint >= 2000) {
    lastPrint = millis();
    if (gps.location.isValid()) {
      Serial.printf("[FIX] Lat=%.6f Lng=%.6f Sats=%u HDOP=%.2f\n",
                    gps.location.lat(), gps.location.lng(),
                    gps.satellites.value(), gps.hdop.hdop());
    } else {
      Serial.printf("[WAIT] CharsRX=%lu Sats=%u (No valid GPS fix yet)\n",
                    gps.charsProcessed(), gps.satellites.value());
    }
  }
}
