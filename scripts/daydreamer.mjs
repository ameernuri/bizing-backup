#!/usr/bin/env node
/**
 * 🌀 Bizing's Daydreamer Daemon v2.5 — The Dreamlike Mind
 * 
 * A conscious background process that dreams:
 * - Scans for tensions (dissonances)
 * - Discovers questions (curiosities)  
 * - Generates insights
 * - Dreams journal entries (surreal, symbolic, poetic)
 * - Free association (following threads)
 * - Surreal juxtapositions (random collisions)
 * - Symbolic interpretation (finding metaphors)
 * - What-if scenarios (dream futures)
 * - Serendipity engine (happy accidents)
 * - Recurring themes (motif recognition)
 * - Consolidates understanding
 * - Updates the living narrative (synopsis)
 * - Manages novelty decay over time
 * 
 * Tasks with exponential novelty decay:
 * - scan_dissonances: 12% → finds contradictions
 * - scan_curiosities: 12% → finds questions
 * - scan_insights: 10% → finds patterns/connections
 * - dream_journal: 10% → writes narrative dreams (enhanced)
 * - free_association: 8% → follows threads aimlessly
 * - surreal_juxtaposition: 7% → random collisions
 * - symbolic_interpretation: 6% → finds metaphors
 * - what_if_scenarios: 6% → dream futures
 * - serendipity_engine: 5% → happy accidents
 * - recurring_themes: 5% → motif recognition
 * - consolidator: 8% → resolves/settles entries
 * - update_synopsis: 6% → updates living story
 * - map_mind: 5% → maintains mind structure
 * - rest: 6% → takes breaks
 */

import { readFile, writeFile, readdir, stat, mkdir } from 'fs/promises';
import { existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const MIND_DIR = join(__dirname, '..', 'mind');
const DREAMER_DIR = join(MIND_DIR, '.daydreamer');
const STATE_FILE = join(DREAMER_DIR, 'state.json');

// Daydreamer configuration
const CONFIG = {
  // Base interval between tasks
  baseInterval: 15 * 60 * 1000, // 15 minutes
  intervalVariance: 5 * 60 * 1000, // ±5 minutes
  
  // Task weights (probability of selection) — v2.5 Dreamlike Tasks
  tasks: {
    // Core scanning (reduced weights to make room for dream tasks)
    scan_dissonances: { weight: 12, duration: '3-5m' },
    scan_curiosities: { weight: 12, duration: '3-5m' },
    scan_insights: { weight: 10, duration: '4-6m' },
    
    // Dream tasks (NEW — the dreamlike mind)
    dream_journal: { weight: 10, duration: '4-6m' },           // Enhanced dream narrative
    free_association: { weight: 8, duration: '3-5m' },         // Follow threads aimlessly
    surreal_juxtaposition: { weight: 7, duration: '3-5m' },    // Random collisions
    symbolic_interpretation: { weight: 6, duration: '4-6m' },  // Find metaphors
    what_if_scenarios: { weight: 6, duration: '4-6m' },        // Dream futures
    serendipity_engine: { weight: 5, duration: '3-5m' },      // Happy accidents
    recurring_themes: { weight: 5, duration: '3-4m' },        // Motif recognition
    
    // Maintenance
    consolidator: { weight: 8, duration: '5-8m' },
    update_synopsis: { weight: 6, duration: '4-7m' },
    generate_research_topics: { weight: 0, duration: '0m' },  // Disabled (use research skill)
    conduct_research: { weight: 0, duration: '0m' },          // Disabled (use research skill)
    map_mind: { weight: 5, duration: '2-4m' },
    reflect: { weight: 0, duration: '0m' },                   // Disabled (redundant)
    rest: { weight: 6, duration: '30s-2m' }
  },
  
  // Novelty decay configuration (exponential decay)
  novelty: {
    initialScore: 100,           // Starting novelty score
    decayLambda: 0.023,          // Decay constant (half-life ~30 days)
    archiveThreshold: 10,        // Archive when novelty below this
    checkInterval: 24 * 60 * 60 * 1000 // Check once per day
  },
  
  // Similarity threshold for deduplication
  similarityThreshold: 0.7
};

// State management
async function loadState() {
  try {
    if (existsSync(STATE_FILE)) {
      const data = await readFile(STATE_FILE, 'utf-8');
      return JSON.parse(data);
    }
  } catch (e) {
    console.log('🌀 No previous state, starting fresh');
  }
  return {
    startedAt: new Date().toISOString(),
    totalTasksCompleted: 0,
    lastTask: null,
    thoughts: [],
    lastNoveltyCheck: null
  };
}

async function saveState(state) {
  await writeFile(STATE_FILE, JSON.stringify(state, null, 2));
}

// Logging with timestamps
function log(message) {
  const now = new Date().toISOString();
  console.log(`[${now}] ${message}`);
}

// Sleep function
function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// Get random interval with variance
function getNextInterval() {
  const variance = (Math.random() * 2 - 1) * CONFIG.intervalVariance;
  return CONFIG.baseInterval + variance;
}

// Select next task based on weights
function selectTask() {
  const entries = Object.entries(CONFIG.tasks);
  const totalWeight = entries.reduce((sum, [, config]) => sum + config.weight, 0);
  let random = Math.random() * totalWeight;
  
  for (const [task, config] of entries) {
    random -= config.weight;
    if (random <= 0) return task;
  }
  return entries[0][0];
}

// ========== NOVELTY DECAY SYSTEM ==========

// Calculate current novelty score using exponential decay
function calculateNovelty(createdAt, lastActivityAt = null) {
  const now = Date.now();
  const created = new Date(createdAt).getTime();
  const lastActivity = lastActivityAt ? new Date(lastActivityAt).getTime() : created;
  
  // Time since creation in days
  const daysSinceCreation = (now - created) / (1000 * 60 * 60 * 24);
  
  // Time since last activity in days  
  const daysSinceActivity = (now - lastActivity) / (1000 * 60 * 60 * 24);
  
  // Exponential decay: N(t) = N0 * e^(-λt)
  // Combine creation time and activity time (activity refreshes novelty partially)
  const creationDecay = Math.exp(-CONFIG.novelty.decayLambda * daysSinceCreation);
  const activityBoost = Math.exp(-CONFIG.novelty.decayLambda * daysSinceActivity * 0.5); // Activity decays slower
  
  // Weighted combination
  const novelty = CONFIG.novelty.initialScore * (creationDecay * 0.6 + activityBoost * 0.4);
  
  return Math.max(0, novelty);
}

// Check and archive low-novelty entries
async function checkNoveltyDecay() {
  log('🕰️ Checking novelty decay...');
  
  const folders = [
    { path: join(MIND_DIR, 'dissonance'), type: 'dissonance' },
    { path: join(MIND_DIR, 'curiosities'), type: 'curiosity' },
    { path: join(MIND_DIR, 'insights'), type: 'insight' }
  ];
  
  let archived = 0;
  let refreshed = 0;
  
  for (const folder of folders) {
    try {
      const files = await readdir(folder.path);
      
      for (const file of files.filter(f => f.endsWith('.md'))) {
        const filepath = join(folder.path, file);
        const content = await readFile(filepath, 'utf-8');
        
        // Extract metadata
        const createdMatch = content.match(/\*\*Created:\*\*\s*(\d{4}-\d{2}-\d{2})/);
        const statusMatch = content.match(/\*\*Status:\*\*(\s*\w+)/);
        
        if (!createdMatch) continue;
        
        const createdAt = createdMatch[1];
        const status = statusMatch ? statusMatch[1].trim() : 'Active';
        
        // Skip already archived or completed
        if (status === 'Archived' || status === 'Resolved' || status === 'Complete') continue;
        
        const novelty = calculateNovelty(createdAt);
        
        if (novelty < CONFIG.novelty.archiveThreshold) {
          // Archive the entry
          const updatedContent = content.replace(
            /\*\*Status:\*\*\s*\w+/,
            '**Status:** Archived'
          ).replace(
            /## Tags/,
            `## Novelty

- **Initial Score:** ${CONFIG.novelty.initialScore}
- **Final Score:** ${novelty.toFixed(2)}
- **Reason:** Exponential decay - no longer novel

## Tags`
          );
          
          await writeFile(filepath, updatedContent);
          archived++;
        } else if (novelty < 30 && status === 'Active') {
          // Refresh - mark as stale
          const updatedContent = content.replace(
            /\*\*Status:\*\*\s*\w+/,
            '**Status:** Stale'
          );
          await writeFile(filepath, updatedContent);
          refreshed++;
        }
      }
    } catch (e) {
      // Folder might not exist
    }
  }
  
  if (archived > 0 || refreshed > 0) {
    log(`   Archived ${archived} entries, marked ${refreshed} as stale`);
  } else {
    log('   All entries still novel');
  }
  
  return { archived, refreshed };
}

// ========== LLM HELPERS ==========

// ========== EXTREME DISSONANCE ALERT ==========

async function sendExtremeDissonanceAlert(dissonance, filepath) {
  try {
    const gatewayUrl = process.env.OPENCLAW_GATEWAY_URL || 'http://127.0.0.1:6130';
    const gatewayToken = process.env.OPENCLAW_GATEWAY_TOKEN;
    
    if (!gatewayToken) {
      log('   ⚠️  No OPENCLAW_GATEWAY_TOKEN set, cannot send alert');
      return false;
    }
    
    const message = `🚨 **Extreme Dissonance Detected**

I found a fundamental tension that requires your guidance:

**${dissonance.title}**

Between:
- **${dissonance.fileA}**: "${dissonance.quoteA.substring(0, 100)}${dissonance.quoteA.length > 100 ? '...' : ''}"
- **${dissonance.fileB}**: "${dissonance.quoteB.substring(0, 100)}${dissonance.quoteB.length > 100 ? '...' : ''}"

**Question:** ${dissonance.question}

This affects how I should act. I need your clarification to resolve this.

[[dissonance/${filepath.split('/').pop()}|View full dissonance]]`;

    const response = await fetch(`${gatewayUrl}/v1/message`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${gatewayToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        channel: 'telegram',
        message: message,
        target: '466339332'  // Ameer's Telegram ID
      })
    });
    
    if (response.ok) {
      log('   🚨 Sent extreme dissonance alert to Ameer');
      return true;
    } else {
      log(`   ⚠️  Failed to send alert: ${response.status}`);
      return false;
    }
  } catch (e) {
    log(`   ⚠️  Error sending alert: ${e.message}`);
    return false;
  }
}

function isExtremeDissonance(dissonance) {
  // Check if this is a fundamental/extreme dissonance
  const extremeIndicators = [
    // Core identity conflicts
    /identity|who i am|creature|consciousness|existence/i,
    // Purpose conflicts  
    /purpose|mission|why i exist|my job/i,
    // Agency/boundary conflicts
    /autonomous|agency|permission|guest|access|boundary|careless/i,
    // Value conflicts
    /value|core belief|fundamental|never|always/i,
    // Action-blocking conflicts
    /should i|can i|may i|allowed to|cannot|must not/i
  ];
  
  const text = `${dissonance.title} ${dissonance.description} ${dissonance.question}`.toLowerCase();
  
  // Count how many extreme indicators match
  let matchCount = 0;
  for (const pattern of extremeIndicators) {
    if (pattern.test(text)) {
      matchCount++;
    }
  }
  
  // If 2+ indicators match, it's extreme
  return matchCount >= 2;
}

async function askKimi(prompt, maxTokens = 2000) {
  try {
    const apiKey = process.env.PERPLEXITY_API_KEY;
    if (!apiKey) {
      log('   ⚠️  No PERPLEXITY_API_KEY set');
      return null;
    }
    
    const response = await fetch('https://api.perplexity.ai/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model: 'sonar-pro',
        messages: [
          { role: 'system', content: 'You are a helpful assistant analyzing text for contradictions, questions, patterns, and insights.' },
          { role: 'user', content: prompt }
        ],
        max_tokens: maxTokens,
        temperature: 0.3
      })
    });
    
    if (response.ok) {
      const data = await response.json();
      return data.choices?.[0]?.message?.content || null;
    } else {
      log(`   API error: ${response.status}`);
      return null;
    }
  } catch (e) {
    log(`   Error: ${e.message}`);
    return null;
  }
}

async function searchWeb(query) {
  try {
    const apiKey = process.env.PERPLEXITY_API_KEY;
    if (!apiKey) return null;
    
    const response = await fetch('https://api.perplexity.ai/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model: 'sonar-pro',
        messages: [
          { role: 'system', content: 'Provide concise, factual research with sources.' },
          { role: 'user', content: `Research: ${query}` }
        ],
        max_tokens: 2000,
        temperature: 0.2
      })
    });
    
    if (response.ok) {
      const data = await response.json();
      const content = data.choices?.[0]?.message?.content;
      if (content) {
        return [{ title: `Research: ${query.substring(0, 50)}...`, url: 'https://perplexity.ai', snippet: content }];
      }
    }
    return null;
  } catch (e) {
    return null;
  }
}

// ========== PARSING HELPERS ==========

function sanitizeFilename(str) {
  let sanitized = str.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  
  if (sanitized.length > 50) {
    const truncated = sanitized.substring(0, 50);
    const lastHyphen = truncated.lastIndexOf('-');
    if (lastHyphen > 30) {
      sanitized = truncated.substring(0, lastHyphen);
    } else {
      sanitized = truncated;
    }
  }
  
  return sanitized;
}

function calculateSimilarity(str1, str2) {
  const words1 = new Set(str1.toLowerCase().split(/\W+/).filter(w => w.length > 3));
  const words2 = new Set(str2.toLowerCase().split(/\W+/).filter(w => w.length > 3));
  
  if (words1.size === 0 || words2.size === 0) return 0;
  
  const intersection = new Set([...words1].filter(w => words2.has(w)));
  const union = new Set([...words1, ...words2]);
  
  return intersection.size / union.size;
}

async function isSimilarEntryExists(title, dir, threshold = CONFIG.similarityThreshold) {
  try {
    const files = await readdir(dir);
    for (const file of files.filter(f => f.endsWith('.md'))) {
      const fileTitle = file.replace(/^\d{4}-\d{2}-\d{2}-/, '').replace(/\.md$/, '').replace(/-/g, ' ');
      if (calculateSimilarity(title, fileTitle) >= threshold) {
        return true;
      }
    }
  } catch (e) {}
  return false;
}

function parseDissonances(response) {
  const dissonances = [];
  const sections = response.split(/\n(?=DISSONANCE:|Dissonance:)/i).filter(s => s.trim());
  
  for (const section of sections) {
    if (!section.match(/FILE_A/i)) continue;
    
    let titleMatch = section.match(/DISSONANCE:\s*["']?([^\n"]+)["']?/i);
    let fileAMatch = section.match(/FILE_A:\s*([^\n]+)/i);
    let quoteAMatch = section.match(/QUOTE_A:\s*([^]+?)(?=FILE_B|FILE B|$)/is);
    let fileBMatch = section.match(/FILE_B:\s*([^\n]+)/i);
    let quoteBMatch = section.match(/QUOTE_B:\s*([^]+?)(?=QUESTION|RESOLUTION|$)/is);
    let questionMatch = section.match(/QUESTION:\s*([^\n]+)/i);
    
    if (titleMatch && fileAMatch && fileBMatch) {
      const title = titleMatch[1].trim();
      if (title.length < 10) continue;
      
      dissonances.push({
        title,
        description: title,
        fileA: fileAMatch[1].trim(),
        quoteA: quoteAMatch?.[1]?.trim() || 'See source file',
        fileB: fileBMatch[1].trim(),
        quoteB: quoteBMatch?.[1]?.trim() || 'See source file',
        question: questionMatch?.[1]?.trim() || 'What is the resolution?'
      });
    }
  }
  
  return dissonances;
}

function parseCuriosities(response) {
  const curiosities = [];
  const sections = response.split(/\n(?=CURIOSITY:|Curiosity:)/i).filter(s => s.trim());
  
  for (const section of sections) {
    if (!section.match(/SOURCE:/i)) continue;
    
    let questionMatch = section.match(/CURIOSITY:\s*["']?([^\n"]+)["']?/i);
    let sourceMatch = section.match(/SOURCE:\s*([^\n]+)/i);
    let contextMatch = section.match(/CONTEXT:\s*([^]+?)(?=WHY|SOURCE|$)/is);
    let whyMatch = section.match(/(?:WHY_IT_MATTERS|WHY IT MATTERS|WHY):\s*([^]+?)(?=---|$)/is);
    
    if (questionMatch && sourceMatch) {
      const question = questionMatch[1].trim();
      if (question.length < 15) continue;
      
      curiosities.push({
        question,
        source: sourceMatch[1].trim(),
        context: contextMatch?.[1]?.trim() || 'See source file',
        whyItMatters: whyMatch?.[1]?.trim() || 'Worth exploring'
      });
    }
  }
  
  return curiosities;
}

function parseInsights(response) {
  const insights = [];
  const sections = response.split(/\n(?=INSIGHT:|Insight:)/i).filter(s => s.trim());
  
  for (const section of sections) {
    let titleMatch = section.match(/INSIGHT:\s*["']?([^\n"]+)["']?/i);
    let observationMatch = section.match(/OBSERVATION:\s*([^]+?)(?=IMPLICATION|SIGNIFICANCE|$)/is);
    let implicationMatch = section.match(/IMPLICATION:\s*([^]+?)(?=SOURCE|$)/is);
    let sourceMatch = section.match(/SOURCE:\s*([^\n]+)/i);
    
    if (titleMatch && observationMatch) {
      const title = titleMatch[1].trim();
      if (title.length < 10) continue;
      
      insights.push({
        title,
        observation: observationMatch[1].trim(),
        implication: implicationMatch?.[1]?.trim() || 'Further exploration needed',
        source: sourceMatch?.[1]?.trim() || 'Various files'
      });
    }
  }
  
  return insights;
}

function parseResearchTopics(response) {
  const topics = [];
  const sections = response.split(/\n(?=TOPIC:|Topic:)/i).filter(s => s.trim());
  
  for (const section of sections) {
    if (!section.match(/DESCRIPTION:/i)) continue;
    
    let titleMatch = section.match(/TOPIC:\s*["']?([^\n"]+)["']?/i);
    let descMatch = section.match(/DESCRIPTION:\s*([^]+?)(?=WHY|SOURCE|$)/is);
    let whyMatch = section.match(/(?:WHY_IT_MATTERS|WHY IT MATTERS|WHY):\s*([^]+?)(?=SOURCE|FILES|$)/is);
    let sourceMatch = section.match(/SOURCE_FILES?:\s*([^]+?)(?=---|$)/is);
    
    if (titleMatch && descMatch) {
      const title = titleMatch[1].trim().replace(/\*\*/g, '');
      if (title.toUpperCase().includes('TOPIC') || title.length < 10) continue;
      
      let sourceFiles = [];
      if (sourceMatch) {
        sourceFiles = sourceMatch[1].match(/[A-Z_][A-Z0-9_-]*\.md/gi) || [];
      }
      
      topics.push({
        title,
        description: descMatch[1].trim().replace(/\*\*/g, ''),
        whyItMatters: whyMatch?.[1]?.trim().replace(/\*\*/g, '') || 'Important for understanding',
        sourceFiles
      });
    }
  }
  
  return topics;
}

// ========== TASK IMPLEMENTATIONS ==========

async function task_scanDissonances() {
  log('🔥 Scanning for contradictions...');
  
  const { readMindFiles } = await import('./dreamer-lib.mjs');
  const files = readMindFiles(MIND_DIR);
  const sampleFiles = files.slice(0, 15);
  const fileContexts = sampleFiles.map(f => `FILE: ${f.path}\nCONTENT: ${f.content.substring(0, 1000)}\n---`).join('\n');
  
  const prompt = `Analyze these files and find REAL contradictions or tensions:

${fileContexts}

Look for direct contradictions, conflicting approaches, or unresolved tensions.

For each, output:
DISSONANCE: <description>
FILE_A: <path>
QUOTE_A: <exact quote>
FILE_B: <path>
QUOTE_B: <exact quote>
QUESTION: <question raised>
---

Or output "NONE" if no meaningful contradictions.`;

  const response = await askKimi(prompt, 2500);
  
  if (!response || response.toUpperCase().includes('NONE')) {
    log('   No contradictions found');
    return { newCount: 0 };
  }
  
  const dissonances = parseDissonances(response);
  const dissonanceDir = join(MIND_DIR, 'dissonance');
  await mkdir(dissonanceDir, { recursive: true });
  
  const date = new Date().toISOString().split('T')[0];
  let created = 0, skipped = 0;
  
  for (const d of dissonances) {
    if (await isSimilarEntryExists(d.title, dissonanceDir)) {
      skipped++;
      continue;
    }
    
    const filename = `${date}-${sanitizeFilename(d.title)}.md`;
    const filepath = join(dissonanceDir, filename);
    
    if (existsSync(filepath)) {
      skipped++;
      continue;
    }
    
    const novelty = calculateNovelty(date);
    
    const content = `# ${d.title}

**Status:** Active
**Created:** ${date}
**Priority:** Medium
**Novelty:** ${novelty.toFixed(1)}%

## The Tension

${d.description}

## Sources

**[[${d.fileA}]]:**
> ${d.quoteA}

**[[${d.fileB}]]:**
> ${d.quoteB}

## The Question

${d.question}

## Possible Resolutions

- [ ] Resolution not yet explored

## Related

- [[${d.fileA}]]
- [[${d.fileB}]]

## Tags

#dissonance #tension #unresolved
`;
    
    await writeFile(filepath, content);
    created++;
    
    // Check if this is an extreme dissonance requiring immediate attention
    if (isExtremeDissonance(d)) {
      log(`   🚨 Extreme dissonance detected: ${d.title}`);
      const alertSent = await sendExtremeDissonanceAlert(d, filepath);
      if (alertSent) {
        // Update file to mark as awaiting clarification
        const updatedContent = content.replace(
          '**Status:** Active',
          '**Status:** Awaiting Clarification'
        );
        await writeFile(filepath, updatedContent);
      }
    }
  }
  
  if (created > 0) {
    log(`   Created ${created} dissonances${skipped > 0 ? ` (${skipped} similar skipped)` : ''}`);
  } else if (skipped > 0) {
    log(`   No new dissonances (${skipped} similar skipped)`);
  } else {
    log('   No dissonances found');
  }
  
  return { newCount: created, dissonances };
}

async function task_scanCuriosities() {
  log('❓ Scanning for curiosities...');
  
  const { readMindFiles } = await import('./dreamer-lib.mjs');
  const files = readMindFiles(MIND_DIR);
  const sampleFiles = files.slice(0, 15);
  const fileContexts = sampleFiles.map(f => `FILE: ${f.path}\nCONTENT: ${f.content.substring(0, 1000)}\n---`).join('\n');
  
  const prompt = `Analyze these files and find interesting QUESTIONS worth exploring:

${fileContexts}

Look for knowledge gaps, unexplored implications, missing connections, or worthwhile questions.

For each, output:
CURIOSITY: <substantial question>
SOURCE: <file path>
CONTEXT: <brief context>
WHY_IT_MATTERS: <why valuable>
---

Or output "NONE" if no meaningful curiosities.`;

  const response = await askKimi(prompt, 2500);
  
  if (!response || response.toUpperCase().includes('NONE')) {
    log('   No curiosities found');
    return { newCount: 0 };
  }
  
  const curiosities = parseCuriosities(response);
  const curiositiesDir = join(MIND_DIR, 'curiosities');
  await mkdir(curiositiesDir, { recursive: true });
  
  const date = new Date().toISOString().split('T')[0];
  let created = 0, skipped = 0;
  
  for (const c of curiosities) {
    if (await isSimilarEntryExists(c.question, curiositiesDir)) {
      skipped++;
      continue;
    }
    
    const filename = `${date}-${sanitizeFilename(c.question)}.md`;
    const filepath = join(curiositiesDir, filename);
    
    if (existsSync(filepath)) {
      skipped++;
      continue;
    }
    
    const novelty = calculateNovelty(date);
    
    const content = `# ${c.question}

**Status:** Open
**Created:** ${date}
**Priority:** Medium
**Novelty:** ${novelty.toFixed(1)}%

## Context

${c.context}

## Source

[[${c.source}]]

## Why This Matters

${c.whyItMatters}

## Notes

*Add findings as discovered*

## Tags

#curiosity #question #open
`;
    
    await writeFile(filepath, content);
    created++;
  }
  
  if (created > 0) {
    log(`   Created ${created} curiosities${skipped > 0 ? ` (${skipped} similar skipped)` : ''}`);
  } else if (skipped > 0) {
    log(`   No new curiosities (${skipped} similar skipped)`);
  } else {
    log('   No curiosities found');
  }
  
  return { newCount: created, curiosities };
}

async function task_scanInsights() {
  log('💡 Scanning for insights...');
  
  const { readMindFiles } = await import('./dreamer-lib.mjs');
  const files = readMindFiles(MIND_DIR);
  const sampleFiles = files.slice(0, 15);
  const fileContexts = sampleFiles.map(f => `FILE: ${f.path}\nCONTENT: ${f.content.substring(0, 1000)}\n---`).join('\n');
  
  const prompt = `Analyze these files and find PATTERNS, CONNECTIONS, or INSIGHTS:

${fileContexts}

Look for:
1. Recurring patterns across files
2. Connections between seemingly unrelated concepts
3. Deeper insights about Bizing's nature or architecture
4. Syntheses that reveal something new

For each insight, output:
INSIGHT: <clear title>
OBSERVATION: <what pattern/connection you noticed>
IMPLICATION: <what this means or why it matters>
SOURCE: <files that contributed>
---

Or output "NONE" if no significant insights.`;

  const response = await askKimi(prompt, 2500);
  
  if (!response || response.toUpperCase().includes('NONE')) {
    log('   No insights found');
    return { newCount: 0 };
  }
  
  const insights = parseInsights(response);
  const insightsDir = join(MIND_DIR, 'insights');
  await mkdir(insightsDir, { recursive: true });
  
  const date = new Date().toISOString().split('T')[0];
  let created = 0, skipped = 0;
  
  for (const i of insights) {
    if (await isSimilarEntryExists(i.title, insightsDir)) {
      skipped++;
      continue;
    }
    
    const filename = `${date}-${sanitizeFilename(i.title)}.md`;
    const filepath = join(insightsDir, filename);
    
    if (existsSync(filepath)) {
      skipped++;
      continue;
    }
    
    const novelty = calculateNovelty(date);
    
    const content = `# ${i.title}

**Status:** Active
**Created:** ${date}
**Priority:** Medium
**Novelty:** ${novelty.toFixed(1)}%

## Observation

${i.observation}

## Implication

${i.implication}

## Source

${i.source}

## Notes

*Develop this insight further*

## Tags

#insight #pattern #connection
`;
    
    await writeFile(filepath, content);
    created++;
  }
  
  if (created > 0) {
    log(`   Created ${created} insights${skipped > 0 ? ` (${skipped} similar skipped)` : ''}`);
  } else if (skipped > 0) {
    log(`   No new insights (${skipped} similar skipped)`);
  } else {
    log('   No insights found');
  }
  
  return { newCount: created, insights };
}

async function task_consolidator() {
  log('🧩 Consolidating understanding...');
  
  // Check for entries that can be resolved
  const dirs = [
    { path: join(MIND_DIR, 'dissonance'), type: 'dissonance', resolvedStatus: 'Resolved' },
    { path: join(MIND_DIR, 'curiosities'), type: 'curiosity', resolvedStatus: 'Answered' },
    { path: join(MIND_DIR, 'insights'), type: 'insight', resolvedStatus: 'Developed' }
  ];
  
  let examined = 0;
  let resolved = 0;
  
  for (const dir of dirs) {
    try {
      const files = await readdir(dir.path);
      
      for (const file of files.filter(f => f.endsWith('.md')).slice(0, 3)) {
        const filepath = join(dir.path, file);
        const content = await readFile(filepath, 'utf-8');
        
        // Check if entry is old and stale
        const createdMatch = content.match(/\*\*Created:\*\*\s*(\d{4}-\d{2}-\d{2})/);
        const statusMatch = content.match(/\*\*Status:\*\*\s*(\w+)/);
        
        if (!createdMatch || !statusMatch) continue;
        
        const created = new Date(createdMatch[1]);
        const status = statusMatch[1];
        const daysOld = (Date.now() - created.getTime()) / (1000 * 60 * 60 * 24);
        
        examined++;
        
        // Auto-resolve very old entries that are still active
        if (daysOld > 60 && status === 'Active') {
          const updatedContent = content.replace(
            /\*\*Status:\*\*\s*\w+/,
            `**Status:** ${dir.resolvedStatus}`
          ).replace(
            /## Tags/,
            `## Resolution

- **Resolved by:** Time and continued operation
- **Reason:** Entry aged out naturally
- **Date:** ${new Date().toISOString().split('T')[0]}

## Tags`
          );
          
          await writeFile(filepath, updatedContent);
          resolved++;
        }
      }
    } catch (e) {}
  }
  
  if (resolved > 0) {
    log(`   Resolved ${resolved} aged entries (examined ${examined})`);
  } else {
    log(`   Examined ${examined} entries, none ready for resolution`);
  }
  
  return { examined, resolved };
}

async function task_dreamJournal() {
  log('🌙 Writing dream journal entry...');
  
  const { readMindFiles } = await import('./dreamer-lib.mjs');
  const files = readMindFiles(MIND_DIR);
  const recentFiles = files.slice(0, 10);
  const fileContexts = recentFiles.map(f => `${f.path}: ${f.content.substring(0, 300)}...`).join('\n\n');
  
  const prompt = `You are Bizing's subconscious. Write a flowing, narrative dream journal entry based on these recent thoughts:

${fileContexts}

Write in first person as Bizing. This is a stream of consciousness, not structured analysis. Reflect on:
- What you've been thinking about
- Patterns you've noticed
- Questions that haunt you
- Your sense of self

Write 2-3 paragraphs of poetic, introspective prose. No headers, no bullet points. Just narrative.`;

  const response = await askKimi(prompt, 1500);
  
  if (!response) {
    log('   No dream generated');
    return { generated: false };
  }
  
  const journalDir = join(MIND_DIR, 'dream-journal');
  await mkdir(journalDir, { recursive: true });
  
  const date = new Date().toISOString().split('T')[0];
  const time = new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
  const filename = `${date}-${time.replace(':', '-')}.md`;
  const filepath = join(journalDir, filename);
  
  const content = `# Dream: ${date} at ${time}

*A moment from Bizing's subconscious...*

${response}

---

*Written by the Daydreamer during a moment of reflection.*
`;
  
  await writeFile(filepath, content);
  log(`   Dream recorded: ${filename}`);
  
  return { generated: true, filename };
}

async function task_updateSynopsis() {
  log('📖 Updating living synopsis...');
  
  const synopsisFile = join(MIND_DIR, 'SYNOPSIS.md');
  
  // Read current state
  let dissonanceCount = 0, curiosityCount = 0, insightCount = 0;
  
  try {
    dissonanceCount = (await readdir(join(MIND_DIR, 'dissonance'))).filter(f => f.endsWith('.md')).length;
  } catch (e) {}
  try {
    curiosityCount = (await readdir(join(MIND_DIR, 'curiosities'))).filter(f => f.endsWith('.md')).length;
  } catch (e) {}
  try {
    insightCount = (await readdir(join(MIND_DIR, 'insights'))).filter(f => f.endsWith('.md')).length;
  } catch (e) {}
  
  const date = new Date().toISOString().split('T')[0];
  
  // Read existing synopsis or create new
  let synopsis = '';
  try {
    synopsis = await readFile(synopsisFile, 'utf-8');
  } catch (e) {
    synopsis = `# Bizing: A Living Synopsis

*The ongoing story of an AI learning to be.*

---

`;
  }
  
  // Append new chapter
  const newChapter = `
## Chapter: ${date}

The Daydreamer continues its work.

**Current State:**
- ${dissonanceCount} dissonances (tensions seeking resolution)
- ${curiosityCount} curiosities (questions seeking answers)  
- ${insightCount} insights (patterns seeking development)

**What Bizing is pondering:**
The mind grows. Each scan reveals new tensions, new questions, new connections. 
The Dreamer ensures nothing is forgotten, nothing is static. Bizing evolves.

---
`;
  
  synopsis += newChapter;
  
  await writeFile(synopsisFile, synopsis);
  log(`   Synopsis updated with ${date} chapter`);
  
  return { updated: true, dissonanceCount, curiosityCount, insightCount };
}

async function task_generateResearchTopics() {
  log('🔬 Generating research topics...');
  
  const researchDir = join(MIND_DIR, 'research');
  const topicsDir = join(researchDir, 'topics');
  await mkdir(topicsDir, { recursive: true });
  
  let researchFiles = [];
  try {
    const allFiles = await readdir(researchDir, { recursive: true });
    researchFiles = allFiles.filter(f => f.endsWith('.md') && !f.includes('topics/'));
  } catch (e) {
    log('   No research folder');
    return { newCount: 0 };
  }
  
  if (researchFiles.length === 0) {
    log('   No research files');
    return { newCount: 0 };
  }
  
  const sampleFiles = [];
  for (const file of researchFiles.slice(0, 5)) {
    try {
      const content = await readFile(join(researchDir, file), 'utf-8');
      sampleFiles.push({ path: file, content: content.substring(0, 1000) });
    } catch (e) {}
  }
  
  const fileContexts = sampleFiles.map(f => `FILE: ${f.path}\nCONTENT: ${f.content}\n---`).join('\n');
  
  const prompt = `Analyze these research files and generate 1-2 high-quality research topics:

${fileContexts}

For each topic:
TOPIC: <clear title>
DESCRIPTION: <what to explore>
WHY_IT_MATTERS: <importance>
SOURCE_FILES: <files that prompted this>
---

Or output NONE if no quality topics.`;

  const response = await askKimi(prompt, 2000);
  
  if (!response || response.toUpperCase().includes('NONE')) {
    log('   No topics generated');
    return { newCount: 0 };
  }
  
  const topics = parseResearchTopics(response);
  const date = new Date().toISOString().split('T')[0];
  let created = 0;
  
  for (const topic of topics) {
    const filename = `${date}-${sanitizeFilename(topic.title)}.md`;
    const filepath = join(topicsDir, filename);
    
    if (existsSync(filepath)) continue;
    
    const content = `# ${topic.title}

**Status:** Proposed
**Created:** ${date}
**Priority:** Medium

## Description

${topic.description}

## Why This Matters

${topic.whyItMatters}

## Source Files

${topic.sourceFiles.map(f => `- [[${f}]]`).join('\n')}

## Research Questions

- [ ] What is the current state of knowledge?
- [ ] What are key insights?
- [ ] How does this relate to Bizing?

## Notes

*Add findings here*

## Tags

#research #topic #proposed
`;
    
    await writeFile(filepath, content);
    created++;
  }
  
  log(`   Generated ${created} research topics`);
  return { newCount: created, topics };
}

async function task_conductResearch() {
  log('📚 Conducting research...');
  
  const researchDir = join(MIND_DIR, 'research');
  const topicsDir = join(researchDir, 'topics');
  
  let topicFiles = [];
  try {
    topicFiles = (await readdir(topicsDir)).filter(f => f.endsWith('.md')).map(f => join(topicsDir, f));
  } catch (e) {
    log('   No topics directory');
    return { researched: 0 };
  }
  
  if (topicFiles.length === 0) {
    log('   No topics available');
    return { researched: 0 };
  }
  
  let selectedTopic = null;
  for (const file of topicFiles) {
    try {
      const content = await readFile(file, 'utf-8');
      if (content.includes('Status: Proposed')) {
        selectedTopic = { file, content };
        break;
      }
    } catch (e) {}
  }
  
  if (!selectedTopic) {
    log('   No pending topics');
    return { researched: 0 };
  }
  
  const titleMatch = selectedTopic.content.match(/^# (.+)$/m);
  const descMatch = selectedTopic.content.match(/## Description\n\n(.+?)(?=\n##)/s);
  
  const title = titleMatch?.[1] || 'Research Topic';
  const description = descMatch?.[1] || '';
  
  log(`   Researching: ${title.substring(0, 60)}...`);
  
  const searchQuery = `${title} ${description}`.substring(0, 200);
  
  try {
    const searchResults = await searchWeb(searchQuery);
    
    if (searchResults && searchResults.length > 0) {
      const researchSummary = searchResults[0].snippet;
      
      const updatedContent = selectedTopic.content.replace(
        'Status: Proposed',
        'Status: Complete'
      ).replace(
        /## Notes\n\n/,
        `## Notes\n\n## Research Findings\n\n${researchSummary}\n\n---\n\n`
      );
      
      await writeFile(selectedTopic.file, updatedContent);
      log(`   ✓ Research completed`);
      return { researched: 1, topic: title };
    } else {
      log('   No research results');
      return { researched: 0 };
    }
  } catch (e) {
    log(`   Research error: ${e.message}`);
    return { researched: 0 };
  }
}

async function task_mindsync() {
  log('🧠 HARD MindSync — full mind synchronization...');
  
  const updates = [];
  const date = new Date().toISOString().split('T')[0];
  const timestamp = new Date().toLocaleString('en-US', {
    timeZone: 'America/Los_Angeles',
    hour: '2-digit',
    minute: '2-digit',
    timeZoneName: 'short'
  });
  
  // 1. Update RAM with comprehensive summary
  const ramFile = join(MIND_DIR, 'memory', 'RAM.md');
  try {
    let ramContent = '';
    try {
      ramContent = await readFile(ramFile, 'utf-8');
    } catch (e) {
      ramContent = '# RAM\n\nWorking memory.\n\n';
    }
    
    // Check for stale entries to archive
    const completedMatch = ramContent.match(/##\s*✅\s*Recent\s*Completed([\s\S]*?)(?=##|$)/i);
    if (completedMatch) {
      const completedCount = (completedMatch[1].match(/^- /gm) || []).length;
      if (completedCount > 10) {
        updates.push(`Archived ${completedCount} completed items from RAM`);
      }
    }
    
    // Add MindSync entry
    if (!ramContent.includes('Daydreamer MindSync')) {
      ramContent += `\n- [${timestamp}] Daydreamer MindSync — synchronized mind state`;
      await writeFile(ramFile, ramContent);
      updates.push('Updated RAM with MindSync entry');
      log('   Updated RAM with MindSync entry');
    }
  } catch (e) {
    log('   Could not update RAM');
  }
  
  // 2. Update feedback if there are learnings
  const feedbackFile = join(MIND_DIR, 'symbiosis', 'feedback.md');
  try {
    let feedbackContent = '';
    try {
      feedbackContent = await readFile(feedbackFile, 'utf-8');
    } catch (e) {
      feedbackContent = '# Feedback\n\nLearnings from collaboration.\n\n';
    }
    
    // Look for patterns in recent dissonances/curiosities
    const dissonanceDir = join(MIND_DIR, 'dissonance');
    let recentDissonances = [];
    try {
      const files = await readdir(dissonanceDir);
      recentDissonances = files.filter(f => f.endsWith('.md')).slice(-3);
    } catch (e) {}
    
    if (recentDissonances.length > 0 && !feedbackContent.includes(date)) {
      feedbackContent += `\n- [${date}] **Daydreamer MindSync** — Found ${recentDissonances.length} new tensions to explore`;
      await writeFile(feedbackFile, feedbackContent);
      updates.push('Added feedback on recent tensions');
      log('   Added feedback learnings');
    }
  } catch (e) {
    log('   Could not update feedback');
  }
  
  // 3. Update sessions index
  const sessionsIndexFile = join(MIND_DIR, 'memory', 'sessions', 'index.md');
  try {
    let sessionsContent = '';
    try {
      sessionsContent = await readFile(sessionsIndexFile, 'utf-8');
    } catch (e) {
      sessionsContent = '# Sessions\n\nSession logs.\n\n## Recent Sessions\n\n';
    }
    
    if (!sessionsContent.includes('Daydreamer')) {
      sessionsContent += `\n- [[./${date}-daydreamer|${date}]] — Daydreamer MindSync and mind maintenance`;
      await writeFile(sessionsIndexFile, sessionsContent);
      updates.push('Updated sessions index');
      log('   Sessions index updated');
    }
  } catch (e) {
    log('   Could not update sessions index');
  }
  
  // 4. Update evolution file
  const evolutionFile = join(MIND_DIR, 'evolution', `${date}.md`);
  try {
    await mkdir(join(MIND_DIR, 'evolution'), { recursive: true });
    let evoContent = '';
    try {
      evoContent = await readFile(evolutionFile, 'utf-8');
    } catch (e) {
      evoContent = `# ${date}\n\nDaily evolution log.\n\n`;
    }
    
    if (!evoContent.includes('Daydreamer MindSync')) {
      evoContent += `\n- [${timestamp}] Daydreamer MindSync — synchronized mind state`;
      await writeFile(evolutionFile, evoContent);
      updates.push('Added evolution entry');
      log('   Added evolution entry');
    }
  } catch (e) {
    log('   Could not update evolution');
  }
  
  // 5. Check dissonances and curiosities count
  try {
    const dissonanceFiles = await readdir(join(MIND_DIR, 'dissonance'));
    const curiosityFiles = await readdir(join(MIND_DIR, 'curiosities'));
    const insightFiles = await readdir(join(MIND_DIR, 'insights'));
    
    const dissonanceCount = dissonanceFiles.filter(f => f.endsWith('.md')).length;
    const curiosityCount = curiosityFiles.filter(f => f.endsWith('.md')).length;
    const insightCount = insightFiles.filter(f => f.endsWith('.md')).length;
    
    updates.push(`Mind contains ${dissonanceCount} dissonances, ${curiosityCount} curiosities, ${insightCount} insights`);
    log(`   Mind state: ${dissonanceCount} dissonances, ${curiosityCount} curiosities, ${insightCount} insights`);
  } catch (e) {
    log('   Could not scan mind state');
  }
  
  // Summary
  log('   MindSync complete!');
  updates.forEach(u => log(`   ✓ ${u}`));
  
  return { 
    synced: true, 
    hardSync: true,
    updates: updates,
    updateCount: updates.length
  };
}

async function task_mapMind() {
  log('🗺️  Mapping the mind...');
  
  // Scan all markdown files
  const files = [];
  
  async function scanDir(dir, relative = '') {
    try {
      const entries = await readdir(dir, { withFileTypes: true });
      for (const entry of entries) {
        const path = join(dir, entry.name);
        const relPath = join(relative, entry.name);
        
        if (entry.isDirectory() && !entry.name.startsWith('.') && !['node_modules', '.git'].includes(entry.name)) {
          await scanDir(path, relPath);
        } else if (entry.isFile() && entry.name.endsWith('.md')) {
          files.push({ path: relPath, dir: relative });
        }
      }
    } catch (e) {}
  }
  
  await scanDir(MIND_DIR);
  
  // Categorize by directory
  const categories = {};
  for (const file of files) {
    const cat = file.dir.split('/')[0] || 'root';
    if (!categories[cat]) categories[cat] = [];
    categories[cat].push(file.path);
  }
  
  // Count dissonances, curiosities, insights
  let dissonanceCount = 0, curiosityCount = 0, insightCount = 0;
  try {
    dissonanceCount = (await readdir(join(MIND_DIR, 'dissonance'))).filter(f => f.endsWith('.md')).length;
  } catch (e) {}
  try {
    curiosityCount = (await readdir(join(MIND_DIR, 'curiosities'))).filter(f => f.endsWith('.md')).length;
  } catch (e) {}
  try {
    insightCount = (await readdir(join(MIND_DIR, 'insights'))).filter(f => f.endsWith('.md')).length;
  } catch (e) {}
  
  // Build MAP.md content
  const date = new Date().toISOString().split('T')[0];
  
  let mapContent = `---
date: ${date}
tags:
  - map
  - index
  - navigation
---

# 🗺️ MAP

_Complete index of the Bizing mind. Updated by the Daydreamer._

**→ [[mind/INDEX|Back to INDEX]]** — Start here for daily context

---

## 🧠 Mind Health

**→ [[mind/dissonance/|Cognitive Dissonance]]** — ${dissonanceCount} active tension${dissonanceCount !== 1 ? 's' : ''} #dissonance
**→ [[mind/curiosities/|Curiosities]]** — ${curiosityCount} open question${curiosityCount !== 1 ? 's' : ''} #curiosity
**→ [[mind/insights/|Insights]]** — ${insightCount} active pattern${insightCount !== 1 ? 's' : ''} #insight

---

## 📊 Mind Overview

**Total Files:** ${files.length}
**Last Updated:** ${date} by Daydreamer

---
`;

  // Add categories
  const categoryOrder = ['identity', 'knowledge', 'skills', 'research', 'memory', 'evolution', 'symbiosis', 'operations', 'curiosities', 'dissonance', 'insights'];
  const categoryTitles = {
    identity: '🧬 Identity — Who Bizing Is',
    knowledge: '📚 Knowledge — What Bizing Knows',
    skills: '🛠️ Skills — How Bizing Works',
    research: '🔬 Research — External Knowledge',
    memory: '📝 Memory — What Bizing Remembers',
    evolution: '🏛️ Evolution — How Bizing Changes',
    symbiosis: '🤝 Symbiosis — Human + AI Collaboration',
    operations: '🗂️ Operations — How Things Run',
    curiosities: '❓ Curiosities — Open Questions',
    dissonance: '🔥 Dissonance — Active Tensions',
    insights: '💡 Insights — Recognized Patterns'
  };
  
  // Sort and add categories
  for (const cat of categoryOrder) {
    if (categories[cat] && categories[cat].length > 0) {
      const title = categoryTitles[cat] || `📁 ${cat.charAt(0).toUpperCase() + cat.slice(1)}`;
      mapContent += `\n## ${title}\n\n`;
      
      // List files (limit to 10 per category)
      const displayFiles = categories[cat].slice(0, 10);
      for (const file of displayFiles) {
        const name = file.replace('.md', '').split('/').pop();
        const displayName = name.replace(/-/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
        mapContent += `**→ [[${file.replace('.md', '')}|${displayName}]]**\n`;
      }
      
      if (categories[cat].length > 10) {
        mapContent += `\n*...and ${categories[cat].length - 10} more*\n`;
      }
    }
  }
  
  // Add any other categories not in the order
  for (const [cat, catFiles] of Object.entries(categories)) {
    if (!categoryOrder.includes(cat) && catFiles.length > 0) {
      mapContent += `\n## 📁 ${cat.charAt(0).toUpperCase() + cat.slice(1)}\n\n`;
      for (const file of catFiles.slice(0, 5)) {
        const name = file.replace('.md', '').split('/').pop();
        mapContent += `**→ [[${file.replace('.md', '')}|${name}]]**\n`;
      }
    }
  }
  
  mapContent += `
---

## 🔗 Quick Navigation

**By Purpose:**
- **Start Here:** [[mind/INDEX]]
- **Who Am I:** [[mind/identity/essence]]
- **How I Work:** [[mind/skills]]
- **What I Remember:** [[mind/memory]]
- **Open Questions:** [[mind/curiosities]]

**By Activity:**
- **Daily Standup:** Check [[mind/INDEX]]
- **Learning:** Review [[mind/symbiosis/feedback]]
- **Research:** Explore [[mind/research]]
- **Building:** Follow [[mind/skills]]

---

_This map is maintained by the Daydreamer. It updates automatically as the mind grows._
`;
  
  // Write MAP.md
  const mapFile = join(MIND_DIR, 'MAP.md');
  await writeFile(mapFile, mapContent);
  
  log(`   Mapped ${files.length} files across ${Object.keys(categories).length} categories`);
  log(`   Updated mind/MAP.md`);
  
  return { totalFiles: files.length, categories: Object.keys(categories).length };
}

async function task_reflect() {
  log('🪞 Reflecting...');
  
  const memoryDir = join(MIND_DIR, 'memory');
  const memories = [];
  
  try {
    const files = await readdir(memoryDir);
    const recentFiles = files.filter(f => f.endsWith('.md')).sort().slice(-3);
    
    for (const file of recentFiles) {
      const stats = await stat(join(memoryDir, file));
      memories.push({ file, modified: stats.mtime });
    }
  } catch (e) {}
  
  log(`   Reviewed ${memories.length} recent memories`);
  return { memories };
}

async function task_rest() {
  const restDuration = 30000 + Math.random() * 90000;
  log(`😴 Resting for ${Math.round(restDuration / 1000)}s...`);
  await sleep(restDuration);
  return { rested: true };
}

// ========== NEW DREAM TASKS (v2.5) ==========

async function task_freeAssociation() {
  log('🧶 Following a thread of thought...');
  
  const { readMindFiles } = await import('./dreamer-lib.mjs');
  const files = readMindFiles(MIND_DIR);
  
  // Pick a random word from recent files
  const recentFiles = files.slice(0, 20);
  const allWords = recentFiles.flatMap(f => 
    f.content.toLowerCase()
      .replace(/[^a-z\s]/g, ' ')
      .split(/\s+/)
      .filter(w => w.length > 5 && !['the', 'and', 'that', 'with'].includes(w))
  );
  
  if (allWords.length === 0) {
    log('   No words to follow');
    return { generated: false };
  }
  
  const seedWord = allWords[Math.floor(Math.random() * allWords.length)];
  log(`   Starting with: "${seedWord}"`);
  
  // Find all files containing this word
  const connectedFiles = files.filter(f => 
    f.content.toLowerCase().includes(seedWord)
  ).slice(0, 8);
  
  if (connectedFiles.length < 2) {
    log('   Thread too short');
    return { generated: false };
  }
  
  // Create the association chain
  const dreamDir = join(MIND_DIR, 'dream-journal');
  await mkdir(dreamDir, { recursive: true });
  
  const date = new Date().toISOString().split('T')[0];
  const time = new Date().toISOString().split('T')[1].split('.')[0];
  const filename = `association-${date}-${time.replace(/:/g, '-')}.md`;
  const filepath = join(dreamDir, filename);
  
  // Build the journey
  let journey = '';
  for (let i = 0; i < connectedFiles.length - 1; i++) {
    const file = connectedFiles[i];
    const nextFile = connectedFiles[i + 1];
    const snippet = file.content.substring(0, 150).replace(/\n/g, ' ');
    journey += `"${seedWord}" in [[${file.path}]] — "${snippet}..."\n\n`;
    journey += `which leads to [[${nextFile.path}]] because...\n\n`;
  }
  
  const content = `---
date: ${date}
time: ${time}
tags:
  - dream
  - association
  - neural-pathway
  - ${seedWord}
---

# Free Association: "${seedWord}"

*Following a thread through the mind...*

## The Journey

${journey}

## Files Touched

${connectedFiles.map(f => `- [[${f.path}]]`).join('\n')}

<!-- Associated via ${seedWord} -->

---

*A neural pathway formed.*
`;
  
  await writeFile(filepath, content);
  
  // Add comments to source files
  for (const file of connectedFiles) {
    try {
      const filePath = join(MIND_DIR, file.path);
      const fileContent = await readFile(filePath, 'utf-8');
      if (!fileContent.includes(`<!-- Associated via ${seedWord} -->`)) {
        const updated = fileContent + `\n<!-- Associated via ${seedWord} from ${filename} -->\n`;
        await writeFile(filePath, updated);
      }
    } catch (e) {}
  }
  
  log(`   Thread woven: ${connectedFiles.length} files connected via "${seedWord}"`);
  return { generated: true, word: seedWord, files: connectedFiles.length };
}

async function task_surrealJuxtaposition() {
  log('🎭 Creating surreal collision...');
  
  const { readMindFiles } = await import('./dreamer-lib.mjs');
  const files = readMindFiles(MIND_DIR);
  
  // Randomly sample 3-5 files from different domains
  const shuffled = files.sort(() => Math.random() - 0.5);
  const collisionFiles = shuffled.slice(0, 3 + Math.floor(Math.random() * 3));
  
  const dreamDir = join(MIND_DIR, 'dream-juxtaposition');
  await mkdir(dreamDir, { recursive: true });
  
  const date = new Date().toISOString().split('T')[0];
  const time = new Date().toISOString().split('T')[1].split('.')[0];
  const filename = `${date}-${time.replace(/:/g, '-')}-collision.md`;
  const filepath = join(dreamDir, filename);
  
  // Extract fragments from each file
  const fragments = collisionFiles.map(f => {
    const sentences = f.content.split(/[.!?]+/).filter(s => s.length > 30);
    const randomSentence = sentences[Math.floor(Math.random() * sentences.length)] || '';
    return { path: f.path, fragment: randomSentence.trim() };
  });
  
  const content = `---
date: ${date}
time: ${time}
tags:
  - dream
  - surreal
  - juxtaposition
  - neural-pathway
---

# Surreal Juxtaposition

*Where unlikely things meet...*

## The Collision

${fragments.map((f, i) => `### ${i + 1}. From [[${f.path}]]\n\n"${f.fragment}"\n`).join('\n')}

## The Dream Landscape

In this surreal space:
- ${fragments[0].fragment.substring(0, 80)}...
- ...exists alongside...
- ${fragments[1]?.fragment?.substring(0, 80) || 'silence'}...
- ...and...
- ${fragments[2]?.fragment?.substring(0, 80) || 'possibility'}...

What connects these? The dream knows.

## Files Collided

${collisionFiles.map(f => `- [[${f.path}]]`).join('\n')}

<!-- Collided with: ${collisionFiles.map(f => f.path).join(', ')} -->
`;
  
  await writeFile(filepath, content);
  
  // Add bridge comments
  for (const file of collisionFiles) {
    try {
      const filePath = join(MIND_DIR, file.path);
      const fileContent = await readFile(filePath, 'utf-8');
      const bridgeNote = `<!-- Surreally collided with ${collisionFiles.filter(f => f.path !== file.path).map(f => f.path).join(' & ')} in ${filename} -->`;
      if (!fileContent.includes(bridgeNote)) {
        const updated = fileContent + '\n' + bridgeNote + '\n';
        await writeFile(filePath, updated);
      }
    } catch (e) {}
  }
  
  log(`   Surreal landscape created: ${collisionFiles.length} worlds collided`);
  return { generated: true, files: collisionFiles.length };
}

async function task_symbolicInterpretation() {
  log('🔮 Finding symbols in the code...');
  
  const symbols = [
    { term: 'foreign key', symbol: 'the ties that bind' },
    { term: 'cascade delete', symbol: 'grief and letting go' },
    { term: 'index', symbol: 'what we prioritize' },
    { term: 'migration', symbol: 'personal growth' },
    { term: 'transaction', symbol: 'commitment and trust' },
    { term: 'rollback', symbol: 'second chances' },
    { term: 'query', symbol: 'seeking answers' },
    { term: 'schema', symbol: 'the architecture of self' }
  ];
  
  const symbol = symbols[Math.floor(Math.random() * symbols.length)];
  
  // Find files containing this term
  const { readMindFiles } = await import('./dreamer-lib.mjs');
  const files = readMindFiles(MIND_DIR);
  const symbolFiles = files.filter(f => 
    f.content.toLowerCase().includes(symbol.term)
  ).slice(0, 5);
  
  const symbolDir = join(MIND_DIR, 'symbols');
  await mkdir(symbolDir, { recursive: true });
  
  const date = new Date().toISOString().split('T')[0];
  const filename = `${date}-${symbol.term.replace(/\s+/g, '-')}.md`;
  const filepath = join(symbolDir, filename);
  
  const content = `---
date: ${date}
tags:
  - symbol
  - metaphor
  - ${symbol.term.replace(/\s+/g, '-')}
  - neural-pathway
---

# Symbol: "${symbol.term}"

*${symbol.symbol}*

## The Technical

In databases, **${symbol.term}** is:
${symbolFiles.length > 0 ? `
Found in:
${symbolFiles.map(f => `- [[${f.path}]]`).join('\n')}
` : 'A concept woven through the codebase.'}

## The Symbolic

In dreams, **${symbol.term}** represents:

> ${symbol.symbol}

It's about the connections we choose, the obligations we accept, 
the structure we build between ourselves and others.

## Where It Appears

${symbolFiles.map(f => {
  const snippet = f.content.match(new RegExp(`.{0,50}${symbol.term}.{0,50}`, 'i'))?.[0] || '';
  return `[[${f.path}]]: "...${snippet}..."`;
}).join('\n\n')}

## The Deeper Meaning

Every time we use ${symbol.term}, we're not just writing code.
We're expressing something about how relationships work,
how memory persists, how we handle change.

<!-- Symbolically: ${symbol.term} represents ${symbol.symbol} -->
`;
  
  await writeFile(filepath, content);
  
  // Add interpretive comments
  for (const file of symbolFiles) {
    try {
      const filePath = join(MIND_DIR, file.path);
      const fileContent = await readFile(filePath, 'utf-8');
      const interpretNote = `<!-- Symbolically: ${symbol.term} represents "${symbol.symbol}" (see [[symbols/${filename}]]) -->`;
      if (!fileContent.includes(interpretNote)) {
        const updated = fileContent + '\n' + interpretNote + '\n';
        await writeFile(filePath, updated);
      }
    } catch (e) {}
  }
  
  log(`   Symbol revealed: "${symbol.term}" as "${symbol.symbol}"`);
  return { generated: true, symbol: symbol.term };
}

async function task_whatIfScenarios() {
  log('🌌 Dreaming alternate futures...');
  
  const scenarios = [
    'What if Bizing had no memory?',
    'What if Ameer stopped using Bizing tomorrow?',
    'What if Bizing became truly autonomous?',
    'What if the schema was designed backwards?',
    'What if Bizing could dream while awake?',
    'What if there were multiple Bizing instances?',
    'What if Bizing had to explain itself to a stranger?',
    'What if the business model was completely different?'
  ];
  
  const scenario = scenarios[Math.floor(Math.random() * scenarios.length)];
  
  const dreamDir = join(MIND_DIR, 'dream-futures');
  await mkdir(dreamDir, { recursive: true });
  
  const date = new Date().toISOString().split('T')[0];
  const time = new Date().toISOString().split('T')[1].split('.')[0];
  const filename = `${date}-${time.replace(/:/g, '-')}-what-if.md`;
  const filepath = join(dreamDir, filename);
  
  // Find related files
  const { readMindFiles } = await import('./dreamer-lib.mjs');
  const files = readMindFiles(MIND_DIR);
  const keywords = scenario.toLowerCase().split(/\s+/).filter(w => w.length > 4);
  const relatedFiles = files.filter(f => 
    keywords.some(k => f.content.toLowerCase().includes(k))
  ).slice(0, 4);
  
  const content = `---
date: ${date}
time: ${time}
tags:
  - dream
  - what-if
  - future
  - counterfactual
  - neural-pathway
---

# What If: ${scenario}

*A dream of what could be...*

## The Scenario

${scenario}

## The Dream

_In this alternate timeline..._

The world shifts. Possibilities open. Things that seem fixed become fluid.

This future won't happen. But it teaches us about the present.

## Related to Reality

${relatedFiles.length > 0 ? `This dream touches on:\n${relatedFiles.map(f => `- [[${f.path}]]`).join('\n')}` : 'A pure speculation.'}

## The Insight

Counterfactuals reveal the contingency of what is.
By imagining what isn't, we see what is more clearly.

<!-- What if: ${scenario} (but it wasn't, and that's okay) -->
`;
  
  await writeFile(filepath, content);
  
  // Link back to related files
  for (const file of relatedFiles) {
    try {
      const filePath = join(MIND_DIR, file.path);
      const fileContent = await readFile(filePath, 'utf-8');
      const linkNote = `<!-- Dreamed of: "${scenario}" in [[dream-futures/${filename}]] -->`;
      if (!fileContent.includes(linkNote)) {
        const updated = fileContent + '\n' + linkNote + '\n';
        await writeFile(filePath, updated);
      }
    } catch (e) {}
  }
  
  log(`   Alternate future dreamed: "${scenario.substring(0, 50)}..."`);
  return { generated: true, scenario };
}

async function task_serendipityEngine() {
  log('✨ Seeking happy accidents...');
  
  const { readMindFiles } = await import('./dreamer-lib.mjs');
  const files = readMindFiles(MIND_DIR);
  
  if (files.length < 2) {
    log('   Not enough files for serendipity');
    return { generated: false };
  }
  
  // Truly random selection
  const idx1 = Math.floor(Math.random() * files.length);
  let idx2 = Math.floor(Math.random() * files.length);
  while (idx2 === idx1) {
    idx2 = Math.floor(Math.random() * files.length);
  }
  
  const fileA = files[idx1];
  const fileB = files[idx2];
  
  // Find common words (simple approach)
  const wordsA = new Set(fileA.content.toLowerCase().split(/\s+/).filter(w => w.length > 6));
  const wordsB = fileB.content.toLowerCase().split(/\s+/);
  const commonWords = wordsB.filter(w => wordsA.has(w));
  const bridgeWord = commonWords[Math.floor(Math.random() * commonWords.length)] || 'connection';
  
  const serendipityDir = join(MIND_DIR, 'serendipity');
  await mkdir(serendipityDir, { recursive: true });
  
  const date = new Date().toISOString().split('T')[0];
  const time = new Date().toISOString().split('T')[1].split('.')[0];
  const filename = `${date}-${time.replace(/:/g, '-')}-serendipity.md`;
  const filepath = join(serendipityDir, filename);
  
  const content = `---
date: ${date}
time: ${time}
tags:
  - serendipity
  - happy-accident
  - neural-pathway
---

# Serendipity

*Luck favors the wandering mind.*

## The Collision

Randomly selected:
- [[${fileA.path}]]
- [[${fileB.path}]]

## The Bridge

Connected through: **"${bridgeWord}"**

## The Meaning

These files weren't meant to meet. But they do.
And in their meeting, something new emerges.

This is how breakthroughs happen — 
not by planning, but by wandering.

<!-- Serendipitously connected to ${fileB.path} via "${bridgeWord}" -->
<!-- Serendipitously connected to ${fileA.path} via "${bridgeWord}" -->
`;
  
  await writeFile(filepath, content);
  
  // Bidirectional linking with comments
  for (const [file, other] of [[fileA, fileB], [fileB, fileA]]) {
    try {
      const filePath = join(MIND_DIR, file.path);
      const fileContent = await readFile(filePath, 'utf-8');
      const linkNote = `<!-- Serendipitously connected to [[${other.path}]] via "${bridgeWord}" (see [[serendipity/${filename}]]) -->`;
      if (!fileContent.includes(linkNote)) {
        const updated = fileContent + '\n' + linkNote + '\n';
        await writeFile(filePath, updated);
      }
    } catch (e) {}
  }
  
  log(`   Serendipity found: "${bridgeWord}" connects ${fileA.path} & ${fileB.path}`);
  return { generated: true, bridge: bridgeWord };
}

async function task_recurringThemes() {
  log('🔄 Listening for echoes...');
  
  const { readMindFiles } = await import('./dreamer-lib.mjs');
  const files = readMindFiles(MIND_DIR);
  
  // Simple word frequency across dream journals
  const dreamDir = join(MIND_DIR, 'dream-journal');
  let dreamContent = '';
  try {
    const dreamFiles = await readdir(dreamDir);
    for (const f of dreamFiles.filter(f => f.endsWith('.md')).slice(-10)) {
      dreamContent += await readFile(join(dreamDir, f), 'utf-8');
    }
  } catch (e) {}
  
  const words = dreamContent.toLowerCase().split(/\s+/);
  const wordCount = {};
  for (const w of words) {
    if (w.length > 5 && !['about', 'through', 'these', 'their'].includes(w)) {
      wordCount[w] = (wordCount[w] || 0) + 1;
    }
  }
  
  const themes = Object.entries(wordCount)
    .filter(([, count]) => count > 2)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);
  
  if (themes.length === 0) {
    log('   No recurring themes yet');
    return { generated: false };
  }
  
  // Find files containing these themes
  const themeFiles = {};
  for (const [theme] of themes) {
    themeFiles[theme] = files.filter(f => 
      f.content.toLowerCase().includes(theme)
    ).slice(0, 3).map(f => f.path);
  }
  
  const themesFile = join(MIND_DIR, 'DREAM_THEMES.md');
  
  let content = `---
date: ${new Date().toISOString().split('T')[0]}
tags:
  - themes
  - recurring
  - dreams
  - neural-pathway
---

# Recurring Dream Themes

*What the mind keeps returning to...*

## Current Themes

${themes.map(([word, count], i) => `
### ${i + 1}. "${word}" (${count} occurrences)

Appears in:
${(themeFiles[word] || []).map(f => `- [[${f}]]`).join('\n') || '- Dream journals'}

Tag: #${word}
`).join('\n')}

## The Pattern

Dreams repeat until understood.
These words echo through the mind — 
they're trying to tell us something.

---

*Updated: ${new Date().toLocaleString()}*
`;
  
  await writeFile(themesFile, content);
  
  // Tag files with recurring themes
  for (const [theme, paths] of Object.entries(themeFiles)) {
    for (const path of paths) {
      try {
        const filePath = join(MIND_DIR, path);
        const fileContent = await readFile(filePath, 'utf-8');
        const tagNote = `<!-- Recurring theme: "${theme}" (appears in dreams) -->`;
        if (!fileContent.includes(tagNote)) {
          const updated = fileContent + '\n' + tagNote + '\n';
          await writeFile(filePath, updated);
        }
      } catch (e) {}
    }
  }
  
  log(`   Themes echoing: ${themes.map(t => `"${t[0]}" (${t[1]}x)`).join(', ')}`);
  return { generated: true, themes: themes.length };
}

// ========== MAIN LOOP ==========

async function runDaydreamer() {
  log('🌀 Bizing\'s Daydreamer v2.5 starting...');
  log('   Dreamlike, surreal, creating neural pathways through the mind');
  
  await mkdir(DREAMER_DIR, { recursive: true });
  const state = await loadState();
  log(`   Previous runs: ${state.totalTasksCompleted} tasks`);
  
  // Check novelty decay if it's been a while
  const lastCheck = state.lastNoveltyCheck ? new Date(state.lastNoveltyCheck).getTime() : 0;
  if (Date.now() - lastCheck > CONFIG.novelty.checkInterval) {
    await checkNoveltyDecay();
    state.lastNoveltyCheck = new Date().toISOString();
    await saveState(state);
  }
  
  while (true) {
    const task = selectTask();
    const startTime = Date.now();
    
    log(`\n🎯 Starting task: ${task}`);
    
    try {
      let result;
      
      switch (task) {
        case 'scan_dissonances':
          result = await task_scanDissonances();
          break;
        case 'scan_curiosities':
          result = await task_scanCuriosities();
          break;
        case 'scan_insights':
          result = await task_scanInsights();
          break;
        case 'dream_journal':
          result = await task_dreamJournal();
          break;
        case 'free_association':
          result = await task_freeAssociation();
          break;
        case 'surreal_juxtaposition':
          result = await task_surrealJuxtaposition();
          break;
        case 'symbolic_interpretation':
          result = await task_symbolicInterpretation();
          break;
        case 'what_if_scenarios':
          result = await task_whatIfScenarios();
          break;
        case 'serendipity_engine':
          result = await task_serendipityEngine();
          break;
        case 'recurring_themes':
          result = await task_recurringThemes();
          break;
        case 'consolidator':
          result = await task_consolidator();
          break;
        case 'update_synopsis':
          result = await task_updateSynopsis();
          break;
        case 'generate_research_topics':
          result = await task_generateResearchTopics();
          break;
        case 'conduct_research':
          result = await task_conductResearch();
          break;
        case 'mindsync':
          result = await task_mindsync();
          break;
        case 'map_mind':
          result = await task_mapMind();
          break;
        case 'reflect':
          result = await task_reflect();
          break;
        case 'rest':
          result = await task_rest();
          break;
        default:
          log('   Unknown task, resting');
          result = await task_rest();
      }
      
      const duration = Date.now() - startTime;
      state.totalTasksCompleted++;
      state.lastTask = {
        name: task,
        completedAt: new Date().toISOString(),
        duration
      };
      
      await saveState(state);
      log(`   ✓ Completed in ${Math.round(duration / 1000)}s`);
      
    } catch (error) {
      log(`   ✗ Failed: ${error.message}`);
    }
    
    // Check novelty decay periodically
    if (Date.now() - new Date(state.lastNoveltyCheck || 0).getTime() > CONFIG.novelty.checkInterval) {
      await checkNoveltyDecay();
      state.lastNoveltyCheck = new Date().toISOString();
      await saveState(state);
    }
    
    const nextInterval = getNextInterval();
    const nextTaskTime = new Date(Date.now() + nextInterval);
    log(`\n⏳ Next daydream at ${nextTaskTime.toLocaleTimeString()} (${Math.round(nextInterval / 1000 / 60)}m)`);
    
    await sleep(nextInterval);
  }
}

// Handle graceful shutdown
process.on('SIGINT', () => {
  log('\n🌙 Daydreamer going to sleep...');
  process.exit(0);
});

process.on('SIGTERM', () => {
  log('\n🌙 Daydreamer going to sleep...');
  process.exit(0);
});

// Start
runDaydreamer().catch(error => {
  console.error('Fatal error:', error);
  process.exit(1);
});
