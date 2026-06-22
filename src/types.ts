export interface Position {
  x: number;
  y: number;
}

export interface NeuralNetwork {
  weights1: number[][]; // From Input to Hidden (hiddenSize x inputSize)
  biases1: number[];    // Biases for Hidden layer
  weights2: number[][]; // From Hidden to Output (outputSize x hiddenSize)
  biases2: number[];    // Biases for Output layer
  
  // Weights structure representation (for visual rendering of node linkages)
  inputSize: number;
  hiddenSize: number;
  outputSize: number;
}

export interface Snake {
  id: string;
  body: Position[];
  direction: number; // 0: Up (0,-1), 1: Right (1,0), 2: Down (0,1), 3: Left (-1,0)
  alive: boolean;
  score: number;
  movesSurvived: number;
  movesLeft: number; // To prevent infinite looping
  fitness: number;
  brain: NeuralNetwork;
  pathHistory?: string[]; // Head position history to prevent looping
  bypassDetected?: boolean; // Flagged if bypasses objective
  bypassReason?: string; // Reason for detection
  foodProximityBonus?: number; // Accumulated bonus for being near food
  explorationBonus?: number; // Accumulated bonus for visiting new cells
  visitedCells?: Set<string>; // All unique cells visited in lifetime
  movesSinceLastFood?: number; // Steps since last food eaten (for hunger sensing)
}

export interface GenerationLog {
  generation: number;
  bestScore: number;
  avgScore: number;
  bestFitness: number;
  avgFitness: number;
  populationSize: number;
  timestamp: string;
}

export interface SimulationState {
  currentGen: number;
  populationSize: number;
  activeSnakesCount: number;
  bestScoreEver: number;
  bestScoreCurrentGen: number;
  speed: number; // fast forward multiplier (1, 2, 5, 10, 20, 50, 100, 1000)
  mutationRate: number;
  gridSize: number; // 20x20 e.g.
}
