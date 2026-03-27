"use client";

import { useEffect, useMemo, useRef, useState } from "react";

const PROMPTS = ["猫", "自行车", "苹果", "房子", "太阳", "雨伞", "树", "飞机"];
const CANVAS_WIDTH = 960;
const CANVAS_HEIGHT = 640;

type GuessResponse = {
  guess: string;
  confidence?: string;
  reason?: string;
};

type Point = {
  x: number;
  y: number;
};

export default function Home() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const drawingRef = useRef(false);
  const lastPointRef = useRef<Point | null>(null);
  const startTimeRef = useRef<number | null>(null); // Added startTimeRef

  const [lineWidth, setLineWidth] = useState(8);
  const [brushColor, setBrushColor] = useState("#2c1d12");
  const [status, setStatus] = useState("开始画吧，AI 会尝试猜你画的是什么。");
  const [drawingTime, setDrawingTime] = useState(0); // Added drawingTime state
  const [guessResult, setGuessResult] = useState<GuessResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [prompt, setPrompt] = useState(PROMPTS[0]);

  const brushOptions = useMemo(
    () => [
      { color: "#2c1d12", label: "炭笔" },
      { color: "#cb5f2f", label: "朱砂" },
      { color: "#1f7a6b", label: "松石" },
      { color: "#5674b9", label: "青蓝" }
    ],
    []
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }

    const context = canvas.getContext("2d");
    if (!context) {
      return;
    }

    context.fillStyle = "#fffdf8";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.lineCap = "round";
    context.lineJoin = "round";
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) {
      return;
    }

    context.strokeStyle = brushColor;
    context.lineWidth = lineWidth;
  }, [brushColor, lineWidth]);

  const getPoint = (event: React.PointerEvent<HTMLCanvasElement>): Point | null => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return null;
    }

    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;

    return {
      x: (event.clientX - rect.left) * scaleX,
      y: (event.clientY - rect.top) * scaleY
    };
  };

  const startDrawing = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const point = getPoint(event);
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");

    if (!point || !canvas || !context) {
      return;
    }

    drawingRef.current = true;
    lastPointRef.current = point;
    startTimeRef.current = Date.now(); // Start timer
    canvas.setPointerCapture(event.pointerId);

    context.beginPath();
    context.arc(point.x, point.y, lineWidth / 2, 0, Math.PI * 2);
    context.fillStyle = brushColor;
    context.fill();
    setStatus("继续画，完成后点“让 AI 猜”。");
  };

  const draw = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) {
      return;
    }

    const point = getPoint(event);
    const lastPoint = lastPointRef.current;
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");

    if (!point || !lastPoint || !context) {
      return;
    }

    context.beginPath();
    context.moveTo(lastPoint.x, lastPoint.y);
    context.lineTo(point.x, point.y);
    context.stroke();
    lastPointRef.current = point;
  };

  const stopDrawing = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (canvas?.hasPointerCapture(event.pointerId)) {
      canvas.releasePointerCapture(event.pointerId);
    }
    drawingRef.current = false;
    lastPointRef.current = null;

    if (startTimeRef.current) { // Calculate and update drawing time
      const duration = (Date.now() - startTimeRef.current) / 1000; // in seconds
      setDrawingTime((prevTime) => prevTime + duration);
    }
    startTimeRef.current = null;
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) {
      return;
    }

    context.clearRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = "#fffdf8";
    context.fillRect(0, 0, canvas.width, canvas.height);
    setGuessResult(null);
    setStatus("画布已清空，重新开始吧。");
    setDrawingTime(0); // Reset drawing time
  };

  const randomPrompt = () => {
    const nextPrompt = PROMPTS[Math.floor(Math.random() * PROMPTS.length)];
    setPrompt(nextPrompt);
    setDrawingTime(0); // Reset drawing time
  };

  const handleGuess = async () => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }

    setLoading(true);
    setGuessResult(null);
    setStatus("AI 正在看图猜词...");

    try {
      const response = await fetch("/api/guess", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          image: canvas.toDataURL("image/png"),
          prompt
        })
      });

      const data = (await response.json()) as GuessResponse & { error?: string };

      if (!response.ok) {
        throw new Error(data.error || "AI 猜词失败");
      }

      setGuessResult(data);
      setStatus("AI 已经给出答案。你可以继续改画，再让它重猜一次。");
    } catch (error) {
      const message = error instanceof Error ? error.message : "服务暂时不可用";
      setStatus(message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="page-shell">
      <section className="hero-card">
        <div className="hero-copy">
          <span className="eyebrow">AI 你画我猜</span>
          <h1>把你的涂鸦交给 GPT 来猜。</h1>
          <p>
            这是一个实时在线画图小游戏：玩家在画布上创作，服务端直接请求 GPT API 识别图像内容，返回猜测结果、把握度和判断依据。
          </p>
        </div>
        <div className="prompt-card">
          <p>灵感词</p>
          <strong>{prompt}</strong>
          <button type="button" onClick={randomPrompt}>
            换一个主题
          </button>
        </div>
      </section>

      <section className="workspace">
        <div className="canvas-panel" ref={wrapperRef}>
          <div className="panel-topbar">
            <div>
              <span className="panel-label">画布</span>
              <h2>自由作画区</h2>
            </div>
            <div className="topbar-actions">
              <div className="drawing-time">
                作画时长：{drawingTime.toFixed(1)} 秒
              </div>
              <button type="button" className="ghost-button" onClick={clearCanvas}>
                清空
              </button>
              <button type="button" className="primary-button" onClick={handleGuess} disabled={loading}>
                {loading ? "AI 猜测中..." : "让 AI 猜"}
              </button>
            </div>
          </div>

          <canvas
            ref={canvasRef}
            width={CANVAS_WIDTH}
            height={CANVAS_HEIGHT}
            className="drawing-canvas"
            onPointerDown={startDrawing}
            onPointerMove={draw}
            onPointerUp={stopDrawing}
            onPointerLeave={stopDrawing}
          />

          <div className="toolbar">
            <div className="swatches">
              {brushOptions.map((option) => (
                <button
                  key={option.color}
                  type="button"
                  className={option.color === brushColor ? "swatch active" : "swatch"}
                  style={{ backgroundColor: option.color }}
                  aria-label={option.label}
                  onClick={() => setBrushColor(option.color)}
                />
              ))}
            </div>
            <label className="range-control">
              <span>笔触 {lineWidth}px</span>
              <input
                type="range"
                min="2"
                max="24"
                step="1"
                value={lineWidth}
                onChange={(event) => setLineWidth(Number(event.target.value))}
              />
            </label>
          </div>
        </div>

        <aside className="result-panel">
          <div className="result-block status-block">
            <span className="panel-label">状态</span>
            <p>{status}</p>
          </div>

          <div className="result-block">
            <span className="panel-label">AI 猜测</span>
            {guessResult ? (
              <>
                <h3>{guessResult.guess}</h3>
                <dl>
                  <div>
                    <dt>把握度</dt>
                    <dd>{guessResult.confidence || "未提供"}</dd>
                  </div>
                  <div>
                    <dt>判断依据</dt>
                    <dd>{guessResult.reason || "未提供"}</dd>
                  </div>
                </dl>
              </>
            ) : (
              <p>画完后点击“让 AI 猜”，结果会显示在这里。</p>
            )}
          </div>

          <div className="result-block hint-block">
            <span className="panel-label">玩法建议</span>
            <ul>
              <li>先用大轮廓，再加上关键细节。</li>
              <li>尝试围绕灵感词作画，测试 AI 识别能力。</li>
              <li>同一张图可反复修改并重新猜测。</li>
            </ul>
          </div>
        </aside>
      </section>
    </main>
  );
}
