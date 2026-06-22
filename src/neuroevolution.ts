import { NeuralNetwork, Position, Snake } from "./types";

// Random normal distribution using Box-Muller transform
export function randomGaussian(mean = 0, stdDev = 0.1): number {
  let u = 0, v = 0;
  while (u === 0) u = Math.random(); // Converting [0,1) to (0,1)
  while (v === 0) v = Math.random();
  const num = Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
  return num * stdDev + mean;
}

// Generate random weight value
function getRandomWeight(): number {
  return randomGaussian(0, 0.5); // centered around 0 with reasonable spread
}

export function createRandomBrain(inputSize: number, hiddenSize: number, outputSize: number): NeuralNetwork {
  const weights1: number[][] = [];
  const biases1: number[] = [];
  const weights2: number[][] = [];
  const biases2: number[] = [];

  // Input -> Hidden
  for (let i = 0; i < hiddenSize; i++) {
    const row: number[] = [];
    for (let j = 0; j < inputSize; j++) {
      row.push(getRandomWeight());
    }
    weights1.push(row);
    biases1.push(getRandomWeight());
  }

  // Hidden -> Output
  for (let i = 0; i < outputSize; i++) {
    const row: number[] = [];
    for (let j = 0; j < hiddenSize; j++) {
      row.push(getRandomWeight());
    }
    weights2.push(row);
    biases2.push(getRandomWeight());
  }

  return {
    weights1,
    biases1,
    weights2,
    biases2,
    inputSize,
    hiddenSize,
    outputSize,
  };
}

// Activation functions
function tanh(x: number): number {
  return Math.tanh(x);
}

function leakyRelu(x: number): number {
  return x > 0 ? x : 0.01 * x;
}

// Forward propagation: feedforward calculations
let forwardCallCount = 0;
export function forward(brain: NeuralNetwork, inputs: number[]): number[] {
  forwardCallCount++;
  if (forwardCallCount <= 3) {
    console.log(`[forward] #${forwardCallCount} inputs:`, inputs.map(v => v.toFixed(3)));
  }

  // Layer 1 (Hidden) — Leaky ReLU
  const hidden: number[] = [];
  for (let i = 0; i < brain.hiddenSize; i++) {
    let sum = brain.biases1[i];
    for (let j = 0; j < brain.inputSize; j++) {
      sum += inputs[j] * brain.weights1[i][j];
    }
    hidden.push(leakyRelu(sum));
  }

  // Layer 2 (Output) — Tanh for [-1, 1] bounded decisions
  const outputs: number[] = [];
  for (let i = 0; i < brain.outputSize; i++) {
    let sum = brain.biases2[i];
    for (let j = 0; j < brain.hiddenSize; j++) {
      sum += hidden[j] * brain.weights2[i][j];
    }
    outputs.push(tanh(sum));
  }

  if (forwardCallCount <= 3) {
    console.log(`[forward] #${forwardCallCount} outputs:`, outputs.map(v => v.toFixed(3)));
  }

  return outputs;
}

// Mutates a neural network
let mutateCount = 0;
export function mutate(brain: NeuralNetwork, rate: number): NeuralNetwork {
  mutateCount++;
  if (mutateCount <= 3) {
    console.log(`[mutate] #${mutateCount} rate=${rate.toFixed(4)}`);
  }

  const customCopy = <T>(obj: T): T => JSON.parse(JSON.stringify(obj));
  
  const mutated: NeuralNetwork = {
    weights1: customCopy(brain.weights1),
    biases1: customCopy(brain.biases1),
    weights2: customCopy(brain.weights2),
    biases2: customCopy(brain.biases2),
    inputSize: brain.inputSize,
    hiddenSize: brain.hiddenSize,
    outputSize: brain.outputSize,
  };

  // Mutate Weight 1
  for (let i = 0; i < mutated.hiddenSize; i++) {
    for (let j = 0; j < mutated.inputSize; j++) {
      if (Math.random() < rate) {
        // Mutation can be standard addition (90%) or complete replacement (10%)
        if (Math.random() < 0.1) {
          mutated.weights1[i][j] = getRandomWeight();
        } else {
          mutated.weights1[i][j] += randomGaussian(0, 0.15);
        }
      }
    }
    if (Math.random() < rate) {
      mutated.biases1[i] += randomGaussian(0, 0.15);
    }
  }

  // Mutate Weight 2
  for (let i = 0; i < mutated.outputSize; i++) {
    for (let j = 0; j < mutated.hiddenSize; j++) {
      if (Math.random() < rate) {
        if (Math.random() < 0.1) {
          mutated.weights2[i][j] = getRandomWeight();
        } else {
          mutated.weights2[i][j] += randomGaussian(0, 0.15);
        }
      }
    }
    if (Math.random() < rate) {
      mutated.biases2[i] += randomGaussian(0, 0.15);
    }
  }

  return mutated;
}

// Selects an individual using Tournament Selection
function tournamentSelect(population: Snake[], tournamentSize: number): Snake {
  let best: Snake | null = null;
  let bestFitness = -Infinity;
  for (let i = 0; i < tournamentSize; i++) {
    const idx = Math.floor(Math.random() * population.length);
    const candidate = population[idx];
    if (candidate.fitness > bestFitness) {
      bestFitness = candidate.fitness;
      best = candidate;
    }
  }
  return best!;
}

// BLX-α (Blend Crossover) for real-valued genes
let crossoverCount = 0;
function blendCrossover(parentA: NeuralNetwork, parentB: NeuralNetwork, alpha: number): NeuralNetwork {
  crossoverCount++;
  if (crossoverCount <= 3) {
    console.log(`[crossover] #${crossoverCount} alpha=${alpha}`);
  }

  function blend(a: number, b: number): number {
    const minV = Math.min(a, b);
    const maxV = Math.max(a, b);
    const range = maxV - minV;
    const lower = minV - alpha * range;
    const upper = maxV + alpha * range;
    return Math.random() * (upper - lower) + lower;
  }

  const child: NeuralNetwork = {
    weights1: [],
    biases1: [],
    weights2: [],
    biases2: [],
    inputSize: parentA.inputSize,
    hiddenSize: parentA.hiddenSize,
    outputSize: parentA.outputSize,
  };

  for (let i = 0; i < child.hiddenSize; i++) {
    const row: number[] = [];
    for (let j = 0; j < child.inputSize; j++) {
      row.push(blend(parentA.weights1[i][j], parentB.weights1[i][j]));
    }
    child.weights1.push(row);
    child.biases1.push(blend(parentA.biases1[i], parentB.biases1[i]));
  }

  for (let i = 0; i < child.outputSize; i++) {
    const row: number[] = [];
    for (let j = 0; j < child.hiddenSize; j++) {
      row.push(blend(parentA.weights2[i][j], parentB.weights2[i][j]));
    }
    child.weights2.push(row);
    child.biases2.push(blend(parentA.biases2[i], parentB.biases2[i]));
  }

  return child;
}

const TOURNAMENT_SIZE = 5;
const HALL_OF_FAME_CHANCE = 0.05;

// Evolves the generation to create a new population
export function evolvePopulation(
  pastPopulation: Snake[],
  popSize: number,
  mutationRate: number,
  generation: number,
  hallOfFame: NeuralNetwork[],
  inputSize: number,
  hiddenSize: number,
  outputSize: number
): { children: Snake[], bestOfGen: Snake } {
  // Sort by fitness descending
  const sorted = [...pastPopulation].sort((a, b) => b.fitness - a.fitness);
  const bestParent = sorted[0];

  const aliveCount = pastPopulation.filter(s => s.alive).length;
  const bypassCount = pastPopulation.filter(s => s.bypassDetected).length;
  console.log(`[evolvePopulation] gen=${generation} pop=${pastPopulation.length} alive=${aliveCount} bypass=${bypassCount} hof=${hallOfFame.length}`);

  // Adaptive mutation rate: decays from configured rate toward 2% over generations
  const adaptiveRate = 0.02 + (mutationRate - 0.02) * Math.exp(-generation / 100);

  const nextBrains: NeuralNetwork[] = [];

  // Elitism: Preserve the top 5% of best parents exactly
  const eliteCount = Math.max(1, Math.floor(popSize * 0.05));
  for (let i = 0; i < eliteCount; i++) {
    nextBrains.push(JSON.parse(JSON.stringify(sorted[i].brain)));
  }

  // Breed the rest
  while (nextBrains.length < popSize) {
    let brainA: NeuralNetwork;
    if (hallOfFame.length > 0 && Math.random() < HALL_OF_FAME_CHANCE) {
      brainA = hallOfFame[Math.floor(Math.random() * hallOfFame.length)];
    } else {
      brainA = tournamentSelect(pastPopulation, TOURNAMENT_SIZE).brain;
    }
    const brainB = tournamentSelect(pastPopulation, TOURNAMENT_SIZE).brain;

    let childBrain = blendCrossover(brainA, brainB, 0.5);
    childBrain = mutate(childBrain, adaptiveRate);
    nextBrains.push(childBrain);
  }

  // Re-instantiate snake entities
  const children: Snake[] = nextBrains.map((brain, index) => {
    return {
      id: `snake_gen_${index}_${Date.now()}`,
      body: [], // Grid positions initialized inside simulation loop
      direction: 1, // Start moving right
      alive: true,
      score: 0,
      movesSurvived: 0,
      movesLeft: 300, // standard moves limit/lifeSpan
      fitness: 0,
      brain,
      foodProximityBonus: 0,
      explorationBonus: 0,
    };
  });

  return {
    children,
    bestOfGen: bestParent,
  };
}

// Raycast to calculate 29 sensory input variables relative to snake's head and direction
export function calculateSensoryInputs(
  head: Position,
  body: Position[],
  direction: number,
  food: Position,
  gridSize: number,
  movesSinceLastFood: number,
  movesLeft: number
): number[] {
  // 8 absolute spatial directions (Dx, Dy)
  const baseDirections = [
    { dx: 0, dy: -1 },  // N
    { dx: 1, dy: -1 },  // NE
    { dx: 1, dy: 0 },   // E
    { dx: 1, dy: 1 },   // SE
    { dx: 0, dy: 1 },   // S
    { dx: -1, dy: 1 },  // SW
    { dx: -1, dy: 0 },  // W
    { dx: -1, dy: -1 }, // NW
  ];

  // Rotate rays to be relative to snake's facing direction
  // direction: 0=up, 1=right, 2=down, 3=left
  // Relative order: front, front-right, right, back-right, back, back-left, left, front-left
  const rotation = (direction * 2) % 8;
  const directions = baseDirections.map((_, i) => baseDirections[(i + rotation) % 8]);

  const inputs: number[] = [];

  for (const dir of directions) {
    let dist = 0;
    let currentX = head.x;
    let currentY = head.y;

    let foodFound = false;
    let foodDistVal = 0;

    let bodyFound = false;
    let bodyDistVal = 0;

    while (true) {
      currentX += dir.dx;
      currentY += dir.dy;
      dist++;

      // Border bounds limit check
      const hitWall = currentX < 0 || currentY < 0 || currentX >= gridSize || currentY >= gridSize;

      if (hitWall) {
        // Wall distance input
        inputs.push(1 / dist);
        break;
      }

      // Check food (only once if found)
      if (!foodFound && currentX === food.x && currentY === food.y) {
        foodFound = true;
        foodDistVal = 1 / dist;
      }

      // Check self body collision
      if (!bodyFound) {
        // skip head (index 0)
        for (let i = 1; i < body.length; i++) {
          if (body[i].x === currentX && body[i].y === currentY) {
            bodyFound = true;
            bodyDistVal = 1 / dist;
            break;
          }
        }
      }
    }

    // Add remaining inputs for this direction
    inputs.push(foodFound ? foodDistVal : 0);
    inputs.push(bodyFound ? bodyDistVal : 0);
  }

  // --- Extra sensory inputs (5) ---

  // 25-26: Food vector (continuous, relative to snake direction)
  const dx = food.x - head.x;
  const dy = food.y - head.y;
  const forwardVec = [{ x: 0, y: -1 }, { x: 1, y: 0 }, { x: 0, y: 1 }, { x: -1, y: 0 }][direction];
  const rightVec  = [{ x: 1, y: 0 }, { x: 0, y: 1 }, { x: -1, y: 0 }, { x: 0, y: -1 }][direction];
  const relForward = (dx * forwardVec.x + dy * forwardVec.y) / gridSize;
  const relRight   = (dx * rightVec.x   + dy * rightVec.y)   / gridSize;
  inputs.push(relForward);
  inputs.push(relRight);

  // 27: Body length (normalized)
  inputs.push(body.length / gridSize);

  // 28: Hunger (time since last food, normalized)
  inputs.push(Math.min(movesSinceLastFood / 500, 1));

  // 29: Energy (moves left, normalized)
  inputs.push(movesLeft / 500);

  return inputs; 
  // returns 29 values (relative to direction):
  // [0-23]: 8 direction groups × 3 sensors (Wall, Food, Body)
  // [24-25]: Food vector (forward, right) in [-1, 1]
  // [26]: Body length
  // [27]: Time since last food (hunger)
  // [28]: Energy remaining
}
