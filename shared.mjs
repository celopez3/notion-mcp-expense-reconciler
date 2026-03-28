import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { GoogleGenAI } from '@google/genai';
import dotenv from "dotenv";

import { CATEGORY_PROMPT_PREFIX } from './prompt.mjs';

dotenv.config();

export { CATEGORY_PROMPT_PREFIX };

export function validateEnv() {
  const required = ['NOTION_DATABASE_ID', 'GEMINI_API_KEY'];
  const missing = required.filter(key => !process.env[key]);
  
  // Notion token can be under multiple names
  const token = (process.env.NOTION_API_TOKEN || process.env.NOTION_API_KEY || '').trim();
  if (!token) missing.push('NOTION_API_TOKEN');

  if (missing.length > 0) {
    console.error(`Error: Missing required environment variables: ${missing.join(', ')}`);
    console.error(`Please check your .env file or refer to .env.example.`);
    process.exit(1);
  }
  return {
    dbId: process.env.NOTION_DATABASE_ID,
    geminiKey: process.env.GEMINI_API_KEY,
    notionToken: token
  };
}

export async function makeNotionClient(token) {
  const transport = new StdioClientTransport({
    command: process.platform === 'win32' ? 'npx.cmd' : 'npx',
    args: ['-y', '@notionhq/notion-mcp-server'],
    env: {
      ...process.env,
      PATH: process.env.PATH,
      NOTION_API_TOKEN: token,
      NOTION_API_KEY: token,
      NOTION_TOKEN: token
    }
  });

  const client = new Client(
    { name: "expense-reconciler", version: "1.0.0" },
    { capabilities: {} }
  );

  await client.connect(transport);
  return { client, transport };
}

export async function categorizeChunk(ai, chunk) {
  const prompt = CATEGORY_PROMPT_PREFIX + JSON.stringify(
    chunk.map(t => ({ merchant: t.merchant, amount: t.amount })), null, 2
  );
  const response = await ai.models.generateContent({
    model: 'gemini-2.5-flash',
    contents: prompt,
    config: { responseMimeType: 'application/json' }
  });
  return JSON.parse(response.text);
}

export async function processInChunks(ai, items, chunkSize, processFn, onChunkStart) {
  const results = [];
  const totalChunks = Math.ceil(items.length / chunkSize);

  for (let i = 0; i < items.length; i += chunkSize) {
    const chunk = items.slice(i, i + chunkSize);
    if (onChunkStart) onChunkStart(Math.floor(i / chunkSize) + 1, totalChunks, chunk.length);
    
    try {
      const chunkResults = await processFn(ai, chunk);
      chunk.forEach((item, j) => {
        results.push({ ...item, ...(chunkResults[j] || {}) });
      });
    } catch (err) {
      console.error(`  Chunk processing failed: ${err.message}. Falling back to defaults.`);
      chunk.forEach(item => results.push({ ...item, category: 'Misc', recurring: false }));
    }
  }
  return results;
}

export async function fetchAllPages(client, dbId) {
  const pages = [];
  let cursor = undefined;
  const dbIdNorm = dbId.replace(/-/g, '');

  console.log('Fetching pages from Notion...');
  do {
    const args = {
      filter: { value: 'page', property: 'object' },
      ...(cursor ? { start_cursor: cursor } : {})
    };
    const res = await client.callTool({ name: 'API-post-search', arguments: args });
    const raw = res.content?.[0]?.text;
    if (!raw) throw new Error('Empty response from Notion MCP');
    const body = JSON.parse(raw);
    if (!body.results) throw new Error(`Notion search error: ${JSON.stringify(body)}`);
    
    const dbPages = body.results.filter(r => {
      const pid = (r.parent?.database_id || '').replace(/-/g, '');
      return pid === dbIdNorm;
    });
    pages.push(...dbPages);
    cursor = body.has_more ? body.next_cursor : undefined;
    process.stdout.write(`  Fetched ${pages.length} matching pages (searched ${body.results.length} total)...\r`);
  } while (cursor);

  console.log(`\nTotal pages fetched: ${pages.length}`);
  return pages;
}

export function extractPageData(page) {
  const props = page.properties;
  const merchant =
    props['Merchant']?.rich_text?.[0]?.plain_text ||
    props['']?.title?.[0]?.plain_text ||
    'Unknown';
  const amount = props['Amount']?.number ?? 0;
  const category = props['Category']?.rich_text?.[0]?.plain_text || '';
  return { id: page.id, merchant, amount, category };
}

export async function patchPage(client, pageId, { category, recurring, merchant }) {
  await client.callTool({
    name: 'API-patch-page',
    arguments: {
      page_id: pageId,
      properties: {
        'Category': { rich_text: [{ text: { content: category } }] },
        'Recurring': { checkbox: recurring },
        'Merchant': { rich_text: [{ text: { content: merchant } }] },
      }
    }
  });
}
