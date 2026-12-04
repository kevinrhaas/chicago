"""Blend selected scan textures onto permanent fitted floor or wall patches."""

import math
from functools import lru_cache

import bpy
import numpy as np
from mathutils import Matrix, Vector

from cleanup_recipe import crop_corners, crop_uv


def find_color_image(material):
    if material is not None and material.use_nodes:
        for node in material.node_tree.nodes:
            if node.type != "BSDF_PRINCIPLED":
                continue
            for link in node.inputs["Base Color"].links:
                source = link.from_node
                if source.type == "TEX_IMAGE" and source.image is not None:
                    return source.image


def sample_crop(image, corners, width, height, repeat):
    original_width, original_height = image.size
    channels = len(image.pixels) // (original_width * original_height) if original_width and original_height else 0
    if channels < 3:
        raise ValueError(f"Surface patch image {image.name!r} does not have color pixels")
    buffer = np.empty(len(image.pixels), dtype=np.float32)
    image.pixels.foreach_get(buffer)
    source = buffer.reshape(original_height, original_width, channels)

    def coordinate(size, tiles):
        position = (np.arange(size) + 0.5) * tiles / size
        # Mirrored repeats make neighboring swatches meet at the same edge color.
        return 1 - np.abs(1 - (position % 2))

    u, v = crop_uv(coordinate(width, repeat[0])[None, :], coordinate(height, repeat[1])[:, None], corners)
    u = (u * original_width - 0.5).clip(0, original_width - 1)
    v = (v * original_height - 0.5).clip(0, original_height - 1)
    left, bottom = np.floor(u).astype(int), np.floor(v).astype(int)
    right, top = (left + 1).clip(max=original_width - 1), (bottom + 1).clip(max=original_height - 1)
    dx = (u - left).astype(np.float32)[:, :, None]
    dy = (v - bottom).astype(np.float32)[:, :, None]
    a = source[bottom, left, :3] * (1 - dx) + source[bottom, right, :3] * dx
    b = source[top, left, :3] * (1 - dx) + source[top, right, :3] * dx
    return a * (1 - dy) + b * dy


def linear_tint(tint):
    srgb = [int(tint[index:index + 2], 16) / 255 for index in (1, 3, 5)]
    return tuple(channel / 12.92 if channel <= 0.04045 else ((channel + 0.055) / 1.055) ** 2.4 for channel in srgb)


def patch_material(item, sample):
    width, height = (min(512, max(24, math.ceil(length * 160))) for length in item["size"])
    pixels = np.zeros((height, width, 4), dtype=np.float32)
    weight = sum(crop.get("weight", 1) for crop in item["textures"])
    repeat = tuple(item.get("repeat", (1, 1)))
    for crop in item["textures"]:
        swatch = sample(crop["material"], crop_corners(crop), width, height, repeat)
        pixels[:, :, :3] += swatch * (crop.get("weight", 1) / weight)

    feather = item.get("feather", 0.12)
    if feather:
        def edge(length):
            along = (np.arange(length) + 0.5) / length
            fade = np.minimum(along, 1 - along).clip(max=feather) / feather
            return fade * fade * (3 - 2 * fade)
        pixels[:, :, 3] = edge(height)[:, None] * edge(width)[None, :]
    else:
        pixels[:, :, 3] = 1

    name = "place-patch-" + item["id"]
    image = bpy.data.images.new(name, width=width, height=height, alpha=True)
    image.pixels.foreach_set(pixels.reshape(-1))
    image.update()
    image.pack()
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    nodes = material.node_tree.nodes
    texture = nodes.new("ShaderNodeTexImage")
    texture.image = image
    texture.extension = "EXTEND"
    bsdf = next(node for node in nodes if node.type == "BSDF_PRINCIPLED")
    links = material.node_tree.links
    color = texture.outputs["Color"]
    if tint := item.get("tint"):
        # The textured multiply exports as a glTF baseColorFactor, preserving the photo and alpha.
        multiply = nodes.new("ShaderNodeMix")
        multiply.data_type = "RGBA"
        multiply.blend_type = "MULTIPLY"
        multiply.inputs["Factor"].default_value = 1
        links.new(color, multiply.inputs[6])
        multiply.inputs[7].default_value = (*linear_tint(tint), 1)
        color = multiply.outputs[2]
    links.new(color, bsdf.inputs["Base Color"])
    if feather:
        material.surface_render_method = "BLENDED"
        links.new(texture.outputs["Alpha"], bsdf.inputs["Alpha"])
    return material


def install_surfaces(items, materials):
    from blender_cleanup import Surface, install

    @lru_cache(maxsize=8)
    def sample(name, corners, width, height, repeat):
        image = find_color_image(materials.get(name))
        if image is None:
            raise ValueError(f"Surface patch texture {name!r} is missing a color image")
        return sample_crop(image, corners, width, height, repeat)

    corners = ((0, 0), (1, 0), (1, 1), (0, 1))
    for item in items:
        patch = Surface()
        axes = ["xyz".index(axis) for axis in item["plane"]]
        for uv in corners:
            point = Vector((0, 0, 0))
            for axis, ratio, length in zip(axes, uv, item["size"]):
                point[axis] = (ratio - 0.5) * length
            patch.vertices.append(point)
        patch.face([0, 1, 2, 3], patch_material(item, sample), corners)
        pose = (Matrix.Translation(Vector(item["center"]))
                @ Matrix.Rotation(math.radians(item.get("yaw", 0)), 4, "Z"))
        fitted = install(item["id"], patch.mesh(item["id"]), pose, tagged=False)
        fitted["placeSurface"] = item["id"]
