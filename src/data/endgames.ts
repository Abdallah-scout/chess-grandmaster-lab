import { tr } from '../i18n'
/** `goal` is the result White or Black (the trainee side) can force. `scripts/verify-endgames.mjs` checks every one against the Lichess tablebase. */
export interface EndgamePosition { id: string; fen: string; side: 'w' | 'b'; goal: 'win' | 'draw'; title: string; hint: string; technique: string }
export interface EndgameTopic { id: string; name: string; group: string; rule: string; text: string[]; check: { q: string; options: string[]; answer: number; why: string }[]; positions: EndgamePosition[] }

export const ENDGAMES: EndgameTopic[] = [
  {
    id: 'mates', name: tr`Essential mates`, group: tr`Basic mates`, rule: tr`Use king and pieces together; take away squares before giving checks.`,
    text: [tr`With a rook, cut the king off and wait for opposition before you check.`, tr`With two bishops, the king does the final work near a corner.`, tr`With bishop and knight, the mate happens only in the corner of the bishop’s colour.`],
    check: [{ q: tr`In which corner does bishop and knight force mate?`, options: [tr`Any corner`, tr`The corner of the bishop’s colour`, tr`The corner opposite to the bishop’s colour`], answer: 1, why: tr`The bishop must control the corner square itself.` }],
    positions: [
      { id: 'mate-r', fen: '8/8/8/4k3/8/8/8/R3K3 w - - 0 1', side: 'w', goal: 'win', title: tr`King and rook`, hint: tr`Build a box with the rook, then bring the king.`, technique: tr`Cut off a rank, take the opposition, check when the kings face each other.` },
      { id: 'mate-q', fen: '8/8/8/4k3/8/8/8/3QK3 w - - 0 1', side: 'w', goal: 'win', title: tr`King and queen`, hint: tr`Keep the queen a knight’s move away from the king.`, technique: tr`Shrink the box without checks, beware of stalemate, then bring the king.` },
      { id: 'mate-bb', fen: '8/8/8/4k3/8/8/8/2B1KB2 w - - 0 1', side: 'w', goal: 'win', title: tr`Two bishops`, hint: tr`Place the bishops side by side.`, technique: tr`Adjacent diagonals form a wall. Drive the king to the edge, then to a corner.` },
      { id: 'mate-bn', fen: '8/8/8/4k3/8/8/8/2B1K1N1 w - - 0 1', side: 'w', goal: 'win', title: tr`Bishop and knight`, hint: tr`First the edge, then the right corner.`, technique: tr`Drive the king to the wrong corner, then use the W manoeuvre of the knight to push it across.` },
    ],
  },
  {
    id: 'opposition', name: tr`Opposition`, group: tr`Pawn endings`, rule: tr`The side that does not have to move when the kings face each other has the opposition.`,
    text: [tr`Kings on the same line with one square between them are in direct opposition.`, tr`With three or five squares between them the opposition is distant; the same parity rule applies.`, tr`Taking the opposition pushes the other king aside and lets yours through.`, tr`King on the sixth rank in front of its pawn always wins, except with a rook pawn.`],
    check: [
      { q: tr`White: Kd6, Pe5. Black: Kd8, Black to move. What decides?`, options: [tr`White has the opposition and wins`, tr`Black has the opposition and draws`, tr`It depends on the fifty-move rule`], answer: 0, why: tr`Black must step aside, White’s king reaches e7 or c7 and escorts the pawn.` },
      { q: tr`Your king is in front of your pawn on the fourth rank and the enemy king faces it with one square between. Who do you want to be on move?`, options: [tr`You`, tr`Your opponent`], answer: 1, why: tr`The side to move must give way.` },
    ],
    positions: [
      { id: 'opp-win', fen: '4k3/8/4K3/4P3/8/8/8/8 w - - 0 1', side: 'w', goal: 'win', title: tr`King on the sixth`, hint: tr`The king in front of the pawn wins even on move.`, technique: tr`Sidestep with the king, then push: the pawn takes the opposition for you.` },
      { id: 'opp-draw', fen: '4k3/8/8/4P3/4K3/8/8/8 b - - 0 1', side: 'b', goal: 'draw', title: tr`Hold the draw`, hint: tr`Stay in front of the pawn. When you must step back from it, go straight back.`, technique: tr`Blockade on e7. After Kd5 Kd7 e6+ Ke7 Ke5 only Ke8 draws, because it meets either king move with the opposition.` },
      { id: 'opp-take', fen: '8/8/4k3/8/8/4K3/4P3/8 w - - 0 1', side: 'w', goal: 'win', title: tr`Use the spare tempo`, hint: tr`Advance the king first. Keep the pawn move in reserve.`, technique: tr`Gain the opposition with e2-e3 at the right moment.` },
      { id: 'opp-distant', fen: '4k3/8/8/8/8/8/4P3/4K3 b - - 0 1', side: 'b', goal: 'draw', title: tr`Distant opposition`, hint: tr`Leave an odd number of squares between the kings with White to move.`, technique: tr`Choose the king move that keeps distant opposition.` },
    ],
  },
  {
    id: 'square', name: tr`Rule of the square`, group: tr`Pawn endings`, rule: tr`If the king can enter the square formed by the pawn and its promotion rank, it catches the pawn.`,
    text: [tr`Draw a square from the pawn to its promotion square. Its side is the number of steps the pawn still needs.`, tr`A pawn on its starting square counts as if it stood one rank further.`, tr`Réti’s idea: a king can chase a pawn and support its own at the same time by moving diagonally.`],
    check: [{ q: tr`White pawn on a4, White to move. Black king on f4. Can it catch the pawn?`, options: [tr`Yes`, tr`No`], answer: 1, why: tr`After a5 the square runs from a5 to d8. From f4 the king reaches only e5 and is outside.` }],
    positions: [
      { id: 'sq-win', fen: '8/8/8/8/P4k2/8/8/6K1 w - - 0 1', side: 'w', goal: 'win', title: tr`Run`, hint: tr`Count before you push.`, technique: tr`The king is outside the square, so simply push.` },
      { id: 'sq-draw', fen: '8/8/8/8/P4k2/8/8/6K1 b - - 0 1', side: 'b', goal: 'draw', title: tr`Catch`, hint: tr`Enter the square at once, on the diagonal.`, technique: tr`Step diagonally toward the promotion square.` },
      { id: 'sq-reti', fen: '7K/8/k1P5/7p/8/8/8/8 w - - 0 1', side: 'w', goal: 'draw', title: tr`Réti’s study`, hint: tr`Move along the diagonal and create two threats.`, technique: tr`Kg7, Kf6 and then either Ke6 or Kg5 according to Black’s answer.` },
    ],
  },
  {
    id: 'triangulation', name: tr`Triangulation and zugzwang`, group: tr`Pawn endings`, rule: tr`Lose a move on purpose so the opponent must move in the critical position.`,
    text: [tr`In zugzwang every move makes the position worse.`, tr`A king with more free squares can use three moves to reach a square the rival reaches in two.`, tr`Mutual zugzwang: whoever moves loses ground. Count who arrives with the other to move.`],
    check: [{ q: tr`When does triangulation work?`, options: [tr`When your king has an extra route and the enemy king does not`, tr`Only with rooks on the board`, tr`Whenever pawns are blocked`], answer: 0, why: tr`You need a spare path of different length while the other king is tied to fixed squares.` }],
    positions: [
      { id: 'tri-1', fen: '2k5/8/p1P5/P1K5/8/8/8/8 w - - 0 1', side: 'w', goal: 'win', title: tr`Classic triangle`, hint: tr`You want this position with Black to move.`, technique: tr`Kd5, Kc4 or Kd4, and back to c5 or d6 when Black is out of step.` },
      { id: 'tri-trebuchet', fen: '8/8/8/2k5/3p4/3P1K2/8/8 w - - 0 1', side: 'w', goal: 'draw', title: tr`Mutual zugzwang`, hint: tr`Approach so that Black has to move when the kings touch the pawns.`, technique: tr`Wait with the king until the black king commits, then attack the pawn at the same time.` },
    ],
  },
  {
    id: 'outside', name: tr`Outside passed pawn`, group: tr`Pawn endings`, rule: tr`A passed pawn far from the other pawns decoys the enemy king.`,
    text: [tr`Use the far pawn as bait: while the enemy king takes it, yours eats the rest.`, tr`Trade into a pawn ending only after counting the king walk.`, tr`Connected passed pawns protect each other; a king alone cannot take the rear one.`],
    check: [{ q: tr`What is the main use of an outside passed pawn?`, options: [tr`To promote at once`, tr`To pull the enemy king away from the other pawns`, tr`To give checks`], answer: 1, why: tr`It costs the enemy king several moves to stop it.` }],
    positions: [
      { id: 'out-1', fen: '8/8/5k2/5p2/P4K2/6P1/8/8 w - - 0 1', side: 'w', goal: 'win', title: tr`Decoy`, hint: tr`Push the a-pawn and go for f5.`, technique: tr`a5 pulls the king away, then Kxf5 and the g-pawn decides.` },
      { id: 'out-2', fen: '8/8/8/1p1k4/1P6/3K3P/8/8 w - - 0 1', side: 'w', goal: 'win', title: tr`Far pawn against near pawn`, hint: tr`The h-pawn runs as a decoy.`, technique: tr`h4-h5 draws the king, then walk to b5.` },
    ],
  },
  {
    id: 'lucena', name: tr`Lucena position`, group: tr`Rook endings`, rule: tr`King in front of the pawn on the seventh, enemy king cut off: build a bridge.`,
    text: [tr`The winning side’s king stands on the promotion square, the rook cuts off the enemy king by at least one file.`, tr`Bring the rook to the fourth rank. It will block the checks from behind.`, tr`Step out with the king and interpose when the checks reach the fourth rank.`],
    check: [{ q: tr`On which rank does the rook build the bridge?`, options: [tr`Second`, tr`Fourth`, tr`Sixth`], answer: 1, why: tr`From the fourth rank it can block a check on the fifth step of the king’s walk with support from the king.` }],
    positions: [
      { id: 'luc-1', fen: '1K1k4/1P6/8/8/8/8/r7/2R5 w - - 0 1', side: 'w', goal: 'win', title: tr`Build the bridge`, hint: tr`First push the king further, then Rc4.`, technique: tr`Rd1+, Rd4, Kc7, and the rook blocks the last check.` },
      { id: 'luc-2', fen: '3K4/3P1k2/8/8/8/8/2r5/4R3 w - - 0 1', side: 'w', goal: 'win', title: tr`Centre pawn`, hint: tr`Drive the king one file away, then go to the fourth rank.`, technique: tr`Rf1+, Rf4, Ke7 and so on.` },
    ],
  },
  {
    id: 'philidor', name: tr`Philidor position`, group: tr`Rook endings`, rule: tr`Hold the sixth rank until the pawn steps on it, then check from behind.`,
    text: [tr`The defending king stands on the promotion square or next to it.`, tr`The rook on the sixth rank keeps the enemy king from advancing.`, tr`As soon as the pawn moves to the sixth, the king has no shelter: go to the first rank and check.`],
    check: [{ q: tr`When does the defender’s rook leave the sixth rank?`, options: [tr`At once`, tr`When the pawn advances to the sixth`, tr`Never`], answer: 1, why: tr`Only then does the attacking king lose its shelter from checks behind.` }],
    positions: [
      { id: 'phi-1', fen: '4k3/7R/r7/3KP3/8/8/8/8 b - - 0 1', side: 'b', goal: 'draw', title: tr`Third-rank defence`, hint: tr`Stay on the sixth rank.`, technique: tr`Wait on the a6-h6 line. After e6, go Ra1 and check from behind.` },
      { id: 'phi-2', fen: '4k3/R7/7r/4P3/4K3/8/8/8 b - - 0 1', side: 'b', goal: 'draw', title: tr`From the other wing`, hint: tr`Nothing changes: the sixth rank.`, technique: tr`Pass with the rook until the pawn moves.` },
    ],
  },
  {
    id: 'vancura', name: tr`Vancura defence`, group: tr`Rook endings`, rule: tr`Against a rook pawn on the sixth, attack it from the side and check when the king approaches.`,
    text: [tr`The attacker’s rook stands in front of its own pawn and cannot move away without losing it.`, tr`The defending rook attacks the pawn along the sixth rank.`, tr`When the king protects the pawn, check from the side, then return to the sixth rank.`],
    check: [{ q: tr`From where does the defender’s rook attack the a6-pawn?`, options: [tr`From behind on a1`, tr`From the side, on the sixth rank`, tr`From the eighth rank`], answer: 1, why: tr`Side attacks keep the rook on a8 tied up and allow lateral checks.` }],
    positions: [
      { id: 'van-1', fen: 'R7/6k1/P4r2/8/1K6/8/8/8 b - - 0 1', side: 'b', goal: 'draw', title: tr`Hold the Vancura`, hint: tr`Keep the rook on the sixth rank, the king on g7 or h7.`, technique: tr`When the king attacks or protects along the b-file, check from the side and come back.` },
    ],
  },
  {
    id: 'rpr', name: tr`Rook and pawn against rook`, group: tr`Rook endings`, rule: tr`Cut the king off along a file; the further the cut, the better the winning chances.`,
    text: [tr`With the defending king cut off and your pawn advanced, you usually reach Lucena.`, tr`The defender wants checking distance: at least three files between rook and pawn.`, tr`Short side for the king, long side for the rook.`],
    check: [{ q: tr`The defending king must choose a side of the pawn. Which?`, options: [tr`The long side`, tr`The short side`, tr`It does not matter`], answer: 1, why: tr`The rook needs the long side for checks with enough distance.` }],
    positions: [
      { id: 'rpr-win', fen: '8/5k2/8/2KP4/8/8/7r/4R3 w - - 0 1', side: 'w', goal: 'win', title: tr`King cut off`, hint: tr`Your rook already keeps the king away. Advance with the king in front.`, technique: tr`Keep the cut on the e-file, walk with the king and pawn, reach Lucena.` },
      { id: 'rpr-draw', fen: '5k2/R7/4K3/4P3/8/8/8/7r b - - 0 1', side: 'b', goal: 'draw', title: tr`When the sixth rank is lost`, hint: tr`You threaten nothing and Ra8+ is coming. Gain time with the rook first.`, technique: tr`Attack the pawn from behind with Re1, or check at once. After Ra8+ Kg7 the king stands on the short side and the rook keeps the long side.` },
    ],
  },
  {
    id: 'bishops', name: tr`Bishop endings`, group: tr`Minor pieces`, rule: tr`The defender needs the king in front of the pawn on a square the bishop cannot control.`,
    text: [tr`Same-coloured bishops: a blocked pawn is drawn if the defending king reaches a square of the other colour in front of it.`, tr`Put your pawns on the opposite colour of your own bishop.`, tr`The wrong rook pawn: bishop and rook pawn cannot win if the bishop does not control the promotion square.`],
    check: [{ q: tr`White has a light-squared bishop and an a-pawn (a8 is a light square). The black king is on a8. Result?`, options: [tr`Win`, tr`Draw`], answer: 0, why: tr`a8 is light, so this is the right bishop and the king can be driven out.` }],
    positions: [
      { id: 'bis-wrong', fen: '8/1k6/8/P7/2K5/8/8/2B5 b - - 0 1', side: 'b', goal: 'draw', title: tr`Wrong rook pawn`, hint: tr`Go to the corner and stay there.`, technique: tr`a8 is a light square and the bishop is dark: nothing can drive you out.` },
      { id: 'bis-right', fen: '1k6/8/K7/P7/8/8/8/5B2 w - - 0 1', side: 'w', goal: 'win', title: tr`Right rook pawn`, hint: tr`Push the king away from the corner first.`, technique: tr`Use the bishop to control b8 or a8, then advance.` },
      { id: 'bis-same', fen: '3k4/8/2KP4/8/8/8/5b2/2B5 b - - 0 1', side: 'b', goal: 'draw', title: tr`Same-coloured bishops`, hint: tr`White wants Bg5+ followed by d7. There is exactly one defence.`, technique: tr`Bh4 keeps control of the d8-h4 diagonal. Guard the squares in front of the pawn from a distance.` },
    ],
  },
  {
    id: 'ocb', name: tr`Opposite-coloured bishops`, group: tr`Minor pieces`, rule: tr`Even two extra pawns may not win: the defender blockades on his bishop’s colour.`,
    text: [tr`The defender sets up a fortress on the squares of his own bishop.`, tr`Two connected pawns win only if the attacker keeps them flexible.`, tr`The further apart the pawns are, the harder the blockade.`],
    check: [{ q: tr`You defend two pawns down with opposite-coloured bishops. On which squares do you blockade?`, options: [tr`Squares of your own bishop’s colour`, tr`Squares of the enemy bishop’s colour`], answer: 0, why: tr`The enemy bishop can never challenge those squares.` }],
    positions: [
      { id: 'ocb-draw', fen: '3k4/8/3PKP2/8/8/3b4/8/2B5 b - - 0 1', side: 'b', goal: 'draw', title: tr`Two pawns down`, hint: tr`f7 is coming. Stop it with tempo.`, technique: tr`Bc4+ is the only move: it gains time and takes control of f7. The blockade on light squares holds.` },
      { id: 'ocb-one', fen: '3k4/8/2KP4/8/5B2/8/8/5b2 b - - 0 1', side: 'b', goal: 'draw', title: tr`One pawn is not enough`, hint: tr`Keep control of d7.`, technique: tr`Your bishop guards the light square d7 for ever.` },
    ],
  },
  {
    id: 'knights', name: tr`Knight endings`, group: tr`Minor pieces`, rule: tr`Knight endings are like pawn endings: an active king and a far passed pawn decide.`,
    text: [tr`A knight is worst against rook pawns.`, tr`The knight cannot lose a tempo: it always changes square colour.`, tr`A knight stops a pawn on the seventh if it reaches the right square; near the edge it may fail.`],
    check: [{ q: tr`Which pawn is the hardest for a knight to stop?`, options: [tr`A centre pawn`, tr`A bishop pawn`, tr`A rook pawn`], answer: 2, why: tr`At the edge the knight has fewer squares for its circuit.` }],
    positions: [
      { id: 'kn-hold', fen: '8/8/1P6/K7/8/3n4/8/6k1 b - - 0 1', side: 'b', goal: 'draw', title: tr`Stop the pawn alone`, hint: tr`The king is too far away. The knight has to do it.`, technique: tr`Bring the knight in front of the pawn or to a square from which a fork wins it after promotion.` },
      { id: 'kn-win', fen: '5k2/8/5PK1/8/8/8/8/4N3 w - - 0 1', side: 'w', goal: 'win', title: tr`Knight helps the pawn`, hint: tr`Bring the knight to a square that takes g8 or e8 away.`, technique: tr`The king supports the pawn, the knight controls the blocking squares.` },
    ],
  },
  {
    id: 'queens', name: tr`Queen endings`, group: tr`Queen endings`, rule: tr`Queen against a pawn on the seventh wins, except against rook and bishop pawns when the king is far.`,
    text: [tr`Give checks and pins to force the enemy king in front of its pawn. Each time it blocks, your king gets one step closer.`, tr`With a rook pawn, the blocking king is stalemated.`, tr`With a bishop pawn, the king goes to the corner and lets the pawn be taken with stalemate.`],
    check: [{ q: tr`Queen against a pawn on the seventh, your king is far. Which pawn draws?`, options: [tr`Centre pawn`, tr`Knight pawn`, tr`Bishop or rook pawn`], answer: 2, why: tr`Both allow stalemate defences in the corner.` }],
    positions: [
      { id: 'q-win', fen: '8/8/8/8/8/6K1/3pk3/Q7 w - - 0 1', side: 'w', goal: 'win', title: tr`Against a centre pawn`, hint: tr`Force the king in front of its pawn, then approach.`, technique: tr`Zigzag with checks until the king must step to d1.` },
      { id: 'q-draw', fen: '8/8/8/8/Q6K/8/2pk4/8 b - - 0 1', side: 'b', goal: 'draw', title: tr`Save the bishop pawn`, hint: tr`The corner is your friend.`, technique: tr`Use the stalemate trick: after Qb3+ go to a1.` },
    ],
  },
  {
    id: 'complex', name: tr`Theoretical endings`, group: tr`Queen endings`, rule: tr`Know the result first, then the method.`,
    text: [tr`Queen against rook is won, but the third-rank defence needs precise play.`, tr`Rook against bishop is usually drawn: the king goes to the corner of the opposite colour to the bishop.`, tr`Two minor pieces without pawns often draw; a single pawn changes everything.`],
    check: [{ q: tr`Rook against bishop, no pawns. Where should the defending king go?`, options: [tr`To a corner of the bishop’s colour`, tr`To a corner of the opposite colour to the bishop`, tr`To the centre`], answer: 1, why: tr`There the bishop can block the rook’s check on the edge, and stalemate ideas save the draw.` }],
    positions: [
      { id: 'cx-qr', fen: '8/8/8/3k4/3r4/8/8/3QK3 w - - 0 1', side: 'w', goal: 'win', title: tr`Queen against rook`, hint: tr`Separate king and rook, then look for forks.`, technique: tr`Drive the king to the edge and use zugzwang to win the rook.` },
      { id: 'cx-rb', fen: '6k1/8/6K1/8/8/8/1R6/4b3 b - - 0 1', side: 'b', goal: 'draw', title: tr`Rook against bishop`, hint: tr`h8 has the colour of your bishop. That is the dangerous corner.`, technique: tr`Leave at once with Kf8 and head for a corner of the other colour.` },
    ],
  },
]
export const endgamePositions = () => ENDGAMES.flatMap((t) => t.positions.map((p) => ({ ...p, topic: t })))
