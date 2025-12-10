import db from "../db.server";

// DeepSeek API 配置
const DEEPSEEK_API_KEY = "sk-c62c4cde8fe747faa4d919780339295f";
const DEEPSEEK_API_URL = "https://api.deepseek.com/v1/chat/completions";

/**
 * POST /api/recommendations
 * 获取购物车凑单推荐
 */
export async function action({ request }) {
  console.log("[推荐API] 收到请求:", request.method);

  try {
    let body;
    try {
      body = await request.json();
    } catch (parseError) {
      console.error("[推荐API] ❌ JSON 解析失败:", parseError.message);
      return new Response(
        JSON.stringify({ error: "JSON解析失败", message: parseError.message }),
        { status: 400, headers: { "Content-Type": "application/json" } }
      );
    }

    const { cart, shop } = body;

    console.log("[推荐API] 参数:", {
      shop,
      cart_total: cart?.total_price,
      cart_items: cart?.item_count,
    });

    if (!cart || !shop) {
      return new Response(
        JSON.stringify({ error: "缺少必要参数" }),
        {
          status: 400,
          headers: { "Content-Type": "application/json" },
        }
      );
    }

    // 1. 查找适用的折扣规则
    let currentAmount;
    try {
      currentAmount = cart.total_price / 100;
      if (isNaN(currentAmount)) {
        throw new Error(`Invalid cart total: ${cart.total_price}`);
      }
    } catch (calcError) {
      console.error("[推荐API] ❌ 金额计算失败:", calcError.message);
      return new Response(
        JSON.stringify({ error: "金额计算失败", message: calcError.message }),
        { status: 400, headers: { "Content-Type": "application/json" } }
      );
    }

    console.log("[推荐API] 查询规则，shop:", shop, "当前金额:", currentAmount);

    let applicableRules;
    try {
      // 只有当购物车金额在目标金额减10元到目标金额之间时才推荐
      // 例如：$100的规则，只在 $90-$100 时推荐
      applicableRules = await db.upsellRule.findMany({
        where: {
          shop,
          enabled: true,
          minAmount: {
            gt: currentAmount, // 购物车金额 < 规则门槛
            lte: currentAmount + 10, // 购物车金额 >= 规则门槛 - 10
          },
        },
        orderBy: { minAmount: "asc" }, // 选择门槛最低的规则
        take: 1,
      });
      console.log("[推荐API] 查询结果:", applicableRules.length, "条规则",
        applicableRules.length > 0 ? `(规则: ${applicableRules[0].name})` : "");
    } catch (dbError) {
      console.error("[推荐API] ❌ 数据库查询失败:", dbError.message);
      console.error("[推荐API] 数据库错误堆栈:", dbError.stack);
      return new Response(
        JSON.stringify({ error: "数据库查询失败", message: dbError.message }),
        { status: 500, headers: { "Content-Type": "application/json" } }
      );
    }

    if (applicableRules.length === 0) {
      return new Response(
        JSON.stringify({ hasRecommendation: false }),
        {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }
      );
    }

    const rule = applicableRules[0];

    // 2. 计算需要凑多少钱
    const targetAmount = rule.minAmount;
    const gapAmount = targetAmount - currentAmount;

    // 3. 生成 AI 推荐话术
    const aiMessage = await generateAIMessage(cart, rule, gapAmount);

    // 4. 计算节省金额
    const savings = (targetAmount * rule.discountPercent) / 100;

    return new Response(
      JSON.stringify({
        hasRecommendation: true,
        recommendation: {
          aiMessage,
          rule: {
            name: rule.name,
            minAmount: rule.minAmount,
            discountPercent: rule.discountPercent,
            savings: savings.toFixed(2),
            gapAmount: gapAmount.toFixed(2),
          },
        },
      }),
      {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }
    );
  } catch (error) {
    console.error("[推荐API] ❌ 获取推荐失败");
    console.error("[推荐API] 错误信息:", error.message);
    console.error("[推荐API] 错误堆栈:", error.stack);

    return new Response(
      JSON.stringify({
        error: "获取推荐失败",
        message: error.message,
        stack: process.env.NODE_ENV === 'development' ? error.stack : undefined,
      }),
      {
        status: 500,
        headers: { "Content-Type": "application/json" },
      }
    );
  }
}

/**
 * 使用 DeepSeek AI 生成推荐话术
 */
async function generateAIMessage(cart, rule, gapAmount) {
  console.log("[AI生成] 准备生成推荐话术");

  const systemPrompt = `你是一个专业的电商客服，擅长用亲切、口语化的方式推荐凑单。
要求：
- 用"亲"、"哦"等亲切语气
- 突出优惠力度，让用户感觉占便宜
- 1-2句话，简洁有力
- 强调"凑单"的好处`;

  const userPrompt = `
购物车信息：
${cart.items.map((item) => `- ${item.title || item.product_title} $${(item.price / 100).toFixed(2)}`).join("\n")}
当前总价：$${(cart.total_price / 100).toFixed(2)}

折扣规则：再买 $${gapAmount.toFixed(2)} 就能享受 ${rule.discountPercent}% OFF

请生成一句推荐话术，鼓励用户再买点东西凑单享受折扣。`;

  try {
    console.log("[AI生成] 调用 DeepSeek API");

    const response = await fetch(DEEPSEEK_API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${DEEPSEEK_API_KEY}`,
      },
      body: JSON.stringify({
        model: "deepseek-chat",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
        temperature: 0.8,
        max_tokens: 200,
      }),
    });

    console.log("[AI生成] DeepSeek 响应状态:", response.status);

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`DeepSeek API 调用失败: ${response.status} - ${errorText}`);
    }

    const data = await response.json();
    const message = data.choices[0].message.content;
    console.log("[AI生成] ✓ 成功生成话术");
    return message;
  } catch (error) {
    console.error("[AI生成] ❌ 生成失败:", error.message);
    // 降级：使用模板话术
    const fallbackMessage = `亲，再买 $${gapAmount.toFixed(2)} 就能享受 ${rule.discountPercent}% OFF 啦！算下来能省 $${((rule.minAmount * rule.discountPercent) / 100).toFixed(2)}，超划算哦！💝`;
    console.log("[AI生成] 使用降级方案:", fallbackMessage);
    return fallbackMessage;
  }
}

export async function loader() {
  return new Response(
    JSON.stringify({ message: "请使用 POST 方法发送购物车信息" }),
    {
      status: 405,
      headers: { "Content-Type": "application/json" },
    }
  );
}
