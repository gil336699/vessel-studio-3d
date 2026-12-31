# Changelog

## 1.24.0 2026-12-31

**New to try: Grow with your pulse.** At the bottom of the Grow tab, open Experiment. Find your pulse at your wrist or neck, and press Beat, or Space, each time you feel it. Each beat grows the veins one step, and a longer wait grows a longer one, so the vein keeps a trace of your rhythm. The kidney takes about 70 beats. What it grows is an ordinary design, and one Undo takes your beats back.

**Fixed**

- **Interwoven systems show their own colours on the surface.** The Surface stage and its pictures drew two or three interwoven systems all in system A's colour. The 3MF already had the right ones.
- **An export no longer waits for good.** In a page left open while the site was updated, the first surface or export failed with no advice, and after that every export waited for ever. The app now says to save the project, reload and open it again, and a second try works once the file is there.
- **Undo of a view change keeps your veins.** Hiding the attractors, say, while the veins grew, and undoing it later, threw away everything grown since.
- **Measurements agree with the file.** Total length counted veins that are left out of the view and the exports: Inlet to outlet said 3.32 m, and its file holds 2.64 m. Attractors left could say 0 while the status said 34 were left. Footprint counted round ends where Smooth tubes end flat.
- **A Gap widened after growing says so.** Where interwoven systems grew closer than the new Gap, tubes were left with no width at all, and exported without a word. The Export tab now warns, with how many.
- **Back closes an open dialog** instead of leaving the page.
- **On tablets and phones,** the quick start no longer covers the view's buttons, buttons are at least 44 px tall, and long messages are shown whole.
- **Wrong sentences corrected:** what Fine and Finest do, which setting Forks: Rhino takes for EndOffset, what Edge clearance measures, that Fit to height scales the STEP too, a Bambu A1's height (256 mm), the advice for tips rounder than asked, how long a stub can be, that overlapping parts of one network may not join in a CAD app, and the sizes of three built-in models.

## 1.23.9 2026-12-28

Even remesh now needs less than half the memory, so the largest Solid tubes can be made at Finest. Every design that worked before comes out the same, to the last bit.

- **What was wrong:** on a very large skin, Even remesh ran out of memory. Surface vessels at 600 attractors with Solid tubes at Finest (a skin of 1.97 million triangles) said "The remesh failed: std::bad_alloc", on the Surface tab and for the STL, with no file.
- **Now** that design's STL is made in 79 s: 5.66 million triangles, 283 MB, watertight. The Surface tab builds it too, and says it is too many triangles to draw, as it does for any surface over 1.5 million.
- **Nothing else changes.** Tree mode's STL is the same file, byte for byte, in the same time (Finest: 17.6 s before, 17.4 s now; the engine's memory 664 MB before, 255 MB now). Over 12,000 remeshes by the old engine and the new one were compared, and all are the same.
- **Every size the app can make fits.** The remesh needed about 1,500 bytes for each of the skin's triangles, and now needs about 650. The grid's own limit is reached first.
- **If a device has less memory to give,** as a phone may, it says so in plain words: "There isn’t enough memory here to even out its 1,974,448 triangles. Choose a lower Detail, or turn Even remesh off."
- Development: a new test holds the memory each triangle takes, and that message.

## 1.23.8 2026-12-28

Even remesh's fast search is now held to the old one's answer on every surface, even one with needle-thin triangles. Your designs come out as in 1.23.7, and as fast.

- **What was wrong:** the faster remesh of 1.23.6 could give another mesh than the one before it on a surface with needle-thin triangles, about 100 million times longer than they are high. As the app asks for it, that was 4 of 1,500 small closed shapes with such needles let in.
- **No design tried was changed by it.** On 633 surfaces the app made (single veins to whole trees, and random networks), 1.23.5's engine, 1.23.6's and the new one give the same mesh, bit for bit. The thinnest triangle 1.23.7 made in them is 13,000 times longer than it is high.
- **Now** the quick search's answer is used only where it is sure to be the old search's own; anywhere else, the old search runs. On surfaces like these that was about 1 search in 4 million, so it takes no longer: Tree mode's remesh in Chrome is 5.8 s before and after, the middle of three runs.
- **Two triangles back to back no longer trip it.** On a loose speck of two triangles on the same three points, longer than the triangle size, Even remesh left edges shared by four triangles; asked in a way the app never asks, it could hang. It now leaves such a speck as it is. The fault came with pmp, the library the engine is built on; the fix is Remesh Studio 1.14.3's. None of 2,035 surfaces the app made has such a speck.
- Development: a new test holds 36 remeshes of small, difficult shapes to 1.23.5's results. The engine of 1.23.6 and 1.23.7 fails 21 of them. Another, of 11, sends specks of two triangles through the engine in a thread with a time limit, so an engine that hangs fails its test instead of stopping the run; the engines of 1.23.5 to 1.23.7 fail 10.

## 1.23.7 2026-12-27

Solid tubes on a flat base now have a clean rim, and more of the base lies on the bed.

- **No more folded slivers at the flat base's rim.** With Solid tubes, Flat base and Even remesh, small triangles along the rim were folded over their neighbours. On Tree mode's default tree there were 675 such folds, and 428 places where the surface crossed itself; now there are none of either. Over 200 random root networks, 5,851 folds are now 3.
- **The base fills its outline.** Parts of it used to stand a little above the bed. Tree mode's tree now lies on 1,666 mm² instead of 1,548 (its tubes cover 1,702), and a lattice on 238 mm² instead of 17 (of 252).
- **What stays the same:** designs without a flat base, to the last bit, and the time it takes. With a flat base, the STL is still closed and in one piece; the tree has 0.7 % more triangles.
- How: the bed now always falls halfway between two layers of the grid the tubes are built on. Where it fell used to be chance, so two layers could be pressed into one, or hardly any.

## 1.23.6 2026-12-27

Solid tubes are built more than twice as fast, and come out exactly the same: every point and triangle, to the last bit.

- **Tree mode's surface is ready in 8 s, not 18.** Measured in Chrome on the default tree (425,580 triangles): the finished surface 17.8 → 8.1 s, the first draft 1.1 → 0.7 s, and the STL export 15.6 → 7.1 s, with the same file byte for byte. Organ vessels at 600 attractors with Fillets and Even remesh (1.14 million triangles): 41.5 → 17.8 s. The wait wasn't new: that export already took 14.4 s in 1.8.0.
- **The time left** in the progress bar is worked out from the new speeds.
- How: each vein is now measured only as far as it can change the surface, and Even remesh's search for the nearest triangle starts from the last answer instead of from the top. 60 cases, from a single vein to whole trees, were built by the old and the new code and compared bit by bit.
- Development: the remesh engine's changes to pmp-library are now in the repository as a patch, with a script that builds it (`src/engine/build.sh`).

## 1.23.5 2026-12-26

Three QAs (a user test, a developer test with an independent review, and a UI/UX test) found twelve problems; all are fixed.

- **Wide tubes and fine segments grow fast again.** Since 1.21.0, a branch waiting for room searched the tree over and over. In Chrome, Organ vessels at 10,000 attractors, a 1 mm kill distance and 0.5 mm segments took 120 s; now 3.7 s. At the preset's 3,000 attractors with Tip width 2 and Widest 10, 9.0 s is now 0.5 s. A single step could take 2 s, which Pause had to wait for; now under 0.1 s. The veins are the same, bit for bit.
- **A preset grows the same whatever you did before it.** Going from Tree mode to a preset kept Tree mode's Solid tubes, Even remesh, Flat base, smoothing and taper: Organ vessels then took 62 s to build and was too big to draw; now 0.9 s. Tree mode after Two interwoven kept its growing front (105 steps for 43). And drawing a model changed the order of its triangles, so Organ vessels grew 5,009 points on a fresh page and 4,984 after another preset; now 4,984 always, so on a fresh page a few of a preset's veins can differ from 1.23.4's.
- **Tree mode keeps its own print setup** (Smooth or Solid tubes, Fillet size, Surface smoothing, Even remesh, Flat base), so going there and back leaves the other designs' setup as it was. A Tree project opened on a fresh page now shows Solid tubes on a flat base; before, it showed Smooth tubes.
- **Tree mode's roots no longer vanish under a thin trunk.** With Smooth tubes, and in every STEP and SubD net, a trunk thinner than Spread ÷ 126 (0.5 mm in radius at a 200 mm Spread) got no roots at all, with nothing said.
- **The status says when wide tubes left attractors out.** With Node size 2, a quarter of Organ vessels' attractors had no vein near them, and it said "every attractor is reached". It now says how many, and what reaches more. Where a narrow window cuts a message at two lines, its tooltip now always has the whole of it.
- **The flat inlet stays at the skin with close rings.** With a short Segment or Resample, it stuck up to 1 mm out of the model; now at most 0.05 mm.
- **Growing after changing Widest gives what Reset and growing gives.** A root goes in as deep as its trunk is wide, but one already placed stayed where it was: the same settings grew two networks. It is now placed again before the veins start.
- **Width sliders in Tree mode are smooth.** The roots grew again at every tick: dragging Tip width at 5,000 root attractors froze the page 22 times, for up to 61 ms. Now they are only widened, with no freeze.
- **"Placing the roots…"** shows while the app places a new model's roots. For a second or two it said "No roots yet. Click the model… to add one".
- **"Opening brain.stl…"** shows while a file you chose is read. From a cloud folder that fetches it first, that took over 30 s once, with nothing said; and if you choose another file meanwhile, the last one chosen is the one opened.
- Development: `npm audit` had a critical warning in a tool used only to build (cross-spawn, on Windows); updated. Nothing in the app itself was affected.

## 1.23.4 2026-12-05

Forks: Rhino now runs on hippo-pipe 1.4.0:

- **A strut too short for a ring is joined as Rhino joins it.** Where two forks are so close that the tube between them gets no ring, its two mouths are joined directly. Drawn from the fork with the smaller mouth, Rhino joins them as it does a tube's last band, measuring from its own first point of that mouth; before, the point left over always joined the nearer of its neighbours, so on some short struts the triangles sat one point round from Rhino's.
- Against Rhino's own MultiPipe: such struts, the far fork turned in 3° steps and drawn either way, 854 of 1,920 exactly (819 before; most of the rest the 8 ρ reach limit). The grown vein networks gain 2 faces (99.89 %); random forks (581 of 600) and the test sweep (1,296 of 1,440) are unchanged.

## 1.23.3 2026-12-05

Forks: Rhino now runs on hippo-pipe 1.3.0, which builds tubes between two forks closer to Rhino's MultiPipe:

- **Rings between two forks turn as Rhino turns them.** A tube's rings take their turn from a pair of mouth points, one at each fork; that was the pair closest in angle round the tube. Rhino takes the pair nearest each other seen along the tube: a fork's pole sits nearer its vein than a seam, so two poles a degree farther round can be the nearer pair. Before, such tubes came out a few degrees turned.
- **A straight tube's last band is joined as Rhino joins it.** Where a ring meets a fork's mouth of more points at the end of a tube with no bend, Rhino measures from a ring point one back from the pair's, not the one opposite (as after a bend); before, the triangles there could sit one point round.
- Against Rhino's own MultiPipe: two forks on a straight tube, the far one turned in 3° steps, 2,220 of 2,400 exactly (1,656 before; most of the rest exact ties, which Rhino settles by rounding). The grown vein networks (99.89 % of faces), random forks (581 of 600) and the test sweep (1,296 of 1,440) are unchanged: their tubes bend.

## 1.23.2 2026-12-04

Forks: Rhino now runs on hippo-pipe 1.2.0, which joins a tube's rings as Rhino's MultiPipe does. Every point stays where it was; some faces between them change:

- **Rings of the same count are joined at the turn Rhino takes**, the one with the least total distance between the points it joins. The turn with the least total angle, used before, agrees almost everywhere but not where a ring sits about 45° off a fork's mouth, as some do on tubes between two forks: those bands came out one step round, twisting the tube's faces there. On the 49 grown vein networks, 168 such bands of 90,893 were one step round; now none.
- **A fork's mouth meets a ring of fewer points as Rhino joins them**: the ring's points matched to as many of the mouth's, in order round the tube, and the point left over joined to the nearer neighbour's, measured in a tube's last band from a fixed ring point as Rhino measures it. Before, where each mouth point's nearest ring point skipped one, the triangles were spread evenly.
- Against Rhino's own MultiPipe: on the 49 grown vein networks 99.89 % of faces now match (99.71 % before) and 24 networks match in every point and face (4 before); random forks (581 of 600) and the test sweep (1,296 of 1,440) are unchanged.

## 1.23.1 2026-12-04

Forks: Rhino now runs on hippo-pipe 1.1.0, which builds crowded forks closer to Rhino's MultiPipe:

- **Close corners stay apart where a pipe would be left too few sides.** At a fork of four or more veins, hull corners closer than ρ fuse, each fusion taking a corner from the mouths of both veins along its edge. Rhino keeps the two apart, however close, when either mouth would be left with fewer than 4 points (corners and side points), and so does Forks: Rhino now. Before, every pair closer than ρ fused.
- **A tube's first ring is joined to its mouth at the turn Rhino uses**, the one that puts all the points nearest each other together; it was set from the mouth's first point, one step round from Rhino's where a mouth's points are unevenly spread.
- Against Rhino's own MultiPipe: random forks of 3 to 8 veins 539 → 581 of 600 exactly (none worse); Rhino's test sweep 1,296 of 1,440, as before. On the 49 grown vein networks nothing changes but one 5-vein fork of the bean at 200 attractors, where Rhino makes a fusion that leaves a mouth 3 points: 2 of its points now differ (99.98 % of all points, as before; 34 networks exact, was 36).

## 1.23.0 2026-12-04

Two interwoven no longer grows a star, as Gil asked: "Start the interwoven star fix in 3D", after Vessel Studio 2D 1.9.0's fix.

- **Grow as a front, a new growth setting (Grow tab).** Attractors appear as a front spreading from each system's own roots, reaching the farthest after the steps set, so each tree fans out from its root and branches on the way. Before, each root of Two interwoven sent one straight trunk down the middle of the lens: from each root the main trunk ran straight for 49 to 52 mm; now 8 to 12 mm. Two interwoven grows over 100 steps; every other preset keeps it off, and choosing one turns it off.
- The front starts two kill distances in from a root's entry point. From the entry itself, the trunk forked against the skin and its tubes bulged up to 0.6 mm out of the lens; started inside, Grafted's points outside the lens fell back to 183 (201 with the front off).
- On six Two interwoven designs (front off → on): Grafted crossings of itself 2,760 → 2,609, Forks: Rhino 26,612 → 24,329, overlapping forks 315 → 389, attractors left 150 → 188; the systems still keep their 0.6 mm gap.
- A saved growth resumes as it would have gone on: the front is worked out again from the roots.
- Every design without the front grows exactly as before: each preset (Join and Lattice included) and the bean, at its own count and at 400, matches 1.22.0 point for point. Saved Two interwoven projects keep their veins and settings; choose the preset again, or set Grow as a front, then Reset and Grow.

## 1.22.0 2026-12-03

Tree mode's roots, as Gil asked: "let the root start from center so all connected and look smooth joint with multipipe", and "the thickness control should also affect the root".

- **With Smooth tubes, the roots meet in the middle of the trunk's foot, one smooth piece with the tree.** Each root used to run along the bed into the trunk's foot and stop there, a closed tube of its own: seen from below, about ten root ends ringed the trunk's middle, none joined. Joined there as they were, they don't work: MultiPipe gives a point the size of the widest vein there, so every root starts as wide as the trunk, and ten of them made a lump that crossed itself (Forks: Rhino), or the trunk grew out of a thin root's side and narrowed to a neck (Grafted). Now the roots grow from four seeds on a ring three trunk radii from the middle, none starting within 9 mm of it, and each seed joins the middle of the foot by a spoke that narrows from the trunk's width to its own: four buttresses. Forks: Rhino builds them as one flared foot, and Grafted runs two through and grows the trunk out of their top.
- On 16 designs (6 seeds, crowns of 80 and 240 mm, Spread 60 and 120 mm, 400 and 1,600 attractors, Tip width 2 and 5, Widest 8 and 18), 1.21.6 → 1.22.0: pieces 8–13 → 1 on every design with both forks; crossing pairs under 20 mm above the bed 1,738–3,369 → 0 with Grafted on every design, and 3,892–6,356 → 0 with Forks: Rhino on 14 of 16 (103 and 127 on the other two, a crease where a seed's first fork leaves its spoke). No open edges. In the real app (1.21.4 → 1.22.0), on Tree mode's own tree with Flat base on: Grafted's STL 11 pieces and 2,500 crossing pairs → 1 piece and none; Forks: Rhino's 11 pieces and 5,060 crossing pairs under 20 mm → 1 piece and 102, every one from pressing the tubes flat onto the base.
- **The roots follow Sizes (Surface tab), as the crown does**: Width rule, Tip width, Widest, Murray exponent and Length taper, or Node, Strut and End size, at 0.53 of them, as the contest's tree had 1.6 mm roots under 3 mm tips. They kept 1.6 mm tips at Murray's exponent 2.5 whatever was set. Tree mode's own values still give 1.6 mm tips; the roots now thicken toward the trunk at its exponent, 2.
- With Smooth tubes, Collar is for Solid tubes, as Climb from and Climb to are: the buttresses flare the foot. Solid tubes' roots climb the trunk as before, from the middle of the bed.
- The STEP NURBS and the OBJ SubD net, built from Smooth tubes, have the buttresses even with Solid tubes in the view. A saved Tree design grows its roots again from its settings when opened, so it shows the new roots.

## 1.21.6 2026-12-03

- **The MultiPipe engine has its own home: [hippo-pipe](https://github.com/gil336699/hippo-pipe).** Forks: Rhino's MultiPipe, the SubD core that smooths every tube, and the STEP writer moved into their own repository, which Vessel Studio pins as a submodule (`vendor/hippo-pipe`), so Remesh Studio and later apps use the same engine. Their 61 tests on Rhino's own nets and the decoding notes moved with them. The app builds the same nets as before, point for point: checked on 600 random forks, the 1,440-run test sweep and 49 grown networks.
- **Forks: Rhino turns a link's one middle loop as Rhino does.** Between two forks too close for a loop at each end, MultiPipe puts one loop in the middle and turns it by the two mouth points nearest each other seen along the tube, as it does a loop next to a ring; ours took the two closest in angle. Rhino's 49 grown networks: 99.96 % → 99.98 % of its points, every point of 36 of them.

## 1.21.5 2026-12-03

- **Grafted's inlet no longer pokes out of the skin.** A flat end built its face 0.12 of the control ring's radius past the end of the vein, so the trunk of Gil's kidney, flat where it comes in through the skin since 1.21.0, ended 0.42 mm out of the bean: 79 points of its STL. At an entry point the face now lies at the end itself; the tube's last ring moves back instead, keeping the crisp rim. The kidney's Grafted STL is now entirely inside the bean, as its Forks: Rhino one already was.
- On the 75 designs of the stress set (five presets at 100 to 8,000 attractors), Grafted points outside the model fell 1,819 → 509: the bean 306 → 16, Organ vessels 269 → 13, Coral 485 → 163, Tree 759 → 317. What's left in Coral and Tree isn't at the inlet. Crossings and growth didn't change. Every other tip, and flat ends anywhere else, are as before.

## 1.21.4 2026-12-03

Space forks measured again at the attractor counts the presets grow (2,500 to 4,000), on five presets at 100 to 8,000 attractors, three seeds each: 75 designs.

- **Branches no longer head back down the vein they leave.** Space forks moves a branch that would start too near another fork to a point along the vein with room. Often that point lay past the branch's own attractors, so the branch headed back to them, beside the thicker vein it left, and the two tubes crossed. At 8,000 attractors Grafted crossed itself twice as often as with Space forks off. Now a branch may leave the vein behind it at no less than 75° (15° past square); forward forks keep their 45°. On the engine's test ball such branches fell from 43 to 3, fewer than growing without Space forks makes (6).
- **A fork never takes a third branch**, not even when growth would otherwise stop: a branch that waited for room, or a step taken again without Space forks, made one now and then. Its attractors are left out instead.
- On the 75 designs (1.21.3 → 1.21.4): Forks: Rhino crossings of itself 168,889 → 119,223; Grafted 20,144 → 12,396 (15,468 with Space forks off); forks closer than their widths add up to 4,826 → 3,776; forks of four veins still 0; designs whose growth reached every attractor 31 → 38.
- The cost is a slightly sparser fill: 4 % fewer vein points, and attractors left more than two kill distances from every vein 367 → 758, under 0.5 % of them, mostly at 400 to 1,000 attractors. Surface vessels at 400 and 1,000 attractors cross more than before.
- On Gil's kidney, regrown: every attractor reached, the Forks: Rhino STL entirely inside the bean, every surface closed.
- Saved projects keep their veins as they grew. Reset and Grow regrows them with the new rules.

## 1.21.3 2026-12-03

- **Forks: Rhino lets a node's points reach 8 ρ, as far as Rhino's own go.** 1.21.1 kept every point within 6 ρ of its node, to stop spikes where two veins leave side by side; Rhino itself puts a seam 7.6 ρ out between two nearly parallel branches, and up to 7.1 ρ in random forks, so 6 ρ made those differ. Now they match: the test sweep's two nearly parallel branches on all 144 settings (sweep 1,152 → 1,296 of 1,440), random forks of 4 to 8 veins 415 → 439 of 500.
- Spikes are still stopped: the Voronoi box lattice from Remesh Studio reaches 1.5 mm out of its box (0.9 mm with 6 ρ, 13.4 mm with no limit).

## 1.21.2 2026-12-03

- **Forks: Rhino fuses a fork's close corners in Rhino's own order.** Rhino goes through the veins in the order they're listed, and round each one clockwise from its first-listed neighbour, joining each pair of corners closer than ρ at their midpoint; 1.20.4 went by vein pairs, which put corners joined in a chain elsewhere at many forks of five or more veins. Worked out from Rhino building 30 forks in 24 vein orders each: which edge of a chain it fuses first followed this walk in 560 of 560 cases.
- Against Rhino's own forks: random forks of 5 to 8 veins exact 270 → 314 of 396 (with 1.21.1's limit on how far out a node's points go); a symmetric six-vein fork that differed on all 144 settings of the test sweep now matches on all of them.

## 1.21.1 2026-12-03

- **No spikes from Smooth tubes (Forks: Rhino).** Where two veins leave a node nearly side by side, or a vein folds back on itself, MultiPipe's node put a seam, side or hull corner at ρ over the sine of a tiny angle: two veins 4° apart put a point 28 ρ out, a spike through everything round it. The Lattice preset grew one at least 99 radii long, and a Voronoi lattice in Remesh Studio a 36 mm cone out of its box. A node's points now stay within 6 ρ of it. Rhino's own nodes, as the tests decode them, reach past 5.5 ρ and none past 6, so every ordinary node is built as before: of the 8 presets grown to the end, 6 are unchanged and Join's farthest point comes in from 6.3 to 4.3 radii.

## 1.21.0 2026-12-03

The base of a growth, where the vessel comes in through the model's skin, made clean, by tuning growth and the tubes together, on Gil's kidney (the bean at 100 attractors) and a stress set of five presets at 100 and 400 attractors, three seeds each.

- **The trunk comes in through the skin as a tube.** A root on the skin now starts the widest vein's radius (half Widest vein) deeper than the edge clearance, so the trunk is a tube before it forks, and the veins that leave it sideways run clear of the skin. On the kidney the trunk ran 1.55 mm in, less than its own 2.4 mm radius, before forking; now 4.5 mm. Where the model is too thin for that, the root goes as deep as before.
- **Smooth tubes end flat at the entry point,** flush with the skin, even with Cap type Round. The round cap of the kidney's trunk bulged 2.4 mm (Forks: Rhino) and 1.5 mm (Grafted) out of the bean. Every other tip stays round.
- **Space forks, a new growth rule.** A thick vein forked at nearly every step, so its forks merged into one lump: the kidney's trunk forked four times in its first 3 mm. Now a branch doesn't start nearer another fork, along the tree, than five times its vein's radius, nor at a fork already (no more forks of four veins grown at one point), nor heading off at under 45° to its vein. It starts at the nearest point along the vein with room; with none yet, it waits while the vein grows on; once nothing near it grows, it isn't made, as the veins there already fill that space. On the stress set (spacing off → on): forks of four veins 108 → 0; overlapping forks (closer than their widths add up to) 548 → 283; the worst 9.0 × → 3.0 × (better in all 30 designs); Forks: Rhino crossings of itself 11,169 → 7,510 and points outside the model 202 → 67; Grafted crossings 830 → 614. Growth reaches every attractor wherever it did before, but for one of the 30 designs, which now leaves one.
- **No vein starts back alongside a root's segment from its entry point.** Keep veins apart now measures along the segment a point grows from, not only at its ends. With the deeper root, a branch could start 10° off that segment, and Forks: Rhino then threw a point 40 mm out of the fork.
- On the kidney, regrown (Reset, then Grow): every attractor reached; the Forks: Rhino STL entirely inside the bean (207 points outside before, up to 0.95 mm); Grafted's only points outside are its flat inlet, 0.4 mm proud; no fork of four veins; every surface closed.
- Saved projects keep their veins as they grew. Reset and Grow regrows them with the new rules.

## 1.20.4 2026-12-03

- **Forks: Rhino adds side points to a fork as Rhino does.** A side between two veins takes its point only where that point lies more than ρ from both its corners; nearer, the new edge would be short, and Rhino leaves it out. Ours used two thresholds on how far out the seam lay, and got some sides wrong, so those tubes had rings of the wrong size. Where a corner had fused, Rhino's choice depends on the order the veins come in; that case follows Rhino too.
- **Corners fuse as Rhino fuses them:** each hull edge once, in order of its two veins, its two corners joined at their midpoint when closer than ρ. Ours fused the nearest pair first, at the mean of all, which put corners joined in a chain of three or more elsewhere.
- Against Rhino's own forks: random forks of 4 veins exact 88 → 103 of 104, of 5 to 8 veins 75 → 295 of 396. Rhino's MultiPipe given the same curves: every point of the bean, organ vessels, coral and tree at 100 attractors; over all 49 grown networks 99.92 % → 99.96 % of its points, every point of 34, none lost a point.

## 1.20.3 2026-12-03

- **Forks: Rhino builds forks of four or more veins as Rhino does.** Three rules, worked out by running Rhino's MultiPipe:
  - A fork whose corners fuse into two poles shared by every vein keeps those poles where fusing put them; ours evened them out, so every point of such a fork was off.
  - Each seam and side point is aimed at the middle of its edge's two corners as they were before fusing, where ours used the fused ones.
  - Veins whose tips lie within 0.001 of their best-fit plane are built as a flat fork, as Rhino's plane fit allows (Rhino builds a fork tipped 0.004 out of flat as flat, and 0.00425 not, at any size); each seam sits at the height of the vein before it.
- Against Rhino's own forks: random forks of 4 veins exact 45 → 88 of 104, of 5 to 8 veins 2 → 75 of 396. On five presets at 100 attractors, 98.9–100 % of Rhino's points → 99.5–100 %, every point of the organ vessels, coral and tree; over all 49 grown networks Rhino built for these tests, 99.15 % → 99.92 %, none lost a point. The forks that still differ are where Rhino puts side points on other edges, so the tubes there get rings of other sizes.

## 1.20.2 2026-12-03

- **Forks: Rhino turns a fork's first ring as Rhino does when it's next to a bend.** That ring turns halfway between the fork's mouth and the bend's ring, taking one point of each: Rhino takes the two nearest each other as seen along the tube, and ours took the two closest in angle. The two differ when a fork's pole, which sits nearer the vein's axis than its seams, is a degree farther round. On five presets at 100 attractors, 1.20.1 turned 81 of these 429 rings otherwise, nearly all at a vein's far end just before a fork; 77 now turn as Rhino's (they moved by up to 1.35°, 0.04 mm at most). Against Rhino, given the same splined curves: 96.5–99.9 % of points → 98.9–100 %; over every grown network Rhino built in this work (49), none lost a point. The rest are at forks of four veins, and the 4 rings still turned otherwise, by under 2°.

## 1.20.1 2026-12-03

Fixes from three QA passes on 1.20.0 (a user test with Gil's own models, a developer test with two independent code reviews, and a UI/UX test at seven sizes in light and dark), and a side-by-side with Rhino on five presets.

- **Curves: Spline spaces the rings to the tube MultiPipe builds.** Ring spacing followed the veins' own widths, so with SizePoints One size or Gradient, or StrutSize other than 1, the rings came out far closer or farther apart than asked (One size, NodeSize 2: 0.57 tube radii apart, not 2.4). Now it follows NodeSize, the gradient's size or the vein's width, times StrutSize.
- **No tiny pieces, no folds at forks.** The spline could leave pieces as short as 0.002 mm at a fork, kink or tip, where MultiPipe's band then ran back inside the fork. Now no piece is shorter than a fifth of the spacing, and nothing sits within two tube radii of a fork, where MultiPipe builds its node. On the saved networks, segments under 0.1 mm: 14–236 → 0.
- **Kinks stay kinks, and the spline makes none of its own.** A kink (a bend sharper than KinkAngle) now keeps its grown neighbours, so it turns as sharply as it grew and MultiPipe still builds its node there: kinks lost per network 9–57 → 0. No piece turns as much as KinkAngle: at KinkAngle 0.2, extra nodes 18–114 → 2–41 a network (3–17 at the default 0.6).
- **Thin veins don't multiply their points.** Points are never closer than 3/4 of a grown segment: a network with every tube 0.05 mm went from ×6.4 its points to ×1.4.
- **A loop that leaves a fork and comes back to it** keeps its own way out of the fork, rather than being smoothed through it as a closed ring.
- **Gradient sizes build fast on big networks.** A SizePoint on a point of the network is found at once: 12,000 segments 6.4 s → 0.36 s.
- **Length taper counts segments, not millimetres,** as its tip says, so changing Segment length after growing leaves the widths alone.
- **The Export tab's size estimate counts Forks: Rhino's net.** It was 5 to 13 times too low (the bean at 100 attractors: about 390,000 triangles, against 413,952 made), so the note about the 6 million triangle cap now shows when it should.
- **OBJ centre lines are the curves MultiPipe gets** with Forks: Rhino and Curves: Spline, so Rhino's MultiPipe builds the same tubes from them; the status says so.
- **The thinnest-tube hint** reads Forks: Rhino's NodeSize, gradient and StrutSize, not only the tip width.
- Rhino's MultiPipe given the new splined curves: on five presets at 100 attractors, the same point and face counts on four, and 96.5–99.9 % of points to 0.0001 mm. The rest are at forks of four veins, and at loops just before a fork at a vein's far end, which turn up to 1.1° otherwise (0.03 mm at most).

## 1.20.0 2026-12-03

- **Forks: Rhino builds grown veins as Rhino does.** 1.19.0 turned the rings differently from Rhino along bent veins, so forks on grown networks came out twisted and folded. On the bean grown with 100 attractors it built 14 % of Rhino's control points, and at 600 attractors 42 %; now 99.5 % and 98.4 %, and 98–100 % on 12 small networks (bean, organ vessels, coral and tree at 100, 200 and 400 attractors). A ring at a point where a vein bends now points one corner along the bend, a fork's first ring next to such a point turns halfway between the fork and that ring, and a vein with points along it has 4-point rings. Forks of four veins still differ in places.
- **Curves: Spline** (Surface tab, Forks: Rhino, on to start). MultiPipe puts a ring at every point of a curve, so grown veins, with a point every segment, made lumpy tubes. Each vein now runs through a smooth curve that passes through every point it grew through, with points spaced for MultiPipe, so the tubes are smooth; forks, tips and kinks stay where they are. Rhino's MultiPipe, given the same curves, builds the same net. On the bean at 100 attractors, 560,192 triangles rather than 633,728. **As grown** builds what 1.19.0 built.
- **Ring spacing** (with Spline): how far apart the rings are, in tube radii, closer where a vein turns more than 15°. 2.4, to start, makes square faces.
- **Length taper** (Surface tab, Sizes, with Murray's law): veins narrow a little at every point, not only at forks, as Grasshopper's smooth MultiPipe trees look, and Murray's law still holds at every fork. Each point's flow counts the vein beyond it as well as the tips (0.2: about 3 % narrower a point). It starts at 0, the widths of 1.19.0: with Grafted forks, 0.1 or more splits the Tree preset with Loops into 2–3 pieces. Forks: Rhino stays one piece.

## 1.19.0 2026-12-02

- **Forks: Rhino** (Surface tab, Smooth tubes). The whole net is built as Rhino's MultiPipe (the Grasshopper component) builds it: its nodes, rings, loops, bands and caps, point for point. Tested against Rhino 9's own MultiPipe on 1,440 results (10 networks × NodeSize, EndOffset, StrutSize, Segment and Caps): 1,152 match to 0.0001 mm in every point and face, and the smooth surface passes every control point where Rhino's does, to 0.000001 mm. Random forks of three veins match 100 of 100, tapered ones 44 of 44. Busier forks match less often (four veins: 45 of 104), and perfectly symmetric ones can break ties another way.
- **MultiPipe's own inputs, by name**, with Forks: Rhino: **SizePoints** (Veins, each point its own width; One size, one **NodeSize** everywhere; or **Gradient**, thin to thick along X, Y or Z), **EndOffset**, **StrutSize**, **Segment**, **KinkAngle** (in radians), **CubeFit** (forks whose veins meet near square built as cubes, for lattices) and **Caps**. Each starts at Grasshopper's default.
- **Flat caps keep a sharp rim** with Forks: Rhino, as Rhino's crease does, in the STL and in the STEP (one valid closed solid in OpenCascade).
- **Ring points: 4 or 6** (Surface tab, Smooth tubes). 6-point rings make rounder tubes (a plain tube within 0.2 % of its width, against 1.5 % with 4) and rounder branches near their joints, in a net with about 1.7× the faces. Grown trees cross themselves a little less (bean −28 %, tree −18 %), dense lattices and loops a little more (+14 %). 4, the default, builds exactly the tubes 1.18.0 built.
- Grown networks cross themselves more with Forks: Rhino than with Grafted (1.45 million crossing pairs against 0.28 million over 17 saved networks), as Rhino's own MultiPipe does. Your slicer joins them as it slices; Grafted stays the default.

## 1.18.0 2026-12-02

- **Round joints** (Surface tab, Smooth tubes). A branch at least half its trunk's width grows out of a whole face of the trunk, which was short along the trunk, so the branch's tube started flat near the joint: up to 2.2 times as wide as it is deep about a tube's width out. With Round joints the face is square and the tube rounds sooner (a side branch: 2.16 → 1.71 a tube's width out, round from two). It takes more of the trunk, so crowded branches cross a little more (+2.5 % over 17 saved networks): it's off to start, and off builds the same tubes as before.

## 1.17.1 2026-12-02

- **Veins grow against the Pull without zig-zagging.** The pull was added whole to each step, so a vein growing against it (down from a top root with Pull up) had almost no drive left: Wiggle swung it from side to side, and at 75 % or more nothing grew at all. Now the part of the pull that points back against a vein's attractors is left out, as Vessel Studio 2D 1.8.0 does. The first design (bean, 1,500 attractors) from a top root with Pull up: at 50 % the main veins turn 13.3° a step rather than 23.7°, and at 75–100 % they now grow, reaching all but 1–2 % of the attractors (before: none). From a side root at 100 %: 33.5° rather than 51.9°, 0.9 % of attractors left rather than 14.9 %, and 9,471 vein points rather than 56,269. Designs with no Pull grow exactly as before.
- **Smooth tubes keep a design in one piece where a twig finds no face.** A short twig, moved onto a crowded tube where no face was free for it, started inside that tube as a piece of its own: the Tree preset with Loops on came out in 2 pieces. Such a twig, mostly inside its tube and carrying no branch, is now left out, as a twig inside its tube already is. The 17 saved networks build exactly as before.

## 1.17.0 2026-12-02

- **Forks: Shared.** Smooth tubes can build a fork as vessel models build a bifurcation: the three tubes end at the fork and share their last rings, two poles and three seams. Nothing pinches below the fork, and the STEP and the OBJ SubD net hold the same fork (one valid closed solid each in OpenCascade, with fewer NURBS faces). It takes forks of three veins of like width with room round them; crowded forks and thin side branches stay grafted, as before. On grown networks 0.3 to 11 % of forks qualify, and crossings stay within 0.1 % of where they were over 17 networks (282,440 pairs grafted; 282,617, 282,363 and 282,231 shared at Node smoothing 0, 0.5 and 1), so Grafted stays the default.
- **Node smoothing** (Surface tab, with Shared forks) rounds a shared fork's crotch, from where its tubes meet (0) to a filled, fillet-like curve (1).

## 1.16.2 2026-12-02

- **STEP with Cap type None ends where the STL does.** Each open end of the STEP stopped short of the STL's, by about two thirds of the tube's radius: 0.34 mm on average and 0.87 mm at most on the first design at 600 attractors, and up to 6.5 mm on a big grown tree. Its open ends now run along the same curve as the STL's: in OpenCascade, the STL's open rim lies on the STEP's open edges. The faces at an open end are the smooth surface exactly where the tube is regular, as everywhere else, and next to a fork they fit about as closely as the STEP's faces by forks elsewhere (0.02 mm on average). Round and Flat caps make the same STEP as before, byte for byte.
- **A STEP with both solids and open surfaces is valid AP214.** With Cap type None, a closed loop of veins is a solid and a piece with ends a surface. They are now in a representation each, joined to the part, as CAD apps write such a part, rather than a solid inside a surface model, which AP214 doesn't allow. OpenCascade reads it as 1 solid and 1 open shell, as before.
- **The STEP's message names the open surface:** "11,326 NURBS faces in 1 open surface", rather than "in 0 closed solids… 1 open piece is a surface, not solid".

## 1.16.1 2026-12-01

Fixes from three QA passes (a user test with Gil's own models, a developer test with two independent code reviews, and a UI/UX test at seven sizes in light and dark).

- **The page no longer stops while the curves are checked.** Check the curves runs in a worker of its own, and a check nobody needs any more is stopped. Before, it ran on the page after every change: on Gil's brain at 20,000 attractors with Resample and Bevel, moving Point spacing froze the page for 1.2 s, and each Undo for up to 2.3 s; now it's 0.36 s and 0.39 s, for the curves themselves.
- **Colours, Model looks and Speed no longer redo the curves.** Any setting used to run Clean up, Resample and Bevel again, and then the check: Speed alone froze the brain for 1.3 s. Now only the settings that change the curves do (0 ms for Speed and Model looks).
- **Tubes passing through each other are counted once for each place.** Two veins that cross overlap for several segments of each, and every pair was counted: 18,261 on the brain, 351 on the first design. Now they're places: 349 and 9. A vein's own tube never counts, however short its segments (Bevel's arcs, a fine Resample) or wide the tube (a trunk), and nor do Tree mode's roots, which meet the trunk by design.
- **With Clean up on, nothing is left in amber.** Bevel's arcs and the small changes Resample makes come after Clean up, and the check ringed them in amber, as if Clean up would fix them: 1,855 very short segments on the springpot with Smooth and Bevel at 0.6 mm. What Clean up fixes is now checked on the curves it works on, before Resample and Bevel.
- **Clean up makes no hairpins.** 1.16.0 kept a stub only when the turn at the fork itself was sharp; it now measures the turn over the tube's width, as the check does. 2 of 16 networks had a hairpin made by Clean up; now none has. One of them keeps a stub instead, with 23 more crossing pairs (607 → 630).
- **Space flips a switch** that has the keyboard focus, as it presses a button. Before, it started or paused growth instead, so no switch could be flipped from the keyboard.
- **The surface in the view always follows the curves.** A change of Widest, Murray exponent, Width rule, Smooth taper or Bevel size could leave the old surface showing, labelled "as the STL will be" (45 of 360 steps of the Bevel size slider). An export started while the surface built left it at Draft until a setting changed. Turning a Solid surface off and on while it built said it "couldn't be built" as it built again. None of these happens any more.
- **STEP matches the STL.** With Fit to height and Flat base, the STEP was scaled from its round underside, so Tree mode's came out 4.1 % smaller than its STL; it's now scaled from the base, as the STL is. Measuring it no longer subdivides past the STL's own triangle budget (it took up to 2 GB). A very big STEP (past about 73,000 segments) no longer fails for being too long a text, and a point that isn't a number stops the export with why, rather than writing a file no CAD app opens.
- **Smooth tubes: a branch off a small loop no longer crosses it.** The search for where the branch clears the loop could look at one segment of it (108 crossing pairs on a 13.5 mm loop; now none).
- **Solid tubes snap onto their true surface about ten times as fast** (Tree mode's 1.34 s → 0.12 s): its grid's cells had run out of numbers, so each corner looked through a whole column of them.
- **One Undo takes a preset back,** grown veins and all. A preset made two steps, its settings and then its roots, so the first Undo seemed to do nothing.
- **Smaller fixes.** Clean up collapses a whole run of very short segments, not half of it, and keeps each segment's direction, which To print's rise and the OBJ's widths read. Bevel never moves a curve's ends. Resample takes a stretch of any length (one of 160,000 points stopped it). A very fine Point spacing no longer gives the check billions of grid cells. Compare stays off when Clean up changed nothing. A project with a damaged Clean up value opens with it off. The **?** dialog says which version is open.

## 1.16.0 2026-12-01

- **Check the curves finds hairpins:** a vein that turns back on itself more than 135° within its tube's width. The Surface sweep found that no Surface setting fixes them: Kink angle can only mitre bends up to 135°, so the tube folds through itself there, about a hundred crossing pairs each. They're ringed in violet, and Smooth centre lines or Bevel corners open some of them up.
- **Clean up no longer makes hairpins.** Leaving out a stub could leave the two veins at its fork meeting at a sharp angle, which the surface folds at, where the fork it built well. Grown curves had 5 hairpins over 16 networks; after Clean up there were 18. Now Clean up keeps those few stubs (1 to 6 a design), and the hairpins it made are gone.
- **Fewer crossings:** Organ vessels at 600 attractors 251 → 157, Surface vessels 103 → 56, the first design 748 → 607. No design crosses itself more.

## 1.15.0 2026-12-01

- **Clean up is on for new designs.** A full factorial sweep of Stage 1's four switches showed it is the one that reliably helps. That's all 16 combinations of Clean up, Smooth centre lines, Resample and Bevel, on six presets at two sizes. It halved the surface's crossings and made the mesh 11 % lighter, and it made none of the 12 designs worse. It leaves out the twigs shorter than the tube they leave is wide (about a third of the tips at 1,500 attractors); switch it off on the Grow tab to keep them.
- **Projects keep what they had.** A project saved before Clean up existed (1.13.0) opens with it off, as it grew; one saved since keeps its own setting.

## 1.14.0 2026-12-01

- **A progress bar shows how long a Solid surface will take.** While Solid tubes build for more than a second and a half, a bar under the stage buttons says which step it's on (the tubes, then evening out the triangles) and about how long is left. It shows for the surface in the view and for STL, 3MF and OBJ exports. Before, the view only said "Building the surface…".
- **The time is measured, not guessed.** Each step takes time in step with its size (the grid's samples, then the skin's triangles), and the bar learns this computer's speed from every build. On Tree mode's tree with Even remesh, the time left it showed during the remesh was within a second of the real time left.

## 1.13.2 2026-12-01

- **Solid tubes show a quick surface first.** With Even remesh on, or at Fine or Finest, the view shows a Draft surface without the remesh in about a second, then the finished one when it's ready. Before, it showed nothing new until the whole build was done: 17 s for Tree mode's tree at Normal with Even remesh, 36 s at Fine.
- **A change stops a build nobody wants any more.** The surface in the view now has a worker of its own, so a new setting stops the old build straight away instead of waiting for it. Changing Surface smoothing during the remesh: finished surface in 17 s, was 31 s. Exports aren't stopped.

## 1.13.1 2026-12-01

- **Leaving Tree mode turns Min rise off again,** for Inside, On the surface or a preset. Before, it stayed at Tree mode's 45°, and most other designs stopped short: Two interwoven, grown after Tree mode, reached 4 of its 1,200 attractors. Now it reaches 5,766 of 6,000, as it does from a fresh start. A Min rise you set yourself outside Tree mode still stays through a preset.

## 1.13.0 2026-12-01

Stage 1 checks the curves for what may give MultiPipe trouble, shows where each problem is, and cleans up what it can in one click.

- **Check the curves** on the Grow tab counts eight kinds of problem, once growth pauses: gaps, duplicate and very short segments, stubs (twigs shorter than the tube they leave is wide), close forks, ends inside another vein's tube, folds, and tubes passing through each other.
- **Show them in the view** rings each one where it is: amber where Clean up fixes it, violet where it stays.
- **Clean up**, in one click: leaves out the stubs, drops duplicate and zero-length segments, welds gaps and collapses very short segments, before Resample and Bevel. It's saved in the project, Undo takes it back, and Compare shows what it left out.
- **Crossings:** leaving out stubs took the surface's crossings down by 75 % over six presets and four saved networks, and by 12 % to 86 % on each. Merging close forks or joining the ends inside another tube made them cross more, so those are only flagged.
- The curves the space colonization grows have no gaps or duplicate segments, and the check says so.

## 1.12.0 2026-12-01

Stage 1 shapes the curves before the surface is built round them: smoothing with an amount and iterations, resampling, and bevelled corners, compared with the curves as they grew.

- **Smooth centre lines** has its own **Amount** (how far each point moves toward the middle of its neighbours each time) and **Iterations** (how many times). At 0.45 and 4, it smooths as before.
- **Resample** spaces the points evenly along each curve, **Point spacing** apart. Each curve keeps its nodes and ends, the segment it leaves each of them by, and its corners sharper than 35°, so forks keep their shape and bends stay where they were. With MultiPipe's Segment on Auto, the surface's rings follow the spacing: a longer spacing makes a lighter surface.
- **Bevel corners** cuts each corner along a curve straight (1 segment, a chamfer) or rounds it on an arc (more, a fillet), **Bevel size** back on both sides. A corner takes at most half of each segment beside it, and the hint says when a size is held to that.
- **Compare** (6) shows the shaped curves, both (the curves as they grew in grey under the shaped ones), or the curves as they grew.
- The hint under Refine curves counts the curves, points and corners bevelled.
- The surface, the To print readout and every export take the shaped curves. **OBJ centre lines** now holds the curves as the view draws them, every point once and welded where segments meet; before, it listed every grown point, even ones left out of the view.
- Nodes, open ends, roots and entry points never move, and Min rise still holds. With the new settings off, the curves are as before, bit for bit. Interwoven systems aren't shaped.
- **How it was tuned:** each recipe was drawn in a wedge on structures from simple to complex: one vein, a sharp bend, a fork, a loop, a small network and its close forks. With all three on, resampling whole curves first folded the surface at close forks (81 crossing pairs). Keeping each curve's end segments and sharp corners took that to none, and over six presets took Resample's extra crossings from +119 % to +11 %.

## 1.11.0 2026-12-01

Two stages, as a MultiPipe workflow has them: the curve network first, then the SubD MultiPipe surface built round it, with MultiPipe's settings.

- **Curves first.** The view now shows the veins as a network of curves: a line for each vein in its system's colour, a dark dot at each node (where three veins or more meet) and a ring at each open end. Before, it showed round cones as wide as the veins.
- **Then the surface.** **Curves | Surface** above the model (or 5) turns on the surface: the tubes built round the curves, as they will print, in place of Preview print. The curves stay on it in dark ink, shown, dimmed or hidden. It builds again whenever the curves or a setting change: Smooth tubes at Draft detail first (0.35 s on the first design), then at your Detail (1.1 s).
- **A Surface tab** holds everything about the surface: the sizes, Smooth or Solid tubes, Detail, Flat base, MultiPipe's settings and Solid tubes' settings. The widths moved there from the Look tab, and the tube settings from the Export tab. **Refine curves** on the Grow tab holds Leave out stubs and Smooth centre lines.
- **MultiPipe's settings** for Smooth tubes, besides Joint size:
  - **Node size, Strut size, End size:** a new width rule, Node and strut, with MultiPipe's radii at the nodes, along the struts and at the open ends.
  - **Segment:** how far apart the rings are along each tube; 0 is Auto, as before.
  - **Kink angle:** a bend sharper than it turns at a sharp, mitred corner. At 90° the corner reaches 85 % of a mitred square pipe's, against 39 % flowing round, and a 120° bend that folded through itself doesn't.
  - **Cap type:** Round, as before; Flat, with a crisp rim; or None, left open for CAD.
  - **Fit:** the surface runs through the veins rather than cutting inside their bends: within 13 % of the radius on a tight wave, against 35 %.
  - At their starting values the tubes are the same as before, bit for bit, on every preset, the first design and Tree mode.
  - Each setting on its own changes how much the tubes cross themselves by −4 % to +8 % over every preset and the first design, and Tree mode crosses itself nowhere with any of them. Every design stays closed but for None.
- **OBJ** on the Export tab saves the same closed mesh as the STL.
- When the surface is turned on again, the note no longer shows the last build's for a moment.
## 1.10.2 2026-12-01

Smooth tubes cross themselves less at crowded forks: 17 % fewer crossing pairs over every preset and the first design.

- **A twig that leaves a branch while the branch is still inside its trunk** now grows out of the trunk, when its face would otherwise sit 4 or more of its radii from its fork. Its first ring clears both.
  - Before, its face moved along the branch, past the branch's first ring, and the band from there back to the twig passed through the branch.
- **A vein too short to clear the two tubes it joins** now runs on into one of the veins at its far fork, where that is the straighter way. Before, its one ring sat inside both tubes.
- Crossing pairs inside a piece, at Joint size 0.5:
  - The first design: 4,340 to 3,254.
  - Tree: 3,577 to 2,349.
  - Lattice: 48,641 to 34,728.
  - Every preset and the first design: 117,841 to 97,511. They also fall at Joint size 0 and 1, and no design crosses more.
- About half of what is left is where two veins pass through each other, as Inlet to outlet's do. Separate tubes cross there however they are built: use Solid tubes for those.
- Every design stays closed, in as many pieces as before. Building the SubD net takes about twice as long, 0.12 s for the first design.

## 1.10.1 2026-12-01

Softer forks to start with, and clean ones where thick branches leave at a shallow angle.

- **Joint size starts at 0.5,** a soft fork, instead of 0. 0 still gives the tightest fork.
- **Joint size measures along the branch:** each branch's first ring moves out along it, by up to 0.8 of its radius at 0.5. The branch still leaves its tube where it does at 0.
  - Before, the ring moved out until it was that much further from the tube, measured straight out. A thick branch leaving at a shallow angle runs beside its tube a long way, so its ring went far along it. On the Tree preset, the top of the trunk flattened into a sheared plate.
  - Short twigs no longer turn into bumps at bigger Joint sizes. On the first design, 230 did at 0.5.
  - At 0.5 the tubes hold between 3.5 % less and 0.2 % more than at 0. Before, they held 1.2 % to 8.9 % less. They cross themselves less than at 0 on the first design and six of the eight presets. On the Tree preset they cross 23 % more, down from 49 %, and on Lattice 7 % more, down from 40 %.
  - At 0 the tubes are the same as before.

## 1.10.0 2026-12-01

Softer forks and clean solids for Smooth tubes. This follows a rebuild of three MultiPipe examples and Tree mode's tree.

- **Joint size** (Export, To print, for Smooth tubes, 0 to 1) sets how soft the forks are, as MultiPipe's EndOffset does:
  - Each branch's first ring sits further out past where it leaves its tube, so the blend is longer.
  - 0 is the tight fork from before, and 0.5 is a soft one.
  - STEP NURBS and the OBJ SubD net use it too.
- **Tree mode with Smooth tubes:** each root now runs along the bed into the trunk's foot as a tube of its own, instead of climbing alongside the trunk.
  - Before, the climbs crossed the trunk's skin: 1,514 crossing pairs on Tree mode's tree, about 1.6 % of its surface. Now no piece crosses itself.
  - The pieces overlap at the foot. Your slicer joins them, and in a CAD app you join them with Combine (Fusion) or BooleanUnion (Rhino).
  - In OpenCascade, the tree's 11 solids join into one valid solid.
  - Climb from and Climb to are for Solid tubes, which still climb.
- **STEP NURBS** says how many solids it made, and how to join them when there are several.

## 1.9.0 2026-12-01

The tubes as NURBS for CAD. This follows a quick test against three MultiPipe examples (a Y with an elliptical cross-section, a three-arm node and a mesh tree) and Tree mode's tree.

- **STEP NURBS** (Export, For other apps) saves the smooth tubes as NURBS solids for Fusion, Rhino, SolidWorks, Onshape and FreeCAD:
  - Each quad of the SubD net becomes one smooth patch.
  - Where the net is regular, the patch is the smooth surface exactly.
  - The patches meet exactly, so each closed piece is one solid.
  - Before, NURBS meant importing the OBJ SubD net into Rhino and running ToSubD and ToNURBS.
- **Tree mode's tree:** 3,102 faces in one closed solid, 4.4 MB, made in 0.1 s. In OpenCascade (FreeCAD's kernel) it is valid, with no free edges. Fit to height scales it as it scales the STL.
- **Not yet:** the flat base (the undersides stay round), and the model when printing with it. Where tubes pass through each other, they cross in the STEP too. In Tree mode they cross where the roots climb the trunk, on about 1.6 % of the surface.

## 1.8.0 2026-11-30

Smoother roots and trunks, after a test of each fork defect in Gil's chart (A ring seam, B grain, C knobs and hooks, D short roots poking up), measured on 28 settings of Tree mode at 160–460 mm.

- **Snap to the tubes,** part of Even remesh: before the triangles are rebuilt, each corner of the Solid skin on a thin tube, away from any joint, is moved onto the tube's true surface; after, the flat base's rim is moved onto the tubes' outline. The grid's staircase goes, rims included. On Tree mode's tree at 180 mm, Normal: corners off the tubes 0.075 → 0.025 mm, the faces' angle to the true surface 7.3° → 4.2°; at 391 mm 0.137 → 0.063 mm. Joints and fillets stay as built, so no seams; watertight and in one piece on every tree tried, welded as a slicer welds.
- **Tidy roots:** with Leave out stubs on (as in Tree mode), roots on the bed leave out side twigs shorter than three times their root's radius (knobs, and from low down short roots poking up) and tips that turn back over 45° (hooks). On the default tree: 14 stub twigs, 9 hooks and 10 curled tips → 0.
- **Short roots stay on the bed:** a root shorter than the climb it would make now runs along the bed into the trunk's foot, instead of standing up from it. With a 40 mm Root spread: 11 of 18 climbs were like that, now 0.
- The ring seam (A) in Gil's 1.5.0 trees came from 1.5.0's roots all climbing to one height, or being cut off at the first fork (7 of 7 climbs ending in one band, a 34° shoulder). 1.6.0's Climb low and high fixed it; with the same settings 1.8.0 has 3 of 7 in a band and no shoulder.

## 1.7.0 2026-11-30

Smooth Solid tubes without defects, with Remesh Studio's engine, and a preview that is the STL.

- **Even remesh,** a new switch for Solid tubes on the Export tab, on in Tree mode: after the skin is built, its triangles are rebuilt evenly on its own surface by Remesh Studio's engine (pmp-library's isotropic remeshing, as WebAssembly), at 3/4 of the grid spacing. It takes out the staircase of facets on thin veins and keeps the flat base's rim sharp. On Tree mode's default tree at Fine: sharp creases above the bed (faces turned over 45°) 38 → 2, grain (the mean angle between neighbouring faces) 6.39° → 3.21°, watertight and in one piece, at about 3× the triangles and 20–30 s more.
- **Preview print is built as the STL will be,** at your Detail and with the remesh, not at Draft: Tree mode's default tree previews in 13 s at Normal.
- Tried and left out: pulling the skin's corners onto the tubes' exact surface. It smoothed the grain, but made a ragged seam ring where roots meet the trunk (117 creases, 460 with refining), where the fillet's width changes from one tube to the next.
- The estimate on the Export tab counts the remesh's triangles.

## 1.6.0 2026-11-30

See the print before you export it, and smooth it to taste, after Gil's 1.5.0 trees showed a ring at the trunk's foot, grain on thin veins and knobby small forks.

- **Preview print,** a new switch at the top of the Export tab (key 5): the view shows the tubes as they will print, Smooth or Solid with the fillets, smoothing and flat base set there, built in the export worker at Draft detail. It builds again when a setting changes, and the status says how long it took: 0.1–0.2 s for Smooth tubes on the presets, 0.8–4.5 s for Solid, 1.4–9.2 s with fillets, 1.2 s for Tree mode's default tree. Over 1.5 million triangles the view keeps the veins and says to export instead.
- **Fillet size,** a slider for Solid tubes (0–1.5 of the thinner vein's radius, 0 for none), in place of the Fillets switch. Tree mode starts at 0.6, as before.
- **Surface smoothing,** a slider for Solid tubes: 0–10 smoothing passes that nearly keep the volume (within 6 % even for thin veins at Draft). It was fixed at 2; Tree mode now uses 4.
- **Finest detail:** 3.2 grid points across the finest tip for Solid tubes, four subdivisions for Smooth (within the triangle budget), for big prints and thin veins.
- **Stub length** (Grow tab, under Leave out stubs): leave out twigs up to 1–5 segments long, not only 2. Tree mode leaves out 3.
- **Tree mode's roots climb the trunk over a set range,** Climb from and Climb to (15–30 mm for the 160 mm crown), never flatter than 48°, so they meet it all the way up a fluted flare instead of in one ring. The trunk now runs on through its forks along its widest branch, so roots can reach above a low first fork. **Collar** sets how much the trunk's foot widens (0.55).
- Measured against Gil's two 1.5.0 exports: the grain (the mean angle between neighbouring faces) was 9.9° (180 mm tree) and 11.1° (391 mm tree); the same sizes with Fine, fillet 0.8 and 6 passes, or Finest for the big one, are 6.3° and 5.6°, watertight and in one piece.
- Project files keep Stub length, Climb from, Climb to and Collar; older files open with the old values.

## 1.5.0 2026-11-30

Tree mode: grow a tree you shape with a few sliders, ready to print with no supports, as the contest's jewelry tree was.

- **Tree,** a third choice under Where veins grow, next to Inside and On the surface. The crown is made from its measurements, with no model file: Fir, Goblet or Round, its height, width, crown base and trunk. A new shape or size grows the tree again. Choosing Tree sets the contest tree's growth, scaled to the crown's height: 220 attractors, Min rise 45°, Murray's exponent 2, smooth centre lines and taper, twigs left out. On the Export tab it picks Solid tubes with Fillets and Flat base.
- **Roots on the bed,** on by default in Tree mode: roots grown across the bed from the trunk's foot (Spread, 84 mm; Count, 800 attractors), each climbing to the trunk's side at its own height, 48–66° from the bed, with a collar that widens the trunk's foot by half. They lie flat, so they print with no supports and give the tree a broad footing: the default tree stands on 2,744 mm² of roots, 0.5 mm off balance.
- **Fit to height,** a new switch on the Export tab, off by default: it scales the STL and 3MF so the whole print stands as tall as you ask, about its footprint and the bed (179.5 mm for a Bambu A1 mini's build height). The design keeps its own size. The contest did this with a script, and Bambu Studio's own scaling moved the print off the bed.
- The default tree, exported in the app with Fit to height at 179.5 mm: 143,528 triangles, watertight, one piece, made in 2 s. Every grown segment of the crown climbs 45° or more, on all three shapes.
- With Smooth tubes, a Tree mode print is closed but in up to 3 pieces, where several roots climb to the same point of the trunk; your slicer joins them. Solid tubes, Tree mode's choice, make one piece.
- Project files are version 3, with Tree mode's settings; the crown is made again from them. Older files open as before.

## 1.4.0 2026-11-30

What the MakerWorld Biomimicry contest's grown jewelry tree needed scripts and Blender for, now in the app: veins that print with no supports, a readout of how a design prints, a flat base, filleted joints, smooth centre lines and a smooth taper.

- **Min rise,** a new setting on the Grow tab, 0–80°, off at 0. Every step a vein grows climbs at least this steeply from level, as a plant holds each branch at a set angle to gravity (its gravitropic set-point angle). At 45° a printer builds the veins with no supports: the contest tree sliced with none. A vein pulled flatter climbs at the angle itself, still heading toward its attractor. On the surface, a step stays on the skin and is refused where the skin is too flat to climb, as on a flat top. With Loops, a junction grows only from a vein below it, so none hangs over nothing. Veins can only climb, so roots go at the bottom: Surface vessels, Lattice and Roots round a pot start at the top or the rim, and grow nothing at 45° until you add roots lower down. When growth stops short, the status says Min rise is why. Before, the contest grew its tree with a private copy of the engine.
- **To print,** a new group in Measurements, once growth pauses: the flattest rise of any vein from the vein before it, how many segments climb less than 45°, how far the centre of mass sits from the roots (each tube weighing its length × its radius²), and the tubes' footprint and height. With Min rise at 45°, Tree reads 0 of 4,515 segments under 45°; with it off, 1,939 of 4,966. The contest measured these by hand, and its listing had three numbers wrong.
- **Flat base,** a new switch on the Export tab, off by default. It cuts the tubes flat at the middle of the lowest vein, so the veins lying lowest sit flat on the bed, not on a round edge. Tree's trunk ended in a round cap reaching 3.7 mm below the model's base (Smooth tubes); now it stands on a flat face of 98 mm² (Smooth) or 114 mm² (Solid). Solid tubes are cut on their grid. Smooth tubes have what lies below pressed flat onto the base, so they stay closed. With Solid tubes, 90 % of a 0.8 mm vein's width lies flat on the bed at Normal and Fine detail; at Draft, veins that thin keep a rounded edge. Printed with the model, the model's own base stands on the bed, so Flat base is off there and says why. The contest needed a Blender voxel remesh and a cut for this.
- **Fillets,** a new switch for Solid tubes on the Export tab, off by default. Joints are rounded where veins meet, as a branch swells into a collar where it leaves its trunk. A trunk runs on through its forks as one limb, so only its branches get a collar. Each fillet is 0.6 of the thinner vein's radius. Every preset comes out watertight and in one piece with them, with 3–8 % more material. The contest needed a Blender remesh after its fillets. Built its way, fillets leave open edges where a thick trunk meets thin twigs (262 on Tree), as the skin builder skipped cells it took to be far from the surface. It now looks at every cell a fillet touches.
- **Smooth centre lines** and **Smooth taper,** new switches on the Look tab, off by default, for the view and every export once growth pauses. Smooth centre lines takes the zig-zag out of each vein as it runs on through its forks: Coral's veins turned 26.8° from one segment to the next, now 7.3°; Tree's 10.0°, now 4.8°. Tips, roots and joins stay put. A point moves at most half the edge clearance; on the surface, a quarter of the tip width, so veins stay sunk in the skin. With Min rise, no segment gets flatter than it: the contest's smoothing, run on Tree at 45°, made 366 of its 4,515 segments flatter than 45°. Smooth taper narrows each vein evenly instead of stepping down at each fork, and a side branch starts at its own width, so a fork is a clean Y: Tree's biggest change in width along one segment was 10.9 mm, now 0.9 mm. Neither is for interwoven systems, which keep the Gap by narrowing where they pass close.
- **Leave out stubs** now works with Loops off too, as its own switch, off by default, so open trees keep their twigs unless you ask. Twigs of one or two segments back to a fork or a root leave the view and every export once growth pauses: on Tree, 719 vein ends become 299.
- With Smooth taper, Inlet to outlet's Smooth tubes are two closed pieces, not one: a branch that finds no face free on its tube starts inside it (8 such branches, not 5), and one of them has no other join. Your slicer joins them; Solid tubes are one piece.
- Project files are version 2: they keep Min rise, Smooth centre lines, Smooth taper and Leave out stubs without loops. Version 1 files open with all of them off, as they grew.
- With Min rise at 0, every preset grows exactly as in 1.3.0: 14 designs, with Loops on and off, have the same fingerprints.

## 1.3.0 2026-11-30

Cleaner loops, as in Vessel Studio 1.6.0. Only designs with Loops on change.

- **Loops close where veins stop just short of each other.** When growth stops, a vein end within the kill distance of another vein of its own system, more than 8 segments away along the tree, joins it, so the loop closes. Before, a vein that set out toward an attractor another vein reached first stopped a hair short and left the loop open: 61 such ends on Lattice, now 3. With Loops on, Organ vessels, Coral, Surface vessels and Tree went from 72–156 to none. A join keeps the edge clearance from the wall or the rims, and interwoven systems keep the Gap, so a few near misses stay open where those rules refuse the join.
- **Leave out stubs,** a new switch under Loops, on by default, leaves vein ends of one or two segments out of the view and every export (STL, 3MF, both OBJs). They were 76–93 % of the vein ends with Loops on: the short ticks poking into the loops. Longer free ends stay. The view tidies once growth pauses, as tips still growing are short too. Switching it doesn't grow the veins again.
- Veins with Loops on don't zig-zag (their main veins turn 2–10° from one segment to the next), so Keep heading stays as it was.
- Open veins, and Inlet to outlet, grow exactly as in 1.2.1.

## 1.2.1 2026-11-30

Fixes to Smooth tubes from an independent code review.

- **Short twigs stay.** A twig too short to clear the tube it leaves now grows out of that tube as a small bump, as Solid tubes show it. 1.2.0 left these twigs out as if they were inside their tube, though most stuck out by 0.5 to 1 mm: on Organ vessels, 467 of 554 tips were missing. Now only twigs wholly inside their tube are left out, and every grown preset still comes out as one closed piece.
- **Loops stay closed.** With Loops on, a short bridge that left a tube and landed back on it could leave open edges in a Smooth STL: 40 to 88 on Coral, Surface vessels and Tree. Every preset now comes out closed, with Loops on or off.
- **Crowded forks stay joined.** Where more branches leave one spot than its tube has faces there, a branch now takes a face in the next stretch of the tube. One that still finds none starts inside its tube, so your slicer joins it. 1.2.0 capped such a branch up to 0.4 mm short of its tube, so it printed loose.
- **Big Smooth exports stay a sensible size.** When Fine would pass 6 million triangles, about a 300 MB STL, the export subdivides one time fewer. The estimate and the message say so. A 22,000-point network at Fine had made a 495 MB file.
- **One export at a time.** Clicking STL, then 3MF or OBJ SubD net while growth was stopping could lose the first file without a word. Now a second click waits until the first export is done.
- The bumps add a little surface that crosses itself, where a bump sits close to another branch: on Organ vessels 0.89 % of the surface, in 165 places (1.2.0: 0.58 %, 105). Your slicer joins it as before.
- **Clearer words.** "Watertight" now describes only Solid tubes; Smooth tubes are closed, and cross where veins pass through each other. The Smooth tooltip and the README now say where widths aren't exact: at tight bends, and between interwoven systems, where Smooth can come a sixth nearer than the Gap at a few spots (Solid keeps it).

## 1.2.0 2026-11-29

Smooth SubD tubes, like Rhino's MultiPipe.

- **Tubes: Smooth or Solid,** on the Export tab. Smooth, now the default, builds the tubes as SubD: a clean net of quads round the veins, subdivided into a smooth surface. Trunks stay round through their forks, branches grow smoothly out of their sides, and wide branches meet in smooth Y crotches. Every vein keeps its exact Murray width (a long tube within 1.5 %), and files are lighter: the heart's veins are 608,448 triangles, made in 0.2 s, where the solid skin is 1,016,340 triangles, made in 3.1 s. Solid is the skin of 1.1: every tube built together on a fine grid, one watertight solid that never crosses itself.
- **OBJ SubD net,** on the Export tab: the smooth tubes' control net, all quads, to keep editing in Rhino (ToSubD), Blender (a Subdivision Surface modifier) or Fusion (Quad Mesh to T-Splines). Subdivided in Blender, the heart's net holds the same volume as the app's own smooth STL, within 0.03 %.
- **Detail** with Smooth tubes is how many times the net is subdivided: once, twice or three times.
- Where two tubes pass through each other, the smooth surface crosses itself; your slicer joins them as it slices. On six of the presets that is 0.1 to 0.7 % of the surface, in 13 to 153 places; on the dense webs of loops of Lattice and Inlet to outlet, 6 % and 14 %, where Solid tubes suit better. The heart's smooth veins sliced for a Bambu A1 mini with no warnings, in 4 h 35 min with 45 g of PLA, as the solid ones do (4 h 34 min, 44 g).
- Twigs too short to clear the tube they leave are left inside it in Smooth tubes; in Solid tubes a few show as small bumps.
- The Export tab's estimate no longer says "about 0 triangles" for a few veins: it rounds to two figures.

## 1.1.2 2026-11-23

Fixes from QA and an independent code review.

- **The Sphere and the Tree start with a root On the surface again.** Their own spot is at the bottom, which 1.1.1 keeps veins off, so the app refused the root it had placed itself, and they started with none. A model's own spot on the underside now moves to the nearest skin where veins can start. A click there with the Roots tool is still refused, with the reason.
- **After Undo, Redo or opening a project, the status says again how many attractors are on a part with no root,** and Inlet to outlet's dead-end count comes back too. Before, both were lost until growth ran again.
- **Models whose triangles face inward get the right underside.** Before, the bottom of such a model got veins and its top was kept clear.
- **A hole or a stray triangle no longer turns the underside rule off for the whole model.** It is worked out for each closed piece, and a piece with a small hole or a missing triangle or two still counts as closed.
- **On a closed model, veins keep the edge clearance from the bed,** so tubes along the bottom of a wall no longer reach below it (by up to 0.4 mm before).
- **The underside is half as deep:** the room it needs below is the widest vein's radius, 2.5 % of the model's size, not its width. The kidney and the lens kept 14 % of their skin clear; now 7.4 % and 7.6 %. Over the heart, every attractor is reached again.
- **Veins also stay off a closed model's side where it is too close above the bed or another part,** measured below each spot a vein lands on: on the springpot, the pot's side just above its saucer's floor. All six designer prints now slice for a Bambu A1 mini with no warnings.
- **Faster with separate parts and sliders.** A springpot with 60,000 attractors reopened (Undo, Redo, opening a project) in 5 to 7 s; now in under half a second. Each tick of the Kill or Attraction distance slider took up to 4 s there; now a kill change takes no time on the surface, an attraction change about 50 ms, and the worker takes only the latest tick of a moving slider.
- **Messages:** with two or three systems, the status says "no root of their system". When growth stops beyond the attraction distance with attractors on a part with no root, it says so instead of telling you to raise the distance.
- **Project files remember which roots are the model's own spots,** so they are placed the same way after you reopen a project and press Reset.

## 1.1.1 2026-11-23

Prints sit flat.

- **On a closed model, veins stay off the underside it stands on:** skin facing down with too little room below it, down to the bed or to another part of the model. No attractors go there, and roots and steps there are refused. Slicing 1.1's designer jobs for a Bambu A1 mini found the problem: Roots round a pot had grown 745 vein points facing down on the springpot, about 470 of them on the pot's bottom in the 1 mm gap above its saucer, and the slicer found 12 overhangs it couldn't support there. Now no vein grows there, and the pot's slice has no warnings.
- **Clicking the underside with the Roots tool says why** no root goes there.
- The heart, the brain and the ZuluTag lose the few veins on their bases: over the brain, 375 of 3,000 attractors are left (326 with 1.1.0), and over the heart 4 (none with 1.1.0). Printed as veins alone, the heart's net no longer touches the bed and needs a little more support: 54 g of PLA, not 48 g.
- Open models, Inside, and the other presets grow exactly as before.
- **The README lists the six designer prints, sliced for a Bambu A1 mini:** print time, filament, supports and warnings.

## 1.1.0 2026-11-23

Veins now reach round folds and thin walls.

- **Each attractor pulls the nearest vein that can see it.** Before, it pulled only its nearest vein. When that vein was across a wall, a fold or a floor, it couldn't grow there, and the attractor waited for good. Now a vein on the attractor's own side grows to it.
- **Folded and thin models fill much further.** Inside the brain, 31 of 3,000 attractors are left, not 212, and growth ends Done instead of Stopped. Over the brain, 326 are left, not 776. Roots round a pot now cover the springpot's inside walls and floor: 31 of the pot's 1,870 attractors are left, not 945.
- **Veins stay on their own piece of the model.** On the surface, a vein could step across a narrow gap onto another piece. With 1.0.0, 26 vein points crossed the 1 mm gap from the springpot onto its saucer, a separate piece with no root of its own. The new pairing brings veins down to the pot's foot, and 1,332 would have crossed. A print joins the two parts wherever a vein crosses. Now a vein never crosses from one piece to another. The saucer's attractors wait for a root of their own, and the status says how many are on a part with no root.
- **The presets grow as before,** give or take a few attractors.
- **Growth stays quick.** Inside, a vein that sees an attractor counts only if it is at most one kill distance farther away than the nearest vein. Testing every vein would make a step in the brain about ten times slower. On the surface, where seeing is a quick test of two normals, any vein counts. The brain grows in 0.70 s inside and 0.83 s over its surface.
- **Loops:** a vein across a wall no longer keeps another vein from joining a source.
- **Projects saved with 1.0.0 open as before,** and grow on with the new pairing.

## 1.0.0 2026-11-23

The first release.

- **Grow veins in 3D, inside a model or over its surface.** Inside, vessels fill a closed model, like arteries in a kidney or a tree in its crown. On the surface, they grow across the skin, turn over its edges and stay on it, like vessels over a heart or roots round a pot.
- **Seven built-in models** (sphere, kidney, lens, heart, tree, vase, pot), or **your own STL**, binary or text, up to 1,500,000 triangles. An open model grown inside has its openings capped flat, and sealed hollows inside a model are found and kept empty.
- **Eight presets:** Organ vessels, Tree, Coral, Surface vessels, Lattice, Roots round a pot, Inlet to outlet and Two interwoven. Each fits its lengths to the model's size.
- **Two or three systems at once.** Join grows an inlet tree and an outlet tree that meet and join, and trims the ends that never met, so every vein runs from inlet to outlet. Interweave grows two or three systems through the same space and keeps a gap between their tubes in every export.
- **Roots where you click.** Inside, a vessel enters where you click, or starts in the middle of the model under the click. On the surface, roots can also go along an open rim or round the top of a closed pot. On a model you open, the first roots go where it suits best.
- **Prints:** a watertight STL of the tubes, or a 3MF with a coloured part for each system. On the surface, print the veins alone as a lattice, or with the model as raised veins. Draft, Normal and Fine detail, with the file size estimated first. Tips too thin to print are flagged.
- **For other apps:** OBJ centre lines grouped by system and width for Blender, Rhino and Houdini, and PNG pictures at 1×, 2× or 4×, with or without the background.
- **Projects** save everything, the veins and the random generator's state included, so growth carries on exactly where it stopped.
- Help on every control, a quick start, a **?** list of shortcuts, undo and redo, light and dark modes, and layouts for desktop, tablet and phone.
