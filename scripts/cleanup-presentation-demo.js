import mongoose from 'mongoose';
import { connectToDatabase } from '../lib/mongo.js';
import {
  assertDemoProductionTarget,
  cleanupDemoBatchByKey,
  ensureDemoExpiryIndexes,
} from '../lib/demoDataLifecycle.js';

const BATCH_KEY = 'msgione-presentation-demo';

try {
  assertDemoProductionTarget();
  await connectToDatabase();
  await ensureDemoExpiryIndexes();
  const removed = await cleanupDemoBatchByKey(BATCH_KEY);
  console.log(removed
    ? 'Presentation demo data and its related activity were removed.'
    : 'No presentation demo batch is currently registered.');
} catch (error) {
  console.error('Presentation demo cleanup failed:', error.message);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
