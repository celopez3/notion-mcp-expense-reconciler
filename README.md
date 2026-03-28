# Notion MCP Expense Reconciler

Automate your financial tracking by parsing bank statements (PDFs), categorizing transactions with AI (Gemini), and syncing them to your Notion database.

## Features
- **PDF Parsing**: Automatically extracts transaction data from bank statement PDFs.
- **AI Categorization**: Uses Gemini 2.5 Flash to categorize merchants and identify recurring bills.
- **Notion Integration**: Syncs transactions directly to your Notion database via Model Context Protocol (MCP).
- **Recategorization**: A crucial tool for handling API rate limits. If the Gemini free tier pauses during a large import, the reconciler falls back to the "Misc" category. You can run the recategorizer later to process those entries once your token limit resets.

## Prerequisites
1. **Notion Database**: 
   - Create a new database in Notion at [notion.so](https://notion.so).
   - Add the following properties:
     - `Merchant` (Rich Text)
     - `Amount` (Number)
     - `StatementMonth` (Date)
     - `Category` (Rich Text)
     - `Recurring` (Checkbox)
   - Note the Database ID (found in the URL: `notion.so/DATABASE_ID?v=...`).
2. **Gemini API Key**: Get a key from [Google AI Studio](https://aistudio.google.com/).
3. **Notion Internal Integration Token**: 
   - Go to [notion.so/my-integrations](https://www.notion.so/my-integrations).
   - Click **+ New integration**.
   - Choose a **Name**, select the correct **Workspace**, and click **Submit**.
   - Under **Secrets**, click **Show** and copy the **Internal Integration Secret**. Use this as your `NOTION_API_TOKEN` in `.env`.
   - **Crucial**: Share your database with this integration. Open your Notion database, click the `...` menu in the top right, and choose **Add connection**. Search for your integration's name and confirm.

## Setup
1. Clone the repository and install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env` and fill in your keys:
   ```bash
   cp .env.example .env
   ```
3. Place your bank statement PDFs in the `data/` folder.

## Usage
- **Process new PDFs**:
  ```bash
  npm run reconcile
  ```
- **Recategorize existing entries (All)**:
  ```bash
  npm run recategorize
  ```
- **Recategorize "Misc" or empty entries only**:
  ```bash
  npm run recategorize:misc
  ```

## Customization
### AI Categorization Prompt
The logic for how transactions are categorized is defined in [prompt.mjs](./prompt.mjs). 
You can edit this file to:
- Add or remove categories.
- Provide specific examples for merchants you frequent (e.g., adding "Costco" to Groceries).
- Change the rules for what constitutes a "recurring" expense.
- Clean up merchant names differently.

**Note**: If you change the requested JSON keys (merchant, category, recurring) in the prompt, you will also need to update the logic in `reconciler.mjs` and `recategorize.mjs` to match.

## License
MIT
