// One undirected edge per pair. Object keys allow concurrent changes to different
// connections to merge independently, even if both concern the same project.
export function pair(a,b) {
  return [a,b].sort().join('|');
}

export function validRelations(data, relations = data.relations) {
  const keys = new Set(['projects','timeline','credits'].flatMap(group =>
    data[group].map(item => group+'.'+item.id)));
  return Object.fromEntries(Object.entries(relations ?? {}).filter(([key,value]) => {
    const [a,b] = key.split('|');
    return value === true && keys.has(a) && keys.has(b) && a < b && pair(a,b) === key &&
      (a.startsWith('projects.') || b.startsWith('projects.'));
  }));
}

export function related(data, origin, group) {
  return data[group].filter(item => !item.draft && data.relations?.[pair(origin,group+'.'+item.id)] === true);
}

// Edges to unpublished items belong to the editor backup only.
export function retainPrivateRelations(result, draft) {
  if (!draft.relations) return;
  const privateKeys = new Set(['projects','timeline','credits'].flatMap(group =>
    result[group].filter(item=>item.draft).map(item=>group+'.'+item.id)));
  const links = Object.entries(validRelations(result,draft.relations))
    .filter(([key])=>key.split('|').some(id=>privateKeys.has(id)));
  if (links.length) result.relations={...result.relations,...Object.fromEntries(links)};
}
