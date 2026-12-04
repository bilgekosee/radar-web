#include <Stepper.h>

const int adimSayisi = 2048;
Stepper motor(adimSayisi, 4, 6, 5, 7);

const int trigPin = 9;
const int echoPin = 10;

const float adimPerDerece = adimSayisi / 360.0;
int simdikiAdim = 0;

float mesafeOlc() {
  digitalWrite(trigPin, LOW);
  delayMicroseconds(2);
  digitalWrite(trigPin, HIGH);
  delayMicroseconds(10);
  digitalWrite(trigPin, LOW);

  long sure = pulseIn(echoPin, HIGH, 30000);
  if (sure == 0) return -1;
  return sure * 0.0343 / 2;
}

void aciyaGit(int aci) {
  int hedefAdim = round(aci * adimPerDerece);
  motor.step(hedefAdim - simdikiAdim);
  simdikiAdim = hedefAdim;
}

void olcVeYaz(int aci) {
  aciyaGit(aci);
  delay(60);
  float mesafe = mesafeOlc();
  Serial.print(aci);
  Serial.print(",");
  Serial.println(mesafe);
}

void setup() {
  pinMode(trigPin, OUTPUT);
  pinMode(echoPin, INPUT);
  Serial.begin(9600);
  motor.setSpeed(12);
}

void loop() {
  for (int aci = 0; aci <= 180; aci += 5) olcVeYaz(aci);
  for (int aci = 180; aci >= 0; aci -= 5) olcVeYaz(aci);
}