import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function addDefaultRule() {
  try {
    // 1. Get shop domain from the first store
    const session = await prisma.session.findFirst();

    if (!session) {
      console.log('⚠️  No store found. Please log in to the Shopify app first.');
      process.exit(1);
    }

    console.log(`✓ Found store: ${session.shop}`);

    // 2. Check if rule already exists
    const existingRule = await prisma.upsellRule.findFirst({
      where: {
        shop: session.shop,
        name: '$100 Minimum for 10% Off'
      }
    });

    if (existingRule) {
      console.log('⚠️  Rule already exists. No need to add it again.');
      console.log('Rule details:', {
        id: existingRule.id,
        name: existingRule.name,
        minAmount: existingRule.minAmount,
        discountPercent: existingRule.discountPercent,
        enabled: existingRule.enabled
      });
      process.exit(0);
    }

    // 3. Create default rule: $100 minimum for 10% off
    const rule = await prisma.upsellRule.create({
      data: {
        shop: session.shop,
        name: '$100 Minimum for 10% Off',
        minAmount: 100.0,
        discountPercent: 10, // 10% OFF
        recommendTag: null,
        enabled: true
      }
    });

    console.log('✓ Successfully added default rule!');
    console.log('Rule details:', {
      id: rule.id,
      name: rule.name,
      minAmount: `$${rule.minAmount}`,
      discount: `${rule.discountPercent}% OFF`,
      enabled: rule.enabled ? 'Enabled' : 'Disabled'
    });

  } catch (error) {
    console.error('❌ Failed to add rule:', error);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

addDefaultRule();
