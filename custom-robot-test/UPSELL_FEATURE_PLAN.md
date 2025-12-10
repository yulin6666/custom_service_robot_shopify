# AI 客服凑单推荐功能 - 实现方案

## 功能目标

实现智能凑单推荐：
- 用户加购物车后，AI 主动推荐相关商品
- 基于商家配置的折扣规则（满额折扣、组合优惠等）
- 生成个性化、口语化的推荐话术

## 技术架构

```
┌─────────────────────────────────────────────────────────┐
│                    商店前端                              │
│  ┌──────────────┐      ┌──────────────┐               │
│  │  购物车监听   │─────>│  聊天插件     │               │
│  └──────────────┘      └──────────────┘               │
│         │                      │                        │
│         └──────────┬───────────┘                        │
└────────────────────┼────────────────────────────────────┘
                     │
                     ▼
         ┌──────────────────────┐
         │   Shopify App 后端    │
         ├──────────────────────┤
         │ • 配置管理 API        │
         │ • 商品推荐 API        │
         │ • 折扣规则引擎        │
         └──────────────────────┘
                     │
          ┌──────────┴──────────┐
          ▼                     ▼
    ┌──────────┐         ┌──────────┐
    │  数据库   │         │ DeepSeek │
    │(Prisma)  │         │   API    │
    └──────────┘         └──────────┘
```

## 数据库设计

### 1. 折扣规则表 (UpsellRule)
```prisma
model UpsellRule {
  id            String   @id @default(uuid())
  shop          String   // 店铺域名
  name          String   // 规则名称，如"满$60享9折"
  type          String   // 类型：threshold(满额折扣) / bundle(组合优惠)

  // 满额折扣规则
  minAmount     Float?   // 最低金额门槛
  discountType  String?  // 折扣类型：percentage / fixed
  discountValue Float?   // 折扣值（0.9 表示 9折，10 表示减$10）

  // 推荐商品配置
  recommendProducts String? // 推荐的商品ID列表，JSON格式
  recommendTags     String? // 推荐的商品标签

  // AI 话术配置
  promptTemplate String? // 可选的话术模板

  enabled       Boolean  @default(true)
  priority      Int      @default(0) // 优先级，数字越大越优先
  createdAt     DateTime @default(now())
  updatedAt     DateTime @updatedAt
}
```

### 2. 推荐日志表 (UpsellLog)
```prisma
model UpsellLog {
  id            String   @id @default(uuid())
  shop          String
  sessionId     String   // 用户会话ID
  cartValue     Float    // 购物车金额
  recommendedProduct String // 推荐的商品
  aiMessage     String   // AI 生成的话术
  userAccepted  Boolean? // 用户是否接受（点击查看商品）
  createdAt     DateTime @default(now())
}
```

## API 设计

### 1. 配置管理 API

#### GET /app/api/upsell/rules
获取所有折扣规则
```json
{
  "rules": [
    {
      "id": "rule-123",
      "name": "满$60享9折",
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
创建折扣规则
```json
{
  "name": "满$60享9折",
  "type": "threshold",
  "minAmount": 60,
  "discountType": "percentage",
  "discountValue": 0.9,
  "recommendTags": "accessories,socks"
}
```

#### PUT /app/api/upsell/rules/:id
更新折扣规则

#### DELETE /app/api/upsell/rules/:id
删除折扣规则

### 2. 推荐 API

#### POST /api/recommendations
获取智能推荐
```json
// 请求
{
  "cart": {
    "items": [
      {
        "id": "product-123",
        "title": "蓝色衬衫",
        "price": 50,
        "quantity": 1
      }
    ],
    "total": 50
  }
}

// 响应
{
  "hasRecommendation": true,
  "recommendation": {
    "products": [
      {
        "id": "product-456",
        "title": "经典黑袜",
        "price": 10,
        "image": "https://..."
      }
    ],
    "aiMessage": "亲，这件蓝色衬衫很棒！但如果你再带一双这个 $10 的经典黑袜，凑够 $60，我就能给你个 9 折，算下来袜子等于白送哦！💝",
    "rule": {
      "name": "满$60享9折",
      "savings": 6.0
    }
  }
}
```

## 前端实现

### 1. 购物车监听
```javascript
// 监听购物车变化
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

// 每2秒检查一次购物车
setInterval(watchCart, 2000);

// 或者监听 Shopify 购物车事件
document.addEventListener('cart:updated', (event) => {
  handleCartChange(event.detail.cart);
});
```

### 2. 获取推荐并展示
```javascript
async function handleCartChange(cart) {
  if (cart.item_count === 0) return;

  // 获取推荐
  const response = await fetch('/api/recommendations', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ cart })
  });

  const data = await response.json();

  if (data.hasRecommendation) {
    // 自动打开聊天窗口
    openChatWindow();

    // 显示 AI 推荐
    addBotMessage(data.recommendation.aiMessage);

    // 显示推荐商品卡片
    addProductCard(data.recommendation.products[0]);
  }
}
```

### 3. 商品卡片展示
```javascript
function addProductCard(product) {
  const card = `
    <div class="product-card">
      <img src="${product.image}" alt="${product.title}">
      <div class="product-info">
        <h4>${product.title}</h4>
        <p class="price">$${product.price}</p>
        <button onclick="viewProduct('${product.id}')">查看商品</button>
      </div>
    </div>
  `;
  chatMessages.insertAdjacentHTML('beforeend', card);
}
```

## 后端实现

### 1. 配置页面（Shopify App Admin）
创建 `app/routes/app.upsell.jsx`：
```javascript
import { useState, useEffect } from "react";
import { useLoaderData, useSubmit } from "react-router";

export async function loader({ request }) {
  // 获取所有规则
  const rules = await db.upsellRule.findMany({
    where: { shop: session.shop }
  });
  return { rules };
}

export default function UpsellConfig() {
  const { rules } = useLoaderData();
  const submit = useSubmit();

  return (
    <s-page heading="凑单推荐配置">
      <s-card>
        <s-section heading="折扣规则">
          {rules.map(rule => (
            <RuleCard key={rule.id} rule={rule} />
          ))}
          <s-button onClick={createNewRule}>添加新规则</s-button>
        </s-section>
      </s-card>
    </s-page>
  );
}
```

### 2. 推荐引擎
```javascript
async function generateRecommendation(cart, shop) {
  // 1. 查找适用的规则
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

  // 2. 查找推荐商品
  const recommendProducts = await findRecommendProducts(rule, cart);

  // 3. 生成 AI 话术
  const aiMessage = await generateAIMessage(cart, rule, recommendProducts);

  return {
    products: recommendProducts,
    aiMessage,
    rule
  };
}
```

## DeepSeek AI 话术生成

```javascript
async function generateAIMessage(cart, rule, recommendProducts) {
  const systemPrompt = `你是一个专业的电商客服，擅长用亲切、口语化的方式推荐商品。
规则：
- 用"亲"、"哦"等亲切语气
- 突出优惠力度
- 让用户感觉占便宜
- 不要太长，1-2句话`;

  const userPrompt = `
购物车信息：
${cart.items.map(item => `- ${item.title} $${item.price}`).join('\n')}
购物车总价：$${cart.total}

折扣规则：满 $${rule.minAmount} 享 ${rule.discountValue * 100}% 折扣

推荐商品：${recommendProducts[0].title} $${recommendProducts[0].price}

请生成一句推荐话术，鼓励用户购买推荐商品来凑单享受折扣。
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

## 实施步骤

### Phase 1: 基础功能（1-2天）
- [ ] 创建数据库 Schema
- [ ] 实现配置页面（简单版）
- [ ] 实现推荐 API
- [ ] 前端购物车监听

### Phase 2: AI 集成（1天）
- [ ] 集成 DeepSeek AI
- [ ] 话术生成优化
- [ ] 测试不同场景

### Phase 3: 优化增强（1-2天）
- [ ] 商品卡片 UI 优化
- [ ] 推荐算法优化
- [ ] 数据统计分析
- [ ] A/B 测试

## 商家配置界面设计

```
┌──────────────────────────────────────────┐
│  凑单推荐配置                             │
├──────────────────────────────────────────┤
│                                          │
│  规则列表：                               │
│                                          │
│  ┌────────────────────────────────────┐ │
│  │ 满$60享9折               [启用] ✓  │ │
│  │ 类型：满额折扣                      │ │
│  │ 门槛：$60  折扣：10% OFF            │ │
│  │ 推荐：配饰、袜子类商品               │ │
│  │                    [编辑] [删除]    │ │
│  └────────────────────────────────────┘ │
│                                          │
│  ┌────────────────────────────────────┐ │
│  │ 买衬衫送袜子           [启用] ✓     │ │
│  │ 类型：组合优惠                      │ │
│  │ 主商品：衬衫类  赠品：袜子           │ │
│  │                    [编辑] [删除]    │ │
│  └────────────────────────────────────┘ │
│                                          │
│  [+ 添加新规则]                          │
│                                          │
└──────────────────────────────────────────┘
```

## 预期效果

**用户体验流程：**
1. 用户添加 $50 衬衫到购物车
2. 2秒后，聊天窗口自动弹出
3. AI：「亲，这件衬衫很棒！但如果你再带一双这个 $10 的经典黑袜，凑够 $60，我就能给你个 9 折，算下来袜子等于白送哦！💝」
4. 展示袜子商品卡片，点击可查看详情
5. 用户点击 → 跳转到商品页面 → 加购 → 享受折扣

## 成本估算

- DeepSeek API：每次推荐约 200 tokens
- 1000 次推荐 ≈ $0.03
- 极低成本，可忽略不计

---

**是否开始实现？**
