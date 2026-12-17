# Glyph preview backdrops

The METAFONT VS Code add-in presents typefaces in multiple graphical forms.
An annotated typeface description can load a reference image into the
Glyph Preview by invoking a backdrop macro inside an individual glyph.
This helps compare and improve the typeface against a scanned specimen or
an earlier design.

## Define the backdrop macro

The add-in supplies the preview flag and callback when it runs METAFONT.
Define the following ordinary MF macro once, before the glyph definitions,
or import a shared library containing it.

```metafont
if unknown mc_previewing:
    boolean mc_previewing;
    mc_previewing := false;
fi

def mebackdrop(expr file, imageSize, cropOrigin, cropSize,
                    originPoint, imageUnitsPerEm, angle, opacity) =
    if mc_previewing:
        mc_preview_backdrop(file, imageSize, cropOrigin, cropSize,
                            originPoint, imageUnitsPerEm, angle, opacity);
    fi
enddef;
```

The macro calls the add-in's hook only when previewing. Native MF runs
without that hook ignore the backdrop declaration. The add-in receives
values evaluated by MF, including variables and expressions.

Macramé's shared library, Macrame.me, already supplies this definition;
users of that library need not define it again. No Macramé library is
required by the add-in. A source that does not use the backdrop macro
needs no additional definition.

## Register a reference image

Call the macro within the glyph that should have a backdrop:

```metafont
mebackdrop("specimens/U0041.svg", (210,297), (33.5,69), (105,109.2),
            (49.640294,153), 105, 0, .45);
```

Use an image from your own workspace and adjust the calibration values to
match it. The typeface must declare a positive MF design size (for example,
`font_size 10pt#;` before the glyph definitions). One backdrop per glyph
is supported. Multiple glyphs may use
the same specimen image with different viewports and registration points.

Arguments:

1. Image path, relative to the file making the declaration. The image must
   be within the workspace. PNG, JPEG, WebP and SVG up to 8 MiB.
2. Full image size, in image coordinates (pixels for raster; viewBox units
   for an SVG with a zero-origin viewBox).
3. Crop top-left, in the same image coordinates.
4. Crop width and height.
5. Position in the image corresponding to the glyph construction origin.
6. Image units per em.
7. Rotation in degrees, positive anticlockwise in glyph space, about the
   construction origin.
8. Opacity from 0 to 1.

The original image is loaded as an inert browser image. The nested SVG
viewport clips it without editing the original image. The whole group is
transformed together, including the crop; it follows glyph zoom and pan.
SVG image mode does not execute SVG scripts or load external resources.
The specified full image size should match the image aspect ratio.

Save the source, refresh, and move the cursor into the glyph. The Backdrop
option in the eye menu hides the reference separately from Pictures,
Paths, Labels and Box lines.

If an error is detected in the calibration or while loading a backdrop,
the diagnostic appears in the Glyph Preview title bar, with the original
source filename first. Glyph geometry remains visible; only the unavailable
backdrop is omitted.

## Qualification

- Check reference images against the glyphs at the baseline and known
  points; known design differences should remain visible, not normalised.
- Check that only the declared crop shows, and pan and zoom remain registered.
- Change the rotation to 15 degrees and confirm anticlockwise rotation around
  the declared image origin; restore the original rotation.
- Toggle Backdrop and Pictures independently; move to a glyph without a
  backdrop declaration.
- Save a second calibration and refresh; the new position must appear.
- Test filenames with spaces, and a missing image.
- Verify that an existing kerning pair remains unchanged.
- Confirm that a standalone MF source using the macro above runs normally
  both in native MF and with the add-in's preview instrumentation.
