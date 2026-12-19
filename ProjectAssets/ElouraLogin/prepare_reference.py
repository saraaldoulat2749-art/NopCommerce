"""Extract the closed velvet case from the supplied reference image.

Usage: python prepare_reference.py --input screenshot.png --output box-reference.png
"""
import argparse
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--input', type=Path, required=True)
    parser.add_argument('--output', type=Path, required=True)
    args = parser.parse_args()
    image = Image.open(args.input).convert('RGB')
    pixels = np.asarray(image).astype(np.float32)
    r, g, b = pixels.transpose(2, 0, 1)
    green = (g > r * 1.16) & (g > b * 1.05) & (g < 160)
    ys, xs = np.where(green)
    bounds = (int(xs.min()) - 3, int(ys.min()) - 3, int(xs.max()) + 4, int(ys.max()) + 4)
    # The closed case has a continuous, convex silhouette. Fill the gold trim
    # and lettering along with the velvet when extracting its outline.
    alpha = np.zeros(green.shape, dtype=np.uint8)
    for y in range(int(ys.min()), int(ys.max()) + 1):
        row = np.flatnonzero(green[y])
        if len(row):
            alpha[y, row[0]:row[-1] + 1] = 255
    mask = Image.fromarray(alpha).filter(ImageFilter.GaussianBlur(.65))
    image.putalpha(mask)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    image.crop(bounds).save(args.output)


if __name__ == '__main__':
    main()
