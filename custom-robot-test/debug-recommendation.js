// 浏览器控制台调试脚本
// 请在商店前端页面的浏览器控制台粘贴运行此代码

(async function debugRecommendation() {
  console.log('=== 开始调试凑单推荐功能 ===');

  // 1. 获取当前购物车
  console.log('1. 获取购物车信息...');
  const cartResponse = await fetch('/cart.js');
  const cart = await cartResponse.json();

  console.log('购物车数据:', cart);
  console.log('商品数量:', cart.item_count);
  console.log('总价（分）:', cart.total_price);
  console.log('总价（美元）:', (cart.total_price / 100).toFixed(2));

  // 2. 获取店铺域名
  const shop = window.Shopify?.shop || document.querySelector('meta[name="shopify-shop"]')?.content;
  console.log('店铺域名:', shop);

  if (!shop) {
    console.error('❌ 无法获取店铺域名，请检查页面');
    return;
  }

  // 3. 调用推荐 API
  console.log('2. 调用推荐 API...');
  console.log('请求参数:', { cart, shop });

  try {
    const response = await fetch('/api/recommendations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ cart, shop })
    });

    console.log('API响应状态:', response.status, response.statusText);

    const data = await response.json();
    console.log('API返回数据:', data);

    if (data.hasRecommendation) {
      console.log('✓ 有推荐！');
      console.log('推荐规则:', data.recommendation.rule);
      console.log('AI话术:', data.recommendation.aiMessage);
    } else {
      console.log('⚠️  没有适用的推荐规则');
      console.log('可能原因：');
      console.log('- 购物车金额已超过所有规则的门槛');
      console.log('- 没有启用的规则');
      console.log('- shop参数不匹配');
    }
  } catch (error) {
    console.error('❌ API调用失败:', error);
  }

  console.log('=== 调试完成 ===');
})();
