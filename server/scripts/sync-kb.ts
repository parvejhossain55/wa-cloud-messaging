import { KnowledgeBaseService } from '../src/whatsapp/knowledge-base.service';

async function main() {
  const kb = new KnowledgeBaseService();
  const summary = await kb.syncFromWebsite();
  console.log('Knowledge base synced successfully:');
  console.log(JSON.stringify(summary, null, 2));
}

main().catch((err) => {
  console.error('Knowledge base sync failed:', err);
  process.exit(1);
});
