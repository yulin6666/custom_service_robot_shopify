import db from "../db.server";

// DeepSeek API Configuration
const DEEPSEEK_API_KEY = "sk-c62c4cde8fe747faa4d919780339295f";
const DEEPSEEK_API_URL = "https://api.deepseek.com/v1/chat/completions";

/**
 * POST /api/recommendations
 * Get product recommendations for cart upselling
 */
export async function action({ request }) {
  console.log("[RecommendationAPI] Received request:", request.method);

  try {
    let body;
    try {
      body = await request.json();
    } catch (parseError) {
      console.error("[RecommendationAPI] ❌ JSON parsing failed:", parseError.message);
      return new Response(
        JSON.stringify({ error: "JSON parsing failed", message: parseError.message }),
        { status: 400, headers: { "Content-Type": "application/json" } }
      );
    }

    const { cart, shop } = body;

    console.log("[RecommendationAPI] Parameters:", {
      shop,
      cart_total: cart?.total_price,
      cart_items: cart?.item_count,
    });

    if (!cart || !shop) {
      return new Response(
        JSON.stringify({ error: "Missing required parameters" }),
        {
          status: 400,
          headers: { "Content-Type": "application/json" },
        }
      );
    }

    // 1. Find applicable discount rules
    let currentAmount;
    try {
      currentAmount = cart.total_price / 100;
      if (isNaN(currentAmount)) {
        throw new Error(`Invalid cart total: ${cart.total_price}`);
      }
    } catch (calcError) {
      console.error("[RecommendationAPI] ❌ Amount calculation failed:", calcError.message);
      return new Response(
        JSON.stringify({ error: "Amount calculation failed", message: calcError.message }),
        { status: 400, headers: { "Content-Type": "application/json" } }
      );
    }

    console.log("[RecommendationAPI] Query rules for shop:", shop, "current amount:", currentAmount);

    let applicableRules;
    try {
      // Only show recommendations when cart is within $10 of the target threshold
      // Example: For a $100 rule, only recommend when cart is $90-$100
      applicableRules = await db.upsellRule.findMany({
        where: {
          shop,
          enabled: true,
          minAmount: {
            gt: currentAmount, // Cart amount < rule threshold
            lte: currentAmount + 10, // Cart amount >= rule threshold - 10
          },
        },
        orderBy: { minAmount: "asc" }, // Select the lowest threshold rule
        take: 1,
      });
      console.log("[RecommendationAPI] Query result:", applicableRules.length, "rules",
        applicableRules.length > 0 ? `(rule: ${applicableRules[0].name})` : "");
    } catch (dbError) {
      console.error("[RecommendationAPI] ❌ Database query failed:", dbError.message);
      console.error("[RecommendationAPI] Database error stack:", dbError.stack);
      return new Response(
        JSON.stringify({ error: "Database query failed", message: dbError.message }),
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

    // 2. Calculate how much customer needs to add to cart
    const targetAmount = rule.minAmount;
    const gapAmount = targetAmount - currentAmount;

    // 3. Generate AI recommendation message
    const aiMessage = await generateAIMessage(cart, rule, gapAmount);

    // 4. Calculate savings amount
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
    console.error("[RecommendationAPI] ❌ Failed to get recommendations");
    console.error("[RecommendationAPI] Error message:", error.message);
    console.error("[RecommendationAPI] Error stack:", error.stack);

    return new Response(
      JSON.stringify({
        error: "Failed to get recommendations",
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
 * Generate recommendation message using DeepSeek AI
 */
async function generateAIMessage(cart, rule, gapAmount) {
  console.log("[AIGeneration] Preparing to generate recommendation message");

  const systemPrompt = `You are a professional e-commerce customer service representative. Generate friendly, casual product recommendations for customers to add items to reach a discount threshold.
Requirements:
- Use friendly and warm tone
- Highlight the discount benefit so customers feel they're getting a good deal
- Keep it to 1-2 sentences, concise and persuasive
- Emphasize the benefit of reaching the threshold`;

  const userPrompt = `
Cart Information:
${cart.items.map((item) => `- ${item.title || item.product_title} $${(item.price / 100).toFixed(2)}`).join("\n")}
Current Total: $${(cart.total_price / 100).toFixed(2)}

Discount Rule: Add just $${gapAmount.toFixed(2)} more to get ${rule.discountPercent}% OFF

Please generate a recommendation message to encourage the customer to add more items to reach the discount threshold.`;

  try {
    console.log("[AIGeneration] Calling DeepSeek API");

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

    console.log("[AIGeneration] DeepSeek API response status:", response.status);

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`DeepSeek API call failed: ${response.status} - ${errorText}`);
    }

    const data = await response.json();
    const message = data.choices[0].message.content;
    console.log("[AIGeneration] ✓ Successfully generated recommendation");
    return message;
  } catch (error) {
    console.error("[AIGeneration] ❌ Generation failed:", error.message);
    // Fallback: use template message
    const fallbackMessage = `Add just $${gapAmount.toFixed(2)} more to get ${rule.discountPercent}% OFF! You'll save $${((rule.minAmount * rule.discountPercent) / 100).toFixed(2)} - that's a great deal! 💝`;
    console.log("[AIGeneration] Using fallback message:", fallbackMessage);
    return fallbackMessage;
  }
}

export async function loader() {
  return new Response(
    JSON.stringify({ message: "Please use POST method to send cart information" }),
    {
      status: 405,
      headers: { "Content-Type": "application/json" },
    }
  );
}
