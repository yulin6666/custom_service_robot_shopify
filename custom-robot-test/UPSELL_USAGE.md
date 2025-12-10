# AI Customer Service Upsell Recommendation Feature - Usage Guide

## ✅ Feature Complete

Congratulations! The upsell recommendation feature is fully implemented. Here's how to use it:

## 🎯 Core Features

1. **Merchant Configuration for Discount Rules** (Shopify App Admin)
2. **Automatic Cart Change Monitoring**
3. **AI-Generated Personalized Recommendation Messages**
4. **Auto-opening Chat Window with Recommendations**

## 📖 Usage Steps

### Step 1: Configure Discount Rules

1. Log in to Shopify App Admin
2. Click **"Upsell Recommendation Configuration"** in the navigation menu
3. Click **"Add Rule"** button
4. Fill in the rule details:
   - **Rule Name**: e.g., "$60 Minimum for 10% Off"
   - **Minimum Amount Threshold**: e.g., 60 (means $60)
   - **Discount Percentage**: e.g., 10 (means 10% OFF)
   - **Recommended Product Tags** (Optional): e.g., "accessories,socks"
   - **Enable Status**: Check "Enable this rule"
5. Click **"Create"**

### Step 2: See It in Action

1. Visit your store's front-end
2. Add a product to cart (amount below the threshold)
3. Wait 3 seconds, chat window will auto-open
4. View AI-generated recommendation message and discount card

## 💡 Configuration Examples

### Example 1: Minimum Purchase Discount
```
Rule Name: $60 Minimum for 10% Off
Minimum Amount Threshold: 60
Discount Percentage: 10
Recommended Product Tags: (leave empty)
Enable Status: ✓
```

**Result**: When user has $50 in cart, AI suggests "Add just $10 more to get 10% OFF"

### Example 2: Accessories Bundle
```
Rule Name: Buy Shirts Get Accessories Discount
Minimum Amount Threshold: 80
Discount Percentage: 15
Recommended Product Tags: accessories,socks,belts
Enable Status: ✓
```

**Result**: When user has $65 in cart, AI recommends accessories to reach $80 for 15% OFF

## 🔧 How It Works

```
User adds product to cart
     ↓
Frontend checks cart every 3 seconds
     ↓
Detects cart amount < discount threshold
     ↓
Calls recommendation API (with cart info)
     ↓
Backend finds applicable discount rule
     ↓
DeepSeek AI generates personalized message
     ↓
Returns recommendation result
     ↓
Frontend auto-opens chat window
     ↓
Displays AI recommendation + discount card
```

## 🎨 Interface Preview

### Merchant Configuration Page
```
┌──────────────────────────────────┐
│  Upsell Config    [+ Add Rule]   │
├──────────────────────────────────┤
│                                  │
│  ┌────────────────────────────┐ │
│  │ $60 Min for 10% Off       │ │
│  │ [✓ Enabled]               │ │
│  │ Min $60.00 for 10% OFF    │ │
│  │            [Edit] [Delete] │ │
│  └────────────────────────────┘ │
│                                  │
└──────────────────────────────────┘
```

### Customer Chat Interface
```
┌──────────────────────────────────┐
│  AI Customer Service      ×      │
├──────────────────────────────────┤
│                                  │
│  Hello! I'm your AI assistant    │
│                          14:30   │
│                                  │
│  ┌──────────────────────────┐   │
│  │ Add just $10 more to     │   │
│  │ get 10% OFF! You'll save │   │
│  │ $6 - that's a great deal!│   │
│  │ 💝                        │   │
│  └──────────────────────────┘   │
│                          14:31   │
│                                  │
│  ┌──────────────────────────┐   │
│  │ 🎉 $60 Min for 10% Off   │   │
│  │ Add $10.00 more to get   │   │
│  │ discount                 │   │
│  │ You'll save: $6.00       │   │
│  └──────────────────────────┘   │
│                                  │
├──────────────────────────────────┤
│  Type your question...     [➤]  │
└──────────────────────────────────┘
```

## ⚙️ Advanced Configuration

### Multiple Rules Priority

The system automatically selects the **lowest threshold rule**. For example:
- Rule A: $60 Minimum for 10% OFF
- Rule B: $100 Minimum for 20% OFF

When user has $50 in cart, Rule A is recommended (only $10 more needed).

### Recommended Product Tags

Future versions can use tags to filter recommended products. Current version focuses on discount notifications.

## 🐛 Troubleshooting

### 1. Recommendations Not Showing
- Check if you have enabled rules
- Verify cart amount is below threshold
- Check browser console for errors

### 2. AI Messages Too Generic
- DeepSeek API occasionally fails
- System automatically falls back to template message
- Verify API Key is valid

### 3. Configuration Page Won't Open
- Confirm you're logged into Shopify App
- Check if database migration succeeded
- View server logs

## 📊 Database Structure

```sql
-- Discount Rules Table
UpsellRule {
  id              String   (UUID)
  shop            String   (store domain)
  name            String   (rule name)
  minAmount       Float    (minimum amount threshold)
  discountPercent Float    (discount percentage)
  recommendTag    String?  (recommended product tags)
  enabled         Boolean  (enabled status)
  createdAt       DateTime
  updatedAt       DateTime
}
```

## 🔐 Security

**Note**: Current DeepSeek API Key is hardcoded in code, only suitable for development.

**Production Recommendations**:
1. Move API Key to environment variables
2. Add request rate limiting
3. Validate request sources

## 📈 Future Improvements

1. **Product Recommendations**: Query actual products from Shopify API
2. **A/B Testing**: Test different message variations for conversion rates
3. **Analytics**: Track recommendation effectiveness and acceptance rates
4. **Smart Recommendations**: Recommend based on user behavior
5. **Multi-language Support**: Generate messages based on store language

## 🎉 Test Scenarios

### Scenario 1: User Adds Low-Price Item
1. Add $30 product to cart
2. Wait 3 seconds
3. Chat window opens
4. AI: "Add just $30 more to get 10% OFF!"

### Scenario 2: User Gradually Adds Items
1. Add $25 product
2. Continue adding $25 product (total $50)
3. AI updates: "Just $10 more!"

### Scenario 3: User Reaches Threshold
1. Cart total is $60+
2. No more recommendations shown (threshold reached)

---

**Development Completed**: 2025-12-09
**Version**: v1.0
**Author**: Claude Code

**Enjoy using it! 🎊**
