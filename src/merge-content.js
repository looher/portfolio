const collections = new Set(['projects','timeline','credits','tags']);

const isRecord = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

export function equalContent(left,right) {
  if (Object.is(left,right)) return true;
  if (Array.isArray(left) && Array.isArray(right)) {
    return left.length === right.length && left.every((value,index) => equalContent(value,right[index]));
  }
  if (!isRecord(left) || !isRecord(right)) return false;
  const keys = Object.keys(left);
  return keys.length === Object.keys(right).length && keys.every((key) =>
    Object.hasOwn(right,key) && equalContent(left[key],right[key]));
}

export function mergeContent(original,draft,online) {
  const conflicts = [];

  function conflict(path,value) {
    conflicts.push(path);
    return value;
  }

  function mergeCollection(base,local,remote,path) {
    const byId = (list) => new Map(list.map((item) => [item.id,item]));
    const before = byId(base);
    const mine = byId(local);
    const theirs = byId(remote);
    const shared = base.map(({ id }) => id).filter((id) => mine.has(id) && theirs.has(id));
    const sharedIds = new Set(shared);
    const localOrder = local.map(({ id }) => id).filter((id) => sharedIds.has(id));
    const remoteOrder = remote.map(({ id }) => id).filter((id) => sharedIds.has(id));
    const movedLocal = !equalContent(localOrder,shared);
    const movedRemote = !equalContent(remoteOrder,shared);
    if (movedLocal && movedRemote && !equalContent(localOrder,remoteOrder)) {
      conflict([...path,'order']);
    }
    const [primary,secondary] = movedLocal ? [local,remote] : [remote,local];
    const merged = [];
    // Insert new rows next to their original neighbours, even when the
    // other side edited an unrelated field of an existing row.
    const ids = primary.map(item => item.id);
    let previous;
    for (const [index,{id}] of secondary.entries()) {
      if (!ids.includes(id)) {
        const next = secondary.slice(index+1).find(row => ids.includes(row.id));
        const pos = previous !== undefined ? ids.indexOf(previous)+1 : next ? ids.indexOf(next.id) : 0;
        ids.splice(pos,0,id);
      }
      previous = id;
    }
    for (const id of ids) {
      const item = merge(before.get(id),mine.get(id),theirs.get(id),[...path,id]);
      if (item !== undefined) merged.push(item);
    }
    return merged;
  }

  function merge(base,local,remote,path) {
    if (equalContent(local,base)) return remote;
    if (equalContent(remote,base) || equalContent(local,remote)) return local;

    if (path.length === 1 && collections.has(path[0]) && Array.isArray(local) && Array.isArray(remote)
        && (base === undefined || Array.isArray(base))) {
      return mergeCollection(base ?? [],local,remote,path);
    }

    if (isRecord(local) && isRecord(remote) && (base === undefined || isRecord(base))) {
      const keys = new Set([...Object.keys(remote),...Object.keys(local),...Object.keys(base ?? {})]);
      const entries = [];
      for (const key of keys) {
        const value = merge(base?.[key],local[key],remote[key],[...path,key]);
        if (value !== undefined) entries.push([key,value]);
      }
      return Object.fromEntries(entries);
    }
    return conflict(path,local);
  }

  return { content:merge(original,draft,online,[]), conflicts };
}
