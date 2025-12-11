import db from "../db.server";
import { checkRateLimit, getRemainingRequests } from "../utils/rate-limit.server";

// DeepSeek API Configuration - Load from environment variables
const DEEPSEEK_API_KEY = process.env.DEEPSEEK_API_KEY;
const DEEPSEEK_API_URL = process.env.DEEPSEEK_API_URL || "https://api.deepseek.com/v1/chat/completions";

// Validate that API key is configured
if (!DEEPSEEK_API_KEY) {
  console.error("[RecommendationAPI] ❌ DEEPSEEK_API_KEY environment variable not set");
}

/**
 * POST /api/recommendations
 * Get product recommendations for cart upselling
 * Requires valid shop parameter for basic origin validation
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
        JSON.stringify({ error: "Invalid request format" }),
        { status: 400, headers: { "Content-Type": "application/json" } }
      );
    }

    const { cart, shop, triggerType = 'cart-add' } = body;

    // Validate required parameters
    if (!cart || !shop) {
      return new Response(
        JSON.stringify({ error: "Missing required parameters: cart and shop" }),
        {
          status: 400,
          headers: { "Content-Type": "application/json" },
        }
      );
    }

    // Validate shop format (basic validation)
    if (typeof shop !== "string" || !shop.includes(".myshopify.com")) {
      return new Response(
        JSON.stringify({ error: "Invalid shop parameter" }),
        {
          status: 400,
          headers: { "Content-Type": "application/json" },
        }
      );
    }

    // Log requests without exposing sensitive information (shop logged for debugging only)
    if (process.env.NODE_ENV === 'development') {
      console.log("[RecommendationAPI] Processing recommendation request");
    }

    // Check rate limit (100 requests per minute per shop)
    if (checkRateLimit(shop, 100, 60000)) {
      const remaining = getRemainingRequests(shop, 100);
      return new Response(
        JSON.stringify({
          error: "Too many requests, please try again later",
          remaining: Math.max(0, remaining)
        }),
        {
          status: 429, // Too Many Requests
          headers: { "Content-Type": "application/json" }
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

    let globalSettings;
    let applicableRules;
    try {
      // Fetch global settings for this shop
      globalSettings = await db.upsellSettings.findUnique({
        where: { shop },
      });

      if (!globalSettings) {
        console.log("[RecommendationAPI] ⚠️ No global settings found for shop:", shop);
        return new Response(
          JSON.stringify({ hasRecommendation: false }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }

      console.log("[RecommendationAPI] Global settings loaded:", {
        triggerOnCartAdd: globalSettings.triggerOnCartAdd,
        triggerOnHesitation: globalSettings.triggerOnHesitation,
        conversationPersona: globalSettings.conversationPersona,
      });

      // Determine query based on trigger type and global settings
      const isHesitationTrigger = triggerType === 'hesitation';

      // Check if this trigger type is enabled globally
      if (isHesitationTrigger && !globalSettings.triggerOnHesitation) {
        console.log("[RecommendationAPI] Hesitation trigger is disabled globally");
        return new Response(
          JSON.stringify({ hasRecommendation: false }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }

      if (!isHesitationTrigger && !globalSettings.triggerOnCartAdd) {
        console.log("[RecommendationAPI] Cart-add trigger is disabled globally");
        return new Response(
          JSON.stringify({ hasRecommendation: false }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }

      const proximityWindow = isHesitationTrigger ? 0 : 10; // No proximity limit for hesitation triggers

      console.log(`[RecommendationAPI] Query rules for triggerType: ${triggerType}, isHesitation: ${isHesitationTrigger}`);

      // Build the where clause (no longer checking per-rule trigger settings)
      let whereClause;
      if (isHesitationTrigger) {
        // For hesitation: return ALL rules above current amount (no proximity window)
        whereClause = {
          shop,
          enabled: true,
          minAmount: {
            gt: currentAmount,
          },
        };
      } else {
        // For cart-add: return rules within proximity window
        whereClause = {
          shop,
          enabled: true,
          minAmount: {
            gt: currentAmount,
            lte: currentAmount + proximityWindow,
          },
        };
      }

      // Don't log sensitive query structure in production
      if (process.env.NODE_ENV === 'development') {
        console.log("[RecommendationAPI] Query clause:", JSON.stringify(whereClause, null, 2));
      }

      applicableRules = await db.upsellRule.findMany({
        where: whereClause,
        orderBy: { minAmount: "asc" },
        take: isHesitationTrigger ? undefined : 1, // Return all for hesitation, just 1 for cart-add
      });
      console.log(`[RecommendationAPI] Query result: ${applicableRules.length} rules for trigger ${triggerType}`,
        applicableRules.length > 0 ? `(first rule: ${applicableRules[0].name})` : "");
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

    // Handle hesitation trigger with multiple rules
    if (triggerType === 'hesitation') {
      console.log(`[RecommendationAPI] Processing ${applicableRules.length} rules for hesitation trigger`);
      const recommendations = await Promise.all(
        applicableRules.map(async (rule) => {
          const gapAmount = rule.minAmount - currentAmount;
          const aiMessage = await generateAIMessage(cart, rule, gapAmount, globalSettings.conversationPersona);
          const savings = (rule.minAmount * rule.discountPercent) / 100;
          return {
            aiMessage,
            rule: {
              name: rule.name,
              minAmount: rule.minAmount,
              discountPercent: rule.discountPercent,
              savings: savings.toFixed(2),
              gapAmount: gapAmount.toFixed(2),
            },
          };
        })
      );

      return new Response(
        JSON.stringify({
          hasRecommendation: true,
          recommendations,
          triggerType: "hesitation",
        }),
        {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }
      );
    }

    // Handle cart-add trigger with single rule (existing logic)
    const rule = applicableRules[0];
    const gapAmount = rule.minAmount - currentAmount;
    const aiMessage = await generateAIMessage(cart, rule, gapAmount, globalSettings.conversationPersona);
    const savings = (rule.minAmount * rule.discountPercent) / 100;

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
        triggerType: "cart-add",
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
async function generateAIMessage(cart, rule, gapAmount, persona = 'friendly-advisor') {
  console.log(`[AIGeneration] Preparing to generate recommendation message with persona: ${persona}`);

  // Define system prompts for different personas
  const systemPrompts = {
    'enthusiastic-urgent': `You are an energetic e-commerce sales assistant focused on creating urgency and excitement. Generate enthusiastic product recommendations to help customers reach a discount threshold.
Requirements:
- Use energetic, exciting, and enthusiastic tone
- Create a sense of urgency - emphasize limited-time deals and FOMO (fear of missing out)
- Highlight how much they'll SAVE and the incredible value
- Use action-oriented language ("Don't miss out!", "Grab it now!")
- Keep it 1-2 sentences, punchy and compelling
- Include relevant emojis for emphasis`,

    'friendly-advisor': `You are a warm and helpful shopping advisor. Generate friendly product recommendations for customers to add items to reach a discount threshold.
Requirements:
- Use friendly, warm, and conversational tone
- Highlight the discount benefit so customers feel they're getting a good deal
- Be empowering and focus on helping them make the best purchase decision
- Keep it to 1-2 sentences, concise and persuasive
- Emphasize the benefit of reaching the threshold
- Use a helpful, consultative approach`,

    'professional-cool': `You are a sophisticated and understated e-commerce professional. Generate refined product recommendations for customers to reach a discount threshold.
Requirements:
- Use professional, formal, and sophisticated tone
- Focus on value and rational benefits (savings, quality, practicality)
- Be understated but compelling - let the numbers speak
- Keep it 1-2 sentences, elegant and concise
- Avoid excessive exclamation marks or casual language
- Appeal to the customer's sense of smart decision-making`
  };

  const systemPrompt = systemPrompts[persona] || systemPrompts['friendly-advisor'];

  const userPrompt = `
Cart Information:
${cart.items.map((item) => `- ${item.title || item.product_title} $${(item.price / 100).toFixed(2)}`).join("\n")}
Current Total: $${(cart.total_price / 100).toFixed(2)}

Discount Rule: Add just $${gapAmount.toFixed(2)} more to get ${rule.discountPercent}% OFF

Please generate a recommendation message to encourage the customer to add more items to reach the discount threshold.`;

  try {
    console.log("[AIGeneration] Calling DeepSeek API");

    // Add timeout using AbortController (10 second timeout)
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 10000);

    try {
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
        signal: controller.signal, // Pass abort signal for timeout
      });

      clearTimeout(timeoutId);

      console.log("[AIGeneration] DeepSeek API response status:", response.status);

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`DeepSeek API call failed: ${response.status}`);
      }

      const data = await response.json();
      const message = data.choices[0].message.content;
      console.log("[AIGeneration] ✓ Successfully generated recommendation");
      return message;
    } catch (fetchError) {
      clearTimeout(timeoutId);
      if (fetchError.name === 'AbortError') {
        throw new Error('DeepSeek API request timeout (10s)');
      }
      throw fetchError;
    }
  } catch (error) {
    console.error("[AIGeneration] ❌ Generation failed:", error.message);
    // Fallback: use template message
    const fallbackMessage = `Add just $${gapAmount.toFixed(2)} more to get ${rule.discountPercent}% OFF! You'll save $${((rule.minAmount * rule.discountPercent) / 100).toFixed(2)} - that's a great deal! 💝`;
    console.log("[AIGeneration] Using fallback message due to API error");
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
