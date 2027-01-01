import postcss from 'postcss';
import {build,transform} from 'esbuild';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import sharp from 'sharp';

// Keep the normal Vite entry and lazy chunks. Only a failed or stalled
// module graph needs the self-contained copy, which has no static imports.
export async function bootTemplate(shell,data) {
  const file=shell.match(/<script type="module"[^>]*src="\.\/(assets\/home-[\w-]+\.js)"/)?.[1];
  if(!file)throw Error('Missing home entry');
  const bundled=await build({entryPoints:['docs/'+file],write:false,bundle:true,format:'esm',target:'es2020',
    minify:true,plugins:[{name:'retain-lazy-imports',setup(ctx){
      ctx.onResolve({filter:/.*/},args=>args.kind==='dynamic-import'?{path:args.path,external:true}:undefined);
    }}]});
  const bytes=bundled.outputFiles[0].contents;
  const recovery='recovery-'+createHash('sha256').update(bytes).digest('hex').slice(0,12)+'.js';
  writeFileSync('docs/assets/'+recovery,bytes);
  const code=await transform(readFileSync('src/boot-inline.js','utf8'),{minify:true,target:'es2020'});
  const photo=data.projects.find(item=>!item.draft && item.id===data.theme.heroProject)?.heroArt?.sources?.at(-1)?.src;
  let style='';
  if(/^media\/(?:[\w-]+\/)*[\w-]+\.webp$/.test(photo)){
    // Bind the placeholder to this exact photo. Changing the editor's
    // selection must never show the previous artist image underneath it.
    const tiny=await sharp('docs/'+photo).resize(32).blur(1.55).webp({quality:65}).toBuffer();
    style='<style data-placeholder="'+photo+'">.hero-image[data-photo="'+photo+'"]{background-image:url(data:image/webp;base64,'+tiny.toString('base64')+')}</style>';
  }
  return withLayout(shell).replace('<!--boot-->',()=>style+'<script data-recovery="'+recovery+'">'+code.code+'</script>');
}

// The layout must survive a missing stylesheet. The large segmented font
// declarations stay external and can arrive after the first paint.
function withLayout(shell) {
  const tag=shell.match(/<link rel="stylesheet"[^>]*href="\.\/(assets\/home-[\w-]+\.css)">/);
  if(!tag)throw Error('Missing home stylesheet');
  const css=postcss.parse(readFileSync('docs/'+tag[1],'utf8'));
  css.walkAtRules('font-face',face=>face.remove());
  const layout=css.toString();
  if(/url\(|<\/style/i.test(layout))throw Error('Relative URL or closing tag in layout CSS');
  return shell.replace('<!--boot-->',()=>'<style>'+layout+'</style>\n    <!--boot-->')
    .replace(/<link rel="stylesheet"([^>]+href="\.\/assets\/(?:index|home)-[\w-]+\.css")>/g,
      (_,attributes)=>'<link rel="stylesheet"'+attributes+' media="print" onload="this.media=\'all\'">');
}
