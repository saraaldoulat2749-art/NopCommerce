"""Render the hinged Eloura login box to transparent WebP frames.

Requires Python, NumPy and Pillow. The site only needs the generated frames.
Run with --help for preview and output options.
"""
import argparse
from concurrent.futures import ThreadPoolExecutor
import math
from pathlib import Path
from time import perf_counter

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont


def unit(a):
    return a / np.maximum(np.linalg.norm(a, axis=-1, keepdims=True), 1e-8)


def rounded_box(p, half, radius):
    q = np.abs(p) - np.asarray(half, dtype=np.float32) + radius
    return (np.linalg.norm(np.maximum(q, 0), axis=-1)
            + np.minimum(np.max(q, axis=-1), 0) - radius)


def rounded_rect(p, half, radius):
    q = np.abs(p) - np.asarray(half, dtype=np.float32) + radius
    return (np.linalg.norm(np.maximum(q, 0), axis=-1)
            + np.minimum(np.max(q, axis=-1), 0) - radius)


def extrude(d, h):
    return np.minimum(np.maximum(d, h), 0) + np.hypot(np.maximum(d, 0), np.maximum(h, 0))


def rounded_case(p, half, corner, bevel):
    """Round the plan-view corners independently of the velvet edge roll."""
    outline = rounded_rect(p[:, :2], (half[0] - bevel, half[1] - bevel), corner - bevel)
    return extrude(outline, np.abs(p[:, 2]) - half[2] + bevel) - bevel


class BoxScene:
    def __init__(self, angle):
        a = math.radians(angle)
        self.c, self.s = math.cos(a), math.sin(a)

    def lid_space(self, p):
        q = p.copy()
        y, z = p[:, 1] - 1.00, p[:, 2] - .90
        q[:, 1] = y * self.c + z * self.s + 1.00
        q[:, 2] = -y * self.s + z * self.c + .90
        return q

    def field(self, p, material=False):
        x, y, z = p.T
        # Hollow base, with a softly rolled velvet edge.
        outer = rounded_case(p - (0, 0, .275), (1.72, 1.08, .625), .42, .24)
        cavity = rounded_box(p - (0, 0, .98), (1.52, .88, .30), .13)
        base = np.maximum(outer, -cavity)
        # A narrow polished rim follows the rounded perimeter.
        perimeter = rounded_rect(p[:, :2], (1.68, 1.04), .36)
        rim = extrude(np.maximum(perimeter, -perimeter - .037), np.abs(z - .885) - .010) - .010
        parts = [(base, 1), (rim, 2)]
        # Velvet rolls sit inside the base, below its rim.
        for cy in (-.59, -.20, .19, .58):
            roll = rounded_box(p - (0, cy, .70), (1.40, .18, .105), .10)
            parts.append((roll, 4))
        # Front clasp and an octagonal emerald inset.
        cx, cz = np.abs(x), np.abs(z - .83)
        clasp_outline = np.maximum.reduce((cx - .16, cz - .17, (cx + cz - .25) * .7071))
        clasp = extrude(clasp_outline, np.abs(y + 1.075) - .067) - .012
        parts.append((clasp, 2))
        gx, gz = np.abs(x), np.abs(z - .83)
        octagon = np.maximum.reduce((gx - .106, gz - .119,
                                     (gx + gz - .174) * .7071))
        # The shallow cut creates broad, angled gem facets.
        gem_front = -1.166 - .025 * np.maximum(0, 1 - np.maximum(gx / .106, gz / .119))
        gem = np.maximum.reduce((octagon, gem_front - y, y + 1.125))
        parts.append((gem, 3))
        # Two metal hinges at the back, aligned with the rotation axis.
        for cx in (-1.04, 1.04):
            radial = np.hypot(y - 1.015, z - .90) - .075
            hinge = extrude(radial, np.abs(x - cx) - .18)
            parts.append((hinge, 2))
        # The lid rotates around the actual hinge. Its underside is hollow.
        q = self.lid_space(p)
        lid = rounded_case(q - (0, 0, 1.17), (1.72, 1.08, .27), .42, .22)
        hollow = rounded_box(q - (0, 0, .91), (1.52, .88, .15), .10)
        parts.append((np.maximum(lid, -hollow), 6))
        qr = rounded_rect(q[:, :2], (1.67, 1.03), .34)
        lid_rim = extrude(np.maximum(qr, -qr - .038), np.abs(q[:, 2] - .935) - .015)
        parts.append((lid_rim, 2))
        d = parts[0][0]
        if material:
            mat = np.full(len(p), parts[0][1], dtype=np.uint8)
            for value, m in parts[1:]:
                mat = np.where(value < d, m, mat)
                d = np.minimum(d, value)
            return d, mat
        for value, _ in parts[1:]:
            d = np.minimum(d, value)
        return d


def make_textures():
    rng = np.random.default_rng(8912)
    fine = rng.normal(0, 1, (512, 512)).astype(np.float32)
    low = Image.fromarray(rng.integers(0, 256, (48, 48), dtype=np.uint8))
    low = np.asarray(low.resize((512, 512), Image.Resampling.BICUBIC), dtype=np.float32)
    grain = np.clip(1 + fine * .075 + (low - 127) / 1800, .72, 1.28)
    mask = Image.new('L', (900, 480))
    draw = ImageDraw.Draw(mask)
    font_path = Path('C:/Windows/Fonts/georgia.ttf')
    font = ImageFont.truetype(str(font_path), 142) if font_path.exists() else ImageFont.load_default(size=142)
    draw.text((450, 287), 'Eloura', fill=255, font=font, anchor='mm', stroke_width=1)
    diamond = [(450, 54), (394, 97), (450, 143), (506, 97), (450, 54)]
    draw.line(diamond, fill=255, width=6, joint='curve')
    draw.line([(394, 97), (506, 97), (450, 143), (426, 97), (450, 54), (474, 97), (450, 143)], fill=255, width=4)
    inside = Image.new('L', (900, 480))
    di = ImageDraw.Draw(inside)
    di.line(diamond, fill=255, width=6, joint='curve')
    di.line([(394, 97), (506, 97), (450, 143), (426, 97), (450, 54), (474, 97), (450, 143)], fill=255, width=4)
    asset_dir = Path(__file__).resolve().parents[2] / 'src/Presentation/Nop.Web/Themes/Bloom/Content/images/eloura'
    # Use a clean patch of the original velvet as fabric texture. Mirroring
    # makes the tile seamless without projecting logos or hardware onto it.
    photo = Image.open(asset_dir / 'login-box-closed.webp').convert('RGB')
    patch = photo.crop((345, 165, 590, 345)).resize((256, 256), Image.Resampling.LANCZOS).convert('L')
    raw = np.asarray(patch, dtype=np.float32) + 1
    blur = np.asarray(patch.filter(ImageFilter.GaussianBlur(12)), dtype=np.float32) + 1
    fabric = np.clip(raw / blur, .75, 1.25)
    fabric = np.concatenate((fabric, fabric[:, ::-1]), axis=1)
    fabric = np.concatenate((fabric, fabric[::-1, :]), axis=0)
    grain *= fabric
    reference = np.asarray(Image.open(Path(__file__).with_name('box-reference.png')).convert('RGBA'))
    return grain, np.asarray(mask), np.asarray(inside), reference


def sample_reference(p, reference):
    """Project the supplied photograph onto the box in its closed pose."""
    scale = 720 / 5.05
    screen_x = 360 + p[:, 0] * scale
    screen_y = 360 - ((p[:, 1] - .05) * math.sin(math.radians(34))
                      + (p[:, 2] - 1.50) * math.cos(math.radians(34))) * scale
    x = np.clip((screen_x - 115) / 490 * (reference.shape[1] - 1), 0, reference.shape[1] - 1)
    # Align the photographed clasp with the modeled front rim.
    y = np.interp(screen_y, [297, 526, 660], [0, 270, reference.shape[0] - 1])
    x0, y0 = x.astype(int), y.astype(int)
    x1, y1 = np.minimum(x0 + 1, reference.shape[1] - 1), np.minimum(y0 + 1, reference.shape[0] - 1)
    fx, fy = (x - x0)[:, None], (y - y0)[:, None]
    return ((reference[y0, x0] * (1 - fx) + reference[y0, x1] * fx) * (1 - fy)
            + (reference[y1, x0] * (1 - fx) + reference[y1, x1] * fx) * fy) / 255


def shade(scene, p, normal, mat, view, textures):
    grain, logo, inner_logo, reference = textures
    lid = mat == 6
    local = p.copy()
    local[lid] = scene.lid_space(p[lid])
    ln = normal.copy()
    ny, nz = normal[lid, 1], normal[lid, 2]
    ln[lid, 1] = ny * scene.c + nz * scene.s
    ln[lid, 2] = -ny * scene.s + nz * scene.c
    # Triplanar sampling keeps the velvet pile attached to the moving lid.
    axis = np.argmax(np.abs(ln), axis=1)
    u = np.where(axis == 0, local[:, 1], local[:, 0])
    v = np.where(axis == 2, local[:, 1], local[:, 2])
    tx = np.floor(u * 230).astype(np.int32) % 512
    ty = np.floor(v * 230).astype(np.int32) % 512
    fiber = grain[ty, tx]
    key = unit(np.array([-3., -4., 7.], dtype=np.float32))
    fill = unit(np.array([4., -1., 3.], dtype=np.float32))
    back = unit(np.array([1., 4., 5.], dtype=np.float32))
    nk = np.maximum(normal @ key, 0)
    nf = np.maximum(normal @ fill, 0)
    nb = np.maximum(normal @ back, 0)
    nv = np.maximum(normal @ view, 0)
    light = .35 + .60 * nk + .20 * nf + .16 * nb
    sheen = (1 - nv) ** 2 * (.045 + .075 * nb + .025 * nk)
    velvet = np.array([.028, .195, .115], dtype=np.float32)[None, :] * light[:, None]
    velvet += sheen[:, None] * np.array([.36, .85, .61], dtype=np.float32)
    velvet *= fiber[:, None]
    velvet[mat == 4] *= .85
    # Gold reflects broad studio strips, with a second narrow highlight.
    refl = 2 * (normal @ view)[:, None] * normal - view
    strip = np.exp(-((refl[:, 2] - .50) / .20) ** 2)
    strip += .65 * np.exp(-((refl[:, 0] + .58) / .22) ** 2)
    half = unit(key + view)
    spec = np.maximum(normal @ half, 0) ** 28
    gold = np.array([.69, .45, .19], dtype=np.float32)[None, :] * (.48 + .56 * nk + .16 * nf)[:, None]
    gold += (strip * .27 + spec * .68)[:, None] * np.array([1., .85, .57], dtype=np.float32)
    gold += (np.exp(-((p[:, 0] + .55) / .22) ** 2) * .16)[:, None] * np.array([1., .88, .66])
    gem = np.array([.015, .35, .19], dtype=np.float32)[None, :] * (.45 + .75 * nk + .4 * nf)[:, None]
    gem += (spec * .65 + strip * .07)[:, None] * np.array([.14, .85, .56], dtype=np.float32)
    colors = velvet
    colors[mat == 2] = gold[mat == 2]
    colors[mat == 3] = gem[mat == 3]
    # The lining is rendered separately from the photographed outer velvet.
    lx, ly, lz = local.T
    inner = lid & (lz > 1.045) & (lz < 1.075) & (ln[:, 2] < -.65)
    ix = np.clip(((lx + .80) / 1.60 * 900).astype(int), 0, 899)
    ink = np.zeros(len(p), dtype=np.float32)
    # Center the diamond on the inside face.
    inner_y = np.clip(((-ly + .27) / .54 * 480 - 145).astype(int), 0, 479)
    ink = np.maximum(ink, np.where(inner, inner_logo[inner_y, ix], 0) / 255)
    ink *= (np.abs(lx) < .8) & (np.abs(ly) < .44)
    colors = colors * (1 - ink[:, None]) + gold * ink[:, None]
    # Keep the photo attached to the exterior while the lid rotates. The
    # underside, cavity, and rear hardware retain their 3D materials.
    rest = p.copy()
    rest[lid] = local[lid]
    visible_lid = lid & (lz > 1.05) & ((ln[:, 2] > .08) | ((local[:, 1] < -.82) & (ln[:, 1] < -.08))) & ((ln @ view) > .03)
    front = ((mat == 1) & (p[:, 1] < -.85) & (normal[:, 1] < -.08)) | (((mat == 2) | (mat == 3)) & (p[:, 1] < -.85) & (p[:, 2] < 1.0))
    use_photo = visible_lid | front
    if np.any(use_photo):
        photo = sample_reference(rest[use_photo], reference)
        rest_normal = ln[use_photo]
        light_ratio = np.clip((.45 + .55 * nk[use_photo]) /
                              (.45 + .55 * np.maximum(rest_normal @ key, 0)), .65, 1.30)
        # Keep the photographed clasp on the base as the lid lifts.
        projected_y = 360 - ((rest[use_photo, 1] - .05) * math.sin(math.radians(34))
                             + (rest[use_photo, 2] - 1.50) * math.cos(math.radians(34))) * (720 / 5.05)
        lid_fade = np.where(visible_lid[use_photo], np.clip((515 - projected_y) / 15, 0, 1), 1)
        weight = photo[:, 3:4] * lid_fade[:, None]
        colors[use_photo] = colors[use_photo] * (1 - weight) + photo[:, :3] * light_ratio[:, None] * weight
    return np.clip(colors, 0, 1)


def render(angle, width, height, textures):
    scene = BoxScene(angle)
    elev = math.radians(34)
    azimuth = math.radians(0)
    direction = np.array([math.sin(azimuth) * math.cos(elev), math.cos(azimuth) * math.cos(elev), -math.sin(elev)], dtype=np.float32)
    right = np.array([math.cos(azimuth), -math.sin(azimuth), 0], dtype=np.float32)
    up = np.array([math.sin(azimuth) * math.sin(elev), math.cos(azimuth) * math.sin(elev), math.cos(elev)], dtype=np.float32)
    view = -direction
    # A fixed camera keeps the base and the hinge stationary throughout.
    span_x = 5.05
    span_y = span_x * height / width
    u, v = np.meshgrid((np.arange(width, dtype=np.float32) + .5) / width * span_x - span_x / 2,
                       span_y / 2 - (np.arange(height, dtype=np.float32) + .5) / height * span_y)
    center = np.array([0, .05, 1.50], dtype=np.float32)
    origin = (center + u[..., None] * right
              + v[..., None] * up - direction * 6).reshape(-1, 3)
    # Start at the bounding sphere to avoid marching through empty space.
    sphere = np.array([0, .2, 1.3], dtype=np.float32)
    oc = origin - sphere
    b = oc @ direction
    disc = b * b - (np.sum(oc * oc, axis=1) - 3.0 ** 2)
    active = np.flatnonzero(disc > 0)
    t = (-b[active] - np.sqrt(disc[active])).astype(np.float32)
    hits, hit_points = [], []
    for _ in range(115):
        if not len(active):
            break
        p = origin[active] + t[:, None] * direction
        d = scene.field(p)
        hit = d < .0018
        if np.any(hit):
            hits.append(active[hit])
            hit_points.append(p[hit])
        keep = (~hit) & (t < 12)
        active, t = active[keep], t[keep] + np.maximum(d[keep] * .85, .001)
    rgba = np.zeros((height * width, 4), dtype=np.uint8)
    # Soft, transparent contact shadow on the studio floor.
    shadow_y = -(.05 * math.cos(azimuth) * math.sin(elev) + 1.15 * math.cos(elev)) - .12
    shadow = np.exp(-((u / 1.68) ** 4 + ((v - shadow_y) / .32) ** 2) * 1.5)
    rgba[:, 0:3] = (20, 29, 21)
    rgba[:, 3] = (shadow.ravel() * 42).astype(np.uint8)
    if hits:
        indices, p = np.concatenate(hits), np.concatenate(hit_points)
        eps = .002
        normals = []
        for axis in np.eye(3, dtype=np.float32) * eps:
            normals.append(scene.field(p + axis) - scene.field(p - axis))
        normal = unit(np.stack(normals, axis=1))
        _, mat = scene.field(p, True)
        rgb = shade(scene, p, normal, mat, view, textures)
        ao = np.ones(len(p), dtype=np.float32)
        for distance, weight in ((.06, .18), (.18, .13)):
            clearance = scene.field(p + normal * distance)
            ao -= np.clip(1 - clearance / distance, 0, 1) * weight
        rgb *= ao[:, None]
        rgba[indices, :3] = (rgb * 255 + .5).astype(np.uint8)
        rgba[indices, 3] = 255
    return Image.fromarray(rgba.reshape(height, width, 4), 'RGBA')


_worker_textures = None


def reference_rest(reference, width, height):
    """Place the original closed-case photograph in the animation coordinate system."""
    sx, sy = width / 720, height / 720
    size = lambda x, y: (round(x * sx), round(y * sy))
    photo = Image.fromarray(reference, 'RGBA')
    upper = photo.crop((0, 0, photo.width, 270)).resize(size(490, 229), Image.Resampling.LANCZOS)
    lower = photo.crop((0, 270, photo.width, photo.height)).resize(size(490, 134), Image.Resampling.LANCZOS)
    canvas = Image.new('RGBA', (width, height))
    canvas.paste(upper, size(115, 297))
    canvas.paste(lower, size(115, 526))
    shadow = Image.new('L', (width, height))
    shadow.paste(canvas.getchannel('A'), size(0, 10))
    shadow = shadow.filter(ImageFilter.GaussianBlur(13 * sx)).point(lambda a: round(a * .20))
    background = Image.new('RGBA', (width, height), (20, 29, 21, 0))
    background.putalpha(shadow)
    return Image.alpha_composite(background, canvas)


def init_worker():
    global _worker_textures
    _worker_textures = make_textures()


def render_frame(task):
    frame, count, width, height, quality, output = task
    start = perf_counter()
    t = frame / max(count - 1, 1)
    t = t * t * (3 - 2 * t)
    if frame == 0:
        image = reference_rest(_worker_textures[3], width, height)
    else:
        image = render(-98 * t, width, height, _worker_textures)
        if frame < 5:
            # Join the photograph to the 3D surfaces while the lid has barely moved.
            blend = frame / 5
            blend = blend * blend * (3 - 2 * blend)
            rest = reference_rest(_worker_textures[3], width, height)
            image = Image.blend(rest.convert('RGBa'), image.convert('RGBa'), blend).convert('RGBA')
    image.save(output / f'box-{frame:02d}.webp', quality=quality, method=4)
    print(f'{frame:02d} {perf_counter() - start:.1f}s', flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output', type=Path, required=True)
    parser.add_argument('--frames', type=int, default=37)
    parser.add_argument('--frame', type=int, help='Render only this frame for a preview')
    parser.add_argument('--width', type=int, default=900)
    parser.add_argument('--height', type=int, default=675)
    parser.add_argument('--quality', type=int, default=88)
    parser.add_argument('--workers', type=int, default=1)
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)
    frames = [args.frame] if args.frame is not None else range(args.frames)
    tasks = [(frame, args.frames, args.width, args.height, args.quality, args.output) for frame in frames]
    init_worker()
    if args.workers > 1 and len(tasks) > 1:
        with ThreadPoolExecutor(max_workers=args.workers) as pool:
            list(pool.map(render_frame, tasks))
    else:
        for task in tasks:
            render_frame(task)


if __name__ == '__main__':
    main()
