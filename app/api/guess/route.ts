import { NextResponse } from "next/server";

type OpenAIResponse = {
  output_text?: string;
  output?: Array<{
    content?: Array<{
      type?: string;
      text?: string;
    }>;
  }>;
};

const defaultModel = process.env.OPENAI_MODEL || "gpt-4.1-mini";

function extractText(payload: OpenAIResponse) {
  if (payload.output_text) {
    return payload.output_text;
  }

  const chunks = payload.output
    ?.flatMap((item) => item.content || [])
    .filter((item) => item.type === "output_text" || item.type === "text")
    .map((item) => item.text || "")
    .join("\n")
    .trim();

  return chunks || "";
}

export async function POST(request: Request) {
  const apiKey = process.env.OPENAI_API_KEY;

  if (!apiKey) {
    return NextResponse.json({ error: "缺少 OPENAI_API_KEY 环境变量" }, { status: 500 });
  }

  try {
    const { image, prompt } = (await request.json()) as { image?: string; prompt?: string };

    if (!image) {
      return NextResponse.json({ error: "缺少图像数据" }, { status: 400 });
    }

    const openaiResponse = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model: defaultModel,
        input: [
          {
            role: "system",
            content: [
              {
                type: "input_text",
                text: "你是一个你画我猜游戏里的猜词 AI。你需要根据用户提供的简笔画，猜测最可能的对象，并用 JSON 输出结果。JSON 格式必须是 {\"guess\": string, \"confidence\": string, \"reason\": string }。confidence 用简短中文描述，例如 高 / 中 / 低。reason 用一句中文说明依据。不要输出 JSON 以外的任何内容。"
              }
            ]
          },
          {
            role: "user",
            content: [
              {
                type: "input_text",
                text: `请猜这张画的内容。灵感词仅供参考，不一定正确：${prompt || "未提供"}`
              },
              {
                type: "input_image",
                image_url: image,
                detail: "low"
              }
            ]
          }
        ]
      })
    });

    if (!openaiResponse.ok) {
      const errorText = await openaiResponse.text();
      return NextResponse.json(
        { error: `OpenAI 请求失败: ${errorText}` },
        { status: openaiResponse.status }
      );
    }

    const payload = (await openaiResponse.json()) as OpenAIResponse;
    const text = extractText(payload);

    if (!text) {
      return NextResponse.json({ error: "AI 没有返回可解析内容" }, { status: 502 });
    }

    const parsed = JSON.parse(text) as {
      guess?: string;
      confidence?: string;
      reason?: string;
    };

    return NextResponse.json({
      guess: parsed.guess || "暂时猜不出来",
      confidence: parsed.confidence || "低",
      reason: parsed.reason || "图像线索不足"
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "未知错误";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
