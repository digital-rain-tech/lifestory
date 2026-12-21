"""Read one JSON array of fictional lines from stdin, write WAV files in a temp folder.
Only used by example-media.ts. The web app does not load Python or a voice model.
"""
from pathlib import Path
import ctypes as C
import json
import sys
import wave

import espeakng_loader as loader

lib = C.CDLL(loader.get_library_path())
rate = lib.espeak_Initialize(2, 0, loader.get_data_path().encode(), 0)
if rate <= 0:
    raise RuntimeError("No speech synthesizer")
samples = bytearray()


@C.CFUNCTYPE(C.c_int, C.c_void_p, C.c_int, C.c_void_p)
def collect(buf, count, events):
    if buf and count:
        samples.extend(C.string_at(buf, 2 * count))
    return 0


lib.espeak_SetSynthCallback(collect)
for index, line in enumerate(json.load(sys.stdin)):
    samples.clear()
    if lib.espeak_SetVoiceByName(("yue+" + line["voice"]).encode()) != 0:
        raise RuntimeError("Missing Cantonese voice")
    lib.espeak_SetParameter(1, 176, 0)
    speech = line["text"].encode("utf-8")
    if lib.espeak_Synth(speech, len(speech) + 1, 0, 1, 0, 1, None, None) != 0:
        raise RuntimeError("Unable to synthesize sample")
    lib.espeak_Synchronize()
    if len(samples) < rate:
        raise RuntimeError("No audio returned")
    with wave.open(str(Path(sys.argv[1]) / f"{index}.wav"), "wb") as out:
        out.setnchannels(1)
        out.setsampwidth(2)
        out.setframerate(rate)
        out.writeframes(samples)
lib.espeak_Terminate()
