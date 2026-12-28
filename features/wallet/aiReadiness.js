// Deployment flags are deliberate owner attestations, not backend readiness fields.
export const AI_DEPLOYMENT = Object.freeze({
  enabled: process.env.NEXT_PUBLIC_AI_EXECUTION_ENABLED === "true",
  backendConfirmed: process.env.NEXT_PUBLIC_AI_BACKEND_CONFIRMED === "true",
  ownerAuthorized: process.env.NEXT_PUBLIC_AI_OWNER_AUTHORIZED === "true",
  coordinationConfirmed: process.env.NEXT_PUBLIC_AI_COORDINATION_CONFIRMED === "true",
});
export function validAiLimits(limits) {
  return limits?.currency === "INR" && Number.isSafeInteger(limits.min_price_minor) && limits.min_price_minor > 0 && Number.isSafeInteger(limits.max_price_minor) && limits.max_price_minor >= limits.min_price_minor && Number.isSafeInteger(limits.max_ai_recommendations) && limits.max_ai_recommendations > 0;
}
export function deploymentAiEnabled(flags = AI_DEPLOYMENT) {
  return flags.enabled === true && flags.backendConfirmed === true && flags.ownerAuthorized === true && flags.coordinationConfirmed === true;
}
