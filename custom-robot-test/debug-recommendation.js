// Browser console debugging script
// Copy and paste this code into the browser console on your store's frontend page

(async function debugRecommendation() {
  console.log('=== Starting recommendation system debug ===');

  // 1. Get current cart
  console.log('1. Fetching cart information...');
  const cartResponse = await fetch('/cart.js');
  const cart = await cartResponse.json();

  console.log('Cart data:', cart);
  console.log('Item count:', cart.item_count);
  console.log('Total price (cents):', cart.total_price);
  console.log('Total price (USD):', (cart.total_price / 100).toFixed(2));

  // 2. Get store domain
  const shop = window.Shopify?.shop || document.querySelector('meta[name="shopify-shop"]')?.content;
  console.log('Store domain:', shop);

  if (!shop) {
    console.error('❌ Unable to get store domain. Please check the page.');
    return;
  }

  // 3. Call recommendation API
  console.log('2. Calling recommendation API...');
  console.log('Request parameters:', { cart, shop });

  try {
    const response = await fetch('/apps/chat-proxy/recommendations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ cart, shop })
    });

    console.log('API response status:', response.status, response.statusText);

    const data = await response.json();
    console.log('API response data:', data);

    if (data.hasRecommendation) {
      console.log('✓ Recommendation found!');
      console.log('Recommendation rule:', data.recommendation.rule);
      console.log('AI message:', data.recommendation.aiMessage);
    } else {
      console.log('⚠️  No applicable recommendation rules');
      console.log('Possible reasons:');
      console.log('- Cart total exceeds all rule thresholds');
      console.log('- No enabled rules');
      console.log('- Shop parameter does not match');
    }
  } catch (error) {
    console.error('❌ API call failed:', error);
  }

  console.log('=== Debugging complete ===');
})();
