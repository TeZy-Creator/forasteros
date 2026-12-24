# FORASTEROS — generador de texturas PBR con Blender (sin interfaz).
#
# Uso:
#   blender --background --python scripts/blender/generate_pbr.py
#
# Blender (bpy + numpy) construye campos de altura procedurales y tileables y
# deriva de ellos color base, mapa normal (espacio tangente, convención OpenGL),
# rugosidad, oclusión ambiental y altura de desplazamiento. Los archivos se
# guardan en public/textures/ y los consume Three.js mediante src/core/pbr.js.

import os
import bpy
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, 'public', 'textures')
os.makedirs(OUT, exist_ok=True)

scene = bpy.context.scene
img_settings = scene.render.image_settings
img_settings.color_mode = 'RGB'
img_settings.color_depth = '8'
img_settings.compression = 90
img_settings.quality = 90


# ---------------------------------------------------------------------------
# Utilidades de guardado (los píxeles de Blender van con la fila 0 abajo, que
# coincide con v = 0 de las UV de Three.js)
# ---------------------------------------------------------------------------
def save(name, arr, fmt='PNG'):
    a = np.asarray(arr, dtype=np.float32)
    if a.ndim == 2:
        a = np.repeat(a[..., None], 3, axis=2)
    h, w = a.shape[:2]
    rgba = np.ones((h, w, 4), dtype=np.float32)
    rgba[..., :3] = np.clip(a, 0.0, 1.0)
    img = bpy.data.images.new(name, w, h, alpha=False)
    img.pixels.foreach_set(rgba.ravel())
    img.filepath_raw = os.path.join(OUT, name)
    img.file_format = fmt
    img_settings.file_format = fmt
    img.save()
    bpy.data.images.remove(img)
    print(f'  {name}  {w}x{h}  {os.path.getsize(os.path.join(OUT, name)) // 1024} KB')


# ---------------------------------------------------------------------------
# Ruido periódico y campos auxiliares
# ---------------------------------------------------------------------------
def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def lerp(a, b, t):
    if np.ndim(t) == 2 and np.ndim(a) == 3:
        t = t[..., None]
    return a * (1.0 - t) + b * t


def periodic_noise(shape, cy, cx, rng):
    h, w = shape
    cy = max(1, int(cy)); cx = max(1, int(cx))
    grid = rng.random((cy, cx), dtype=np.float32)
    v = ((np.arange(h, dtype=np.float32) + 0.5) / h) * cy
    u = ((np.arange(w, dtype=np.float32) + 0.5) / w) * cx
    v0 = np.floor(v).astype(np.int32)
    u0 = np.floor(u).astype(np.int32)
    fv = v - v0; fu = u - u0
    sv = fv * fv * (3.0 - 2.0 * fv); su = fu * fu * (3.0 - 2.0 * fu)
    v1 = (v0 + 1) % cy; u1 = (u0 + 1) % cx
    v0 %= cy; u0 %= cx
    a = grid[v0[:, None], u0[None, :]]
    b = grid[v0[:, None], u1[None, :]]
    c = grid[v1[:, None], u0[None, :]]
    d = grid[v1[:, None], u1[None, :]]
    top = a + (b - a) * su[None, :]
    bot = c + (d - c) * su[None, :]
    return (top + (bot - top) * sv[:, None]).astype(np.float32)


def fbm(shape, cy, cx=None, octaves=4, rng=None, gain=0.5):
    if cx is None:
        cx = cy
    out = np.zeros(shape, dtype=np.float32)
    amp = 1.0
    norm = 0.0
    f = 1
    for _ in range(octaves):
        out += amp * periodic_noise(shape, min(shape[0], cy * f), min(shape[1], cx * f), rng)
        norm += amp
        amp *= gain
        f *= 2
    return out / norm


def voronoi_uv(u, v, cy, cx, rng, jitter=0.9):
    """Voronoi periódico. u y v ya vienen escalados por cx y cy (en celdas)."""
    ox = (rng.random((cy, cx), dtype=np.float32) - 0.5) * jitter
    oy = (rng.random((cy, cx), dtype=np.float32) - 0.5) * jitter
    bi = np.floor(u).astype(np.int32)
    bj = np.floor(v).astype(np.int32)
    shape = u.shape
    d1 = np.full(shape, 9.0, dtype=np.float32)
    d2 = np.full(shape, 9.0, dtype=np.float32)
    cid = np.zeros(shape, dtype=np.int32)
    ndu = np.zeros(shape, dtype=np.float32)
    ndv = np.zeros(shape, dtype=np.float32)
    for dj in (-1, 0, 1):
        for di in (-1, 0, 1):
            ii = bi + di; jj = bj + dj
            iw = ii % cx; jw = jj % cy
            sx = ii + 0.5 + ox[jw, iw]
            sy = jj + 0.5 + oy[jw, iw]
            du = u - sx; dv = v - sy
            d = np.sqrt(du * du + dv * dv)
            closer = d < d1
            d2 = np.where(closer, d1, np.minimum(d2, d))
            cid = np.where(closer, jw * cx + iw, cid)
            ndu = np.where(closer, du, ndu)
            ndv = np.where(closer, dv, ndv)
            d1 = np.where(closer, d, d1)
    return d1, d2, cid, ndu, ndv


def gauss_blur(a, sigma):
    if sigma <= 0:
        return a
    h, w = a.shape
    fy = np.fft.fftfreq(h)[:, None]
    fx = np.fft.rfftfreq(w)[None, :]
    g = np.exp(-2.0 * (np.pi ** 2) * (sigma ** 2) * (fx * fx + fy * fy))
    return np.fft.irfft2(np.fft.rfft2(a) * g, s=a.shape).astype(np.float32)


def height_to_normal(h, strength):
    """Normal tangente OpenGL (+Y arriba, convención de Three.js)."""
    s = strength * (h.shape[1] / 512.0)
    dx = (np.roll(h, -1, axis=1) - np.roll(h, 1, axis=1)) * 0.5 * s
    dy = (np.roll(h, -1, axis=0) - np.roll(h, 1, axis=0)) * 0.5 * s
    nx = -dx; ny = -dy; nz = np.ones_like(h)
    inv = 1.0 / np.sqrt(nx * nx + ny * ny + nz * nz)
    n = np.stack([nx * inv, ny * inv, nz * inv], axis=2)
    return (n * 0.5 + 0.5).astype(np.float32)


def cavity_ao(h, radius, strength, floor=0.28):
    blur = gauss_blur(h, radius)
    occ = np.clip((blur - h) * strength, 0.0, 1.0)
    ao = np.clip(1.0 - occ * 0.75, floor, 1.0)
    return ao.astype(np.float32)


def down(a, f=2):
    if a.ndim == 2:
        h, w = a.shape
        return a.reshape(h // f, f, w // f, f).mean(axis=(1, 3)).astype(np.float32)
    h, w, c = a.shape
    return a.reshape(h // f, f, w // f, f, c).mean(axis=(1, 3)).astype(np.float32)


def save_set(prefix, albedo, height, rough, normal_strength, ao=None, ao_radius=5.0, ao_strength=2.4, albedo_fmt='JPEG', small=True):
    save(f'{prefix}_albedo.jpg' if albedo_fmt == 'JPEG' else f'{prefix}_albedo.png', albedo, albedo_fmt)
    save(f'{prefix}_normal.png', height_to_normal(height, normal_strength), 'PNG')
    if small:
        save(f'{prefix}_rough.jpg', down(rough), 'JPEG')
        if ao is not None:
            save(f'{prefix}_ao.jpg', down(ao), 'JPEG')
    else:
        save(f'{prefix}_rough.jpg', rough, 'JPEG')
        if ao is not None:
            save(f'{prefix}_ao.jpg', ao, 'JPEG')
    if ao is None:
        ao = cavity_ao(height, ao_radius, ao_strength)
    return ao


# ---------------------------------------------------------------------------
# 1. Adoquines de la plaza
# ---------------------------------------------------------------------------
def make_cobble():
    print('Cobble...')
    N = 1024; shape = (N, N)
    r = np.random.default_rng(101)
    lin = (np.arange(N, dtype=np.float32) + 0.5) / N
    # deformación suave para que las piedras no sean una rejilla perfecta
    wu = (fbm(shape, 3, 3, 3, r) - 0.5) * 0.62
    wv = (fbm(shape, 3, 3, 3, r) - 0.5) * 0.62
    C = 8
    u = lin[None, :] * C + wu
    v = lin[:, None] * C + wv
    d1, d2, cid, ndu, ndv = voronoi_uv(u, v, C, C, r, jitter=0.86)
    e = d2 - d1
    ncells = C * C
    chip = (fbm(shape, 28, 28, 3, r) - 0.5) * 0.12
    e2 = e + chip
    interior = smoothstep(0.05, 0.145, e2)

    def cr():
        return r.random(ncells, dtype=np.float32)[cid]

    c_h = cr(); c_tx = cr() - 0.5; c_ty = cr() - 0.5; c_tone = cr(); c_warm = cr()
    dome = smoothstep(0.62, 0.16, d1)
    strata = np.sin(2.0 * np.pi * (lin[:, None] * 22.0 + wv * 0.6)) * 0.012
    micro = (fbm(shape, 56, 56, 4, r) - 0.5) * 0.11 + (fbm(shape, 7, 7, 3, r) - 0.5) * 0.055 + strata
    top = 0.42 + 0.15 * c_h + 0.045 * dome + 0.07 * (ndu * c_tx + ndv * c_ty) + micro

    # grietas finas en algunas piedras
    ridge = 1.0 - np.abs(2.0 * fbm(shape, 9, 9, 4, r) - 1.0)
    crack = smoothstep(0.972, 0.996, ridge) * (cr() < 0.24) * interior
    top -= crack * 0.14

    # junta de tierra y musgo
    joint_h = 0.055 + 0.05 * (fbm(shape, 44, 44, 3, r) - 0.5)
    moss_src = fbm(shape, 5, 5, 4, r)
    moss_near = smoothstep(0.18, 0.03, e2)
    moss = np.clip(smoothstep(0.56, 0.72, moss_src) * moss_near * 0.95, 0.0, 1.0)
    h = lerp(joint_h, top, interior)
    h = np.clip(h + moss * 0.025, 0.0, 1.0)

    # color base
    pal = np.array([
        [0.40, 0.39, 0.37], [0.33, 0.32, 0.31], [0.45, 0.43, 0.39], [0.30, 0.29, 0.28],
        [0.42, 0.40, 0.36], [0.37, 0.36, 0.34], [0.44, 0.42, 0.39], [0.35, 0.34, 0.33],
    ], dtype=np.float32)
    pal_i = r.integers(0, len(pal), size=ncells)[cid]
    stone = pal[pal_i].copy()
    stone[..., 0] += (c_warm - 0.5) * 0.035
    stone[..., 1] += (c_warm - 0.5) * 0.012
    stone *= (0.92 + 0.16 * c_tone)[..., None]
    mott = (fbm(shape, 14, 14, 4, r, gain=0.55) - 0.5) * 0.10
    grain = (fbm(shape, 130, 130, 2, r) - 0.5) * 0.15
    pits = smoothstep(0.60, 0.74, fbm(shape, 42, 42, 3, r)) * interior
    stone += (mott + grain)[..., None]
    stone *= (1.0 - 0.16 * pits)[..., None]
    # bordes desgastados y algo más claros
    stone += (smoothstep(0.18, 0.06, e2) * interior * 0.045)[..., None]
    # vetas oscuras
    vein = smoothstep(0.62, 0.9, fbm(shape, 19, 7, 3, r)) * 0.6
    stone *= (1.0 - 0.12 * vein)[..., None]
    # humedad: oscurece y baja la rugosidad
    wet_mask = smoothstep(0.50, 0.66, fbm(shape, 2, 3, 4, r))
    wet_fine = smoothstep(0.35, 0.66, fbm(shape, 11, 11, 3, r))
    wet = np.clip(wet_mask * (0.45 + 0.55 * wet_fine), 0.0, 1.0) * interior
    stone *= (1.0 - 0.27 * wet)[..., None]
    stone *= (1.0 - 0.5 * crack)[..., None]

    joint_col = np.array([0.14, 0.12, 0.10], dtype=np.float32)
    joint_var = (fbm(shape, 36, 36, 3, r) - 0.5) * 0.055
    joint_rgb = joint_col[None, None, :] + joint_var[..., None]
    joint_rgb *= (0.86 + 0.28 * fbm(shape, 12, 12, 3, r))[..., None]
    albedo = lerp(joint_rgb, stone, interior)
    moss_col = np.array([0.125, 0.165, 0.085], dtype=np.float32)
    moss_col2 = np.array([0.19, 0.21, 0.105], dtype=np.float32)
    mc = lerp(moss_col[None, None, :], moss_col2[None, None, :], fbm(shape, 30, 30, 3, r))
    albedo = lerp(albedo, mc, moss * 0.80)

    # rugosidad
    r_stone = 0.62 + 0.16 * cr() + (fbm(shape, 10, 10, 3, r) - 0.5) * 0.12
    r_stone = lerp(r_stone, 0.30 + 0.1 * cr(), wet)
    r_joint = 0.93 + 0.05 * (fbm(shape, 20, 20, 3, r) - 0.5)
    rough = lerp(r_joint, r_stone, interior)
    rough = lerp(rough, 0.95, moss * 0.85)
    rough = np.clip(rough + crack * 0.1, 0.2, 1.0)

    ao = cavity_ao(h, 5.0, 2.6, 0.30)
    ao_j = cavity_ao(h, 16.0, 1.5, 0.42)
    ao = np.clip(ao * lerp(1.0, 0.62, 1.0 - interior) * (0.72 + 0.28 * ao_j), 0.2, 1.0)

    save('cobble_albedo.jpg', albedo, 'JPEG')
    save('cobble_normal.png', height_to_normal(h, 11.0), 'PNG')
    save('cobble_rough.jpg', down(rough), 'JPEG')
    save('cobble_ao.jpg', down(ao), 'JPEG')
    save('cobble_height.jpg', down(h), 'JPEG')


# ---------------------------------------------------------------------------
# 2. Tierra del anillo exterior
# ---------------------------------------------------------------------------
def make_dirt():
    print('Dirt...')
    S = 512; shape = (S, S)
    r = np.random.default_rng(202)
    lin = (np.arange(S, dtype=np.float32) + 0.5) / S
    base = fbm(shape, 4, 4, 5, r)
    clods = fbm(shape, 18, 18, 4, r)
    grit = fbm(shape, 110, 110, 2, r)
    # piedrecitas dispersas
    C = 17
    u = lin[None, :] * C + (fbm(shape, 4, 4, 3, r) - 0.5) * 0.5
    v = lin[:, None] * C + (fbm(shape, 4, 4, 3, r) - 0.5) * 0.5
    d1, d2, cid, ndu, ndv = voronoi_uv(u, v, C, C, r, jitter=0.95)
    def cr():
        return r.random(C * C, dtype=np.float32)[cid]
    peb_size = 0.11 + 0.13 * cr()
    peb_present = (cr() < 0.36).astype(np.float32)
    peb_n = (fbm(shape, 60, 60, 2, r) - 0.5) * 0.35
    peb = smoothstep(0.025, 0.075, (d2 - d1) + peb_n * 0.25) * smoothstep(peb_size, peb_size * 0.45, d1 + peb_n * 0.1) * peb_present
    peb_dome = np.sqrt(np.clip(1.0 - (d1 / np.maximum(peb_size, 0.05)) ** 2, 0.0, 1.0))
    # grietas de barro seco en zonas concretas
    dry = smoothstep(0.54, 0.68, fbm(shape, 3, 3, 3, r))
    ridge = 1.0 - np.abs(2.0 * fbm(shape, 8, 8, 4, r) - 1.0)
    crack = smoothstep(0.965, 0.995, ridge) * dry
    h = 0.42 + (base - 0.5) * 0.28 + (clods - 0.5) * 0.14 + (grit - 0.5) * 0.08
    h = h + peb * (0.09 + 0.16 * peb_dome * cr()) - crack * 0.10
    h = np.clip(h, 0.0, 1.0)

    soil = np.array([0.33, 0.26, 0.20], dtype=np.float32)
    dark = np.array([0.22, 0.17, 0.13], dtype=np.float32)
    clay = np.array([0.42, 0.33, 0.25], dtype=np.float32)
    albedo = lerp(soil[None, None, :], dark[None, None, :], smoothstep(0.35, 0.68, fbm(shape, 3, 3, 4, r)))
    albedo = lerp(albedo, clay[None, None, :], smoothstep(0.5, 0.75, fbm(shape, 6, 6, 3, r)) * 0.55)
    albedo *= (0.86 + 0.30 * clods)[..., None]
    albedo += ((grit - 0.5) * 0.10)[..., None]
    peb_col = lerp(np.array([0.33, 0.30, 0.27], np.float32)[None, None, :], np.array([0.44, 0.38, 0.31], np.float32)[None, None, :], cr())
    peb_col *= (0.75 + 0.35 * fbm(shape, 70, 70, 2, r))[..., None]
    albedo = lerp(albedo, peb_col, peb * 0.9)
    albedo *= (1.0 - 0.30 * crack)[..., None]
    albedo *= (1.0 - 0.22 * peb * smoothstep(0.30, 0.0, d2 - d1))[..., None]
    # pajitas y restos vegetales
    straw_n = fbm(shape, 70, 8, 2, r)
    straw = smoothstep(0.80, 0.88, straw_n) * (fbm(shape, 5, 5, 2, r) > 0.56)
    albedo = lerp(albedo, np.array([0.56, 0.47, 0.28], np.float32)[None, None, :], straw * 0.7)

    rough = 0.92 + (clods - 0.5) * 0.10 - peb * 0.22 - straw * 0.05
    rough = np.clip(rough, 0.5, 1.0)
    ao = cavity_ao(h, 4.0, 2.2, 0.42)
    save('dirt_albedo.jpg', albedo, 'JPEG')
    save('dirt_normal.png', height_to_normal(h, 8.0), 'PNG')
    save('dirt_rough.jpg', down(rough), 'JPEG')
    save('dirt_ao.jpg', down(ao), 'JPEG')


# ---------------------------------------------------------------------------
# 3. Hierba de los campos
# ---------------------------------------------------------------------------
def make_grass():
    print('Grass...')
    S = 512; shape = (S, S)
    r = np.random.default_rng(303)
    # briznas: ruido estirado en vertical en varias direcciones
    b1 = fbm(shape, 14, 90, 3, r)
    b2 = fbm(shape, 90, 14, 3, r)
    b3 = fbm(shape, 34, 34, 3, r)
    tufts = fbm(shape, 9, 9, 4, r)
    fine = fbm(shape, 150, 150, 2, r)
    h = 0.45 + (tufts - 0.5) * 0.35 + (b1 - 0.5) * 0.22 + (b2 - 0.5) * 0.2 + (b3 - 0.5) * 0.14 + (fine - 0.5) * 0.08
    h = np.clip(h, 0.0, 1.0)

    deep = np.array([0.10, 0.16, 0.08], dtype=np.float32)
    mid = np.array([0.21, 0.30, 0.14], dtype=np.float32)
    lit = np.array([0.34, 0.42, 0.20], dtype=np.float32)
    dry = np.array([0.42, 0.38, 0.22], dtype=np.float32)
    albedo = lerp(deep[None, None, :], mid[None, None, :], tufts)
    albedo = lerp(albedo, lit[None, None, :], smoothstep(0.45, 0.8, 0.5 * b1 + 0.5 * b2))
    albedo = lerp(albedo, dry[None, None, :], smoothstep(0.58, 0.76, fbm(shape, 4, 4, 3, r)) * 0.6)
    albedo *= (0.82 + 0.36 * (0.4 * b1 + 0.4 * b2 + 0.2 * fine))[..., None]
    # zonas de tierra visible
    bare = smoothstep(0.60, 0.74, fbm(shape, 6, 6, 3, r))
    albedo = lerp(albedo, np.array([0.27, 0.22, 0.16], np.float32)[None, None, :], bare * 0.72)
    rough = np.clip(0.92 + (fine - 0.5) * 0.10, 0.7, 1.0)
    save('grass_albedo.jpg', albedo, 'JPEG')
    save('grass_normal.png', height_to_normal(h, 5.0), 'PNG')
    save('grass_rough.jpg', down(rough), 'JPEG')


# ---------------------------------------------------------------------------
# 4. Sillería de piedra
# ---------------------------------------------------------------------------
def make_stone():
    print('Stone...')
    S = 512; shape = (S, S)
    r = np.random.default_rng(404)
    rows, cols = 6, 5
    lin = (np.arange(S, dtype=np.float32) + 0.5) / S
    uu = lin[None, :] * cols
    vv = lin[:, None] * rows
    row = np.floor(vv).astype(np.int32)
    # hiladas alternas desplazadas media pieza
    u_shift = uu + np.where(row % 2 == 1, 0.5, 0.0)
    col = np.floor(u_shift).astype(np.int32) % cols
    fu = u_shift - np.floor(u_shift)
    fv = vv - row
    ncell = rows * cols
    cid = (row % rows) * cols + col
    def cr():
        return r.random(ncell, dtype=np.float32)[cid]
    # borde irregular (desconchones) y juntas
    edge_n = (fbm(shape, 26, 26, 3, r) - 0.5) * 0.09
    ex = np.minimum(fu, 1.0 - fu) + edge_n
    ey = np.minimum(fv, 1.0 - fv) + edge_n * 0.8
    edge = np.minimum(ex, ey)
    bevel = smoothstep(0.03, 0.13, edge)
    gap = 0.035

    c_h = cr(); c_tone = cr(); c_warm = cr(); c_tilt = cr() - 0.5
    micro = (fbm(shape, 46, 46, 4, r) - 0.5) * 0.10 + (fbm(shape, 120, 120, 2, r) - 0.5) * 0.06
    chisel = np.sin((fu + fv) * 26.0 + c_tone * 9.0) * 0.02 + np.sin(fu * 55.0 + c_h * 12.0) * 0.012
    top = 0.50 + 0.14 * c_h + 0.09 * c_tilt * (fv - 0.5) + micro + chisel
    ridge = 1.0 - np.abs(2.0 * fbm(shape, 8, 8, 4, r) - 1.0)
    crack = smoothstep(0.968, 0.996, ridge) * (cr() < 0.22) * bevel
    top -= crack * 0.15
    pits_n = fbm(shape, 34, 34, 3, r)
    pits = smoothstep(0.68, 0.78, pits_n) * bevel
    top -= pits * 0.08

    mortar_h = 0.10 + 0.05 * (fbm(shape, 40, 40, 3, r) - 0.5)
    mortar_gap = smoothstep(gap * 1.7, gap * 0.7, edge)
    h = lerp(top, mortar_h, mortar_gap)
    h = np.clip(h, 0.0, 1.0)

    base = np.array([0.61, 0.59, 0.55], dtype=np.float32)
    stone = base[None, None, :] * (0.82 + 0.32 * c_tone)[..., None]
    stone[..., 0] += (c_warm - 0.5) * 0.09
    stone[..., 1] += (c_warm - 0.5) * 0.035
    stone[..., 2] -= (c_warm - 0.5) * 0.025
    stone += ((fbm(shape, 10, 10, 4, r) - 0.5) * 0.12)[..., None]
    stone += ((fbm(shape, 120, 120, 2, r) - 0.5) * 0.09)[..., None]
    # humedad y musgo en juntas y zonas bajas
    streak = smoothstep(0.52, 0.72, fbm(shape, 5, 14, 4, r))
    stone *= (1.0 - 0.18 * streak)[..., None]
    moss = smoothstep(0.62, 0.76, fbm(shape, 5, 5, 4, r)) * smoothstep(0.22, 0.04, edge)
    stone = lerp(stone, np.array([0.17, 0.20, 0.12], np.float32)[None, None, :], moss * 0.6)
    stone *= (1.0 - 0.45 * crack)[..., None]
    stone *= (1.0 - 0.22 * pits)[..., None]
    mortar_col = np.array([0.23, 0.21, 0.18], dtype=np.float32)[None, None, :] * (0.8 + 0.4 * fbm(shape, 30, 30, 3, r))[..., None]
    albedo = lerp(stone, mortar_col, mortar_gap)

    rough = lerp(0.80 + 0.12 * cr() + (fbm(shape, 12, 12, 3, r) - 0.5) * 0.1, 0.94, mortar_gap)
    rough = np.clip(rough - streak * 0.12 + moss * 0.08, 0.4, 1.0)
    ao = cavity_ao(h, 4.0, 2.8, 0.34)
    ao = np.clip(ao * (1.0 - 0.25 * mortar_gap), 0.2, 1.0)
    save('stone_albedo.jpg', albedo, 'JPEG')
    save('stone_normal.png', height_to_normal(h, 9.0), 'PNG')
    save('stone_rough.jpg', down(rough), 'JPEG')
    save('stone_ao.jpg', down(ao), 'JPEG')


# ---------------------------------------------------------------------------
# 5. Madera en tablones
# ---------------------------------------------------------------------------
def make_wood():
    print('Wood...')
    S = 512; shape = (S, S)
    r = np.random.default_rng(505)
    planks = 5
    lin = (np.arange(S, dtype=np.float32) + 0.5) / S
    vv = lin[:, None] * planks
    row = np.floor(vv).astype(np.int32) % planks
    fv = vv - np.floor(vv)
    plank_id = np.broadcast_to(row, shape)
    def cr():
        return r.random(planks, dtype=np.float32)[plank_id]
    gap = smoothstep(0.0, 0.055, np.minimum(fv, 1.0 - fv))
    # veta: ruido muy estirado en X desplazado por ruido lento
    shift = (fbm(shape, 4, 4, 3, r) - 0.5) * 0.45
    grain = fbm(shape, 46, 5, 4, r)
    grain2 = fbm(shape, 130, 9, 2, r)
    lines = np.sin((fv * 9.0 + shift * 5.0 + grain * 2.5) * 2.0 * np.pi)
    rings = 0.5 + 0.5 * np.sin((fv * 7.0 + grain * 3.0 + shift * 3.0) * 2.0 * np.pi)
    # nudos
    knot = np.zeros(shape, dtype=np.float32)
    for _ in range(3):
        ku = r.random(); kv = r.random()
        du = np.abs(lin[None, :] - ku); du = np.minimum(du, 1.0 - du)
        dv = np.abs((np.arange(S, dtype=np.float32)[:, None] + 0.5) / S - kv); dv = np.minimum(dv, 1.0 - dv)
        dist = np.sqrt((du * 2.2) ** 2 + (dv * 7.5) ** 2)
        rr = 0.05 + r.random() * 0.03
        k = np.exp(-(dist * dist) / (rr * rr * 0.18))
        knot = np.maximum(knot, k)
    split_n = fbm(shape, 5, 60, 3, r)
    split = smoothstep(0.80, 0.9, split_n) * (cr() < 0.7)
    h = 0.62 + 0.05 * (cr() - 0.5) + (grain - 0.5) * 0.18 + lines * 0.03 + (grain2 - 0.5) * 0.05
    h -= knot * 0.12 + split * 0.22
    h = lerp(-0.1, h, gap)
    h = np.clip(0.08 + h * 0.82, 0.0, 1.0)

    base = np.array([0.55, 0.40, 0.27], dtype=np.float32)
    dark = np.array([0.30, 0.20, 0.12], dtype=np.float32)
    grey = np.array([0.44, 0.40, 0.35], dtype=np.float32)
    tone = 0.80 + 0.40 * cr()
    albedo = base[None, None, :] * tone[..., None]
    albedo = lerp(albedo, dark[None, None, :], smoothstep(0.42, 0.72, grain) * 0.55)
    albedo = lerp(albedo, dark[None, None, :], rings * 0.28)
    albedo = lerp(albedo, grey[None, None, :], smoothstep(0.55, 0.78, fbm(shape, 5, 5, 3, r)) * 0.42)
    albedo *= (0.88 + 0.24 * grain2)[..., None]
    albedo = lerp(albedo, np.array([0.17, 0.11, 0.07], np.float32)[None, None, :], np.clip(knot * 0.9 + split * 0.75, 0, 1))
    crack_col = np.array([0.07, 0.05, 0.035], dtype=np.float32)
    albedo = lerp(albedo, crack_col[None, None, :], 1.0 - gap)

    rough = 0.74 + 0.14 * (cr() - 0.5) + (grain2 - 0.5) * 0.14 + knot * 0.1 + (1.0 - gap) * 0.2
    rough = np.clip(rough, 0.45, 0.98)
    ao = cavity_ao(h, 4.0, 2.2, 0.36)
    ao = np.clip(ao * (0.62 + 0.38 * gap), 0.2, 1.0)
    save('wood_albedo.jpg', albedo, 'JPEG')
    save('wood_normal.png', height_to_normal(h, 8.0), 'PNG')
    save('wood_rough.jpg', down(rough), 'JPEG')
    save('wood_ao.jpg', down(ao), 'JPEG')


# ---------------------------------------------------------------------------
# 6. Teja curva de barro cocido
# ---------------------------------------------------------------------------
def make_roof():
    print('Roof...')
    S = 512; shape = (S, S)
    r = np.random.default_rng(606)
    cols, rows = 8, 6
    lin = (np.arange(S, dtype=np.float32) + 0.5) / S
    vv = lin[:, None] * rows
    row = np.floor(vv).astype(np.int32) % rows
    fv = vv - np.floor(vv)
    shift = np.where(row % 2 == 1, 0.5, 0.0)
    uu = lin[None, :] * cols + shift
    col = np.floor(uu).astype(np.int32) % cols
    fu = uu - np.floor(uu)
    cid = np.broadcast_to(row * cols + col, shape)
    def cr():
        return r.random(rows * cols, dtype=np.float32)[cid]
    # teja curva (lomo en el centro), borde inferior en arco y solape entre hiladas
    warp_fu = fu + (fbm(shape, 12, 12, 2, r) - 0.5) * 0.06
    barrel = np.sin(np.pi * np.clip(warp_fu, 0.0, 1.0)) ** 0.8
    chip = (fbm(shape, 34, 10, 3, r) - 0.5) * 0.14
    bottom = fv - 0.16 * barrel + chip * 0.55
    top_edge = smoothstep(0.0, 0.055, bottom)
    side_edge = smoothstep(0.025, 0.11, np.minimum(fu, 1.0 - fu) + chip * 0.3)
    shape_mask = top_edge * side_edge
    micro = (fbm(shape, 64, 64, 4, r) - 0.5) * 0.10 + (fbm(shape, 140, 140, 2, r) - 0.5) * 0.05
    h = 0.10 + shape_mask * (0.14 + barrel * (0.58 + 0.12 * cr()) + 0.10 * (1.0 - fv)) + micro
    chipmask = smoothstep(0.72, 0.82, fbm(shape, 26, 26, 3, r)) * smoothstep(0.30, 0.02, bottom) * (cr() < 0.3)
    h -= chipmask * 0.14
    ridge = 1.0 - np.abs(2.0 * fbm(shape, 10, 10, 4, r) - 1.0)
    crack = smoothstep(0.975, 0.996, ridge) * (cr() < 0.16) * side_edge
    h -= crack * 0.10
    h = np.clip(h, 0.0, 1.0)

    terra = np.array([0.60, 0.30, 0.20], dtype=np.float32)
    terra2 = np.array([0.45, 0.20, 0.14], dtype=np.float32)
    ochre = np.array([0.68, 0.41, 0.26], dtype=np.float32)
    albedo = lerp(terra[None, None, :], terra2[None, None, :], cr() * 0.7)
    albedo = lerp(albedo, ochre[None, None, :], smoothstep(0.6, 0.92, cr()) * 0.42)
    albedo *= (0.70 + 0.42 * barrel)[..., None]
    albedo *= (0.78 + 0.34 * fv)[..., None]
    albedo *= (0.86 + 0.26 * fbm(shape, 12, 12, 4, r))[..., None]
    albedo += ((fbm(shape, 120, 120, 2, r) - 0.5) * 0.10)[..., None]
    # musgo y hollín en recovecos
    moss = smoothstep(0.60, 0.76, fbm(shape, 5, 6, 4, r)) * (0.30 + 0.70 * smoothstep(0.5, 0.12, barrel)) * shape_mask
    albedo = lerp(albedo, np.array([0.19, 0.22, 0.14], np.float32)[None, None, :], moss * 0.66)
    albedo *= (1.0 - 0.30 * chipmask + 0.16 * chipmask * cr())[..., None]
    albedo *= (1.0 - 0.45 * crack)[..., None]
    # sombra bajo el borde de cada teja
    under = 1.0 - shape_mask
    dark = np.array([0.10, 0.06, 0.045], np.float32)[None, None, :] * np.ones(shape + (3,), np.float32)
    albedo = lerp(dark, albedo, 0.25 + 0.75 * shape_mask)
    lip_shadow = np.exp(-((bottom - 0.085) / 0.055) ** 2) * shape_mask
    albedo *= (1.0 - 0.32 * lip_shadow)[..., None]

    rough = 0.78 + 0.12 * cr() + (fbm(shape, 16, 16, 3, r) - 0.5) * 0.12 + moss * 0.1 + chipmask * 0.12
    rough = np.clip(rough + under * 0.15, 0.5, 1.0)
    ao = cavity_ao(h, 5.0, 2.6, 0.30)
    ao = np.clip(ao * (0.45 + 0.55 * shape_mask), 0.2, 1.0)
    save('roof_albedo.jpg', albedo, 'JPEG')
    save('roof_normal.png', height_to_normal(h, 10.0), 'PNG')
    save('roof_rough.jpg', down(rough), 'JPEG')
    save('roof_ao.jpg', down(ao), 'JPEG')


# ---------------------------------------------------------------------------
# 7. Tela de lino / lana (trama simple)
# ---------------------------------------------------------------------------
def make_cloth():
    print('Cloth...')
    S = 512; shape = (S, S)
    r = np.random.default_rng(707)
    T = 8.0
    lin = (np.arange(S, dtype=np.float32) + 0.5) / S
    u = lin[None, :] * S / T
    v = lin[:, None] * S / T
    iu = np.floor(u).astype(np.int32); iv = np.floor(v).astype(np.int32)
    fu = u - np.floor(u); fv = v - np.floor(v)
    # irregularidad del grosor del hilo
    wob = (fbm(shape, 6, 6, 3, r) - 0.5) * 0.30
    tw = np.sin(np.pi * np.clip(fu + wob * 0.5, 0, 1)) ** 0.7
    tf = np.sin(np.pi * np.clip(fv + wob * 0.5, 0, 1)) ** 0.7
    over = ((iu + iv) % 2 == 0)
    warp_h = np.where(over, 0.55 + 0.45 * tw, 0.12 + 0.22 * tw)
    weft_h = np.where(over, 0.12 + 0.22 * tf, 0.55 + 0.45 * tf)
    h = np.maximum(warp_h, weft_h)
    # microfibras y pliegues suaves
    fib = fbm(shape, 110, 110, 2, r)
    h += (fib - 0.5) * 0.10
    folds = fbm(shape, 4, 5, 3, r)
    wrinkle = np.sin((folds * 2.0 + lin[:, None] * 1.5 + lin[None, :] * 0.6) * 2.5 * np.pi) * 0.05
    h = np.clip(h + wrinkle - 0.08, 0.0, 1.0)

    base = np.array([0.79, 0.76, 0.70], dtype=np.float32)
    warp_tone = r.random(64, dtype=np.float32)[iu % 64]
    weft_tone = r.random(64, dtype=np.float32)[iv % 64]
    thread_tone = np.where(over, warp_tone, weft_tone)
    albedo = base[None, None, :] * (0.86 + 0.15 * (0.5 * tw + 0.5 * tf))[..., None]
    albedo *= (0.88 + 0.24 * thread_tone)[..., None]
    albedo *= (0.91 + 0.18 * fbm(shape, 8, 8, 3, r))[..., None]
    thread_var = (r.random(shape, dtype=np.float32) - 0.5) * 0.04
    albedo += thread_var[..., None]
    albedo *= (0.82 + 0.24 * np.where(over, tw, tf))[..., None]
    # manchas suaves de uso
    stain = smoothstep(0.55, 0.78, fbm(shape, 3, 3, 3, r))
    albedo = lerp(albedo, albedo * np.array([0.82, 0.77, 0.68], np.float32)[None, None, :], stain * 0.55)

    rough = 0.86 + (fib - 0.5) * 0.12 - 0.05 * (tw + tf) * 0.5
    rough = np.clip(rough, 0.6, 0.98)
    ao = cavity_ao(h, 1.6, 3.0, 0.40)
    save('cloth_albedo.jpg', albedo, 'JPEG')
    save('cloth_normal.png', height_to_normal(h, 7.5), 'PNG')
    save('cloth_rough.jpg', down(rough), 'JPEG')
    save('cloth_ao.jpg', down(ao), 'JPEG')


# ---------------------------------------------------------------------------
# 8. Revoco de cal y barro
# ---------------------------------------------------------------------------
def make_plaster():
    print('Plaster...')
    S = 512; shape = (S, S)
    r = np.random.default_rng(808)
    # pasadas de llana y poros
    trowel = fbm(shape, 5, 9, 4, r, gain=0.55)
    fine = fbm(shape, 80, 80, 3, r)
    pits_n = fbm(shape, 26, 26, 3, r)
    pits = smoothstep(0.66, 0.78, pits_n)
    ridge = 1.0 - np.abs(2.0 * fbm(shape, 6, 6, 4, r) - 1.0)
    crack = smoothstep(0.945, 0.99, ridge) * smoothstep(0.4, 0.62, fbm(shape, 3, 3, 3, r))
    h = 0.52 + (trowel - 0.5) * 0.26 + (fine - 0.5) * 0.08 - pits * 0.10 - crack * 0.16
    h = np.clip(h, 0.0, 1.0)

    base = np.array([0.78, 0.74, 0.66], dtype=np.float32)
    albedo = base[None, None, :] * (0.88 + 0.22 * trowel)[..., None]
    albedo *= (0.92 + 0.16 * fbm(shape, 5, 5, 3, r))[..., None]
    stain = smoothstep(0.5, 0.75, fbm(shape, 3, 6, 4, r))
    albedo = lerp(albedo, albedo * np.array([0.72, 0.68, 0.60], np.float32)[None, None, :], stain * 0.7)
    albedo = lerp(albedo, np.array([0.33, 0.26, 0.19], np.float32)[None, None, :], crack * 0.75)
    albedo *= (1.0 - 0.18 * pits)[..., None]
    rough = np.clip(0.88 + (fine - 0.5) * 0.10 + stain * 0.06, 0.65, 1.0)
    ao = cavity_ao(h, 3.0, 2.2, 0.42)
    save('plaster_albedo.jpg', albedo, 'JPEG')
    save('plaster_normal.png', height_to_normal(h, 6.0), 'PNG')
    save('plaster_rough.jpg', down(rough), 'JPEG')
    save('plaster_ao.jpg', down(ao), 'JPEG')


# ---------------------------------------------------------------------------
# 9. Paja trenzada
# ---------------------------------------------------------------------------
def make_straw():
    print('Straw...')
    S = 512; shape = (S, S)
    r = np.random.default_rng(909)
    T = 32.0
    lin = (np.arange(S, dtype=np.float32) + 0.5) / S
    u = lin[None, :] * S / T
    v = lin[:, None] * S / T
    iu = np.floor(u).astype(np.int32); iv = np.floor(v).astype(np.int32)
    fu = u - np.floor(u); fv = v - np.floor(v)
    horiz = ((iu + iv) % 2 == 0)
    # cinta horizontal u vertical, con fibra a lo largo
    fiber_h = fbm(shape, 90, 610, 2, r)
    fiber_v = fbm(shape, 610, 90, 2, r)
    strip_h = np.sin(np.pi * fv) ** 0.6 * (0.62 + 0.38 * fbm(shape, 4, 60, 2, r))
    strip_v = np.sin(np.pi * fu) ** 0.6 * (0.62 + 0.38 * fbm(shape, 60, 4, 2, r))
    h = np.where(horiz, strip_h + (fiber_h - 0.5) * 0.16, strip_v + (fiber_v - 0.5) * 0.16)
    h = np.clip(h * 0.85 + 0.08, 0.0, 1.0)

    gold = np.array([0.72, 0.55, 0.27], dtype=np.float32)
    pale = np.array([0.84, 0.70, 0.42], dtype=np.float32)
    brown = np.array([0.44, 0.31, 0.15], dtype=np.float32)
    tone = r.random(2 * 64 * 64, dtype=np.float32)[(iu % 64) + (iv % 64) * 64]
    albedo = lerp(gold[None, None, :], pale[None, None, :], tone[..., None] * 0.7)
    albedo = lerp(albedo, brown[None, None, :], smoothstep(0.55, 0.82, fbm(shape, 6, 6, 3, r)) * 0.5)
    fibmix = np.where(horiz, fiber_h, fiber_v)
    albedo *= (0.72 + 0.42 * fibmix)[..., None]
    albedo *= (0.62 + 0.48 * np.where(horiz, np.sin(np.pi * fv) ** 0.5, np.sin(np.pi * fu) ** 0.5))[..., None]
    rough = np.clip(0.88 + (fibmix - 0.5) * 0.14, 0.6, 1.0)
    ao = cavity_ao(h, 3.0, 2.6, 0.35)
    save('straw_albedo.jpg', albedo, 'JPEG')
    save('straw_normal.png', height_to_normal(h, 8.0), 'PNG')
    save('straw_rough.jpg', down(rough), 'JPEG')
    save('straw_ao.jpg', down(ao), 'JPEG')


# ---------------------------------------------------------------------------
# 10. Cuero, piel, pelo y metal (para personajes, armas y arreos)
# ---------------------------------------------------------------------------
def make_leather():
    print('Leather...')
    S = 512; shape = (S, S)
    r = np.random.default_rng(1010)
    lin = (np.arange(S, dtype=np.float32) + 0.5) / S
    C = 42
    u = lin[None, :] * C + (fbm(shape, 8, 8, 3, r) - 0.5) * 0.45
    v = lin[:, None] * C + (fbm(shape, 8, 8, 3, r) - 0.5) * 0.45
    d1, d2, cid, ndu, ndv = voronoi_uv(u, v, C, C, r, jitter=0.95)
    e = d2 - d1
    grain = smoothstep(0.015, 0.085, e)
    pits = smoothstep(0.24, 0.08, d1) * smoothstep(0.08, 0.0, d1) * 0.6
    # arrugas grandes
    ridge = 1.0 - np.abs(2.0 * fbm(shape, 5, 7, 4, r) - 1.0)
    crease = smoothstep(0.90, 0.985, ridge)
    micro = fbm(shape, 120, 120, 2, r)
    h = 0.60 + 0.20 * grain + (micro - 0.5) * 0.08 - crease * 0.20 - pits * 0.07
    h = np.clip(h, 0.0, 1.0)
    rough = 0.56 + 0.14 * (fbm(shape, 12, 12, 3, r) - 0.5) + (1.0 - grain) * 0.16 + crease * 0.14 + (micro - 0.5) * 0.10
    rough = np.clip(rough, 0.3, 0.95)
    save('leather_normal.png', height_to_normal(h, 7.0), 'PNG')
    save('leather_rough.jpg', down(rough), 'JPEG')


def make_skin():
    print('Skin...')
    S = 512; shape = (S, S)
    r = np.random.default_rng(1111)
    # poros: miles de hoyuelos pequeños
    pores = fbm(shape, 180, 180, 2, r)
    pore_dots = smoothstep(0.62, 0.82, pores)
    cells = fbm(shape, 70, 70, 3, r)
    # arrugas finas: líneas alargadas en horizontal y diagonal
    n1 = fbm(shape, 8, 40, 3, r)
    wr1 = 1.0 - np.abs(2.0 * n1 - 1.0)
    n2 = fbm(shape, 36, 34, 3, r)
    wr2 = 1.0 - np.abs(2.0 * n2 - 1.0)
    w1 = smoothstep(0.93, 0.995, wr1)
    w2 = smoothstep(0.95, 0.995, wr2)
    macro = fbm(shape, 5, 5, 4, r)
    h = 0.55 + (macro - 0.5) * 0.22 + (cells - 0.5) * 0.12 - pore_dots * 0.16 - w1 * 0.13 - w2 * 0.09
    h = np.clip(h, 0.0, 1.0)
    rough = 0.58 + (fbm(shape, 7, 7, 4, r) - 0.5) * 0.22 + pore_dots * 0.10 - w1 * 0.06
    rough = np.clip(rough, 0.36, 0.82)
    save('skin_normal.png', height_to_normal(h, 4.2), 'PNG')
    save('skin_rough.jpg', down(rough), 'JPEG')


def make_hair():
    print('Hair...')
    S = 512; shape = (S, S)
    r = np.random.default_rng(1212)
    lin = (np.arange(S, dtype=np.float32) + 0.5) / S
    # hebras verticales con ondulación
    warp = (fbm(shape, 4, 6, 3, r) - 0.5) * 0.16
    base = fbm(shape, 6, 110, 3, r, gain=0.55)
    fine = fbm(shape, 4, 260, 2, r)
    wav = np.sin((lin[None, :] * 12.0 + warp * 22.0 + fbm(shape, 3, 3, 2, r) * 4.0) * 2.0 * np.pi)
    h = 0.5 + (base - 0.5) * 0.55 + (fine - 0.5) * 0.28 + wav * 0.08
    h = np.clip(h, 0.0, 1.0)
    rough = np.clip(0.58 + (base - 0.5) * 0.34 + (fine - 0.5) * 0.16, 0.32, 0.9)
    save('hair_normal.png', height_to_normal(h, 8.5), 'PNG')
    save('hair_rough.jpg', down(rough), 'JPEG')


def make_metal():
    print('Metal...')
    S = 256; shape = (S, S)
    r = np.random.default_rng(1313)
    lin = (np.arange(S, dtype=np.float32) + 0.5) / S
    C = 9
    u = lin[None, :] * C + (fbm(shape, 5, 5, 2, r) - 0.5) * 0.6
    v = lin[:, None] * C + (fbm(shape, 5, 5, 2, r) - 0.5) * 0.6
    d1, d2, cid, ndu, ndv = voronoi_uv(u, v, C, C, r, jitter=0.9)
    e = d2 - d1
    hammer = smoothstep(0.02, 0.12, e) * (1.0 - 0.4 * np.clip(d1, 0, 1))
    # rayones: ruido estirado en horizontal
    scr = fbm(shape, 70, 6, 2, r)
    scratch = smoothstep(0.74, 0.82, scr)
    micro = fbm(shape, 90, 90, 2, r)
    h = 0.50 + hammer * 0.22 + (micro - 0.5) * 0.08 - scratch * 0.12
    h = np.clip(h, 0.0, 1.0)
    rough = 0.32 + (fbm(shape, 6, 6, 3, r) - 0.5) * 0.24 + scratch * 0.2 + (micro - 0.5) * 0.08
    rough = np.clip(rough, 0.14, 0.78)
    save('metal_normal.png', height_to_normal(h, 5.0), 'PNG')
    save('metal_rough.jpg', rough, 'JPEG')


def make_water():
    print('Water...')
    S = 256; shape = (S, S)
    r = np.random.default_rng(1414)
    lin = (np.arange(S, dtype=np.float32) + 0.5) / S
    u = lin[None, :]; v = lin[:, None]
    h = np.zeros(shape, dtype=np.float32)
    for cy, cx, amp in [(2, 2, 1.0), (4, 5, 0.55), (7, 3, 0.35), (11, 9, 0.2)]:
        h += amp * (fbm(shape, cy, cx, 3, r) - 0.5)
    for _ in range(5):
        cx = r.random(); cy = r.random(); rad = 0.05 + r.random() * 0.12
        du = np.abs(u - cx); du = np.minimum(du, 1.0 - du)
        dv = np.abs(v - cy); dv = np.minimum(dv, 1.0 - dv)
        h += 0.08 * np.sin(np.sqrt(du * du + dv * dv) * rad * 420.0) * np.exp(-(du * du + dv * dv) / (rad * rad * 4.0))
    h = (h - h.min()) / (h.max() - h.min())
    save('water_normal.png', height_to_normal(h.astype(np.float32), 2.2), 'PNG')


def main():
    print('Generando texturas PBR con Blender', bpy.app.version_string, '->', OUT)
    make_cobble()
    make_dirt()
    make_grass()
    make_stone()
    make_wood()
    make_roof()
    make_cloth()
    make_plaster()
    make_straw()
    make_leather()
    make_skin()
    make_hair()
    make_metal()
    make_water()
    total = sum(os.path.getsize(os.path.join(OUT, f)) for f in os.listdir(OUT))
    print(f'Listo: {len(os.listdir(OUT))} archivos, {total / 1048576:.2f} MB')


if __name__ == '__main__':
    main()
