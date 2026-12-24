'use strict';

// 12 Curated Tactical Fleet-Hunting Practice Puzzles for Anti-Cheat Battleship.
// Categories: 'target' (4), 'parity' (4), 'endgame' (4).
// Every puzzle uses a verified legal 5-ship fleet and public preset shots.
const BattleshipClassics = (() => {
  const CATEGORIES = [
    { id: 'target', labelKey: 'studyCatTarget' },
    { id: 'parity', labelKey: 'studyCatParity' },
    { id: 'endgame', labelKey: 'studyCatEndgame' }
  ];

  const PUZZLES = [
    // === Category 1: Target & Finish (4) ===
    {
      id: 'target-1',
      category: 'target',
      title: { en: 'Center Crossfire', 'zh-TW': '中央命中定位' },
      desc: {
        en: 'One hit at F5 with misses directly above and below. Which way must the ship run?',
        'zh-TW': 'F5 命中且上下皆落空，艦艇必為水平方向，找出最佳追擊格。'
      },
      ships: [
        { id: 'carrier', r: 4, c: 3, dir: 'H' },
        { id: 'battleship', r: 0, c: 1, dir: 'H' },
        { id: 'cruiser', r: 7, c: 1, dir: 'V' },
        { id: 'submarine', r: 1, c: 8, dir: 'V' },
        { id: 'destroyer', r: 8, c: 7, dir: 'H' }
      ],
      shots: [[3, 5], [5, 5], [4, 5]],
      bestShots: [[4, 4], [4, 6]]
    },
    {
      id: 'target-2',
      category: 'target',
      title: { en: 'Two-Hit Corridor', 'zh-TW': '雙命中延伸鎖定' },
      desc: {
        en: 'Two vertical hits at C3 and C4 with a miss at C1. Extend along the open side.',
        'zh-TW': 'C3、C4 連續垂直命中且 C1 落空，往空間更寬裕的一側延伸追擊。'
      },
      ships: [
        { id: 'carrier', r: 1, c: 2, dir: 'V' },
        { id: 'battleship', r: 0, c: 5, dir: 'H' },
        { id: 'cruiser', r: 7, c: 6, dir: 'H' },
        { id: 'submarine', r: 4, c: 8, dir: 'V' },
        { id: 'destroyer', r: 9, c: 0, dir: 'H' }
      ],
      shots: [[0, 2], [2, 2], [3, 2]],
      bestShots: [[4, 2]]
    },
    {
      id: 'target-3',
      category: 'target',
      title: { en: 'Corner Pin', 'zh-TW': '邊角壓制追擊' },
      desc: {
        en: 'Hit at A1 and miss at A2. Only one legal direction remains.',
        'zh-TW': 'A1 命中而 A2 落空，角落艦艇只剩唯一合法延伸方向。'
      },
      ships: [
        { id: 'carrier', r: 0, c: 0, dir: 'H' },
        { id: 'battleship', r: 5, c: 4, dir: 'V' },
        { id: 'cruiser', r: 2, c: 7, dir: 'H' },
        { id: 'submarine', r: 6, c: 0, dir: 'V' },
        { id: 'destroyer', r: 9, c: 7, dir: 'H' }
      ],
      shots: [[1, 0], [0, 0]],
      bestShots: [[0, 1]]
    },
    {
      id: 'target-4',
      category: 'target',
      title: { en: 'Parallel Ship Split', 'zh-TW': '雙艦相鄰拆解' },
      desc: {
        en: 'F4 and F5 are both hits, bounded by misses at F3 and F6, yet nothing sank! Think sideways.',
        'zh-TW': 'F4 與 F5 皆命中且上下 F3、F6 落空卻未擊沉——代表絕非垂直驅逐艦，必為兩艘橫向艦艇！'
      },
      ships: [
        { id: 'carrier', r: 3, c: 4, dir: 'H' },
        { id: 'battleship', r: 4, c: 4, dir: 'H' },
        { id: 'cruiser', r: 0, c: 0, dir: 'V' },
        { id: 'submarine', r: 7, c: 1, dir: 'H' },
        { id: 'destroyer', r: 8, c: 8, dir: 'V' }
      ],
      shots: [[2, 5], [5, 5], [3, 5], [4, 5]],
      bestShots: [[3, 4], [3, 6], [4, 4], [4, 6]]
    },

    // === Category 2: Parity Hunt (4) ===
    {
      id: 'parity-1',
      category: 'parity',
      title: { en: 'Center Density Opening', 'zh-TW': '開局中心高密度點' },
      desc: {
        en: 'Fresh 10×10 ocean. Where do the most legal ship placements overlap with parity?',
        'zh-TW': '全新 10×10 海域，結合棋盤奇偶性，哪一格擁有最高艦隊覆蓋機率？'
      },
      ships: [
        { id: 'carrier', r: 4, c: 2, dir: 'H' },
        { id: 'battleship', r: 0, c: 5, dir: 'V' },
        { id: 'cruiser', r: 7, c: 4, dir: 'H' },
        { id: 'submarine', r: 2, c: 1, dir: 'V' },
        { id: 'destroyer', r: 8, c: 8, dir: 'H' }
      ],
      shots: [],
      bestShots: [[4, 4], [5, 5]]
    },
    {
      id: 'parity-2',
      category: 'parity',
      title: { en: 'Carrier 5-Cell Channel', 'zh-TW': '五格航母通道搜捕' },
      desc: {
        en: 'Only the 5-cell Carrier remains. Eliminate narrow pockets and strike the central parity hub.',
        'zh-TW': '場上僅剩 5 格航空母艦，排除狹小死角，瞄準最大通道中心。'
      },
      ships: [
        { id: 'carrier', r: 5, c: 4, dir: 'H' },
        { id: 'battleship', r: 0, c: 0, dir: 'H' },
        { id: 'cruiser', r: 2, c: 0, dir: 'H' },
        { id: 'submarine', r: 0, c: 9, dir: 'V' },
        { id: 'destroyer', r: 9, c: 0, dir: 'H' }
      ],
      shots: [
        [0, 0], [0, 1], [0, 2], [0, 3],
        [2, 0], [2, 1], [2, 2],
        [0, 9], [1, 9], [2, 9],
        [9, 0], [9, 1],
        [4, 2], [6, 2], [3, 6], [8, 6], [1, 5]
      ],
      bestShots: [[5, 3], [5, 5]]
    },
    {
      id: 'parity-3',
      category: 'parity',
      title: { en: 'Diagonal Parity Sieve', 'zh-TW': '對角線奇偶篩網' },
      desc: {
        en: 'Only the 3-cell Cruiser survives. Use misses to pinpoint the highest-density parity cell.',
        'zh-TW': '僅剩 3 格巡洋艦，利用已知落空點與奇偶篩網找出最高密度格。'
      },
      ships: [
        { id: 'carrier', r: 0, c: 0, dir: 'V' },
        { id: 'battleship', r: 0, c: 2, dir: 'H' },
        { id: 'cruiser', r: 3, c: 6, dir: 'V' },
        { id: 'submarine', r: 7, c: 2, dir: 'H' },
        { id: 'destroyer', r: 9, c: 7, dir: 'H' }
      ],
      shots: [
        [0, 0], [1, 0], [2, 0], [3, 0], [4, 0],
        [0, 2], [0, 3], [0, 4], [0, 5],
        [7, 2], [7, 3], [7, 4],
        [9, 7], [9, 8],
        [2, 4], [4, 3], [6, 6], [5, 8], [1, 7], [8, 5]
      ],
      bestShots: [[3, 5], [5, 5]]
    },
    {
      id: 'parity-4',
      category: 'parity',
      title: { en: 'Destroyer Quadrant', 'zh-TW': '驅逐艦象限搜捕' },
      desc: {
        en: 'Four ships sunk; only the 2-cell Destroyer hides in the open eastern water.',
        'zh-TW': '四艦已沉，僅剩 2 格驅逐艦潛伏在東側海域，以棋盤奇偶鎖定核心格。'
      },
      ships: [
        { id: 'carrier', r: 0, c: 0, dir: 'H' },
        { id: 'battleship', r: 2, c: 0, dir: 'H' },
        { id: 'cruiser', r: 4, c: 0, dir: 'H' },
        { id: 'submarine', r: 6, c: 0, dir: 'H' },
        { id: 'destroyer', r: 5, c: 6, dir: 'H' }
      ],
      shots: [
        [0, 0], [0, 1], [0, 2], [0, 3], [0, 4],
        [2, 0], [2, 1], [2, 2], [2, 3],
        [4, 0], [4, 1], [4, 2],
        [6, 0], [6, 1], [6, 2],
        [1, 6], [3, 5], [3, 8], [7, 5], [7, 8], [8, 2], [9, 6], [5, 3]
      ],
      bestShots: [[4, 4], [4, 6], [5, 5], [5, 7]]
    },

    // === Category 3: Endgame Sweep (4) ===
    {
      id: 'endgame-1',
      category: 'endgame',
      title: { en: 'Last Battleship Squeeze', 'zh-TW': '戰艦殘局封口' },
      desc: {
        en: 'Only the 4-cell Battleship remains, hit at D6. Misses block horizontal length 4.',
        'zh-TW': '僅剩 4 格戰艦且 D6 已命中，水平方向寬度不足 4 格，必為垂直擺放！'
      },
      ships: [
        { id: 'carrier', r: 0, c: 0, dir: 'H' },
        { id: 'battleship', r: 4, c: 3, dir: 'V' },
        { id: 'cruiser', r: 0, c: 7, dir: 'H' },
        { id: 'submarine', r: 9, c: 0, dir: 'H' },
        { id: 'destroyer', r: 9, c: 8, dir: 'H' }
      ],
      shots: [
        [0, 0], [0, 1], [0, 2], [0, 3], [0, 4],
        [0, 7], [0, 8], [0, 9],
        [9, 0], [9, 1], [9, 2],
        [9, 8], [9, 9],
        [5, 1], [5, 5], [5, 3]
      ],
      bestShots: [[4, 3], [6, 3]]
    },
    {
      id: 'endgame-2',
      category: 'endgame',
      title: { en: 'Twin 3-Cell Finale', 'zh-TW': '雙三格艦殘局' },
      desc: {
        en: 'Cruiser (3) and Submarine (3) remain. Hit at H4 with misses at H3, G4, and J4 — only vertical fits!',
        'zh-TW': '場上剩兩艘 3 格艦，H4 命中且 H3、G4、J4 落空，橫向裝不下 3 格艦，必為垂直方向！'
      },
      ships: [
        { id: 'carrier', r: 0, c: 0, dir: 'H' },
        { id: 'battleship', r: 2, c: 0, dir: 'H' },
        { id: 'cruiser', r: 3, c: 7, dir: 'V' },
        { id: 'submarine', r: 7, c: 4, dir: 'H' },
        { id: 'destroyer', r: 9, c: 0, dir: 'H' }
      ],
      shots: [
        [0, 0], [0, 1], [0, 2], [0, 3], [0, 4],
        [2, 0], [2, 1], [2, 2], [2, 3],
        [9, 0], [9, 1],
        [2, 7], [3, 6], [3, 9], [3, 7]
      ],
      bestShots: [[4, 7], [5, 7]]
    },
    {
      id: 'endgame-3',
      category: 'endgame',
      title: { en: 'Pocket Elimination', 'zh-TW': '盲區排除收網' },
      desc: {
        en: 'Only the 3-cell Submarine is left. Ignore 2-cell gaps and fire into the surviving 3-cell lane.',
        'zh-TW': '僅剩 3 格潛水艇，排除所有裝不下 3 格的小縫隙，直擊唯一高機率走廊。'
      },
      ships: [
        { id: 'carrier', r: 0, c: 0, dir: 'V' },
        { id: 'battleship', r: 0, c: 9, dir: 'V' },
        { id: 'cruiser', r: 9, c: 0, dir: 'H' },
        { id: 'submarine', r: 5, c: 4, dir: 'H' },
        { id: 'destroyer', r: 0, c: 4, dir: 'H' }
      ],
      shots: [
        [0, 0], [1, 0], [2, 0], [3, 0], [4, 0],
        [0, 9], [1, 9], [2, 9], [3, 9],
        [9, 0], [9, 1], [9, 2],
        [0, 4], [0, 5],
        [2, 2], [2, 5], [2, 7], [4, 2], [4, 7],
        [6, 2], [6, 7], [7, 4], [8, 6], [3, 4]
      ],
      bestShots: [[5, 3], [5, 5]]
    },
    {
      id: 'endgame-4',
      category: 'endgame',
      title: { en: 'Final Destroyer Trap', 'zh-TW': '終局驅逐艦絕殺' },
      desc: {
        en: 'One 2-cell Destroyer left, hit at H8 with a miss at H7 and G8. Find the two remaining live neighbors.',
        'zh-TW': '終局僅剩 2 格驅逐艦，H8 命中且 H7、G8 落空，鎖定唯二可能延伸點！'
      },
      ships: [
        { id: 'carrier', r: 0, c: 0, dir: 'H' },
        { id: 'battleship', r: 2, c: 0, dir: 'H' },
        { id: 'cruiser', r: 4, c: 0, dir: 'H' },
        { id: 'submarine', r: 6, c: 0, dir: 'H' },
        { id: 'destroyer', r: 7, c: 7, dir: 'V' }
      ],
      shots: [
        [0, 0], [0, 1], [0, 2], [0, 3], [0, 4],
        [2, 0], [2, 1], [2, 2], [2, 3],
        [4, 0], [4, 1], [4, 2],
        [6, 0], [6, 1], [6, 2],
        [6, 7], [7, 6], [7, 7]
      ],
      bestShots: [[8, 7], [7, 8]]
    }
  ];

  function getById(id) {
    return PUZZLES.find(p => p.id === id) || null;
  }

  return {
    CATEGORIES,
    PUZZLES,
    getById
  };
})();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = BattleshipClassics;
}
