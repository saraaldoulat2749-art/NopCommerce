"""Pack the rendered login-box frames into browser-friendly WebP sheets."""
import argparse
import shutil
from pathlib import Path

from PIL import Image


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--frames', type=Path, required=True)
    parser.add_argument('--output', type=Path, required=True)
    args = parser.parse_args()
    paths = sorted(args.frames.glob('box-*.webp'))
    if len(paths) != 41 or [p.stem for p in paths] != [f'box-{i:02d}' for i in range(41)]:
        raise ValueError('Expected the 41 sequential frames box-00 through box-40')
    args.output.mkdir(parents=True, exist_ok=True)
    with Image.open(paths[0]) as first:
        size = first.size
    shutil.copyfile(paths[0], args.output / 'rest.webp')
    for sheet_index, start in enumerate(range(0, len(paths), 16)):
        group = paths[start:start + 16]
        sheet = Image.new('RGBA', (size[0] * 4, size[1] * ((len(group) + 3) // 4)))
        for index, path in enumerate(group):
            with Image.open(path) as frame:
                if frame.size != size:
                    raise ValueError(f'Unexpected frame size: {path}')
                sheet.paste(frame.convert('RGBA'), ((index % 4) * size[0], (index // 4) * size[1]))
        sheet.save(args.output / f'sheet-{sheet_index}.webp', quality=91, method=4)
        print(f'Packed sheet {sheet_index}', flush=True)


if __name__ == '__main__':
    main()
