import { Position, Snake } from "./types";
import { createRandomBrain } from "./neuroevolution";

export const INPUT_SIZE = 29;
export const HIDDEN_SIZE = 15;
export const OUTPUT_SIZE = 3;

export function getRandomFoodPosition(body: Position[], gridSize: number): Position {
  const bodySet = new Set(body.map((b) => `${b.x},${b.y}`));

  // Random sampling: ~97% de chance de acertar de primeira num grid 20x20 com <30 ocupados
  for (let attempt = 0; attempt < 30; attempt++) {
    const x = Math.floor(Math.random() * gridSize);
    const y = Math.floor(Math.random() * gridSize);
    if (!bodySet.has(`${x},${y}`)) {
      return { x, y };
    }
  }

  // Fallback: varredura completa (raro)
  for (let x = 0; x < gridSize; x++) {
    for (let y = 0; y < gridSize; y++) {
      if (!bodySet.has(`${x},${y}`)) {
        return { x, y };
      }
    }
  }

  return { x: -1, y: -1 };
}

export function initializeSnake(id: string, gridSize: number, brain = createRandomBrain(INPUT_SIZE, HIDDEN_SIZE, OUTPUT_SIZE)): { snake: Snake, food: Position } {
  // Place snake in center-ish region and moving in random or set direction
  const centerX = Math.floor(gridSize / 2);
  const centerY = Math.floor(gridSize / 2);
  
  // body starts with length 3
  const body: Position[] = [
    { x: centerX, y: centerY },
    { x: centerX - 1, y: centerY },
    { x: centerX - 2, y: centerY },
  ];

  const snake: Snake = {
    id,
    body,
    direction: 1, // Start moving to the Right (dir=1)
    alive: true,
    score: 0,
    movesSurvived: 0,
    movesLeft: 300,
    fitness: 0,
    brain,
    foodProximityBonus: 0,
    explorationBonus: 0,
    visitedCells: new Set(),
    movesSinceLastFood: 0,
  };

  const food = getRandomFoodPosition(body, gridSize);

  return { snake, food };
}

// Improved Anti-Bypass / Anti-Cheat loop detection algorithm
// Detects if a snake is repeating movement cycles to artificially inflate survival time (fitness)
export function detectBypass(pathHistory: string[]): { isBypass: boolean; reason: string } {
  if (pathHistory.length < 8) return { isBypass: false, reason: "" };

  // 1. Visit limit check: Has the snake visited the exact same coordinate 4 times without eating food?
  const visitedCounts: Record<string, number> = {};
  for (const pos of pathHistory) {
    visitedCounts[pos] = (visitedCounts[pos] || 0) + 1;
    if (visitedCounts[pos] >= 4) {
      return { isBypass: true, reason: "Circuito Repetitivo (Anti-Trapaça)" };
    }
  }

  // 2. Unique cells coverage ratio: if the snake revisits too many cells without finding food
  if (pathHistory.length > 50) {
    const uniqueCells = new Set(pathHistory).size;
    const coverageRatio = uniqueCells / pathHistory.length;
    if (coverageRatio < 0.3) {
      return {
        isBypass: true,
        reason: `Baixa Cobertura (${(coverageRatio * 100).toFixed(0)}% únicas)`
      };
    }
  }

  // 3. Oscillation detection: ABAB pattern (2-position back-and-forth)
  if (pathHistory.length >= 6) {
    const n = pathHistory.length - 1;
    if (pathHistory[n] === pathHistory[n-2] &&
        pathHistory[n-1] === pathHistory[n-3] &&
        pathHistory[n] !== pathHistory[n-1]) {
      return { isBypass: true, reason: "Oscilação 2-passos" };
    }
  }

  // 4. Oscillation detection: ABCABC pattern (3-position cycle)
  if (pathHistory.length >= 8) {
    const n = pathHistory.length - 1;
    if (pathHistory[n] === pathHistory[n-3] &&
        pathHistory[n-1] === pathHistory[n-4] &&
        pathHistory[n-2] === pathHistory[n-5] &&
        pathHistory[n] !== pathHistory[n-1]) {
      return { isBypass: true, reason: "Oscilação 3-passos" };
    }
  }

  // 5. Scan backwards to find all indices where the snake visited the current position before.
  // This detects loops of any size (even large ones that exceed the standard 4-16 bounds).
  const latest = pathHistory[pathHistory.length - 1];
  
  for (let i = pathHistory.length - 2; i >= 0; i--) {
    if (pathHistory[i] === latest) {
      const loopLength = pathHistory.length - 1 - i;
      
      // A valid cycle loop in a 2D grid must be at least 4 steps (e.g. Up, Right, Down, Left).
      if (loopLength >= 4) {
        // For short loops (4-8), we require it to repeat at least twice (3 cycles total)
        // to avoid false positives from temporary snake maneuvers.
        // For larger loops (>8), repeating once (2 cycles total) is enough evidence of infinite looping.
        const requiredRepetitions = loopLength <= 8 ? 2 : 1;
        const requiredHistoryLength = loopLength * (requiredRepetitions + 1);
        
        if (pathHistory.length >= requiredHistoryLength) {
          let isLoopRepeating = true;
          // Verify all repetitions match the pattern
          for (let r = 1; r <= requiredRepetitions; r++) {
            for (let j = 0; j < loopLength; j++) {
              const currentIdx = pathHistory.length - loopLength + j;
              const prevIdx = currentIdx - r * loopLength;
              if (pathHistory[currentIdx] !== pathHistory[prevIdx]) {
                isLoopRepeating = false;
                break;
              }
            }
            if (!isLoopRepeating) break;
          }
          
          if (isLoopRepeating) {
            return { 
              isBypass: true, 
              reason: `Looping de ${loopLength} passos` 
            };
          }
        }
      }
    }
  }

  return { isBypass: false, reason: "" };
}

// Generates a secure synchronous checksum (signature) for snake weights & stats
export function generateSnakeSignature(snake: any): string {
  const payload = {
    score: snake.score,
    fitness: snake.fitness,
    brain: {
      weights1: snake.brain.weights1,
      biases1: snake.brain.biases1,
      weights2: snake.brain.weights2,
      biases2: snake.brain.biases2,
    },
  };
  const payloadStr = JSON.stringify(payload);
  const salt = "snake-neuroevolution-secure-salt-key-2026";
  const fullStr = payloadStr + salt;
  
  // Hash 1: FNV-1a (32-bit FNV-1a hash)
  let h1 = 0x811c9dc5;
  for (let i = 0; i < fullStr.length; i++) {
    h1 ^= fullStr.charCodeAt(i);
    h1 = Math.imul(h1, 16777619);
  }
  
  // Hash 2: DJB2 (32-bit DJB2 hash)
  let h2 = 5381;
  for (let i = 0; i < fullStr.length; i++) {
    h2 = (h2 * 33) ^ fullStr.charCodeAt(i);
  }
  
  // Hash 3: SDBM (32-bit SDBM hash)
  let h3 = 0;
  for (let i = 0; i < fullStr.length; i++) {
    h3 = fullStr.charCodeAt(i) + (h3 << 6) + (h3 << 16) - h3;
  }

  const part1 = (h1 >>> 0).toString(16).padStart(8, '0');
  const part2 = (h2 >>> 0).toString(16).padStart(8, '0');
  const part3 = (h3 >>> 0).toString(16).padStart(8, '0');
  
  return `${part1}-${part2}-${part3}`;
}

// Verifies a snake's integrity by checking if its signature matches the data
export function verifySnakeSignature(snake: any): boolean {
  if (!snake || typeof snake !== 'object') return false;
  if (!snake.signature) return false;
  
  const { signature, ...snakeData } = snake;
  const computed = generateSnakeSignature(snakeData);
  return computed === signature;
}

