// Browser publishing and the loopback preview use the same public projection.
// Keep GitHub credentials and browser storage out of the local server.
import { assignWorkSlugs } from './work-paths.js';
import { documentLanguages } from './downloads.js';
import { validRelations } from './relations.js';
import { checkContent, publicItems, projectImages } from './content.js';

const mediaPattern = /^data:(image\/(?:jpeg|png|webp|avif|gif)|application\/pdf);base64,([a-z0-9+/=]+)$/i;
const extensions = { 'image/jpeg':'jpg', 'image/png':'png', 'image/webp':'webp', 'image/avif':'avif', 'image/gif':'gif', 'application/pdf':'pdf' };

async function assetPath(match) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(match[2]));
  const hash = [...new Uint8Array(digest)].slice(0,16).map(byte=>byte.toString(16).padStart(2,'0')).join('');
  const folder = match[1].toLowerCase()==='application/pdf' ? 'downloads/uploads/' : 'media/uploads/';
  return folder+hash+'.'+extensions[match[1].toLowerCase()];
}

const allGroups = ['projects','timeline','credits'];

function withArchiveCompatibility(data) {
  const valid = checkContent(data);
  const content = { ...valid, archive:[], text:{ ...valid.text }, elements:{ ...valid.elements } };
  delete content.text.archive;
  delete content.text.archiveIntro;
  for (const key of Object.keys(content.elements)) {
    if (/^archive(?:\.|Section$|Heading$|Intro$|List$)/.test(key)) delete content.elements[key];
  }
  return content;
}

export async function preparePublishing(draft) {
  const content = structuredClone(withArchiveCompatibility(draft));
  allGroups.forEach((group) => { content[group] = publicItems(content[group]); });
  assignWorkSlugs(content.projects);
  if (content.relations) content.relations = validRelations(content);
  const validTags = new Set((content.tags ?? []).map(({ id }) => id));
  allGroups.forEach((group) => {
    content[group].forEach((item) => {
      if (item.tagIds) item.tagIds = item.tagIds.filter((id) => validTags.has(id));
    });
  });
  const used = new Set(allGroups.flatMap((group) => content[group].flatMap((item) => item.tagIds ?? [])));
  if (content.tags) content.tags = content.tags.filter(({ id }) => used.has(id));
  const publishedIds = new Map(allGroups.map((group) => [group, new Set(content[group].map(({ id }) => id))]));
  for (const key of Object.keys(content.elements)) {
    const [group, id] = key.split('.');
    if (publishedIds.has(group) && !publishedIds.get(group).has(id)) delete content.elements[key];
  }
  const files = new Map();
  const convert = async (value) => {
    const matched = typeof value === 'string' && value.match(mediaPattern);
    if (!matched) return value;
    const name = await assetPath(matched);
    files.set(name, matched[2]);
    return name;
  };
  for (const project of content.projects) {
    if (project.imageSets) {
      const sets = {};
      for (const path of projectImages(project)) {
        const set=project.imageSets[path];
        if (!set) continue;
        set.thumbnail=await convert(set.thumbnail);
        for (const file of set.sources) file.src=await convert(file.src);
        if (set.sources.at(-1)?.src!==path) throw new Error('圖片版本與封面不一致，請重新上傳該圖');
        sets[path]=set;
      }
      if (Object.keys(sets).length) project.imageSets=sets;
      else delete project.imageSets;
    }
    project.image = await convert(project.image);
    project.gallery = await Promise.all((project.gallery ?? []).map(convert));
  }
  for (const key of ['cvPdf','portfolioPdf']) {
    const docs = content.links[key];
    if (typeof docs === 'string') content.links[key] = await convert(docs);
    else if (docs) {
      for (const lang of documentLanguages) {
        if (docs[lang]) docs[lang] = await convert(docs[lang]);
      }
    }
  }
  return { content, files };
}

export { allGroups, assetPath, extensions, mediaPattern, withArchiveCompatibility };
