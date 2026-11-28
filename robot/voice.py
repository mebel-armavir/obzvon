"""Голос робота.

Слух: Vosk, распознавание русской речи прямо на компьютере, без интернета.
Речь: голос Windows (SAPI) через pyttsx3, русский голос (Irina или Pavel) есть в русской Windows.
Режим --text: команды печатаются с клавиатуры, ответы выводятся текстом и голосом.
"""
import json
import queue
import threading
import zipfile
import urllib.request
from pathlib import Path

from paths import APP_DIR, RES_DIR

MODELS = APP_DIR / "models"
MODEL_NAME = "vosk-model-small-ru-0.22"
MODEL_URL = f"https://alphacephei.com/vosk/models/{MODEL_NAME}.zip"


def ensure_model():
    """Скачивает модель распознавания речи (около 45 МБ), если её ещё нет."""
    bundled = RES_DIR / "models" / MODEL_NAME
    if bundled.exists():
        return bundled
    path = MODELS / MODEL_NAME
    if path.exists():
        return path
    MODELS.mkdir(exist_ok=True)
    zpath = MODELS / f"{MODEL_NAME}.zip"
    print("Скачиваю модель распознавания русской речи (около 45 МБ)...")
    urllib.request.urlretrieve(MODEL_URL, zpath)
    with zipfile.ZipFile(zpath) as z:
        z.extractall(MODELS)
    zpath.unlink()
    return path


class Mouth:
    """Говорит голосом. Отдельный поток, чтобы речь не мешала работе."""

    def __init__(self, silent=False):
        self.q = queue.Queue()
        self.silent = silent
        threading.Thread(target=self._run, daemon=True).start()

    def _run(self):
        engine = None
        if not self.silent:
            try:
                import pyttsx3
                engine = pyttsx3.init()
                for v in engine.getProperty("voices"):
                    tag = f"{v.id} {v.name}".lower()
                    if "ru" in tag or "irina" in tag or "pavel" in tag or "russian" in tag:
                        engine.setProperty("voice", v.id)
                        break
                engine.setProperty("rate", 175)
            except Exception as ex:
                print(f"(голос недоступен: {ex})")
                engine = None
        while True:
            text = self.q.get()
            if engine:
                try:
                    engine.say(text)
                    engine.runAndWait()
                except Exception:
                    pass
            self.q.task_done()

    def say(self, text):
        print(f"🤖 {text}")
        self.q.put(text)

    def wait(self):
        self.q.join()


class Ears:
    """Слушает микрофон и возвращает распознанные фразы."""

    def __init__(self, text_mode=False):
        self.text_mode = text_mode
        if text_mode:
            return
        import sounddevice as sd
        from vosk import Model, KaldiRecognizer, SetLogLevel
        SetLogLevel(-1)
        self.sd = sd
        self.rec = KaldiRecognizer(Model(str(ensure_model())), 16000)
        self.audio = queue.Queue()

    def phrases(self):
        """Генератор фраз: с микрофона или с клавиатуры."""
        if self.text_mode:
            while True:
                try:
                    line = input("🗣 ")
                except EOFError:
                    return
                if line.strip():
                    yield line.strip()
            return

        def cb(indata, frames, t, status):
            self.audio.put(bytes(indata))

        with self.sd.RawInputStream(samplerate=16000, blocksize=8000, dtype="int16", channels=1, callback=cb):
            print("🎙 Слушаю. Скажи «Робот» и команду.")
            while True:
                data = self.audio.get()
                if self.rec.AcceptWaveform(data):
                    text = json.loads(self.rec.Result()).get("text", "").strip()
                    if text:
                        print(f"🗣 {text}")
                        yield text
