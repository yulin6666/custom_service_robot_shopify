import crypto from "crypto";
import { checkRateLimit, getRemainingRequests } from "../utils/rate-limit.server";

// DeepSeek API Configuration - Load from environment variables
const DEEPSEEK_API_KEY = process.env.DEEPSEEK_API_KEY;
const DEEPSEEK_API_URL = process.env.DEEPSEEK_API_URL || "https://api.deepseek.com/v1/chat/completions";

// Validate that API key is configured
if (!DEEPSEEK_API_KEY) {
  console.error("[ChatAPI] ❌ DEEPSEEK_API_KEY environment variable not set");
}

// 会话存储（内存中，重启后会丢失）
// TODO: 迁移到数据库存储
const sessions = new Map();

/**
 * 调用 DeepSeek API
 */
async function callDeepSeek(messages) {
  try {
    // Add timeout using AbortController (15 second timeout for chat)
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 15000);

    try {
      const response = await fetch(DEEPSEEK_API_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${DEEPSEEK_API_KEY}`,
        },
        body: JSON.stringify({
          model: "deepseek-chat",
          messages: messages,
          temperature: 0.7,
          max_tokens: 2000,
        }),
        signal: controller.signal, // Pass abort signal for timeout
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`DeepSeek API 错误: ${response.status}`);
      }

      const data = await response.json();
      return data.choices[0].message.content;
    } catch (fetchError) {
      clearTimeout(timeoutId);
      if (fetchError.name === 'AbortError') {
        throw new Error('DeepSeek API 请求超时 (15秒)');
      }
      throw fetchError;
    }
  } catch (error) {
    console.error("[ChatAPI] DeepSeek API call failed:", error.message);
    throw error;
  }
}

/**
 * 获取或创建会话
 */
function getOrCreateSession(sessionId) {
  if (!sessionId || !sessions.has(sessionId)) {
    // 创建新会话
    const newSessionId = crypto.randomUUID();
    sessions.set(newSessionId, {
      id: newSessionId,
      messages: [
        {
          role: "system",
          content: "你是一个专业、友好的客服助手。请用简洁、清晰的语言回答用户的问题。",
        },
      ],
      createdAt: new Date(),
    });
    return sessions.get(newSessionId);
  }

  return sessions.get(sessionId);
}

/**
 * POST /apps/api/chat
 * 处理聊天请求 - 需要有效的 shop 参数
 */
export async function action({ request }) {
  try {
    const body = await request.json();
    const { message, session_id, shop } = body;

    // 验证必填参数
    if (!shop || typeof shop !== "string" || shop.trim() === "") {
      return new Response(
        JSON.stringify({ error: "缺少必需的 shop 参数" }),
        {
          status: 400,
          headers: { "Content-Type": "application/json" },
        }
      );
    }

    if (!message || typeof message !== "string" || message.trim() === "") {
      return new Response(
        JSON.stringify({ error: "消息不能为空" }),
        {
          status: 400,
          headers: { "Content-Type": "application/json" },
        }
      );
    }

    // Check rate limit (50 messages per minute per shop)
    if (checkRateLimit(shop, 50, 60000)) {
      const remaining = getRemainingRequests(shop, 50);
      return new Response(
        JSON.stringify({
          error: "消息发送过于频繁，请稍后再试",
          remaining: Math.max(0, remaining)
        }),
        {
          status: 429, // Too Many Requests
          headers: { "Content-Type": "application/json" }
        }
      );
    }

    // 获取或创建会话
    const session = getOrCreateSession(session_id);

    // 添加用户消息到会话历史
    session.messages.push({
      role: "user",
      content: message,
    });

    // 调用 DeepSeek API
    const aiResponse = await callDeepSeek(session.messages);

    // 添加 AI 回复到会话历史
    session.messages.push({
      role: "assistant",
      content: aiResponse,
    });

    // 限制会话历史长度（保留最近 20 条消息 + system message）
    if (session.messages.length > 21) {
      session.messages = [
        session.messages[0], // 保留 system message
        ...session.messages.slice(-20), // 保留最近 20 条
      ];
    }

    return {
      response: aiResponse,
      session_id: session.id,
      status: "success",
    };
  } catch (error) {
    console.error("处理聊天请求失败:", error);
    return new Response(
      JSON.stringify({
        error: "处理请求失败",
        message: error.message,
        status: "error",
      }),
      {
        status: 500,
        headers: { "Content-Type": "application/json" },
      }
    );
  }
}

/**
 * GET /apps/api/chat
 * 返回方法不允许的提示
 */
export async function loader() {
  return new Response(
    JSON.stringify({ message: "请使用 POST 方法发送聊天消息" }),
    {
      status: 405,
      headers: { "Content-Type": "application/json" },
    }
  );
}
