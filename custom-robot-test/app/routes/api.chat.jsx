import crypto from "crypto";

// 会话存储（内存中，重启后会丢失）
const sessions = new Map();

// DeepSeek API 配置
const DEEPSEEK_API_KEY = "sk-c62c4cde8fe747faa4d919780339295f";
const DEEPSEEK_API_URL = "https://api.deepseek.com/v1/chat/completions";

/**
 * 调用 DeepSeek API
 */
async function callDeepSeek(messages) {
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
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`DeepSeek API 错误: ${response.status} - ${errorText}`);
    }

    const data = await response.json();
    return data.choices[0].message.content;
  } catch (error) {
    console.error("调用 DeepSeek API 失败:", error);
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
 * 处理聊天请求
 */
export async function action({ request }) {
  try {
    const body = await request.json();
    const { message, session_id } = body;

    if (!message || typeof message !== "string" || message.trim() === "") {
      return new Response(
        JSON.stringify({ error: "消息不能为空" }),
        {
          status: 400,
          headers: { "Content-Type": "application/json" },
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
