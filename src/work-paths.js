// Published names are permanent. Never regenerate them from editable titles.
// Keep the original IDs for drafts, media, relationships and old bookmarks.
const slugs = new Map([
  ['figma-4', 'owl-constellation'],
  ['figma-5', 'departure-of-improvisation'],
  ['figma-6', 'drying'],
  ['figma-7', 'please-speak-fluent'],
  ['figma-8', 'work-chant'],
  ['figma-9', 'sun'],
  ['figma-10', 'stag-as-horse'],
  ['figma-11', 'beneath-the-glaze'],
  ['figma-12', 'tremor'],
  ['figma-13', 'present-future-past'],
  ['figma-14', 'waves-and-shore'],
  ['figma-15', 'play-it-again'],
  ['figma-16', 'time-crystal'],
  ['figma-17', 'clickloc'],
  ['figma-18', 'emplo'],
  ['figma-20', 'ad-illustration'],
  ['figma-21', 'event-illustration'],
  ['figma-22', 'trombone-poster'],
  ['figma-23', 'oboe-poster'],
  ['figma-24', 'cultural-products'],
  ['figma-25', 'anime-art'],
  ['figma-26', 'workshop-poster'],
  ['figma-27', 'nonhumotion-poster'],
  ['figma-28', 'future-tense-posters'],
  ['figma-30', 'play-it-again-film'],
  ['figma-31', 'nonhumotion-trailer'],
  ['figma-32', 'future-tense-trailer'],
  ['figma-33', 'nonhumotion-film'],
  ['figma-34', 'past-in-the-future'],
  ['figma-35', 'what-you-see-is-what-you-eat'],
  ['figma-36', 'constructed-response'],
  ['figma-37', 'arts-itoya'],
  ['figma-38', 'down-to-the-holograph'],
]);

// The editor gives new projects UUIDs. Existing named IDs keep their URLs.
const editorId = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
export function workSlug(project) {
  const id=typeof project==='string' ? project : project.id;
  if (editorId.test(id) && project.slug) {
    if (typeof project.slug!=='string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(project.slug)) throw Error('作品網址格式有誤');
    return project.slug;
  }
  return slugs.get(id) ?? id;
}
export const workPath = project => 'work/' + encodeURIComponent(workSlug(project)) + '/';

// Assign once, on a copy of the public records. If English is missing, keep
// the ID link working until the title arrives. Never derive links on render.
export function assignWorkSlugs(projects) {
  const used=new Set([...slugs.keys(),...slugs.values()]);
  for (const p of projects) {
    used.add(p.id);
    used.add(workSlug(p));
  }
  for (const p of projects) {
    if (!editorId.test(p.id) || p.slug) continue;
    const words=String(p.title?.en || '').normalize('NFKD').replace(/\p{M}/gu,'')
      .toLowerCase().replace(/['’]/g,'').match(/[a-z0-9]+/g);
    if (!words) continue;
    const base=words.slice(0,7).join('-').slice(0,48).replace(/-$/,'');
    let slug=base;
    for(let n=2;used.has(slug);n++) slug=base+'-'+n;
    used.add(slug);
    p.slug=slug;
  }
}
