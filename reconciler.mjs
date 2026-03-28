import fs from 'fs';
import path from 'path';
import { PDFParse } from 'pdf-parse';
import { GoogleGenAI } from '@google/genai';
import { validateEnv, makeNotionClient, categorizeChunk, processInChunks } from './shared.mjs';

const DATA_DIR = path.join(process.cwd(), 'data');
const CHUNK_SIZE = 50;

async function parsePDFs() {
  if (!fs.existsSync(DATA_DIR)) {
    console.error(`Data directory not found: ${DATA_DIR}`);
    return [];
  }
  const files = fs.readdirSync(DATA_DIR).filter(f => f.endsWith('.pdf'));
  const allTransactions = [];

  for (const file of files) {
    console.log(`Parsing ${file}...`);
    const dataBuffer = fs.readFileSync(path.join(DATA_DIR, file));
    const parser = new PDFParse({ data: dataBuffer });
    const result = await parser.getText();
    await parser.destroy();
    
    // Attempt to find the year in the text (e.g., a 4-digit year like 2024, 2025, 2026)
    // Looking for a year in the first 500 characters as a heuristic
    const yearMatch = result.text.substring(0, 500).match(/\b(20\d{2})\b/);
    const pdfYear = yearMatch ? yearMatch[1] : new Date().getFullYear().toString();
    console.log(`  Detected/Fallback year: ${pdfYear}`);

    // Split by Date at start of line (MM/DD format)
    const blocks = result.text.split(/\n(?=\d{2}\/\d{2}\s)/);
    
    for (let block of blocks) {
      block = block.trim();
      const dateMatch = block.match(/^(\d{2}\/\d{2})\s+(.+)/s);
      if (!dateMatch) continue;
      
      const dateStr = dateMatch[1];
      let restOfBlock = dateMatch[2];
      
      const amountMatch = restOfBlock.match(/([\-]?[\d,]+\.\d{2})\s+([\-]?[\d,]+\.\d{2})(?:\s+.*)?$/);
      if (amountMatch) {
         let amount = parseFloat(amountMatch[1].replace(/,/g, ''));
         let description = restOfBlock.substring(0, amountMatch.index).trim();
         description = description.replace(/\n/g, ' ').replace(/\s+/g, ' ').trim();

         if (description.includes("Beginning Balance") || description.includes("Ending Balance") || description === "") {
             continue;
         }
         
         allTransactions.push({
           date: `${pdfYear}-${dateStr.replace('/', '-')}`,
           merchant: description.substring(0, 100).trim(),
           amount: amount
         });
      }
    }
  }
  return allTransactions;
}

async function uploadToNotion(client, dbId, transactions) {
  console.log("Starting upload to Notion...");

  let added = 0;
  for (const t of transactions) {
    const pageProperties = {
      "": { title: [{ text: { content: t.merchant || "Transaction" } }] },
      "Merchant": { rich_text: [{ text: { content: t.merchant } }] },
      "Amount": { number: t.amount },
      "StatementMonth": { date: { start: t.date } },
      "Category": { rich_text: [{ text: { content: t.category } }] },
      "Recurring": { checkbox: t.recurring }
    };

    console.log(`Adding: ${t.date} | ${t.merchant} | $${t.amount} | Cat: ${t.category} | Recur: ${t.recurring}`);
    try {
      await client.callTool({
        name: "API-post-page",
        arguments: {
          parent: { database_id: dbId },
          properties: pageProperties
        }
      });
      added++;
    } catch (err) {
      console.error(`Failed to add TX: ${t.merchant}`, err?.message || err);
    }
  }

  console.log(`Successfully added ${added}/${transactions.length} transactions to Notion.`);
}

async function main() {
  const { dbId, notionToken } = validateEnv();
  
  let tx = await parsePDFs();
  console.log(`Found ${tx.length} transactions in PDFs.`);
  if (tx.length === 0) {
    console.log("No transactions to upload.");
    return;
  }

  const ai = new GoogleGenAI(process.env.GEMINI_API_KEY);
  const categorized = await processInChunks(
    ai, 
    tx, 
    CHUNK_SIZE, 
    categorizeChunk,
    (num, total, len) => console.log(`Categorizing chunk ${num}/${total} (${len} transactions)...`)
  );

  const { client, transport } = await makeNotionClient(notionToken);
  try {
    await uploadToNotion(client, dbId, categorized);
  } finally {
    // Should closing transport be here? Many MCP clients just exit.
    process.exit(0);
  }
}

main().catch(console.error);

