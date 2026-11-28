#!/usr/bin/env python3
"""Builds the Gulzar Mutton Shop launcher icons (pure stdlib PNG writer)."""
import math
import os
import struct
import zlib

HERE = os.path.dirname(os.path.abspath(__file__))
SS = 4  # supersampling factor

BG = (0x12, 0x0E, 0x0D)
CORAL = (0xE6, 0x6E, 0x82)
CREAM = (0xF5, 0xEF, 0xEA)


def rounded_rect(x, y, x0, y0, x1, y1, r):
    cx = min(max(x, x0 + r), x1 - r)
    cy = min(max(y, y0 + r), y1 - r)
    return (x - cx) ** 2 + (y - cy) ** 2 <= r * r and x0 <= x <= x1 and y0 <= y <= y1


def ellipse(x, y, cx, cy, rx, ry, angle=0.0):
    ca, sa = math.cos(-angle), math.sin(-angle)
    dx, dy = x - cx, y - cy
    rx_, ry_ = dx * ca - dy * sa, dx * sa + dy * ca
    return (rx_ / rx) ** 2 + (ry_ / ry) ** 2 <= 1.0


def shade(x, y):
    if not rounded_rect(x, y, 0.02, 0.02, 0.98, 0.98, 0.20):
        return None
    if not rounded_rect(x, y, 0.07, 0.07, 0.93, 0.93, 0.23):
        return BG
    if ellipse(x, y, 0.5, 0.5, 0.30, 0.205, -0.6):
        if ellipse(x, y, 0.5, 0.5, 0.105, 0.072, -0.6):
            return CORAL
        return CREAM
    return CORAL


def render(size):
    rows = []
    for py in range(size):
        row = bytearray()
        for px in range(size):
            r = g = b = a = 0.0
            for sy in range(SS):
                for sx in range(SS):
                    x = (px + (sx + 0.5) / SS) / size
                    y = (py + (sy + 0.5) / SS) / size
                    c = shade(x, y)
                    if c is None:
                        continue
                    r += c[0]
                    g += c[1]
                    b += c[2]
                    a += 255.0
            n = float(SS * SS)
            if a > 0:
                # average colour over covered samples only, alpha averaged over all
                cover = a / 255.0
                row += bytes((
                    int(round(r / cover)),
                    int(round(g / cover)),
                    int(round(b / cover)),
                    int(round(a / n)),
                ))
            else:
                row += b"\x00\x00\x00\x00"
        rows.append(bytes(row))
    return rows


def write_png(path, size, rows):
    raw = b"".join(b"\x00" + r for r in rows)

    def chunk(tag, data):
        return (struct.pack(">I", len(data)) + tag + data
                + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF))

    png = (b"\x89PNG\r\n\x1a\n"
           + chunk(b"IHDR", struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0))
           + chunk(b"IDAT", zlib.compress(raw, 9))
           + chunk(b"IEND", b""))
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "wb") as handle:
        handle.write(png)


DENSITIES = {
    "mdpi": 48,
    "hdpi": 72,
    "xhdpi": 96,
    "xxhdpi": 144,
    "xxxhdpi": 192,
}

if __name__ == "__main__":
    for density, px in DENSITIES.items():
        target = os.path.join(HERE, "res", "mipmap-" + density, "ic_launcher.png")
        write_png(target, px, render(px))
        print("wrote", target)
