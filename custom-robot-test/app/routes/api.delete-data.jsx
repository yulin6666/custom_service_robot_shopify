/**
 * DELETE /api/delete-data
 * GDPR-compliant endpoint to delete all data for a shop
 * This is called during app uninstall via webhook
 */
import db from "../db.server";

export async function action({ request }) {
  // Only accept POST requests
  if (request.method !== "POST") {
    return new Response(
      JSON.stringify({ error: "Method not allowed" }),
      { status: 405, headers: { "Content-Type": "application/json" } }
    );
  }

  try {
    const body = await request.json();
    const { shop } = body;

    // Validate shop parameter
    if (!shop || typeof shop !== "string" || !shop.includes(".myshopify.com")) {
      return new Response(
        JSON.stringify({ error: "Invalid shop parameter" }),
        { status: 400, headers: { "Content-Type": "application/json" } }
      );
    }

    console.log(`[DeleteData] Starting data deletion for shop: ${shop}`);

    // Delete all data associated with this shop
    const [deletedRules, deletedSettings] = await Promise.all([
      db.upsellRule.deleteMany({
        where: { shop }
      }),
      db.upsellSettings.deleteMany({
        where: { shop }
      })
    ]);

    console.log(`[DeleteData] Deleted ${deletedRules.count} rules and ${deletedSettings.count} settings for ${shop}`);

    return new Response(
      JSON.stringify({
        success: true,
        message: "All data deleted successfully",
        deleted: {
          rules: deletedRules.count,
          settings: deletedSettings.count
        }
      }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  } catch (error) {
    console.error("[DeleteData] Error deleting data:", error.message);
    return new Response(
      JSON.stringify({
        error: "Failed to delete data",
        message: process.env.NODE_ENV === 'development' ? error.message : undefined
      }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    );
  }
}
