# AI Customer Service Upsell Recommendation Feature - Implementation Plan

## Feature Objectives

Implement intelligent upsell recommendations:
- AI proactively recommends related products after users add items to cart
- Based on merchant-configured discount rules (minimum purchase discounts, bundle deals, etc.)
- Generate personalized, conversational recommendation copy

## Technical Architecture

```
┌─────────────────────────────────────────────────────────┐
│                    Store Frontend                       │
│  ┌──────────────┐      ┌──────────────┐               │
│  │Cart Listener │─────>│ Chat Widget   │               │
│  └──────────────┘      └──────────────┘               │
│         │                      │                        │
│         └──────────┬───────────┘                        │
└────────────────────┼────────────────────────────────────┘
                     │
                     ▼
         ┌──────────────────────┐
         │   Shopify App Backend │
         ├──────────────────────┤
         │ • Config API          │
         │ • Recommendation API  │
         │ • Discount Rules      │
         └──────────────────────┘
                     │
          ┌──────────┴──────────┐
          ▼                     ▼
    ┌──────────┐         ┌──────────┐
    │ Database  │         │ DeepSeek │
    │(Prisma)  │         │   API    │
    └──────────┘         └──────────┘
```

## Database Design

### 1. Discount Rules Table (UpsellRule)
```prisma
model UpsellRule {
  id            String   @id @default(uuid())
  shop          String   // Store domain
  name          String   // Rule name, e.g., "$60 Minimum for 10% Off"
  type          String   // Type: threshold (minimum purchase) / bundle (combo deal)

  // Minimum purchase discount rules
  minAmount     Float?   // Minimum amount threshold
  discountType  String?  // Discount type: percentage / fixed
  discountValue Float?   // Discount value (0.9 = 10% off, 10 = $10 off)

  // Product recommendation config
  recommendProducts String? // Recommended product IDs (JSON format)
  recommendTags     String? // Recommended product tags

  // AI message template
  promptTemplate String? // Optional custom template

  enabled       Boolean  @default(true)
  priority      Int      @default(0) // Priority, higher = more important
  createdAt     DateTime @default(now())
  updatedAt     DateTime @updatedAt
}
```

### 2. Recommendation Log Table (UpsellLog)
```prisma
model UpsellLog {
  id            String   @id @default(uuid())
  shop          String
  sessionId     String   // User session ID
  cartValue     Float    // Cart total
  recommendedProduct String // Recommended product
  aiMessage     String   // Generated AI message
  userAccepted  Boolean? // Did user accept (click product)?
  createdAt     DateTime @default(now())
}
```

## API Design

### 1. Configuration Management API

#### GET /app/api/upsell/rules
Get all discount rules
```json
{
  "rules": [
    {
      "id": "rule-123",
      "name": "$60 Minimum for 10% Off",
      "type": "threshold",
      "minAmount": 60,
      "discountType": "percentage",
      "discountValue": 0.9,
      "enabled": true
    }
  ]
}
```

#### POST /app/api/upsell/rules
Create discount rule
```json
{
  "name": "$60 Minimum for 10% Off",
  "type": "threshold",
  "minAmount": 60,
  "discountType": "percentage",
  "discountValue": 0.9,
  "recommendTags": "accessories,socks"
}
```

#### PUT /app/api/upsell/rules/:id
Update discount rule

#### DELETE /app/api/upsell/rules/:id
Delete discount rule

### 2. Recommendation API

#### POST /api/recommendations
Get intelligent recommendations
```json
// Request
{
  "cart": {
    "items": [
      {
        "id": "product-123",
        "title": "Blue Shirt",
        "price": 50,
        "quantity": 1
      }
    ],
    "total": 50
  }
}

// Response
{
  "hasRecommendation": true,
  "recommendation": {
    "products": [
      {
        "id": "product-456",
        "title": "Classic Black Socks",
        "price": 10,
        "image": "https://..."
      }
    ],
    "aiMessage": "This blue shirt looks great! But if you add this $10 classic black socks, you'll reach $60 and get 10% off - the socks basically pay for themselves! 💝",
    "rule": {
      "name": "$60 Minimum for 10% Off",
      "savings": 6.0
    }
  }
}
```

## Frontend Implementation

### 1. Cart Watcher
```javascript
// Watch for cart changes
let lastCartState = null;

function watchCart() {
  fetch('/cart.js')
    .then(res => res.json())
    .then(cart => {
      const cartChanged = JSON.stringify(cart) !== lastCartState;
      if (cartChanged) {
        lastCartState = JSON.stringify(cart);
        handleCartChange(cart);
      }
    });
}

// Check cart every 2 seconds
setInterval(watchCart, 2000);

// Or listen to Shopify cart events
document.addEventListener('cart:updated', (event) => {
  handleCartChange(event.detail.cart);
});
```

### 2. Get Recommendations and Display
```javascript
async function handleCartChange(cart) {
  if (cart.item_count === 0) return;

  // Get recommendations
  const response = await fetch('/api/recommendations', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ cart })
  });

  const data = await response.json();

  if (data.hasRecommendation) {
    // Auto-open chat window
    openChatWindow();

    // Display AI recommendation
    addBotMessage(data.recommendation.aiMessage);

    // Display product card
    addProductCard(data.recommendation.products[0]);
  }
}
```

### 3. Product Card Display
```javascript
function addProductCard(product) {
  const card = `
    <div class="product-card">
      <img src="${product.image}" alt="${product.title}">
      <div class="product-info">
        <h4>${product.title}</h4>
        <p class="price">$${product.price}</p>
        <button onclick="viewProduct('${product.id}')">View Product</button>
      </div>
    </div>
  `;
  chatMessages.insertAdjacentHTML('beforeend', card);
}
```

## Backend Implementation

### 1. Configuration Page (Shopify App Admin)
Create `app/routes/app.upsell.jsx`:
```javascript
import { useState, useEffect } from "react";
import { useLoaderData, useSubmit } from "react-router";

export async function loader({ request }) {
  // Get all rules
  const rules = await db.upsellRule.findMany({
    where: { shop: session.shop }
  });
  return { rules };
}

export default function UpsellConfig() {
  const { rules } = useLoaderData();
  const submit = useSubmit();

  return (
    <s-page heading="Upsell Recommendation Configuration">
      <s-card>
        <s-section heading="Discount Rules">
          {rules.map(rule => (
            <RuleCard key={rule.id} rule={rule} />
          ))}
          <s-button onClick={createNewRule}>Add New Rule</s-button>
        </s-section>
      </s-card>
    </s-page>
  );
}
```

### 2. Recommendation Engine
```javascript
async function generateRecommendation(cart, shop) {
  // 1. Find applicable rules
  const rules = await db.upsellRule.findMany({
    where: {
      shop,
      enabled: true,
      minAmount: { gt: cart.total }
    },
    orderBy: { priority: 'desc' }
  });

  if (rules.length === 0) return null;

  const rule = rules[0];

  // 2. Find recommended products
  const recommendProducts = await findRecommendProducts(rule, cart);

  // 3. Generate AI message
  const aiMessage = await generateAIMessage(cart, rule, recommendProducts);

  return {
    products: recommendProducts,
    aiMessage,
    rule
  };
}
```

## DeepSeek AI Message Generation

```javascript
async function generateAIMessage(cart, rule, recommendProducts) {
  const systemPrompt = `You are a professional e-commerce customer service representative. Generate friendly, casual product recommendations.
Rules:
- Use warm, conversational tone
- Highlight the discount benefit
- Make users feel they're getting a great deal
- Keep it short, 1-2 sentences`;

  const userPrompt = `
Cart Information:
${cart.items.map(item => `- ${item.title} $${item.price}`).join('\n')}
Cart Total: $${cart.total}

Discount Rule: Minimum $${rule.minAmount} for ${rule.discountValue * 100}% discount

Recommended Product: ${recommendProducts[0].title} $${recommendProducts[0].price}

Generate a recommendation message to encourage the user to buy the recommended product to reach the discount threshold.
`;

  const response = await fetch('https://api.deepseek.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${DEEPSEEK_API_KEY}`
    },
    body: JSON.stringify({
      model: 'deepseek-chat',
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt }
      ],
      temperature: 0.8,
      max_tokens: 200
    })
  });

  const data = await response.json();
  return data.choices[0].message.content;
}
```

## Implementation Steps

### Phase 1: Basic Functionality (1-2 days)
- [ ] Create database schema
- [ ] Implement configuration page (simple version)
- [ ] Implement recommendation API
- [ ] Frontend cart watcher

### Phase 2: AI Integration (1 day)
- [ ] Integrate DeepSeek AI
- [ ] Optimize message generation
- [ ] Test various scenarios

### Phase 3: Optimization (1-2 days)
- [ ] Product card UI optimization
- [ ] Recommendation algorithm optimization
- [ ] Analytics and reporting
- [ ] A/B testing

## Merchant Configuration Interface Design

```
┌──────────────────────────────────────────┐
│  Upsell Recommendation Configuration     │
├──────────────────────────────────────────┤
│                                          │
│  Rule List:                              │
│                                          │
│  ┌────────────────────────────────────┐ │
│  │ $60 Minimum for 10% Off [Enabled] ✓│ │
│  │ Type: Minimum Purchase              │ │
│  │ Threshold: $60  Discount: 10% OFF   │ │
│  │ Recommended: Accessories, Socks     │ │
│  │                    [Edit] [Delete]   │ │
│  └────────────────────────────────────┘ │
│                                          │
│  ┌────────────────────────────────────┐ │
│  │ Buy Shirt Get Socks [Enabled] ✓    │ │
│  │ Type: Bundle Deal                   │ │
│  │ Main Product: Shirts  Gift: Socks   │ │
│  │                    [Edit] [Delete]   │ │
│  └────────────────────────────────────┘ │
│                                          │
│  [+ Add New Rule]                        │
│                                          │
└──────────────────────────────────────────┘
```

## Expected User Experience

**User Flow:**
1. User adds $50 shirt to cart
2. After 2 seconds, chat window auto-opens
3. AI: "This blue shirt looks great! But if you add this $10 classic black socks, you'll reach $60 and get 10% off - the socks basically pay for themselves! 💝"
4. Display socks product card, click to view details
5. User clicks → Navigates to product page → Adds to cart → Enjoys discount

## Cost Estimation

- DeepSeek API: ~200 tokens per recommendation
- 1000 recommendations ≈ $0.03
- Extremely low cost, negligible

---

**Ready to start implementation?**
