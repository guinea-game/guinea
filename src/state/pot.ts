import type { GameState } from "../types";
import type { RecipeTier } from "./recipeTiers";
import { canCook, consumeIngredients, getKnownRecipes, RECIPES, type Recipe } from "./recipes";
import { fitItems, getBagCapacity } from "./bag";
import { pushGrade } from "./buffs";

// 냄비: an idle batch cooker separate from the instant timing-minigame cook in KitchenScreen —
// pick a known recipe, pay POT_BATCH_SIZE worth of its ingredients up front, and it turns into
// POT_BATCH_SIZE finished dishes after simmering for a tier-based stretch of real wall-clock
// time (no minigame, so the grade is always "good"). Up to POT_QUEUE_SIZE jobs deep, and every
// one of them starts simmering the instant it's queued — chained off the one ahead of it
// (startedAt = that job's readyAt), not off it actually being collected, so an uncollected
// index 0 never stalls the rest of the queue. Only index 0 can be collected or rushed, though
// (one dish lands in the bag at a time) — the ones behind it just keep cooking toward their
// own readyAt in the meantime.
export type PotJob = { recipeId: string; startedAt: number; readyAt: number };

export const POT_QUEUE_SIZE = 3;
export const POT_BATCH_SIZE = 10;

// How long one batch simmers, by the recipe's tier — common's ingredients are the easiest to
// farm, so it's also the pot's quickest turnaround; hidden is a multi-hour commitment.
export const POT_DURATION_MS: Record<RecipeTier, number> = {
  common: 15 * 60 * 1000,
  rare: 30 * 60 * 1000,
  epic: 60 * 60 * 1000,
  legendary: 150 * 60 * 1000,
  hidden: 300 * 60 * 1000,
};

export function getPotDurationMs(tier: RecipeTier) {
  return POT_DURATION_MS[tier];
}

// A recipe's ingredients scaled up to one pot batch.
export function getPotIngredients(recipe: Recipe) {
  return recipe.ingredients.map((ingredient) => ({ ...ingredient, quantity: ingredient.quantity * POT_BATCH_SIZE }));
}

export function canQueuePotJob(state: Pick<GameState, "potQueue" | "inventory" | "knownRecipes">, recipeId: string) {
  if ((state.potQueue ?? []).length >= POT_QUEUE_SIZE) return false;
  if (!getKnownRecipes(state.knownRecipes).includes(recipeId)) return false;
  const recipe = RECIPES.find((item) => item.id === recipeId);
  return !!recipe && canCook(state.inventory, { ...recipe, ingredients: getPotIngredients(recipe) });
}

export function queuePotJob(previous: GameState, recipeId: string, now = Date.now()): GameState {
  if (!canQueuePotJob(previous, recipeId)) return previous;
  const recipe = RECIPES.find((item) => item.id === recipeId)!;
  const queue = previous.potQueue ?? [];
  const inventory = consumeIngredients(previous.inventory, { ...recipe, ingredients: getPotIngredients(recipe) });
  // Starts the instant it's queued — chained off the last job's readyAt (or `now`, if the pot
  // was empty), not off anything ahead of it actually being collected.
  const startedAt = queue.length === 0 ? now : queue[queue.length - 1].readyAt;
  const job: PotJob = { recipeId, startedAt, readyAt: startedAt + getPotDurationMs(recipe.tier) };
  return { ...previous, inventory, potQueue: [...queue, job] };
}

// A save from before every queued job got its own timer up front (or one somehow otherwise
// missing startedAt/readyAt) gets one stitched on here, chained the same way queuePotJob does.
export function normalizePotQueue(queue: PotJob[] | undefined, now: number): PotJob[] {
  if (!queue) return [];
  let cursor = now;
  return queue.map((job) => {
    if (job.startedAt !== undefined && job.readyAt !== undefined) {
      cursor = job.readyAt;
      return job;
    }
    const recipe = RECIPES.find((item) => item.id === job.recipeId);
    const startedAt = cursor;
    const readyAt = startedAt + (recipe ? getPotDurationMs(recipe.tier) : 0);
    cursor = readyAt;
    return { ...job, startedAt, readyAt };
  });
}

// How many of the active job's batch would actually fit in the bag right now (0 = full).
export function getPotLandCount(state: Pick<GameState, "inventory" | "bagExpansions">, recipeId: string, stackSize: number) {
  const recipe = RECIPES.find((item) => item.id === recipeId);
  if (!recipe) return 0;
  const { kept } = fitItems(state.inventory, [{ name: recipe.name, quantity: POT_BATCH_SIZE }], getBagCapacity(state.bagExpansions), stackSize);
  return kept[0]?.quantity ?? 0;
}

function landPotJob(previous: GameState, job: PotJob, landed: number): GameState {
  const recipe = RECIPES.find((item) => item.id === job.recipeId)!;
  const dish = previous.inventory.find((item) => item.name === recipe.name);
  const cookedRecipes = previous.cookedRecipes?.includes(recipe.id) ? previous.cookedRecipes : [...(previous.cookedRecipes ?? []), recipe.id];
  return {
    ...previous,
    inventory: dish
      ? previous.inventory.map((item) => (item === dish ? { ...item, quantity: item.quantity + landed } : item))
      : [...previous.inventory, { name: recipe.name, quantity: landed, type: "dish" }],
    dishQuality: pushGrade(previous.dishQuality, recipe.id, "good", landed),
    cookedRecipes,
    dishesCooked: (previous.dishesCooked ?? 0) + landed,
    // Whatever's behind it is already simmering on its own schedule (queuePotJob chained it
    // up front) — clearing the front slot out is all that's left to do.
    potQueue: (previous.potQueue ?? []).slice(1),
  };
}

// Takes a finished batch out of the pot into the bag — only once its readyAt has passed.
export function collectPotJob(previous: GameState, stackSize: number, now = Date.now()): { state: GameState; result: "ok" | "full" | "none" } {
  const job = previous.potQueue?.[0];
  if (!job || job.readyAt > now) return { state: previous, result: "none" };
  const landed = getPotLandCount(previous, job.recipeId, stackSize);
  if (landed === 0) return { state: previous, result: "full" };
  return { state: landPotJob(previous, job, landed), result: "ok" };
}

// Gems to finish the active job right now — scales with the time actually left, so rushing
// right after starting costs close to the full batch and rushing near the end costs almost
// nothing. 3 minutes left per gem, rounded up, never below 1.
export function getPotRushCost(job: PotJob, now: number) {
  const remainingMinutes = Math.max(1, Math.ceil((job.readyAt - now) / 60000));
  return Math.max(1, Math.ceil(remainingMinutes / 3));
}

// Pays gems to finish the active job immediately and collects it in the same stroke. Charges
// nothing if the bag has no room for it, or if it was already done (collects it for free instead).
export function rushPotJob(previous: GameState, stackSize: number, now = Date.now()): { state: GameState; result: "ok" | "gems" | "full" | "none" } {
  const job = previous.potQueue?.[0];
  if (!job) return { state: previous, result: "none" };
  if (job.readyAt <= now) return collectPotJob(previous, stackSize, now);
  const landed = getPotLandCount(previous, job.recipeId, stackSize);
  if (landed === 0) return { state: previous, result: "full" };
  const cost = getPotRushCost(job, now);
  if (previous.gems < cost) return { state: previous, result: "gems" };
  return { state: landPotJob({ ...previous, gems: previous.gems - cost }, job, landed), result: "ok" };
}
