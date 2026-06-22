import React, { useEffect, useRef } from "react";
import { Position, Snake } from "../types";

interface GameCanvasProps {
  gridSize: number;
  snakes: Snake[];
  foods: Record<string, Position>; // Map of snake ID to its personal food position
  selectedSnakeId: string | null;
  onSelectSnake: (id: string) => void;
  showAllSnakes: boolean;
}

export const GameCanvas: React.FC<GameCanvasProps> = ({
  gridSize,
  snakes,
  foods,
  selectedSnakeId,
  onSelectSnake,
  showAllSnakes,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // Define cell sizing dynamically based on canvas dimensions and gridSize
    const cellWidth = canvas.width / gridSize;
    const cellHeight = canvas.height / gridSize;

    // Clear board with smooth cyber slate gray background
    ctx.fillStyle = "#0F0F11";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Draw subtle grid lines which gives a professional technical visual feel
    ctx.strokeStyle = "rgba(71, 85, 105, 0.08)";
    ctx.lineWidth = 1;
    for (let i = 0; i <= gridSize; i++) {
      // vertical line
      ctx.beginPath();
      ctx.moveTo(i * cellWidth, 0);
      ctx.lineTo(i * cellWidth, canvas.height);
      ctx.stroke();

      // horizontal line
      ctx.beginPath();
      ctx.moveTo(0, i * cellHeight);
      ctx.lineTo(canvas.width, i * cellHeight);
      ctx.stroke();
    }

    // Get selected snake info
    const selectedSnake = snakes.find((s) => s.id === selectedSnakeId && s.alive);
    const primarySnake = selectedSnake || snakes.find((s) => s.alive); // fallback to any living snake

    // 1. Draw other snakes in translucent "ghost/swarm" mode
    if (showAllSnakes) {
      for (const snake of snakes) {
        if (!snake.alive || (primarySnake && snake.id === primarySnake.id)) {
          continue;
        }

        // Translucent green bodies for other active snakes
        ctx.fillStyle = "rgba(16, 185, 129, 0.05)";
        for (let i = 0; i < snake.body.length; i++) {
          const seg = snake.body[i];
          ctx.fillRect(
            seg.x * cellWidth + 0.5,
            seg.y * cellHeight + 0.5,
            cellWidth - 1,
            cellHeight - 1
          );
        }

        // Small faint dot for their food
        const snakeFood = foods[snake.id];
        if (snakeFood) {
          ctx.fillStyle = "rgba(239, 68, 68, 0.15)";
          ctx.beginPath();
          ctx.arc(
            snakeFood.x * cellWidth + cellWidth / 2,
            snakeFood.y * cellHeight + cellHeight / 2,
            cellWidth / 4,
            0,
            Math.PI * 2
          );
          ctx.fill();
        }
      }
    }

    // 2. Draw the primary inspect-focus snake (fully opaque and detailed)
    if (primarySnake && primarySnake.alive) {
      const snakeFood = foods[primarySnake.id];

      // Draw this snake's food clearly
      if (snakeFood) {
        // Outer glowing ring
        ctx.fillStyle = "rgba(239, 68, 68, 0.25)";
        ctx.beginPath();
        ctx.arc(
          snakeFood.x * cellWidth + cellWidth / 2,
          snakeFood.y * cellHeight + cellHeight / 2,
          cellWidth / 1.5,
          0,
          Math.PI * 2
        );
        ctx.fill();

        // Inner solid core
        ctx.fillStyle = "#ef4444"; // Red-500
        ctx.beginPath();
        ctx.arc(
          snakeFood.x * cellWidth + cellWidth / 2,
          snakeFood.y * cellHeight + cellHeight / 2,
          cellWidth / 2.6,
          0,
          Math.PI * 2
        );
        ctx.fill();
      }

      // Draw primary snake body
      const bodyLen = primarySnake.body.length;
      for (let i = 0; i < bodyLen; i++) {
        const seg = primarySnake.body[i];
        const isHead = i === 0;

        if (isHead) {
          // Draw head in bright emerald green
          ctx.fillStyle = "#10b981"; // Emerald-500
          ctx.fillRect(
            seg.x * cellWidth + 0.5,
            seg.y * cellHeight + 0.5,
            cellWidth - 1,
            cellHeight - 1
          );

          // Draw tiny eyes showing current direction
          ctx.fillStyle = "#0f172a"; // Dark blue
          const dir = primarySnake.direction;
          const eyeSize = cellWidth / 6;

          let eye1 = { x: 0, y: 0 };
          let eye2 = { x: 0, y: 0 };

          if (dir === 0) { // Up
            eye1 = { x: seg.x * cellWidth + cellWidth * 0.25, y: seg.y * cellHeight + cellHeight * 0.25 };
            eye2 = { x: seg.x * cellWidth + cellWidth * 0.75, y: seg.y * cellHeight + cellHeight * 0.25 };
          } else if (dir === 1) { // Right
            eye1 = { x: seg.x * cellWidth + cellWidth * 0.75, y: seg.y * cellHeight + cellHeight * 0.25 };
            eye2 = { x: seg.x * cellWidth + cellWidth * 0.75, y: seg.y * cellHeight + cellHeight * 0.75 };
          } else if (dir === 2) { // Down
            eye1 = { x: seg.x * cellWidth + cellWidth * 0.25, y: seg.y * cellHeight + cellHeight * 0.75 };
            eye2 = { x: seg.x * cellWidth + cellWidth * 0.75, y: seg.y * cellHeight + cellHeight * 0.75 };
          } else if (dir === 3) { // Left
            eye1 = { x: seg.x * cellWidth + cellWidth * 0.25, y: seg.y * cellHeight + cellHeight * 0.25 };
            eye2 = { x: seg.x * cellWidth + cellWidth * 0.25, y: seg.y * cellHeight + cellHeight * 0.75 };
          }

          ctx.beginPath();
          ctx.arc(eye1.x, eye1.y, eyeSize, 0, Math.PI * 2);
          ctx.arc(eye2.x, eye2.y, eyeSize, 0, Math.PI * 2);
          ctx.fill();
        } else {
          // Fade body segments from teal to darker green
          const ratio = i / bodyLen;
          ctx.fillStyle = `rgb(${Math.floor(16 + ratio * 20)}, ${Math.floor(185 - ratio * 80)}, ${Math.floor(129 - ratio * 40)})`;
          ctx.fillRect(
            seg.x * cellWidth + 1.5,
            seg.y * cellHeight + 1.5,
            cellWidth - 3,
            cellHeight - 3
          );
        }
      }
    } else {
      // Render general Game Over / All Dead state message
      ctx.fillStyle = "rgba(15, 23, 42, 0.7)";
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.fillStyle = "#e2e8f0";
      ctx.font = "14px monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("TODOS OS ELEMENTOS DERROTADOS", canvas.width / 2, canvas.height / 2 - 12);
      ctx.fillStyle = "#64748b";
      ctx.font = "11px monospace";
      ctx.fillText("Criando nova geração...", canvas.width / 2, canvas.height / 2 + 12);
    }
  }, [gridSize, snakes, foods, selectedSnakeId, showAllSnakes]);

  // Click on grid coordinate to select snake inside that coordinate optionally
  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const clickY = e.clientY - rect.top;

    const cellWidth = canvas.width / gridSize;
    const cellHeight = canvas.height / gridSize;

    const gridX = Math.floor(clickX / cellWidth);
    const gridY = Math.floor(clickY / cellHeight);

    // Find if any snake segments are active in this grid coordinate
    const clickedSnake = snakes.find(
      (s) => s.alive && s.body.some((seg) => seg.x === gridX && seg.y === gridY)
    );

    if (clickedSnake) {
      onSelectSnake(clickedSnake.id);
    }
  };

  return (
    <div className="bg-[#161618] border border-slate-800 rounded-lg overflow-hidden shadow-2xl flex flex-col h-full font-mono">
      <div className="p-3 border-b border-slate-800 flex justify-between items-center bg-[#1A1A1C]">
        <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
          Arena Virtual {showAllSnakes ? "(Enxame Completo)" : "(Inspeção Única)"}
        </span>
        <span className="text-[10px] bg-slate-800 px-2 py-0.5 rounded text-slate-300">
          TOQUE PARA INSPECIONAR
        </span>
      </div>
      <div className="p-4 flex items-center justify-center flex-1 min-h-[300px]">
        <canvas
          ref={canvasRef}
          width={450}
          height={450}
          onClick={handleCanvasClick}
          className="w-full h-full aspect-square max-w-[450px] max-h-[450px] cursor-pointer rounded bg-[#0F0F11] block border border-slate-700 shadow-inner"
          id="game-board-canvas"
        />
      </div>
    </div>
  );
};
