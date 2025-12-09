# AI 客服聊天功能使用说明

## 功能概述

已将 `ai-chat-widget` 改造为一个完整的客服聊天系统，集成了 DeepSeek 大模型。

## 实现的功能

### 前端功能
- ✅ 右下角固定的聊天气泡按钮
- ✅ 点击展开/收起聊天窗口
- ✅ 用户消息和 AI 回复的区分显示
- ✅ 消息时间戳
- ✅ 打字中的加载动画
- ✅ 自动滚动到最新消息
- ✅ 回车键快捷发送
- ✅ 可自定义主题颜色（通过 Shopify 主题编辑器）

### 后端功能
- ✅ DeepSeek API 集成
- ✅ 会话管理（Session Management）
- ✅ 对话历史记录（最多保留 20 条消息）
- ✅ 错误处理和友好的错误提示

## 技术架构

```
前端 (Liquid + Vanilla JS)
    ↓
Shopify App 后端 (React Router)
    ↓
DeepSeek API (deepseek-chat)
```

## 文件结构

```
custom-robot-test/
├── extensions/ai-chat-widget/
│   └── blocks/
│       └── chat-bubble.liquid         # 前端聊天界面
└── app/
    └── routes/
        └── apps.api.chat.jsx          # 后端 API 路由
```

## 使用方法

### 1. 启动开发环境

确保你已经升级了 Node.js 到 20.x 或更高版本：

```bash
# 使用 nvm 升级（推荐）
nvm install 20
nvm use 20

# 进入项目目录
cd custom-robot-test

# 启动开发服务器
npm run dev
```

### 2. 在 Shopify 主题中添加聊天组件

1. 打开 Shopify 主题编辑器
2. 找到需要添加聊天的页面/模板
3. 添加 "AI 客服聊天" 应用扩展块
4. 可选：自定义主题颜色

### 3. 测试聊天功能

1. 在商店前台页面，点击右下角的机器人图标
2. 输入问题，按回车或点击发送按钮
3. AI 会在几秒内回复

## API 配置

### DeepSeek API 信息

当前配置（来自参考项目）：
- **API Key**: `sk-c62c4cde8fe747faa4d919780339295f`
- **Base URL**: `https://api.deepseek.com/v1`
- **Model**: `deepseek-chat`

配置文件位置：
`app/routes/apps.api.chat.jsx:8-9`

### 修改 API Key

如果需要更换 API Key，编辑：
```javascript
// app/routes/apps.api.chat.jsx
const DEEPSEEK_API_KEY = "你的新Key";
```

## API 端点说明

### POST /apps/api/chat

**请求体**：
```json
{
  "message": "用户输入的消息",
  "session_id": "可选的会话ID"
}
```

**响应**：
```json
{
  "response": "AI的回复",
  "session_id": "会话ID",
  "status": "success"
}
```

## 特性说明

### 会话管理
- 每个用户自动分配一个 Session ID
- 会话保存在服务器内存中（重启会丢失）
- 自动维护对话上下文（最多 20 轮对话）

### System Prompt
当前 AI 角色设定：
> "你是一个专业、友好的客服助手。请用简洁、清晰的语言回答用户的问题。"

可在 `apps.api.chat.jsx:46-50` 修改。

### 消息历史限制
- 保留最近 20 条消息 + 1 条 system message
- 防止 token 使用过多
- 在 `apps.api.chat.jsx:79-84` 可调整

## 下一步扩展建议

1. **持久化存储**：将会话存储到数据库（Prisma + SQLite）
2. **RAG 集成**：添加知识库检索功能
3. **多轮对话优化**：改进上下文理解
4. **用户认证**：关联到 Shopify 客户账户
5. **管理后台**：查看聊天记录、统计数据
6. **Webhook 集成**：同步到其他客服系统
7. **多语言支持**：自动检测用户语言

## 故障排查

### 聊天窗口不显示
- 检查浏览器控制台是否有 JavaScript 错误
- 确认主题编辑器中已添加该组件

### AI 不回复
1. 检查浏览器网络请求，确认 `/apps/api/chat` 返回 200
2. 查看服务器日志，确认 DeepSeek API 调用成功
3. 验证 API Key 是否有效

### CORS 错误
- React Router 默认处理 CORS，一般不会有问题
- 如果遇到，检查请求头设置

## 性能优化建议

1. **缓存优化**：对常见问题缓存答案
2. **流式响应**：使用 Server-Sent Events 实现打字效果
3. **会话清理**：定期清理过期会话
4. **API 限流**：防止滥用

## 安全注意事项

⚠️ **重要**：
- API Key 硬编码在代码中，仅适合开发测试
- 生产环境应使用环境变量：`process.env.DEEPSEEK_API_KEY`
- 考虑添加请求频率限制
- 验证用户输入，防止注入攻击

## 成本估算

DeepSeek API 费用（参考）：
- deepseek-chat: ~$0.14 / 1M tokens (输入)
- 平均每次对话：~500 tokens
- 1000 次对话成本：约 $0.07

---

**开发完成时间**: 2025-12-09
**版本**: v1.0
**作者**: Claude Code
