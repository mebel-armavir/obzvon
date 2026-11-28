"""Руки робота: механика XY (плата GRBL) и палец-стилус (сервопривод).

Три режима:
  * настоящая плата GRBL по USB (лазерный гравер или 3D-принтер с прошивкой GRBL);
  * палец на отдельной Arduino Nano с сервоприводом (скетч в arduino/finger) или через команды GRBL;
  * симуляция (--sim): ничего не подключено, действия только пишутся в консоль.
"""
import time


def find_port(hint="auto", exclude=()):
    """Ищет COM-порт платы. hint: 'auto' или конкретный порт, например 'COM3'."""
    if hint and hint != "auto":
        return hint
    from serial.tools import list_ports
    for p in list_ports.comports():
        if p.device in exclude:
            continue
        desc = f"{p.description} {p.manufacturer or ''}".lower()
        if any(k in desc for k in ("ch340", "arduino", "usb-serial", "cp210", "usb serial", "ftdi")):
            return p.device
    return None


class SimHand:
    """Симуляция: печатает действия вместо движения."""

    def __init__(self, area):
        self.area = area
        self.x = self.y = 0.0

    def move(self, x, y, speed=None):
        self.x, self.y = x, y
        print(f"  [рука] еду в X={x:.1f} Y={y:.1f} мм")

    def finger(self, down):
        print(f"  [палец] {'вниз' if down else 'вверх'}")

    def home(self):
        self.move(0, 0)

    def close(self):
        pass


class GrblHand:
    """Плата GRBL: отправляет G-код и ждёт подтверждения 'ok'."""

    def __init__(self, cfg_hand, cfg_finger):
        import serial
        self.cfg = cfg_hand
        self.fcfg = cfg_finger
        self.area = cfg_hand["work_area_mm"]
        port = find_port(cfg_hand.get("port", "auto"))
        if not port:
            raise RuntimeError("Не нашёл плату робота. Проверь USB-кабель и драйвер CH340.")
        self.ser = serial.Serial(port, cfg_hand.get("baud", 115200), timeout=2)
        print(f"  [рука] плата на {port}")
        self.ser.write(b"\r\n\r\n")
        time.sleep(2)
        self.ser.reset_input_buffer()
        self.cmd("$X")          # снять блокировку после включения
        self.cmd("G21 G90")     # миллиметры, абсолютные координаты
        if cfg_hand.get("homing"):
            self.cmd("$H", timeout=60)

        self.finger_ser = None
        if cfg_finger.get("type") == "arduino":
            fport = find_port(cfg_finger.get("port", "auto"), exclude=(port,))
            if not fport:
                raise RuntimeError("Не нашёл Arduino с пальцем. Подключи её вторым USB-кабелем.")
            self.finger_ser = serial.Serial(fport, 9600, timeout=2)
            time.sleep(2)
            print(f"  [палец] Arduino на {fport}")
        self.finger(False)

    def cmd(self, line, timeout=30):
        self.ser.write((line + "\n").encode())
        end = time.time() + timeout
        while time.time() < end:
            resp = self.ser.readline().decode(errors="ignore").strip()
            if resp == "ok":
                return
            if resp.startswith("error") or resp.startswith("ALARM"):
                raise RuntimeError(f"Плата ответила: {resp} на команду {line}")
        raise RuntimeError(f"Плата не ответила на {line}")

    def move(self, x, y, speed=None):
        w, h = self.area
        x, y = max(0, min(w, x)), max(0, min(h, y))
        f = speed or self.cfg.get("speed_mm_min", 6000)
        self.cmd(f"G1 X{x:.2f} Y{y:.2f} F{f}")
        self.cmd("G4 P0")  # дождаться окончания движения

    def finger(self, down):
        f = self.fcfg
        if f.get("type") == "arduino":
            angle = f["angle_down"] if down else f["angle_up"]
            self.finger_ser.write(f"A{angle}\n".encode())
            time.sleep(0.15)
        else:
            self.cmd(f["grbl_down"] if down else f["grbl_up"])
            self.cmd("G4 P0.15")

    def home(self):
        self.finger(False)
        self.move(0, 0)

    def close(self):
        try:
            self.finger(False)
        finally:
            self.ser.close()
            if self.finger_ser:
                self.finger_ser.close()


class Hand:
    """Высокоуровневые действия: нажать, долго нажать, свайп."""

    def __init__(self, cfg, sim=False):
        self.press_ms = cfg["finger"].get("press_ms", 120)
        self.io = SimHand(cfg["hand"]["work_area_mm"]) if sim else GrblHand(cfg["hand"], cfg["finger"])

    def tap(self, x, y, hold_ms=None):
        self.io.finger(False)
        self.io.move(x, y)
        self.io.finger(True)
        time.sleep((hold_ms or self.press_ms) / 1000)
        self.io.finger(False)

    def long_press(self, x, y):
        self.tap(x, y, hold_ms=900)

    def swipe(self, x1, y1, x2, y2, speed=2500):
        self.io.finger(False)
        self.io.move(x1, y1)
        self.io.finger(True)
        self.io.move(x2, y2, speed=speed)
        self.io.finger(False)

    def move(self, x, y):
        self.io.finger(False)
        self.io.move(x, y)

    def home(self):
        self.io.home()

    def close(self):
        self.io.close()
