/** `goal` is the result White or Black (the trainee side) can force. `scripts/verify-endgames.mjs` checks every one against the Lichess tablebase. */
export interface EndgamePosition { id: string; fen: string; side: 'w' | 'b'; goal: 'win' | 'draw'; title: string; hint: string; technique: string }
export interface EndgameTopic { id: string; name: string; group: 'Pawn endings' | 'Rook endings' | 'Minor pieces' | 'Queen endings' | 'Basic mates'; rule: string; text: string[]; check: { q: string; options: string[]; answer: number; why: string }[]; positions: EndgamePosition[] }

export const ENDGAMES: EndgameTopic[] = [
  {
    id: 'mates', name: 'Essential mates', group: 'Basic mates', rule: 'Use king and pieces together; take away squares before giving checks.',
    text: ['With a rook, cut the king off and wait for opposition before you check.', 'With two bishops, the king does the final work near a corner.', 'With bishop and knight, the mate happens only in the corner of the bishop’s colour.'],
    check: [{ q: 'In which corner does bishop and knight force mate?', options: ['Any corner', 'The corner of the bishop’s colour', 'The corner opposite to the bishop’s colour'], answer: 1, why: 'The bishop must control the corner square itself.' }],
    positions: [
      { id: 'mate-r', fen: '8/8/8/4k3/8/8/8/R3K3 w - - 0 1', side: 'w', goal: 'win', title: 'King and rook', hint: 'Build a box with the rook, then bring the king.', technique: 'Cut off a rank, take the opposition, check when the kings face each other.' },
      { id: 'mate-q', fen: '8/8/8/4k3/8/8/8/3QK3 w - - 0 1', side: 'w', goal: 'win', title: 'King and queen', hint: 'Keep the queen a knight’s move away from the king.', technique: 'Shrink the box without checks, beware of stalemate, then bring the king.' },
      { id: 'mate-bb', fen: '8/8/8/4k3/8/8/8/2B1KB2 w - - 0 1', side: 'w', goal: 'win', title: 'Two bishops', hint: 'Place the bishops side by side.', technique: 'Adjacent diagonals form a wall. Drive the king to the edge, then to a corner.' },
      { id: 'mate-bn', fen: '8/8/8/4k3/8/8/8/2B1K1N1 w - - 0 1', side: 'w', goal: 'win', title: 'Bishop and knight', hint: 'First the edge, then the right corner.', technique: 'Drive the king to the wrong corner, then use the W manoeuvre of the knight to push it across.' },
    ],
  },
  {
    id: 'opposition', name: 'Opposition', group: 'Pawn endings', rule: 'The side that does not have to move when the kings face each other has the opposition.',
    text: ['Kings on the same line with one square between them are in direct opposition.', 'With three or five squares between them the opposition is distant; the same parity rule applies.', 'Taking the opposition pushes the other king aside and lets yours through.', 'King on the sixth rank in front of its pawn always wins, except with a rook pawn.'],
    check: [
      { q: 'White: Kd6, Pe5. Black: Kd8, Black to move. What decides?', options: ['White has the opposition and wins', 'Black has the opposition and draws', 'It depends on the fifty-move rule'], answer: 0, why: 'Black must step aside, White’s king reaches e7 or c7 and escorts the pawn.' },
      { q: 'Your king is in front of your pawn on the fourth rank and the enemy king faces it with one square between. Who do you want to be on move?', options: ['You', 'Your opponent'], answer: 1, why: 'The side to move must give way.' },
    ],
    positions: [
      { id: 'opp-win', fen: '4k3/8/4K3/4P3/8/8/8/8 w - - 0 1', side: 'w', goal: 'win', title: 'King on the sixth', hint: 'The king in front of the pawn wins even on move.', technique: 'Sidestep with the king, then push: the pawn takes the opposition for you.' },
      { id: 'opp-draw', fen: '4k3/8/8/4P3/4K3/8/8/8 b - - 0 1', side: 'b', goal: 'draw', title: 'Hold the draw', hint: 'Stay in front of the pawn. When you must step back from it, go straight back.', technique: 'Blockade on e7. After Kd5 Kd7 e6+ Ke7 Ke5 only Ke8 draws, because it meets either king move with the opposition.' },
      { id: 'opp-take', fen: '8/8/4k3/8/8/4K3/4P3/8 w - - 0 1', side: 'w', goal: 'win', title: 'Use the spare tempo', hint: 'Advance the king first. Keep the pawn move in reserve.', technique: 'Gain the opposition with e2-e3 at the right moment.' },
      { id: 'opp-distant', fen: '4k3/8/8/8/8/8/4P3/4K3 b - - 0 1', side: 'b', goal: 'draw', title: 'Distant opposition', hint: 'Leave an odd number of squares between the kings with White to move.', technique: 'Choose the king move that keeps distant opposition.' },
    ],
  },
  {
    id: 'square', name: 'Rule of the square', group: 'Pawn endings', rule: 'If the king can enter the square formed by the pawn and its promotion rank, it catches the pawn.',
    text: ['Draw a square from the pawn to its promotion square. Its side is the number of steps the pawn still needs.', 'A pawn on its starting square counts as if it stood one rank further.', 'Réti’s idea: a king can chase a pawn and support its own at the same time by moving diagonally.'],
    check: [{ q: 'White pawn on a4, White to move. Black king on f4. Can it catch the pawn?', options: ['Yes', 'No'], answer: 1, why: 'After a5 the square runs from a5 to d8. From f4 the king reaches only e5 and is outside.' }],
    positions: [
      { id: 'sq-win', fen: '8/8/8/8/P4k2/8/8/6K1 w - - 0 1', side: 'w', goal: 'win', title: 'Run', hint: 'Count before you push.', technique: 'The king is outside the square, so simply push.' },
      { id: 'sq-draw', fen: '8/8/8/8/P4k2/8/8/6K1 b - - 0 1', side: 'b', goal: 'draw', title: 'Catch', hint: 'Enter the square at once, on the diagonal.', technique: 'Step diagonally toward the promotion square.' },
      { id: 'sq-reti', fen: '7K/8/k1P5/7p/8/8/8/8 w - - 0 1', side: 'w', goal: 'draw', title: 'Réti’s study', hint: 'Move along the diagonal and create two threats.', technique: 'Kg7, Kf6 and then either Ke6 or Kg5 according to Black’s answer.' },
    ],
  },
  {
    id: 'triangulation', name: 'Triangulation and zugzwang', group: 'Pawn endings', rule: 'Lose a move on purpose so the opponent must move in the critical position.',
    text: ['In zugzwang every move makes the position worse.', 'A king with more free squares can use three moves to reach a square the rival reaches in two.', 'Mutual zugzwang: whoever moves loses ground. Count who arrives with the other to move.'],
    check: [{ q: 'When does triangulation work?', options: ['When your king has an extra route and the enemy king does not', 'Only with rooks on the board', 'Whenever pawns are blocked'], answer: 0, why: 'You need a spare path of different length while the other king is tied to fixed squares.' }],
    positions: [
      { id: 'tri-1', fen: '2k5/8/p1P5/P1K5/8/8/8/8 w - - 0 1', side: 'w', goal: 'win', title: 'Classic triangle', hint: 'You want this position with Black to move.', technique: 'Kd5, Kc4 or Kd4, and back to c5 or d6 when Black is out of step.' },
      { id: 'tri-trebuchet', fen: '8/8/8/2k5/3p4/3P1K2/8/8 w - - 0 1', side: 'w', goal: 'draw', title: 'Mutual zugzwang', hint: 'Approach so that Black has to move when the kings touch the pawns.', technique: 'Wait with the king until the black king commits, then attack the pawn at the same time.' },
    ],
  },
  {
    id: 'outside', name: 'Outside passed pawn', group: 'Pawn endings', rule: 'A passed pawn far from the other pawns decoys the enemy king.',
    text: ['Use the far pawn as bait: while the enemy king takes it, yours eats the rest.', 'Trade into a pawn ending only after counting the king walk.', 'Connected passed pawns protect each other; a king alone cannot take the rear one.'],
    check: [{ q: 'What is the main use of an outside passed pawn?', options: ['To promote at once', 'To pull the enemy king away from the other pawns', 'To give checks'], answer: 1, why: 'It costs the enemy king several moves to stop it.' }],
    positions: [
      { id: 'out-1', fen: '8/8/5k2/5p2/P4K2/6P1/8/8 w - - 0 1', side: 'w', goal: 'win', title: 'Decoy', hint: 'Push the a-pawn and go for f5.', technique: 'a5 pulls the king away, then Kxf5 and the g-pawn decides.' },
      { id: 'out-2', fen: '8/8/8/1p1k4/1P6/3K3P/8/8 w - - 0 1', side: 'w', goal: 'win', title: 'Far pawn against near pawn', hint: 'The h-pawn runs as a decoy.', technique: 'h4-h5 draws the king, then walk to b5.' },
    ],
  },
  {
    id: 'lucena', name: 'Lucena position', group: 'Rook endings', rule: 'King in front of the pawn on the seventh, enemy king cut off: build a bridge.',
    text: ['The winning side’s king stands on the promotion square, the rook cuts off the enemy king by at least one file.', 'Bring the rook to the fourth rank. It will block the checks from behind.', 'Step out with the king and interpose when the checks reach the fourth rank.'],
    check: [{ q: 'On which rank does the rook build the bridge?', options: ['Second', 'Fourth', 'Sixth'], answer: 1, why: 'From the fourth rank it can block a check on the fifth step of the king’s walk with support from the king.' }],
    positions: [
      { id: 'luc-1', fen: '1K1k4/1P6/8/8/8/8/r7/2R5 w - - 0 1', side: 'w', goal: 'win', title: 'Build the bridge', hint: 'First push the king further, then Rc4.', technique: 'Rd1+, Rd4, Kc7, and the rook blocks the last check.' },
      { id: 'luc-2', fen: '3K4/3P1k2/8/8/8/8/2r5/4R3 w - - 0 1', side: 'w', goal: 'win', title: 'Centre pawn', hint: 'Drive the king one file away, then go to the fourth rank.', technique: 'Rf1+, Rf4, Ke7 and so on.' },
    ],
  },
  {
    id: 'philidor', name: 'Philidor position', group: 'Rook endings', rule: 'Hold the sixth rank until the pawn steps on it, then check from behind.',
    text: ['The defending king stands on the promotion square or next to it.', 'The rook on the sixth rank keeps the enemy king from advancing.', 'As soon as the pawn moves to the sixth, the king has no shelter: go to the first rank and check.'],
    check: [{ q: 'When does the defender’s rook leave the sixth rank?', options: ['At once', 'When the pawn advances to the sixth', 'Never'], answer: 1, why: 'Only then does the attacking king lose its shelter from checks behind.' }],
    positions: [
      { id: 'phi-1', fen: '4k3/7R/r7/3KP3/8/8/8/8 b - - 0 1', side: 'b', goal: 'draw', title: 'Third-rank defence', hint: 'Stay on the sixth rank.', technique: 'Wait on the a6-h6 line. After e6, go Ra1 and check from behind.' },
      { id: 'phi-2', fen: '4k3/R7/7r/4P3/4K3/8/8/8 b - - 0 1', side: 'b', goal: 'draw', title: 'From the other wing', hint: 'Nothing changes: the sixth rank.', technique: 'Pass with the rook until the pawn moves.' },
    ],
  },
  {
    id: 'vancura', name: 'Vancura defence', group: 'Rook endings', rule: 'Against a rook pawn on the sixth, attack it from the side and check when the king approaches.',
    text: ['The attacker’s rook stands in front of its own pawn and cannot move away without losing it.', 'The defending rook attacks the pawn along the sixth rank.', 'When the king protects the pawn, check from the side, then return to the sixth rank.'],
    check: [{ q: 'From where does the defender’s rook attack the a6-pawn?', options: ['From behind on a1', 'From the side, on the sixth rank', 'From the eighth rank'], answer: 1, why: 'Side attacks keep the rook on a8 tied up and allow lateral checks.' }],
    positions: [
      { id: 'van-1', fen: 'R7/6k1/P4r2/8/1K6/8/8/8 b - - 0 1', side: 'b', goal: 'draw', title: 'Hold the Vancura', hint: 'Keep the rook on the sixth rank, the king on g7 or h7.', technique: 'When the king attacks or protects along the b-file, check from the side and come back.' },
    ],
  },
  {
    id: 'rpr', name: 'Rook and pawn against rook', group: 'Rook endings', rule: 'Cut the king off along a file; the further the cut, the better the winning chances.',
    text: ['With the defending king cut off and your pawn advanced, you usually reach Lucena.', 'The defender wants checking distance: at least three files between rook and pawn.', 'Short side for the king, long side for the rook.'],
    check: [{ q: 'The defending king must choose a side of the pawn. Which?', options: ['The long side', 'The short side', 'It does not matter'], answer: 1, why: 'The rook needs the long side for checks with enough distance.' }],
    positions: [
      { id: 'rpr-win', fen: '8/5k2/8/2KP4/8/8/7r/4R3 w - - 0 1', side: 'w', goal: 'win', title: 'King cut off', hint: 'Your rook already keeps the king away. Advance with the king in front.', technique: 'Keep the cut on the e-file, walk with the king and pawn, reach Lucena.' },
      { id: 'rpr-draw', fen: '5k2/R7/4K3/4P3/8/8/8/7r b - - 0 1', side: 'b', goal: 'draw', title: 'When the sixth rank is lost', hint: 'You threaten nothing and Ra8+ is coming. Gain time with the rook first.', technique: 'Attack the pawn from behind with Re1, or check at once. After Ra8+ Kg7 the king stands on the short side and the rook keeps the long side.' },
    ],
  },
  {
    id: 'bishops', name: 'Bishop endings', group: 'Minor pieces', rule: 'The defender needs the king in front of the pawn on a square the bishop cannot control.',
    text: ['Same-coloured bishops: a blocked pawn is drawn if the defending king reaches a square of the other colour in front of it.', 'Put your pawns on the opposite colour of your own bishop.', 'The wrong rook pawn: bishop and rook pawn cannot win if the bishop does not control the promotion square.'],
    check: [{ q: 'White has a light-squared bishop and an a-pawn (a8 is a light square). The black king is on a8. Result?', options: ['Win', 'Draw'], answer: 0, why: 'a8 is light, so this is the right bishop and the king can be driven out.' }],
    positions: [
      { id: 'bis-wrong', fen: '8/1k6/8/P7/2K5/8/8/2B5 b - - 0 1', side: 'b', goal: 'draw', title: 'Wrong rook pawn', hint: 'Go to the corner and stay there.', technique: 'a8 is a light square and the bishop is dark: nothing can drive you out.' },
      { id: 'bis-right', fen: '1k6/8/K7/P7/8/8/8/5B2 w - - 0 1', side: 'w', goal: 'win', title: 'Right rook pawn', hint: 'Push the king away from the corner first.', technique: 'Use the bishop to control b8 or a8, then advance.' },
      { id: 'bis-same', fen: '3k4/8/2KP4/8/8/8/5b2/2B5 b - - 0 1', side: 'b', goal: 'draw', title: 'Same-coloured bishops', hint: 'White wants Bg5+ followed by d7. There is exactly one defence.', technique: 'Bh4 keeps control of the d8-h4 diagonal. Guard the squares in front of the pawn from a distance.' },
    ],
  },
  {
    id: 'ocb', name: 'Opposite-coloured bishops', group: 'Minor pieces', rule: 'Even two extra pawns may not win: the defender blockades on his bishop’s colour.',
    text: ['The defender sets up a fortress on the squares of his own bishop.', 'Two connected pawns win only if the attacker keeps them flexible.', 'The further apart the pawns are, the harder the blockade.'],
    check: [{ q: 'You defend two pawns down with opposite-coloured bishops. On which squares do you blockade?', options: ['Squares of your own bishop’s colour', 'Squares of the enemy bishop’s colour'], answer: 0, why: 'The enemy bishop can never challenge those squares.' }],
    positions: [
      { id: 'ocb-draw', fen: '3k4/8/3PKP2/8/8/3b4/8/2B5 b - - 0 1', side: 'b', goal: 'draw', title: 'Two pawns down', hint: 'f7 is coming. Stop it with tempo.', technique: 'Bc4+ is the only move: it gains time and takes control of f7. The blockade on light squares holds.' },
      { id: 'ocb-one', fen: '3k4/8/2KP4/8/5B2/8/8/5b2 b - - 0 1', side: 'b', goal: 'draw', title: 'One pawn is not enough', hint: 'Keep control of d7.', technique: 'Your bishop guards the light square d7 for ever.' },
    ],
  },
  {
    id: 'knights', name: 'Knight endings', group: 'Minor pieces', rule: 'Knight endings are like pawn endings: an active king and a far passed pawn decide.',
    text: ['A knight is worst against rook pawns.', 'The knight cannot lose a tempo: it always changes square colour.', 'A knight stops a pawn on the seventh if it reaches the right square; near the edge it may fail.'],
    check: [{ q: 'Which pawn is the hardest for a knight to stop?', options: ['A centre pawn', 'A bishop pawn', 'A rook pawn'], answer: 2, why: 'At the edge the knight has fewer squares for its circuit.' }],
    positions: [
      { id: 'kn-hold', fen: '8/8/1P6/K7/8/3n4/8/6k1 b - - 0 1', side: 'b', goal: 'draw', title: 'Stop the pawn alone', hint: 'The king is too far away. The knight has to do it.', technique: 'Bring the knight in front of the pawn or to a square from which a fork wins it after promotion.' },
      { id: 'kn-win', fen: '5k2/8/5PK1/8/8/8/8/4N3 w - - 0 1', side: 'w', goal: 'win', title: 'Knight helps the pawn', hint: 'Bring the knight to a square that takes g8 or e8 away.', technique: 'The king supports the pawn, the knight controls the blocking squares.' },
    ],
  },
  {
    id: 'queens', name: 'Queen endings', group: 'Queen endings', rule: 'Queen against a pawn on the seventh wins, except against rook and bishop pawns when the king is far.',
    text: ['Give checks and pins to force the enemy king in front of its pawn. Each time it blocks, your king gets one step closer.', 'With a rook pawn, the blocking king is stalemated.', 'With a bishop pawn, the king goes to the corner and lets the pawn be taken with stalemate.'],
    check: [{ q: 'Queen against a pawn on the seventh, your king is far. Which pawn draws?', options: ['Centre pawn', 'Knight pawn', 'Bishop or rook pawn'], answer: 2, why: 'Both allow stalemate defences in the corner.' }],
    positions: [
      { id: 'q-win', fen: '8/8/8/8/8/6K1/3pk3/Q7 w - - 0 1', side: 'w', goal: 'win', title: 'Against a centre pawn', hint: 'Force the king in front of its pawn, then approach.', technique: 'Zigzag with checks until the king must step to d1.' },
      { id: 'q-draw', fen: '8/8/8/8/Q6K/8/2pk4/8 b - - 0 1', side: 'b', goal: 'draw', title: 'Save the bishop pawn', hint: 'The corner is your friend.', technique: 'Use the stalemate trick: after Qb3+ go to a1.' },
    ],
  },
  {
    id: 'complex', name: 'Theoretical endings', group: 'Queen endings', rule: 'Know the result first, then the method.',
    text: ['Queen against rook is won, but the third-rank defence needs precise play.', 'Rook against bishop is usually drawn: the king goes to the corner of the opposite colour to the bishop.', 'Two minor pieces without pawns often draw; a single pawn changes everything.'],
    check: [{ q: 'Rook against bishop, no pawns. Where should the defending king go?', options: ['To a corner of the bishop’s colour', 'To a corner of the opposite colour to the bishop', 'To the centre'], answer: 1, why: 'There the bishop can block the rook’s check on the edge, and stalemate ideas save the draw.' }],
    positions: [
      { id: 'cx-qr', fen: '8/8/8/3k4/3r4/8/8/3QK3 w - - 0 1', side: 'w', goal: 'win', title: 'Queen against rook', hint: 'Separate king and rook, then look for forks.', technique: 'Drive the king to the edge and use zugzwang to win the rook.' },
      { id: 'cx-rb', fen: '6k1/8/6K1/8/8/8/1R6/4b3 b - - 0 1', side: 'b', goal: 'draw', title: 'Rook against bishop', hint: 'h8 has the colour of your bishop. That is the dangerous corner.', technique: 'Leave at once with Kf8 and head for a corner of the other colour.' },
    ],
  },
]
export const endgamePositions = () => ENDGAMES.flatMap((t) => t.positions.map((p) => ({ ...p, topic: t })))
