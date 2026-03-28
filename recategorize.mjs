/**
 * recategorize.mjs
 * Reads all existing expense pages from a Notion database, re-categorizes
 * them using Gemini (in batches of 50), and patches the Category & Recurring
 * fields in-place via the Notion MCP server.
 *
 * Usage:
 *   node recategorize.mjs              # re-categorize ALL pages
 *   node recategorize.mjs --only-misc  # only pages whose Category is "Misc" or blank
 */

import { GoogleGenAI } from '@google/genai';
import { 
  validateEnv, 
  makeNotionClient, 
  categorizeChunk, 
  processInChunks, 
  fetchAllPages, 
  extractPageData, 
  patchPage 
} from './shared.mjs';

const ONLY_MISC = process.argv.includes('--only-misc');
const CHUNK_SIZE = 50;

async function main() {
  const { dbId, notionToken, geminiKey } = validateEnv();

  const { client, transport } = await makeNotionClient(notionToken);
  console.log('Connected to Notion MCP.');

  try {
    // 1. Fetch and extract
    const allPages = await fetchAllPages(client, dbId);
    const pageData = allPages.map(extractPageData);

    // 2. Filter
    const toProcess = ONLY_MISC
      ? pageData.filter(p => !p.category || p.category === 'Misc')
      : pageData;

    console.log(`\nPages to re-categorize: ${toProcess.length}${ONLY_MISC ? ' (Misc/blank only)' : ' (all)'}`);
    if (toProcess.length === 0) {
      console.log('Nothing to do.');
      return;
    }

    // 3. Categorize
    const ai = new GoogleGenAI(geminiKey);
    const categorized = await processInChunks(
      ai,
      toProcess,
      CHUNK_SIZE,
      categorizeChunk,
      (num, total, len) => console.log(`Categorizing chunk ${num}/${total} (${len} items)...`)
    );

    // 4. Update
    console.log(`\nUpdating ${categorized.length} pages in Notion...`);
    let updated = 0;
    let failed = 0;
    for (const item of categorized) {
      try {
        await patchPage(client, item.id, {
          category: item.category,
          recurring: item.recurring,
          merchant: item.merchant
        });
        updated++;
        if (updated % 10 === 0) process.stdout.write(`  Updated ${updated}/${categorized.length}...\r`);
      } catch (err) {
        console.error(`\n  Failed to update ${item.merchant}: ${err.message}`);
        failed++;
      }
    }

    console.log(`\nDone! Updated: ${updated}, Failed: ${failed}`);
  } finally {
    process.exit(0);
  }
}

main().catch(console.error);

