// Bench Test 5: Push Button (GPIO 35 with external 10k pull-up) + Buzzer (GPIO 27)
#define BTN_PIN    35
#define BUZZER_PIN 27

void setup() {
  Serial.begin(115200);
  pinMode(BTN_PIN, INPUT);
  pinMode(BUZZER_PIN, OUTPUT);
  digitalWrite(BUZZER_PIN, LOW);
  Serial.println("[OK] Press push button on GPIO 35 to test buzzer on GPIO 27.");
}

void loop() {
  if (digitalRead(BTN_PIN) == LOW) {
    Serial.println("[EVENT] Button pressed -> Buzzer ON");
    digitalWrite(BUZZER_PIN, HIGH);
    delay(200);
    digitalWrite(BUZZER_PIN, LOW);
    delay(300);
  }
  delay(20);
}
