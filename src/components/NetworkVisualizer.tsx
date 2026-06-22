import React, { useEffect, useRef } from "react";
import { NeuralNetwork } from "../types";

interface NetworkVisualizerProps {
  brain: NeuralNetwork | null;
  inputs: number[] | null;
  outputs: number[] | null;
  activeOutputIndex: number | null;
  showValues?: boolean;
}

export const NetworkVisualizer: React.FC<NetworkVisualizerProps> = ({
  brain,
  inputs,
  outputs,
  activeOutputIndex,
  showValues,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // Clear canvas
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    if (!brain) {
      ctx.fillStyle = "#888";
      ctx.font = "14px monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("Nenhum modelo selecionado", canvas.width / 2, canvas.height / 2);
      return;
    }

    const { inputSize, hiddenSize, outputSize, weights1, weights2 } = brain;

    // Define layers positions
    const paddingX = 40;
    const paddingY = 20;
    const width = canvas.width;
    const height = canvas.height;

    const colWidth = (width - paddingX * 2) / 2;
    const x1 = paddingX; // Input layer
    const x2 = paddingX + colWidth; // Hidden layer
    const x3 = paddingX + colWidth * 2; // Output layer

    // Generate neuron coordinates
    const inputCoords: { x: number; y: number }[] = [];
    const hiddenCoords: { x: number; y: number }[] = [];
    const outputCoords: { x: number; y: number }[] = [];

    // Spacings
    const inputSpacing = (height - paddingY * 2) / (inputSize - 1);
    const hiddenSpacing = (height - paddingY * 2) / (hiddenSize - 1);
    const outputSpacing = (height - paddingY * 2) / (outputSize - 1);

    // Calculate Y-offset to center outputs & hidden if they have fewer elements
    for (let i = 0; i < inputSize; i++) {
      inputCoords.push({ x: x1, y: paddingY + i * inputSpacing });
    }

    for (let i = 0; i < hiddenSize; i++) {
      hiddenCoords.push({ x: x2, y: paddingY + i * hiddenSpacing });
    }

    // Center output neurons vertically
    const outputStartY = paddingY + (height - paddingY * 2 - (outputSize - 1) * 80) / 2;
    for (let i = 0; i < outputSize; i++) {
      outputCoords.push({ x: x3, y: outputStartY + i * 80 });
    }

    // 1. Draw connections from Input to Hidden
    for (let h = 0; h < hiddenSize; h++) {
      for (let inp = 0; inp < inputSize; inp++) {
        const weight = weights1[h][inp];
        const activationVal = inputs ? inputs[inp] : 0;

        // Line color based on weight value
        ctx.beginPath();
        ctx.moveTo(inputCoords[inp].x, inputCoords[inp].y);
        ctx.lineTo(hiddenCoords[h].x, hiddenCoords[h].y);

        // Map weight value to opacity & color (positive/negative)
        const alpha = Math.min(1, Math.abs(weight) * 0.8 + 0.05);
        if (weight > 0) {
          ctx.strokeStyle = `rgba(16, 185, 129, ${alpha})`; // Emerald-500
        } else {
          ctx.strokeStyle = `rgba(239, 68, 68, ${alpha})`; // Red-500
        }

        // Highlight line if sensory input is active
        ctx.lineWidth = activationVal > 0.01 ? Math.min(Math.abs(weight) * 2 + 0.5, 4) : 0.5;
        ctx.stroke();
      }
    }

    // 2. Draw connections from Hidden to Output
    for (let out = 0; out < outputSize; out++) {
      for (let h = 0; h < hiddenSize; h++) {
        const weight = weights2[out][h];

        ctx.beginPath();
        ctx.moveTo(hiddenCoords[h].x, hiddenCoords[h].y);
        ctx.lineTo(outputCoords[out].x, outputCoords[out].y);

        const alpha = Math.min(1, Math.abs(weight) * 0.9 + 0.1);
        if (weight > 0) {
          ctx.strokeStyle = `rgba(16, 185, 129, ${alpha})`;
        } else {
          ctx.strokeStyle = `rgba(239, 68, 68, ${alpha})`;
        }

        ctx.lineWidth = Math.min(Math.abs(weight) * 2 + 0.5, 4);
        ctx.stroke();
      }
    }

    // 3. Draw input labels and nodes
    const directionLabels = ["Frente", "F-Dir", "Direita", "T-Dir", "Trás", "T-Esq", "Esquerda", "F-Esq"];
    const extraLabels = ["VetorF", "VetorR", "Tamanho", "Fome", "Energia"];

    for (let i = 0; i < inputSize; i++) {
      const coord = inputCoords[i];
      const val = inputs ? inputs[i] : 0;

      ctx.beginPath();
      ctx.arc(coord.x, coord.y, 5, 0, Math.PI * 2);

      let baseColor = "rgba(100, 116, 139, 0.4)";
      let activeColor = "rgba(100, 116, 139, 0.4)";

      if (i < 24) {
        // Ray sensors: group 0=Wall, 1=Food, 2=Body
        const sensorType = i % 3;
        if (sensorType === 0) {
          baseColor = "rgba(14, 165, 233, 0.2)";
          activeColor = `rgba(14, 165, 233, ${Math.min(1, val * 1.5 + 0.2)})`;
        } else if (sensorType === 1) {
          baseColor = "rgba(16, 185, 129, 0.1)";
          activeColor = `rgba(16, 185, 129, ${Math.min(1, val * 2.5 + 0.3)})`;
        } else {
          baseColor = "rgba(239, 68, 68, 0.1)";
          activeColor = `rgba(239, 68, 68, ${Math.min(1, val * 2 + 0.2)})`;
        }
      } else {
        // Extra sensors
        baseColor = "rgba(168, 85, 247, 0.15)";
        activeColor = `rgba(168, 85, 247, ${Math.min(1, Math.abs(val) * 2 + 0.2)})`;
      }

      ctx.fillStyle = val > 0.01 ? activeColor : baseColor;
      ctx.fill();

      ctx.strokeStyle = val > 0.01 ? "#fff" : "#475569";
      ctx.lineWidth = val > 0.01 ? 1.5 : 1;
      ctx.stroke();

      // Render direction labels for first 24 (every 3rd), extra labels for 24-28
      if (i < 24 && i % 3 === 0) {
        const dirIndex = Math.floor(i / 3);
        ctx.fillStyle = "#94a3b8";
        ctx.font = "10px monospace";
        ctx.textAlign = "right";
        ctx.textBaseline = "middle";
        ctx.fillText(directionLabels[dirIndex], coord.x - 10, coord.y + 10);
      } else if (i >= 24) {
        ctx.fillStyle = "#a855f7";
        ctx.font = "bold 9px monospace";
        ctx.textAlign = "right";
        ctx.textBaseline = "middle";
        ctx.fillText(extraLabels[i - 24], coord.x - 10, coord.y + 10);
      }
    }

    // 4. Draw hidden nodes
    for (let i = 0; i < hiddenSize; i++) {
      const coord = hiddenCoords[i];
      ctx.beginPath();
      ctx.arc(coord.x, coord.y, 6, 0, Math.PI * 2);
      ctx.fillStyle = "#1e293b"; // Dark slate
      ctx.fill();
      ctx.strokeStyle = "#64748b";
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // 5. Draw output nodes & labels
    const outputLabels = ["Virar Esquerda ↶", "Seguir Reto ⬆", "Virar Direita ↷"];
    for (let i = 0; i < outputSize; i++) {
      const coord = outputCoords[i];
      const val = outputs ? outputs[i] : 0;
      const isActive = activeOutputIndex === i;

      ctx.beginPath();
      ctx.arc(coord.x, coord.y, 16, 0, Math.PI * 2);

      // Gradient or highlight color
      if (isActive) {
        ctx.fillStyle = "#10b981"; // Active Emerald
        ctx.strokeStyle = "#fff";
        ctx.lineWidth = 2.5;
      } else {
        ctx.fillStyle = "#1e293b";
        ctx.strokeStyle = "#475569";
        ctx.lineWidth = 1.5;
      }

      ctx.fill();
      ctx.stroke();

      // Render value inside the circle
      ctx.fillStyle = isActive ? "#0f172a" : "#94a3b8";
      ctx.font = "bold 9px monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(val.toFixed(2), coord.x, coord.y);

      // Render behavior labels
      ctx.fillStyle = isActive ? "#34d399" : "#e2e8f0";
      ctx.font = isActive ? "bold 11px Inter, sans-serif" : "11px Inter, sans-serif";
      ctx.textAlign = "left";
      ctx.fillText(outputLabels[i], coord.x + 24, coord.y);
    }
  }, [brain, inputs, outputs, activeOutputIndex]);

  return (
    <div className="flex flex-col h-full bg-[#161618] border border-slate-800 rounded-lg overflow-hidden shadow-2xl font-mono">
      <div className="p-3 border-b border-slate-800 flex justify-between items-center bg-[#1A1A1C]">
        <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
          Topologia do Melhor Indivíduo
        </span>
        <span className="text-[10px] bg-slate-800 px-2 py-0.5 rounded text-slate-300">
          29 In → 15 Hid → 3 Out
        </span>
      </div>
      <div className={`flex-grow p-4 flex items-center justify-center bg-[#0F0F11] relative ${showValues ? '' : 'min-h-[300px]'}`}>
        <canvas
          ref={canvasRef}
          width={450}
          height={showValues ? 320 : 480}
          className={`${showValues ? 'w-1/2 h-auto' : 'w-full h-full max-h-[500px] max-w-[480px]'} block`}
          id="network-diagram-canvas"
        />
        {showValues && inputs && outputs && (
          <div className="w-1/2 h-full overflow-y-auto text-[10px] font-mono pl-4 space-y-0.5 border-l border-slate-800 ml-4">
            <div className="text-violet-400 font-bold text-[9px] uppercase tracking-wider mb-1">Inputs (29)</div>
            {inputs.map((v, i) => (
              <div key={i} className="flex justify-between text-slate-400">
                <span className="text-slate-500">[{i.toString().padStart(2, ' ')}]</span>
                <span className={v > 0.01 ? 'text-slate-200' : 'text-slate-600'}>{v.toFixed(4)}</span>
              </div>
            ))}
            <div className="text-emerald-400 font-bold text-[9px] uppercase tracking-wider mt-2 mb-1">Outputs (3)</div>
            {outputs.map((v, i) => (
              <div key={i} className={`flex justify-between ${activeOutputIndex === i ? 'text-emerald-300 font-bold' : 'text-slate-400'}`}>
                <span className="text-slate-500">[{i}]</span>
                <span>{v.toFixed(4)}</span>
              </div>
            ))}
            <div className="text-slate-600 text-[9px] mt-2">
              turnBias: {(outputs[2] - outputs[0]).toFixed(4)}
            </div>
          </div>
        )}
      </div>
      <div className="p-3 bg-slate-900 grid grid-cols-4 gap-2 text-[10px] text-slate-500 border-t border-slate-800">
        <div className="flex items-center gap-1.5 justify-center">
          <span className="w-2 h-2 rounded-full bg-sky-500/80 inline-block"></span>
          <span>Visão de Muros</span>
        </div>
        <div className="flex items-center gap-1.5 justify-center">
          <span className="w-2 h-2 rounded-full bg-emerald-500/80 inline-block"></span>
          <span>Visão de Comida</span>
        </div>
        <div className="flex items-center gap-1.5 justify-center">
          <span className="w-2 h-2 rounded-full bg-red-500/80 inline-block"></span>
          <span>Visão de Cauda</span>
        </div>
        <div className="flex items-center gap-1.5 justify-center">
          <span className="w-2 h-2 rounded-full bg-purple-500/80 inline-block"></span>
          <span>Sentidos Internos</span>
        </div>
      </div>
    </div>
  );
};
