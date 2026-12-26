// Bench Test 4: L298N + 4 DC Motors (ELEVATE ROVER WHEELS OFF BENCH FIRST!)
#define ENA 32
#define IN1 33
#define IN2 25
#define IN3 26
#define IN4 13
#define ENB  4

void stopMotors() {
  digitalWrite(IN1, LOW); digitalWrite(IN2, LOW);
  digitalWrite(IN3, LOW); digitalWrite(IN4, LOW);
  analogWrite(ENA, 0);    analogWrite(ENB, 0);
}

void setup() {
  Serial.begin(115200);
  pinMode(ENA, OUTPUT); pinMode(IN1, OUTPUT); pinMode(IN2, OUTPUT);
  pinMode(IN3, OUTPUT); pinMode(IN4, OUTPUT); pinMode(ENB, OUTPUT);
  stopMotors();
  Serial.println("[OK] L298N motor test ready. Starting in 2s...");
  delay(2000);
}

void loop() {
  Serial.println("[TEST] Forward 60% PWM (2s)");
  digitalWrite(IN1, HIGH); digitalWrite(IN2, LOW);
  digitalWrite(IN3, HIGH); digitalWrite(IN4, LOW);
  analogWrite(ENA, 155);   analogWrite(ENB, 155);
  delay(2000);

  Serial.println("[TEST] Stop (1.5s)");
  stopMotors();
  delay(1500);

  Serial.println("[TEST] Reverse 60% PWM (2s)");
  digitalWrite(IN1, LOW);  digitalWrite(IN2, HIGH);
  digitalWrite(IN3, LOW);  digitalWrite(IN4, HIGH);
  analogWrite(ENA, 155);   analogWrite(ENB, 155);
  delay(2000);

  Serial.println("[TEST] Stop (3s)");
  stopMotors();
  delay(3000);
}
