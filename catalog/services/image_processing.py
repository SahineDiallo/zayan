"""Automatic image compression for every ImageField in the project.

No size requirements are pushed onto vendors — whatever they upload gets
resized (if larger than MAX_DIMENSION) and re-encoded to WebP automatically,
with no visible quality loss at normal viewing sizes. Hooked in generically
via a pre_save signal (see catalog/apps.py) rather than touching every
model's save() individually, so it also covers any ImageField added later.
"""
import io

from django.core.files.base import ContentFile
from django.core.files.uploadedfile import UploadedFile
from django.db.models.fields.files import ImageFieldFile
from PIL import Image, ImageOps

MAX_DIMENSION = 2000  # px, longest side — plenty for full-bleed display, cuts huge phone-camera uploads down
WEBP_QUALITY = 82  # visually lossless at this size range, ~sweet spot for photos
SKIP_FORMATS = {"GIF"}  # animated GIFs would lose their animation if re-encoded — leave them alone


def compress_image_field(field_file: ImageFieldFile) -> None:
    """Resize + re-encode an ImageField's pending file to WebP, in place.

    Only acts on a freshly uploaded file (has a readable stream via
    UploadedFile or a path that hasn't been saved yet); already-stored
    files are left untouched to avoid reprocessing on every save().
    """
    if not field_file or not field_file.name:
        return

    # field_file.file is a lazy property: if a fresh upload was assigned, Django
    # already stashed it in __dict__ (no storage I/O needed to read it back).
    # Touching .file on an unmodified field would instead make Django OPEN the
    # file from storage by name — expensive on every save(), and an outright
    # crash for fields whose "name" is a non-storage default like
    # Product.image's "/product-default.png". So only ever look at __dict__.
    file_obj = field_file.__dict__.get("_file")
    if not isinstance(file_obj, UploadedFile):
        return  # no pending upload on this field — nothing to compress

    try:
        file_obj.seek(0)
        image = Image.open(file_obj)
        image.load()
    except Exception:
        return  # not a real image / corrupt upload — let normal validation catch it

    if image.format in SKIP_FORMATS:
        return

    image = ImageOps.exif_transpose(image)  # respect phone camera orientation before resizing

    if image.mode not in ("RGB", "RGBA"):
        image = image.convert("RGBA" if "transparency" in image.info else "RGB")

    width, height = image.size
    if max(width, height) > MAX_DIMENSION:
        image.thumbnail((MAX_DIMENSION, MAX_DIMENSION), Image.LANCZOS)

    buffer = io.BytesIO()
    image.save(buffer, format="WEBP", quality=WEBP_QUALITY, method=6)
    buffer.seek(0)

    base_name = field_file.name.rsplit(".", 1)[0]
    new_name = f"{base_name}.webp"

    field_file.save(new_name, ContentFile(buffer.read()), save=False)
