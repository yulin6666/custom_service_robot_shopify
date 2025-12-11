import { useState, useEffect } from "react";
import { useLoaderData, useNavigate, Form } from "react-router";
import { authenticate } from "../shopify.server";
import db from "../db.server";
import { validateUpsellRule, validateUpsellSettings } from "../utils/validation.server";
import { generateCSRFToken, validateCSRFToken } from "../utils/csrf.server";

// Load all discount rules and global settings
export async function loader({ request }) {
  const { session } = await authenticate.admin(request);

  // Generate CSRF token for forms
  const csrfToken = generateCSRFToken(session.id);

  const rules = await db.upsellRule.findMany({
    where: { shop: session.shop },
    orderBy: { createdAt: "desc" },
  });

  // Load or create global settings for this shop
  const settings = await db.upsellSettings.upsert({
    where: { shop: session.shop },
    update: {},
    create: {
      shop: session.shop,
      hesitationDelay: 5,
    },
  });

  return { rules, settings, shop: session.shop, csrfToken };
}

// Handle create, update, delete operations
export async function action({ request }) {
  const { session } = await authenticate.admin(request);
  const formData = await request.formData();
  const actionType = formData.get("action");
  const csrfToken = formData.get("_csrf");

  try {
    // Validate CSRF token for state-changing operations
    if (!validateCSRFToken(csrfToken, session.id)) {
      return new Response(
        JSON.stringify({ error: "Invalid CSRF token. Please try again." }),
        { status: 403, headers: { "Content-Type": "application/json" } }
      );
    }
    if (actionType === "create") {
      // Validate input before creating
      const validated = validateUpsellRule({
        name: formData.get("name"),
        minAmount: formData.get("minAmount"),
        discountPercent: formData.get("discountPercent"),
        recommendTag: formData.get("recommendTag"),
        enabled: formData.get("enabled"),
      });

      await db.upsellRule.create({
        data: {
          shop: session.shop,
          ...validated,
        },
      });
      return new Response(
        JSON.stringify({ success: true }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    } else if (actionType === "update") {
      // Validate input before updating
      const validated = validateUpsellRule({
        name: formData.get("name"),
        minAmount: formData.get("minAmount"),
        discountPercent: formData.get("discountPercent"),
        recommendTag: formData.get("recommendTag"),
        enabled: formData.get("enabled"),
      });

      await db.upsellRule.update({
        where: { id: formData.get("id") },
        data: validated,
      });
      return new Response(
        JSON.stringify({ success: true }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    } else if (actionType === "delete") {
      await db.upsellRule.delete({
        where: { id: formData.get("id") },
      });
      return new Response(
        JSON.stringify({ success: true }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    } else if (actionType === "toggle") {
      const rule = await db.upsellRule.findUnique({
        where: { id: formData.get("id") },
      });
      await db.upsellRule.update({
        where: { id: formData.get("id") },
        data: { enabled: !rule.enabled },
      });
      return new Response(
        JSON.stringify({ success: true }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    } else if (actionType === "update-settings") {
      // Validate settings before updating
      const validated = validateUpsellSettings({
        triggerOnCartAdd: formData.get("triggerOnCartAdd"),
        triggerOnHesitation: formData.get("triggerOnHesitation"),
        hesitationDelay: formData.get("hesitationDelay"),
        conversationPersona: formData.get("conversationPersona"),
      });

      await db.upsellSettings.update({
        where: { shop: session.shop },
        data: validated,
      });
      return new Response(
        JSON.stringify({ success: true }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }

    return new Response(
      JSON.stringify({ error: "Invalid action" }),
      { status: 400, headers: { "Content-Type": "application/json" } }
    );
  } catch (error) {
    console.error("[UpsellAction] Validation or database error:", error.message);
    return new Response(
      JSON.stringify({ error: error.message || "Failed to process request" }),
      { status: 400, headers: { "Content-Type": "application/json" } }
    );
  }
}

export default function UpsellConfig() {
  const { rules, settings, csrfToken } = useLoaderData();
  const [showForm, setShowForm] = useState(false);
  const [editingRule, setEditingRule] = useState(null);
  const [hesitationDelay, setHesitationDelay] = useState(settings?.hesitationDelay || 5);
  const [triggerOnCartAdd, setTriggerOnCartAdd] = useState(settings?.triggerOnCartAdd !== false);
  const [triggerOnHesitation, setTriggerOnHesitation] = useState(settings?.triggerOnHesitation !== false);
  const [conversationPersona, setConversationPersona] = useState(settings?.conversationPersona || "friendly-advisor");

  return (
    <s-page heading="Discount Reminder Bot Plugin Settings">
      <s-button slot="primary-action" onClick={() => setShowForm(true)}>
        Add Rule
      </s-button>

      <s-section heading="Global Settings">
        <Form method="post">
          <s-stack direction="block" gap="base">
            <input type="hidden" name="_csrf" value={csrfToken} />
            <input type="hidden" name="action" value="update-settings" />
            {/* Trigger Settings */}
            <div style={{ fontSize: "14px", fontWeight: "bold", marginBottom: "8px" }}>
              Trigger Settings
            </div>
            <label style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "12px", cursor: "pointer" }}>
              <input
                type="checkbox"
                name="triggerOnCartAdd"
                checked={triggerOnCartAdd}
                onChange={(e) => setTriggerOnCartAdd(e.target.checked)}
                style={{ width: "16px", height: "16px", cursor: "pointer" }}
              />
              <span>Trigger when items are added to cart</span>
            </label>

            <label style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "12px", cursor: "pointer" }}>
              <input
                type="checkbox"
                name="triggerOnHesitation"
                checked={triggerOnHesitation}
                onChange={(e) => setTriggerOnHesitation(e.target.checked)}
                style={{ width: "16px", height: "16px", cursor: "pointer" }}
              />
              <span>Trigger on customer hesitation (after delay)</span>
            </label>

            {/* Hesitation Delay */}
            <s-text-field
              label="Hesitation Delay (seconds)"
              name="hesitationDelay"
              type="number"
              value={hesitationDelay}
              onChange={(e) => setHesitationDelay(parseInt(e.target.value) || 5)}
              min="1"
              max="60"
              helpText="Time to wait after user adds items before showing hesitation-based recommendations"
              required
            />

            {/* AI Conversation Style */}
            <div style={{ fontSize: "14px", fontWeight: "bold", marginBottom: "8px" }}>
              AI Conversation Style
            </div>
            <div style={{ marginBottom: "12px" }}>
              <label style={{ display: "block", marginBottom: "4px", fontSize: "14px" }}>
                Persona
              </label>
              <select
                name="conversationPersona"
                value={conversationPersona}
                onChange={(e) => setConversationPersona(e.target.value)}
                style={{
                  width: "100%",
                  padding: "8px 12px",
                  border: "1px solid #e0e0e0",
                  borderRadius: "4px",
                  fontSize: "14px",
                  fontFamily: "inherit",
                }}
              >
                <option value="enthusiastic-urgent">🔥 Enthusiastic & Urgent</option>
                <option value="friendly-advisor">🤝 Friendly Advisor</option>
                <option value="professional-cool">🧐 Professional & Cool</option>
              </select>
            </div>

            <input type="hidden" name="action" value="update-settings" />
            <s-button type="submit" variant="primary">
              Save Settings
            </s-button>
          </s-stack>
        </Form>
      </s-section>

      <s-section heading="Discount Rules">
        {rules.length === 0 ? (
          <s-box padding="base">
            <s-paragraph>
              No rules configured yet. Click "Add Rule" to get started.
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
          csrfToken={csrfToken}
          onClose={() => {
            setShowForm(false);
            setEditingRule(null);
          }}
        />
      )}
    </s-page>
  );
}

// Rule card component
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
              Minimum ${rule.minAmount.toFixed(2)} for {rule.discountPercent}% OFF
            </s-text>
            {rule.recommendTag && (
              <s-text color="subdued">Recommended tags: {rule.recommendTag}</s-text>
            )}
          </s-stack>
        </div>

        <s-stack direction="inline" gap="base">
          <Form method="post">
            <input type="hidden" name="action" value="toggle" />
            <input type="hidden" name="id" value={rule.id} />
            <s-button type="submit" variant="tertiary">
              {rule.enabled ? "✓ Enabled" : "✗ Disabled"}
            </s-button>
          </Form>

          <s-button onClick={onEdit} variant="secondary">
            Edit
          </s-button>

          <Form
            method="post"
            onSubmit={(e) => {
              if (!confirm("Are you sure you want to delete this rule?")) {
                e.preventDefault();
              }
            }}
          >
            <input type="hidden" name="action" value="delete" />
            <input type="hidden" name="id" value={rule.id} />
            <s-button type="submit" variant="destructive">
              Delete
            </s-button>
          </Form>
        </s-stack>
      </s-stack>
    </s-box>
  );
}

// Rule form component
function RuleForm({ rule, csrfToken, onClose }) {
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
          {isEditing ? "Edit Rule" : "Add New Rule"}
        </s-heading>

        <Form method="post" onSubmit={onClose}>
          <input type="hidden" name="_csrf" value={csrfToken} />
          <input
            type="hidden"
            name="action"
            value={isEditing ? "update" : "create"}
          />
          {isEditing && <input type="hidden" name="id" value={rule.id} />}

          <s-stack direction="block" gap="base">
            <s-text-field
              label="Rule Name"
              name="name"
              value={formData.name}
              onChange={(e) =>
                setFormData({ ...formData, name: e.target.value })
              }
              placeholder="e.g., $60 Minimum for 10% Off"
              required
            />

            <s-text-field
              label="Minimum Amount Threshold ($)"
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
              label="Discount Percentage (% OFF)"
              name="discountPercent"
              type="number"
              value={formData.discountPercent}
              onChange={(e) =>
                setFormData({ ...formData, discountPercent: e.target.value })
              }
              step="1"
              min="1"
              max="99"
              helpText="e.g., Enter 10 for 10% OFF"
              required
            />

            <s-text-field
              label="Recommended Product Tags (Optional)"
              name="recommendTag"
              value={formData.recommendTag}
              onChange={(e) =>
                setFormData({ ...formData, recommendTag: e.target.value })
              }
              placeholder="e.g., accessories,socks"
              helpText="Separate multiple tags with commas"
            />

            <label style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "12px", cursor: "pointer" }}>
              <input
                type="checkbox"
                name="enabled"
                checked={formData.enabled}
                onChange={(e) =>
                  setFormData({ ...formData, enabled: e.target.checked })
                }
                style={{ width: "16px", height: "16px", cursor: "pointer" }}
              />
              <span>Enable this rule</span>
            </label>

            <s-stack direction="inline" gap="base">
              <s-button type="submit" variant="primary">
                {isEditing ? "Save" : "Create"}
              </s-button>
              <s-button type="button" onClick={onClose}>
                Cancel
              </s-button>
            </s-stack>
          </s-stack>
        </Form>
      </div>
    </div>
  );
}
