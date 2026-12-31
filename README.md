# Vessel Studio 3D

Vessel Studio 3D is a browser app that grows blood vessels, roots, coral and trees in 3D by space colonization (Runions, Lane and Prusinkiewicz 2007).

- Attractors are scattered through a model or over its surface. Each one pulls on the nearest vein that can see it, and veins grow toward them a step at a time until every attractor is reached.
- **Inside**, veins fill a closed model, like vessels in an organ or a tree in its crown. **On the surface**, they grow across the skin and stay on it, like vessels over a heart or roots round a pot.
- Grow one system, or two or three together. Two can **join**: an inlet tree and an outlet tree grow toward each other and meet, so the network runs from inlet to outlet (mutual tree attraction, Kinstlinger et al. 2020). Two or three can **interweave**: they fill the same space and never touch.
- Veins thicken toward their roots by Murray's law.
- **Min rise** makes every vein climb at least a set angle, as a plant holds its branches at an angle to gravity, so the veins print with no supports. Measurements shows how a design prints: its flattest rise, its balance, its footprint and its height.
- **Smooth centre lines, Smooth taper and Fillets** give a grown tree clean joints, like Rhino's MultiPipe: veins without zig-zag, an even taper, and collars where branches leave their trunks.
- Use one of seven built-in models, or open your own STL, or shape a tree in **Tree mode**: a Fir, Goblet or Round crown from a few measurements, with roots across the bed, set up to print with no supports.
- **Forks: Rhino** builds the tubes exactly as Rhino's MultiPipe (the Grasshopper component) does, with its own inputs: SizePoints, NodeSize, EndOffset, StrutSize, Segment, KinkAngle, CubeFit and Caps. It first runs each vein through a smooth spline, with rings spaced to the tube's width, so grown veins make smooth tubes (1.20.0).
- **Curves first, then the surface.** The veins are a network of curves, drawn as lines with a dot at each node, where three or more meet, and a ring at each open end. Refine them (smooth, resample and bevel them, compare them with the curves as they grew, and check and clean them up in one click), then turn on the **Surface**: smooth SubD tubes built round the curves as Rhino's MultiPipe builds them, with its settings (Node, Strut and End size, Joint size, Segment, Kink angle, Cap type, Fit and the subdivision level). It builds again as you change them, or the curves.
- Export the veins to print as smooth SubD tubes, like Rhino's MultiPipe, or as one solid that never crosses itself (STL, OBJ, or 3MF with a coloured part for each system). Export the smooth tubes as NURBS solids for CAD apps (STEP), their SubD net, all quads, to keep editing them in Rhino, Blender or Fusion (OBJ), the centre lines with their widths (OBJ), or a picture (PNG).

It is the 3D companion of [Vessel Studio](https://github.com/gil336699/vessel-studio), which grows veins inside 2D shapes.

**Use it online:** https://gil336699.github.io/vessel-studio-3d/

![Vessel Studio 3D in use: Speed is set to 1, and vessels grow through a see-through kidney from the dent where they enter; Inlet to outlet grows a red and a purple tree from the two ends of a lens until they meet and join; Surface vessels grow over a heart; Gil's woven vase, weave.stl, is opened and vessels grow over its surface; and the veins are exported as a watertight STL of 1,168,784 triangles. Growth plays at the app's real speed for Speed 1, about 60 steps a second.](docs/demo.gif)

[Watch the demo as a video](https://github.com/gil336699/vessel-studio-3d/releases/download/v1.0.0/vessel-studio-3d-demo.mp4) (MP4, 1920 × 1080, 29 seconds, recorded with 1.0.0).

![The eight presets, grown in the app: Organ vessels fill a kidney from its dent; Tree climbs a trunk into its crown; Coral wanders through a ball; Surface vessels run over a heart; Lattice joins into a net over a vase; Roots round a pot grow down from the rim; Inlet to outlet joins a red and a purple tree inside a lens, with the joins in yellow; Two interwoven fills the same lens with two systems that never touch.](docs/presets.png)

## Run

```bash
git submodule update --init
npm ci
npm run dev
```

Open the address it prints, usually http://localhost:5173/. Use Node 22 or newer. The first line fetches [hippo-pipe](https://github.com/gil336699/hippo-pipe), the MultiPipe engine behind Forks: Rhino, its SubD core and the STEP writer, which lives in its own repository (`vendor/hippo-pipe`, pinned to a release) so other apps use the same engine; Remesh Studio does. Its tests, on Rhino's own nets, and the notes on how each rule was found are there.

## Publish

GitHub Actions runs lint and the tests, then builds the app and publishes it to GitHub Pages, on every push to `main` (`.github/workflows/pages.yml`). If a check fails, the live site stays as it was. Pages was turned on once with `gh api -X POST repos/gil336699/vessel-studio-3d/pages -f build_type=workflow`. The build uses relative paths (`base: './'`), so it also works from any other folder or host.

## Layout

- **The model** fills the window, and everything else floats over it on glass. Drag to orbit, right-drag to pan, and scroll to zoom.
- **Left:** tabs.
  - **Model:** Inside or On the surface, the model and its size, the attractors and the roots.
  - **Grow:** presets, systems, growth; Refine curves: Leave out stubs, Smooth centre lines, Resample, Bevel corners and Compare; and Check the curves, with Clean up.
  - **Surface:** Show the surface, the curves over it, Smooth or Solid tubes, Detail and a flat base; the sizes (Murray's law, Even, or Node and strut); MultiPipe's settings for Smooth tubes; fillets and smoothing for Solid tubes.
  - **Look:** colours and how the model is drawn.
  - **Export:** STL, 3MF and OBJ to print; STEP NURBS for CAD; the OBJ SubD net; OBJ centre lines; pictures and projects.
- **Top:** the stage, **Curves** or **Surface** (5). Then the Roots tool, with a button for each system when there are two or three. Then switches for what's shown (Veins, Attractors, Model, Roots), Fit, and the Front, Side and Top views.
- **Bottom:** the dock, with Grow or Pause, Step, Reset, the status, and Undo and Redo.
- **Right:** measurements: the model's size and volume or area, vein points, forks, ends or joins, loops or dead ends, the closest gap between systems, roots, attractors left, the total length of the veins drawn and exported, the widest vein, steps and speed. Once growth pauses, **To print** adds the flattest rise, the segments under 45°, the balance, and the tubes' footprint and height.
- On a tablet the panels sit side by side below the model, and so does the quick start on a first visit. On a phone everything is in one column, with the model first.

## Help in the app

- Hover over any control, or focus it with the keyboard, to see what it does, with its shortcut. Each measurement explains itself the same way.
- A control that can't be used says why. Grow with no root says "No roots yet: click the model with the Roots tool (O) to add one", and Pull toward says to set Pull above 0 first.
- A three-step quick start shows on the first visit. The **?** button lists every shortcut, says which version is open and brings the quick start back.
- When growth stops, the status says why and what to try. A few attractors left is normal ("all but 10 of 3,000 attractors are reached; no vein has a clear path to the rest"). When most are left, it says the model may be too thin or the roots boxed in, and what to change. With Min rise on, it says the rest can't be reached climbing that steeply, and that a lower Min rise or a root further down reaches more.
- Opening a project over grown veins that aren't saved asks first, in the app's own dialog. Closing or reloading the page asks too, in the browser's. A dot by the title shows unsaved changes. Undo brings the veins back after Reset.
- Tips too thin to print are flagged on the Surface and Export tabs. Under 0.8 mm suits only resin printers, and under 0.3 mm is too thin for most printers.
- A page left open while the site is updated can miss a file it needs for the surface or an export. The app then says to save the project, reload and open it again.
- The browser's Back closes an open dialog first.
- Opening an STL reports its triangles, its size and whether it is closed or open. An open model grown Inside has its openings capped flat, and the status says so. A model under 20 mm or over 1 m asks you to check its size, as STL files carry no units.

## Workflow

1. **Choose where veins grow** on the Model tab: Inside, On the surface or Tree. Pick a built-in model, or open your own STL; in Tree mode, shape the crown and the roots instead.
2. **Pick a preset** on the Grow tab. Each sets the growth and a look, with its lengths fitted to the model's size from a 100 mm reference. A preset brings its own model, unless you've opened an STL of your own: then it keeps yours. On your STL, the roots go where it suits best: the deepest point inside, the point farthest from an open rim, or the top of a closed model. Lattice and Roots round a pot put six roots along the rim, or round the top of a closed model.
3. **Place roots** if you like: press O for the Roots tool and click the model. Inside, a root enters where you click, as an artery enters an organ. Choose **In the middle** (or Shift-click) to start it deep inside instead. With two or three systems, pick A, B or C first.
4. **Grow:** press Space, or Grow. Growth settings change live while veins grow. Settings that place the attractors again start the veins over: the attractor settings, Where veins grow, the systems, and a new model or size.
5. **Refine the curves** on the Grow tab: Leave out stubs, Smooth centre lines (Amount and Iterations), Resample and Bevel corners. The view shows the network as curves, its nodes as dots and its open ends as rings, and Compare (6) shows the shaped curves over the curves as they grew. **Check the curves** lists what may give MultiPipe trouble, marks it in the view, and **Clean up** fixes what it can in one click.
6. **Turn on the surface:** Surface above the model, or 5. Tune it on the Surface tab: the widths by Murray's law, even, or Node and strut, and MultiPipe's settings. It builds again whenever the curves or a setting change.
7. **Export** on the Export tab, or save a project to carry on later exactly where it stopped. Colours are on the Look tab.

### Printing

- **Print with no supports:** set **Min rise** (Grow tab) to 45°, and put the roots at the bottom, since veins can only climb. Every step then climbs at least 45° from level, the angle most printers build without supports. **To print** in Measurements checks it once growth pauses: Under 45° reads 0. The MakerWorld contest's grown jewelry tree was made this way and sliced with no supports.
- **To print** also gives the **balance**: how far the veins' centre of mass sits from the upright line through the middle of the roots, each tube weighing its length × its radius². Near 0, a tree stands steady on its trunk. **Footprint** and **height** are the tubes' own, as they print.
- **Smooth centre lines** (Grow tab), **Smooth taper** (Surface tab) and **Fillets** (Surface tab, Solid tubes) make a grown tree print with clean joints: see Controls. The contest tree used all three, with Min rise at 45° and Flat base.
- **Flat base** (Surface tab) cuts the tubes flat at the middle of the lowest vein, so the veins lying lowest, such as a trunk's foot, sit flat on the bed instead of on a round edge. Solid tubes are cut on their grid. Smooth tubes have what lies below pressed flat onto the base, so the file stays closed. It's off when surface veins print with the model, whose own base stands on the bed.
- **Tubes: Smooth or Solid.** Smooth, the default, builds SubD tubes, like Rhino's MultiPipe: a clean net of quads round the veins, subdivided into a smooth surface. Each vein keeps its width along straight and tapered runs (within 1.5 %), forks blend smoothly, and files are lighter (the heart's veins: 737,728 triangles, made in 0.1 s). Where two tubes pass through each other, the smooth surface crosses itself there; your slicer joins them as it slices, and the heart's veins sliced with no warnings. Solid builds every tube together on a fine grid, as before 1.2: one watertight solid that never crosses itself, in a larger file (1,016,340 triangles, 3.1 s).
- **STL** holds the tubes, in millimetres, closed. **OBJ** holds the same closed mesh, each system its own object.
- **3MF** holds the same tubes with their colours. Interwoven systems are each their own part, for multi-colour printers.
- **On the surface**, choose **Veins alone** for a lattice, such as a lamp shade or a vase of veins, or **With the model** for the model with raised veins. With the model, the two are parts of one object, and the slicer joins them as it slices. An open sheet has no thickness, so it prints veins alone.
- **The underside stays clear.** On a closed model, veins don't grow on the skin it stands on, nor nearer the bed than the edge clearance, so it sits flat on the bed, and a part resting just above another, as a pot in its saucer, isn't joined to it by veins.
- **Detail** (Surface tab) sets how fine the tube surface is: Draft, Normal, Fine or Finest. With Smooth tubes, that is the subdivision level: how many times the net is subdivided, once to four times, each time making four quads of one. The Export tab estimates the triangles and the file size before you export.
- **Tip width:** about 0.8 mm for a filament printer with a 0.4 mm nozzle, about 0.3 mm for resin.
- **Edge clearance** keeps vein centre lines that far from the wall. To keep whole tubes inside the skin, make it more than half the widest vein near the wall.
- **Interwoven systems** keep at least the Gap between their tube surfaces with Solid tubes: tubes narrow where they pass closer. Smooth tubes can come a little nearer at a few spots, where the smooth surface rounds a bend: with a 0.6 mm Gap, the closest was 0.50 mm. Use Solid when the systems must never come nearer than the Gap.

### Tree mode

Choose **Tree** under Where veins grow, then press Grow. The tree grows up its trunk into a crown made from its measurements, climbing at 45° or more, and roots grow across the bed. With Solid tubes, the roots climb to the trunk's side. With Smooth tubes, they grow from four buttresses that meet in the middle of the trunk's foot, one smooth piece with the tree (1.22.0).

| Control | What it sets | Default |
| --- | --- | --- |
| Shape | Fir (a cone over a rising underside), Goblet (a cone opening up, rounded over the top) or Round | Fir |
| Height, Width | The crown's top above the bed, and its widest | 160 mm, 104 mm |
| Crown base | How far the underside rises from the trunk to its widest. Rising at least as far as it reaches out lets every branch grow at 45° | 45 mm |
| Trunk height, Trunk width | Bare trunk below the crown, and the room it grows up through | 8 mm, 14 mm |
| Roots, Spread, Count | Roots across the bed from the trunk's foot, how far they reach, and their attractors | on, 84 mm, 800 |

Choosing Tree also sets the growth (220 attractors, kill distance 14 mm, segment 3 mm, Keep heading 0.55, Pull 0.15 up, Wiggle 0.02, Min rise 45°, tips 3 mm, widest 12 mm, Murray's exponent 2, scaled to the crown's height), smooth centre lines and taper, and, on the Surface tab, Solid tubes with Fillets and Flat base. These are the values of the contest's jewelry tree. Leaving Tree mode, for Inside, On the surface or a preset, turns Min rise off again (1.13.1), and Smooth centre lines, Smooth taper, Leave out stubs and Stub length go back to how they start (1.23.5); the other growth values stay until a preset sets them. The print setup on the Surface tab (Smooth or Solid tubes, Fillet size, Surface smoothing, Even remesh and Flat base) is kept apart for Tree mode, so going there and back leaves your other designs' setup as it was (1.23.5). With Solid tubes, each root climbs to the trunk at 48–66°, each at its own height, and the trunk's foot widens by half into a collar. The roots take their widths from the same Sizes (Surface tab) as the crown, at 0.53 of them, as the contest's tree had 1.6 mm roots under 3 mm tips: Tip width, Widest and Murray's exponent change the roots too (1.22.0). **Fit to height** (Export tab) scales the print to your printer's height.

### Preview and smoothing (1.6.0)

**Preview print** (since 1.11.0, the Surface stage, key 5) shows the printable tubes in the view, as set below it, at Draft detail; it builds again in the export worker when a setting changes. For Solid tubes, **Fillet size** (0–1.5 of the thinner vein's radius) rounds the forks and the trunk's foot, **Surface smoothing** (0–10 passes) takes out grain, and **Finest** detail suits big prints. For Smooth tubes, **Joint size** (0–1, 0.5 to start) softens the forks. **Stub length** (Grow tab) leaves out longer twigs. In Tree mode, **Climb from**, **Climb to** and **Collar** (Solid tubes) set how the roots meet the trunk.

| Preset | Preview, Smooth | Solid | Solid with fillets |
| --- | --- | --- | --- |
| Organ vessels | 0.1 s | 1.6 s | 3.7 s |
| Tree | 0.1 s | 1.6 s | 4.1 s |
| Coral | 0.2 s | 4.5 s | 9.2 s |
| Surface vessels | 0.1 s | 2.0 s | 4.4 s |
| Lattice | 0.1 s | 2.7 s | 5.9 s |
| Roots round a pot | 0.1 s | 2.2 s | 5.0 s |
| Inlet to outlet | 0.1 s | 0.8 s | 1.4 s |
| Two interwoven | 0.2 s | 3.2 s | 6.6 s |

Grain, the mean angle between neighbouring faces (lower is smoother): Gil's 1.5.0 trees 9.9° (180 mm) and 11.1° (391 mm); with 1.6.0, Normal, fillet 0.6 and 4 passes: 9.6° and 8.6°; Fine (or Finest for 391 mm), fillet 0.8 and 6 passes: 6.3° and 5.6°. All watertight and in one piece.

### Even remesh (1.7.0)

**Even remesh** (Export tab, Solid tubes; on in Tree mode) rebuilds the skin's triangles evenly with Remesh Studio's engine: [pmp-library](https://www.pmp-library.org)'s isotropic remeshing (MIT), built to WebAssembly (`src/engine`). The size is 3/4 of the grid spacing; edges sharper than 60°, such as the flat base's rim, stay. On Tree mode's default tree at Fine with fillet 0.6:

| Skin | Triangles | Grain | Sharp creases above the bed | Closed, pieces |
| --- | --- | --- | --- | --- |
| Solid, 1.6.0 | 307k | 6.39° | 38 | yes, 1 |
| Solid at Finest, 8 passes, Even remesh | 1.03M | 3.21° | 2 | yes, 1 |

### Solid tubes, twice as fast (1.23.6)

The same surface to the last bit, in less than half the time. In Chrome (production build, the middle of three runs; the last row was run once):

| | 1.23.5 | 1.23.6 |
| --- | --- | --- |
| Tree mode's tree, finished surface (425,580 triangles) | 17.8 s | 8.1 s |
| The same tree, first draft | 1.1 s | 0.7 s |
| The same tree, STL export (the same file, byte for byte) | 15.6 s | 7.1 s |
| Organ vessels, 600 attractors, Fillets and Even remesh (1.14M triangles) | 41.5 s | 17.8 s |

- **The grid** (`src/lib/tubes.ts`): each vein is measured only as far as it can change the skin. With fillets that reach grows with the number of veins that meet, as one fillet feeds the next.
- **Even remesh** (`src/engine`): the search for the nearest triangle starts from the point's last one, normals that would be overwritten aren't worked out, and the later sweeps visit only the edges near a change.
- **Checked** on 60 cases (one vein, a bend, a fork, a loop, touching tubes, six presets and five trees; with and without Fillets, Flat base and Even remesh), the old code against the new. Tests keep fingerprints of 1.23.5's results.
- **Held to the old answer (1.23.8):** where a surface has needle-thin triangles (about 100 million times longer than they are high), the quick search could pick another triangle than pmp's own, and give another mesh. No surface the app made in the checks has any: the thinnest of 1.23.7's is 13,000 times longer than it is high. The quick answer is now used only where pmp's own search is sure to end at it (`search_near` in `src/engine/pmp-remesh.patch`); elsewhere pmp's search runs, about once in 4 million. `src/lib/samebits.test.ts` holds 36 difficult remeshes to 1.23.5's results.
- **Two triangles back to back (1.23.8, from Remesh Studio 1.14.3):** pmp splits an edge by joining the new point to the third point of each of its two triangles. Where two triangles lie on the same three points, that is one point, joined twice, which nothing after it expects: edges ended up shared by four triangles, or the remesh hung. The patch leaves such an edge whole. In this kind of mesh a pair is always a loose speck of its own, and none of 2,035 surfaces the app made has one (`src/lib/pairs.test.ts`).

### A clean flat base (1.23.7)

Solid tubes with Flat base and Even remesh left folded slivers along the base's rim: triangles turned back over their neighbours. They are gone, and more of the base lies on the bed. A fold is an edge where the surface turns by more than 160°; crossings are pairs of triangles that pass through each other. The outline is the area the tubes themselves cover at the bed's height, without fillets.

| 1.23.6 → 1.23.7 | Folds | Crossings | Base on the bed (mm²) | Outline (mm²) |
| --- | --- | --- | --- | --- |
| One vein, leaning 20° from level | 9 → 0 | 11 → 0 | 4.3 → 8.2 | 9.2 |
| A fork lying on the bed | 22 → 0 | 4 → 0 | 46.9 → 48.7 | 49.8 |
| A trunk with roots | 19 → 0 | 35 → 0 | 77.7 → 83.9 | 82.8 |
| Lattice | 425 → 0 | 305 → 0 | 17.0 → 238.0 | 251.7 |
| Tree mode's tree, Normal | 675 → 0 | 428 → 0 | 1,548 → 1,666 | 1,702 |
| The same tree, Fine | 21 → 0 | 46 → 0 | 1,467 → 1,689 | 1,702 |

- **The cause:** the grid presses every corner within half a cell of the bed onto it, and where the bed fell between the grid's layers was chance. Sometimes two layers were pressed into one, which folded; sometimes too little was, and the base stood a little above the bed. The bed now always lies halfway between two layers, so exactly one is pressed (`src/lib/tubes.ts`).
- **The rim** is put on the tubes' outline before Even remesh as well as after it, and stays in place during it. A move that would turn a triangle over is taken back (`src/lib/snap.ts`, `src/lib/even.ts`).
- **Checked** on 32 flat-base cases, from one vein to whole trees (2,893 folds → 1), and on 200 random root networks (5,851 → 3; crossings 8,180 → 0). All are closed, in one piece where they were, and flat on the bed. 45 designs without a flat base are the same bit for bit. In Chrome it takes no longer than before: Tree mode's surface 7.5 → 7.3 s, the middle of three runs.

### Even remesh in half the memory (1.23.9)

Even remesh ran out of its 2 GB on the largest skins, and said only "std::bad_alloc". It now needs less than half as much and gives the same surface, to the last bit. The design that failed is Surface vessels at 600 attractors, Solid with Even remesh, Finest (2,739 segments, a skin of 1,974,448 triangles). In Chrome (production build, three runs each):

| | 1.23.8 | 1.23.9 |
| --- | --- | --- |
| That design on the Surface tab | failed after 12.0 s | 5,661,790 triangles in 80.4 s: "too many to draw: export to see it" |
| Its STL | failed after 9.9 s, no file | 283 MB, watertight, in 79.3 s |
| Its engine memory | stopped at 1,701 MB; needs 2,877 MB | 1,238 MB |
| Tree mode's tree, finished surface (428,538 triangles) | 7.6 s, 239 MB | 7.6 s, 98 MB |
| The same tree, STL export (the same file, byte for byte) | 6.2 s, 239 MB | 6.2 s, 98 MB |
| The same tree at Finest, STL export (1,172,824 triangles, the same file) | 17.6 s, 664 MB | 17.4 s, 255 MB |

Times are the middle of the three runs; the engine's memory came out the same in all three. What the old engine needs was measured in Node, with its limit raised to 4 GB. The whole tab peaks at 1.7 GB for that surface and 2.3 GB for its STL.

- **The need** is now 626 to 690 bytes for each of the skin's triangles, where it was 1,460 to 1,750. The grid's 24 million points give at most about 2.3 million triangles on real designs, and 2.9 million on the densest of 400 random shapes; 2 GB is enough for about 3.1 million. So every skin the grid can make fits, and neither a coarser grid nor a higher limit is needed.
- **Where it went** (`src/engine/pmp-remesh.patch`): pmp's arrays doubled as they grew and were copied to shrink, so each needed its room two or three times over, and left holes nothing later fitted in. They now grow and shrink in place, with room for the new points set aside before the edges are split. The copy of the whole mesh kept to measure against is gone, the search tree is built in its final form, and tidying up after each step maps only what moves.
- **Where a device has less to give,** as a phone may, it says so and what to change: "There isn’t enough memory here to even out its 1,974,448 triangles. Choose a lower Detail, or turn Even remesh off." Tried in Chrome with the engine held to 800 MB.
- **Checked** against 1.23.8's engine: 328 surfaces the app made, 11 of its largest (up to 2.23 million triangles; those 1.23.8 can't finish, against its engine with a 4 GB limit), and 12,000 remeshes of random shapes, with and without needle-thin triangles. All are the same bit for bit. `src/lib/evenmemory.test.ts` holds the memory for each triangle, and the message.

### Snap to the tubes and tidy roots (1.8.0)

Even remesh also snaps the Solid skin onto the tubes' true surface on thin tubes away from joints (before the remesh), and the flat base's rim onto their outline (after it, and since 1.23.7 before it too). Leave out stubs, on in Tree mode, also tidies the roots on the bed: side twigs shorter than three times their root's radius and tips turning back over 45° go, and a root shorter than its climb runs along the bed into the trunk's foot. Measured on Tree mode's tree (1.7.0 → 1.8.0, Normal unless said):

| Tree | Off the tubes (mm) | Face angle | Stub twigs | Hooks | Short climbs | Welded, pieces |
| --- | --- | --- | --- | --- | --- | --- |
| 180 mm | 0.075 → 0.025 | 7.3° → 4.2° | 14 → 0 | 9 → 0 | 0 → 0 | 0 problems, 1 |
| 180 mm, Fine | 0.026 → 0.012 | 4.8° → 3.2° | 14 → 0 | 9 → 0 | 0 → 0 | 0 problems, 1 |
| 180 mm, Draft | 0.111 → 0.060 | 17.1° → 7.7° | 14 → 0 | 9 → 0 | 0 → 0 | 0 problems, 1 |
| 160 mm, Fit to height 391 mm | 0.137 → 0.063 | 5.7° → 4.1° | 14 → 0 | 9 → 0 | 0 → 0 | 0 problems, 1 |
| 180 mm, 300 roots | 0.074 → 0.033 | 8.6° → 5.5° | 25 → 1 | 16 → 0 | 0 → 0 | 0 problems, 1 |
| 180 mm, 40 mm Root spread | 0.037 → 0.038 | 10.3° → 10.2° | 15 → 0 | 9 → 0 | 11 → 0 | 0 problems, 1 |

Off the tubes and face angle are measured on veins under 2 mm across (under 3 grid cells at 391 mm), away from joints. The real app's export of Tree mode's tree (production build): 405,466 triangles in 14.4 s, watertight and one piece when welded (1.7.0: 413,704 in 24.2 s).

### STEP NURBS (1.9.0)

**STEP NURBS** (For other apps) saves the smooth tubes as NURBS solids for CAD apps, with no Rhino step in between. Each quad of the SubD net becomes one bicubic B-spline face, by Loop and Schaefer's patches:

- Where the net is regular, the face is the smooth surface exactly.
- Next to a star point, where three, five or more quads meet, it is a close fit.
- Neighbouring faces share their edges, so each closed piece is one solid.
- With Cap type None, an open end is the smooth surface's own edge, so the STEP ends where the STL does (1.16.2). On the first design at 600 attractors, the STL's open rim lies on the STEP's open edges in OpenCascade (1.16.1 stopped 0.34 mm short on average, 0.87 mm at most).

A quick test rebuilt three MultiPipe examples from their paths. Each STEP was checked in OpenCascade 7.8, the CAD kernel inside FreeCAD:

| Shape | NURBS faces | STEP | In OpenCascade | Crosses itself |
| --- | --- | --- | --- | --- |
| A Y with an elliptical cross-section (the net squashed to 0.6) | 122 | 0.16 MB | one closed, valid solid, no free edges | no |
| Three arms from one node | 226 | 0.31 MB | the same | no |
| A mesh tree, two levels of forks | 210 | 0.28 MB | the same | no |
| Tree mode's tree, through the Export tab | 3,102 | 4.4 MB, made in 0.1 s | the same, 141.4 mm tall (with Fit to height at 180, its top 180 mm above the flat base, as the STL's, since 1.16.1) | about 1.6 % of the surface, where the roots climb the trunk |

Each solid's volume is within 0.7 % of the Smooth STL's. The STEP follows Fit to height as the STL does. It holds the veins only, and it has no flat base yet, so its undersides stay round. Where tubes pass through each other, the STEP crosses itself too. Solids that overlap can be joined in your CAD app; a network whose own tubes cross may not join, so use Solid tubes for printing.

### Joint size and roots for Smooth tubes (1.10.0)

**Joint size** (0–1) sets how soft the forks of Smooth tubes are, as MultiPipe's EndOffset does. Each branch's first ring sits further out past where it leaves its tube, so the blend is longer:

- 0 is the tightest fork, as before 1.10.0.
- 0.5, where it starts since 1.10.1, is a soft one.
- 1 is a long one.

The STEP and the OBJ SubD net use it too.

**Tree mode's roots** climb alongside the trunk with Solid tubes. SubD pipes can't join tubes that run alongside each other without crossing, so with Smooth tubes, and in every SubD net and STEP, each root now runs along the bed into the trunk's foot as a tube of its own. Measured on Tree mode's tree:

| | 1.9.0 (roots climb) | 1.10.0 (roots on the bed) |
| --- | --- | --- |
| Crossing pairs inside a piece | 1,514 | 0 |
| Pieces | 1 | 11: the trunk and crown, and 10 roots |
| STEP in OpenCascade | 1 solid that crosses itself | 11 valid solids; joined one at a time, 1 valid solid (1 shell, no free edges) |
| Preview print, Smooth tubes | built in 0.4 s | built in 0.4 s |

The pieces overlap at the trunk's foot. Your slicer joins them as it slices. In a CAD app, join them with Combine (Fusion) or BooleanUnion (Rhino). With Joint size at 0 to 1, the MultiPipe examples above stay one closed piece that never crosses itself.

**Since 1.22.0 the roots meet in the middle.** Seen from below, the ten root ends ringed the trunk's middle, none joined. Joining them there as they were doesn't work: MultiPipe gives a point the size of the widest vein there, so every root meeting the trunk starts as wide as the trunk. Ten roots there made a lump that crossed itself with Forks: Rhino, and with Grafted the trunk grew out of a thin root's side and narrowed to a neck. So with Smooth tubes the roots now grow from four seeds on a ring three trunk radii from the middle, none starting within 9 mm of the ring (so they set out outward, not along it), and each seed joins the middle of the trunk's foot by a spoke that narrows from the trunk's width to its own: four buttresses. Forks: Rhino builds them as one flared foot; Grafted runs two through and grows the trunk out of their top. Measured on 16 designs (6 seeds, crowns of 80 and 240 mm, Spread 60 and 120 mm, 400 and 1,600 attractors, Tip width 2 and 5, Widest 8 and 18), crossings under 20 mm above the bed:

| | 1.21.6 (each root its own tube) | 1.22.0 (buttresses) |
| --- | --- | --- |
| Pieces | 8–13 | 1 on every design, with both forks |
| Crossing pairs, Grafted | 1,738–3,369, between the pieces | 0 on every design |
| Crossing pairs, Forks: Rhino | 3,892–6,356 | 0 on 14 of 16; 103 and 127 on two, where a seed's first fork leaves its spoke |
| Open edges | 0 | 0 |

These are the surfaces as built, before Flat base. In the real app, on Tree mode's own tree with Flat base on (as Tree mode sets it), the STL is 1 closed piece with Grafted and no crossings at all (1.21.4: 11 pieces, 2,500 crossing pairs); with Forks: Rhino, 102 crossing pairs under 20 mm, every one from pressing the tubes flat onto the base (none without Flat base), against 5,060 (247 inside its pieces) in 1.21.4.

The STEP NURBS and the OBJ SubD net, which are built from Smooth tubes, have the buttresses even with Solid tubes in the view.

### Joint size at crowded forks (1.10.1)

Joint size moves each branch's first ring out along the branch, by up to 1.6 × Joint size × the branch's radius (0.8 of it at 0.5), past where the ring first clears the tube. The branch still grows out of the tube where it does at 0, and its ring never passes its tip.

In 1.10.0 the ring moved out until it sat that much further from the tube, measured straight out from it. A thick branch that leaves at a shallow angle runs beside its tube a long way, so its ring went far along it, merged into the tube till then. On the Tree preset, where the crown's main limbs leave the trunk at 10–20°, the top of the trunk flattened into a sheared plate. Measured at Joint size 0.5, grown and built at Normal:

| | 1.10.0 | 1.10.1 |
| --- | --- | --- |
| Volume against Joint size 0, the eight presets, the first design and Tree mode | −1.2 % to −8.9 % | −3.5 % to +0.2 % |
| Twigs turned into bumps beyond those at 0, on the first design | 230 | none |
| Crossing pairs inside a piece, Tree preset (2,909 at 0) | 4,344 | 3,577 |
| Crossing pairs inside a piece, Lattice (45,469 at 0) | 63,439 | 48,641 |
| Crossing pairs inside a piece, the six other presets and the first design | fewer than at 0 | fewer than at 0 |
| Volume lost where three limbs 9 mm across leave a 12 mm trunk at 10° | 24 % | 1 % |

Every design stays closed, in as many pieces as at 0. At 0 the tubes are the same as before. The MultiPipe examples are within 0.2 % of their 1.10.0 volume.

### Where Smooth tubes cross themselves (1.10.2)

Every preset, the first design and Tree mode were grown as the app grows them and built at Normal detail and Joint size 0.5. Each pair of triangles that crosses another in the same piece was traced back to the quad of the net that made it. 89 % of them are at forks: in the band from a branch's face on its tube to the branch's first ring, or in the border round that face. Two kinds of crowded fork made most of them:

- **A twig that leaves a branch while the branch is still inside its trunk.** A branch that leaves at a shallow angle runs inside its trunk for a while, more than 20 mm on Lattice. A twig that left it there had its face moved along the branch, past the branch's first ring, and its band ran from there back through the branch. Now, where its face would sit 4 or more of its radii from its fork, the twig grows out of the trunk instead, and its first ring clears both. Nearer in, its face still moves, as that crosses less.
- **A vein too short to clear the two tubes it joins**, where forks come a segment or two apart. Its one ring sat in its middle, inside both tubes. Where it runs on straighter into one of the two veins at its far fork than they run through each other, it now runs on into that one, and the other leaves it as a branch.

| Crossing pairs inside a piece | 1.10.1 | 1.10.2 |
| --- | --- | --- |
| First design | 4,340 | 3,254 |
| Organ vessels | 4,064 | 3,413 |
| Tree | 3,577 | 2,349 |
| Coral | 2,567 | 1,958 |
| Surface vessels | 843 | 740 |
| Lattice | 48,641 | 34,728 |
| Roots round a pot | 337 | 283 |
| Inlet to outlet | 40,771 | 39,557 |
| Two interwoven (both systems) | 12,701 | 11,229 |
| Tree mode | 0 | 0 |
| All | 117,841 | 97,511 (−17 %) |

At Joint size 0 they fall by 15 % (121,526 to 103,121), and at 1 by 17 % (127,073 to 105,666). No design crosses more than before at any of the three. Every design stays closed, in as many pieces as before. Volumes are within 1.1 % of before, except Lattice and the Tree preset, which hold 2 to 3 % more, as fewer of their forks sit inside one ring. Building the net takes about twice as long: 0.12 s instead of 0.06 s for the first design, whose preview builds in 0.7 s.

About half of what is left, 54,881 pairs, is where the veins' own tubes overlap: two veins that are not neighbours at a fork pass through each other. Inlet to outlet is mostly this: its two trees often run side by side, a thin vein inside a thicker one, joined by short links. Separate tubes cross there however they are built. Solid tubes build them as one solid instead. Growing the veins further apart (a longer kill distance or thinner veins), or a build that merges such tubes into one, would help. The other half is made by SubD: mostly Lattice's thick loop joins that run alongside their tubes, twigs whose faces move less than 4 radii, and branches that leave one point close together.

### Curves, then the surface (1.11.0)

![Vessel Studio 3D's two stages, on the first design, zoomed in. Left, Curves: the veins as a network of red lines, a dark dot at each fork and a ring at each tip. Right, Surface: the same veins as smooth red SubD tubes, with the curves drawn faintly over them in dark ink.](docs/two-stages.jpg)

The app works in two stages, as a MultiPipe workflow does:

1. **Curves.** The view shows the veins as a network of curves: a line for each vein in its system's colour, a dark dot at each node, where three veins or more meet, and a ring at each open end. Refine them on the Grow tab with Leave out stubs and Smooth centre lines.
2. **Surface.** **Curves | Surface** above the model, or 5, turns on the surface: the tubes built round the curves, as they will print. The curves stay on it in dark ink, dimmed to start (Show, Dim or Hide). It builds again whenever the curves or a setting change: a slow surface at Draft detail first, then as the STL will be half a second after the last change. Smooth tubes do this above Draft; Solid tubes with Even remesh, or at Fine or Finest, show the Draft grid without the remesh in about a second (Tree mode's tree: 1.1 s, then 17 s at Normal with Even remesh, 36 s at Fine). A change stops a build that's still running, without stopping an export. A Solid build that takes longer than a second and a half shows a progress bar under the stage buttons: the step it's on and about how long is left, planned from the grid's samples and the skin's triangles at this computer's speed, which it learns from each build. Exports show it too. While veins grow, the view shows round cones until growth pauses.

MultiPipe's settings for Smooth tubes are on the Surface tab, with the sizes and Detail. At their starting values the tubes are the same as before, bit for bit, on every preset, the first design and Tree mode.

| Setting | What it does | Starts at |
| --- | --- | --- |
| Width rule: Node and strut | MultiPipe's Node, Strut and End size: radii at the nodes, along the struts and at the open ends. A strut eases from a node's or an end's size to its own within twice the bigger of the two. | Murray's law |
| Joint size | How soft the forks are, as MultiPipe's EndOffset. | 0.5 |
| Forks | Grafted: the straightest pair of veins runs on through a fork, and the other vein grows out of its side. Shared: a fork of three veins of like width, with room round it, built as vessel models build a bifurcation, its three tubes sharing their last rings (1.17.0). Rhino: the whole net built as Rhino's MultiPipe builds it, with its own inputs (1.19.0, below). | Grafted |
| Ring points | 4, square rings; or 6, hexagon rings, rounder, in a net of about 1.7× the faces (1.19.0). | 4 |
| Node smoothing | With Shared forks: how round a shared fork's crotch is, 0 to 1. | 0 |
| Round joints | A branch at least half its trunk's width grows out of a whole face, square rather than short along the trunk, so its tube is round from the joint (1.18.0). | Off |
| Segment | How far apart the rings are along each tube, so how dense the net is. | Auto |
| Kink angle | A bend sharper than this turns at a mitred ring, stretched across the bend to keep the tube's width, with a ring on each leg far enough out to stay clear of it. The mitre is fitted, so the corner is sharp. | Off (180°) |
| Cap type | Round; Flat, a ring as wide just past the end, then a flat face; or None, open. | Round |
| Fit | The rings move so the smooth surface runs through the vein at each ring. A ring's limit takes a sixth of each neighbour's centre and four sixths of its own, so that is solved for. The rings round each fork, and beside each mitre, stay. | Off |
| Detail | The subdivision level, 1 to 4. | Normal (2) |

On simple veins, as the tests check them:

| | Before | 1.11.0 |
| --- | --- | --- |
| A 90° bend: how far the tube reaches past the corner, of a mitred square pipe's reach | 39 %, flowing round | 85 % with Kink angle |
| A 120° bend | folds through itself: 69 crossing pairs | none with Kink angle |
| A wave about as tight as the tube (radius 1 mm, swinging 1.6 mm either side every 8 mm): the surface's distance from the vein | 0.65 to 1.17 mm | 0.87 to 1.02 mm with Fit |
| How much of the end is flat to within 0.02 mm, across its radius | 23 %, round | 85 % with Flat |

In the real app (the production build, in Chrome), on the first design, the surface showed at Draft detail in about 0.35 s and at Normal in 1.1 s. Every STL and OBJ exported read back closed, with no open edge: as it starts, with Flat caps, Segment 3 mm, Kink angle 40° and Fit, and with Node and strut. The STEP with those settings had 34,106 NURBS faces in 1 closed solid. With Cap type None the STL had 22,288 open edges, and the status said why.

Each setting on its own, on every preset, the first design and Tree mode, grown as the app grows them and built at Normal detail and Joint size 0.5 (97,511 crossing pairs inside a piece at the starting values, as 1.10.2):

| Setting | Crossing pairs inside a piece | Against the start |
| --- | --- | --- |
| Segment 3 mm | 94,662 | −2.9 %, with a net 28 % lighter |
| Segment 0.5 mm | 105,572 | +8.3 %, with a net 52 % heavier |
| Kink angle 60° (439 kinks) | 97,527 | 0.0 % |
| Kink angle 30° (3,803 kinks) | 97,858 | +0.4 % |
| Cap type Flat | 102,018 | +4.6 %, up to +27 % on Two interwoven |
| Cap type None | 93,216 | −4.4 %, open at the ends |
| Fit | 97,679 | +0.2 % |
| Segment 3 mm, Kink angle 30°, Flat and Fit together | 100,080 | +2.6 % |

Every design stays closed (but for None) and in as many pieces as at the start, and Tree mode crosses itself nowhere with any of them. Volumes stay within 2.7 % of the start. Two mistakes found on the way were fixed before the release. Fit first moved the rings round each fork too, which tipped each branch's face into the branch, and it more than doubled the crossings on most designs. And with Fit and Kink angle together, the rings beside each mitre were fitted too, which pinched the tube there: the four settings together crossed twice as much as at the start.

### Shaping the curves (1.12.0)

![Vessel Studio 3D's curve shaping, on a network grown from 300 attractors, zoomed in. Top left, the curves as they grew. Top right, Compare on Both: the shaped curves in red over the curves as they grew in grey, offset where smoothing, resampling and bevelling moved them. Bottom left, the shaped curves alone. Bottom right, the smooth SubD tubes built round the shaped curves, with the curves faintly over them.](docs/shaping.jpg)

Stage 1 shapes the curves before the surface is built round them, under **Refine curves** on the Grow tab, in this order. Each runs once growth pauses, and the surface, the To print readout and every export take the shaped curves.

| Setting | What it does | Starts at |
| --- | --- | --- |
| Smooth centre lines: Amount, Iterations | How far each point moves toward the middle of its two neighbours each time (0.05 to 1), and how many times (1 to 50). A point still moves at most half the edge clearance. | Off; 0.45 and 4 when on, as before |
| Resample: Point spacing | The points spaced evenly along each curve, 0.05–20 mm apart. Each curve keeps its nodes and ends, the segment it leaves each of them by, and its corners sharper than 35°. | Off; the segment length when on |
| Bevel corners: Bevel size, Bevel segments | Each corner along a curve, but not at a node or an end, cut back on both sides and closed straight (1 segment, a chamfer) or on an arc tangent to both sides (more, a fillet). A corner takes at most half of each segment beside it. A gentler corner takes fewer pieces, in proportion to its angle. | Off; 0.4 of the segment length and 3 when on |
| Compare | In the Curves stage: Shaped; Both, the curves as they grew drawn in grey under the shaped ones; or Original. 6 steps through them. | Shaped |

- **The network stays joined.** Nodes, open ends, roots and entry points never move, and each curve keeps its widths, read along its length.
- **Min rise still holds.** Neither Resample nor Bevel makes a segment climb less steeply than the curve under it: a chord along a climbing path climbs at least as steeply as the path, and so does each piece of an arc tangent to two segments that climb.
- **With all three off, the curves are as before,** bit for bit. Interwoven systems aren't shaped, as their tubes keep the Gap by narrowing where they pass close.

The recipes were compared in a wedge: each recipe drawn through the app's own code on structures from simple to complex. The structures were one vein, a sharp bend, a fork, a loop, a small grown network (100 attractors) and a close-up of its close forks. Each problem showed at the simplest structure where it happens:

| Where | Problem | 1.12.0 |
| --- | --- | --- |
| A sharp bend | Bevel alone rounds a sharp bend only a little, as a corner can take half of a 1 mm grown segment | Resample with a longer spacing first. The hint says when a Bevel size is held to the room a corner has |
| A sharp bend | Spacing points evenly across a whole curve cut a sharp corner into a flat chord | Resample keeps corners sharper than 35° |
| Close forks | With all three on, spacing points along whole curves straightened the short curves between close forks. That turned the branches where they leave the forks, and the surface folded through itself: 81 crossing pairs | Resample keeps the segment each curve leaves its nodes and ends by: 0 crossing pairs |

On six presets grown as the app grows them (600 attractors each: Organ vessels, Coral, Tree, Surface vessels, Lattice and Roots round a pot), built at Normal detail:

| Recipe | Crossing pairs inside a piece | Against as grown | Spacing along whole curves |
| --- | --- | --- | --- |
| As grown | 1,062 | | |
| Smooth centre lines | 1,492 | +40 % | |
| Resample, 2 segments | 1,176 | +11 % | 2,329, +119 % |
| Bevel, a fillet at half a segment | 1,446 | +36 % | |
| Smooth and the fillet | 1,578 | +49 % | |
| All three | 1,271 | +20 % | 2,171, +104 % |

On the eleven saved networks of 1.10.2 (every preset, the first design and Tree mode, at their full size), Resample alone changes the crossing pairs by −1.0 % to 0.0 % at 0.5 to 3 segments, and Resample with a fillet by +3.4 % to +5.0 %. Every shaped design stays closed, in as many pieces as before.

In the real app (the production build, in Chrome), on a network grown from 300 attractors with Smooth (0.6, 10 iterations), Resample at 2 mm and Bevel at 1 mm × 3, the curves had 473 curves and 2,452 points, with 984 corners bevelled. The surface built in 0.8 s. The STL and OBJ read back closed, and the OBJ centre lines held the 2,452 shaped points, welded.

### Check the curves (1.13.0)

![Vessel Studio 3D's Check the curves, on a network grown from 300 attractors. Left, the Grow tab's Check the curves: no gaps, duplicate or very short segments; 63 stubs (amber), 35 close forks and 1 place where tubes pass through each other (violet); then, after Clean up, 27 close forks and that 1 place, and "Cleaned up: left out 63 stubs". Middle, the curves with each problem marked by a ring, amber or violet. Right, after Clean up: the amber rings and their stubs gone, the violet rings left.](docs/check.jpg)

**Check the curves** on the Grow tab lists what may give MultiPipe trouble, once growth pauses. **Show them in the view** rings each problem where it is: amber where Clean up fixes it, violet where it stays. **Clean up** fixes what it can, and the check runs again on what it leaves. What Clean up fixes is checked on the curves it works on, before Resample and Bevel; the rest on the curves the surface is built from (1.16.1), so with Clean up on there's nothing amber left. It's on to start (1.15.0): a full factorial sweep of Stage 1's four switches (16 recipes on 12 grown networks) found it halved the surface's crossings and made no design worse. Projects saved before 1.13.0 open with it off, as they grew.

| Problem | What it is | Clean up |
| --- | --- | --- |
| Gaps | Two points of one system closer than a hundredth of a segment that don't meet | Welds them |
| Duplicate segments | A segment twice, or one of no length | Drops it |
| Very short segments | A segment under a tenth of the median segment | Collapses it onto its end with more segments |
| Stubs | A twig shorter than the tube it leaves is wide | Leaves it out, unless its fork would fold back into a hairpin without it (1.16.0) |
| Hairpins | A vein that turns back more than 135° within its tube's width, which Kink angle can't make a corner of (1.16.0) | Stay |
| Close forks | Forks closer together than their tubes are wide, so their joints overlap | Stay |
| Ends inside another tube | A vein that ends inside another vein's tube | Stay |
| Folds | Two segments leaving a point within 10° of each other | Stay |
| Tubes passing through each other | Places where two veins, far apart along the network, pass through each other's tubes, each counted once (1.16.1) | Stay |

The space colonization grows the curves welded and clean: on 25 grown networks there were no gaps or duplicate segments, and one very short segment, in Tree mode. Those checks matter for curves from elsewhere. What gives the SubD surface trouble is crowding: about two thirds of its crossings sat at stubs, and a quarter at close forks.

The fixes were weighed one at a time, as a wedge: each fix on its own, on six presets at 600 attractors and four saved networks, counting the surface's crossing pairs inside a piece at Normal detail:

| Fix | Crossing pairs | Against as grown |
| --- | --- | --- |
| As grown | 10,818 | |
| Leave out stubs | 2,737 | −75 % |
| Join each end inside another tube to that vein | 17,094 | +58 % |
| Merge close forks | 22,019 | +104 % |

Leaving out stubs took the crossings down on every one of those designs: by 12 % on Organ vessels, 76 % on Coral, 86 % on Tree, 29 % on Surface vessels, 56 % on Roots round a pot, and 66 to 81 % on the four saved networks. Lattice was the same. On 22 networks in all, Lattice and Inlet to outlet, dense webs of loops with few stubs, changed by −0.4 % to +0.6 %.
- **Stub length:** 1, 1.5, 2 and 3 radii were tried. 2 radii, as long as the tube is wide, took most of the crossings out, and 3 left out longer twigs for little more.
- **Not fixed:** turning folds into forks, and trimming the ends inside another tube, made some designs cross more and helped none or few, so those stay as they are.
- **Everything stays closed:** every design kept as many pieces as before.

On the wedge's simple structures, Clean up left out a stub and left a close fork and an end inside another tube as they were. On a network grown from 100 attractors, it left out 9 stubs and the crossings went from 55 to 32; on one of 400, it left out 85 and they went from 469 to 322.

In the real app (the production build, in Chrome), on a network grown from 300 attractors, the check found 63 stubs, 35 close forks and 1 place where tubes pass through each other (counted as 14 pairs of segments before 1.16.1). Clean up left out the 63 stubs, which left 27 close forks. The surface built in 0.7 s and the STL read back closed. Undo brought the stubs back, and a saved project opened with Clean up on. The check runs 0.3 s after the curves last change, never while a slider moves, in a worker of its own (1.16.1): it takes up to a second or so on the biggest networks, and the page doesn't wait for it.

In 1.16.1, tubes passing through each other are counted once for each place, rather than once for each pair of segments that overlap there: 18,261 became 349 on Gil's brain at 20,000 attractors, and 351 became 9 on the first design. A vein's own tube never counts, however short its segments (Bevel's arcs, a fine Resample) or wide the tube (a trunk), and neither do Tree mode's roots, which meet the trunk by design.

### Shared forks and Node smoothing (1.17.0)

![Smooth tubes at three drawn joints, the same veins in each row. Left, Grafted: a fork with a pinch in the trunk just below it, a shallow fork whose arms part early, and a side branch. Middle, Shared: the fork with no pinch, the shallow fork as one long clean V, and the side branch. Right, Shared with Node smoothing 1: each crotch filled rounder.](docs/shared-forks.jpg)

**Forks** (Surface tab) builds each fork one of two ways:
- **Grafted**, as before. The straightest pair of veins runs on through the fork, and the other vein grows out of its side.
- **Shared.** The fork is built as vessel models build a bifurcation (Moriconi 2022, Ghaffari 2017).
  - The three tubes end at the fork, and their last rings share their points: two poles, above and below the fork's
    plane, and a seam point between each two neighbouring branches.
  - Nothing pinches below the fork, and the cage has two star points of 6 quads there.
  - The STEP and the OBJ SubD net hold the same fork.

**Which forks are shared.** All of these must hold:
- the fork has three veins, the thinnest at least 0.6 of the widest;
- they don't all lie to one side of it;
- each vein has room for its ring: half its length to the next fork, or its length less a ring and its cap to a tip;
- the fork's points, and each tube's first ring, stand clear of every other tube.

Every other fork stays grafted, as the vessel papers keep grafts for crowded forks and thin side branches.

**Node smoothing** (0–1) rounds a shared fork's crotch. Each seam in a gap narrower than a straight line moves out past
where its two tubes meet, up to half as far again in the narrowest gaps, while the outer elbows barely move. **Joint
size** sets how far out each tube's first ring sits, for grafted and shared forks alike.

On drawn joints, Smooth tubes at Normal detail:

| | Grafted | Shared | Shared, Node smoothing 1 |
| --- | --- | --- | --- |
| A fork | A pinch in the trunk below the fork | No pinch; 14 star points, not 16; +4 % volume | A round crotch, +8 % |
| A shallow fork | The arms part early | One long, clean V, +13 % | The same |
| A side branch | | +1 % | +3 % |
| Each of them | Closed, no crossings | Closed, no crossings. In OpenCascade, each STEP is one valid closed solid, with fewer NURBS faces | The same |

In grown networks most forks crowd, so few are shared: 0.3 to 11 % of the forks over 17 saved networks, every net
closed. Their crossings stay where they were: 282,440 pairs grafted, and shared 282,617 at Node smoothing 0, 282,363
at 0.5 and 282,231 at 1, all within 0.1 %. Four designs gained up to 300 pairs, in places where tubes already cross,
and four lost up to 148. So Grafted stays the start.

Node hulls, as Exoskeleton, IntraLattice and Blender's Skin build them, were tried first. They ballooned at shallow
forks, and on grown networks their spheres chained every fork into one node. Relaxing the cage round a fork barely
showed and shrank it.

### Grow as a front (1.23.0)

Two interwoven used to send one straight trunk from each root down the middle of the lens, as Vessel Studio 2D's
edge roots met in a star. With Grow as a front, each attractor appears when a front spreading from its own system's
roots reaches it, so each tree fans out from its root and branches on the way. The front starts two kill distances in
from a root's entry point: from the entry itself, the attractors beside it on the skin came first, the trunk forked
against the skin, and the tubes bulged up to 0.6 mm out of the lens there. Measured as 2D measures it (from each root,
the main trunk's longest start that stays within 1.5 mm of a straight line), on Two interwoven, three seeds for the
runs and six designs (1,000 and 3,000 attractors each, seeds 1–3) for the tubes:

| | Front off | Front 100 steps |
| --- | --- | --- |
| Each root's straight run | 49 to 52 mm | 8 to 12 mm |
| Grafted: crossings of itself, points outside the lens | 2,760, 201 | 2,609, 183 |
| Forks: Rhino: crossings of itself, points outside the lens | 26,612, 332 | 24,329, 277 |
| Forks closer than their widths add up to | 315 | 389 |
| Attractors left | 150 | 188 |
| Closest gap between the systems | 0.60 mm | 0.60 mm |

2D's preset also sets Keep heading to 65 %; in 3D that left four times as many attractors unreached and changed little
else, so Two interwoven keeps 30 %. Every other preset, Join included, grows exactly as before: all 18 growths compared
(each preset and the bean at its own count and at 400) match 1.22.0 point for point.

### The base of a growth, and Space forks (1.21.0, 1.21.4)

Growth and the tubes are tuned together where they meet worst: at the base, where a thick trunk comes in through the
skin. Growth used to start the root 1.5 mm in, under a trunk that Murray's law makes 2.4 mm wide in radius on the
bean, and forked it at nearly every step, so the trunk's forks merged into one lump and its round end cap bulged out of
the skin. Now:

- the root starts the widest vein's radius deeper than the edge clearance, so the trunk is a tube before it forks;
- the tube ends flat at the entry point, flush with the skin, whatever Cap type says (with Grafted too since 1.21.5:
  its flat face had sat 0.12 of the ring's radius past the end, 0.42 mm out of the kidney);
- **Space forks**: a branch starts no nearer another fork than five times its vein's radius, never at a fork already,
  never at under 45° to the vein ahead, and never heading back down the vein behind by more than 15° past square; it
  moves along the vein to where there's room, waits for the vein to grow some, or, once nothing near it grows, isn't
  made. A fork never takes a third branch, even when growth would otherwise stop.
  With wide tubes that leaves some attractors with no vein near them: under 0.5 % of them at the presets' widths in most
  designs, a quarter of Organ vessels' with Node size 2. The status says how many (1.23.5).

Measured on five presets (Organ vessels, Coral, Tree, Surface vessels and the bean) at 100 and 400 attractors, three
seeds each, each grown as the app grows it, with Space forks off and on:

| | Off | On |
| --- | --- | --- |
| Forks of four veins grown at one point | 108 | 0 |
| Forks closer than their widths add up to | 548 | 283 |
| The worst of them | 9.0 × | 3.0 × |
| Forks: Rhino: crossings of itself, points outside the model | 11,169, 202 | 7,510, 67 |
| Grafted: crossings of itself, points outside the model | 830, 636 | 614, 619 |
| Designs whose growth didn't reach every attractor | 16 of 30 | 17 of 30 |

Not every design gains: Coral's Forks: Rhino crossings rose 1,822 → 2,222 and Surface vessels' Grafted ones 127 → 179.
On Gil's kidney (the bean at 100 attractors) the Forks: Rhino surface now stays inside the bean, and the trunk runs
4.5 mm in before its first fork. A saved project keeps its veins until Reset and Grow.

The presets grow 2,500 to 4,000 attractors, so 1.21.4 measured again up to 8,000: the same five presets at 100, 400,
1,000, 3,000 and 8,000 attractors, three seeds each, 75 designs. There 1.21.0's rule had a flaw the small set hid: a
branch moved along the vein often landed past its own attractors and headed back to them, beside the thicker vein it
left, and the two tubes crossed. At 8,000 attractors Grafted crossed itself twice as often as with Space forks off.
Branches now never head back like that, and a fork never takes a third branch even when nothing else can grow:

| | Off | 1.21.3 | 1.21.4 |
| --- | --- | --- | --- |
| Forks of four veins grown at one point | 741 | 0 | 0 |
| Forks closer than their widths add up to | 8,903 | 4,826 | 3,776 |
| The worst of them | 9.0 × | 3.0 × | 3.0 × |
| Forks: Rhino: crossings of itself, points outside the model | 242,368, 3,493 | 168,889, 1,818 | 119,223, 1,796 |
| Grafted: crossings of itself, points outside the model | 15,468, 1,902 | 20,144, 1,883 | 12,396, 1,819 |
| Attractors more than two kill distances from every vein | 49 | 367 | 758 |
| Designs whose growth didn't reach every attractor | 46 of 75 | 44 of 75 | 37 of 75 |

The cost is a slightly sparser fill: 4 % fewer vein points than 1.21.3, and twice as many attractors left more than two
kill distances from a vein, though still under 0.5 % of them, mostly at 400 to 1,000 attractors. At 8,000 attractors the
tips ask for a fork about every 1.1 mm on a vein 0.9 mm wide, closer than tubes can fork without a lump, so the rule
leaves some twigs out. Not every design gains: Surface vessels at 400 and 1,000 attractors cross more (Grafted 179 →
313 and 132 → 225, Forks: Rhino 1,220 → 1,696 and 2,429 → 2,773).

### Experiment: Grow with your pulse (1.24.0)

At the bottom of the Grow tab, open **Experiment** and press **Grow with your pulse**. Find your pulse at your wrist or neck, and press **Beat**, or Space, each time you feel it. Your heart is the clock: each beat grows the veins one step.

- A longer wait between two beats grows a longer step. A resting pulse varies by only a few hundredths, too little to see, so the step varies three times as much, up to 30 % longer or shorter than the Segment length, against the mean of your last eight waits. A wait over 2 seconds counts as a rest, and grows a step of the usual length. So the vein keeps a trace of your rhythm in its spacing.
- The kidney takes about 70 beats, Tree mode about 43, and the biggest presets about 125.
- **Done**, Esc or Back closes the bar and keeps the veins. **Grow** then finishes them at the computer's speed; on a wide window you can press it straight away. One Undo takes your beats back.
- What it grows is an ordinary design: it's saved, refined and exported like any other. The app counts your presses, keeps nothing about your heart, and is no way to measure a pulse for health.

Why a heart: in mouse embryos whose heart beats weakly, the first vessels of the yolk sac stay a mesh instead of becoming a branching tree. The study found that the force of the flowing blood is what's needed (Lucitti et al. 2007, [*Vascular remodeling of the mouse yolk sac requires hemodynamic force*](https://pubmed.ncbi.nlm.nih.gov/17720695/), Development 134, 3317–3326). The step for each beat is this app's own rule, not a model of that.

### Editing the tubes in another app

![Surface vessels on the heart as smooth SubD tubes, with the net's edges drawn on them as Rhino draws a SubD: trunks run on through their forks, branches grow out of their sides, and every face is a quad.](docs/subd-pipes.jpg)

**OBJ SubD net** saves the smooth tubes' control net: all quads, in millimetres with Z up, one object for each system. It is the same net the app subdivides to print.

- **Rhino:** import the OBJ, select it, and run ToSubD. ToNURBS then makes polysurfaces for CAD, as STEP NURBS does without Rhino.
- **Blender:** import the OBJ with Z as the up axis, and add a Subdivision Surface modifier. Checked in Blender 4.4: the heart's net (19,014 quads) subdivided twice is 304,224 quads with no open edges, and holds 8,815.9 mm³, as the app's own Smooth STL holds 8,818 mm³.
- **Fusion:** insert the OBJ as a mesh, then in a Form, convert it with Quad Mesh to T-Splines.

### Your own models

- STL, binary or text, read as millimetres, up to 1,500,000 triangles.
- **Inside** needs a closed model, or one with a few openings, which are capped flat. Veins fill only what is at least the edge clearance from the wall, so thin walls leave little room.
- **On the surface** works on any model: closed, or an open sheet with rims. Veins keep the edge clearance from the rims. A model in separate pieces, such as a pot and its saucer, needs a root on each piece that should have veins.
- **Longest side** on the Model tab scales the model. Choose a preset again afterwards to fit the lengths to the new size.

## Feature reference

### Where veins grow

| Choice | What it does |
| --- | --- |
| Inside | Veins grow through the inside of a closed model and fill its volume. The model is drawn as glass, so you can watch them grow. |
| On the surface | Veins grow across the model's skin and stay on it, turning over its edges. The model is drawn solid. |

### Models

| Model | What it is | Roots it starts with |
| --- | --- | --- |
| Sphere | A ball 100 mm across | One at the bottom |
| Kidney | A kidney-like bean 113 mm long, with a dent where vessels enter | One at the dent |
| Lens | A lens 100 mm long | One at each end, one for each system |
| Heart | A simple heart 93 mm tall | One at the top |
| Tree | A crown on a trunk, 136 mm tall | One at the foot of the trunk |
| Vase | An open vase 150 mm tall, a single sheet | Inside, one at the bottom. On the surface, six along the rim |
| Pot | An open plant pot 110 mm tall | As the vase |
| Your STL | Any STL, read as millimetres | Inside, the deepest point. On the surface, the point farthest from the rims along the skin, or the top of a closed model |

### Attractors

| Choice | What it does |
| --- | --- |
| Count | 100–60,000. More makes finer, denser veins. Interwoven systems get this many each. |
| Even | Evenly spread, with no clumps: Mitchell's best candidate with 12 tries a point. On the surface, spread by area. |
| Random | Scattered at random, so veins are denser in places. |
| Near the wall | Inside only. More toward the wall, so veins branch out under the skin, as a tree does near its crown's edge. |
| Shell | Inside only. Only in a layer under the wall, Shell depth deep (0.5–50 mm), for vessels just under the skin. |
| Edge clearance | 0–20 mm, at most an eighth of the model's size. How far veins, attractors and roots stay from the wall (inside), or from open rims and, on a closed model, from the bed (surface). |
| Pattern | The pattern number. The same number always places the same attractors, and the dice picks a new one. |

### Roots

| Root | What it does |
| --- | --- |
| A click with the Roots tool (O) | Inside, **On the skin**: the vessel enters where you click and grows in, as an artery enters an organ. Its root starts the widest vein's radius (half Widest vein) deeper than the edge clearance, so the trunk is a tube from the skin before it forks; where the model is too thin for that, as deep as it can (1.21.0). **In the middle**: the root starts halfway through the model under the click. Shift-click gives the other one. On the surface, a root where you click, but not on the underside a closed model stands on, nor nearer an open rim than the edge clearance: the status says why. |
| Model's spots | The model's own spots again, one for each system. On the surface, a spot on the underside a closed model stands on, such as the bottom of the Sphere, moves to the nearest skin where veins can start. |
| Along the rim, Round the top | On the surface: six roots spread along an open model's rim, or round a closed model's top lip, for roots round a pot. |
| Clear roots | Removes every root, so you can place your own. |

### Systems

| Choice | What it does |
| --- | --- |
| One | One system of veins. |
| Two, Join | An inlet tree and an outlet tree share the attractors, and each attractor pulls the nearer tree. Each tree's free tips also pull the other tree (Tip pull, 0–1), and tips that come within the kill distance join. When growth ends, near misses within two kill distances join too. **Trim dead ends** leaves out vein ends that never met the other tree, so every vein shown and exported runs from inlet to outlet. Loops are off, as Join closes the network itself. |
| Two or Three, Interweave | Each system has its own attractors through the whole space. A step that would bring one system's tube nearer another's than the **Gap** (0–10 mm) is turned aside or refused, and **Repel** (0–1) steers veins away as they grow. When growth pauses, tubes narrow where two systems pass closer than the Gap, so the gap holds in Solid exports (Smooth can come a sixth nearer at a few spots). Measurements shows the closest gap. |

### Exports

| Export | Contents | Units |
| --- | --- | --- |
| STL | Binary STL of the tubes, at their widths. Smooth: the SubD net subdivided, each corner on its smooth surface, closed (open at the ends with Cap type None). Solid: each segment a round cone, all joined into one watertight solid, with rounded joints if Fillets is on. With Flat base, cut flat at the middle of the lowest vein. With the model (on the surface), the model's triangles too. | mm |
| OBJ | The same triangle mesh as the STL, one object for each part, numbered from its own vertices. Z is up. | mm |
| 3MF | The same tubes with their colours: one part, or one for each interwoven system. With the model, the model is a second part of the same object. | mm |
| STEP NURBS | The smooth tubes as NURBS (AP214): one bicubic B-spline face for each quad of the SubD net, one closed solid for each closed piece. With Cap type None, a piece with an open end is a surface, open where the STL is. In Tree mode, the trunk and each root are solids of their own that overlap at the foot; join them in your CAD app. It follows Fit to height and MultiPipe's settings. It holds the veins only, with no flat base yet. | mm |
| OBJ SubD net | The smooth tubes' Catmull–Clark control net: every face a quad, every edge shared by two faces, one object for each system. Z is up. | mm |
| OBJ centre lines | The curves as the view draws them (smoothed, resampled and bevelled when those are on), or with Forks: Rhino and Curves: Spline the splined curves MultiPipe is given, so Rhino's MultiPipe builds the same tubes from them: every point once, welded where segments meet, and each segment as a line in a group named for its system and width, such as `A_w1.20mm` (w is the diameter) and `joins_w0.80mm`. Z is up. | mm |
| PNG | The view as shown, at 1×, 2× or 4× the screen's size, with or without the background. | px |
| Project | The settings, the model (a built-in one by name, your STL in full), the roots, the attractors and every vein point at full precision, with the random generator's state, as `.vessel3d.json` (schema `vessel-studio-3d`, version 3, with Min rise and Tree mode; a Tree mode crown is made again from its measurements). Older files open as they grew. Growth carries on exactly where it stopped. | mm |

STL, OBJ, 3MF, STEP, the SubD net and the centre lines hold the veins, so they need Veins shown; the button says so when they're hidden.

## Controls

| Control | Effect |
| --- | --- |
| Longest side | 10–2,000 mm, on the Model tab. Scales the model. |
| Segment length | 0.1–20 mm. How far a vein grows each step. Shorter makes smoother, finer veins. |
| Kill distance | 0.1–30 mm. An attractor this close to a vein that can see it is reached. Larger leaves more space between veins. |
| Attraction distance | 0–200 mm. How far a vein senses attractors; 0 means no limit. A limit makes veins grow out from the roots in waves. |
| Grow as a front | 0–400 steps. Attractors appear as a front spreading from each system’s roots, reaching the farthest after this many steps, so each tree fans out from its roots and branches on the way instead of each root sending one straight trunk across the model. 0 is off. Two interwoven grows over 100 (1.23.0). |
| Loops | Veins that reach the same attractor from two sides join there, closing loops into a net. Each attractor pulls every vein point of its relative neighbourhood (Runions et al. 2005). Veins less than 8 segments apart along the tree don't join. When growth stops, a vein end within the kill distance of another vein of its own system joins it, if the join keeps the edge clearance (and, interwoven, the Gap). |
| Leave out stubs | Vein ends no longer than Stub length (two segments to start, three in Tree mode) back to a fork, a join or a root are left out of the view and every export, once growth pauses. Longer free ends stay. With Loops on, on by default; with Loops off, its own switch, off by default, so open trees keep their twigs. |
| Keep heading | 0–0.95. How much of its last direction a vein keeps. More makes long, smooth vessels. |
| Wiggle | 0–1.5. A seeded wobble on each step. |
| Pull, Pull toward | 0–1: a steady pull on every step, Up, Down, Out from the root, or In toward the model's middle. Up is +Z, as in CAD apps and slicers. It bends veins toward its direction but never turns one back against its attractors (1.17.1), so veins growing against it still reach them. |
| Min rise | 0–80°, off at 0. Every grown step climbs at least this steeply from level (Up is +Z), so at 45° the veins print with no supports. A heading that climbs less turns up to the angle, keeping its compass direction. On the surface it stays in the skin's tangent plane, and a step is refused where the skin is too flat to climb, or lands flatter than the angle even when aimed once more, steeper. With Loops, a junction grows only from a vein it climbs from at the angle. Veins can only climb, so roots go at the bottom. |
| Keep veins apart | Refuses a new point within 0.45 segments of another vein of its own system, or of the segment it grows from, along its length (1.21.0: a root's segment from its entry point is as long as the root is deep). |
| Speed | 1–40 steps per frame. It changes how fast you see growth, not the result. |
| Curves, Surface | The two stages (5): the curve network alone, its nodes as dots and its open ends as rings; or the tubes built round it, as they will print, with the curves over them. |
| Curves over it | Show, Dim or Hide: the curves drawn over the surface in dark ink. Dim to start. |
| Width rule | Murray's law, from the tip width at every end; Even; or Node and strut. |
| Tip width, Widest | 0.05–10 mm and 0.05–30 mm: the finest veins, and a cap on the widest. |
| Murray exponent | 1.5–4. 3 is blood vessels' value; lower thickens veins faster toward the roots. |
| Length taper | 0–1, 0 to start. With Murray's law, each segment of vein beyond a point counts as this many tips: a vein narrows a little at every point, not only at forks, and Murray's law still holds at every fork (each child's first segment counted). 0 gives the stepped widths of 1.19.0. With interwoven systems the Gap still narrows tubes where they pass close, which can undo the taper there; Tree mode's roots don't taper. |
| Node size, Strut size, End size | With Node and strut: MultiPipe's radii, 0.025–15 mm, where three veins or more meet, along the veins between, and at open ends (tips and roots). A strut eases from a node's or an end's size to its own within twice the bigger of the two. 0.75, 0.6 and 0.5 mm at the 100 mm reference. |
| Joint size | Smooth tubes, 0–1, 0.5 to start. How soft the forks are, as MultiPipe's EndOffset. |
| Forks | Smooth tubes: Grafted or Shared. Grafted, the start: the straightest pair of veins runs on through each fork, and the other vein grows out of its side. Shared: a fork of three veins of like width, with room round it, has its three tubes end at it and share their last rings; other forks graft. |
| Node smoothing | Smooth tubes with Shared forks, 0–1, 0 to start. How round a shared fork's crotch is: 0 leaves it where its tubes meet; 1 fills it, like a fillet. |
| Round joints | Smooth tubes, off to start. A branch at least half its trunk's width grows out of a whole face of the trunk. Off, the face is as wide as the trunk's ring side but only as long as the branch is wide, so the branch's tube starts a little flat along the trunk (up to 2.2 times as wide as it is deep, about a tube's width out). On, the face is square and the tube round from the joint (1.71 at that spot on a side branch, 1.04 at two widths). It takes more of the trunk: over 17 saved networks, 2.5 % more crossing pairs. |
| Segment | Smooth tubes, 0–20 mm. How far apart the rings are along each tube, as MultiPipe's Segment. 0 is Auto, about a tube's width; never closer than a fifth of a vein's segment. |
| Kink angle | Smooth tubes, 10–180°, off at 180. A bend sharper than this turns at a mitred ring, stretched across the bend to keep the tube's width, rather than flowing round. Bends past 135°, and bends where a branch grows out, flow round. |
| Cap type | Smooth tubes: Round, Flat or None. How a vein's free end is closed. None leaves it open, for joining in CAD; ends that couldn't join their tube always close round. |
| Fit | Smooth tubes, off by default. The rings move so the smooth surface runs through each vein at every ring, rather than cutting inside its bends. The rings round each fork stay put. |
| Smooth centre lines | Off by default. Once growth pauses, each point that runs on along its vein moves Amount (0.45 to start) of the way toward the middle of its two neighbours there, Iterations times over (4 to start). A vein runs on through a fork along its straightest branch within 46° whose width is at least half its own, or else its widest. Tips, roots, entry points and the ends of joins stay put. A point moves at most half the edge clearance (or a quarter of a segment, if more); on the surface, at most a quarter of the tip width. With Min rise, a move that would leave a grown segment flatter than it, or flatter than it was, isn't made. Not with interwoven systems. |
| Resample, Point spacing | Off by default. Once growth pauses, the points along each curve are spaced evenly, 0.05–20 mm apart, the segment length to start. Each curve keeps its nodes and ends, the segment it leaves each of them by, and its corners sharper than 35°; a stretch between two kept points takes as many points as its length rounds to. With MultiPipe's Segment on Auto, the rings round each tube follow the spacing. Not with interwoven systems. |
| Bevel corners, Bevel size, Bevel segments | Off by default. Once growth pauses, each corner along a curve (not at a node or an end) is cut back Bevel size (0.01–20 mm, 0.4 of the segment length to start) on both sides, at most half of each segment beside it, and closed in Bevel segments pieces (1–8, 3 to start): 1 cuts it straight, more round it on an arc tangent to both sides. A gentler corner takes fewer pieces, in proportion to its angle. Not with interwoven systems. |
| Check the curves | Once growth pauses, the problems MultiPipe may have with the curves the surface is built from: gaps, duplicate and very short segments, stubs, close forks, ends inside another tube, folds, hairpins, and places where tubes pass through each other, each with a count. Show them in the view rings each one, amber where Clean up fixes it, violet where it stays. What Clean up fixes is checked before Resample and Bevel, where it works. |
| Clean up | On to start (1.15.0); switch it off to keep every twig, and one click turns it back on. Once growth pauses, it drops duplicate and zero-length segments, welds gaps, collapses very short segments, and leaves out twigs shorter than the tube they leave is wide (but for one whose fork would fold back into a hairpin without it), before Resample and Bevel. Off puts them back. |
| Compare | Shaped, Both or Original, in the Curves stage (6): the shaped curves, the shaped curves over the curves as they grew (in grey), or the curves as they grew. Unavailable until something shapes the curves. |
| Smooth taper | Off by default. Once growth pauses, the width along each vein is its mean over 6 segments' length of the vein round it, so it narrows evenly instead of stepping down at each fork. A side branch, and any but the widest branch at a root, starts at its own width. Each vein keeps its widths at its two ends. Not with interwoven systems. |
| Colours | System A, B and C (or Veins), Joins and Model, for the view, the picture and the 3MF. |
| Model looks | Glass, see-through to watch veins grow inside, or Solid. |
| Detail | Draft, Normal, Fine or Finest: 1.1, 1.6, 2.4 or 3.2 grid points across the finest tip's radius (Smooth tubes: subdivision level 1–4). |
| Flat base | Off by default. Cuts the STL and 3MF tubes flat at the middle of the lowest vein's centre line. Off, and saying why, when surface veins print with the model. |
| Fit to height | Off by default. Scales the STL, OBJ and 3MF about their footprint's middle and the bed, so the print stands as tall as the Print height (5–1,000 mm). The STEP is scaled the same, from the flat base when there is one (1.16.1). |
| Fillets | Solid tubes, off by default. Rounds the joints where veins meet with a smooth minimum 0.6 of the thinner tube's radius wide. Each limb (a chain of segments from fork to fork, with a trunk running on through its forks along its straightest branch within 32° and at least 0.6 of its width) is worked out on its own and then joined to the rest. |

## Keyboard shortcuts

| Keys | Action |
| --- | --- |
| Space | Grow or pause; on a focused switch or button, press it |
| S | Grow one step |
| R | Reset to the roots |
| O | Roots tool: click the model to add a root |
| Shift-click | With the Roots tool, Inside: start the root in the other place (on the skin or in the middle) |
| A, B, C | Which system the next root starts, with two or three systems |
| Drag, right-drag | Orbit, pan |
| Scroll, pinch | Zoom |
| F | Fit the model in the view |
| 1, 2, 3, 4 | Show veins, attractors, model, roots |
| 5 | Curves or surface |
| 6 | Compare the curves: shaped, both, or as they grew |
| ⌘Z, ⇧⌘Z | Undo, redo |
| ⌘S, ⌘O | Save, open project |
| Esc | Close a dialog, or leave the Roots tool |
| ? | Shortcuts and quick start |

On Windows, use Ctrl for ⌘. On a touch screen, one finger orbits and two fingers pan and zoom. With the Roots tool, a tap adds a root.

## How it works

Each step does three things.

1. **Pair.** Every live attractor finds the nearest vein point that can see it, in the system it feeds. If that point is closer than the kill distance, the attractor is used up. Otherwise the attractor pulls it, if it is within the attraction distance. In a folded model the nearest vein is often just across a wall, where it can't grow to the attractor, so a vein on the attractor's own side grows to it instead. With Loops on, an attractor pulls every vein point of its relative neighbourhood among those that see it.
   - **Grow as a front (1.23.0):** an attractor counts only from the step a front, spreading at an even pace from its own system’s roots (two kill distances in from a root’s entry point), reaches it, the farthest at the last of the steps set. While the front still spreads, growth waits for it: a step that grows nothing doesn’t count toward stopping.
   - **Inside**, a point sees an attractor when the straight line between them stays inside the model, clear of the wall by the edge clearance. Only a point at most one kill distance farther away than the nearest vein point counts. Testing every vein would make a step in the brain about ten times slower, and a vein just round the fold is the one that matters.
   - **On the surface**, a point sees an attractor when both are on the same piece of the model and their surface normals are less than 120° apart, so veins never pair across a thin wall, a narrow gap or a gap between parts. Seeing is a quick test here, so any vein that sees an attractor counts, however far: a pot's inside walls reach its floor.
2. **Grow.** Every pulled point grows one new point a segment length away, toward the average direction of its attractors, blended with Keep heading, Wiggle and Pull. With Min rise, a heading that climbs less than the angle then turns up to it, keeping its compass direction (on the surface, within the skin's tangent plane), so every grown segment climbs at least that steeply.
   - **Inside**, a step that would leave the model, or come nearer the wall than the edge clearance anywhere along it, is refused.
   - **Space forks (1.21.0):** a point that would start a branch nearer another fork, along the tree, than five times the vein's radius (as Murray's law makes it so far, and at least 1.5 segments), or at a fork already, or heading off at under 45° to the vein ahead, or back down the vein behind by more than 15° past square (1.21.4), hands its attractors to the nearest point along the vein with room, and the branch starts there. With none yet, it waits while the vein grows on; once nothing near it grows, the branch isn't made and the veins already there count as filling that space. A step this changes that then grows nothing is taken again without it, so growth never stops for it; a fork never takes a third branch, there or anywhere.
   - **On the surface**, a step is laid along the skin. It lands on the nearest point of the surface, and at an edge it turns over the edge as the surface does, up to four times a step. A step that would jump to another sheet or another piece of the model, or come nearer an open rim than the edge clearance, is refused. Pieces are told apart by the corners their triangles share, so a vein never crosses the gap between a pot and its saucer, which a print would join.
   - **On each closed piece, veins stay off the underside it stands on:** skin that doesn't face more than 30° above level, so a vein's tube on it hangs below its centre line, with less room below it than 2.5 % of the model's size, the radius of the widest vein the presets grow. The room is measured straight down, to the bed (the model's lowest point) or to another piece of the model: a pot's bottom is underside, and so is its side just above the floor of its saucer. Veins also keep the edge clearance from the bed. No attractors go there, and roots and steps there are refused; a model's own root asked for there moves to the nearest skin where veins can start. A vein there would lift the model off the bed, or fill the gap to the part below and join the two in a print. A piece counts as closed with a small hole or a missing triangle or two, and its triangles may face in or out: its signed volume tells. Open sheets, which have no thickness to print with, aren't affected. The underside is 7.4 % of the kidney's skin, 7.6 % of the lens's, 2.5 % of the sphere's and 0.3 % of the heart's.
   - With Loops off, a refused step uses up the attractors it would have reached, since a vein or the wall already fills that space.
3. **Add.** The step's new points go in together, so the result never depends on the order points are visited.

With Loops on, when growth stops, each vein end (no child, no join) joins its nearest vein point of its own system within the kill distance, if they are more than 8 segments apart along the tree and the straight join keeps the edge clearance from the wall or the rims, and, interwoven, the Gap from the other systems. Such an end lost the attractor it grew toward to another vein and stopped just short of it.

**The model.** To grow inside, the model is sampled on a grid of about 200 points along its longest side, as a signed distance to its skin, using Growth Studio's voxel tools. A flood fill from the grid's edge finds the outside. An open model has its openings capped flat first, and sealed hollows are found by a vote of three rays. To grow on the surface, a bounding volume hierarchy (three-mesh-bvh) finds the nearest point of the skin. Normals are blended across each corner, but kept sharp where faces meet at more than 60°.

**Two systems.** Join and Interweave are described under [Systems](#systems). Join follows the mutual tree attraction that Kinstlinger et al. (2020) designed with Nervous System. Interweave keeps two tubes apart by the sum of their radii plus the gap, as Hohl et al. (2025) do for supplying and draining trees.

**Widths.** By Murray's law, a vein is the tip width times the number of vein ends it feeds to the power 1/exponent, capped at Widest. A join between the two trees is as wide as its narrower end.

**Smooth tubes (SubD pipes).** The veins are welded back into a graph and split into limbs. At every fork, the straightest pair of veins of a like width runs through as one tube; every other vein there grows out of that tube's side, through a smaller face inset into the face that looks most straight at it. A branch at least half its tube's width takes the whole face instead, so its crotch blends smoothly, as at a Y. A branch grows out where it actually leaves its tube: a shallow branch that runs along its tube a while is merged into it till then, as the solid skin merges it. Each tube is a run of square rings, a ring a radius or so apart, framed so they don't twist, and turned a little at a time so a face looks straight at each branch. A square ring's smooth surface is 0.657 times its radius, so the rings are made that much wider, and a long tube comes out within 1.5 % of its vein's width (MultiPipe only promises an approximate radius). Twigs too short to clear the tube they leave are left inside it. The net is then subdivided by Catmull–Clark, and each corner moved onto the limit surface. Fork-centred junctions, as MultiPipe makes, need several radii of trunk at each fork, but in grown networks a fork comes every two to four segments, about the sum of the two forks' tube radii: so the branches grow out of the trunk instead.

**Solid tubes.** Each segment is a round cone: a ball at each end, at that end's width, joined by the cone that touches both. The tubes' exact distance is sampled on a grid in small bricks near the tubes only. With Fillets, each limb's distance is worked out on its own, hard, and joined to the rest with a polynomial smooth minimum (Inigo Quilez's smin), so a branch meets its trunk in a collar; the grid's bricks reach that much farther, and the budget is 16 million grid points, as each one also keeps its nearest tube's radius. A fillet's field isn't a true distance, and its width changes from tube to tube, so the cells near one are all looked at, not skipped as far from the surface. Their surface is drawn with surface nets and smoothed. Pinched corners are opened and sealed bubbles filled first. Then it is checked: every edge must be shared by exactly two triangles, once each way, so the solid is watertight. The grid is as fine as the tip width and Detail ask, up to 24 million grid points. Past that it gets coarser, and the status says the finest tips came out rounder.

These rules make it fast and repeatable:

- **Cached nearest points.** Each attractor's nearest vein point, and its nearest one that can see it, are cached and updated with only each step's new points, through a small k-d tree. That is exact, because vein points never move and whether one sees an attractor never changes, and ties go to the older point, as a full search would. Every vein point nearer than the one that sees an attractor is known not to see it, so new points are tested nearest first, and only until one sees it.
- **The same result every time.** Everything is seeded, and the project file holds the whole state, the random generator's included. A test checks that a run saved half way and carried on ends bit for bit like one grown straight through, and another that a preset sets the same whatever was chosen before it (1.23.5). In the app, a kidney saved at step 25, reloaded and grown on ended with the same 7,074 vein points as one grown straight through. A project the app saved at 1.0.0 opens and grows on too, with a test that it always will.
- **Workers.** Growth runs off the page and sends one frame at a time, after the page has drawn the last one. Frames carry only new points. A second worker builds the tubes, the SubD net and the STEP file for export. The view draws all the tubes as copies of one shape.

**An honest note on its limits:**

- It is a picture-making model, not a physiological one. Veins grow toward free space, not toward tissue that needs blood, and widths follow Murray's law from the ends each vein feeds, not a flow solve. Join makes a network that runs from inlet to outlet, but no flow is worked out through it.
- Inside, an attractor whose nearest vein point that sees it is more than a kill distance farther away than its nearest vein waits, until a vein grows nearer. A part with no vein in it, such as a separate piece of the STL, needs a root of its own: see [Gil's models](#gils-models).
- Interweave keeps systems apart by narrowing tubes where they pass close, not by moving them. Guy et al. (2020) move vessels apart instead.
- The edge clearance from rims is measured in straight lines. On a crumpled sheet whose ruffled rim folds back near its middle, it can stop growth at once: set it to 0 there.

## Forks: Rhino (1.19.0)

![Rhino's MultiPipe and Vessel Studio 3D's Forks: Rhino side by side on four test networks, zoomed onto the forks: Rhino's grey surface with its blue control net, ours with an orange net, and both nets on top of each other, the orange running down the middle of the blue.](docs/rhino-vs-ours.png)

**Forks: Rhino** builds the whole net as Rhino's MultiPipe, the Grasshopper component, builds it. Its rules were worked out by running Rhino 9's own MultiPipe on test networks and reading its results; nothing of Rhino's code was used. With it, the MultiPipe section shows MultiPipe's own inputs:

| Input | What it does | Starts at |
| --- | --- | --- |
| SizePoints | Where the sizes come from. Veins: each point its own width, from Sizes. One size: one NodeSize everywhere. Gradient: a SizePoint at every point, from one size at the network's start along X, Y or Z to another at its end. | Veins |
| NodeSize | With One size: the tubes' radius everywhere. With Gradient: NodeSize from and to. | 0.5 mm |
| EndOffset | Each tube's first ring this many node radii past where it leaves its node. With little room it moves to the segment's middle, or goes. | 1 |
| StrutSize | The tubes between the nodes this many times their size; the nodes keep theirs. | 1 |
| Segment | No gap between a tube's loops longer than this, filled with evenly spaced rings. 0 adds none. | 0 |
| KinkAngle | In radians: a curve bending sharper than this at a point gets a node there. | 0.6 |
| CubeFit | A node whose veins each leave through their own face of a cube, near enough square, is built as that cube. | 0 |
| Caps | None, Round, or Flat (a sharp rim). | Round |
| Curves | Spline: each vein as a smooth curve through every point it grew through, with points spaced for MultiPipe; forks, tips and kinks stay put. As grown: a point every segment, as 1.19.0. | Spline |
| Ring spacing | With Spline: the points this many tube radii apart, the tube MultiPipe builds there (NodeSize, the gradient's size or the vein's own, times StrutSize); closer where a vein turns more than 15° (or 4/5 of KinkAngle), never closer than 3/4 of a grown segment. 2.4 makes square faces. | 2.4 |

**Against Rhino 9's MultiPipe** (to 0.0001 mm, every point and face):

| Test | Exact |
| --- | --- |
| Sweep: 10 networks × NodeSize 0.5, 1 × EndOffset 0–2 × StrutSize 0.5–1.5 × Segment 0, 2 × Caps | 1,296 of 1,440 |
| Random forks of 3 veins / of 3 tapered veins | 100 of 100 / 44 of 44 |
| Random forks of 4 veins | 103 of 104 (101 in 1.21.2) |
| Random forks of 5 to 8 veins | 378 of 396 (336 before 1.23.1, 314 in 1.21.2, 270 in 1.21.1) |
| Forks of 4 veins tipped just out of flat, at three NodeSizes and strut lengths | 67 of 69 (the rest 0.00014 mm off) |
| CubeFit: tees at every angle and CubeFit, corners, bends, 3D tees | 125 of 125 |
| Loops: three node shapes, seven EndOffsets, struts stepped | 7,192 of 7,224 (the rest exact ties) |
| An attractor lattice, decoded from a Grasshopper picture: 8 × 8 lines, sizes by distance to a point, flat caps, 7 settings | 7 of 7 |
| 49 grown vein networks (the presets, 100 to 600 attractors, Curves: As grown) | 99.98 % of points and 99.89 % of faces; 24 networks every point and face (4 before 1.23.2) |
| Two forks on a straight tube, the far one's veins turned in 3° steps (3- and 4-vein forks, both ways round, off the axes) | 2,220 of 2,400 (1,656 before 1.23.3; most of the rest exact ties) |
| Two forks on a strut too short for a ring, the far one turned in 3° steps, drawn either way and listed either way | 854 of 1,920 (819 before 1.23.4; most of the rest the 8 ρ reach limit) |

Forks of four or more veins (1.20.3): a fork whose hull corners fuse into two poles shared by every vein keeps those poles where fusing put them; every seam and side point is aimed at its edge's two corners as they were before fusing; and veins whose tips lie within 0.001 of their best-fit plane are built as a flat fork, as Rhino's plane fit allows, each seam at the height of the vein before it. From 1.20.4 a side takes its point only where that point lies more than ρ from both its corners, as Rhino leaves out short edges, and corners fuse edge by edge in order of their two veins, each at the midpoint of the two it joins. Rhino's own result depends on the order the veins come in where corners fused; the forks that still differ are mostly forks of 5 to 8 veins where Rhino fuses in another order.

The 144 sweep results that differ are a tree, where one of its 16 bands puts its two triangles one point over. The six-vein fork, once taken for a tie Rhino breaks another way, follows Rhino's fusing walk (1.21.2): vein by vein in their given order, round each clockwise from its first-listed neighbour. The smooth surface passes each control point where Rhino's does, to 0.000001 mm. Every one of the 17 saved networks closes, and its STEP is one valid closed solid in OpenCascade. Grown networks cross themselves more than with Grafted (1,450,342 crossing pairs over 17 networks, against 282,445), as Rhino's own MultiPipe does.

**A node's reach (1.21.1).** A node puts its seams, sides and hull corners at ρ over the sine of an angle between its veins, so two veins leaving almost side by side, or a vein folding back, threw a point far out: 28 ρ at 4°. Every such point now stays within 8 ρ of its node (1.21.3; 1.21.1 kept them within 6 ρ). Rhino's own nodes reach 7.6 ρ (two nearly parallel branches in the test sweep) and 7.1 ρ (450 random hull forks of 4 to 8 veins), so 8 ρ leaves every node these tests decode as Rhino builds it; 6 ρ made those two branches differ on all 144 of their settings, and 24 random forks. The Voronoi box lattice from Remesh Studio reaches 1.5 mm out of its box (0.9 mm at 6 ρ, 13.4 mm with no cap). Measured with 6 ρ in 1.21.1: of the 8 presets grown to the end, Lattice's farthest point came in from at least 99 radii to 1.9, Join's from 6.3 to 4.3, and the other six were unchanged.

### Curves for MultiPipe and Length taper (1.20.0)

![Five ways to prepare the same grown veins for Rhino's MultiPipe, each built by Rhino 9: raw veins make lumpy tubes; a resampled polyline is cleaner; a cubic spline through the grown points, spaced to the tube's width, is smooth and keeps Murray's widths (picked, in green); one curve a vein is smoothest but its twigs flare.](docs/rhino-curves.jpg)

MultiPipe puts a ring at every point of a curve and turns it with the bend there, so grown veins, with a point every segment, made lumpy tubes. **Curves: Spline** runs each vein through a cubic spline that passes through every point it grew through, then spaces points along it by the tube's own width (**Ring spacing**), so the tubes come out smooth. Forks, tips and kinks stay where they grew; a kink keeps its grown neighbours, so it stays a MultiPipe node, and nothing sits within two tube radii of a fork, where MultiPipe builds its node (1.20.1). Given the same splined curves, Rhino's MultiPipe builds the same net as ours, and OBJ centre lines exports them.

**On grown networks** (Veins sizes, against Rhino 9 given a SizePoint at every point): 1.19.0 turned the rings differently from Rhino along bent veins. A ring at a point where a vein bends points one corner along the bend; a fork's first ring next to such a point turns halfway between the fork's mouth and that ring, from the two points nearest each other as seen along the tube (1.20.2: a fork's pole can be nearer than a seam closer in angle); and a vein with points along it has 4-point rings, whatever its fork's mouth.

| Network | Rhino's control points we build, 1.19.0 → 1.20.0 |
| --- | --- |
| Bean, 100 attractors | 14 % → 99.5 % |
| Bean, 600 attractors | 42 % → 98.4 % |
| Bean, organ vessels, coral and tree at 100, 200 and 400 attractors (12) | 98–100 % |

The rest are at forks of four veins, and at some bands from a 5-point mouth to a 4-point ring. With 1.20.1's spline (room round forks, kinks kept), Rhino given the same curves matches every point of the bean, organ vessels, coral and tree at 100 attractors, and 99.5 % of the surface vessels (1.20.4; 99.5–100 % in 1.20.3, 98.9–100 % in 1.20.2, 96.5–99.9 % in 1.20.1); 4 of 429 first rings next to a bend still turn otherwise, by under 2°. Over all 49 grown networks Rhino built for these tests, 1.20.4 builds 99.96 % of its points, every point of 34 of them (1.20.3: 99.92 %, 1.20.2: 99.15 %). On the bean at 100 attractors in the app, Spline built 560,192 triangles where As grown built 633,728 (1.20.0).

**Length taper** (Surface tab, Sizes) makes Murray's widths smooth, as Grasshopper's MultiPipe trees look. Each point's flow counts the tips beyond it plus the vein beyond it, so a vein narrows a little at every point (0.2: about 8 % next to a tip, 3 % ten points in, under 1 % fifty in), and the flows still add up at every fork. It counts segments, not millimetres, so changing Segment length after growing leaves the widths alone (1.20.1). With Grafted forks, Length taper can split the Tree preset with Loops into 2 or 3 pieces (at 0.1 or 0.2 here), so it starts at 0; Forks: Rhino stays one piece.

## Known limits

Measured on 2026-11-23, the Smooth tubes on 2026-11-29 and 1.4.0's tools on 2026-11-30, on this Mac (Apple M1 Max). In-app numbers come from the production build in headless Chrome, driven through the real buttons and file choosers.

### The presets

| Preset | Model, where | Attractors | Grown in | Vein points | Attractors left | Loops, joins |
| --- | --- | --- | --- | --- | --- | --- |
| Organ vessels | Kidney, inside | 3,000 | 0.37 s | 5,745 | 4 | |
| Tree | Tree, inside | 2,500, near the wall | 0.64 s | 4,967 | 5 | |
| Coral | Sphere, inside | 4,000, random | 0.67 s | 12,292 | 0 | |
| Surface vessels | Heart, surface | 3,000 | 0.76 s | 5,089 | 0 | |
| Lattice | Vase, surface | 2,500 | 1.46 s | 7,094 | 1 | 1,137 loops, 48 of them near misses closed as growth stopped |
| Roots round a pot | Pot, surface | 2,500 | 0.74 s | 5,629 | 2 | |
| Inlet to outlet | Lens, inside, Join | 900, shared | 0.56 s | 3,427 | 6 | 467 joins, 311 dead ends trimmed |
| Two interwoven | Lens, inside, Interweave, Grow as a front 100 steps | 3,000 each | 3 s in the app (1.23.0) | 8,935 | 40 of 6,000 | Closest gap 0.60 mm, as set; each tree fans out from its root |

### Loops (1.3.0)

The presets with Loops on, measured headless on 2026-11-30. Near misses are vein ends within the kill distance of their own system, more than 8 segments away along the tree. Stubs are vein ends of one or two segments, which Leave out stubs leaves out. Zig-zag is the mean turn from one segment to the next along veins that feed at least 64 ends.

| Design | Near misses, 1.2.1 → 1.3.0 | Vein ends, 1.2.1 → 1.3.0 | Stubs of those ends, left out | Zig-zag |
| --- | --- | --- | --- | --- |
| Lattice | 61 → 3 | 163 → 105 | 98 | 2.0° |
| Organ vessels, Loops on | 156 → 0 | 377 → 221 | 209 | 6.4° |
| Coral, Loops on | 155 → 0 | 655 → 500 | 381 | 20.5°, as with Loops off: its Wiggle is 0.7 |
| Surface vessels, Loops on | 105 → 0 | 232 → 127 | 119 | 3.1° |
| Tree, Loops on | 141 → 0 | 237 → 96 | 86 | 5.4° |
| Roots round a pot, Loops on | 72 → 2 | 186 → 116 | 104 | 2.9° |
| Two interwoven, Loops on | 1,447 → 414 | 3,019 → 1,986 | 1,847 | 9.6° |

The near misses left are joins the rims or the Gap refuse. Along every join, the veins keep at least the edge clearance from the wall or rims. With Loops off, every preset grows bit for bit as in 1.2.1.

At the default Speed of 3 steps a frame, growth is held to the screen: about 170 steps a second (Coral grew 112 steps in 0.67 s). Surface vessels was timed again for 1.1.2 on a busy machine; the others grow exactly as with 1.1.0. Over six seeds, 1.1.0 left as many attractors as 1.0.0 on these models, give or take a few: 33 and 33 in all for Tree, 26 and 26 for Organ vessels, 10 and 12 for Surface vessels.

### Min rise and Flat base (1.4.0)

The presets grown headless on 2026-11-30, with Min rise off and at 45°, read by To print. A segment's rise is measured from the vein before it; joins that close loops are short bridges between veins and don't count. Balance is how far the centre of mass sits from the upright line through the middle of the roots.

| Design | Off: under 45° | Off: balance | 45°: attractors left | 45°: under 45° | 45°: height, with Flat base |
| --- | --- | --- | --- | --- | --- |
| Tree | 1,939 of 4,966 | 0.5 mm | 814 of 2,500 | 0 of 4,515 | 141.1 mm, 135.0 mm |
| Coral | 7,194 of 12,291 | 0.1 mm | 1,625 of 4,000 | 0 of 12,736 | 100.4 mm, 97.9 mm |
| Lattice, 6 roots low on the vase | 3,912 of 6,801 | 0.7 mm | 741 of 2,500 | 0 of 4,098 | 125.7 mm, 121.9 mm |
| Roots round a pot, 6 roots low on the pot | 3,148 of 5,847 | 1.7 mm | 817 of 2,500 | 0 of 4,024 | 95.2 mm, 92.6 mm |
| Organ vessels | 5,101 of 5,744 | 9.6 mm | 2,884 of 3,000 | 1 of 302: the level entry | 24.2 mm, 22.5 mm |
| Inlet to outlet, Two interwoven | 2,056 of 2,240; 8,997 of 9,980 | 1.3 mm, 0.4 mm | 888 of 900; 5,977 of 6,000 | 2: the level entries | |
| Surface vessels, Lattice, Roots round a pot | 5,067 of 5,088; 6,838 of 6,983; 5,570 of 5,623 | 3.0, 0.4, 1.1 mm | all but 3 to 7: no vein can climb from their roots at the top or the rim | | |

- Veins can only climb, so presets rooted at the top, the rim or the side of a model reach little at 45°. The kidney's vessels enter at its dent, on its side: from there, veins climbing at 45° reach 116 of its 3,000 attractors. Put roots at the bottom, with the Roots tool.
- An entry from the skin into the model runs along the skin's normal, so a root entering from the side starts with one level segment, which To print counts.
- In the app, Tree with Min rise 45° typed into its box read the same as headless: 0 of 4,515 under 45°, 0.5 mm off the roots, 94 × 93 mm, 141.1 mm. The project saved with ⌘S and opened again came back at 45°.
- Flat base on Tree at 45°, exported in the app: Smooth, 462,016 triangles, closed, one piece, standing on a flat face of 98 mm² at its lowest vein; Solid, 654,836 triangles, watertight, 114 mm². The trunk is 6.1 mm in radius, 117 mm² across. Without Flat base, the trunk stood on a round cap 3.7 mm below its lowest vein.
- With Solid tubes, 90 % of the width of a vein 0.8 mm wide lies flat on the bed at Normal and Fine detail. At Draft, veins that thin touch the bed but keep a rounded edge: the grid is only 1.1 points across their radius.
- To print measures round tubes, as Solid tubes print. Smooth tubes' round ends are a little shorter: without Flat base, Tree's Smooth STL is 138.7 mm tall, not 141.1 mm. With Flat base the two agree within 0.1 mm.
- With Min rise off, all 14 designs (the presets, with Loops on and off) grow bit for bit as in 1.3.0, as fast.

### Fillets, smoothing and stubs (1.4.0)

Fillets on every preset, Solid tubes at Normal detail, measured headless on 2026-11-30. Before 1.4.0's cell rule, the same fillets left open edges where thick trunks meet thin twigs: 262 on Tree (in 4 pieces), 192 on Organ vessels, 68 on Coral.

| Design | Open edges | Pieces, as without fillets | More material, same grid | Grid |
| --- | --- | --- | --- | --- |
| Organ vessels | 0 | 1 | 6.4 % | 0.284 mm |
| Tree | 0 | 1 | 6.2 % | 0.425 mm |
| Tree, Min rise 45° | 0 | 1 | 6.9 % | 0.425 mm |
| Coral, and Coral with Loops | 0, 0 | 1, 1 | 6.2 %, 8.3 % | 0.333 mm |
| Surface vessels | 0 | 1 | 3.2 % | 0.261 mm |
| Lattice | 0 | 1 | 6.0 % | 0.375 mm |
| Roots round a pot | 0 | 6, one for each root | 2.9 % | 0.323 mm |
| Inlet to outlet | 0 | 1 | 4.4 % | 0.250 mm |
| Two interwoven | 0 and 0 | 1 and 1 | 4.7 % | 0.228 mm |
| Organ vessels, Tree, Surface vessels, Roots round a pot, with Loops | 0 each | 1 each | | |
| Lattice and Coral, smoothed and tapered | 0, 0 | 1, 1 | | |

- Two interwoven with Loops is watertight with fillets too, but comes out in about 30 pieces with or without them (34 and 33 at a 0.25 mm grid; with fillets 34 and 35): narrowing to keep the Gap takes some tubes down to nothing, as in 1.3.0.

- Fillets take the grid's budget down to 16 million points, so big networks at Normal can be a little coarser than without: on Organ vessels 0.284 mm, not 0.25 mm, and the status says the finest tips came out rounder.

Smooth centre lines and Smooth taper together, on the presets. Zig-zag is the mean turn from one grown segment to the next; width change is the most a width changes along one segment.

| Design | Zig-zag | Most a point moved | Width change along a segment | Under 45° | Smooth tubes |
| --- | --- | --- | --- | --- | --- |
| Organ vessels | 16.6° → 8.1° | 0.57 mm, half the clearance | 4.76 → 0.53 mm | 5,101 → 5,086 | closed, 1 piece |
| Tree | 10.0° → 4.8° | 0.68 mm | 10.89 → 0.90 mm | 1,939 → 1,961 | closed, 1 piece |
| Tree, Min rise 45° | 6.1° → 2.7° | 0.68 mm | 10.89 → 0.86 mm | 0 → 0 | closed, 1 piece |
| Coral | 26.8° → 7.3° | 0.50 mm | 4.20 → 0.58 mm | 7,194 → 6,762 | closed, 1 piece |
| Surface vessels | 6.5° → 4.1° | 0.19 mm, a quarter of the tip width | 4.02 → 0.53 mm | 5,067 → 5,068 | closed, 1 piece |
| Lattice | 13.8° → 9.3° | 0.30 mm | 6.30 → 1.13 mm | 6,838 → 6,849 | closed, 1 piece |
| Roots round a pot | 6.6° → 3.5° | 0.24 mm | 4.90 → 0.65 mm | 5,570 → 5,570 | closed, 6 pieces |
| Inlet to outlet | 12.6° → 9.1° | 0.50 mm | 2.85 → 0.41 mm | 2,056 → 2,052 | closed, 2 pieces |

- Without Min rise, smoothing may make a few segments flatter, as on Tree (1,939 → 1,961 under 45°). With it, none: the contest's own smoothing, without that check, made 366 of Tree's 4,515 segments flatter than 45°, the flattest 36.3°.
- Inlet to outlet's two Smooth pieces: with Smooth taper, a branch that finds no face free on its tube starts inside it (8 such branches, not 5), and one of them has no other join. Your slicer joins it; Solid tubes are one piece.
- Two interwoven isn't smoothed: smoothing could undo the Gap.
- All together in the app, as a Tree mode would use them: Tree at Min rise 45°, both smoothing switches, then Solid tubes with Fillets and Flat base: 642,056 triangles, watertight, one piece, a 141.5 mm² flat foot, made in 6.6 s; Smooth tubes with Flat base: 459,968 triangles, closed, one piece, 98.1 mm². To print still read 45° and 0 of 4,515 under 45°.

Leave out stubs with Loops off leaves out twigs of one or two segments: on Organ vessels 1,192 vein ends become 432, on Tree 719 become 299, on Coral 1,736 become 884, on Surface vessels 575 become 156, on Roots round a pot 637 become 168, and on Two interwoven 2,077 become 800.

### Tree mode (1.5.0)

The default tree of each shape, grown headless on 2026-11-30, with its roots: Smooth tubes at Normal detail, Solid tubes with Fillets and Flat base.

| Shape | Vein points | Attractors left | Under 45° | Balance | Height | Solid | Smooth |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Fir | 277 | 35 of 220 | 0 of 261 | 0.5 mm | 136.2 mm | watertight, 1 piece | closed, 3 pieces |
| Goblet | 413 | 25 of 220 | 0 | 0.1 mm | 148.5 mm | watertight, 1 piece | closed, 3 pieces |
| Round | 450 | 34 of 220 | 0 | 1.0 mm | 148.4 mm | watertight, 1 piece | closed, 1 piece |

- Roots: 636 points grown in under 0.1 s, the same every time.
- In the app, the Fir exported with Fit to height at 179.5 mm: 143,528 triangles, watertight, one piece, 179.5 mm tall, on 2,744 mm² of flat roots.
- The attractors left are above the 45° cone from the trunk, where no vein can climb: the crown's tip.

### Gil's models

Gil's STL files, each opened in the app and grown with Organ vessels (inside) and Surface vessels (on the surface), which fit their lengths to the model.

| Model | Triangles | Size | Preparing to grow inside | Inside: vein points, attractors left | On the surface: vein points, attractors left |
| --- | --- | --- | --- | --- | --- |
| weave.stl, open | 1,752 | 90 × 90 × 90 mm | 2.0 s | 12,136, 22 of 3,000 | 5,843, 10 of 3,000 |
| nih-brain.stl | 250,000 | 169 × 133 × 139 mm | 2.4 s | 8,975, 31 of 3,000 | 11,519, 382 of 3,000 |
| ZuluTag_v3.stl | 3,002 | 47 × 7 × 29 mm | 0.7 s | 2,298, 590 of 3,000 | 6,173, 103 of 3,000 |
| springpot.stl | 6,882 | 120 × 120 × 122 mm | 3.2 s | 486, 1,725 of 3,000 | 9,067, 489 of 3,000 (456 on the saucer, with no root) |
| Untitled.stl, open | 181,364 | 28 × 33 × 4 mm | 0.7 s | No room for a root | 3, 2,994 of 3,000 |

Preparing to grow inside includes placing the attractors. Preparing to grow on the surface took 0.5 s for the brain and 0.8 s for Untitled.stl. Growing took 0.70 s inside the brain (measured with 1.1.0, which grows it the same).

With 1.0.0, each attractor pulled only its nearest vein, even one across a wall or a fold that couldn't grow to it. These files left many more then. On the surface, 1.1.2 also keeps veins off the underside each closed model stands on:

| Model | Inside: attractors left, 1.0.0 → 1.1.2 | On the surface: attractors left, 1.0.0 → 1.1.2 |
| --- | --- | --- |
| weave.stl | 21 → 22 | 4 → 10 |
| nih-brain.stl | 212 → 31 | 776 → 382 |
| ZuluTag_v3.stl | 589 → 590 | 169 → 103 |
| springpot.stl | 1,725 → 1,725 | 1,707 → 489, 456 of them on the saucer |

Inside the brain, 1.1 left fewer with every seed tried: 212 → 31, 214 → 58, 216 → 42, 219 → 49, 220 → 43 and 230 → 41.

- **Folds.** Inside the brain, the veins now reach into its folds and growth ends Done. Over its surface, 382 of 3,000 attractors are still left, and the base it rests on stays clear.
- **Thin walls.** Inside fills only what is at least the edge clearance from the wall. The springpot's deepest point is 3.4 mm under its skin, so Inside grew 486 vein points and left 1,725 of 3,000 attractors, as before. The ZuluTag is the same: no vein can reach 590 of its attractors inside.
- **Inside a pot.** Roots round a pot on the springpot now grow over the rim, down the pot's inside walls and over its floor, but not over its bottom, which sits in the saucer, nor low on its side, just above the saucer's floor. On the pot, 18 of its 2,118 attractors are left (945 of 1,870 with 1.0.0), and 452 vein points cover the inside floor (1 with 1.0.0).
- **Separate parts.** The springpot's saucer is a separate piece of the STL. The pot's foot sits in it, and elsewhere a 1 mm gap separates them. Veins never cross from one piece to another, as a print would join them there. So all 382 of the saucer's attractors wait for a root of their own, and the status says so. (While 1.1 was being made, veins that reached the pot's foot stepped across the gap: 1,332 vein points on the saucer. 1.0.0 had put 26 there.)
- **Crumpled sheets.** Untitled.stl is a ruffled sheet. Its deepest point is 0.22 mm under the skin, so it has no room inside. On its surface, the root sits 0.48 mm from the ruffled rim in a straight line, and with the 0.33 mm edge clearance growth stopped after 3 vein points. With Edge clearance at 0, the app's engine grew 2,569 vein points there (measured in Node), leaving 1,238 of 3,000 attractors.

### Exports

The five designer jobs, each grown and exported at Normal detail through the Export tab, with Solid tubes (the only kind before 1.2). The heart's veins are also shown with Smooth tubes, exported through the 1.2.0 build on 2026-11-29.

| Job | Model | Preset | Vein points, attractors left | File | Triangles | Size | Made in |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Vessels inside an organ | nih-brain.stl | Organ vessels | 8,975, 31 of 3,000 | STL | 1,468,668 | 73.4 MB | 4.6 s |
| | | | | 3MF | 1,468,668 | 17.2 MB | 5.6 s |
| Vessels over a heart | Heart | Surface vessels | 5,089, 0 | 3MF with the model | 1,066,204 | 12.2 MB | 4.9 s |
| | | | | STL, veins alone | 1,016,340 | 50.8 MB | 5.1 s |
| | | | | Smooth STL, veins alone | 608,448 | 30.4 MB | 0.2 s |
| | | | | Smooth 3MF, veins alone | 608,448 | 7.2 MB | 0.1 s |
| | | | | Smooth STL at Draft | 152,112 | 7.6 MB | 0.0 s |
| | | | | OBJ SubD net | 19,014 quads | 0.95 MB | |
| A lamp shade lattice | Vase | Lattice | 7,094, 1 (1,089 loops) | STL | 1,493,248 | 74.7 MB | 5.6 s |
| | | | | OBJ centre lines | 7,094 points | 0.3 MB | |
| Roots round a pot | springpot.stl | Roots round a pot | 12,680, 400 of 2,500 (382 on the saucer, with no root) | 3MF with the model | 2,139,406 | 24.6 MB | 9.8 s |
| A tree to print | Tree | Tree | 4,967, 5 | STL | 780,940 | 39.0 MB | 3.2 s |

Every file came out watertight by the app's own check. The four STLs were read back and welded again, as a slicer does: none has an open edge, and each is one connected piece. The pot's 3MF is 24.6 MB, not 16.5 MB as with 1.0.0, as the veins now cover the pot inside and out. The heart's and the pot's files were made again for 1.1.2 on a busy machine, which slowed the unchanged exports by 10 to 60 %, so their times are high.

**Sliced for a printer.** Each file as the app exported it, in Bambu Studio for a Bambu A1 mini (180 mm bed): PLA, 0.4 mm nozzle, 0.2 mm layers, 15 % infill, 2 walls, tree supports. None has been printed yet.

| Job | File | Print time | PLA | Time spent on supports | Slicer warnings |
| --- | --- | --- | --- | --- | --- |
| Vessels inside an organ | STL | 18 h 48 min | 230 g | 42 % | None |
| Vessels over a heart | 3MF with the model | 2 h 41 min | 72 g | 4 % | None |
| | STL, veins alone | 4 h 34 min | 44 g | 41 % | None |
| | Smooth STL, veins alone | 4 h 35 min | 45 g | 42 % | None |
| A lamp shade lattice | STL | 8 h 4 min | 105 g | 16 % | None |
| Roots round a pot | 3MF with the model | 9 h 12 min | 144 g | 6 % | None |
| A tree to print | STL | 5 h 51 min | 71 g | 20 % | None |

- Everything fits the 180 mm bed; the organ's vessels print between 14 and 168 mm.
- With 1.1.0, the pot had 12 overhangs the slicer couldn't support: roots had grown over the pot's bottom, in the 1 mm gap above its saucer. 1.1.1 kept veins off the underside a model stands on, and the warning went; a narrower underside in a 1.1.2 draft brought 2 back, from roots low on the pot's side just above the saucer's floor. 1.1.2 measures the room below each spot a vein lands on, and the pot slices with no warnings: its nearest tube now ends 0.57 mm above the saucer's floor.
- The organ's vessels and the heart's veins alone spend 41 to 42 % of their time on supports, much of it inside the network, which will be hard to remove. The heart with raised veins is the easiest print.
- Even without veins, the springpot's STL puts its pot 1 mm above its saucer, and a slicer fills that gap with supports: print the two apart.

### Smooth tubes

- **Shared forks take forks of three veins with room round them.** In grown networks most forks stay grafted. Busy nodes of four tubes or more always graft.

Each preset as above, its Smooth tubes made at Normal detail by the app's code in Node, as the export worker runs it (1.2.1; the time is the best of three). Where the smooth surface crosses itself was counted on its Draft surface, triangle against triangle; places are crossings more than about 3 mm apart.

| Preset | Net | Triangles | Made in | Surface that crosses itself | Places | Bumps | Twigs left inside their tube |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Organ vessels | 30,050 quads | 961,600 | 0.19 s | 0.89 % | 165 | 279 | 31 |
| Tree | 17,870 quads | 571,840 | 0.10 s | 0.69 % | 88 | 218 | 93 |
| Coral | 61,006 quads | 1,952,192 | 0.39 s | 0.26 % | 118 | 248 | 23 |
| Surface vessels | 23,054 quads | 737,728 | 0.11 s | 0.19 % | 13 | 211 | 44 |
| Lattice | 31,802 quads | 1,017,664 | 0.21 s | 6.3 % | 304 | 31 | 63 |
| Roots round a pot | 24,892 quads | 796,544 | 0.13 s | 0.08 % | 17 | 273 | 32 |
| Inlet to outlet | 13,170 quads | 421,440 | 0.07 s | 14 % | 249 | 0 | 0 |
| Two interwoven | 54,292 quads | 1,737,344 | 0.34 s | 1.2 % | 275 | 567 | 2 |

- Every net is closed, every face a quad, with as many separate pieces as the veins have: one, or one for each root system or interwoven system. Now and then a fork has more branches than its tube has faces nearby: such a branch starts inside its tube as a closed piece of its own, which your slicer joins. Grown to the end, with Loops on or off, every preset above came out with no such piece in all 54 runs (eight presets, three seeds each); of 500 random networks built to be awkward, 31 had one or more.
- **Where the surface crosses itself.** Mostly where branches leave a tube close together, and at some bumps, or where thick vessels split within a short distance, as at an organ's hilum or the top of the heart where its veins start. About half of it is where veins pass through each other (see Where Smooth tubes cross themselves, 1.10.2). A slicer joins crossing tubes as it slices (the heart's veins sliced with no warnings). A CAD app's ToNURBS, or a boolean or shell on a STEP solid, may fail there. In Tree mode, Smooth tubes grow the roots from four buttresses that meet in the middle of the trunk's foot (1.22.0): one piece, which crosses itself nowhere near the foot with Grafted. Before, from 1.10.0, each root ran into the trunk's foot as a tube of its own, and before that the roots climbed the trunk alongside it, and the tree crossed itself on about 1.6 % of its surface. Lattice and Inlet to outlet are dense webs of loops, with short veins between their forks: use Solid tubes for those.
- **Bumps and twigs left out.** A twig too short to clear the tube it leaves grows out of the face that looks at its tip, as a small bump about 0.2 mm taller than the vein, as Solid tubes show it. Only a twig wholly inside its tube is left out. (1.2.0 left out every short twig, and most stuck out by 0.5 to 1 mm.)
- **Widths.** Along straight and tapered runs the surface is within 1.5 % of each vein's width. At bends it rounds the inside and outside a little: 91 to 108 % at a bend six times the vein's radius, 81 to 113 % at three times, and about half to one and a quarter on a sharp zigzag.
- **Shallow forks.** A branch that leaves its tube at a narrow angle grows out of it where it clears it, so the crotch starts a little further along than the veins meet. A twig right at such a fork can fall just outside the smooth surface: 30 of the tree's 93 twigs left out, and 4 of the organ's 31.
- **Hubs** where several thick vessels split close together, such as the tree's crown and the organ's hilum, can have creases and flat patches.
- **MultiPipe's settings** (1.11.0):
  - **Kink angle** mitres bends up to 135°; sharper ones, and bends where a branch grows out, flow round. A mitred corner is sharp, not a crease: at 90° it reaches 85 % of a mitred square pipe's corner.
  - **Flat caps** cross themselves more on dense designs, where tips end close to other tubes (see the table above).
  - **Cap type None** leaves the STL, OBJ and 3MF open at the ends, as the export says, and the STEP holds those pieces as surfaces, open where the STL is (since 1.16.2). Choose Round or Flat to print.
  - **Fit** leaves the rings round each fork where they are; fitted too, they tipped the branches' faces into the branches, and the tubes crossed.
  - The Surface tab's settings, like Detail, Tubes and the MultiPipe section (Forks: Rhino and its inputs), aren't saved in project files yet; Sizes (Width rule, Tip width, Widest, Murray exponent, Length taper) are.
  - With Forks: Rhino and Curves: Spline, a few points on a busy network still turn past KinkAngle (3 to 17 on the saved networks at the default KinkAngle, 2 to 41 at 0.2), so MultiPipe builds a small node there; and a closed ring of veins with no fork on it gets no tube, as in Rhino.
- **Shaping the curves** (1.12.0):
  - **Bevel** rounds a corner only within half of each segment beside it, so on veins grown 1 mm a step it rounds a sharp bend only a little. For rounder bends, Resample with a longer Point spacing first.
  - **Shaping changes how much the surface crosses itself.** On six presets at 600 attractors: Resample at 2 segments +11 %, all three together +20 %, Smooth centre lines +40 % and Smooth with a fillet +49 %. On a small network (100 attractors), Smooth with a fillet crossed nowhere, against 55 pairs as grown. Every shaped design stays closed.
  - **Interwoven systems** aren't shaped: their tubes keep the Gap by narrowing where they pass close, and moving the curves could undo it.
- **Checking the curves** (1.13.0):
  - **Hairpins** (1.16.0) fold the surface through itself, about a hundred crossing pairs each, whatever the Surface settings: Kink angle mitres bends up to 135° only. Smooth centre lines and Bevel corners open some of them up. Grown veins seldom turn back so sharply (5 in 16 grown networks), but leaving out a stub could make one where the two veins left at its fork met at a sharp angle; since 1.16.0 Clean up keeps those stubs.
  - **Close forks, ends inside another tube, folds and tubes passing through each other** are flagged, not fixed: the fixes tried made the surface cross itself more on some designs. A slicer joins crossing tubes as it slices.
  - **Clean up leaves out stubs,** so a design has fewer twigs: 63 of 245 tips on a network grown from 300 attractors, and about a third at 1,500. Switch it off (Grow tab) to keep them all.

### Growth at larger counts

The app's engine in Node, as the worker runs it, at up to the most attractors the app allows. One run each.

| Design | Attractors | Placing them | Steps | Vein points | Attractors left | Growing | Per step |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Organ vessels, kidney | 3,000 | 0.03 s | 58 | 5,745 | 4 | 0.11 s | 1.8 ms |
| | 20,000 | 0.23 s | 57 | 11,318 | 0 | 0.58 s | 10.1 ms |
| | 60,000 | 0.73 s | 57 | 14,421 | 0 | 1.72 s | 30.1 ms |
| Surface vessels, heart | 3,000 | 0.02 s | 123 | 5,064 | 0 | 0.10 s | 0.8 ms |
| | 20,000 | 0.15 s | 122 | 8,163 | 0 | 0.47 s | 3.9 ms |
| | 60,000 | 0.51 s | 122 | 10,080 | 0 | 1.49 s | 12.2 ms |

Preparing the kidney's inside took 0.8 s. At 3,000 attractors the engine grows exactly what the app does: 5,745 and 5,064 vein points. Measured with 1.1.0; 1.1.2 keeps veins off the heart's base and grows it with 5,089 vein points. A step takes up to 15 % longer than with 1.0.0 here. In the folded brain a step inside takes 5.8 ms on average, against 2.1 ms with 1.0.0, and the slowest 16 ms; testing every vein, with no limit, took 52 ms on average and 180 ms at worst.

### Other limits

- **Caps:** STL files up to 1,500,000 triangles, 60,000 attractors (each, with Interweave), 400,000 vein points, and 24 million grid points for the tubes. Growth stops at the vein point cap and says so.
- **Big prints make big files:** 0.8 to 1.5 million triangles and 39 to 75 MB as STL for the designer jobs. A 3MF is about a quarter of the size.
- **Veins never cross between separate pieces of a model.** Give each piece its own root; the status says when attractors are left on a piece without one. They keep their centre lines apart, not their tubes: on the springpot the nearest tube passed 0.04 mm from the saucer without touching it, so a wider vein there could still join the two.
- **A stray triangle far from the model makes the model bigger,** and every length that follows its size grows with it: the presets' lengths, and the underside's depth. Remove debris in your CAD app first.
- **Inside a model, changing the kill distance searches all the veins again,** as it sets how far that search reaches: at 60,000 attractors it takes about 2 s. The worker takes only the latest change of a moving slider.
- **A twig of one or two segments becomes a bump or a branch of the Smooth tubes by the last digit of its length,** so the same project can make a few dozen bumps differently in Safari and Chrome. Every result is closed.
- **Refine curves works on the page itself.** Clean up, Resample and Bevel take a few tenths of a second on the biggest networks (about 50,000 points), so a slider there moves in steps; the check that follows runs in a worker. Colours, Model looks and Speed don't redo the curves.
- **The design isn't kept in the browser between visits.** Save a project to keep it. Closing or reloading the page with unsaved veins asks first.
- **Interwoven systems are narrowed apart only when growth pauses,** so the closest gap shows then. Exports always use the veins as they are once growth has stopped.
- **A flat base comes out a little wider than the tubes' outline where a round vein only grazes the bed,** as anything within half a grid cell of the bed (0.26 mm at Normal on Tree mode's tree) is pressed flat onto it. A folded sliver at the rim is now rare: none on Tree mode's tree, and 3 in all over 200 random root networks (see [A clean flat base](#a-clean-flat-base-1237)).
- **Tested in Chrome on a Mac.** In 1.23.5, growing, every export, saving, reopening and Undo were also run in WebKit, Safari's engine, and touch was tried in Chrome's phone emulation. Safari itself, Firefox and real touch devices haven't been tried yet. The designer jobs have been sliced (see [Exports](#exports)), but none has been printed yet.

## Development

```bash
npm run lint      # ESLint, zero warnings
npm test          # Vitest
npm run build     # type-check and build to dist/
```

| Folder | What's in it |
| --- | --- |
| `src/veins/` | The engine, plain TypeScript: `engine.ts` (growth, Join, Interweave and Min rise), `inside.ts` (the inside of a model: distance grid, sight lines, attractors, roots), `surface.ts` (the skin: steps along it, folds over edges, rims, attractors, roots), `network.ts` (widths, trimming, gaps between systems, counts), `kdtree.ts`, `grid.ts`, `domain.ts`, `random.ts`, with tests, including `review.test.ts` for problems found in review and QA |
| `src/wild/` | The experiment Grow with your pulse: its beats and its bar, loaded only when it's opened |
| `src/worker/` | The growth worker and its frame protocol (`runner.ts`), and the export worker that builds the tubes, with a test |
| `src/lib/` | Settings and presets, the design, project files, the built-in models, STL in and out, the view (`view.ts`), its smoothing (`shape.ts`), its Resample and Bevel (`curves.ts`) and its check and Clean up (`check.ts`), the To print readout (`print.ts`), the tubes to print (`skin.ts`, with `tubes.ts` and `voxel.ts` for Solid tubes and fillets, `subd.ts` for Smooth), the STL, 3MF and OBJ exports, a small zip writer, and undo |
| `src/engine/` | Even remesh's engine: `remesh.cpp`, the changes to pmp-library (`pmp-remesh.patch`), the built WebAssembly, and `build.sh`, which builds it again (needs Emscripten and CMake; nothing else here does) |
| `src/components/` | The 3D view (React Three Fiber, with the tubes drawn as copies of one shape), the panels, bars, tooltips, dialogs and tabs |
| `src/useVeins.ts` | The page's model: the design, the worker, undo and saving state |
| `docs/` | The pictures in this README |
| `test-fixtures/` | A project saved by the app, which every later version must still open |
| `local/` | Not in git: probes, QA scripts, wedges (`local/qa/curve-shaping/`: a page that draws each recipe through the app's own code) and test models |

## Sources and credits

- The method is from Runions, Lane and Prusinkiewicz (2007), *Modeling trees with a space colonization algorithm*, and, for loops, Runions, Fuhrer, Lane, Federl, Rolland-Lagan and Prusinkiewicz (2005), *Modeling and visualization of leaf venation patterns*.
- Min rise borrows the gravitropic set-point angle of Digby and Firn (1995), *The gravitropic set-point angle (GSA): the identification of an important developmentally controlled variable governing plant architecture*, Plant, Cell & Environment 18, 1434–1440.
- STEP NURBS makes its faces by Loop and Schaefer (2008), *Approximating Catmull–Clark subdivision surfaces with bicubic patches*, ACM Transactions on Graphics 27, 8.
- Even remesh is Remesh Studio's engine: pmp-library (Sieger and Botsch), MIT, in `src/engine` with its license and the changes made to it (`pmp-remesh.patch`).
- Fillets use Inigo Quilez's polynomial smooth minimum, and the Solid tubes' round cones his exact distance.
- Join follows Kinstlinger et al. (2020), *Generation of model tissues with dendritic vascular networks via sacrificial laser-sintered carbohydrate templates*, Nature Biomedical Engineering 4, 916–932, and Nervous System's interpenetrating networks.
- Interweave's gap follows Hohl, Ebrahem, Jessen, ten Eikelder and Schillinger (2025), *A multi-compartment homogenized perfusion model for deforming hierarchical vasculature*, Biomechanics and Modeling in Mechanobiology 25, 10. Guy et al. (2020), IEEE Transactions on Biomedical Engineering 67, 1650, move colliding vessels apart instead.
- The engine's core, its loops and its nearest-point cache come from Gil's [Vessel Studio](https://github.com/gil336699/vessel-studio) (MIT). The voxel tools, surface nets and STL reading come from Gil's [Growth Studio](https://github.com/gil336699/growth-studio) (MIT). Both were copied in, not imported.
- Built with three.js, React Three Fiber, drei and three-mesh-bvh (all MIT).

## License

MIT. See [LICENSE](LICENSE).
