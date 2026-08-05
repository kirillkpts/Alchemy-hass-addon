import { createServer } from 'node:http';
import { promises as fs } from 'node:fs';
import { basename, extname, join, normalize } from 'node:path';

const port = Number(process.env.PORT || 4200);
const publicDir = process.env.PUBLIC_DIR || '/usr/share/nginx/html';
const dataDir = process.env.DATA_DIR || '/data';
const barPath = join(dataDir, 'bar.json');
const bottlesPath = join(dataDir, 'bottles.json');
const customCocktailsPath = join(dataDir, 'cocktails.json');
const favoritesPath = join(dataDir, 'favorites.json');
const optionsPath = join(dataDir, 'options.json');
const imageDir = join(dataDir, 'cocktail-images');
const writeQueues = new Map();

const mimeTypes = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ttf': 'font/ttf',
  '.webp': 'image/webp',
};

function send(res, status, body, contentType = 'text/plain; charset=utf-8', cacheControl) {
  res.writeHead(status, {
    'Content-Type': contentType,
    'Cache-Control': cacheControl || (status === 200 ? 'no-store' : 'no-cache'),
  });
  res.end(body);
}

function sendJson(res, status, payload) {
  send(res, status, JSON.stringify(payload), 'application/json; charset=utf-8');
}

function getStaticCacheControl(filePath) {
  const name = basename(filePath).toLowerCase();
  const ext = extname(filePath).toLowerCase();

  if (name === 'index.html' || name === 'ngsw.json' || name === 'ngsw-worker.js') {
    return 'no-cache';
  }

  if (['.css', '.js', '.ttf', '.ico', '.png', '.jpg', '.jpeg', '.svg', '.webp'].includes(ext)) {
    return 'public, max-age=31536000, immutable';
  }

  return 'no-cache';
}

async function readJsonBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const raw = Buffer.concat(chunks).toString('utf8');
  if (!raw) return {};
  return JSON.parse(raw);
}

async function withWriteLock(filePath, operation) {
  const previous = writeQueues.get(filePath) || Promise.resolve();
  let release;
  const current = new Promise(resolve => { release = resolve; });
  writeQueues.set(filePath, current);

  await previous;
  try {
    return await operation();
  } finally {
    release();
    if (writeQueues.get(filePath) === current) writeQueues.delete(filePath);
  }
}

export async function writeJsonAtomic(filePath, payload) {
  const temporaryPath = `${filePath}.tmp-${process.pid}-${Date.now()}`;
  const content = JSON.stringify(payload, null, 2);

  try {
    await fs.writeFile(temporaryPath, content, 'utf8');
    await fs.rename(temporaryPath, filePath);
  } finally {
    await fs.rm(temporaryPath, { force: true }).catch(() => undefined);
  }
}

async function readOptions() {
  try {
    return JSON.parse(await fs.readFile(optionsPath, 'utf8'));
  } catch {
    return {};
  }
}

async function getOpenAiConfig() {
  const options = await readOptions();
  return {
    apiKey: normalizeOpenAiApiKey(process.env.OPENAI_API_KEY || process.env.ALCHEMY_OPENAI_API_KEY || options.openai_api_key || ''),
    model: process.env.OPENAI_MODEL || process.env.ALCHEMY_OPENAI_MODEL || options.openai_model || 'gpt-4.1-mini',
  };
}

function normalizeOpenAiApiKey(value) {
  const key = String(value || '')
    .trim()
    .replace(/^["']|["']$/g, '')
    .replace(/\s+/g, '');

  if (!key) return '';

  if (!/^[\x21-\x7e]+$/.test(key)) {
    throw new Error('OpenAI API key contains invalid characters. Paste only the raw key, without comments or extra text.');
  }

  return key;
}

function createSlug(input) {
  const translit = input
    .toLowerCase()
    .replace(/[а]/g, 'a').replace(/[б]/g, 'b').replace(/[в]/g, 'v').replace(/[г]/g, 'g')
    .replace(/[д]/g, 'd').replace(/[еёэ]/g, 'e').replace(/[ж]/g, 'zh').replace(/[з]/g, 'z')
    .replace(/[и]/g, 'i').replace(/[й]/g, 'y').replace(/[к]/g, 'k').replace(/[л]/g, 'l')
    .replace(/[м]/g, 'm').replace(/[н]/g, 'n').replace(/[о]/g, 'o').replace(/[п]/g, 'p')
    .replace(/[р]/g, 'r').replace(/[с]/g, 's').replace(/[т]/g, 't').replace(/[у]/g, 'u')
    .replace(/[ф]/g, 'f').replace(/[х]/g, 'h').replace(/[ц]/g, 'ts').replace(/[ч]/g, 'ch')
    .replace(/[шщ]/g, 'sh').replace(/[ы]/g, 'y').replace(/[ю]/g, 'yu').replace(/[я]/g, 'ya')
    .replace(/[ьъ]/g, '');

  return translit
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 72) || `cocktail-${Date.now()}`;
}

function normalizeIngredient(item) {
  if (typeof item === 'string') {
    const match = item.trim().match(/^(\d+(?:[.,]\d+)?)\s*([^\s\d]+)?\s+(.+)$/);
    return {
      name: match ? match[3].trim() : item.trim(),
      amount: match ? Number(match[1].replace(',', '.')) : 0,
      unit: match?.[2] || '',
    };
  }

  if (!item || typeof item !== 'object') return undefined;

  const name = typeof item.name === 'string' ? item.name.trim() : '';
  if (!name) return undefined;

  return {
    name,
    amount: Number.isFinite(Number(item.amount)) ? Number(item.amount) : 0,
    unit: typeof item.unit === 'string' ? item.unit.trim() : '',
  };
}

function normalizeCocktail(raw) {
  const title = typeof raw?.title === 'string' ? raw.title.trim() : '';
  if (!title) throw new Error('Cocktail title is required');

  const rawIngredients = Array.isArray(raw.ingredients) ? raw.ingredients : [];
  const ingredients = rawIngredients.map(normalizeIngredient).filter(Boolean);
  const declaredIncomplete = Number(raw.incompleteIngredients);
  const incompleteIngredients = Math.max(
    Number.isFinite(declaredIncomplete) ? declaredIncomplete : 0,
    rawIngredients.length - ingredients.length,
  );

  const steps = Array.isArray(raw.steps)
    ? raw.steps.filter(item => typeof item === 'string').map(item => item.trim()).filter(Boolean)
    : [];

  return {
    id: typeof raw.id === 'string' && raw.id.trim() ? createSlug(raw.id) : createSlug(title),
    title,
    description: typeof raw.description === 'string' ? raw.description.trim() : '',
    base: typeof raw.base === 'string' ? raw.base.trim() : '',
    ingredients,
    garnish: typeof raw.garnish === 'string' ? raw.garnish.trim() : '',
    steps,
    img: typeof raw.img === 'string' ? raw.img.trim() : '',
    glass: typeof raw.glass === 'string' ? raw.glass.trim() : '',
    incompleteIngredients: incompleteIngredients || undefined,
    source: typeof raw.source === 'string' ? raw.source.trim() : undefined,
  };
}

async function readCustomCocktails() {
  try {
    const payload = JSON.parse(await fs.readFile(customCocktailsPath, 'utf8'));
    return Array.isArray(payload.cocktails) ? payload.cocktails.map(normalizeCocktail) : [];
  } catch {
    return [];
  }
}

async function writeCustomCocktails(cocktails) {
  await fs.mkdir(dataDir, { recursive: true });
  await writeJsonAtomic(customCocktailsPath, {
    cocktails,
    updatedAt: new Date().toISOString(),
  });
}

function normalizeFavoriteIds(value) {
  return Array.isArray(value)
    ? [...new Set(value
      .filter(item => typeof item === 'string')
      .map(item => item.trim())
      .filter(Boolean))].sort()
    : [];
}

async function readFavorites() {
  try {
    const payload = JSON.parse(await fs.readFile(favoritesPath, 'utf8'));
    return normalizeFavoriteIds(payload.favorites);
  } catch {
    return [];
  }
}

async function writeFavorites(favorites) {
  await fs.mkdir(dataDir, { recursive: true });
  await writeJsonAtomic(favoritesPath, {
    favorites,
    updatedAt: new Date().toISOString(),
  });
}

async function readBundledCocktails() {
  try {
    const payload = JSON.parse(await fs.readFile(join(publicDir, 'data', 'cocktails.json'), 'utf8'));
    return Array.isArray(payload) ? payload.map(normalizeCocktail) : [];
  } catch {
    return [];
  }
}

async function callOpenAiJson(prompt, schema) {
  const { apiKey, model } = await getOpenAiConfig();
  if (!apiKey) throw new Error('OpenAI API key is not configured');

  const response = await fetch('https://api.openai.com/v1/responses', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model,
      input: prompt,
      text: {
        format: {
          type: 'json_schema',
          name: schema.name,
          strict: true,
          schema: schema.schema,
        },
      },
    }),
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(payload?.error?.message || `OpenAI request failed: ${response.status}`);
  }

  const text = payload.output_text
    || payload.output?.flatMap(item => item.content || []).find(item => item.type === 'output_text')?.text;

  if (!text) throw new Error('OpenAI returned an empty response');
  return JSON.parse(text);
}

function fallbackDescription(cocktail) {
  const base = cocktail.base || cocktail.ingredients[0]?.name || 'основа';
  const glass = cocktail.glass ? ` в бокале ${cocktail.glass}` : '';
  return `${cocktail.title} — коктейль на базе ${base}${glass}. В рецепте сочетаются ${cocktail.ingredients.slice(0, 4).map(item => item.name).join(', ') || 'сбалансированные ингредиенты'}, поэтому вкус получается собранным, выразительным и удобным для домашнего бара.`;
}

async function generateDescription(cocktail) {
  try {
    const result = await callOpenAiJson(
      `Напиши красивое описание коктейля на русском языке, 3-4 предложения, без списков.\n\n${JSON.stringify(cocktail, null, 2)}`,
      {
        name: 'cocktail_description',
        schema: {
          type: 'object',
          additionalProperties: false,
          properties: { description: { type: 'string' } },
          required: ['description'],
        },
      },
    );
    return String(result.description || '').trim() || fallbackDescription(cocktail);
  } catch {
    return fallbackDescription(cocktail);
  }
}

function stripHtml(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, '\n')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

function decodeHtmlEntities(value) {
  return String(value || '')
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .replace(/&#x([a-f0-9]+);/gi, (_, code) => String.fromCharCode(parseInt(code, 16)))
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&laquo;/g, '«')
    .replace(/&raquo;/g, '»')
    .replace(/&mdash;/g, '—')
    .replace(/&ndash;/g, '–')
    .replace(/&hellip;/g, '...')
    .trim();
}

function cleanText(value) {
  return decodeHtmlEntities(String(value || '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' '))
    .trim();
}

function normalizeFetchUrl(value) {
  try {
    return new URL(String(value || '').trim()).href;
  } catch {
    throw new Error('Invalid source URL');
  }
}

async function readResponseText(response) {
  const buffer = Buffer.from(await response.arrayBuffer());
  const header = response.headers.get('content-type') || '';
  const asciiHead = buffer.toString('latin1', 0, Math.min(buffer.length, 4000));
  const charset = /charset\s*=\s*["']?([\w-]+)/i.exec(header)?.[1]
    || /charset\s*=\s*["']?([\w-]+)/i.exec(asciiHead)?.[1]
    || 'utf-8';

  try {
    return new TextDecoder(charset.toLowerCase()).decode(buffer);
  } catch {
    return new TextDecoder('utf-8').decode(buffer);
  }
}

function getTagAttribute(tag, attribute) {
  const match = tag.match(new RegExp(`${attribute}\\s*=\\s*["']([^"']+)["']`, 'i'));
  return match?.[1]?.trim();
}

function findMetaImageUrl(html, sourceUrl) {
  const metaTags = html.match(/<meta\b[^>]*>/gi) || [];
  const imageKeys = new Set(['og:image', 'og:image:url', 'twitter:image', 'twitter:image:src']);

  for (const tag of metaTags) {
    const key = getTagAttribute(tag, 'property') || getTagAttribute(tag, 'name') || getTagAttribute(tag, 'itemprop');
    const content = getTagAttribute(tag, 'content');
    if (key && content && imageKeys.has(key.toLowerCase())) {
      return new URL(content, sourceUrl).href;
    }
  }

  const linkTags = html.match(/<link\b[^>]*>/gi) || [];
  for (const tag of linkTags) {
    const rel = getTagAttribute(tag, 'rel')?.toLowerCase();
    const href = getTagAttribute(tag, 'href');
    if (href && (rel === 'image_src' || rel === 'preload')) {
      const as = getTagAttribute(tag, 'as')?.toLowerCase();
      if (rel === 'image_src' || as === 'image') return new URL(href, sourceUrl).href;
    }
  }

  return undefined;
}

function findJsonLdImageUrl(html, sourceUrl) {
  const scripts = html.match(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>[\s\S]*?<\/script>/gi) || [];

  for (const script of scripts) {
    const raw = script.replace(/^<script\b[^>]*>/i, '').replace(/<\/script>$/i, '').trim();
    try {
      const payload = JSON.parse(raw);
      const queue = Array.isArray(payload) ? [...payload] : [payload];
      for (const item of queue) {
        if (!item || typeof item !== 'object') continue;
        if (Array.isArray(item['@graph'])) queue.push(...item['@graph']);

        const image = item.image;
        const imageUrl = typeof image === 'string'
          ? image
          : Array.isArray(image) && typeof image[0] === 'string'
            ? image[0]
            : image && typeof image === 'object' && typeof image.url === 'string'
              ? image.url
              : undefined;

        if (imageUrl) return new URL(imageUrl, sourceUrl).href;
      }
    } catch {}
  }

  return undefined;
}

function getJsonLdObjects(html) {
  const scripts = html.match(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>[\s\S]*?<\/script>/gi) || [];
  const objects = [];

  for (const script of scripts) {
    const raw = script.replace(/^<script\b[^>]*>/i, '').replace(/<\/script>$/i, '').trim();
    try {
      const payload = JSON.parse(raw);
      const queue = Array.isArray(payload) ? [...payload] : [payload];

      while (queue.length) {
        const item = queue.shift();
        if (!item || typeof item !== 'object') continue;
        objects.push(item);
        if (Array.isArray(item['@graph'])) queue.push(...item['@graph']);
      }
    } catch {}
  }

  return objects;
}

function getJsonLdRecipes(html) {
  return getJsonLdObjects(html).filter(item => {
    const type = item['@type'];
    return type === 'Recipe' || (Array.isArray(type) && type.includes('Recipe'));
  });
}

function normalizeInstructionList(instructions) {
  if (!instructions) return [];
  const list = Array.isArray(instructions) ? instructions : [instructions];
  return list.map(item => {
    if (typeof item === 'string') return cleanText(item);
    if (item && typeof item === 'object') {
      if (typeof item.text === 'string') return cleanText(item.text);
      if (typeof item.name === 'string') return cleanText(item.name);
      if (Array.isArray(item.itemListElement)) return normalizeInstructionList(item.itemListElement).join(' ');
    }
    return '';
  }).filter(Boolean);
}

function parseIngredientText(value) {
  const text = cleanText(value);
  if (!text) return undefined;

  const amountMatch = text.match(/(\d+(?:[.,]\d+)?)\s*(мл|ml|г|гр|g|шт|дэш|dash|барн(?:ая|ые)?\s*ложк[аи]?|ч\.?\s*л\.?|ст\.?\s*л\.?)(?=$|[\s,.;:)\]])/i);
  if (!amountMatch) return { name: text, amount: 0, unit: '' };

  const amount = Number(amountMatch[1].replace(',', '.'));
  const unit = amountMatch[2].replace(/\s+/g, ' ').trim();
  const name = text
    .replace(amountMatch[0], ' ')
    .replace(/^[—–:,\s]+|[—–:,\s]+$/g, '')
    .trim();

  return { name: name || text, amount, unit };
}

function recipeFromJsonLd(recipe, source) {
  const ingredients = Array.isArray(recipe.recipeIngredient)
    ? recipe.recipeIngredient.map(parseIngredientText).filter(Boolean)
    : [];
  const steps = normalizeInstructionList(recipe.recipeInstructions);

  return normalizeCocktail({
    title: cleanText(recipe.name || ''),
    description: cleanText(recipe.description || ''),
    base: '',
    ingredients,
    garnish: '',
    steps,
    img: '',
    glass: '',
    source,
  });
}

function findFirstImageUrl(html, sourceUrl) {
  const imgTags = html.match(/<img\b[^>]*>/gi) || [];
  const ignored = /(avatar|logo|icon|sprite|placeholder|tracking|pixel)/i;

  for (const tag of imgTags) {
    const src = getTagAttribute(tag, 'src') || getTagAttribute(tag, 'data-src') || getTagAttribute(tag, 'data-original');
    if (!src || ignored.test(src)) continue;
    try {
      return new URL(src, sourceUrl).href;
    } catch {}
  }

  return undefined;
}

async function extractImageFromUrl(sourceUrl) {
  try {
    const normalizedUrl = normalizeFetchUrl(sourceUrl);
    const response = await fetch(normalizedUrl, {
      headers: { 'User-Agent': 'Alchemy cocktail importer/1.0' },
    });
    if (!response.ok) return undefined;

    const html = await readResponseText(response);

    const candidates = [
      findMetaImageUrl(html, normalizedUrl),
      findJsonLdImageUrl(html, normalizedUrl),
      findFirstImageUrl(html, normalizedUrl),
    ].filter(Boolean);

    for (const imageUrl of candidates) {
      const imageDataUrl = await downloadImageAsDataUrl(imageUrl);
      if (imageDataUrl) return imageDataUrl;
    }

    return undefined;
  } catch {
    return undefined;
  }
}

async function downloadImageAsDataUrl(imageUrl) {
  try {
    const response = await fetch(normalizeFetchUrl(imageUrl), {
      headers: { 'User-Agent': 'Alchemy cocktail importer/1.0' },
    });
    if (!response.ok) return undefined;

    const buffer = await response.arrayBuffer();
    const contentType = response.headers.get('content-type') || 'image/jpeg';
    if (!contentType.startsWith('image/')) return undefined;

    const base64 = Buffer.from(buffer).toString('base64');
    return `data:${contentType};base64,${base64}`;
  } catch {
    return undefined;
  }
}

async function readSourceText(body) {
  if (typeof body.text === 'string' && body.text.trim()) return body.text.trim();

  if (typeof body.url === 'string' && body.url.trim()) {
    const sourceUrl = normalizeFetchUrl(body.url);
    const response = await fetch(sourceUrl, {
      headers: { 'User-Agent': 'Alchemy cocktail importer/1.0' },
    });
    if (!response.ok) throw new Error(`Source page load failed: ${response.status}`);
    return stripHtml(await readResponseText(response)).slice(0, 18000);
  }

  return '';
}

async function readImportSource(body) {
  if (typeof body.text === 'string' && body.text.trim()) {
    return { text: body.text.trim(), html: '', source: typeof body.url === 'string' ? body.url.trim() : undefined };
  }

  if (typeof body.url === 'string' && body.url.trim()) {
    const source = normalizeFetchUrl(body.url);
    const response = await fetch(source, {
      headers: { 'User-Agent': 'Alchemy cocktail importer/1.0' },
    });
    if (!response.ok) throw new Error(`Source page load failed: ${response.status}`);

    const html = await readResponseText(response);
    return { text: stripHtml(html).slice(0, 18000), html, source };
  }

  return { text: '', html: '', source: undefined };
}

function parseManualCocktail(text, source) {
  const lines = text.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  const sections = { ingredients: [], steps: [] };
  let section = '';
  let title = '';
  let base = '';
  let glass = '';
  let garnish = '';
  let description = '';

  for (const line of lines) {
    const lower = line.toLowerCase();
    if (!title && !/^(ингредиенты|ingredients|приготовление|инструкция|method|steps|glass|бокал|основа|base)/i.test(line)) {
      title = line.replace(/^#+\s*/, '');
      continue;
    }

    if (lower.startsWith('ингредиенты') || lower.startsWith('ingredients')) {
      section = 'ingredients';
      continue;
    }
    if (
      lower.startsWith('приготовление') ||
      lower.startsWith('инструкция') ||
      lower.startsWith('method') ||
      lower.startsWith('steps') ||
      lower.startsWith('instructions')
    ) {
      section = 'steps';
      continue;
    }

    const keyValue = line.match(/^([^:]+):\s*(.+)$/);
    if (keyValue) {
      const key = keyValue[1].toLowerCase();
      const value = keyValue[2].trim();
      if (key.includes('бокал') || key.includes('glass')) { glass = value; continue; }
      if (key.includes('основа') || key.includes('base')) { base = value; continue; }
      if (key.includes('украш') || key.includes('garnish')) { garnish = value; continue; }
      if (key.includes('опис') || key.includes('description')) { description = value; continue; }
    }

    if (section === 'ingredients') {
      sections.ingredients.push(line.replace(/^[-*•]\s+/, '').replace(/^\d+[.)]\s+/, ''));
    } else if (section === 'steps') {
      sections.steps.push(line.replace(/^[-*•\d.)\s]+/, ''));
    }
  }

  return normalizeCocktail({
    title: title || 'Новый коктейль',
    description,
    base,
    ingredients: sections.ingredients.map(normalizeIngredient).filter(Boolean),
    garnish,
    steps: sections.steps,
    img: '',
    glass,
    source,
  });
}

function parseInshakerCocktail(html, source) {
  const tableBlock = /<div class=["']ingredient-tables["'][^>]*>([\s\S]*?)<\/div><div class=["']common-content-tabs/i.exec(html)?.[1]
    || /<div class=["']ingredient-tables["'][^>]*>([\s\S]*?)<\/div>/i.exec(html)?.[1]
    || '';

  const firstTable = /<table\b[^>]*>([\s\S]*?)<\/table>/i.exec(tableBlock)?.[1] || '';
  const rowMatches = [...firstTable.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)];
  const ingredients = rowMatches.map(match => {
    const row = match[1];
    if (!/class=["']name["']/i.test(row) || !/class=["']amount["']/i.test(row)) return undefined;

    const nameCell = (/<td\b[^>]*class=["']name["'][^>]*>([\s\S]*?)<\/td>/i.exec(row)?.[1] || '')
      .replace(/<i\b[^>]*>[\s\S]*?<\/i>/gi, '');
    const name = cleanText(nameCell)
      .replace(/\s{2,}/g, ' ')
      .trim();
    const amount = Number(cleanText(/<td\b[^>]*class=["']amount["'][^>]*>([\s\S]*?)<\/td>/i.exec(row)?.[1] || '').replace(',', '.')) || 0;
    const unit = cleanText(/<td\b[^>]*class=["']unit["'][^>]*>([\s\S]*?)<\/td>/i.exec(row)?.[1] || '');

    return name ? { name, amount, unit } : undefined;
  }).filter(Boolean);

  const recipe = getJsonLdRecipes(html)[0];
  const fromJson = recipe ? recipeFromJsonLd(recipe, source) : undefined;
  const toolsTable = rowMatches.length ? tableBlock.slice(tableBlock.indexOf(rowMatches[rowMatches.length - 1][0]) + rowMatches[rowMatches.length - 1][0].length) : '';
  const glass = cleanText(/<td\b[^>]*class=["']name["'][^>]*>\s*<a[^>]*>\s*([^<]*?(?:рокс|бокал|купе|хайбол|коллинз|шот)[^<]*?)\s*<\/a>/i.exec(toolsTable)?.[1] || '')
    || (/рокс/i.test(fromJson?.steps.join(' ') || '') ? 'рокс' : '');

  return normalizeCocktail({
    ...(fromJson || {}),
    ingredients: ingredients.length ? ingredients : fromJson?.ingredients || [],
    base: ingredients[0]?.name || fromJson?.base || '',
    glass: glass || fromJson?.glass || '',
    source,
  });
}

function parseSwnCocktail(html, source) {
  const title = cleanText(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i.exec(html)?.[1]
    || /<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1]
    || '').replace(/^Коктейль\s+/i, '').replace(/\s+-\s+.*$/, '');

  const description = cleanText(/<div\b[^>]*itemprop=["']description["'][^>]*>([\s\S]*?)<\/div>/i.exec(html)?.[1] || '');
  const ingredientMatches = [...html.matchAll(/<li\b[^>]*class=["'][^"']*sostav_item[^"']*["'][^>]*>([\s\S]*?)<\/li>/gi)];
  const ingredients = ingredientMatches.map(match => {
    const parsed = parseIngredientText(cleanText(match[1]));
    return parsed?.name ? parsed : undefined;
  }).filter(Boolean);

  const instructionsBlock = /itemprop=["']recipeInstructions["'][^>]*>([\s\S]*?)<\/div>/i.exec(html)?.[1] || '';
  const steps = [...instructionsBlock.matchAll(/<p\b[^>]*>([\s\S]*?)(?=<h3|<\/div>|$)/gi)]
    .map(match => cleanText(match[1]))
    .filter(Boolean);

  const accessoriesBlock = /<div\b[^>]*id=["']acsessuars["'][^>]*>([\s\S]*?)<\/div>\s*<\/div>/i.exec(html)?.[1] || '';
  const glass = cleanText(/<li>\s*Бокал\s+([\s\S]*?)(?:<div|<\/li>)/i.exec(accessoriesBlock)?.[1] || '')
    || /бокал\s+([а-яёa-z-]+)/i.exec(steps.join(' '))?.[1]
    || '';

  return normalizeCocktail({
    title: title || 'Новый коктейль',
    description,
    base: ingredients[0]?.name?.replace(/\s*\(.+\)\s*$/, '') || '',
    ingredients,
    garnish: '',
    steps,
    img: '',
    glass,
    source,
  });
}

function parseRussianFoodCocktail(html, source) {
  const title = cleanText(/<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1] || '')
    .replace(/^Рецепт:\s*/i, '')
    .replace(/\s+на RussianFood\.com$/i, '');

  const description = decodeHtmlEntities(/<meta\b[^>]*name=["']description["'][^>]*content=["']([^"']+)["']/i.exec(html)?.[1] || '')
    .replace(/^Рецепт\s+[^,]+,\s*/i, '')
    .trim();

  const ingredientsBlock = /<table\b[^>]*class=["']ingr["'][^>]*>([\s\S]*?)<\/table>/i.exec(html)?.[1] || '';
  const ingredientMatches = [...ingredientsBlock.matchAll(/<span\b[^>]*>([\s\S]*?)<\/span>/gi)];
  const ingredients = ingredientMatches.map(match => {
    const text = cleanText(match[1]);
    if (!text || /^продукты$/i.test(text)) return undefined;
    const explicit = text.match(/^(.+?)\s*[–—-]\s*(\d+(?:[.,]\d+)?)\s*(мл|г|гр|шт|ст\.?\s*л\.?|ч\.?\s*л\.?)(?:\s|\(|$)/i);
    if (explicit) {
      return {
        name: cleanText(explicit[1]),
        amount: Number(explicit[2].replace(',', '.')) || 0,
        unit: explicit[3].replace(/\s+/g, ' ').trim(),
      };
    }

    const parsed = parseIngredientText(text);
    if (!parsed) return undefined;
    return {
      ...parsed,
      name: parsed.name.replace(/\([^)]*\)/g, '').replace(/[–—-]\s*$/, '').trim(),
    };
  }).filter(item => item?.name);

  const howBlock = /<div\b[^>]*id=["']how["'][^>]*>([\s\S]*?)<\/div>/i.exec(html)?.[1] || '';
  const steps = [...howBlock.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)].map(match => cleanText(match[1])).filter(Boolean);

  return normalizeCocktail({
    title: title || 'Новый коктейль',
    description,
    base: ingredients[0]?.name || '',
    ingredients,
    garnish: '',
    steps,
    img: '',
    glass: /хайбол/i.test(steps.join(' ')) ? 'хайбол' : '',
    source,
  });
}

function parseHtmlCocktail(html, source) {
  if (!html || !source) return undefined;
  const host = new URL(source).hostname.toLowerCase();

  if (host.includes('russianfood.com') && /\/recipes\/bytype\//i.test(new URL(source).pathname)) {
    throw new Error('RussianFood: это страница каталога, а не один рецепт. Откройте конкретный рецепт коктейля и импортируйте его ссылку.');
  }

  if (host.includes('russianfood.com')) return parseRussianFoodCocktail(html, source);
  if (host.includes('inshaker.com')) return parseInshakerCocktail(html, source);
  if (host.includes('swn.ru')) return parseSwnCocktail(html, source);

  const recipe = getJsonLdRecipes(html).find(item => item.recipeInstructions || item.recipeIngredient);
  if (recipe) {
    const parsed = recipeFromJsonLd(recipe, source);
    if (parsed.ingredients.length || parsed.steps.length) return parsed;
  }

  return undefined;
}

async function saveImageFromDataUrl(dataUrl, fileName = 'cocktail') {
  const match = /^data:(image\/(?:png|jpeg|webp));base64,(.+)$/i.exec(dataUrl || '');
  if (!match) throw new Error('Invalid image payload');

  const ext = match[1].includes('png') ? 'png' : match[1].includes('webp') ? 'webp' : 'jpg';
  const safeName = `${createSlug(fileName)}-${Date.now()}.${ext}`;
  await fs.mkdir(imageDir, { recursive: true });
  await fs.writeFile(join(imageDir, safeName), Buffer.from(match[2], 'base64'));
  return `api/images/${safeName}`;
}

async function handleCocktailsApi(req, res, cocktailId) {
  await fs.mkdir(dataDir, { recursive: true });

  if (req.method === 'GET') {
    const bundled = await readBundledCocktails();
    const custom = await readCustomCocktails();
    const byId = new Map(bundled.map(item => [item.id, item]));
    for (const cocktail of custom) byId.set(cocktail.id, cocktail);
    sendJson(res, 200, { cocktails: [...byId.values()] });
    return;
  }

  if (req.method === 'PUT') {
    try {
      const requestedId = createSlug(cocktailId || '');
      if (!requestedId) throw new Error('Cocktail id is required');

      const body = await readJsonBody(req);
      const cocktail = normalizeCocktail({ ...(body.cocktail || body), id: requestedId });
      const existing = [
        ...(await readBundledCocktails()),
        ...(await readCustomCocktails()),
      ].find(item => item.id === requestedId);

      if (typeof body.imageDataUrl === 'string' && body.imageDataUrl) {
        cocktail.img = await saveImageFromDataUrl(body.imageDataUrl, cocktail.title);
      } else if (!cocktail.img && existing?.img) {
        cocktail.img = existing.img;
      }

      if (!cocktail.description) {
        cocktail.description = await generateDescription(cocktail);
      }

      await withWriteLock(customCocktailsPath, async () => {
        const custom = await readCustomCocktails();
        const next = [
          ...custom.filter(item => item.id !== requestedId),
          cocktail,
        ].sort((a, b) => a.title.localeCompare(b.title, 'ru'));

        await writeCustomCocktails(next);
      });
      sendJson(res, 200, { cocktail });
    } catch (error) {
      sendJson(res, 400, { error: error.message || 'Invalid cocktail payload' });
    }
    return;
  }

  if (req.method === 'POST') {
    try {
      const body = await readJsonBody(req);
      const cocktail = normalizeCocktail(body.cocktail || body);
      if (typeof body.imageDataUrl === 'string' && body.imageDataUrl) {
        cocktail.img = await saveImageFromDataUrl(body.imageDataUrl, cocktail.title);
      }
      if (!cocktail.description) {
        cocktail.description = await generateDescription(cocktail);
      }

      await withWriteLock(customCocktailsPath, async () => {
        const custom = await readCustomCocktails();
        const ids = new Set([...(await readBundledCocktails()).map(item => item.id), ...custom.map(item => item.id)]);
        const baseId = cocktail.id;
        let suffix = 2;
        while (ids.has(cocktail.id)) cocktail.id = `${baseId}-${suffix++}`;

        const next = [...custom, cocktail].sort((a, b) => a.title.localeCompare(b.title, 'ru'));
        await writeCustomCocktails(next);
      });
      sendJson(res, 200, { cocktail });
    } catch (error) {
      sendJson(res, 400, { error: error.message || 'Invalid cocktail payload' });
    }
    return;
  }

  sendJson(res, 405, { error: 'Method not allowed' });
}

async function handleImportApi(req, res, useAi) {
  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Method not allowed' });
    return;
  }

  try {
    const body = await readJsonBody(req);
    const sourceData = await readImportSource(body);
    const { text, html, source } = sourceData;
    if (!text) throw new Error('Import source is empty');

    const cocktail = useAi
      ? normalizeCocktail(await callOpenAiJson(
        `Разбери рецепт коктейля в строгий JSON. Пиши поля на русском, если исходник не на русском. source сохраняй как переданную ссылку.\nsource: ${source || ''}\n\n${text}`,
        {
          name: 'cocktail_import',
          schema: {
            type: 'object',
            additionalProperties: false,
            properties: {
              title: { type: 'string' },
              description: { type: 'string' },
              base: { type: 'string' },
              ingredients: {
                type: 'array',
                items: {
                  type: 'object',
                  additionalProperties: false,
                  properties: {
                    name: { type: 'string' },
                    amount: { type: 'number' },
                    unit: { type: 'string' },
                  },
                  required: ['name', 'amount', 'unit'],
                },
              },
              garnish: { type: 'string' },
              steps: { type: 'array', items: { type: 'string' } },
              img: { type: 'string' },
              glass: { type: 'string' },
              source: { type: 'string' },
            },
            required: ['title', 'description', 'base', 'ingredients', 'garnish', 'steps', 'img', 'glass', 'source'],
          },
        },
      ))
      : (parseHtmlCocktail(html, source) || parseManualCocktail(text, source));

    if (source && !cocktail.source) cocktail.source = source;

    // Try to extract image from source URL
    let imageDataUrl;
    if (source) {
      imageDataUrl = await extractImageFromUrl(source);
    }

    sendJson(res, 200, { cocktail, imageDataUrl });
  } catch (error) {
    sendJson(res, 400, { error: error.message || 'Import failed' });
  }
}

async function handleImageApi(req, res, url) {
  if (req.method !== 'GET') {
    sendJson(res, 405, { error: 'Method not allowed' });
    return;
  }

  const name = basename(decodeURIComponent(url.pathname.split('/api/images/')[1] || ''));
  if (!name) {
    sendJson(res, 404, { error: 'Image not found' });
    return;
  }

  try {
    const filePath = join(imageDir, name);
    const file = await fs.readFile(filePath);
    send(
      res,
      200,
      file,
      mimeTypes[extname(filePath).toLowerCase()] || 'application/octet-stream',
      'no-cache',
    );
  } catch {
    sendJson(res, 404, { error: 'Image not found' });
  }
}

async function handleBarApi(req, res) {
  await fs.mkdir(dataDir, { recursive: true });

  if (req.method === 'GET') {
    try {
      const content = await fs.readFile(barPath, 'utf8');
      sendJson(res, 200, JSON.parse(content));
    } catch {
      sendJson(res, 200, { ingredients: [] });
    }
    return;
  }

  if (req.method === 'PUT') {
    try {
      const body = await readJsonBody(req);
      const ingredients = Array.isArray(body.ingredients)
        ? [...new Set(body.ingredients.filter(item => typeof item === 'string'))].sort()
        : [];

      const payload = {
        ingredients,
        updatedAt: new Date().toISOString(),
      };

      await withWriteLock(barPath, () => writeJsonAtomic(barPath, payload));
      sendJson(res, 200, payload);
    } catch {
      sendJson(res, 400, { error: 'Invalid bar inventory payload' });
    }
    return;
  }

  sendJson(res, 405, { error: 'Method not allowed' });
}

async function handleFavoritesApi(req, res) {
  await fs.mkdir(dataDir, { recursive: true });

  if (req.method === 'GET') {
    sendJson(res, 200, { favorites: await readFavorites() });
    return;
  }

  if (req.method === 'PUT') {
    try {
      const body = await readJsonBody(req);
      const favorites = normalizeFavoriteIds(body.favorites);
      const payload = { favorites, updatedAt: new Date().toISOString() };
      await withWriteLock(favoritesPath, () => writeFavorites(favorites));
      sendJson(res, 200, payload);
    } catch {
      sendJson(res, 400, { error: 'Invalid favorites payload' });
    }
    return;
  }

  sendJson(res, 405, { error: 'Method not allowed' });
}

async function handleBottlesApi(req, res) {
  await fs.mkdir(dataDir, { recursive: true });

  if (req.method === 'GET') {
    try {
      const content = await fs.readFile(bottlesPath, 'utf8');
      sendJson(res, 200, JSON.parse(content));
    } catch {
      sendJson(res, 200, { bottles: null });
    }
    return;
  }

  if (req.method === 'PUT') {
    try {
      const body = await readJsonBody(req);
      const bottles = Array.isArray(body.bottles)
        ? body.bottles
          .filter(item => item && typeof item === 'object' && typeof item.name === 'string')
          .map(item => ({
            id: typeof item.id === 'string' ? item.id.trim() : '',
            name: item.name.trim(),
            displayName: typeof item.displayName === 'string' && item.displayName.trim() ? item.displayName.trim() : item.name.trim(),
            type: typeof item.type === 'string' ? item.type : 'garnish',
            enabled: item.enabled !== false,
            aliases: Array.isArray(item.aliases)
              ? [...new Set(item.aliases.filter(alias => typeof alias === 'string').map(alias => alias.trim()).filter(Boolean))].sort()
              : [],
            originalNames: Array.isArray(item.originalNames)
              ? [...new Set(item.originalNames.filter(original => typeof original === 'string').map(original => original.trim()).filter(Boolean))].sort()
              : [],
            brand: typeof item.brand === 'string' && item.brand.trim() ? item.brand.trim() : undefined,
            kind: ['generic', 'brand', 'custom'].includes(item.kind) ? item.kind : 'custom',
          }))
          .filter(item => item.name)
          .sort((a, b) => a.name.localeCompare(b.name, 'ru'))
        : [];

      const payload = {
        bottles,
        updatedAt: new Date().toISOString(),
      };

      await withWriteLock(bottlesPath, () => writeJsonAtomic(bottlesPath, payload));
      sendJson(res, 200, payload);
    } catch {
      sendJson(res, 400, { error: 'Invalid bottles catalog payload' });
    }
    return;
  }

  sendJson(res, 405, { error: 'Method not allowed' });
}

async function serveStatic(req, res) {
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  const decodedPath = decodeURIComponent(url.pathname);
  const normalizedPath = normalize(decodedPath).replace(/^(\.\.[/\\])+/, '');
  const requestedPath = normalizedPath === '/' ? '/index.html' : normalizedPath;
  const filePath = join(publicDir, requestedPath);

  if (!filePath.startsWith(publicDir)) {
    send(res, 403, 'Forbidden');
    return;
  }

  try {
    const file = await fs.readFile(filePath);
    const ext = extname(filePath).toLowerCase();
    send(res, 200, file, mimeTypes[ext] || 'application/octet-stream', getStaticCacheControl(filePath));
  } catch {
    const indexPath = join(publicDir, 'index.html');
    const index = await fs.readFile(indexPath);
    send(res, 200, index, 'text/html; charset=utf-8', getStaticCacheControl(indexPath));
  }
}

export const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);

    if (url.pathname === '/health' || url.pathname.endsWith('/health')) {
      send(res, 200, 'ok\n');
      return;
    }

    if (url.pathname === '/api/bar' || url.pathname.endsWith('/api/bar')) {
      await handleBarApi(req, res);
      return;
    }

    if (url.pathname === '/api/bottles' || url.pathname.endsWith('/api/bottles')) {
      await handleBottlesApi(req, res);
      return;
    }

    if (url.pathname === '/api/favorites' || url.pathname.endsWith('/api/favorites')) {
      await handleFavoritesApi(req, res);
      return;
    }

    const cocktailMatch = url.pathname.match(/\/api\/cocktails\/([^/]+)$/);
    if (cocktailMatch) {
      await handleCocktailsApi(req, res, decodeURIComponent(cocktailMatch[1]));
      return;
    }

    if (url.pathname === '/api/cocktails' || url.pathname.endsWith('/api/cocktails')) {
      await handleCocktailsApi(req, res);
      return;
    }

    if (url.pathname === '/api/import/manual' || url.pathname.endsWith('/api/import/manual')) {
      await handleImportApi(req, res, false);
      return;
    }

    if (url.pathname === '/api/import/ai' || url.pathname.endsWith('/api/import/ai')) {
      await handleImportApi(req, res, true);
      return;
    }

    if (url.pathname.includes('/api/images/')) {
      await handleImageApi(req, res, url);
      return;
    }

    await serveStatic(req, res);
  } catch {
    sendJson(res, 500, { error: 'Internal server error' });
  }
});

server.listen(port, '0.0.0.0', () => {
  console.log(`Alchemy server listening on ${port}`);
});
