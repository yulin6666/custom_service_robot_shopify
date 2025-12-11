/**
 * Input validation utilities for security
 */

/**
 * Validate upsell rule data
 * @param {Object} data - Form data to validate
 * @returns {Object} - Validated data or throws error
 */
export function validateUpsellRule(data) {
  const errors = [];

  // Validate rule name
  const name = data.name ? data.name.toString().trim() : "";
  if (!name || name.length === 0) {
    errors.push("Rule name is required");
  }
  if (name.length > 255) {
    errors.push("Rule name must be less than 255 characters");
  }

  // Validate minAmount
  let minAmount = parseFloat(data.minAmount);
  if (isNaN(minAmount)) {
    errors.push("Minimum amount must be a valid number");
  }
  if (minAmount <= 0) {
    errors.push("Minimum amount must be greater than 0");
  }
  if (minAmount > 1000000) {
    errors.push("Minimum amount must be less than 1,000,000");
  }

  // Validate discountPercent
  let discountPercent = parseFloat(data.discountPercent);
  if (isNaN(discountPercent)) {
    errors.push("Discount percentage must be a valid number");
  }
  if (discountPercent < 1 || discountPercent > 99) {
    errors.push("Discount percentage must be between 1 and 99");
  }

  // Validate recommendTag (optional)
  let recommendTag = null;
  if (data.recommendTag && data.recommendTag.length > 0) {
    recommendTag = data.recommendTag.toString().trim();
    if (recommendTag.length > 500) {
      errors.push("Recommended tags must be less than 500 characters");
    }
    // Only allow alphanumeric, spaces, commas, and hyphens
    if (!/^[a-zA-Z0-9\s,\-]*$/.test(recommendTag)) {
      errors.push("Recommended tags can only contain letters, numbers, spaces, commas, and hyphens");
    }
  }

  // Validate enabled (optional, boolean)
  const enabled = data.enabled === "true" || data.enabled === true;

  if (errors.length > 0) {
    throw new Error(`Validation failed: ${errors.join("; ")}`);
  }

  return {
    name: name,
    minAmount: minAmount,
    discountPercent: discountPercent,
    recommendTag: recommendTag,
    enabled: enabled
  };
}

/**
 * Validate global upsell settings
 */
export function validateUpsellSettings(data) {
  const errors = [];

  // Validate hesitation delay
  let hesitationDelay = parseInt(data.hesitationDelay);
  if (isNaN(hesitationDelay)) {
    errors.push("Hesitation delay must be a valid number");
  }
  if (hesitationDelay < 1 || hesitationDelay > 60) {
    errors.push("Hesitation delay must be between 1 and 60 seconds");
  }

  // Validate persona (must be one of allowed values)
  const allowedPersonas = ["enthusiastic-urgent", "friendly-advisor", "professional-cool"];
  const persona = data.conversationPersona || "friendly-advisor";
  if (!allowedPersonas.includes(persona)) {
    errors.push(`Conversation persona must be one of: ${allowedPersonas.join(", ")}`);
  }

  // Validate boolean flags
  const triggerOnCartAdd = data.triggerOnCartAdd === "on" || data.triggerOnCartAdd === true;
  const triggerOnHesitation = data.triggerOnHesitation === "on" || data.triggerOnHesitation === true;

  if (errors.length > 0) {
    throw new Error(`Validation failed: ${errors.join("; ")}`);
  }

  return {
    triggerOnCartAdd,
    triggerOnHesitation,
    hesitationDelay,
    conversationPersona: persona
  };
}

/**
 * Sanitize string to prevent XSS
 */
export function sanitizeString(str) {
  if (typeof str !== "string") {
    return "";
  }
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}
