import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function addDefaultRule() {
  try {
    // 1. 获取第一个店铺的 shop 域名
    const session = await prisma.session.findFirst();

    if (!session) {
      console.log('⚠️  未找到店铺信息，请先登录 Shopify 应用');
      process.exit(1);
    }

    console.log(`✓ 找到店铺: ${session.shop}`);

    // 2. 检查是否已存在相同规则
    const existingRule = await prisma.upsellRule.findFirst({
      where: {
        shop: session.shop,
        name: '满$100享9折'
      }
    });

    if (existingRule) {
      console.log('⚠️  规则已存在，无需重复添加');
      console.log('规则信息:', {
        id: existingRule.id,
        name: existingRule.name,
        minAmount: existingRule.minAmount,
        discountPercent: existingRule.discountPercent,
        enabled: existingRule.enabled
      });
      process.exit(0);
    }

    // 3. 创建默认规则：满$100享9折
    const rule = await prisma.upsellRule.create({
      data: {
        shop: session.shop,
        name: '满$100享9折',
        minAmount: 100.0,
        discountPercent: 10, // 10% OFF = 9折
        recommendTag: null,
        enabled: true
      }
    });

    console.log('✓ 成功添加默认规则！');
    console.log('规则详情:', {
      id: rule.id,
      name: rule.name,
      minAmount: `$${rule.minAmount}`,
      discount: `${rule.discountPercent}% OFF (${100 - rule.discountPercent}折)`,
      enabled: rule.enabled ? '已启用' : '已禁用'
    });

  } catch (error) {
    console.error('❌ 添加规则失败:', error);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

addDefaultRule();
