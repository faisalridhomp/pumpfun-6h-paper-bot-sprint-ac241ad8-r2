import { runBot } from './vendor/makefun-bot.ts';
import { DEFAULT_PARAMS, createStrategy } from './strategy.ts';

await runBot(createStrategy(DEFAULT_PARAMS));
