// Accept old shared section URLs, but keep the visible URL clean.
// Other hashes (e.g. browser text fragments) and query strings are untouched.
const destinations = new Set(['top','main','cv','work','credits']);

export function sectionId(hash) {
  const id = hash.slice(1);
  return hash.startsWith('#') && destinations.has(id) ? id : '';
}

export function consumeSection() {
  const id = sectionId(location.hash);
  if (id && document.getElementById(id)) {
    history.replaceState(history.state,'',location.pathname+location.search);
    return id;
  }
  return '';
}

export function navigateSection(event, reset) {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const link=event.target.closest?.('a[href^="#"],a[data-section]');
  if(!link || link.target || link.hasAttribute('download'))return;
  const id=sectionId(link.dataset?.section ? '#'+link.dataset.section : link.hash);
  if(!id)return;
  const node=document.getElementById(id);
  if(!node)return;
  event.preventDefault();
  reset();
  consumeSection();
  if(id==='main' || event.detail===0) {
    if(!node.hasAttribute('tabindex')) {
      node.tabIndex=-1;
      node.addEventListener('blur',()=>node.removeAttribute('tabindex'),{once:true});
    }
    node.focus({preventScroll:true});
  }
  node.scrollIntoView({block:'start',behavior:'auto'});
}
