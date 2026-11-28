// Палец робота: сервопривод SG90 на Arduino Nano.
// Подключение: оранжевый провод сервы -> D9, красный -> 5V, коричневый -> GND.
// Команда по USB (9600 бод): "A<угол>\n", например "A100".

#include <Servo.h>

Servo finger;
String line;

void setup() {
  Serial.begin(9600);
  finger.attach(9);
  finger.write(60);  // палец поднят
}

void loop() {
  while (Serial.available()) {
    char c = Serial.read();
    if (c == '\n') {
      if (line.startsWith("A")) {
        int angle = constrain(line.substring(1).toInt(), 0, 180);
        finger.write(angle);
        Serial.println("ok");
      }
      line = "";
    } else if (c != '\r') {
      line += c;
    }
  }
}
