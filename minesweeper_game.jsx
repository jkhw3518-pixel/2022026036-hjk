import React, { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { RefreshCw, Flag, Bomb, Trophy, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const LEVELS = {
  easy: { rows: 9, cols: 9, mines: 10, label: "Easy" },
  medium: { rows: 16, cols: 16, mines: 40, label: "Medium" },
  hard: { rows: 16, cols: 30, mines: 99, label: "Hard" },
};

function createEmptyBoard(rows, cols) {
  return Array.from({ length: rows }, (_, r) =>
    Array.from({ length: cols }, (_, c) => ({
      row: r,
      col: c,
      isMine: false,
      isRevealed: false,
      isFlagged: false,
      neighborMines: 0,
    }))
  );
}

function getNeighbors(row, col, rows, cols) {
  const neighbors = [];
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      const nr = row + dr;
      const nc = col + dc;
      if (nr >= 0 && nr < rows && nc >= 0 && nc < cols) {
        neighbors.push([nr, nc]);
      }
    }
  }
  return neighbors;
}

function placeMines(board, mineCount, safeRow, safeCol) {
  const rows = board.length;
  const cols = board[0].length;
  const forbidden = new Set([
    `${safeRow}-${safeCol}`,
    ...getNeighbors(safeRow, safeCol, rows, cols).map(([r, c]) => `${r}-${c}`),
  ]);

  let placed = 0;
  while (placed < mineCount) {
    const r = Math.floor(Math.random() * rows);
    const c = Math.floor(Math.random() * cols);
    const key = `${r}-${c}`;
    if (board[r][c].isMine || forbidden.has(key)) continue;
    board[r][c].isMine = true;
    placed++;
  }

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (board[r][c].isMine) continue;
      board[r][c].neighborMines = getNeighbors(r, c, rows, cols).filter(
        ([nr, nc]) => board[nr][nc].isMine
      ).length;
    }
  }

  return board;
}

function revealFlood(board, row, col) {
  const rows = board.length;
  const cols = board[0].length;
  const stack = [[row, col]];

  while (stack.length) {
    const [r, c] = stack.pop();
    const cell = board[r][c];
    if (cell.isRevealed || cell.isFlagged) continue;

    cell.isRevealed = true;
    if (cell.neighborMines === 0 && !cell.isMine) {
      for (const [nr, nc] of getNeighbors(r, c, rows, cols)) {
        const next = board[nr][nc];
        if (!next.isRevealed && !next.isMine && !next.isFlagged) {
          stack.push([nr, nc]);
        }
      }
    }
  }

  return board;
}

function revealAllMines(board) {
  return board.map((row) =>
    row.map((cell) => ({
      ...cell,
      isRevealed: cell.isMine ? true : cell.isRevealed,
    }))
  );
}

function countRevealedSafeCells(board) {
  return board.flat().filter((cell) => cell.isRevealed && !cell.isMine).length;
}

function countFlags(board) {
  return board.flat().filter((cell) => cell.isFlagged).length;
}

function Cell({ cell, onReveal, onFlag, gameStatus }) {
  const content = () => {
    if (!cell.isRevealed) {
      return cell.isFlagged ? <Flag className="h-4 w-4" /> : null;
    }
    if (cell.isMine) return <Bomb className="h-4 w-4" />;
    if (cell.neighborMines > 0) return cell.neighborMines;
    return null;
  };

  const baseClass = "h-8 w-8 select-none rounded-lg border text-sm font-bold shadow-sm flex items-center justify-center transition-all";
  const hiddenClass = "bg-slate-100 hover:bg-slate-200 active:scale-95 cursor-pointer";
  const shownClass = cell.isMine ? "bg-red-100 border-red-300" : "bg-white border-slate-200";

  return (
    <button
      onClick={onReveal}
      onContextMenu={(e) => {
        e.preventDefault();
        onFlag();
      }}
      disabled={gameStatus !== "playing" && gameStatus !== "idle"}
      className={`${baseClass} ${cell.isRevealed ? shownClass : hiddenClass}`}
      aria-label={`Cell ${cell.row + 1}-${cell.col + 1}`}
    >
      {content()}
    </button>
  );
}

export default function MinesweeperGame() {
  const [difficulty, setDifficulty] = useState("easy");
  const config = LEVELS[difficulty];

  const [board, setBoard] = useState(() => createEmptyBoard(config.rows, config.cols));
  const [gameStatus, setGameStatus] = useState("idle"); // idle | playing | won | lost
  const [started, setStarted] = useState(false);
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    let timer;
    if (gameStatus === "playing") {
      timer = setInterval(() => setSeconds((s) => s + 1), 1000);
    }
    return () => clearInterval(timer);
  }, [gameStatus]);

  const totalSafeCells = useMemo(
    () => config.rows * config.cols - config.mines,
    [config]
  );

  function resetGame(nextDifficulty = difficulty) {
    const next = LEVELS[nextDifficulty];
    setBoard(createEmptyBoard(next.rows, next.cols));
    setGameStatus("idle");
    setStarted(false);
    setSeconds(0);
  }

  function handleReveal(row, col) {
    if (gameStatus === "won" || gameStatus === "lost") return;

    setBoard((prev) => {
      let nextBoard = prev.map((r) => r.map((cell) => ({ ...cell })));
      const cell = nextBoard[row][col];
      if (cell.isRevealed || cell.isFlagged) return prev;

      if (!started) {
        nextBoard = placeMines(nextBoard, config.mines, row, col);
        setStarted(true);
        setGameStatus("playing");
      }

      const activeCell = nextBoard[row][col];
      if (activeCell.isMine) {
        setGameStatus("lost");
        return revealAllMines(nextBoard);
      }

      nextBoard = revealFlood(nextBoard, row, col);
      const revealedSafe = countRevealedSafeCells(nextBoard);
      if (revealedSafe === totalSafeCells) {
        setGameStatus("won");
      } else {
        setGameStatus("playing");
      }
      return nextBoard;
    });
  }

  function handleFlag(row, col) {
    if (gameStatus === "won" || gameStatus === "lost") return;

    setBoard((prev) => {
      const nextBoard = prev.map((r) => r.map((cell) => ({ ...cell })));
      const cell = nextBoard[row][col];
      if (cell.isRevealed) return prev;
      cell.isFlagged = !cell.isFlagged;
      return nextBoard;
    });
  }

  const flagsUsed = countFlags(board);
  const minesLeft = Math.max(config.mines - flagsUsed, 0);

  const statusText = {
    idle: "Click any cell to start",
    playing: "Game in progress",
    won: "You cleared the board!",
    lost: "Boom! You hit a mine.",
  }[gameStatus];

  return (
    <div className="min-h-screen bg-slate-50 p-4 md:p-8">
      <div className="mx-auto max-w-6xl">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          className="grid gap-6 lg:grid-cols-[320px_1fr]"
        >
          <Card className="rounded-2xl shadow-lg border-0">
            <CardHeader>
              <CardTitle className="text-2xl">💣 Minesweeper</CardTitle>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="space-y-2">
                <div className="text-sm font-medium text-slate-600">Difficulty</div>
                <Select
                  value={difficulty}
                  onValueChange={(value) => {
                    setDifficulty(value);
                    resetGame(value);
                  }}
                >
                  <SelectTrigger className="rounded-xl">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="easy">Easy 9×9 · 10 mines</SelectItem>
                    <SelectItem value="medium">Medium 16×16 · 40 mines</SelectItem>
                    <SelectItem value="hard">Hard 16×30 · 99 mines</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-2xl bg-white p-4 shadow-sm">
                  <div className="text-xs text-slate-500">Time</div>
                  <div className="mt-1 text-2xl font-bold">{seconds}s</div>
                </div>
                <div className="rounded-2xl bg-white p-4 shadow-sm">
                  <div className="text-xs text-slate-500">Mines Left</div>
                  <div className="mt-1 text-2xl font-bold">{minesLeft}</div>
                </div>
              </div>

              <div className="rounded-2xl bg-white p-4 shadow-sm">
                <div className="flex items-center gap-2 text-sm font-medium text-slate-700">
                  {gameStatus === "won" ? (
                    <Trophy className="h-4 w-4" />
                  ) : gameStatus === "lost" ? (
                    <AlertCircle className="h-4 w-4" />
                  ) : (
                    <Flag className="h-4 w-4" />
                  )}
                  Status
                </div>
                <div className="mt-2 text-sm text-slate-600">{statusText}</div>
                <div className="mt-3 text-xs text-slate-500">
                  Left click to reveal, right click to place a flag.
                </div>
              </div>

              <Button onClick={() => resetGame()} className="w-full rounded-2xl">
                <RefreshCw className="mr-2 h-4 w-4" />
                New Game
              </Button>
            </CardContent>
          </Card>

          <Card className="rounded-2xl shadow-lg border-0 overflow-hidden">
            <CardContent className="p-4 md:p-6 overflow-auto">
              <div
                className="inline-grid gap-1 rounded-2xl bg-slate-200 p-3"
                style={{ gridTemplateColumns: `repeat(${config.cols}, minmax(0, 1fr))` }}
              >
                {board.flat().map((cell) => (
                  <Cell
                    key={`${cell.row}-${cell.col}`}
                    cell={cell}
                    gameStatus={gameStatus}
                    onReveal={() => handleReveal(cell.row, cell.col)}
                    onFlag={() => handleFlag(cell.row, cell.col)}
                  />
                ))}
              </div>
            </CardContent>
          </Card>
        </motion.div>
      </div>
    </div>
  );
}
