import { tr } from '../i18n'
export interface OpeningLine { name: string; moves: string; idea: string; critical?: boolean }
export interface Opening {
  id: string; name: string; side: 'w' | 'b'; puzzleTag: string
  family: 'e4' | 'd4' | 'flank' | 'vs-e4' | 'vs-d4'
  /** 0..10, used to match a repertoire to a player */
  sharp: number; theory: number
  summary: string; lines: OpeningLine[]
  plans: string[]; structures: { name: string; text: string }[]; ideas: string[]; tactics: string[]; transpositions: string[]
  mistakes: { moves: string; text: string }[] // the last move is the mistake
}

export const OPENINGS: Opening[] = [
  {
    id: 'italian', name: tr`Italian Game`, side: 'w', family: 'e4', sharp: 5, theory: 4, puzzleTag: 'Italian_Game',
    summary: tr`White develops fast, aims the bishop at f7 and chooses between a slow build-up with c3 and d3 or an open fight with d4.`,
    lines: [
      { name: tr`Giuoco Pianissimo`, moves: 'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 d6 O-O O-O Re1 a6 a4 Ba7 h3 h6 Nbd2 Re8', idea: tr`Keep the tension, bring the knight b1-d2-f1-g3 and only then play d4.` },
      { name: tr`Centre attack`, moves: 'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d4 exd4 cxd4 Bb4+ Bd2 Bxd2+ Nbxd2 d5 exd5 Nxd5 Qb3 Nce7 O-O O-O', idea: tr`White accepts an isolated d-pawn for open lines and quick development.` },
      { name: tr`Two Knights, Ng5`, moves: 'e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Na5 Bb5+ c6 dxc6 bxc6 Bd3 Nd5 Nf3 Bd6 O-O', idea: tr`White wins a pawn; Black gets time and the centre. Know exactly where your bishop belongs.`, critical: true },
      { name: tr`Two Knights, d3`, moves: 'e4 e5 Nf3 Nc6 Bc4 Nf6 d3 Be7 O-O O-O Re1 d6 c3 Na5 Bb5 a6 Ba4 b5 Bc2 c5 Nbd2', idea: tr`A quiet Spanish-like structure in which White keeps the light-squared bishop.` },
    ],
    plans: [tr`Reroute the b1-knight to f1 and g3 or e3.`, tr`Prepare d3-d4 when it opens the game for your better placed pieces.`, tr`Use a4 to gain queenside space and give the bishop a retreat on a2.`],
    structures: [{ name: tr`Closed centre, pawns on d3 and e4`, text: tr`Nobody has committed. The side that gets d4 or ...d5 in at the right moment takes the initiative.` }, { name: tr`Isolated d-pawn`, text: tr`After cxd4 and ...d5 White has activity and open files; Black blockades d5 and trades pieces.` }],
    ideas: [tr`The f7 square is defended only by the king.`, tr`Keep your light-squared bishop: c3 gives it a home on c2.`, tr`Do not open the centre before castling.`],
    tactics: [tr`Bxf7+ followed by Ng5+`, tr`Qb3 hitting b7 and f7`, tr`Pins on f6 and f3`],
    transpositions: [tr`With d3 and Bb5 the game can enter quiet Ruy Lopez structures.`, tr`The Bishop’s Opening (2. Bc4) often transposes and avoids the Petroff.`],
    mistakes: [
      { moves: 'e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Nxd5', text: tr`Recapturing allows 6. d4 or the Fried Liver sacrifice 6. Nxf7, and the black king is dragged into the centre. Use ...Na5 instead.` },
      { moves: 'e4 e5 Nf3 Nc6 Bc4 Nd4 Nxe5', text: tr`The pawn is bait: 4... Qg5 attacks e5 and g2 together. Simply castle, play c3 or take on d4.` },
      { moves: 'e4 e5 Nf3 Nc6 Bc4 d6 Nc3 Bg4 h3 Bh5', text: tr`Legal’s idea: 6. Nxe5 and if 6... Bxd1 then 7. Bxf7+ Ke7 8. Nd5 is mate. After 6... Nxe5 7. Qxh5 White is simply a pawn up. Take on f3 instead.` },
    ],
  },
  {
    id: 'ruy', name: tr`Ruy Lopez`, side: 'w', family: 'e4', sharp: 5, theory: 9, puzzleTag: 'Ruy_Lopez',
    summary: tr`White puts lasting pressure on the defender of e5 and builds a large centre with c3 and d4.`,
    lines: [
      { name: tr`Closed, Chigorin`, moves: 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O h3 Na5 Bc2 c5 d4 Qc7 Nbd2', idea: tr`The classic battle: White keeps the centre fluid, Black gains space on the queenside.` },
      { name: tr`Berlin endgame`, moves: 'e4 e5 Nf3 Nc6 Bb5 Nf6 O-O Nxe4 d4 Nd6 Bxc6 dxc6 dxe5 Nf5 Qxd8+ Kxd8 Nc3', idea: tr`White has a healthy kingside majority; Black has the bishop pair and no weaknesses.`, critical: true },
      { name: tr`Marshall Attack`, moves: 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 O-O c3 d5 exd5 Nxd5 Nxe5 Nxe5 Rxe5 c6 d4 Bd6 Re1 Qh4 g3 Qh3', idea: tr`Black gives a pawn for a lasting kingside attack. White can avoid it with 8. a4 or 8. h3.`, critical: true },
      { name: tr`Exchange`, moves: 'e4 e5 Nf3 Nc6 Bb5 a6 Bxc6 dxc6 O-O f6 d4 exd4 Nxd4 c5 Nb3 Qxd1 Rxd1', idea: tr`Most pure pawn endings favour White, so trade pieces. Black relies on the bishops.` },
      { name: tr`Open`, moves: 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Nxe4 d4 b5 Bb3 d5 dxe5 Be6 c3 Bc5 Nbd2 O-O Bc2', idea: tr`Piece activity for Black; pressure on d5 and the e5 spearhead for White.` },
    ],
    plans: [tr`Build c3 and d4, then send the b1-knight through d2 and f1 to g3 or e3.`, tr`Use a4 to soften the b5 pawn.`, tr`Close with d5 when Black’s a5-knight is far from play.`],
    structures: [{ name: tr`Spanish centre`, text: tr`White pawns on e4 and d4 against e5 and d6. Keeping the tension usually favours White.` }, { name: tr`Exchange structure`, text: tr`White has a working four against three on the kingside; Black’s doubled c-pawns cannot make a passed pawn easily.` }],
    ideas: [tr`Bxc6 does not win e5 at once because of ...Qd4.`, tr`h3 stops the annoying ...Bg4 before d4.`, tr`The Spanish bishop on c2 is quiet but points at h7.`],
    tactics: [tr`Noah’s Ark: pawns trap the b3-bishop`, tr`Pins along the e-file`, tr`Nd5 after the f6-knight leaves`],
    transpositions: [tr`Quiet d3 lines resemble the Italian.`, tr`The delayed Exchange on move 6 avoids the main closed systems.`],
    mistakes: [
      { moves: 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 d6 d4 b5 Bb3 Nxd4 Nxd4 exd4 Qxd4', text: tr`The Noah’s Ark Trap: 8... c5 and 9... c4 win the bishop. Play 8. Bd5 or 8. c3.` },
      { moves: 'e4 e5 Nf3 Nc6 Bb5 a6 Bxc6 dxc6 Nxe5', text: tr`5... Qd4 regains the pawn, and Black keeps the bishop pair for nothing. Castle first.` },
    ],
  },
  {
    id: 'qg', name: tr`Queen’s Gambit`, side: 'w', family: 'd4', sharp: 4, theory: 6, puzzleTag: 'Queens_Gambit',
    summary: tr`White offers the c-pawn to pull Black away from the centre. It is a positional offer, not a real sacrifice.`,
    lines: [
      { name: tr`Declined, Exchange`, moves: 'd4 d5 c4 e6 Nc3 Nf6 cxd5 exd5 Bg5 c6 e3 Be7 Bd3 O-O Qc2 Nbd7 Nge2 Re8 O-O Nf8', idea: tr`Choose between the minority attack with b4-b5 and a centre push with f3 and e4.` },
      { name: tr`Accepted, main`, moves: 'd4 d5 c4 dxc4 Nf3 Nf6 e3 e6 Bxc4 c5 O-O a6 Bb3 Nc6 Nc3 b5', idea: tr`White regains the pawn with easy development and may take on an isolated d-pawn.` },
      { name: tr`Against the Slav`, moves: 'd4 d5 c4 c6 Nf3 Nf6 Nc3 dxc4 a4 Bf5 e3 e6 Bxc4 Bb4 O-O O-O Qe2', idea: tr`White prepares e4; Black controls e4 with the bishop and by pinning the knight’s attention.`, critical: true },
      { name: tr`Declined, Bf4`, moves: 'd4 d5 c4 e6 Nc3 Nf6 Nf3 Be7 Bf4 O-O e3 c5 dxc5 Bxc5 Qc2 Nc6 a3 Qa5', idea: tr`The bishop leaves before e3, and White can even castle long.`, critical: true },
    ],
    plans: [tr`Minority attack: Rb1, b4, b5 to create a weak pawn on c6.`, tr`Centre plan: f3, Nge2 and e4.`, tr`Use the c-file once the pawns on c4 and d5 are traded.`],
    structures: [{ name: tr`Carlsbad`, text: tr`White pawns d4 and e3, black pawns c6 and d5. White attacks on the queenside, Black on the kingside through e4.` }, { name: tr`Isolated queen pawn`, text: tr`Active pieces and the d5 break against a lasting endgame weakness.` }],
    ideas: [tr`After ...dxc4 do not hurry: e3 or e4 regains the pawn.`, tr`The c1-bishop should come out before e3 when possible.`, tr`Trades help the side playing against the isolated pawn.`],
    tactics: [tr`Qa4+ picking up loose pieces`, tr`Bxh7+ when the f6-knight is gone`, tr`Pins on the c-file`],
    transpositions: [tr`1. Nf3 and 1. c4 reach the same positions and avoid some defences.`, tr`g3 turns many lines into a Catalan.`],
    mistakes: [
      { moves: 'd4 d5 c4 dxc4 e3 b5 a4 c6 axb5 cxb5', text: tr`Holding the pawn loses material: 6. Qf3 hits the a8-rook.` },
      { moves: 'd4 d5 c4 e6 Nc3 Nf6 Bg5 Nbd7 cxd5 exd5 Nxd5', text: tr`The Elephant Trap: 6... Nxd5 7. Bxd8 Bb4+ and Black comes out a piece ahead.` },
      { moves: 'd4 d5 c4 e5 dxe5 d4 e3 Bb4+ Bd2 dxe3 Bxb4', text: tr`The Lasker Trap in the Albin: 6... exf2+ 7. Ke2 fxg1=N+ wins. Play 6. fxe3.` },
    ],
  },
  {
    id: 'english', name: tr`English Opening`, side: 'w', family: 'flank', sharp: 3, theory: 5, puzzleTag: 'English_Opening',
    summary: tr`White fights for d5 from the side and keeps the central pawns flexible.`,
    lines: [
      { name: tr`Four Knights, g3`, moves: 'c4 e5 Nc3 Nf6 Nf3 Nc6 g3 d5 cxd5 Nxd5 Bg2 Nb6 O-O Be7 d3 O-O a3 Be6 b4', idea: tr`A Sicilian Dragon with an extra move for White: queenside play and pressure on the long diagonal.` },
      { name: tr`Symmetrical`, moves: 'c4 c5 Nc3 Nc6 g3 g6 Bg2 Bg7 Nf3 Nf6 O-O O-O d4 cxd4 Nxd4 Nxd4 Qxd4 d6', idea: tr`White uses a small space edge and the d5 square.` },
      { name: tr`Reversed Sicilian, Bb4`, moves: 'c4 e5 Nc3 Nf6 g3 Bb4 Bg2 O-O e4 Bxc3 bxc3 c6 Nf3', idea: tr`White accepts doubled pawns for the bishops and the centre.`, critical: true },
      { name: tr`Botvinnik set-up`, moves: 'c4 e5 Nc3 Nc6 g3 g6 Bg2 Bg7 e4 d6 Nge2 Nge7 d3 O-O O-O Be6 Nd5', idea: tr`Full control of d5; choose later between f4 and b4.` },
    ],
    plans: [tr`Rb1 and b4-b5 to gain queenside space.`, tr`Occupy d5 with a knight when Black cannot chase it away.`, tr`Open the centre with d4 only after development.`],
    structures: [{ name: tr`Reversed Sicilian`, text: tr`You play a Sicilian with an extra tempo: the half-open c-file is yours.` }, { name: tr`Botvinnik triangle`, text: tr`Pawns on c4, d3 and e4 rule d5 but give up d4.` }],
    ideas: [tr`The g2-bishop is the heart of the opening.`, tr`Move order matters: decide which d4 openings you allow.`, tr`A knight on d5 invites exchanges that give you the c-file.`],
    tactics: [tr`Discovered attacks on the long diagonal`, tr`Qa4+ and Nxe5 ideas`, tr`b5 driving away the defender of e5 or d4`],
    transpositions: [tr`d4 leads to the Queen’s Gambit, Catalan or King’s Indian.`, tr`Against ...e6 and ...d5 choose between Réti and Catalan.`],
    mistakes: [
      { moves: 'c4 e5 Nc3 Nc6 g3 f5 Bg2 Nf6 d3 Bb4 Bd2 O-O e3 d6 Nge2 a6 Nd5 Bxd2+ Qxd2 Nxd5 cxd5 Ne7 f4 exf4 Nxf4 g5', text: tr`Chasing the knight only loosens Black’s own king: White retreats to e2 and opens the kingside with h4. 13... Ng6 keeps everything together.` },
      { moves: 'c4 c5 Nf3 Nf6 d4 cxd4 Nxd4 e5 Nf5', text: tr`The knight looks active, but 5... d5 follows at once and Black has the better development. 5. Nb5 is the main move.` },
    ],
  },
  {
    id: 'reti', name: tr`Réti Opening`, side: 'w', family: 'flank', sharp: 3, theory: 4, puzzleTag: 'Reti_Opening',
    summary: tr`White controls the centre with pieces first and attacks d5 with c4.`,
    lines: [
      { name: tr`Classical Réti`, moves: 'Nf3 d5 c4 e6 g3 Nf6 Bg2 Be7 O-O O-O b3 c5 Bb2 Nc6 e3 b6', idea: tr`Double fianchetto; the central pawns wait until Black commits.` },
      { name: tr`Against the Slav set-up`, moves: 'Nf3 d5 c4 c6 b3 Nf6 g3 Bf5 Bg2 e6 O-O Nbd7 Bb2 Be7 d3 O-O Nbd2 h6', idea: tr`White prepares e4 or cxd5 with play on the c-file.` },
      { name: tr`Accepted`, moves: 'Nf3 d5 c4 dxc4 e3 Nf6 Bxc4 e6 O-O c5 b3 a6 Bb2 b5 Be2', idea: tr`White keeps the d-pawn back and gets harmonious pieces.` },
      { name: tr`Advance`, moves: 'Nf3 d5 c4 d4 b4 f6 e3 e5 c5 a5 Bb5+ c6 Bc4', idea: tr`Attack the chain from the side; the c4-bishop takes over the g8 diagonal.`, critical: true },
    ],
    plans: [tr`Pressure on d5 from c4 and g2.`, tr`Meet ...d4 with b4 or e3 to undermine it.`, tr`Use Rc1 and sometimes Qa1 to add weight on the long diagonal.`],
    structures: [{ name: tr`Reversed Hedgehog`, text: tr`A compact pawn set-up that waits for the break d4 or e4.` }, { name: tr`Reversed Benoni`, text: tr`After ...d4 White plays a Benoni with an extra move.` }],
    ideas: [tr`Flexibility is the point: do not give Black a target early.`, tr`Avoid drifting: pick a pawn break by move 12.`, tr`Trade on d5 when ...exd5 shuts in the c8-bishop.`],
    tactics: [tr`Qa4+ regaining c4`, tr`Discovered attacks by the b2 and g2 bishops`, tr`Ne5 exploiting a pinned c6-knight`],
    transpositions: [tr`d4 gives a Catalan or Queen’s Gambit.`, tr`With d3 and e4 you reach the King’s Indian Attack.`],
    mistakes: [{ moves: 'Nf3 d5 c4 d4 e3 c5 exd4 cxd4 d3 Nc6 Nxd4', text: tr`White drops a knight for a pawn: 6... Qxd4. The d4-pawn is protected twice.` }],
  },
  {
    id: 'catalan', name: tr`Catalan`, side: 'w', family: 'd4', sharp: 4, theory: 7, puzzleTag: 'Catalan_Opening',
    summary: tr`Queen’s Gambit with a kingside fianchetto: long-lasting pressure on the diagonal from g2 to b7.`,
    lines: [
      { name: tr`Open, main`, moves: 'd4 Nf6 c4 e6 g3 d5 Nf3 Be7 Bg2 O-O O-O dxc4 Qc2 a6 Qxc4 b5 Qc2 Bb7 Bd2', idea: tr`White slows ...c5 and keeps the c-file under pressure.`, critical: true },
      { name: tr`Closed`, moves: 'd4 Nf6 c4 e6 g3 d5 Nf3 Be7 Bg2 O-O O-O c6 Qc2 Nbd7 Nbd2 b6 e4 Bb7 b3 Rc8', idea: tr`White gains space with e4; Black waits for ...c5 or ...dxe4.` },
      { name: tr`Bb4+ line`, moves: 'd4 Nf6 c4 e6 g3 d5 Nf3 Bb4+ Bd2 Be7 Bg2 O-O O-O c6 Qc2 Nbd7 Rd1', idea: tr`The d2-bishop is slightly misplaced, which is what Black wanted.` },
      { name: tr`Gambit, ...dxc4 and ...a6`, moves: 'd4 Nf6 c4 e6 g3 d5 Bg2 dxc4 Nf3 a6 O-O Nc6 e3 Bd7 Nc3 Rb8', idea: tr`Black holds the pawn; White answers with space, a4 and e4.`, critical: true },
    ],
    plans: [tr`Prevent or punish the freeing break ...c5.`, tr`Regain c4 without hurry and use the open c-file.`, tr`Gain space with e4 in the closed lines.`],
    structures: [{ name: tr`Open Catalan`, text: tr`No pawn on c4 or d5: b7 and c7 become targets on the diagonal and the file.` }, { name: tr`Closed Catalan`, text: tr`Black’s wall on c6, d5, e6 is solid but passive. The break e4 decides the game.` }],
    ideas: [tr`The g2-bishop is worth more than a pawn in many lines.`, tr`Trade queens happily: the pressure remains.`, tr`The backward c7-pawn is the long-term target.`],
    tactics: [tr`Ne5 and Ng5 opening the g2-bishop`, tr`Double attacks by the queen on a4 or c4`, tr`d5 breakthroughs when Black is undeveloped`],
    transpositions: [tr`Reached from 1. Nf3, 1. c4 or the Queen’s Gambit.`, tr`Against ...Bb4+ it can become a Bogo-Indian.`],
    mistakes: [
      { moves: 'd4 Nf6 c4 e6 g3 d5 Bg2 Be7 Nf3 O-O O-O dxc4 Qc2 b5', text: tr`Black opens the long diagonal: after 8. a4 c6 9. axb5 cxb5 10. Ng5 White threatens both mate on h7 and the rook on a8.` },
    ],
  },
  {
    id: 'kia', name: tr`King’s Indian Attack`, side: 'w', family: 'flank', sharp: 4, theory: 2, puzzleTag: 'Kings_Indian_Attack',
    summary: tr`One set-up against almost everything: Nf3, g3, Bg2, castle, d3, Nbd2 and e4.`,
    lines: [
      { name: tr`Against the French`, moves: 'e4 e6 d3 d5 Nd2 Nf6 Ngf3 Be7 g3 O-O Bg2 c5 O-O Nc6 Re1 b5 e5 Nd7 Nf1 a5 h4', idea: tr`White locks the centre with e5 and attacks the king with h4-h5 and Nf1-h2-g4.`, critical: true },
      { name: tr`Against ...Bg4`, moves: 'Nf3 d5 g3 Nf6 Bg2 c6 O-O Bg4 d3 Nbd7 Nbd2 e5 e4 Be7 h3 Bh5 Qe1', idea: tr`White steps out of the pin and prepares Nh4-f5.` },
      { name: tr`Against the Sicilian ...e6`, moves: 'e4 c5 Nf3 e6 d3 Nc6 g3 g6 Bg2 Bg7 O-O Nge7 Re1 d6 c3 O-O d4', idea: tr`With Black’s bishop on g7, the centre break d4 is better than a direct attack.` },
      { name: tr`Against ...Bf5`, moves: 'Nf3 d5 g3 Nf6 Bg2 Bf5 O-O e6 d3 h6 Nbd2 Be7 Qe1 O-O e4 Bh7 Qe2', idea: tr`e4 gains time on the bishop; Ne5 and f4 can follow.` },
    ],
    plans: [tr`Play e4-e5 and attack the kingside with h4, Nf1-h2-g4 and Bf4.`, tr`If the centre opens instead, use the e-file and c3 with d4.`, tr`Keep a4 ready to slow Black’s queenside.`],
    structures: [{ name: tr`e5 wedge`, text: tr`The pawn on e5 takes f6 from Black and gives you the kingside; Black owns the queenside.` }, { name: tr`Ruy Lopez type centre`, text: tr`With ...e5 from Black the game is slower: c3, Re1 and d4.` }],
    ideas: [tr`Learn plans more than moves.`, tr`Do not play the set-up blindly: e5 works best against ...e6.`, tr`Every queenside tempo you save is a kingside tempo.`],
    tactics: [tr`Nxd5 and Bxd5 sacrifices when e6 is overloaded`, tr`Bxh6 and Qh5 attacks`, tr`Ng5 and Qh5 doubling on h7`],
    transpositions: [tr`From 1. e4 against the French and Sicilian, or from 1. Nf3.`, tr`It can turn into a Réti when you choose c4.`],
    mistakes: [{ moves: 'Nf3 d5 g3 c5 Bg2 Nc6 O-O e5 d3 Nf6 e4 dxe4 dxe4 Qxd1 Rxd1 Nxe4', text: tr`Black grabs a pawn while behind in development: 9. Nxe5 regains it at once and opens the g2-bishop.` }],
  },
  {
    id: 'sicilian', name: tr`Sicilian Defense`, side: 'b', family: 'vs-e4', sharp: 9, theory: 9, puzzleTag: 'Sicilian_Defense',
    summary: tr`Black trades a wing pawn for a centre pawn and plays for a win from move one.`,
    lines: [
      { name: tr`Najdorf, English Attack`, moves: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be3 e5 Nb3 Be6 f3 Be7 Qd2 O-O O-O-O Nbd7 g4 b5', idea: tr`Opposite castling: whoever arrives first wins.`, critical: true },
      { name: tr`Najdorf, Bg5`, moves: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Bg5 e6 f4 Be7 Qf3 Qc7 O-O-O Nbd7 g4 b5', idea: tr`The sharpest classical line. Know it well or avoid it.`, critical: true },
      { name: tr`Classical Scheveningen`, moves: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be2 e6 O-O Be7 f4 O-O Be3 Qc7 a4 Nc6', idea: tr`A small flexible centre that absorbs pressure and strikes back with ...e5 or ...d5.` },
      { name: tr`Against Bb5+`, moves: 'e4 c5 Nf3 d6 Bb5+ Bd7 Bxd7+ Qxd7 O-O Nc6 c3 Nf6 Re1 e6 d4 cxd4 cxd4 d5', idea: tr`Equalise in the centre with ...d5 at the right moment.` },
      { name: tr`Against the Alapin`, moves: 'e4 c5 c3 Nf6 e5 Nd5 d4 cxd4 Nf3 Nc6 cxd4 d6 Bc4 Nb6 Bb5 dxe5 Nxe5 Bd7', idea: tr`Hit the centre at once; Black has no weaknesses.` },
    ],
    plans: [tr`Use the half-open c-file with ...Rc8 and ...b5-b4.`, tr`Aim for the freeing break ...d5.`, tr`The exchange sacrifice ...Rxc3 ruins White’s structure and centre.`],
    structures: [{ name: tr`Najdorf with ...e5`, text: tr`The d5 square is weak, but Black gains time and space. Contest d5 with ...Be6 and ...Nbd7-b6.` }, { name: tr`Scheveningen`, text: tr`Pawns on d6 and e6 control the central squares; watch for e5 and f5 breaks.` }],
    ideas: [tr`Development counts more than a pawn in open Sicilians.`, tr`In equal endgames Black’s extra centre pawn is an asset.`, tr`Do not attack on the wing before the centre is stable.`],
    tactics: [tr`Nd5 and Bxb5 sacrifices by White`, tr`...Rxc3 exchange sacrifice`, tr`...Qb6 hitting b2 and d4`],
    transpositions: [tr`...e6, ...Nc6 and ...a6 move orders overlap.`, tr`Dragon set-ups can arise from 2... Nc6 and 2... g6.`],
    mistakes: [
      { moves: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6 Be3 Ng4', text: tr`7. Bb5+ wins material: 7... Bd7 8. Qxg4, or 7... Nc6 8. Nxc6 bxc6 9. Bxc6+.` },
      { moves: 'e4 c5 d4 cxd4 c3 dxc3 Nxc3 Nc6 Nf3 d6 Bc4 Nf6 e5 dxe5', text: tr`In the Smith-Morra, 8. Qxd8+ is awkward: 8... Nxd8 9. Nb5 or 8... Kxd8 9. Ng5 gives White a dangerous initiative. Choose ...e6 and ...a6 earlier.` },
    ],
  },
  {
    id: 'french', name: tr`French Defense`, side: 'b', family: 'vs-e4', sharp: 5, theory: 6, puzzleTag: 'French_Defense',
    summary: tr`A solid wall on e6 and d5, followed by counterplay against White’s centre with ...c5 and ...f6.`,
    lines: [
      { name: tr`Winawer`, moves: 'e4 e6 d4 d5 Nc3 Bb4 e5 c5 a3 Bxc3+ bxc3 Ne7 Qg4 Qc7 Qxg7 Rg8 Qxh7 cxd4 Ne2 Nbc6', idea: tr`White grabs the kingside, Black takes the centre.`, critical: true },
      { name: tr`Classical`, moves: 'e4 e6 d4 d5 Nc3 Nf6 e5 Nfd7 f4 c5 Nf3 Nc6 Be3 cxd4 Nxd4 Bc5 Qd2 O-O', idea: tr`Pressure on d4 and an eventual ...f6.` },
      { name: tr`Advance`, moves: 'e4 e6 d4 d5 e5 c5 c3 Nc6 Nf3 Qb6 a3 Nh6 b4 cxd4 cxd4 Nf5 Bb2', idea: tr`All pieces look at d4. Trade the bad bishop when you can.` },
      { name: tr`Tarrasch`, moves: 'e4 e6 d4 d5 Nd2 c5 exd5 Qxd5 Ngf3 cxd4 Bc4 Qd6 O-O Nf6 Nb3 Nc6 Nbxd4 Nxd4 Nxd4 a6', idea: tr`Open play without weaknesses for Black.` },
      { name: tr`Exchange`, moves: 'e4 e6 d4 d5 exd5 exd5 Nf3 Nf6 Bd3 Bd6 O-O O-O Bg5 Bg4 Nbd2 Nbd7 c3 c6', idea: tr`Symmetrical. To play for a win, castle long or place the knight on e7.` },
    ],
    plans: [tr`Break with ...c5 at d4, then ...f6 at e5.`, tr`Solve the c8-bishop with ...b6 and ...Ba6 or ...Bd7-b5.`, tr`Use the c-file after ...cxd4.`],
    structures: [{ name: tr`French chain`, text: tr`White pawns d4 and e5 against d5 and e6. Attack the base with ...c5 and the head with ...f6.` }, { name: tr`Winawer`, text: tr`White has doubled c-pawns and both bishops; keep the position closed.` }],
    ideas: [tr`The c8-bishop is the problem piece.`, tr`A knight on f5 presses d4 and slows kingside play.`, tr`Castle only when the h7 attack is under control.`],
    tactics: [tr`Bxh7+ Greek gift by White`, tr`...Qb6 winning b2 or d4`, '...Nxe5 and ...f6 breakthroughs'],
    transpositions: [tr`1. d4 e6 2. e4 also reaches it.`, tr`An isolated queen pawn can arise from the Tarrasch.`],
    mistakes: [
      { moves: 'e4 e6 d4 d5 e5 c5 c3 Nc6 Nf3 Qb6 Bd3 cxd4 cxd4 Nxd4', text: tr`8. Nxd4 Qxd4 9. Bb5+ wins the queen. First play ...Bd7.` },
      { moves: 'e4 e6 d4 d5 Nc3 Nf6 Bg5 Be7 e5 Nfd7 h4 Bxg5 hxg5 Qxg5 Nh3 Qe7 Nf4 O-O', text: tr`Castling into the open h-file is suicidal: Qg4 or Qh5 follows with a decisive attack.` },
    ],
  },
  {
    id: 'carokann', name: 'Caro-Kann', side: 'b', family: 'vs-e4', sharp: 3, theory: 5, puzzleTag: 'Caro-Kann_Defense',
    summary: tr`Black supports ...d5 with the c-pawn and develops the light-squared bishop before closing the chain.`,
    lines: [
      { name: tr`Classical`, moves: 'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng3 Bg6 h4 h6 Nf3 Nd7 h5 Bh7 Bd3 Bxd3 Qxd3 e6', idea: tr`Solid structure. Prepare ...c5 and trade pieces.` },
      { name: tr`Advance, short`, moves: 'e4 c6 d4 d5 e5 Bf5 Nf3 e6 Be2 c5 Be3 cxd4 Nxd4 Ne7 O-O Nbc6', idea: tr`Strike with ...c5 even though it costs a tempo.`, critical: true },
      { name: tr`Advance, h4`, moves: 'e4 c6 d4 d5 e5 Bf5 h4 h5 c4 e6 Nc3 Ne7 Nge2 Nd7 Ng3 Bg6', idea: tr`Stop g4 and h5 ideas; then pressure d4.`, critical: true },
      { name: tr`Exchange, Panov`, moves: 'e4 c6 d4 d5 exd5 cxd5 c4 Nf6 Nc3 e6 Nf3 Bb4 cxd5 Nxd5 Bd2 Nc6 Bd3 Be7 O-O O-O', idea: tr`White gets an isolated pawn. Blockade d5 and trade.` },
      { name: tr`Two Knights`, moves: 'e4 c6 Nc3 d5 Nf3 Bg4 h3 Bxf3 Qxf3 e6 d3 Nf6 Bd2 Nbd7 g4 Bb4', idea: tr`White has the bishops; Black has a sound structure and easy moves.` },
    ],
    plans: [tr`Develop the c8-bishop before ...e6.`, tr`Break with ...c5 once development is finished.`, tr`Head for endgames, where the structure is excellent.`],
    structures: [{ name: tr`Caro structure`, text: tr`Black pawns on c6 and e6 against d4: no weaknesses, slightly less space.` }, { name: tr`Advance chain`, text: tr`Like a French with a good bishop, but ...c5 costs a move.` }],
    ideas: [tr`Know when h4-h5 threatens your bishop.`, tr`Trade dark-squared bishops when White’s pawns stand on dark squares only if you get time for it.`, tr`Patience: the position rewards accurate waiting moves.`],
    tactics: [tr`Nd6 smothered mate ideas`, tr`Bxe6 and Nxe6 sacrifices by White`, tr`...Qb6 pressure on b2 and d4`],
    transpositions: [tr`The Panov can become a Nimzo-Indian or Queen’s Gambit.`, tr`3. Nc3 and 3. Nd2 usually lead to the same position.`],
    mistakes: [
      { moves: 'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Nd7 Qe2 Ngf6', text: tr`6. Nd6 is mate. The e7-pawn is pinned.` },
      { moves: 'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng3 Bg6 h4 Nf6 h5 Bxc2', text: tr`A greedy bishop: 8. Qxc2 simply wins a piece. Give the bishop h7 with ...h6 in time.` },
    ],
  },
  {
    id: 'kid', name: tr`King’s Indian Defense`, side: 'b', family: 'vs-d4', sharp: 8, theory: 7, puzzleTag: 'Kings_Indian_Defense',
    summary: tr`Black lets White take the centre, then attacks it and usually the white king as well.`,
    lines: [
      { name: tr`Mar del Plata`, moves: 'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5 O-O Nc6 d5 Ne7 Ne1 Nd7 Nd3 f5 Bd2 Nf6 f3 f4 c5 g5', idea: tr`A race: c5 and Nb5 for White, ...g5-g4 for Black.`, critical: true },
      { name: tr`Sämisch`, moves: 'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 f3 O-O Be3 c5 Nge2 Nc6 d5 Ne5 Ng3 e6', idea: tr`Black strikes at the dark squares with ...c5.`, critical: true },
      { name: tr`Fianchetto`, moves: 'd4 Nf6 c4 g6 Nf3 Bg7 g3 O-O Bg2 d6 O-O Nbd7 Nc3 e5 e4 c6 h3 Qb6', idea: tr`White is solid; play for the dark squares and ...exd4.` },
      { name: tr`Four Pawns`, moves: 'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 f4 O-O Nf3 c5 d5 e6 Be2 exd5 cxd5 Bg4 O-O Nbd7', idea: tr`Break the big centre before it moves.` },
    ],
    plans: [tr`With a closed centre: ...f5, ...f4, ...g5-g4 and ...Rf6-h6.`, tr`With an open centre: pressure on e4 and the dark squares.`, tr`Slow White down with ...a5 and a knight on c5.`],
    structures: [{ name: tr`Closed: d5 against d6 and e5`, text: tr`White attacks on the queenside, Black on the kingside. Count tempi.` }, { name: tr`Open after ...exd4`, text: tr`The g7-bishop is strong but d6 is weak.` }],
    ideas: [tr`Never give up the g7-bishop cheaply.`, tr`The c8-bishop is the key attacker: ...Bxh3 decides many games.`, tr`Retreat knights so the f-pawn can advance.`],
    tactics: [tr`...Nxe4 with a discovered attack`, '...Bxh3 breakthrough', tr`...Nf4 sacrifice opening the long diagonal`],
    transpositions: [tr`Works against 1. c4 and 1. Nf3 too.`, tr`...c5 can lead to a Benoni.`],
    mistakes: [
      { moves: 'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Be2 O-O Bg5 e5', text: tr`Against the Averbakh this loses a pawn: 7. dxe5 dxe5 8. Qxd8 Rxd8 9. Nd5. Play 6... c5 or 6... Na6.` },
    ],
  },
  {
    id: 'nimzo', name: tr`Nimzo-Indian Defense`, side: 'b', family: 'vs-d4', sharp: 5, theory: 7, puzzleTag: 'Nimzo-Indian_Defense',
    summary: tr`Black pins the c3-knight to control e4 and is happy to trade bishop for structure.`,
    lines: [
      { name: tr`Rubinstein`, moves: 'd4 Nf6 c4 e6 Nc3 Bb4 e3 O-O Bd3 d5 Nf3 c5 O-O Nc6 a3 Bxc3 bxc3 dxc4 Bxc4 Qc7', idea: tr`Two bishops and centre against targets on c3 and c4.`, critical: true },
      { name: tr`Classical`, moves: 'd4 Nf6 c4 e6 Nc3 Bb4 Qc2 O-O a3 Bxc3+ Qxc3 d5 Nf3 dxc4 Qxc4 b6 Bg5 Ba6', idea: tr`White keeps the structure but falls behind in development.`, critical: true },
      { name: tr`Sämisch`, moves: 'd4 Nf6 c4 e6 Nc3 Bb4 a3 Bxc3+ bxc3 c5 e3 Nc6 Bd3 O-O Ne2 b6 e4 Ne8 O-O Ba6', idea: tr`Blockade and attack c4 with ...Ba6 and ...Na5.` },
      { name: tr`Against 3. Nf3`, moves: 'd4 Nf6 c4 e6 Nf3 b6 g3 Ba6 b3 Bb4+ Bd2 Be7 Bg2 c6 Bc3 d5 Ne5 Nfd7', idea: tr`The Queen’s Indian completes the repertoire.` },
    ],
    plans: [tr`Fix doubled c-pawns and attack c4 with ...b6, ...Ba6 and ...Na5.`, tr`Hold e4 with ...b6, ...Bb7 and ...Ne4.`, tr`Open the game with ...d5 and ...c5 when White is behind.`],
    structures: [{ name: tr`Doubled c-pawns`, text: tr`Static weakness against the dynamic bishop pair. Keep the position closed.` }, { name: tr`Hanging pawns or isolated pawn`, text: tr`Arises after ...d5 and ...c5. Blockade and trade.` }],
    ideas: [tr`Do not take on c3 without a reason; a3 should cost White a move.`, tr`Dark-square control replaces the missing bishop.`, tr`...d6 and ...e5 is a good set-up after trading on c3.`],
    tactics: ['...Ne4 with ...Qh4 or ...Qa5 ideas', tr`...Nxd4 using the pin`, tr`Bxh7+ by White after an early ...dxc4`],
    transpositions: [tr`Can become a Queen’s Gambit Declined after ...d5.`, tr`With g3 it approaches the Catalan.`],
    mistakes: [
      { moves: 'd4 Nf6 c4 e6 Nc3 Bb4 a3 Ba5', text: tr`The bishop has no way back: 5. b4 Bb6 6. c5 traps it. Take on c3 or do not go to b4.` },
    ],
  },
  {
    id: 'qgd', name: tr`Queen’s Gambit Declined`, side: 'b', family: 'vs-d4', sharp: 2, theory: 5, puzzleTag: 'Queens_Gambit_Declined',
    summary: tr`The most classical answer to 1. d4: hold d5, develop and free the position with ...c5 or ...dxc4.`,
    lines: [
      { name: tr`Tartakower`, moves: 'd4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3 h6 Bh4 b6 cxd5 Nxd5 Bxe7 Qxe7 Nxd5 exd5', idea: tr`Solve the c8-bishop by the fianchetto or ...Be6.` },
      { name: tr`Lasker`, moves: 'd4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3 h6 Bh4 Ne4 Bxe7 Qxe7 Rc1 c6 Bd3 Nxc3 Rxc3 dxc4 Bxc4 Nd7', idea: tr`Trade two pairs of minor pieces, then free yourself with ...e5 or ...c5.` },
      { name: tr`Bf4 system`, moves: 'd4 d5 c4 e6 Nc3 Nf6 Nf3 Be7 Bf4 O-O e3 Nbd7 c5 Nh5 Bd3 Nxf4 exf4 b6 b4 a5', idea: tr`Break White’s queenside chain at once.`, critical: true },
      { name: tr`Exchange`, moves: 'd4 d5 c4 e6 Nc3 Nf6 cxd5 exd5 Bg5 Be7 e3 O-O Bd3 Nbd7 Qc2 Re8 Nf3 Nf8 O-O c6 h3 Be6', idea: tr`Prepare ...Ne4 and kingside play against the minority attack.`, critical: true },
    ],
    plans: [tr`Free the position with ...c5 or ...e5.`, tr`Place a knight on e4 in the Carlsbad structure.`, tr`Meet b4-b5 with ...a5 or ...c5 in time.`],
    structures: [{ name: tr`Carlsbad`, text: tr`Your e4 outpost and kingside against White’s queenside minority attack.` }, { name: tr`Hanging pawns`, text: tr`Pawns on c5 and d5: active if they can advance, weak if blockaded.` }],
    ideas: [tr`Each trade eases a cramped position.`, tr`Wait for Bd3 before taking on c4 to win a tempo.`, tr`The c8-bishop decides whether the opening worked.`],
    tactics: [tr`Elephant Trap with ...Nxd5 and ...Bb4+`, '...Ne4 unpinning', tr`Nxd5 and Bxe7 sequences`],
    transpositions: [tr`Meets 1. c4 and 1. Nf3 as well.`, tr`Semi-Tarrasch and Ragozin are close cousins.`],
    mistakes: [
      { moves: 'd4 d5 c4 e6 Nc3 Nf6 Bg5 Nbd7 e3 Be7 Nf3 O-O Rc1 Re8 Qc2 a6 cxd5 exd5 Bd3 c6 O-O Ne4 Bf4 f5', text: tr`The Rubinstein Trap: 13. Nxd5 wins a pawn, because 13... cxd5 14. Bc7 traps the queen.` },
    ],
  },
  {
    id: 'slav', name: tr`Slav Defense`, side: 'b', family: 'vs-d4', sharp: 4, theory: 6, puzzleTag: 'Slav_Defense',
    summary: tr`Support d5 with the c-pawn and keep the c8-bishop free.`,
    lines: [
      { name: tr`Main line`, moves: 'd4 d5 c4 c6 Nf3 Nf6 Nc3 dxc4 a4 Bf5 e3 e6 Bxc4 Bb4 O-O Nbd7 Qe2 Bg6 e4 O-O', idea: tr`Let White have the centre, then put it under pressure.`, critical: true },
      { name: tr`Krause, Ne5`, moves: 'd4 d5 c4 c6 Nf3 Nf6 Nc3 dxc4 a4 Bf5 Ne5 Nbd7 Nxc4 Qc7 g3 e5 dxe5 Nxe5 Bf4 Nfd7 Bg2', idea: tr`Black frees himself with ...e5.`, critical: true },
      { name: tr`Quiet e3`, moves: 'd4 d5 c4 c6 Nf3 Nf6 e3 Bf5 Nc3 e6 Nh4 Bg6 Nxg6 hxg6 Bd3 Nbd7 O-O Bd6', idea: tr`White has the bishops; Black has a rock-solid structure and the h-file.` },
      { name: tr`Exchange`, moves: 'd4 d5 c4 c6 cxd5 cxd5 Nc3 Nf6 Bf4 Nc6 e3 Bf5 Nf3 e6 Qb3 Bb4', idea: tr`Symmetrical but not dead: fight for the c-file.` },
    ],
    plans: [tr`Develop the bishop to f5 or g4, then ...e6.`, tr`Break with ...c5 or ...e5.`, tr`Use b4 after White’s a4 as an outpost.`],
    structures: [{ name: tr`Slav centre`, text: tr`Pawns on c6 and e6 hold the light squares; White has the centre and some space.` }, { name: tr`Symmetrical exchange`, text: tr`One open file. The first to use it presses for a long time.` }],
    ideas: [tr`Take on c4 when Nc3 allows ...b5.`, tr`The b4 square is yours after a4.`, tr`Do not move the bishop too early when Qb3 hits b7 and d5.`],
    tactics: [tr`Qb3 double attack on b7 and d5`, tr`...Nxe4 sacrifices in the main line`, tr`Nxc6 tactics against ...b5`],
    transpositions: [tr`...e6 gives a Semi-Slav.`, tr`1. c4 c6 and 1. Nf3 d5 2. c4 c6 reach it too.`],
    mistakes: [
      { moves: 'd4 d5 c4 c6 Nf3 Nf6 Nc3 Bf5', text: tr`5. cxd5 cxd5 6. Qb3 hits b7 and d5 together, and 6... Qb6 fails to 7. Nxd5, when 7... Qxb3 8. Nxf6+ comes with check. Take on c4 before developing the bishop.` },
    ],
  },
  {
    id: 'grunfeld', name: tr`Grünfeld Defense`, side: 'b', family: 'vs-d4', sharp: 8, theory: 9, puzzleTag: 'Grunfeld_Defense',
    summary: tr`Black invites White to build a broad centre and then attacks it with pieces and ...c5.`,
    lines: [
      { name: tr`Exchange, Bc4`, moves: 'd4 Nf6 c4 g6 Nc3 d5 cxd5 Nxd5 e4 Nxc3 bxc3 Bg7 Bc4 c5 Ne2 Nc6 Be3 O-O O-O Bg4 f3 Na5', idea: tr`Attack d4 and c4; White aims for a kingside attack or d5.`, critical: true },
      { name: tr`Exchange, Nf3`, moves: 'd4 Nf6 c4 g6 Nc3 d5 cxd5 Nxd5 e4 Nxc3 bxc3 Bg7 Nf3 c5 Rb1 O-O Be2 cxd4 cxd4 Qa5+ Bd2 Qxa2 O-O', idea: tr`Black takes a pawn; White gets the centre and time.`, critical: true },
      { name: tr`Russian System`, moves: 'd4 Nf6 c4 g6 Nc3 d5 Nf3 Bg7 Qb3 dxc4 Qxc4 O-O e4 Nc6 Be2 e5 d5 Nd4 Nxd4 exd4 Qxd4', idea: tr`Strike before White finishes development.` },
      { name: tr`Fianchetto`, moves: 'd4 Nf6 c4 g6 Nf3 Bg7 g3 O-O Bg2 d5 cxd5 Nxd5 O-O Nb6 Nc3 Nc6 e3 Re8', idea: tr`Pressure on d4 and the ...e5 break.` },
    ],
    plans: [tr`Attack d4 with ...c5, ...Nc6 and ...Bg4.`, tr`Trade into endgames with a queenside majority.`, tr`Blockade a passed d-pawn and then surround it.`],
    structures: [{ name: tr`Big centre c3, d4, e4`, text: tr`Strong if supported, a target if fixed. Time decides.` }, { name: tr`Passed d-pawn`, text: tr`When White plays d5, blockade on d6 or d7 and use your queenside majority.` }],
    ideas: [tr`The g7-bishop justifies every concession.`, tr`Be exact: passive play loses to the centre.`, tr`Know when to take on d4 and when to keep the tension.`],
    tactics: [tr`Bxf7+ in the Bc4 line`, '...Nxc3 and ...Qa5 pins', tr`...Bxd4 when the c3-knight is pinned`],
    transpositions: [tr`White can avoid it with 1. c4 and an early e4.`, tr`The fianchetto lines overlap with the King’s Indian.`],
    mistakes: [
      { moves: 'd4 Nf6 c4 g6 Nc3 d5 e4', text: tr`Not yet: 4... dxe4 takes a pawn, and White gets some activity but not full value for it. Trade on d5 first.` },
      { moves: 'd4 Nf6 c4 g6 Nc3 d5 cxd5 Nxd5 e4 Nf6', text: tr`Retreating gives White the whole centre for free. The point of the opening is 5... Nxc3 followed by ...Bg7 and ...c5.` },
    ],
  },
]

export const openingById = (id: string) => OPENINGS.find((o) => o.id === id)
