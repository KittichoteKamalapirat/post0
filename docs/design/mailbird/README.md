# Mailbird for Rive

`mailbird-rive.svg` is a vector redraw of the approved flying mailbird icon. It uses flat fills, circles, ellipses, a rounded rectangle, and a few short closed Bézier shapes. There are no gradients, filters, masks, embedded images, or text objects.

The SVG groups are named for import and animation: `background`, `tail`, `wing`, `body`, `strap`, `satchel`, `cap`, `eye`, and `beak`. The bill also has separate `upper-beak` and `lower-beak` groups for opening the mouth. The `data-pivot` values are suggested rotation origins in the 1024 × 1024 artboard; set the origins in Rive after import. For a simple loop, rotate `wing` around (444, 648), bob `bird` vertically, rotate `satchel` around (401, 747), and rotate `cap` around (620, 466). Keep `background` static.

The design follows the principles described in [Duolingo's shape language article](https://blog.duolingo.com/shape-language-duolingos-art-style/): few readable vector shapes, a clear silhouette, bright color, and a playful exaggerated bill. The article is an explanation of their style, not a formal geometry specification; this is an original gull character rather than a Duolingo asset.
