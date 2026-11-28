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
