// Bench Test 1: MPU6050 6-Axis IMU (I2C: SDA=21, SCL=22)
#include <Wire.h>
#include <Adafruit_MPU6050.h>
#include <Adafruit_Sensor.h>

Adafruit_MPU6050 mpu;

void setup() {
  Serial.begin(115200);
  while (!Serial) delay(10);
  Wire.begin(21, 22);

  if (!mpu.begin(0x68)) {
    Serial.println("[FAIL] MPU6050 not detected at 0x68. Check SDA=21, SCL=22, VCC=3.3V.");
    while (1) delay(1000);
  }
  mpu.setAccelerometerRange(MPU6050_RANGE_16_G);
  mpu.setGyroRange(MPU6050_RANGE_500_DEG);
  mpu.setFilterBandwidth(MPU6050_BAND_21_HZ);
  Serial.println("[OK] MPU6050 initialized.");
}

void loop() {
  sensors_event_t a, g, temp;
  mpu.getEvent(&a, &g, &temp);
  Serial.printf("ACC(m/s2): X=%.2f Y=%.2f Z=%.2f | GYRO(rad/s): X=%.2f Y=%.2f Z=%.2f | T=%.1fC\n",
                a.acceleration.x, a.acceleration.y, a.acceleration.z,
                g.gyro.x, g.gyro.y, g.gyro.z, temp.temperature);
  delay(250);
}
