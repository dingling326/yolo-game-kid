"""讓辨識全速跑（只有 Windows 需要）。

Windows 會把「不在最前面的程式」當成背景工作，放到省電核心、降低速度。玩遊戲時最前面的是瀏覽器，
辨識服務剛好就是背景程式：實測（Core Ultra 5 115U）每秒只剩 3～8 張，解除之後有 28～30 張。
只影響這個程式自己，不會改電腦的設定；程式關掉就沒了。
"""
import logging
import sys

log = logging.getLogger("server")

PROCESS_POWER_THROTTLING = 4            # SetProcessInformation 的項目編號
EXECUTION_SPEED = 0x1                   # 要控制的是「執行速度」
ABOVE_NORMAL_PRIORITY = 0x8000          # 比一般程式優先一點點


def full_speed():
    """請 Windows 不要限制這個程式的速度。成功回傳 True；不是 Windows 或系統太舊回傳 False（照常可以玩，只是比較慢）"""
    if sys.platform != "win32":
        return False
    import ctypes
    from ctypes import wintypes

    class PowerThrottling(ctypes.Structure):
        _fields_ = [("Version", wintypes.ULONG), ("ControlMask", wintypes.ULONG), ("StateMask", wintypes.ULONG)]

    try:
        k32 = ctypes.WinDLL("kernel32", use_last_error=True)
        k32.GetCurrentProcess.restype = wintypes.HANDLE
        k32.SetProcessInformation.argtypes = [wintypes.HANDLE, ctypes.c_int, ctypes.c_void_p, wintypes.DWORD]
        k32.SetPriorityClass.argtypes = [wintypes.HANDLE, wintypes.DWORD]
        me = k32.GetCurrentProcess()
        state = PowerThrottling(1, EXECUTION_SPEED, 0)      # 由我們控制（ControlMask），而且不要限速（StateMask = 0）
        ok = bool(k32.SetProcessInformation(me, PROCESS_POWER_THROTTLING, ctypes.byref(state), ctypes.sizeof(state)))
        ok = bool(k32.SetPriorityClass(me, ABOVE_NORMAL_PRIORITY)) and ok
    except (OSError, AttributeError):
        ok = False
    if not ok:
        log.warning("沒辦法解除 Windows 的背景限速，辨識可能會比較慢")
    return ok
