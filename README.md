# Gothic Ornament

Gothic buildings of cut, folded, and stacked paper, drawn in ink and watercolor by code. Every number makes another piece, and you can watch it being drawn.

**Open it here: [kevintngo.github.io/gothic-ornament](https://kevintngo.github.io/gothic-ornament/)**

<table>
  <tr>
    <td><a href="pictures/city-306.jpg"><img src="pictures/small/city-306.jpg" alt="City 306: red towers in front of a sky that glows from gold to pink"></a></td>
    <td><a href="pictures/stairs-23.jpg"><img src="pictures/small/stairs-23.jpg" alt="Stairs 23: blue winding stairs seen from above, with lit windows around them"></a></td>
    <td><a href="pictures/folds-315.jpg"><img src="pictures/small/folds-315.jpg" alt="Folds 315: an orange and turquoise ceiling of folded paper with small white flowers"></a></td>
  </tr>
  <tr>
    <td><a href="pictures/vault-303.jpg"><img src="pictures/small/vault-303.jpg" alt="Vault 303: six blue pillars whose red fans spread across the ceiling"></a></td>
    <td><a href="pictures/cathedral-304.jpg"><img src="pictures/small/cathedral-304.jpg" alt="Cathedral 304: a blue-green church with a red carpet that leads to a golden window"></a></td>
    <td><a href="pictures/window-310.jpg"><img src="pictures/small/window-310.jpg" alt="Window 310: white stone bars around a great round window, in a purple frame"></a></td>
  </tr>
  <tr>
    <td><a href="pictures/labyrinth-309.jpg"><img src="pictures/small/labyrinth-309.jpg" alt="Labyrinth 309: a round labyrinth that goes from blue through red to gold"></a></td>
    <td><a href="pictures/rose-8.jpg"><img src="pictures/small/rose-8.jpg" alt="Rose 8: green and gold petals with small red windows in them"></a></td>
    <td><a href="pictures/doorway-305.jpg"><img src="pictures/small/doorway-305.jpg" alt="Doorway 305: red and purple arches around two golden windows"></a></td>
  </tr>
  <tr>
    <td><a href="pictures/city-26.jpg"><img src="pictures/small/city-26.jpg" alt="City 26: purple towers in front of a sky that glows from lime green to red"></a></td>
    <td><a href="pictures/stairs-310.jpg"><img src="pictures/small/stairs-310.jpg" alt="Stairs 310: red winding stairs in a green tower, seen from above"></a></td>
    <td><a href="pictures/folds-9.jpg"><img src="pictures/small/folds-9.jpg" alt="Folds 9: black, gold, and red petals folded into a square ceiling"></a></td>
  </tr>
  <tr>
    <td><a href="pictures/vault-12.jpg"><img src="pictures/small/vault-12.jpg" alt="Vault 12: blue fans that spread from four purple pillars in the corners"></a></td>
    <td><a href="pictures/cathedral-4.jpg"><img src="pictures/small/cathedral-4.jpg" alt="Cathedral 4: a red church behind two open doors with colored windows"></a></td>
    <td><a href="pictures/window-305.jpg"><img src="pictures/small/window-305.jpg" alt="Window 305: a gold window with red glass under a crown of red and gold leaves"></a></td>
  </tr>
  <tr>
    <td><a href="pictures/labyrinth-22.jpg"><img src="pictures/small/labyrinth-22.jpg" alt="Labyrinth 22: a square labyrinth that goes from green to gold"></a></td>
    <td><a href="pictures/rose-4.jpg"><img src="pictures/small/rose-4.jpg" alt="Rose 4: purple petals around a blue-green heart"></a></td>
    <td><a href="pictures/doorway-15.jpg"><img src="pictures/small/doorway-15.jpg" alt="Doorway 15: green and purple arches around a wide flight of stairs"></a></td>
  </tr>
</table>

A program written in the [Blood](https://github.com/anomalyco/blood) language designs every piece, lights it, and works out each pen stroke and each wash of color. The page then draws them. It uses no photos and no image generator.

## Use the page

- **Draw another** makes a new piece. Choose a kind to get only that one.
- To see a piece again, type its number and press **Go**. The same number always gives the same piece.
- Click or tap the drawing to look closer. Then drag to move, and scroll or pinch to zoom. The buttons under **Look closer**, the magnifying glass, do the same.
- **Save** gives you a square picture: 3000 × 3000 on a computer, 2048 × 2048 on a phone.
- **Share** gives you a link to exactly this piece.
- **Stop motion** shows each piece at once and keeps it still.
- Keys: the right arrow draws another piece, and the left arrow goes back. After **Look closer**, the arrows move the drawing, `+` and `-` zoom, and `Esc` steps back.

## The nine kinds

| Kind | What it is |
| --- | --- |
| Cathedral | A church you look into, a dozen sheets deep, with the light at the far end |
| Doorway | Arches inside arches that lead to a window, a hall, or a flight of stairs |
| Window | Thin bars of stone that divide again and again, in front of colored glass |
| City | A town of pointed towers, dark up close and bright far away |
| Stairs | Winding stairs in a tower, seen from right above |
| Vault | The view straight up between pillars whose fans spread across the ceiling |
| Folds | A star-shaped ceiling whose fields are folded in like paper, or out toward you |
| Rose | Ring after ring of petals, each deeper than the last |
| Labyrinth | One path without a dead end, cut into the paper ring by ring |

The number also decides the frame and the colors. There are 25 color schemes, and each piece mixes its own colors from one of them. **Draw another** picks from 99,999 numbers for each kind, and you can type numbers up to 999,999,999.

## Accessibility

The page is built to meet [WCAG 2.2](https://www.w3.org/TR/WCAG22/) at level AAA:

- Text has a contrast of at least 7 to 1.
- Everything works with only a keyboard, and with single clicks or taps. Nothing needs dragging.
- Every control is at least 44 × 44 pixels and shows a clear ring when it has the focus.
- Screen readers get a description of each piece with its colors, and hear when something changes.
- Motion can be stopped, and stays off for people who have turned it off on their device.
- The page still works at 400% zoom, with large text, with wide text spacing, and in high contrast mode.

It was checked with [axe-core](https://github.com/dequelabs/axe-core) and with tests of its own, not by an outside auditor. If something doesn't work for you, please [open an issue](https://github.com/kevintngo/gothic-ornament/issues).

## Build it

The finished page is in this repository, so you can also open `index.html` from your disk. To build it again, you need Blood 0.0.26 and LLVM's `wasm-ld`, which comes with `brew install lld` on a Mac.

```sh
./build.sh                       # everything, in about a minute
./build.sh page                  # only the page
./build.sh pictures stairs-77    # only the pictures you name
```

## Files

- `src/families/`: the nine kinds, one file each.
- `src/`: what they share. `plies.blood` stacks the sheets of paper and `light.blood` lights them. `hatch.blood`, `outline.blood`, and `shine.blood` are the pen, `wash.blood` is the brush, and `palettes.blood` has the colors.
- `page/`: what the website loads. `pen.js` is the Blood code, built as WebAssembly. `gothic.js` asks it for a piece and draws the strokes and washes.
- `pictures/`: the eighteen pieces above at 4096 × 4096, and one sheet with all nine kinds.

## Add a kind

Each kind is one function that takes a number and builds a piece. All its choices come from dice rolled with that number, so a change to the order of the rolls changes every piece of that kind.

1. Put the function in a new file in `src/families/`.
2. Add its name to `KINDS` and to `make` in `src/list.blood`.
3. Add its name and a short description to `KINDS` in `page/gothic.js`.

Two rules for new pieces: nothing may reach the edge of the square, and a pattern that turns never has exactly four arms, because that can look like a swastika.

## Where the ideas come from

Late gothic stonework, above all fan vaults and the folded "diamond" vaults of Saxony and Bohemia. For the paper: [Eric Standley's cut-paper windows](https://www.thisiscolossal.com/2014/08/eric-standley-laser-cut-paper-windows/), [paper tunnel books](https://www.thisiscolossal.com/2025/02/shelley-aldrich-tunnel-books/), and [Matt Shlian's folded paper](https://www.thisiscolossal.com/2017/01/new-geometric-paper-sculptures-from-matthew-shlian/). None of their designs were copied.

## License

[MIT](LICENSE)
