# Opening engine check

Date: 2026-11-28
Command: `node scripts/check-openings-engine.mjs`
Engine: bundled Stockfish 19 lite-single, run under Node.js (no browser needed), depth 14, 3 lines.
Rule: a taught move fails when it loses 150 centipawns or more against the engine's best.

Result: 32 moves checked, 0 failing.

```
# src/openings/repertoire.json (white)
ok    1.e4  best=e2e4  loss=0
ok    1.e4 e5 2.Nf3  best=g1f3  loss=0
ok    1.e4 e5 2.Nf3 Nc6 3.Bc4  best=f1b5  loss=2
ok    1.e4 e5 2.Nf3 Nc6 3.Bc4 Bc5 4.c3  best=b1c3  loss=3
ok    1.e4 e5 2.Nf3 Nc6 3.Bc4 Bc5 4.c3 Nf6 5.d3  best=d2d3  loss=0
ok    1.e4 e5 2.Nf3 Nc6 3.Bc4 Bc5 4.O-O  best=b1c3  loss=0
ok    1.e4 e5 2.Nf3 Nc6 3.Bc4 Bc5 4.O-O Nf6 5.d3  best=f1e1  loss=0
ok    1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.d3  best=d2d3  loss=0
ok    1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.d3 Bc5 5.O-O  best=b1c3  loss=2
ok    1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.d3 Be7 5.O-O  best=b1c3  loss=7
# src/openings/repertoire.json (black)
ok    1.e4 e5  best=e7e5  loss=0
ok    1.e4 e5 2.Nf3 Nc6  best=b8c6  loss=0
ok    1.e4 e5 2.Nf3 Nc6 3.Bc4 Bc5  best=g8f6  loss=5
ok    1.e4 e5 2.Nf3 Nc6 3.Bc4 Bc5 4.c3 Nf6  best=g8f6  loss=0
ok    1.e4 e5 2.Nf3 Nc6 3.Bc4 Bc5 4.O-O Nf6  best=g8f6  loss=0
ok    1.e4 e5 2.Nf3 Nc6 3.Bc4 Bc5 4.d3 Nf6  best=g8f6  loss=0
ok    1.e4 e5 2.Nf3 Nc6 3.Bb5 a6  best=a7a6  loss=0
ok    1.e4 e5 2.Nf3 Nc6 3.Bb5 a6 4.Ba4 Nf6  best=g8f6  loss=0
ok    1.e4 e5 2.Nf3 Nc6 3.Bb5 a6 4.Bxc6 dxc6  best=d7c6  loss=0
ok    1.e4 e5 2.Nf3 Nc6 3.d4 exd4  best=e5d4  loss=0
ok    1.e4 e5 2.Nf3 Nc6 3.d4 exd4 4.Nxd4 Nf6  best=g8f6  loss=0
ok    1.d4 d5  best=g8f6  loss=4
ok    1.d4 d5 2.c4 e6  best=e7e6  loss=0
ok    1.d4 d5 2.c4 e6 3.Nc3 Nf6  best=g8f6  loss=0
ok    1.d4 d5 2.c4 e6 3.Nc3 Nf6 4.Bg5 Be7  best=d5c4  loss=7
ok    1.d4 d5 2.c4 e6 3.Nc3 Nf6 4.Nf3 Be7  best=c7c5  loss=3
ok    1.d4 d5 2.c4 e6 3.Nc3 Nf6 4.cxd5 exd5  best=f6d5  loss=2
ok    1.d4 d5 2.c4 e6 3.Nf3 Nf6  best=g8f6  loss=0
ok    1.d4 d5 2.Nf3 Nf6  best=e7e6  loss=2
ok    1.d4 d5 2.Nf3 Nf6 3.c4 e6  best=e7e6  loss=0
ok    1.d4 d5 2.Bf4 Nf6  best=c7c5  loss=2
ok    1.d4 d5 2.Bf4 Nf6 3.e3 e6  best=c7c5  loss=2

Checked 32 moves, 0 failing (loss >= 150).

real	0m13.236s
user	0m12.638s
```

## London System, Caro-Kann Defense, Slav Defense

Date: 2026-11-28
Command: `node scripts/check-openings-engine.mjs src/openings/data/london.json src/openings/data/caro-kann.json src/openings/data/slav.json`
Engine: bundled Stockfish 19 lite-single, run under Node.js, depth 14, 3 lines.
Rule: a taught move fails when it loses 150 centipawns or more against the engine's best.

Result: 37 moves checked, 0 failing. Largest loss: 36 (8.O-O in the London main line, engine prefers Ne5).

```
# src/openings/data/london.json (london)
ok    1.d4  best=e2e4  loss=17
ok    1.d4 d5 2.Bf4  best=c2c4  loss=12
ok    1.d4 d5 2.Bf4 Nf6 3.e3  best=e2e3  loss=0
ok    1.d4 d5 2.Bf4 Nf6 3.e3 e6 4.Nf3  best=b1d2  loss=0
ok    1.d4 d5 2.Bf4 Nf6 3.e3 e6 4.Nf3 Be7 5.Bd3  best=c2c3  loss=5
ok    1.d4 d5 2.Bf4 Nf6 3.e3 e6 4.Nf3 Be7 5.Bd3 O-O 6.Nbd2  best=b1d2  loss=0
ok    1.d4 d5 2.Bf4 Nf6 3.e3 e6 4.Nf3 Be7 5.Bd3 O-O 6.Nbd2 c5 7.c3  best=c2c3  loss=0
ok    1.d4 d5 2.Bf4 Nf6 3.e3 e6 4.Nf3 Be7 5.Bd3 O-O 6.Nbd2 c5 7.c3 Nc6 8.O-O  best=f3e5  loss=36
ok    1.d4 d5 2.Bf4 Nf6 3.e3 Bf5 4.Bd3  best=c2c4  loss=11
ok    1.d4 d5 2.Bf4 Nf6 3.e3 Bf5 4.Bd3 Bxd3 5.Qxd3  best=c2d3  loss=1
ok    1.d4 d5 2.Bf4 c5 3.e3  best=e2e3  loss=0
ok    1.d4 Nf6 2.Bf4  best=c2c4  loss=7
ok    1.d4 Nf6 2.Bf4 g6 3.e3  best=c2c4  loss=15
# src/openings/data/caro-kann.json (caro-kann)
ok    1.e4 c6  best=e7e5  loss=30
ok    1.e4 c6 2.d4 d5  best=d7d5  loss=0
ok    1.e4 c6 2.d4 d5 3.e5 Bf5  best=c6c5  loss=13
ok    1.e4 c6 2.d4 d5 3.e5 Bf5 4.Nf3 e6  best=e7e6  loss=0
ok    1.e4 c6 2.d4 d5 3.exd5 cxd5  best=c6d5  loss=0
ok    1.e4 c6 2.d4 d5 3.exd5 cxd5 4.Bd3 Nc6  best=b8c6  loss=0
ok    1.e4 c6 2.d4 d5 3.Nc3 dxe4  best=d5e4  loss=0
ok    1.e4 c6 2.d4 d5 3.Nc3 dxe4 4.Nxe4 Bf5  best=g8f6  loss=11
ok    1.e4 c6 2.d4 d5 3.Nc3 dxe4 4.Nxe4 Bf5 5.Ng3 Bg6  best=f5g6  loss=0
ok    1.e4 c6 2.Nf3 d5  best=d7d5  loss=0
ok    1.e4 c6 2.Nc3 d5  best=d7d5  loss=0
ok    1.e4 c6 2.Nc3 d5 3.Nf3 Bg4  best=d5e4  loss=4
# src/openings/data/slav.json (slav)
ok    1.d4 d5  best=g8f6  loss=4
ok    1.d4 d5 2.c4 c6  best=e7e6  loss=2
ok    1.d4 d5 2.c4 c6 3.Nf3 Nf6  best=g8f6  loss=0
ok    1.d4 d5 2.c4 c6 3.Nf3 Nf6 4.Nc3 dxc4  best=d5c4  loss=0
ok    1.d4 d5 2.c4 c6 3.Nf3 Nf6 4.Nc3 dxc4 5.a4 Bf5  best=c8f5  loss=0
ok    1.d4 d5 2.c4 c6 3.Nf3 Nf6 4.Nc3 dxc4 5.a4 Bf5 6.e3 e6  best=f5g6  loss=2
ok    1.d4 d5 2.c4 c6 3.Nf3 Nf6 4.e3 Bf5  best=c8f5  loss=0
ok    1.d4 d5 2.c4 c6 3.cxd5 cxd5  best=c6d5  loss=0
ok    1.d4 d5 2.c4 c6 3.cxd5 cxd5 4.Nc3 Nf6  best=e7e6  loss=7
ok    1.d4 d5 2.Bf4 Nf6  best=c7c5  loss=2
ok    1.d4 d5 2.Bf4 Nf6 3.e3 Bf5  best=c7c5  loss=0
ok    1.d4 d5 2.Nf3 Nf6  best=e7e6  loss=2

Checked 37 moves, 0 failing (loss >= 150).

real	0m18.610s
user	0m18.600s
```

## Italian Game, after adding 4.d4 against the Hungarian Defense

Date: 2026-11-28
Command: `node scripts/check-openings-engine.mjs src/openings/data/italian.json`
Engine: bundled Stockfish 19 lite-single, run under Node.js, depth 14, 3 lines.
Rule: a taught move fails when it loses 150 centipawns or more against the engine's best.

Result: 11 moves checked, 0 failing. The added move 4.d4 (after 1.e4 e5 2.Nf3 Nc6 3.Bc4 Be7) is the engine's best (loss 0).

```
# src/openings/data/italian.json (italian)
ok    1.e4  best=e2e4  loss=0
ok    1.e4 e5 2.Nf3  best=g1f3  loss=0
ok    1.e4 e5 2.Nf3 Nc6 3.Bc4  best=f1b5  loss=2
ok    1.e4 e5 2.Nf3 Nc6 3.Bc4 Bc5 4.c3  best=b1c3  loss=3
ok    1.e4 e5 2.Nf3 Nc6 3.Bc4 Bc5 4.c3 Nf6 5.d3  best=d2d3  loss=0
ok    1.e4 e5 2.Nf3 Nc6 3.Bc4 Bc5 4.O-O  best=b1c3  loss=0
ok    1.e4 e5 2.Nf3 Nc6 3.Bc4 Bc5 4.O-O Nf6 5.d3  best=f1e1  loss=0
ok    1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.d3  best=d2d3  loss=0
ok    1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.d3 Bc5 5.O-O  best=b1c3  loss=2
ok    1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.d3 Be7 5.O-O  best=b1c3  loss=7
ok    1.e4 e5 2.Nf3 Nc6 3.Bc4 Be7 4.d4  best=d2d4  loss=0

Checked 11 moves, 0 failing (loss >= 150).

real	0m5.068s
user	0m5.203s
```

## London System, Caro-Kann Defense, Slav Defense: after review fixes

Date: 2026-11-28
Command: `node scripts/check-openings-engine.mjs src/openings/data/london.json src/openings/data/caro-kann.json src/openings/data/slav.json`
Engine: bundled Stockfish 19 lite-single, run under Node.js, depth 14, 3 lines.

Result: 44 moves checked, 0 failing. Largest loss: 36 (8.O-O in the London main line). New moves: 5.Bg3 against 4...Bd6 loses 7 (engine prefers Bxd6); 4...Bxd3, 5...e6, 2...d5 against 2.Bc4, 5...b5 against 5.e3 and 5.e4, and 3...Nf6 against 3.Nc3 all lose 0.

```
# src/openings/data/london.json (london)
ok    1.d4  best=e2e4  loss=17
ok    1.d4 d5 2.Bf4  best=c2c4  loss=12
ok    1.d4 d5 2.Bf4 Nf6 3.e3  best=e2e3  loss=0
ok    1.d4 d5 2.Bf4 Nf6 3.e3 e6 4.Nf3  best=b1d2  loss=0
ok    1.d4 d5 2.Bf4 Nf6 3.e3 e6 4.Nf3 Be7 5.Bd3  best=c2c3  loss=5
ok    1.d4 d5 2.Bf4 Nf6 3.e3 e6 4.Nf3 Be7 5.Bd3 O-O 6.Nbd2  best=b1d2  loss=0
ok    1.d4 d5 2.Bf4 Nf6 3.e3 e6 4.Nf3 Be7 5.Bd3 O-O 6.Nbd2 c5 7.c3  best=c2c3  loss=0
ok    1.d4 d5 2.Bf4 Nf6 3.e3 e6 4.Nf3 Be7 5.Bd3 O-O 6.Nbd2 c5 7.c3 Nc6 8.O-O  best=f3e5  loss=36
ok    1.d4 d5 2.Bf4 Nf6 3.e3 e6 4.Nf3 Bd6 5.Bg3  best=f4d6  loss=7
ok    1.d4 d5 2.Bf4 Nf6 3.e3 Bf5 4.Bd3  best=c2c4  loss=11
ok    1.d4 d5 2.Bf4 Nf6 3.e3 Bf5 4.Bd3 Bxd3 5.Qxd3  best=c2d3  loss=1
ok    1.d4 d5 2.Bf4 c5 3.e3  best=e2e3  loss=0
ok    1.d4 Nf6 2.Bf4  best=c2c4  loss=7
ok    1.d4 Nf6 2.Bf4 g6 3.e3  best=c2c4  loss=15
# src/openings/data/caro-kann.json (caro-kann)
ok    1.e4 c6  best=e7e5  loss=30
ok    1.e4 c6 2.d4 d5  best=d7d5  loss=0
ok    1.e4 c6 2.d4 d5 3.e5 Bf5  best=c6c5  loss=13
ok    1.e4 c6 2.d4 d5 3.e5 Bf5 4.Nf3 e6  best=e7e6  loss=0
ok    1.e4 c6 2.d4 d5 3.e5 Bf5 4.Bd3 Bxd3  best=f5d3  loss=0
ok    1.e4 c6 2.d4 d5 3.e5 Bf5 4.Bd3 Bxd3 5.Qxd3 e6  best=e7e6  loss=0
ok    1.e4 c6 2.d4 d5 3.exd5 cxd5  best=c6d5  loss=0
ok    1.e4 c6 2.d4 d5 3.exd5 cxd5 4.Bd3 Nc6  best=b8c6  loss=0
ok    1.e4 c6 2.d4 d5 3.Nc3 dxe4  best=d5e4  loss=0
ok    1.e4 c6 2.d4 d5 3.Nc3 dxe4 4.Nxe4 Bf5  best=g8f6  loss=11
ok    1.e4 c6 2.d4 d5 3.Nc3 dxe4 4.Nxe4 Bf5 5.Ng3 Bg6  best=f5g6  loss=0
ok    1.e4 c6 2.Nf3 d5  best=d7d5  loss=0
ok    1.e4 c6 2.Nc3 d5  best=d7d5  loss=0
ok    1.e4 c6 2.Nc3 d5 3.Nf3 Bg4  best=d5e4  loss=4
ok    1.e4 c6 2.Bc4 d5  best=d7d5  loss=0
# src/openings/data/slav.json (slav)
ok    1.d4 d5  best=g8f6  loss=4
ok    1.d4 d5 2.c4 c6  best=e7e6  loss=2
ok    1.d4 d5 2.c4 c6 3.Nf3 Nf6  best=g8f6  loss=0
ok    1.d4 d5 2.c4 c6 3.Nf3 Nf6 4.Nc3 dxc4  best=d5c4  loss=0
ok    1.d4 d5 2.c4 c6 3.Nf3 Nf6 4.Nc3 dxc4 5.a4 Bf5  best=c8f5  loss=0
ok    1.d4 d5 2.c4 c6 3.Nf3 Nf6 4.Nc3 dxc4 5.a4 Bf5 6.e3 e6  best=f5g6  loss=2
ok    1.d4 d5 2.c4 c6 3.Nf3 Nf6 4.Nc3 dxc4 5.e3 b5  best=b7b5  loss=0
ok    1.d4 d5 2.c4 c6 3.Nf3 Nf6 4.Nc3 dxc4 5.e4 b5  best=b7b5  loss=0
ok    1.d4 d5 2.c4 c6 3.Nf3 Nf6 4.e3 Bf5  best=c8f5  loss=0
ok    1.d4 d5 2.c4 c6 3.Nc3 Nf6  best=g8f6  loss=0
ok    1.d4 d5 2.c4 c6 3.cxd5 cxd5  best=c6d5  loss=0
ok    1.d4 d5 2.c4 c6 3.cxd5 cxd5 4.Nc3 Nf6  best=e7e6  loss=7
ok    1.d4 d5 2.Bf4 Nf6  best=c7c5  loss=2
ok    1.d4 d5 2.Bf4 Nf6 3.e3 Bf5  best=c7c5  loss=0
ok    1.d4 d5 2.Nf3 Nf6  best=e7e6  loss=2

Checked 44 moves, 0 failing (loss >= 150).

real	0m17.827s
user	0m17.761s
```

## Lesson extensions: London System chapters, and the five lesson openings

Date: 2026-11-28
Command: `node scripts/check-openings-engine.mjs src/openings/data/e5.json src/openings/data/qgd.json src/openings/data/london.json src/openings/data/caro-kann.json src/openings/data/slav.json`
Engine: bundled Stockfish 19 lite-single, run under Node.js, depth 14, 3 lines.
Rule: a taught move fails when it loses 150 centipawns or more against the engine's best.

Result: 70 moves checked, 0 failing. Largest loss: 36 (8.O-O in the London main line, unchanged). Only the London tree gained moves, so its lessons reach four user moves: 4.Nf3 (loss 2) and 5.c3 (loss 4) after 2...c5 3.e3 Nc6 / 4...Nf6, and 4.Nf3 (loss 1) and 5.Be2 (loss 6) after 1...Nf6 2.Bf4 g6 3.e3 Bg7 / 4...O-O. The other four trees are unchanged; they are checked again because their files gained lessons.

```
# src/openings/data/e5.json (e5)
ok    1.e4 e5  best=e7e5  loss=0
ok    1.e4 e5 2.Nf3 Nc6  best=b8c6  loss=0
ok    1.e4 e5 2.Nf3 Nc6 3.Bc4 Bc5  best=g8f6  loss=5
ok    1.e4 e5 2.Nf3 Nc6 3.Bc4 Bc5 4.c3 Nf6  best=g8f6  loss=0
ok    1.e4 e5 2.Nf3 Nc6 3.Bc4 Bc5 4.O-O Nf6  best=g8f6  loss=0
ok    1.e4 e5 2.Nf3 Nc6 3.Bc4 Bc5 4.d3 Nf6  best=g8f6  loss=0
ok    1.e4 e5 2.Nf3 Nc6 3.Bb5 a6  best=a7a6  loss=0
ok    1.e4 e5 2.Nf3 Nc6 3.Bb5 a6 4.Ba4 Nf6  best=g8f6  loss=0
ok    1.e4 e5 2.Nf3 Nc6 3.Bb5 a6 4.Bxc6 dxc6  best=d7c6  loss=0
ok    1.e4 e5 2.Nf3 Nc6 3.d4 exd4  best=e5d4  loss=0
ok    1.e4 e5 2.Nf3 Nc6 3.d4 exd4 4.Nxd4 Nf6  best=g8f6  loss=0
# src/openings/data/qgd.json (qgd)
ok    1.d4 d5  best=g8f6  loss=4
ok    1.d4 d5 2.c4 e6  best=e7e6  loss=0
ok    1.d4 d5 2.c4 e6 3.Nc3 Nf6  best=g8f6  loss=0
ok    1.d4 d5 2.c4 e6 3.Nc3 Nf6 4.Bg5 Be7  best=d5c4  loss=7
ok    1.d4 d5 2.c4 e6 3.Nc3 Nf6 4.Nf3 Be7  best=c7c5  loss=3
ok    1.d4 d5 2.c4 e6 3.Nc3 Nf6 4.cxd5 exd5  best=f6d5  loss=2
ok    1.d4 d5 2.c4 e6 3.Nf3 Nf6  best=g8f6  loss=0
ok    1.d4 d5 2.Nf3 Nf6  best=e7e6  loss=2
ok    1.d4 d5 2.Nf3 Nf6 3.c4 e6  best=e7e6  loss=0
ok    1.d4 d5 2.Bf4 Nf6  best=c7c5  loss=2
ok    1.d4 d5 2.Bf4 Nf6 3.e3 e6  best=c7c5  loss=2
# src/openings/data/london.json (london)
ok    1.d4  best=e2e4  loss=17
ok    1.d4 d5 2.Bf4  best=c2c4  loss=12
ok    1.d4 d5 2.Bf4 Nf6 3.e3  best=e2e3  loss=0
ok    1.d4 d5 2.Bf4 Nf6 3.e3 e6 4.Nf3  best=b1d2  loss=0
ok    1.d4 d5 2.Bf4 Nf6 3.e3 e6 4.Nf3 Be7 5.Bd3  best=c2c3  loss=5
ok    1.d4 d5 2.Bf4 Nf6 3.e3 e6 4.Nf3 Be7 5.Bd3 O-O 6.Nbd2  best=b1d2  loss=0
ok    1.d4 d5 2.Bf4 Nf6 3.e3 e6 4.Nf3 Be7 5.Bd3 O-O 6.Nbd2 c5 7.c3  best=c2c3  loss=0
ok    1.d4 d5 2.Bf4 Nf6 3.e3 e6 4.Nf3 Be7 5.Bd3 O-O 6.Nbd2 c5 7.c3 Nc6 8.O-O  best=f3e5  loss=36
ok    1.d4 d5 2.Bf4 Nf6 3.e3 e6 4.Nf3 Bd6 5.Bg3  best=f4d6  loss=7
ok    1.d4 d5 2.Bf4 Nf6 3.e3 Bf5 4.Bd3  best=c2c4  loss=11
ok    1.d4 d5 2.Bf4 Nf6 3.e3 Bf5 4.Bd3 Bxd3 5.Qxd3  best=c2d3  loss=1
ok    1.d4 d5 2.Bf4 c5 3.e3  best=e2e3  loss=0
ok    1.d4 d5 2.Bf4 c5 3.e3 Nc6 4.Nf3  best=f1b5  loss=2
ok    1.d4 d5 2.Bf4 c5 3.e3 Nc6 4.Nf3 Nf6 5.c3  best=f1e2  loss=4
ok    1.d4 Nf6 2.Bf4  best=c2c4  loss=7
ok    1.d4 Nf6 2.Bf4 g6 3.e3  best=c2c4  loss=15
ok    1.d4 Nf6 2.Bf4 g6 3.e3 Bg7 4.Nf3  best=f1e2  loss=1
ok    1.d4 Nf6 2.Bf4 g6 3.e3 Bg7 4.Nf3 O-O 5.Be2  best=c2c3  loss=6
# src/openings/data/caro-kann.json (caro-kann)
ok    1.e4 c6  best=e7e5  loss=30
ok    1.e4 c6 2.d4 d5  best=d7d5  loss=0
ok    1.e4 c6 2.d4 d5 3.e5 Bf5  best=c6c5  loss=13
ok    1.e4 c6 2.d4 d5 3.e5 Bf5 4.Nf3 e6  best=e7e6  loss=0
ok    1.e4 c6 2.d4 d5 3.e5 Bf5 4.Bd3 Bxd3  best=f5d3  loss=0
ok    1.e4 c6 2.d4 d5 3.e5 Bf5 4.Bd3 Bxd3 5.Qxd3 e6  best=e7e6  loss=0
ok    1.e4 c6 2.d4 d5 3.exd5 cxd5  best=c6d5  loss=0
ok    1.e4 c6 2.d4 d5 3.exd5 cxd5 4.Bd3 Nc6  best=b8c6  loss=0
ok    1.e4 c6 2.d4 d5 3.Nc3 dxe4  best=d5e4  loss=0
ok    1.e4 c6 2.d4 d5 3.Nc3 dxe4 4.Nxe4 Bf5  best=g8f6  loss=11
ok    1.e4 c6 2.d4 d5 3.Nc3 dxe4 4.Nxe4 Bf5 5.Ng3 Bg6  best=f5g6  loss=0
ok    1.e4 c6 2.Nf3 d5  best=d7d5  loss=0
ok    1.e4 c6 2.Nc3 d5  best=d7d5  loss=0
ok    1.e4 c6 2.Nc3 d5 3.Nf3 Bg4  best=d5e4  loss=4
ok    1.e4 c6 2.Bc4 d5  best=d7d5  loss=0
# src/openings/data/slav.json (slav)
ok    1.d4 d5  best=g8f6  loss=4
ok    1.d4 d5 2.c4 c6  best=e7e6  loss=2
ok    1.d4 d5 2.c4 c6 3.Nf3 Nf6  best=g8f6  loss=0
ok    1.d4 d5 2.c4 c6 3.Nf3 Nf6 4.Nc3 dxc4  best=d5c4  loss=0
ok    1.d4 d5 2.c4 c6 3.Nf3 Nf6 4.Nc3 dxc4 5.a4 Bf5  best=c8f5  loss=0
ok    1.d4 d5 2.c4 c6 3.Nf3 Nf6 4.Nc3 dxc4 5.a4 Bf5 6.e3 e6  best=f5g6  loss=2
ok    1.d4 d5 2.c4 c6 3.Nf3 Nf6 4.Nc3 dxc4 5.e3 b5  best=b7b5  loss=0
ok    1.d4 d5 2.c4 c6 3.Nf3 Nf6 4.Nc3 dxc4 5.e4 b5  best=b7b5  loss=0
ok    1.d4 d5 2.c4 c6 3.Nf3 Nf6 4.e3 Bf5  best=c8f5  loss=0
ok    1.d4 d5 2.c4 c6 3.Nc3 Nf6  best=g8f6  loss=0
ok    1.d4 d5 2.c4 c6 3.cxd5 cxd5  best=c6d5  loss=0
ok    1.d4 d5 2.c4 c6 3.cxd5 cxd5 4.Nc3 Nf6  best=e7e6  loss=7
ok    1.d4 d5 2.Bf4 Nf6  best=c7c5  loss=2
ok    1.d4 d5 2.Bf4 Nf6 3.e3 Bf5  best=c7c5  loss=0
ok    1.d4 d5 2.Nf3 Nf6  best=e7e6  loss=2

Checked 70 moves, 0 failing (loss >= 150).
```

## Open Game: early queen attacks

Date: 2026-11-28
Command: `node scripts/check-openings-engine.mjs src/openings/data/e5.json`
Engine: bundled Stockfish 19 lite-single, run under Node.js, depth 14, 3 lines.
Rule: a taught move fails when it loses 150 centipawns or more against the engine's best.

Result: 20 moves checked, 0 failing. The e5 tree gained the early queen attacks: 2.Qh5 Nc6 3.Bc4 g6 4.Qf3 Nf6 5.Ne2 Bg7, a reply to 2.Bc4 (2...Nf6 3.Qf3 Nc6 4.Ne2 Bc5) and 2.Qf3 Nf6 3.Bc4 Nc6. Largest loss among the added moves: 17 (3...Nc6 after 3.Qf3, and 4...Bc5; the engine prefers ...c6 and ...Na5). The older e5 moves are unchanged.

```
# src/openings/data/e5.json (e5)
ok    1.e4 e5  best=e7e5  loss=0
ok    1.e4 e5 2.Nf3 Nc6  best=b8c6  loss=0
ok    1.e4 e5 2.Nf3 Nc6 3.Bc4 Bc5  best=g8f6  loss=5
ok    1.e4 e5 2.Nf3 Nc6 3.Bc4 Bc5 4.c3 Nf6  best=g8f6  loss=0
ok    1.e4 e5 2.Nf3 Nc6 3.Bc4 Bc5 4.O-O Nf6  best=g8f6  loss=0
ok    1.e4 e5 2.Nf3 Nc6 3.Bc4 Bc5 4.d3 Nf6  best=g8f6  loss=0
ok    1.e4 e5 2.Nf3 Nc6 3.Bb5 a6  best=a7a6  loss=0
ok    1.e4 e5 2.Nf3 Nc6 3.Bb5 a6 4.Ba4 Nf6  best=g8f6  loss=0
ok    1.e4 e5 2.Nf3 Nc6 3.Bb5 a6 4.Bxc6 dxc6  best=d7c6  loss=0
ok    1.e4 e5 2.Nf3 Nc6 3.d4 exd4  best=e5d4  loss=0
ok    1.e4 e5 2.Nf3 Nc6 3.d4 exd4 4.Nxd4 Nf6  best=g8f6  loss=0
ok    1.e4 e5 2.Bc4 Nf6  best=g8f6  loss=0
ok    1.e4 e5 2.Bc4 Nf6 3.Qf3 Nc6  best=c7c6  loss=17
ok    1.e4 e5 2.Bc4 Nf6 3.Qf3 Nc6 4.Ne2 Bc5  best=c6a5  loss=17
ok    1.e4 e5 2.Qh5 Nc6  best=b8c6  loss=0
ok    1.e4 e5 2.Qh5 Nc6 3.Bc4 g6  best=g7g6  loss=0
ok    1.e4 e5 2.Qh5 Nc6 3.Bc4 g6 4.Qf3 Nf6  best=g8f6  loss=0
ok    1.e4 e5 2.Qh5 Nc6 3.Bc4 g6 4.Qf3 Nf6 5.Ne2 Bg7  best=f8g7  loss=0
ok    1.e4 e5 2.Qf3 Nf6  best=g8f6  loss=0
ok    1.e4 e5 2.Qf3 Nf6 3.Bc4 Nc6  best=c7c6  loss=17

Checked 20 moves, 0 failing (loss >= 150).
```

### Addendum: early queen attacks, after review

Date: 2026-11-28
Command: `node scripts/check-openings-engine.mjs src/openings/data/e5.json`

Result: 21 moves checked, 0 failing. Added 5.g4 Nd4 after 2.Qh5 Nc6 3.Bc4 g6 4.Qf3 Nf6: loss 20 (the engine prefers ...d5; 5...Nxg4 would allow 6.Qxf7#). Only text changed elsewhere, so the other losses are as above.

```
# src/openings/data/e5.json (e5)
ok    1.e4 e5  best=e7e5  loss=0
ok    1.e4 e5 2.Nf3 Nc6  best=b8c6  loss=0
ok    1.e4 e5 2.Nf3 Nc6 3.Bc4 Bc5  best=g8f6  loss=5
ok    1.e4 e5 2.Nf3 Nc6 3.Bc4 Bc5 4.c3 Nf6  best=g8f6  loss=0
ok    1.e4 e5 2.Nf3 Nc6 3.Bc4 Bc5 4.O-O Nf6  best=g8f6  loss=0
ok    1.e4 e5 2.Nf3 Nc6 3.Bc4 Bc5 4.d3 Nf6  best=g8f6  loss=0
ok    1.e4 e5 2.Nf3 Nc6 3.Bb5 a6  best=a7a6  loss=0
ok    1.e4 e5 2.Nf3 Nc6 3.Bb5 a6 4.Ba4 Nf6  best=g8f6  loss=0
ok    1.e4 e5 2.Nf3 Nc6 3.Bb5 a6 4.Bxc6 dxc6  best=d7c6  loss=0
ok    1.e4 e5 2.Nf3 Nc6 3.d4 exd4  best=e5d4  loss=0
ok    1.e4 e5 2.Nf3 Nc6 3.d4 exd4 4.Nxd4 Nf6  best=g8f6  loss=0
ok    1.e4 e5 2.Bc4 Nf6  best=g8f6  loss=0
ok    1.e4 e5 2.Bc4 Nf6 3.Qf3 Nc6  best=c7c6  loss=17
ok    1.e4 e5 2.Bc4 Nf6 3.Qf3 Nc6 4.Ne2 Bc5  best=c6a5  loss=17
ok    1.e4 e5 2.Qh5 Nc6  best=b8c6  loss=0
ok    1.e4 e5 2.Qh5 Nc6 3.Bc4 g6  best=g7g6  loss=0
ok    1.e4 e5 2.Qh5 Nc6 3.Bc4 g6 4.Qf3 Nf6  best=g8f6  loss=0
ok    1.e4 e5 2.Qh5 Nc6 3.Bc4 g6 4.Qf3 Nf6 5.Ne2 Bg7  best=f8g7  loss=0
ok    1.e4 e5 2.Qh5 Nc6 3.Bc4 g6 4.Qf3 Nf6 5.g4 Nd4  best=d7d5  loss=20
ok    1.e4 e5 2.Qf3 Nf6  best=g8f6  loss=0
ok    1.e4 e5 2.Qf3 Nf6 3.Bc4 Nc6  best=c7c6  loss=17

Checked 21 moves, 0 failing (loss >= 150).
```
