import React from "react";
import { GenerationLog, Snake } from "../types";
import { Download, Upload, Trash2, Award, Play } from "lucide-react";

interface TrainingLogsProps {
  logs: GenerationLog[];
  allTimeBest: Snake | null;
  onClearLogs: () => void;
  onDownloadBest: () => void;
  onUploadModel: (event: React.ChangeEvent<HTMLInputElement>) => void;
  onTestSavedModel: () => void;
  onContinueTraining: () => void;
  selectedLogView: number;
  setSelectedLogView: (gen: number) => void;
}

export const TrainingLogs: React.FC<TrainingLogsProps> = ({
  logs,
  allTimeBest,
  onClearLogs,
  onDownloadBest,
  onUploadModel,
  onTestSavedModel,
  onContinueTraining,
}) => {
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  return (
    <div className="flex flex-col h-full bg-[#161618] border border-slate-800 rounded-lg overflow-hidden shadow-2xl font-mono">
      <div className="p-3 border-b border-slate-800 bg-[#1A1A1C] flex justify-between items-center">
        <div>
          <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block">
            HISTÓRICO DE LOGS DE GENÉTICA
          </span>
          <span className="text-[10px] text-slate-500 mt-0.5">
            Evolução geracional e persistência do melhor indivíduo
          </span>
        </div>
        <button
          onClick={onClearLogs}
          className="text-[10px] text-red-400 hover:text-red-300 transition-colors flex items-center gap-1 bg-red-950/20 border border-red-900/30 px-2 py-1 rounded"
          title="Limpar Histórico"
        >
          <Trash2 size={12} />
          LIMPAR
        </button>
      </div>

      <div className="p-4 flex flex-col flex-grow">
        {/* Best Model Control Panel */}
        <div className="bg-[#0F0F11] rounded p-3 border border-slate-800 mb-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <div className="p-1 px-1.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                <Award size={16} />
              </div>
              <div>
                <div className="text-[10px] text-slate-500 uppercase tracking-widest">MELHOR CÉREBRO DE SEMPRE (MAX)</div>
                <div className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                  Pontos: <span className="text-emerald-400 text-sm">{allTimeBest ? allTimeBest.score : 0}</span>
                  <span className="text-slate-500">|</span> 
                  Aptidão: <span className="text-sky-400">{allTimeBest?.fitness ? Math.round(allTimeBest.fitness).toLocaleString() : 0}</span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {allTimeBest && (
                <>
                  <button
                    onClick={onDownloadBest}
                    className="px-2 py-1 bg-[#1A1A1C] hover:bg-slate-850 border border-slate-800 text-slate-300 hover:text-emerald-400 text-[10px] font-bold rounded transition-colors flex items-center gap-1 cursor-pointer uppercase"
                  >
                    <Download size={11} />
                    EXPORTAR (.JSON)
                  </button>
                  <button
                    onClick={onTestSavedModel}
                    className="px-2 py-1 bg-emerald-600 hover:bg-emerald-500 text-slate-950 font-bold rounded text-[10px] transition-all cursor-pointer uppercase"
                  >
                    TESTAR CÉREBRO
                  </button>
                  <button
                    onClick={onContinueTraining}
                    className="px-2 py-1 bg-violet-600 hover:bg-violet-500 text-white font-bold rounded text-[10px] transition-all cursor-pointer uppercase"
                  >
                    <Play size={11} />
                    CONTINUAR TREINANDO
                  </button>
                </>
              )}
              <button
                onClick={() => fileInputRef.current?.click()}
                className="px-2 py-1 bg-[#1A1A1C] hover:bg-slate-800 border border-slate-800 text-slate-400 hover:text-slate-200 text-[10px] font-bold rounded transition-colors flex items-center gap-1 cursor-pointer uppercase"
                title="Carregar de pesos"
              >
                <Upload size={11} />
                CARREGAR
              </button>
              <input
                type="file"
                ref={fileInputRef}
                onChange={onUploadModel}
                accept=".json"
                className="hidden"
              />
            </div>
          </div>
        </div>

        {/* Generations Log List */}
        <div className="flex-grow overflow-y-auto pr-1 max-h-[180px]">
          {logs.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-8 text-slate-500">
              <p className="text-[10px] font-mono text-center">NENHUM REGISTRO CAPTURADO ATÉ O MOMENTO.</p>
              <p className="text-[9px] mt-1 text-center max-w-[320px]">
                Inicie o treinamento no painel lateral de controles para ver o histórico generacional.
              </p>
            </div>
          ) : (
            <div className="w-full">
              <table className="w-full text-left text-xs text-slate-300 font-mono">
                <thead className="text-[10px] text-slate-500 uppercase border-b border-slate-800 bg-[#0F0F11] sticky top-0">
                  <tr>
                    <th className="py-1.5 px-3">Geração</th>
                    <th className="py-1.5 px-2 text-right">Max Pts</th>
                    <th className="py-1.5 px-2 text-right">Méd Pts</th>
                    <th className="py-1.5 px-2 text-right">Melhor Aptidão</th>
                    <th className="py-1.5 px-2 text-right">Média Aptidão</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-850 bg-[#0A0A0B]/20">
                  {logs
                    .slice()
                    .reverse()
                    .map((log) => (
                      <tr
                        key={log.generation}
                        className="hover:bg-slate-900/40 transition-colors"
                      >
                        <td className="py-1.5 px-3 font-semibold text-slate-300">
                          GEN #{log.generation}
                        </td>
                        <td className="py-1.5 px-2 text-right font-medium text-emerald-400">
                          {log.bestScore}
                        </td>
                        <td className="py-1.5 px-2 text-right text-slate-400">
                          {log.avgScore.toFixed(1)}
                        </td>
                        <td className="py-1.5 px-2 text-right text-sky-400">
                          {Math.round(log.bestFitness).toLocaleString()}
                        </td>
                        <td className="py-1.5 px-2 text-right text-slate-500">
                          {Math.round(log.avgFitness).toLocaleString()}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Mini generation SVG chart */}
        {logs.length >= 2 && (
          <div className="mt-3 border-t border-slate-800 pt-3">
            <span className="text-[10px] text-slate-500 font-mono uppercase block mb-1">
              Desempenho da Curva Evolutiva (Melhor Pontuação)
            </span>
            <div className="h-10 w-full bg-[#0F0F11] rounded border border-slate-800 p-1">
              <svg className="w-full h-full" viewBox="0 0 100 20" preserveAspectRatio="none">
                {(() => {
                  const maxVal = Math.max(...logs.map((l) => l.bestScore), 1);
                  const points = logs
                    .map((log, index) => {
                      const x = (index / (logs.length - 1)) * 100;
                      const y = 20 - (log.bestScore / maxVal) * 18 - 1;
                      return `${x},${y}`;
                    })
                    .join(" ");

                  return (
                    <>
                      <polyline
                        fill="none"
                        stroke="#10b981"
                        strokeWidth="1.5"
                        points={points}
                      />
                      <polyline
                        fill="none"
                        stroke="rgba(16, 185, 129, 0.15)"
                        strokeWidth="0.5"
                        points={`0,20 ${points} 100,20`}
                      />
                    </>
                  );
                })()}
              </svg>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
