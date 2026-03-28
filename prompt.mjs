/**
 * prompt.mjs
 * This file contains the instructions for the Gemini AI model.
 * You can modify the categories and instructions below to suit your needs.
 */

export const CATEGORY_PROMPT_PREFIX = `You are a financial categorizer. Classify each of the following transactions into a single broad category based on the merchant name. Use these categories:
- Business: flights/airlines, internet service providers, electronics & tech purchases, cell phone bills, electricity/power bills, and software/service subscriptions used for business (e.g., Google Workspace, Adobe, etc.) — also any other expense typically deductible as a business expense.
- Food: restaurants, cafes, groceries, food delivery.
- Shopping: retail stores, clothing, general merchandise (non-electronics).
- Utilities: water, trash, gas, and other home utility bills not classified as Business.
- Subscriptions: streaming services, software subscriptions, memberships.
- Income: direct deposits, payments received, refunds.
- Transfer: bank transfers, payments between accounts.
- Misc: anything that doesn't clearly fit above.

Also identify if it's likely a monthly recurring bill (true/false) — e.g., internet, subscriptions, rent, phone, electricity.
Clean up the merchant name slightly if it contains dates or weird IDs, but keep the core brand name intact.

Return ONLY a valid JSON array of objects with keys: "merchant" (string), "category" (string), "recurring" (boolean). Ensure the array is in the exact same order and length as the input.

Transactions:
`;
