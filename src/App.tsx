import React, { useEffect, useRef, useState, useCallback } from "react";
import { Position, Snake, GenerationLog, NeuralNetwork } from "./types";
import { GameCanvas } from "./components/GameCanvas";
import { NetworkVisualizer } from "./components/NetworkVisualizer";
import { TrainingLogs } from "./components/TrainingLogs";
import {
  calculateSensoryInputs,
  evolvePopulation,
  forward,
  mutate,
} from "./neuroevolution";
import {
  INPUT_SIZE,
  HIDDEN_SIZE,
  OUTPUT_SIZE,
  getRandomFoodPosition,
  initializeSnake,
  detectBypass,
  generateSnakeSignature,
  verifySnakeSignature,
} from "./utils";
import {
  Play,
  Pause,
  RotateCcw,
  Zap,
  Sliders,
  Sparkles,
  Award,
  Bot,
  Activity,
  ChevronRight,
  HelpCircle,
} from "lucide-react";

function getDirectionFromOutputs(direction: number, outputs: number[]): number {
  const turnBias = outputs[2] - outputs[0];
  if (turnBias < -0.5) return (direction + 3) % 4;
  if (turnBias > 0.5) return (direction + 1) % 4;
  return direction;
}

export default function App() {
  // --- Simulation Settings State ---
  const [gridSize] = useState<number>(20);
  const [popSize, setPopSize] = useState<number>(120);
  const [mutRate, setMutRate] = useState<number>(0.12);
  const [speed, setSpeed] = useState<number>(1); // simulation ticks per frame
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [showAllSnakes, setShowAllSnakes] = useState<boolean>(true);
  const [nnFocusMode, setNnFocusMode] = useState<boolean>(false);
  const nnFocusRef = useRef(false);

  // --- Training & Evolution States ---
  const [generation, setGeneration] = useState<number>(1);
  const [logs, setLogs] = useState<GenerationLog[]>([]);
  const [allTimeBest, setAllTimeBest] = useState<Snake | null>(null);

  // --- Real-time Rendering States (updated on every loop frame) ---
  const [snakesState, setSnakesState] = useState<Snake[]>([]);
  const [foodsState, setFoodsState] = useState<Record<string, Position>>({});
  const [selectedSnakeId, setSelectedSnakeId] = useState<string | null>(null);
  
  // Real-time Inputs/Outputs for selected snake representation
  const [activeInputs, setActiveInputs] = useState<number[] | null>(null);
  const [activeOutputs, setActiveOutputs] = useState<number[] | null>(null);
  const [activeOutputIndex, setActiveOutputIndex] = useState<number | null>(null);

  // --- Test (Inspecionador) Mode ---
  const [testSnake, setTestSnake] = useState<Snake | null>(null);
  const [testFood, setTestFood] = useState<Position | null>(null);
  const [isTestingModel, setIsTestingModel] = useState<boolean>(false);

  // --- Simulation Engine Refs ---
  const snakesRef = useRef<Snake[]>([]);
  const foodsRef = useRef<Record<string, Position>>({});
  const genRef = useRef<number>(1);
  const allTimeBestRef = useRef<Snake | null>(null);
  const logsRef = useRef<GenerationLog[]>([]);
  
  const selectedSnakeIdRef = useRef<string | null>(null);
  const speedRef = useRef<number>(1);
  const isPlayingRef = useRef<boolean>(false);
  const isTestingModelRef = useRef<boolean>(false);
  const testSnakeRef = useRef<Snake | null>(null);
  const testFoodRef = useRef<Position | null>(null);
  const hallOfFameRef = useRef<NeuralNetwork[]>([]);

  // Keep refs in sync with sliders
  const popSizeRef = useRef(120);
  const mutRateRef = useRef(0.12);
  const gridSizeRef = useRef(20);

  useEffect(() => {
    popSizeRef.current = popSize;
  }, [popSize]);

  useEffect(() => {
    mutRateRef.current = mutRate;
  }, [mutRate]);

  useEffect(() => {
    speedRef.current = speed;
  }, [speed]);

  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);

  useEffect(() => {
    isTestingModelRef.current = isTestingModel;
  }, [isTestingModel]);

  useEffect(() => {
    nnFocusRef.current = nnFocusMode;
  }, [nnFocusMode]);

  // Load saved absolute all-time best snake from localStorage on mount
  useEffect(() => {
    const saved = localStorage.getItem("snake_neural_best");
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (parsed && parsed.brain) {
          // Anti-Cheat: Verify integrity of the stored model
          if (parsed.signature) {
            if (!verifySnakeSignature(parsed)) {
              console.warn("Anti-Cheat: Modelo salvo no localStorage foi modificado ou está corrompido!");
              localStorage.removeItem("snake_neural_best");
              return;
            }
          } else {
            // Auto-sign old models for backward compatibility
            const signature = generateSnakeSignature(parsed);
            parsed.signature = signature;
            try {
              localStorage.setItem("snake_neural_best", JSON.stringify(parsed));
            } catch (e) {
              console.warn("Failed to auto-sign localStorage model", e);
            }
          }
          allTimeBestRef.current = parsed;
          setAllTimeBest(parsed);
        }
      } catch (e) {
        console.warn("Failed to parse saved model weights from local storage");
      }
    }
  }, []);

  // Initialize a fresh population simulation
  const handleResetOrInit = useCallback(() => {
    console.log(`[init] Criando ${popSizeRef.current} cobras grid=${gridSizeRef.current}`);
    const newSnakes: Snake[] = [];
    const newFoods: Record<string, Position> = {};

    for (let i = 0; i < popSizeRef.current; i++) {
      const id = `snake_${i}_${Date.now()}`;
      const initialized = initializeSnake(id, gridSizeRef.current);
      newSnakes.push(initialized.snake);
      newFoods[id] = initialized.food;
    }

    snakesRef.current = newSnakes;
    foodsRef.current = newFoods;
    genRef.current = 1;

    setGeneration(1);
    setIsPlaying(false);
    setIsTestingModel(false);

    // Pick first snake as initial selected reference
    selectedSnakeIdRef.current = newSnakes[0].id;
    setSelectedSnakeId(newSnakes[0].id);

    // Sync to painting states
    setSnakesState([...newSnakes]);
    setFoodsState({ ...newFoods });
    setActiveInputs(null);
    setActiveOutputs(null);
    setActiveOutputIndex(null);
    setTestSnake(null);
    setTestFood(null);
  }, []);

  // Initialize on first mount
  useEffect(() => {
    handleResetOrInit();
  }, [handleResetOrInit]);

  // --- Step Physics calculations for 1 Single Tick ---
  const stepSimulation = useCallback(() => {
    // If in special single-snake testing mode
    if (isTestingModelRef.current) {
      const snake = testSnakeRef.current;
      const food = testFoodRef.current;
      if (!snake || !food || !snake.alive) return false;

      // Track hunger
      if (snake.movesSinceLastFood === undefined) snake.movesSinceLastFood = 0;

      // 1. Inputs
      const inputs = calculateSensoryInputs(
        snake.body[0],
        snake.body,
        snake.direction,
        food,
        gridSizeRef.current,
        snake.movesSinceLastFood,
        snake.movesLeft
      );

      // 2. Output (continuous turnBias)
      const outputs = forward(snake.brain, inputs);
      const nextDir = getDirectionFromOutputs(snake.direction, outputs);
      snake.direction = nextDir;

      // 3. Move snake body
      const head = snake.body[0];
      let dx = 0;
      let dy = 0;
      if (nextDir === 0) dy = -1;
      else if (nextDir === 1) dx = 1;
      else if (nextDir === 2) dy = 1;
      else if (nextDir === 3) dx = -1;

      const newHead: Position = { x: head.x + dx, y: head.y + dy };

      // Collisions
      const hitWall = newHead.x < 0 || newHead.y < 0 || newHead.x >= gridSizeRef.current || newHead.y >= gridSizeRef.current;
      let hitSelf = false;
      for (let s = 1; s < snake.body.length; s++) {
        if (snake.body[s].x === newHead.x && snake.body[s].y === newHead.y) {
          hitSelf = true;
          break;
        }
      }

      // Path tracking for anti-bypass check
      if (!snake.pathHistory) snake.pathHistory = [];
      snake.pathHistory.push(`${newHead.x},${newHead.y}`);
      const bypassCheck = detectBypass(snake.pathHistory);

      if (hitWall || hitSelf || snake.movesLeft <= 0 || bypassCheck.isBypass) {
        snake.alive = false;
        const deathCause = hitWall ? 'parede' : hitSelf ? 'corpo' : snake.movesLeft <= 0 ? 'exaustão' : bypassCheck.isBypass ? `loop: ${bypassCheck.reason}` : '?';
        console.log(`[testDeath] causa=${deathCause} score=${snake.score} moves=${snake.movesSurvived}`);
        if (bypassCheck.isBypass) {
          snake.bypassDetected = true;
          snake.bypassReason = bypassCheck.reason;
        }
        return false;
      }

      snake.body.unshift(newHead);

      // Exploration novelty bonus
      if (!snake.visitedCells) snake.visitedCells = new Set();
      if (snake.explorationBonus === undefined) snake.explorationBonus = 0;
      const cellKey = `${newHead.x},${newHead.y}`;
      if (!snake.visitedCells.has(cellKey)) {
        snake.visitedCells.add(cellKey);
        snake.explorationBonus += 0.025;
      }

      const ateFood = newHead.x === food.x && newHead.y === food.y;

      // Food proximity bonus
      if (snake.foodProximityBonus === undefined) snake.foodProximityBonus = 0;
      const distToFood = Math.abs(newHead.x - food.x) + Math.abs(newHead.y - food.y);
      if (!ateFood && distToFood <= 3) {
        snake.foodProximityBonus += (4 - distToFood) * 0.05;
      }

      if (ateFood) {
        snake.score += 1;
        snake.movesSinceLastFood = 0;
        snake.movesLeft = Math.min(1000, snake.movesLeft + 250);
        snake.pathHistory = [];
        const newFoodPos = getRandomFoodPosition(snake.body, gridSizeRef.current);
        testFoodRef.current = newFoodPos;
      } else {
        snake.body.pop();
        snake.movesLeft -= 1;
        snake.movesSurvived += 1;
        snake.movesSinceLastFood++;
      }

      return true;
    }

    // --- Standard Population Swarm Mode ---
    let anyAlive = false;
    const currentSnakes = snakesRef.current;
    const currentFoods = foodsRef.current;
    const len = currentSnakes.length;

    for (let i = 0; i < len; i++) {
      const snake = currentSnakes[i];
      if (!snake.alive) continue;

      anyAlive = true;

      // Track hunger
      if (snake.movesSinceLastFood === undefined) snake.movesSinceLastFood = 0;

      // Calculate directions and inputs
      const inputs = calculateSensoryInputs(
        snake.body[0],
        snake.body,
        snake.direction,
        currentFoods[snake.id],
        gridSizeRef.current,
        snake.movesSinceLastFood,
        snake.movesLeft
      );

      const outputs = forward(snake.brain, inputs);

      // Output (continuous turnBias)
      const nextDir = getDirectionFromOutputs(snake.direction, outputs);
      snake.direction = nextDir;

      const head = snake.body[0];
      let dx = 0;
      let dy = 0;
      if (nextDir === 0) dy = -1;
      else if (nextDir === 1) dx = 1;
      else if (nextDir === 2) dy = 1;
      else if (nextDir === 3) dx = -1;

      const newHead: Position = { x: head.x + dx, y: head.y + dy };

      const hitWall =
        newHead.x < 0 || newHead.y < 0 || newHead.x >= gridSizeRef.current || newHead.y >= gridSizeRef.current;

      let hitSelf = false;
      for (let s = 1; s < snake.body.length; s++) {
        if (snake.body[s].x === newHead.x && snake.body[s].y === newHead.y) {
          hitSelf = true;
          break;
        }
      }

      // Path tracking for anti-bypass check
      if (!snake.pathHistory) snake.pathHistory = [];
      snake.pathHistory.push(`${newHead.x},${newHead.y}`);
      const bypassCheck = detectBypass(snake.pathHistory);

      if (hitWall || hitSelf || snake.movesLeft <= 0 || bypassCheck.isBypass) {
        snake.alive = false;
        const deathCause = hitWall ? 'parede' : hitSelf ? 'corpo' : snake.movesLeft <= 0 ? 'exaustão' : bypassCheck.isBypass ? `loop: ${bypassCheck.reason}` : '?';
        console.log(`[death] ${snake.id} causa=${deathCause} score=${snake.score} moves=${snake.movesSurvived}`);

        if (bypassCheck.isBypass) {
          snake.bypassDetected = true;
          snake.bypassReason = bypassCheck.reason;
          snake.brain = mutate(snake.brain, 0.5);
        }
        // set final fitness of this individual
        const proximityBonus = snake.foodProximityBonus || 0;
        const explorationBonus = snake.explorationBonus || 0;
        let fitness = snake.movesSurvived;
        if (snake.bypassDetected) {
          fitness = Math.max(1, snake.movesSurvived * 0.05);
        } else if (snake.score > 0) {
          const efficiencyBonus = (snake.score * snake.score / Math.max(snake.movesSurvived, 1)) * 10000;
          fitness += snake.score * 1000 + (snake.score * snake.score * 500) + efficiencyBonus + proximityBonus + explorationBonus;
        } else {
          fitness = Math.min(snake.movesSurvived * 0.5, 100) + proximityBonus + explorationBonus;
        }
        snake.fitness = fitness;
        snake.foodProximityBonus = 0;
        snake.explorationBonus = 0;
        console.log(`[death] ${snake.id} fitness=${fitness.toFixed(1)} bypass=${!!snake.bypassDetected}`);
        continue;
      }

      // Add segment
      snake.body.unshift(newHead);

      // Exploration novelty bonus
      if (!snake.visitedCells) snake.visitedCells = new Set();
      if (snake.explorationBonus === undefined) snake.explorationBonus = 0;
      const cellKey = `${newHead.x},${newHead.y}`;
      if (!snake.visitedCells.has(cellKey)) {
        snake.visitedCells.add(cellKey);
        snake.explorationBonus += 0.025;
      }

      const food = currentFoods[snake.id];

      // Food proximity bonus (shaping reward for being near food)
      if (snake.foodProximityBonus === undefined) snake.foodProximityBonus = 0;
      const distToFood = Math.abs(newHead.x - food.x) + Math.abs(newHead.y - food.y);
      const ateFood = newHead.x === food.x && newHead.y === food.y;
      if (!ateFood && distToFood <= 3) {
        snake.foodProximityBonus += (4 - distToFood) * 0.05;
      }

      if (ateFood) {
        snake.score += 1;
        snake.movesSinceLastFood = 0;
        snake.movesLeft = Math.min(1000, snake.movesLeft + 250);
        snake.pathHistory = []; // Reset pattern tracking history on successful objective completion!
        currentFoods[snake.id] = getRandomFoodPosition(snake.body, gridSizeRef.current);
        console.log(`[food] ${snake.id} comeu! score=${snake.score} movesLeft=${snake.movesLeft}`);
      } else {
        snake.body.pop();
        snake.movesLeft -= 1;
        snake.movesSurvived += 1;
        snake.movesSinceLastFood = (snake.movesSinceLastFood || 0) + 1;
      }
    }

    return anyAlive;
  }, []);

  // --- Run Evolutionary Genetic Operations for New Generation ---
  const evolveNewGen = useCallback(() => {
    const currentSnakes = snakesRef.current;
    
    // Force compute fitness for any remaining alive snakes
    for (const snake of currentSnakes) {
      if (snake.alive) {
        const proximityBonus = snake.foodProximityBonus || 0;
        const explorationBonus = snake.explorationBonus || 0;
        let fitness = snake.movesSurvived;
        if (snake.bypassDetected) {
          fitness = Math.max(1, snake.movesSurvived * 0.05);
        } else if (snake.score > 0) {
          const efficiencyBonus = (snake.score * snake.score / Math.max(snake.movesSurvived, 1)) * 10000;
          fitness += snake.score * 1000 + (snake.score * snake.score * 500) + efficiencyBonus + proximityBonus + explorationBonus;
        } else {
          fitness = Math.min(snake.movesSurvived * 0.5, 100) + proximityBonus + explorationBonus;
        }
        snake.fitness = fitness;
        snake.foodProximityBonus = 0;
        snake.explorationBonus = 0;
      }
    }

    // Find stats
    let totalScore = 0;
    let maxScore = 0;
    let totalFitness = 0;
    let maxFitness = 0;

    for (const snake of currentSnakes) {
      totalScore += snake.score;
      totalFitness += snake.fitness;
      if (snake.score > maxScore) maxScore = snake.score;
      if (snake.fitness > maxFitness) maxFitness = snake.fitness;
    }

    const avgScore = totalScore / currentSnakes.length;
    const avgFitness = totalFitness / currentSnakes.length;

    // Find best overall individual
    let bestOfThisGen = currentSnakes[0];
    for (const s of currentSnakes) {
      if (s.fitness > bestOfThisGen.fitness) {
        bestOfThisGen = s;
      }
    }

    // Capture and save all time best
    const currentBest = allTimeBestRef.current;
    if (!currentBest || bestOfThisGen.fitness > currentBest.fitness) {
      const clonedBest = JSON.parse(JSON.stringify(bestOfThisGen));
      // Sign the model to prevent manual JSON modifications (Anti-Cheat)
      const signature = generateSnakeSignature(clonedBest);
      const signedBest = { ...clonedBest, signature };

      allTimeBestRef.current = signedBest;
      setAllTimeBest(signedBest);
      
      // Persist in localStorage
      try {
        localStorage.setItem("snake_neural_best", JSON.stringify(signedBest));
      } catch (e) {
        console.warn("Could not save to localStorage", e);
      }
    }

    // Update Logs list
    const currentGenNum = genRef.current;
    const logItem: GenerationLog = {
      generation: currentGenNum,
      bestScore: maxScore,
      avgScore,
      bestFitness: maxFitness,
      avgFitness,
      populationSize: currentSnakes.length,
      timestamp: new Date().toLocaleTimeString(),
    };

    const newLogs = [...logsRef.current, logItem];
    logsRef.current = newLogs;
    setLogs(newLogs);

    // Update Hall of Fame with the best of this generation
    const hof = hallOfFameRef.current;
    const bestBrainClone = JSON.parse(JSON.stringify(bestOfThisGen.brain));
    const isDuplicate = hof.some(entry => JSON.stringify(entry) === JSON.stringify(bestBrainClone));
    if (!isDuplicate) {
      hof.push(bestBrainClone);
      if (hof.length > 20) hof.shift();
    }

    console.log(`[evolveNewGen] gen=${currentGenNum} bestScore=${maxScore} avgScore=${avgScore.toFixed(2)} bestFit=${maxFitness.toFixed(1)} avgFit=${avgFitness.toFixed(1)} hof=${hof.length}`);

    // Perform Breeding Neuroevolution Selection
    const { children } = evolvePopulation(
      currentSnakes,
      popSizeRef.current,
      mutRateRef.current,
      genRef.current,
      hallOfFameRef.current,
      INPUT_SIZE,
      HIDDEN_SIZE,
      OUTPUT_SIZE
    );

    // Position children on grid & spawn foods
    const nextFoods: Record<string, Position> = {};
    for (const child of children) {
      const initialized = initializeSnake(child.id, gridSizeRef.current, child.brain);
      child.body = initialized.snake.body;
      child.direction = initialized.snake.direction;
      child.movesLeft = initialized.snake.movesLeft;
      child.visitedCells = initialized.snake.visitedCells;
      child.movesSinceLastFood = initialized.snake.movesSinceLastFood;
      child.pathHistory = [];
      child.bypassDetected = false;
      child.bypassReason = undefined;
      nextFoods[child.id] = initialized.food;
    }

    // Update simulation engine values
    genRef.current = currentGenNum + 1;
    setGeneration(currentGenNum + 1);

    snakesRef.current = children;
    foodsRef.current = nextFoods;
    
    // Auto select top 1 child of elitists
    selectedSnakeIdRef.current = children[0].id;
    setSelectedSnakeId(children[0].id);

    // Sync to drawing layout
    setSnakesState([...children]);
    setFoodsState({ ...nextFoods });
  }, []);

  // --- Recursive Active Game Loop handler ---
  useEffect(() => {
    let animId: number;
    let renderFrameCount = 0;

    const FRAME_BUDGET_MS = 10;
    const RENDER_EVERY_N_FRAMES = 4;

    const frameLoop = () => {
      if (isPlayingRef.current) {
        const loopSpeed = speedRef.current;
        const deadline = performance.now() + FRAME_BUDGET_MS;

        // Run simulation steps within the time budget
        if (isTestingModelRef.current) {
          for (let s = 0; s < loopSpeed && performance.now() < deadline; s++) {
            const alive = stepSimulation();
            if (!alive) {
              setIsPlaying(false);
              break;
            }
          }
        } else {
          for (let s = 0; s < loopSpeed && performance.now() < deadline; s++) {
            const alive = stepSimulation();
            if (!alive) {
              evolveNewGen();
              break;
            }
          }
        }

        // Throttle renders to every Nth frame
        renderFrameCount++;
        if (renderFrameCount % RENDER_EVERY_N_FRAMES === 0) {
          if (isTestingModelRef.current) {
            const snake = testSnakeRef.current;
            if (snake) {
              setTestSnake(JSON.parse(JSON.stringify(snake)));
              const food = testFoodRef.current;
              if (food) setTestFood({ ...food });

              if (nnFocusRef.current) {
                const inputs = calculateSensoryInputs(
                  snake.body[0], snake.body, snake.direction, food!,
                  gridSizeRef.current, snake.movesSinceLastFood || 0, snake.movesLeft
                );
                const outputs = forward(snake.brain, inputs);
                const activeIdx = ((outputs[2] - outputs[0]) < -0.5 ? 0 : (outputs[2] - outputs[0]) > 0.5 ? 2 : 1);
                setActiveInputs(inputs);
                setActiveOutputs(outputs);
                setActiveOutputIndex(activeIdx);
              }
            }
          } else {
            const snakes = snakesRef.current;
            setSnakesState(snakes);
            setFoodsState({ ...foodsRef.current });

            if (nnFocusRef.current) {
              const targetId = selectedSnakeIdRef.current;
              const activeSnake = snakes.find(s => s.id === targetId && s.alive) || snakes.find(s => s.alive);
              if (activeSnake) {
                selectedSnakeIdRef.current = activeSnake.id;
                setSelectedSnakeId(activeSnake.id);
                const activeFood = foodsRef.current[activeSnake.id];
                if (activeFood) {
                  const inputs = calculateSensoryInputs(
                    activeSnake.body[0], activeSnake.body, activeSnake.direction, activeFood,
                    gridSizeRef.current, activeSnake.movesSinceLastFood || 0, activeSnake.movesLeft
                  );
                  const outputs = forward(activeSnake.brain, inputs);
                  const activeIdx = ((outputs[2] - outputs[0]) < -0.5 ? 0 : (outputs[2] - outputs[0]) > 0.5 ? 2 : 1);
                  setActiveInputs(inputs);
                  setActiveOutputs(outputs);
                  setActiveOutputIndex(activeIdx);
                }
              } else {
                setActiveInputs(null);
                setActiveOutputs(null);
                setActiveOutputIndex(null);
              }
            }
          }
        }
      }

      animId = requestAnimationFrame(frameLoop);
    };

    animId = requestAnimationFrame(frameLoop);
    return () => cancelAnimationFrame(animId);
  }, [stepSimulation, evolveNewGen]);

  // --- Manual Brain Testing Action Trigger ---
  const handleTestSavedModel = () => {
    const model = allTimeBestRef.current;
    if (!model) return;

    setIsTestingModel(true);
    setIsPlaying(false);

    // Initialize single entity
    const initialized = initializeSnake("inspected_brain", gridSizeRef.current, model.brain);
    const testEntity = initialized.snake;
    
    testSnakeRef.current = testEntity;
    testFoodRef.current = initialized.food;

    setTestSnake(testEntity);
    setTestFood(initialized.food);

    setSelectedSnakeId(testEntity.id);
    selectedSnakeIdRef.current = testEntity.id;

    // Trigger initial activation inputs frame
    const inputs = calculateSensoryInputs(
      testEntity.body[0],
      testEntity.body,
      testEntity.direction,
      initialized.food,
      gridSizeRef.current,
      0,
      testEntity.movesLeft
    );
    const outputs = forward(testEntity.brain, inputs);
    const activeIdx = ((outputs[2] - outputs[0]) < -0.5 ? 0 : (outputs[2] - outputs[0]) > 0.5 ? 2 : 1);
    setActiveInputs(inputs);
    setActiveOutputs(outputs);
    setActiveOutputIndex(activeIdx);

    setIsPlaying(true);
  };

  const handleStopTesting = () => {
    setIsTestingModel(false);
    setIsPlaying(false);
    handleResetOrInit();
  };

  // --- Downloader exporter for best weights JSON ---
  const handleDownloadBest = () => {
    const best = allTimeBestRef.current;
    if (!best) return;

    // Sign the model before exporting (Anti-Cheat)
    const signature = generateSnakeSignature(best);
    const signedBest = { ...best, signature };

    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(signedBest));
    const downloadAnchor = document.createElement("a");
    downloadAnchor.setAttribute("href", dataStr);
    downloadAnchor.setAttribute("download", `cabeca_cobrinha_pontos_${best.score}_ger_${genRef.current}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  };

  // --- Uploader loader for weight configurations JSON ---
  const handleUploadModel = (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileReader = new FileReader();
    const files = e.target.files;
    if (!files || files.length === 0) return;

    fileReader.readAsText(files[0], "UTF-8");
    fileReader.onload = (event) => {
      try {
        const parsed = JSON.parse(event.target?.result as string);
        if (parsed && parsed.brain) {
          // Anti-Cheat: Validate the signature of the uploaded weights
          if (!verifySnakeSignature(parsed)) {
            alert("Erro de Segurança (Anti-Cheat): O arquivo de mapeamento de cérebro foi modificado de forma inválida ou está corrompido! Não é permitido alterar pontuações ou pesos manualmente.");
            return;
          }
          allTimeBestRef.current = parsed;
          setAllTimeBest(parsed);
          alert(`Mapeamento de Cérebro Carregado com Sucesso! (Pontuação original: ${parsed.score || 0})`);
        } else {
          alert("Erro: Arquivo JSON de pesos inválido ou malformado.");
        }
      } catch (err) {
        alert("Erro ao analisar arquivo JSON selecionado.");
      }
    };
  };

  const handleContinueTraining = () => {
    const model = allTimeBestRef.current;
    if (!model) return;

    setIsTestingModel(false);
    setIsPlaying(false);

    const popCount = popSizeRef.current;
    const newSnakes: Snake[] = [];
    const newFoods: Record<string, Position> = {};

    for (let i = 0; i < popCount; i++) {
      let brain: NeuralNetwork;
      if (i === 0) {
        brain = JSON.parse(JSON.stringify(model.brain));
      } else {
        brain = mutate(JSON.parse(JSON.stringify(model.brain)), 0.3);
      }

      const id = `snake_${i}_${Date.now()}`;
      const { snake, food } = initializeSnake(id, gridSizeRef.current, brain);
      newSnakes.push(snake);
      newFoods[id] = food;
    }

    snakesRef.current = newSnakes;
    foodsRef.current = newFoods;
    genRef.current = 1;
    setGeneration(1);
    hallOfFameRef.current = [];

    selectedSnakeIdRef.current = newSnakes[0].id;
    setSelectedSnakeId(newSnakes[0].id);
    setSnakesState([...newSnakes]);
    setFoodsState({ ...newFoods });
    setActiveInputs(null);
    setActiveOutputs(null);
    setActiveOutputIndex(null);
    setTestSnake(null);
    setTestFood(null);

    console.log(`[continue] População seedada do modelo score=${model.score}, pop=${popCount}`);
    setIsPlaying(true);
  };

  const handleClearLogs = () => {
    logsRef.current = [];
    setLogs([]);
    allTimeBestRef.current = null;
    setAllTimeBest(null);
    localStorage.removeItem("snake_neural_best");
    handleResetOrInit();
  };

  // Stats calculation
  const totalSnakesCount = isTestingModel ? 1 : snakesState.length;
  const aliveSnakesCount = isTestingModel
    ? (testSnake?.alive ? 1 : 0)
    : snakesState.filter((s) => s.alive).length;

  const selectedSnake = isTestingModel
    ? testSnake
    : snakesState.find((s) => s.id === selectedSnakeId);

  const currentSnakeScore = selectedSnake?.score || 0;
  const currentSnakeMoves = selectedSnake?.movesLeft || 0;
  const currentSnakeFitness = selectedSnake?.fitness || 0;
  const currentSnakeBypass = !!selectedSnake?.bypassDetected;
  const currentSnakeBypassReason = selectedSnake?.bypassReason || "";

  // Count how many snakes of the current population are flagged with bypassDetected
  const bypassCountCurrentGen = isTestingModel
    ? (testSnake?.bypassDetected ? 1 : 0)
    : snakesState.filter((s) => s.bypassDetected).length;

  return (
    <div className="min-h-screen bg-[#0A0A0B] text-slate-300 flex flex-col font-sans transition-all duration-300 antialiased selection:bg-emerald-500/30 selection:text-emerald-300">
      
      {/* --- Simple Premium Header Section --- */}
      <header className="border-b border-slate-800 bg-[#121214] sticky top-0 z-40 px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-emerald-500/10 rounded text-emerald-400 border border-emerald-500/20 shadow-lg shadow-emerald-950/20">
            <Bot size={22} />
          </div>
          <div>
            <h1 className="text-lg font-bold tracking-tight bg-gradient-to-r from-emerald-400 to-teal-400 bg-clip-text text-transparent">
              Snake Neuroevolution Simulator
            </h1>
            <p className="text-[10px] text-slate-500 font-mono uppercase tracking-wider">
              Algoritmo Genético + Rede Neural Feedforward em Tempo Real
            </p>
          </div>
        </div>

        {/* Top-Right Quick Global Stats Indicators */}
        <div className="flex flex-wrap items-center gap-2 sm:gap-4 font-mono text-[11px]">
          {bypassCountCurrentGen > 0 && (
            <div className="bg-red-950/15 border border-red-900/35 text-red-400 rounded px-3 py-1.5 flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-red-400 inline-block animate-pulse"></span>
              <span className="text-red-500 uppercase text-[9px] font-bold">Loops Bloqueados:</span>
              <span className="text-red-400 font-bold">{bypassCountCurrentGen}</span>
            </div>
          )}
          <div className="bg-[#161618] border border-slate-800 rounded px-3 py-1.5 flex items-center gap-2">
            <Activity className="text-emerald-400" size={12} />
            <span className="text-slate-500 uppercase text-[9px]">Geração:</span>
            <span className="text-slate-200 font-bold">{isTestingModel ? "MODO TESTE" : `#${generation}`}</span>
          </div>
          <div className="bg-[#161618] border border-slate-800 rounded px-3 py-1.5 flex items-center gap-2">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 inline-block animate-pulse"></span>
            <span className="text-slate-500 uppercase text-[9px]">População:</span>
            <span className="text-slate-200 font-bold">
              {aliveSnakesCount} / {totalSnakesCount}
            </span>
          </div>
          <div className="bg-[#161618] border border-slate-800 rounded px-3 py-1.5 flex items-center gap-2">
            <Award className="text-yellow-500" size={12} />
            <span className="text-slate-500 uppercase text-[9px]">Recorde:</span>
            <span className="text-yellow-500 font-bold">{allTimeBest ? allTimeBest.score : 0} pts</span>
          </div>
        </div>
      </header>

      {/* --- Main Dashboard Container --- */}
      <main className="flex-1 p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 max-w-[1600px] w-full mx-auto">
        
        {/* --- LEFT SIDE: Controls Panel (3 Cols) --- */}
        <section className="lg:col-span-3 flex flex-col gap-5">
          
          {/* Main Action Controllers */}
          <div className="bg-[#161618] border border-slate-800 rounded-lg overflow-hidden shadow-xl flex flex-col">
            <div className="p-3 border-b border-slate-800 bg-[#1A1A1C] flex justify-between items-center">
              <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                Controles da Simulação
              </span>
              <span className="w-2 h-2 rounded-full bg-emerald-500/40"></span>
            </div>

            <div className="p-4 flex flex-col gap-4">
              {isTestingModel ? (
                <div className="bg-[#0F0F11] border border-emerald-900/30 rounded p-3 text-center mb-1">
                  <span className="text-emerald-400 text-[10px] font-bold font-mono uppercase block mb-1">Inspecionando Cérebro Salvo</span>
                  <p className="text-[10px] text-slate-500 mb-2">Treinamento em pause enquanto o modelo corre livre.</p>
                  <button
                    onClick={handleStopTesting}
                    className="w-full py-1.5 bg-red-600/10 text-red-400 hover:bg-red-600/20 border border-red-900/30 font-bold rounded text-[10px] transition-colors cursor-pointer uppercase"
                  >
                    Retornar ao Treinamento
                  </button>
                </div>
              ) : null}

              <div className="flex gap-2">
                {isPlaying ? (
                  <button
                    onClick={() => setIsPlaying(false)}
                    className="flex-1 py-2.5 bg-amber-600 hover:bg-amber-500 text-slate-950 rounded font-bold text-xs tracking-wider uppercase transition-all shadow-md flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Pause size={14} />
                    Pausar
                  </button>
                ) : (
                  <button
                    onClick={() => setIsPlaying(true)}
                    className="flex-1 py-2.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 rounded font-bold text-xs tracking-wider uppercase transition-all shadow-md flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Play size={14} />
                    Iniciar
                  </button>
                )}
                
                <button
                  onClick={handleResetOrInit}
                  className="p-2.5 bg-[#1A1A1C] border border-slate-800 hover:bg-slate-800 hover:text-slate-100 rounded text-slate-400 transition-colors cursor-pointer"
                  title="Reiniciar Simulação"
                >
                  <RotateCcw size={14} />
                </button>
              </div>

              {/* Fast Forward Slide controller */}
              <div className="border-t border-slate-800/60 pt-3">
                <div className="flex justify-between items-center mb-1 font-mono">
                  <span className="text-[11px] text-slate-400 uppercase flex items-center gap-1">
                    <Zap size={12} className="text-yellow-500" /> VELOCIDADE
                  </span>
                  <span className="text-[10px] text-slate-100 font-bold bg-slate-950 px-1.5 py-0.5 rounded border border-slate-800">
                    {speed}x
                  </span>
                </div>
                <input
                  type="range"
                  min="1"
                  max="100"
                  step="1"
                  value={speed}
                  onChange={(e) => setSpeed(parseInt(e.target.value))}
                  className="w-full accent-emerald-500 h-1 bg-slate-800 rounded-lg cursor-pointer"
                />
                <div className="flex justify-between text-[8px] text-slate-600 mt-1 uppercase font-mono">
                  <span>1x (Real)</span>
                  <span>50x</span>
                  <span>100x (Blazing)</span>
                </div>
              </div>
            </div>
          </div>

          {/* Evolution Parameters Tuning */}
          <div className="bg-[#161618] border border-slate-800 rounded-lg overflow-hidden shadow-xl flex flex-col">
            <div className="p-3 border-b border-slate-800 bg-[#1A1A1C] flex justify-between items-center">
              <span className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                <Sliders size={12} className="text-emerald-400" /> Parâmetros Genéticos
              </span>
            </div>

            <div className="p-4 flex flex-col gap-4 font-mono text-xs">
              {/* Population size */}
              <div>
                <div className="flex justify-between mb-1">
                  <span className="text-slate-400">População Inicial:</span>
                  <span className="text-emerald-400 font-bold">{popSize}</span>
                </div>
                <input
                  type="range"
                  min="20"
                  max="300"
                  step="10"
                  value={popSize}
                  disabled={isPlaying}
                  onChange={(e) => setPopSize(parseInt(e.target.value))}
                  className="w-full accent-emerald-500 h-1 bg-slate-800 rounded-lg cursor-pointer disabled:opacity-30"
                />
                <span className="text-[9px] text-slate-600 italic block mt-0.5">
                  *Editar requer reiniciar simulação
                </span>
              </div>

              {/* Mutation Rate */}
              <div>
                <div className="flex justify-between mb-1">
                  <span className="text-slate-400">Taxa de Mutação:</span>
                  <span className="text-emerald-400 font-bold">{(mutRate * 100).toFixed(0)}%</span>
                </div>
                <input
                  type="range"
                  min="0.01"
                  max="0.5"
                  step="0.01"
                  value={mutRate}
                  onChange={(e) => setMutRate(parseFloat(e.target.value))}
                  className="w-full accent-emerald-500 h-1 bg-slate-800 rounded-lg cursor-pointer"
                />
              </div>

              {/* Swarm Visual Options Toggle */}
              <div className="border-t border-slate-800/60 pt-3 flex items-center justify-between">
                <span className="text-slate-400 text-[11px]">Visualizar Enxame:</span>
                <button
                  onClick={() => setShowAllSnakes(!showAllSnakes)}
                  className={`text-[9px] px-2 py-1 rounded border font-mono transition-all font-bold cursor-pointer ${
                    showAllSnakes
                      ? "bg-emerald-950/20 text-emerald-400 border-emerald-500/20"
                      : "bg-[#1A1A1C] text-slate-500 border-slate-800"
                  }`}
                >
                  {showAllSnakes ? "LIGADO" : "DESLIGADO"}
                </button>
              </div>

              {/* NN Focus Mode Toggle */}
              <div className="flex items-center justify-between pt-2">
                <span className="text-slate-400 text-[11px]">Foco na Rede Neural:</span>
                <button
                  onClick={() => setNnFocusMode(!nnFocusMode)}
                  className={`text-[9px] px-2 py-1 rounded border font-mono transition-all font-bold cursor-pointer ${
                    nnFocusMode
                      ? "bg-violet-950/20 text-violet-400 border-violet-500/20"
                      : "bg-[#1A1A1C] text-slate-500 border-slate-800"
                  }`}
                >
                  {nnFocusMode ? "LIGADO" : "DESLIGADO"}
                </button>
              </div>
            </div>
          </div>

          {/* Inspected Individual Realtime details */}
          <div className="bg-[#161618] border border-slate-800 rounded-lg overflow-hidden shadow-xl flex flex-col font-mono text-[11px]">
            <div className="p-3 border-b border-slate-800 bg-[#1A1A1C] flex justify-between items-center">
              <span className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                <Sparkles size={11} className="text-emerald-400" /> Inspecionador Ativo
              </span>
            </div>
            
            <div className="p-4 flex flex-col gap-2">
              <div className="flex justify-between border-b border-slate-800/40 pb-1.5">
                <span className="text-slate-500">ID do Foco:</span>
                <span className="text-slate-300 max-w-[130px] truncate">{selectedSnakeId?.split("_").slice(0, 2).join("_") || "best_active"}</span>
              </div>
              <div className="flex justify-between border-b border-slate-800/40 pb-1.5">
                <span className="text-slate-500">Estado:</span>
                {currentSnakeBypass ? (
                  <span className="text-red-400 font-bold uppercase" title={currentSnakeBypassReason}>
                    Bypass Bloqueado ({currentSnakeBypassReason.split(" ")[0]})
                  </span>
                ) : selectedSnake?.alive ? (
                   <span className="text-emerald-400 font-bold uppercase">Ativo</span>
                ) : (
                   <span className="text-slate-500 font-bold uppercase">Eliminado</span>
                )}
              </div>
              <div className="flex justify-between border-b border-slate-800/40 pb-1.5">
                <span className="text-slate-500">Pontuação:</span>
                <span className="text-slate-200 font-bold">{currentSnakeScore}</span>
              </div>
              <div className="flex justify-between border-b border-slate-800/40 pb-1.5">
                <span className="text-slate-500">Aptidão:</span>
                <span className="text-slate-200">{Math.round(currentSnakeFitness).toLocaleString()}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Energia (Passos):</span>
                <span className="text-slate-300 font-bold">{currentSnakeMoves} ticks</span>
              </div>
            </div>
          </div>
        </section>

        {/* --- CENTER PANEL: Interactive Snake Game Arena (5 Cols) --- */}
        <section className={`lg:col-span-5 flex flex-col`}>
          <GameCanvas
            gridSize={gridSize}
            snakes={isTestingModel && testSnake ? [testSnake] : snakesState}
            foods={isTestingModel && testFood ? { inspected_brain: testFood } : foodsState}
            selectedSnakeId={selectedSnakeId}
            onSelectSnake={(id) => setSelectedSnakeId(id)}
            showAllSnakes={isTestingModel ? false : showAllSnakes}
          />
        </section>

        {/* --- RIGHT PANEL: Real-time Neural Network Diagram Inputs/Outputs (only when focused) --- */}
        {nnFocusMode && (
          <section className="lg:col-span-4 flex flex-col">
            <NetworkVisualizer
              brain={
                isTestingModel && testSnake
                  ? testSnake.brain
                  : (snakesState.find((s) => s.id === selectedSnakeId)?.brain || null)
              }
              inputs={activeInputs}
              outputs={activeOutputs}
              activeOutputIndex={activeOutputIndex}
              showValues={nnFocusMode}
            />
          </section>
        )}
      </main>

      {/* --- BOTTOM ROW SECTION: Performance Curve & Genetic History logs --- */}
      <footer className="p-6 max-w-[1600px] w-full mx-auto flex flex-col gap-5 mt-auto">
        <TrainingLogs
          logs={logs}
          allTimeBest={allTimeBest}
          onClearLogs={handleClearLogs}
          onDownloadBest={handleDownloadBest}
          onUploadModel={handleUploadModel}
          onTestSavedModel={handleTestSavedModel}
          onContinueTraining={handleContinueTraining}
          selectedLogView={generation}
          setSelectedLogView={() => {}}
        />
        
        {/* Simple Explanation of the Neural Network Inputs & Evolution Process */}
        <div className="bg-[#161618] border border-slate-800 rounded-lg overflow-hidden shadow-xl flex flex-col">
          <div className="p-3 border-b border-slate-800 bg-[#1A1A1C]">
            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
              <HelpCircle size={12} className="text-emerald-400" /> DOCUMENTAÇÃO DO SISTEMA NEUROEVOLUTIVO
            </span>
          </div>
          <div className="p-4 text-xs text-slate-500 leading-relaxed font-mono">
            Cada indivíduo (cobrinha) possui uma **Rede Neural Artificial Feedforward** ({INPUT_SIZE} entradas, {HIDDEN_SIZE} neurônios ocultos e {OUTPUT_SIZE} saídas).
            A cada tick, a rede lê 24 entradas sensoriais em 8 direções ao redor de sua cabeça (distâncias normalizadas até o muro, comida e si mesma).
            Como resultado, ela gera 3 saídas que orientam sua direção: **Virar Esquerda**, **Seguir Reto** ou **Virar Direita**.
            
            O motor de otimização de pesos opera sob os preceitos de um **Algoritmo Genético**: os indivíduos com melhor aptidão do enxame (calculada com base na pontuação e no tempo sobrevivido) são qualificados para se reproduzir por **cruzamento (crossover) bi-parental** e sofrer **mutação gaussiana** estocástica na criação da nova geração.
          </div>
        </div>
      </footer>
    </div>
  );
}
