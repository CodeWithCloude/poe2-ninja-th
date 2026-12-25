"""อ่านตัวหนังสือจากภาพด้วย OCR ที่มากับ Windows (ไม่ส่งภาพออกไปไหน) อ่านได้เฉพาะภาษาที่เครื่องลงไว้ ปกติคืออังกฤษ"""
import threading

from PIL import Image

_lock = threading.Lock()
_api = None


def _setup():
    from pythonnet import load
    load("netfx")
    import clr
    clr.AddReference("System.Runtime.WindowsRuntime")
    import System
    from System import Array, Byte, Object, Type
    from System.Runtime.InteropServices.WindowsRuntime import WindowsRuntimeBufferExtensions

    def ty(n):
        return Type.GetType(n + ", Windows.Foundation, ContentType=WindowsRuntime", True)
    engine, bitmap = ty("Windows.Media.Ocr.OcrEngine"), ty("Windows.Graphics.Imaging.SoftwareBitmap")
    eng = engine.GetMethod("TryCreateFromUserProfileLanguages").Invoke(None, None)
    if eng is None:
        raise OSError("no OCR language installed")
    bgra = System.Enum.Parse(ty("Windows.Graphics.Imaging.BitmapPixelFormat"), "Bgra8")
    make = next(m for m in bitmap.GetMethods() if m.Name == "CreateCopyFromBuffer" and len(m.GetParameters()) == 4)
    ext = clr.GetClrType(System.WindowsRuntimeSystemExtensions)
    wait = next(m for m in ext.GetMethods() if m.Name == "AsTask" and m.IsGenericMethod and len(m.GetParameters()) == 1
                and m.GetParameters()[0].ParameterType.Name == "IAsyncOperation`1").MakeGenericMethod(Array[Type]([ty("Windows.Media.Ocr.OcrResult")]))

    def run(im):
        r, g, b, a = im.convert("RGBA").split()
        buf = WindowsRuntimeBufferExtensions.AsBuffer(Array[Byte](Image.merge("RGBA", (b, g, r, a)).tobytes()))
        bmp = make.Invoke(None, Array[Object]([buf, bgra, System.Int32(im.width), System.Int32(im.height)]))
        task = wait.Invoke(None, Array[Object]([engine.GetMethod("RecognizeAsync").Invoke(eng, Array[Object]([bmp]))]))
        task.Wait()
        return [(str(line.Text), [w.BoundingRect for w in line.Words]) for line in task.Result.Lines]
    return run


def read(img, zoom=2):
    """-> [{"t": ข้อความ, "x","y","w","h"}] พิกัดของภาพเดิม"""
    global _api
    zoom = min(zoom, 4000 / max(img.size))
    with _lock:
        if _api is None:
            _api = _setup()
        rows = _api(img.resize((max(48, round(img.width * zoom)), max(48, round(img.height * zoom))), Image.LANCZOS))
    out = []
    for text, r in rows:
        x, y = min(b.X for b in r), min(b.Y for b in r)
        w, h = max(b.X + b.Width for b in r) - x, max(b.Y + b.Height for b in r) - y
        out.append({"t": text, "x": round(x / zoom), "y": round(y / zoom), "w": round(w / zoom), "h": round(h / zoom)})
    return out
