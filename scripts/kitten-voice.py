#!/usr/bin/env python3
"""Extract one voice pack from Kitten TTS voices_en.npz as raw float32.

Usage: kitten-voice.py voices_en.npz grace public/kitten-voice.bin
The .npz is a zip of .npy arrays; parse the header directly so the
build needs no numpy.
"""
import ast
import struct
import sys
import zipfile

src, voice, dst = sys.argv[1], sys.argv[2], sys.argv[3]
with zipfile.ZipFile(src) as z:
    raw = z.read(voice + ".npy")
assert raw[:6] == b"\x93NUMPY"
major = raw[6]
if major == 1:
    (header_len,) = struct.unpack("<H", raw[8:10])
    header_at = 10
else:
    (header_len,) = struct.unpack("<I", raw[8:12])
    header_at = 12
header = ast.literal_eval(raw[header_at : header_at + header_len].decode("latin1"))
assert header["descr"] == "<f4" and not header["fortran_order"], header
rows, cols = header["shape"]
assert cols == 256 and rows >= 510, header
data = raw[header_at + header_len : header_at + header_len + rows * cols * 4]
assert len(data) == rows * cols * 4
with open(dst, "wb") as f:
    f.write(data)
print(f"{voice}: {rows}x{cols} float32 -> {dst} ({len(data)} bytes)")
