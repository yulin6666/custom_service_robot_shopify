import { useState, useEffect } from "react";
import { useLoaderData, useNavigate, Form } from "react-router";
import { authenticate } from "../shopify.server";
import db from "../db.server";

// 加载所有折扣规则
export async function loader({ request }) {
  const { session } = await authenticate.admin(request);

  const rules = await db.upsellRule.findMany({
    where: { shop: session.shop },
    orderBy: { createdAt: "desc" },
  });

  return { rules, shop: session.shop };
}

// 处理创建、更新、删除操作
export async function action({ request }) {
  const { session } = await authenticate.admin(request);
  const formData = await request.formData();
  const action = formData.get("action");

  if (action === "create") {
    await db.upsellRule.create({
      data: {
        shop: session.shop,
        name: formData.get("name"),
        minAmount: parseFloat(formData.get("minAmount")),
        discountPercent: parseFloat(formData.get("discountPercent")),
        recommendTag: formData.get("recommendTag") || null,
        enabled: formData.get("enabled") === "true",
      },
    });
  } else if (action === "update") {
    await db.upsellRule.update({
      where: { id: formData.get("id") },
      data: {
        name: formData.get("name"),
        minAmount: parseFloat(formData.get("minAmount")),
        discountPercent: parseFloat(formData.get("discountPercent")),
        recommendTag: formData.get("recommendTag") || null,
        enabled: formData.get("enabled") === "true",
      },
    });
  } else if (action === "delete") {
    await db.upsellRule.delete({
      where: { id: formData.get("id") },
    });
  } else if (action === "toggle") {
    const rule = await db.upsellRule.findUnique({
      where: { id: formData.get("id") },
    });
    await db.upsellRule.update({
      where: { id: formData.get("id") },
      data: { enabled: !rule.enabled },
    });
  }

  return { success: true };
}

export default function UpsellConfig() {
  const { rules } = useLoaderData();
  const [showForm, setShowForm] = useState(false);
  const [editingRule, setEditingRule] = useState(null);

  return (
    <s-page heading="凑单推荐配置">
      <s-button slot="primary-action" onClick={() => setShowForm(true)}>
        添加规则
      </s-button>

      <s-section heading="折扣规则列表">
        {rules.length === 0 ? (
          <s-box padding="base">
            <s-paragraph>
              还没有配置任何规则。点击"添加规则"开始配置。
            </s-paragraph>
          </s-box>
        ) : (
          <s-stack direction="block" gap="base">
            {rules.map((rule) => (
              <RuleCard
                key={rule.id}
                rule={rule}
                onEdit={() => {
                  setEditingRule(rule);
                  setShowForm(true);
                }}
              />
            ))}
          </s-stack>
        )}
      </s-section>

      {showForm && (
        <RuleForm
          rule={editingRule}
          onClose={() => {
            setShowForm(false);
            setEditingRule(null);
          }}
        />
      )}
    </s-page>
  );
}

// 规则卡片组件
function RuleCard({ rule, onEdit }) {
  return (
    <s-box
      padding="base"
      borderWidth="base"
      borderRadius="base"
      background="surface"
    >
      <s-stack direction="inline" justify="space-between" align="center">
        <div>
          <s-heading level="3">{rule.name}</s-heading>
          <s-stack direction="inline" gap="base">
            <s-text>
              满 ${rule.minAmount.toFixed(2)} 享 {rule.discountPercent}% OFF
            </s-text>
            {rule.recommendTag && (
              <s-text color="subdued">推荐标签: {rule.recommendTag}</s-text>
            )}
          </s-stack>
        </div>

        <s-stack direction="inline" gap="base">
          <Form method="post">
            <input type="hidden" name="action" value="toggle" />
            <input type="hidden" name="id" value={rule.id} />
            <s-button type="submit" variant="tertiary">
              {rule.enabled ? "✓ 已启用" : "✗ 已禁用"}
            </s-button>
          </Form>

          <s-button onClick={onEdit} variant="secondary">
            编辑
          </s-button>

          <Form
            method="post"
            onSubmit={(e) => {
              if (!confirm("确定要删除这条规则吗？")) {
                e.preventDefault();
              }
            }}
          >
            <input type="hidden" name="action" value="delete" />
            <input type="hidden" name="id" value={rule.id} />
            <s-button type="submit" variant="destructive">
              删除
            </s-button>
          </Form>
        </s-stack>
      </s-stack>
    </s-box>
  );
}

// 规则表单组件
function RuleForm({ rule, onClose }) {
  const isEditing = !!rule;
  const [formData, setFormData] = useState({
    name: rule?.name || "",
    minAmount: rule?.minAmount || 60,
    discountPercent: rule?.discountPercent || 10,
    recommendTag: rule?.recommendTag || "",
    enabled: rule?.enabled !== false,
  });

  return (
    <div
      style={{
        position: "fixed",
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        background: "rgba(0,0,0,0.5)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 10000,
      }}
      onClick={onClose}
    >
      <div
        style={{
          background: "white",
          padding: "24px",
          borderRadius: "8px",
          maxWidth: "500px",
          width: "100%",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <s-heading level="2">
          {isEditing ? "编辑规则" : "添加新规则"}
        </s-heading>

        <Form method="post" onSubmit={onClose}>
          <input
            type="hidden"
            name="action"
            value={isEditing ? "update" : "create"}
          />
          {isEditing && <input type="hidden" name="id" value={rule.id} />}

          <s-stack direction="block" gap="base">
            <s-text-field
              label="规则名称"
              name="name"
              value={formData.name}
              onChange={(e) =>
                setFormData({ ...formData, name: e.target.value })
              }
              placeholder="例如：满$60享9折"
              required
            />

            <s-text-field
              label="最低金额门槛 ($)"
              name="minAmount"
              type="number"
              value={formData.minAmount}
              onChange={(e) =>
                setFormData({ ...formData, minAmount: e.target.value })
              }
              step="0.01"
              min="0"
              required
            />

            <s-text-field
              label="折扣百分比 (% OFF)"
              name="discountPercent"
              type="number"
              value={formData.discountPercent}
              onChange={(e) =>
                setFormData({ ...formData, discountPercent: e.target.value })
              }
              step="1"
              min="1"
              max="99"
              helpText="例如：输入 10 表示 10% OFF (即9折)"
              required
            />

            <s-text-field
              label="推荐商品标签（可选）"
              name="recommendTag"
              value={formData.recommendTag}
              onChange={(e) =>
                setFormData({ ...formData, recommendTag: e.target.value })
              }
              placeholder="例如：accessories,socks"
              helpText="多个标签用英文逗号分隔"
            />

            <s-checkbox
              name="enabled"
              checked={formData.enabled}
              onChange={(e) =>
                setFormData({ ...formData, enabled: e.target.checked })
              }
            >
              启用此规则
            </s-checkbox>

            <input
              type="hidden"
              name="enabled"
              value={formData.enabled ? "true" : "false"}
            />

            <s-stack direction="inline" gap="base">
              <s-button type="submit" variant="primary">
                {isEditing ? "保存" : "创建"}
              </s-button>
              <s-button type="button" onClick={onClose}>
                取消
              </s-button>
            </s-stack>
          </s-stack>
        </Form>
      </div>
    </div>
  );
}
