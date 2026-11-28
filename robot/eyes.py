"""Глаза робота: веб-камера над планшетом, калибровка и запоминание точек.

Калибровка связывает пиксели камеры с миллиметрами механики (перспективное преобразование
по 4 точкам). После этого достаточно кликнуть мышкой по картинке с камеры, и робот знает,
куда ехать пальцем.
"""
import json
import time
from pathlib import Path

import numpy as np

DATA = Path(__file__).resolve().parent / "data"
DATA.mkdir(exist_ok=True)


class Eyes:
    def __init__(self, cfg, device="ipad", sim=False):
        self.cfg = cfg
        self.sim = sim
        self.device = device
        self.calib_file = DATA / f"calibration_{device}.json"
        self.points_file = DATA / f"points_{device}.json"
        self.H = None          # камера (пиксели) -> механика (мм)
        self.screen = None     # 4 угла экрана в мм: ЛВ, ПВ, ПН, ЛН
        self.points = {}
        self.cap = None
        self._load()

    # ---------- файлы ----------
    def _load(self):
        if self.calib_file.exists():
            d = json.loads(self.calib_file.read_text(encoding="utf-8"))
            self.H = np.array(d["H"]) if d.get("H") else None
            self.screen = d.get("screen")
        if self.points_file.exists():
            self.points = json.loads(self.points_file.read_text(encoding="utf-8"))

    def _save(self):
        self.calib_file.write_text(json.dumps({"H": self.H.tolist() if self.H is not None else None,
                                               "screen": self.screen}, ensure_ascii=False, indent=1), encoding="utf-8")
        self.points_file.write_text(json.dumps(self.points, ensure_ascii=False, indent=1), encoding="utf-8")

    @property
    def ready(self):
        return self.H is not None

    # ---------- камера ----------
    def _open(self):
        if self.cap is None:
            import cv2
            c = self.cfg["camera"]
            self.cap = cv2.VideoCapture(c.get("index", 0), cv2.CAP_DSHOW) if hasattr(cv2, "CAP_DSHOW") else cv2.VideoCapture(c.get("index", 0))
            self.cap.set(cv2.CAP_PROP_FRAME_WIDTH, c.get("width", 1280))
            self.cap.set(cv2.CAP_PROP_FRAME_HEIGHT, c.get("height", 720))
            time.sleep(0.5)
        return self.cap

    def frame(self):
        if self.sim:
            return None
        cap = self._open()
        for _ in range(3):          # выбросить старые кадры из буфера
            cap.read()
        ok, img = cap.read()
        if not ok:
            raise RuntimeError("Камера не отдаёт картинку. Проверь, что она подключена и не занята другой программой.")
        return img

    def click_points(self, title, n, hint):
        """Показывает кадр с камеры и ждёт n кликов мышкой. Возвращает пиксели."""
        import cv2
        img = self.frame()
        pts = []

        def on_mouse(ev, x, y, *_):
            if ev == cv2.EVENT_LBUTTONDOWN and len(pts) < n:
                pts.append((x, y))

        cv2.namedWindow(title)
        cv2.setMouseCallback(title, on_mouse)
        while len(pts) < n:
            show = img.copy()
            for i, p in enumerate(pts):
                cv2.circle(show, p, 8, (0, 200, 0), 2)
                cv2.putText(show, str(i + 1), (p[0] + 10, p[1]), cv2.FONT_HERSHEY_SIMPLEX, 0.8, (0, 200, 0), 2)
            cv2.putText(show, f"{hint} ({len(pts) + 1}/{n}). Esc - otmena", (10, 30), cv2.FONT_HERSHEY_SIMPLEX, 0.7, (0, 0, 255), 2)
            cv2.imshow(title, show)
            if cv2.waitKey(30) == 27:
                cv2.destroyWindow(title)
                return None
        cv2.destroyWindow(title)
        return pts

    # ---------- калибровка ----------
    def calibrate(self, hand, say):
        """Робот по очереди ставит палец в 4 точки, а Денис кликает по кончику стилуса на картинке."""
        import cv2
        w, h = hand.io.area
        m = 30
        targets = [(m, m), (w - m, m), (w - m, h - m), (m, h - m)]
        cam = []
        for i, (x, y) in enumerate(targets):
            hand.move(x, y)
            say(f"Точка {i + 1} из 4. Кликни мышкой по кончику стилуса.")
            p = self.click_points("Kalibrovka", 1, "Klikni po konchiku stilusa")
            if not p:
                say("Калибровка отменена.")
                return False
            cam.append(p[0])
        self.H = cv2.getPerspectiveTransform(np.float32(cam), np.float32(targets))
        say("Теперь кликни по четырём углам экрана планшета: левый верхний, правый верхний, правый нижний, левый нижний.")
        corners = self.click_points("Ekran", 4, "Ugly ekrana: LV, PV, PN, LN")
        if corners:
            self.screen = [self.to_mm(*c) for c in corners]
        self._save()
        hand.home()
        say("Калибровка готова.")
        return True

    def to_mm(self, px, py):
        v = self.H @ np.array([px, py, 1.0])
        return [float(v[0] / v[2]), float(v[1] / v[2])]

    def screen_point(self, fx, fy):
        """Точка экрана по долям ширины и высоты (0..1) -> мм."""
        if not self.screen:
            raise RuntimeError("Экран не откалиброван.")
        tl, tr, br, bl = (np.array(p) for p in self.screen)
        top = tl + (tr - tl) * fx
        bottom = bl + (br - bl) * fx
        return list(top + (bottom - top) * fy)

    # ---------- точки ----------
    def teach(self, name, say):
        if not self.ready:
            say("Сначала нужна калибровка. Скажи: робот, калибровка.")
            return False
        say(f"Кликни мышкой, где находится «{name}».")
        p = self.click_points("Tochka", 1, f"Klikni: {name}")
        if not p:
            say("Отменил.")
            return False
        self.points[name] = self.to_mm(*p[0])
        self._save()
        say(f"Запомнил точку «{name}».")
        return True

    def screen_changed(self, before, after, threshold=6.0):
        """Изменился ли экран между двумя кадрами (средняя разница яркости)."""
        if before is None or after is None:
            return True
        import cv2
        a = cv2.cvtColor(before, cv2.COLOR_BGR2GRAY)
        b = cv2.cvtColor(after, cv2.COLOR_BGR2GRAY)
        return float(np.mean(cv2.absdiff(a, b))) > threshold

    def close(self):
        if self.cap is not None:
            self.cap.release()
